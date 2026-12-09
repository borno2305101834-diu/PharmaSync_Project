package com.pharmasync.headoffice.service;

import com.pharmasync.domain.dto.SyncDtos.MedicineSnapshotDto;
import com.pharmasync.domain.dto.SyncDtos.OperationCommandDto;
import com.pharmasync.domain.dto.SyncDtos.RecallNoticeDto;
import com.pharmasync.domain.dto.SyncDtos.SaleItemDto;
import com.pharmasync.domain.dto.SyncDtos.SyncPullResponse;
import com.pharmasync.domain.dto.SyncDtos.SyncPushRequest;
import com.pharmasync.domain.dto.SyncDtos.SyncPushResponse;
import com.pharmasync.domain.model.BatchStatus;
import com.pharmasync.domain.model.ConflictType;
import com.pharmasync.domain.model.OperationType;
import com.pharmasync.headoffice.entity.BatchLedgerEntity;
import com.pharmasync.headoffice.entity.BranchEntity;
import com.pharmasync.headoffice.entity.ConflictEntity;
import com.pharmasync.headoffice.entity.MedicineEntity;
import com.pharmasync.headoffice.entity.PrescriptionRegisterEntity;
import com.pharmasync.headoffice.entity.RecallEntity;
import com.pharmasync.headoffice.entity.SyncInboxEntity;
import com.pharmasync.headoffice.entity.TransferEntity;
import com.pharmasync.headoffice.repository.BatchLedgerRepository;
import com.pharmasync.headoffice.repository.BranchRepository;
import com.pharmasync.headoffice.repository.ConflictRepository;
import com.pharmasync.headoffice.repository.MedicineRepository;
import com.pharmasync.headoffice.repository.PrescriptionRegisterRepository;
import com.pharmasync.headoffice.repository.RecallRepository;
import com.pharmasync.headoffice.repository.SyncInboxRepository;
import com.pharmasync.headoffice.repository.TransferRepository;
import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicLong;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class SyncService {

    public record RecallIssuedEvent(String batchNumber, String reason, Instant recalledAt) {}

    private final AtomicLong serverSequence = new AtomicLong(1L);

    private final BranchRepository branchRepository;
    private final MedicineRepository medicineRepository;
    private final BatchLedgerRepository batchLedgerRepository;
    private final SyncInboxRepository syncInboxRepository;
    private final ConflictRepository conflictRepository;
    private final RecallRepository recallRepository;
    private final TransferRepository transferRepository;
    private final PrescriptionRegisterRepository prescriptionRepository;
    private final ApplicationEventPublisher eventPublisher;

    public SyncService(
        BranchRepository branchRepository,
        MedicineRepository medicineRepository,
        BatchLedgerRepository batchLedgerRepository,
        SyncInboxRepository syncInboxRepository,
        ConflictRepository conflictRepository,
        RecallRepository recallRepository,
        TransferRepository transferRepository,
        PrescriptionRegisterRepository prescriptionRepository,
        ApplicationEventPublisher eventPublisher
    ) {
        this.branchRepository = branchRepository;
        this.medicineRepository = medicineRepository;
        this.batchLedgerRepository = batchLedgerRepository;
        this.syncInboxRepository = syncInboxRepository;
        this.conflictRepository = conflictRepository;
        this.recallRepository = recallRepository;
        this.transferRepository = transferRepository;
        this.prescriptionRepository = prescriptionRepository;
        this.eventPublisher = eventPublisher;
    }

    @Transactional
    public SyncPushResponse processPush(SyncPushRequest request) {
        BranchEntity branch = branchRepository.findById(request.branchId())
            .orElseThrow(() -> new IllegalArgumentException("Unknown branch: " + request.branchId()));

        List<OperationCommandDto> ordered = request.operations().stream()
            .sorted(Comparator.comparingLong(OperationCommandDto::logicalClock)
                .thenComparing(OperationCommandDto::createdAt))
            .toList();

        List<String> acked = new ArrayList<>();
        int newlyAccepted = 0;
        int duplicates = 0;
        int conflicts = 0;

        for (OperationCommandDto op : ordered) {
            if (syncInboxRepository.existsById(op.opId())) {
                duplicates++;
                acked.add(op.opId());
                continue;
            }

            conflicts += applyOperation(branch, op);
            syncInboxRepository.save(new SyncInboxEntity(op.opId(), branch.getId(), op.logicalClock()));
            acked.add(op.opId());
            newlyAccepted++;
        }

        branch.setLastSyncAt(Instant.now());
        branch.setLogicalClock(Math.max(branch.getLogicalClock(), request.reportedLogicalClock()));
        branch.setPendingOpsReported(request.pendingRemaining());
        branchRepository.save(branch);

        long seq = serverSequence.incrementAndGet();
        return new SyncPushResponse(acked, newlyAccepted, duplicates, conflicts, seq);
    }

    private int applyOperation(BranchEntity branch, OperationCommandDto op) {
        int conflictsDetected = 0;
        OperationType type = op.type();
        var p = op.payload();

        if (type == OperationType.SALE && p.items() != null) {
            boolean hasRx = false;
            StringBuilder rxSummary = new StringBuilder();

            for (SaleItemDto item : p.items()) {
                BatchLedgerEntity batch = findOrCreateBatch(
                    branch.getId(),
                    item.medicineId(),
                    item.batchNumber(),
                    item.expiryDate(),
                    BigDecimal.valueOf(0.10)
                );
                batch.addSales(item.tabletsCount());
                batchLedgerRepository.save(batch);

                if (item.prescriptionOnly()) {
                    hasRx = true;
                    if (!rxSummary.isEmpty()) rxSummary.append(", ");
                    rxSummary.append(item.brandName()).append(" (").append(item.tabletsCount()).append(" tab)");
                }

                // Conflict 1: Stale Price Sale (sale stands, variance reported)
                MedicineEntity med = medicineRepository.findById(item.medicineId()).orElse(null);
                if (med != null) {
                    BigDecimal centralPrice = med.getRegionalPrices().get(branch.getRegion());
                    if (centralPrice != null && centralPrice.compareTo(item.unitPricePerTablet()) != 0) {
                        BigDecimal diff = centralPrice.subtract(item.unitPricePerTablet())
                            .multiply(BigDecimal.valueOf(item.tabletsCount()));
                        conflictRepository.save(new ConflictEntity(
                            branch.getId(),
                            op.opId(),
                            ConflictType.PRICE_VARIANCE,
                            item.medicineId(),
                            item.batchNumber(),
                            "Sold at offline price $" + item.unitPricePerTablet() + " while central price is $" + centralPrice,
                            diff
                        ));
                        conflictsDetected++;
                    }
                }

                // Conflict 2: Negative stock creates count task
                if (batch.computeOnHandTablets() < 0) {
                    conflictRepository.save(new ConflictEntity(
                        branch.getId(),
                        op.opId(),
                        ConflictType.NEGATIVE_STOCK_COUNT_TASK,
                        item.medicineId(),
                        item.batchNumber(),
                        "Stock went negative (" + batch.computeOnHandTablets() + " tab). Count task created.",
                        null
                    ));
                    conflictsDetected++;
                }

                // Conflict 3: Post-recall offline sale flagged
                if (batch.getStatus() == BatchStatus.RECALLED
                    && batch.getRecalledAt() != null
                    && !op.createdAt().isBefore(batch.getRecalledAt())) {
                    conflictRepository.save(new ConflictEntity(
                        branch.getId(),
                        op.opId(),
                        ConflictType.POST_RECALL_SALE,
                        item.medicineId(),
                        item.batchNumber(),
                        "Offline sale occurred after batch recall timestamp " + batch.getRecalledAt(),
                        null
                    ));
                    conflictsDetected++;
                }
            }

            if (hasRx && p.prescription() != null) {
                prescriptionRepository.save(new PrescriptionRegisterEntity(
                    p.receiptNumber(),
                    branch.getId(),
                    p.prescription().prescriberRegNo(),
                    p.prescription().patientName(),
                    p.prescription().prescriptionDate(),
                    rxSummary.toString()
                ));
            }
        } else if (type == OperationType.STOCK_RECEIVE && p.tabletsDelta() != null) {
            BatchLedgerEntity batch = findOrCreateBatch(
                branch.getId(),
                p.medicineId(),
                p.batchNumber(),
                p.expiryDate() != null ? p.expiryDate() : LocalDate.now().plusMonths(12),
                p.unitCost() != null ? p.unitCost() : BigDecimal.valueOf(0.10)
            );
            batch.addReceipts(p.tabletsDelta());
            batchLedgerRepository.save(batch);
        } else if (type == OperationType.RETURN && p.tabletsDelta() != null) {
            BatchLedgerEntity batch = findOrCreateBatch(
                branch.getId(),
                p.medicineId(),
                p.batchNumber(),
                LocalDate.now().plusMonths(6),
                BigDecimal.valueOf(0.10)
            );
            batch.addAdjustments(p.tabletsDelta());
            batchLedgerRepository.save(batch);
        } else if (type == OperationType.STOCK_COUNT && p.tabletsDelta() != null) {
            BatchLedgerEntity batch = findOrCreateBatch(
                branch.getId(),
                p.medicineId(),
                p.batchNumber(),
                LocalDate.now().plusMonths(6),
                BigDecimal.valueOf(0.10)
            );
            batch.addAdjustments(p.tabletsDelta());
            batchLedgerRepository.save(batch);
        }

        return conflictsDetected;
    }

    private BatchLedgerEntity findOrCreateBatch(
        String branchId,
        String medicineId,
        String batchNumber,
        LocalDate expiryDate,
        BigDecimal unitCost
    ) {
        return batchLedgerRepository.findByBranchIdAndMedicineIdAndBatchNumber(branchId, medicineId, batchNumber)
            .orElseGet(() -> batchLedgerRepository.save(new BatchLedgerEntity(
                branchId,
                medicineId,
                batchNumber,
                expiryDate,
                BatchStatus.ACTIVE,
                unitCost,
                0
            )));
    }

    @Transactional(readOnly = true)
    public SyncPullResponse pullForBranch(String branchId) {
        BranchEntity branch = branchRepository.findById(branchId)
            .orElseThrow(() -> new IllegalArgumentException("Unknown branch: " + branchId));

        List<MedicineSnapshotDto> meds = medicineRepository.findAll().stream()
            .map(m -> new MedicineSnapshotDto(
                m.getId(),
                m.getBarcode(),
                m.getGenericName(),
                m.getBrandName(),
                m.getStrength(),
                m.getStripsPerBox(),
                m.getTabletsPerStrip(),
                m.isPrescriptionOnly(),
                m.getRegionalPrices().getOrDefault(branch.getRegion(), BigDecimal.valueOf(0.20))
            ))
            .toList();

        List<RecallNoticeDto> recalls = recallRepository.findAll().stream()
            .map(r -> new RecallNoticeDto(
                r.getRecallId(),
                r.getBatchNumber(),
                r.getMedicineId(),
                r.getRecalledAt(),
                r.getReason()
            ))
            .toList();

        return new SyncPullResponse(serverSequence.get(), meds, recalls);
    }

    @Transactional
    public RecallEntity issueRecall(String batchNumber, String reason) {
        List<BatchLedgerEntity> batches = batchLedgerRepository.findByBatchNumber(batchNumber);
        if (batches.isEmpty()) {
            throw new IllegalArgumentException("No batches found for batchNumber: " + batchNumber);
        }
        Instant now = Instant.now();
        RecallEntity recall = recallRepository.save(new RecallEntity(
            "RCL-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase(),
            batchNumber,
            batches.getFirst().getMedicineId(),
            now,
            reason
        ));
        for (BatchLedgerEntity b : batches) {
            b.setStatus(BatchStatus.RECALLED);
            b.setRecalledAt(now);
            b.setRecallReason(reason);
        }
        batchLedgerRepository.saveAll(batches);
        serverSequence.incrementAndGet();
        // Observer pattern event notification
        eventPublisher.publishEvent(new RecallIssuedEvent(batchNumber, reason, now));
        return recall;
    }

    @Transactional
    public TransferEntity receiveTransfer(String transferId, int receivedTablets) {
        TransferEntity transfer = transferRepository.findById(transferId)
            .orElseThrow(() -> new IllegalArgumentException("Transfer not found: " + transferId));
        if ("RECEIVED".equals(transfer.getStatus())) {
            throw new IllegalStateException("Transfer already received.");
        }
        transfer.setReceivedTablets(receivedTablets);
        transfer.setStatus("RECEIVED");
        transfer.setReceivedAt(Instant.now());
        boolean discrepancy = receivedTablets != transfer.getDispatchedTablets();
        transfer.setDiscrepancyFlagged(discrepancy);

        BatchLedgerEntity dest = findOrCreateBatch(
            transfer.getToBranchId(),
            transfer.getMedicineId(),
            transfer.getBatchNumber(),
            LocalDate.now().plusMonths(9),
            BigDecimal.valueOf(0.15)
        );
        dest.addTransfersIn(receivedTablets);
        batchLedgerRepository.save(dest);

        if (discrepancy) {
            conflictRepository.save(new ConflictEntity(
                transfer.getToBranchId(),
                transferId,
                ConflictType.TRANSFER_DISCREPANCY,
                transfer.getMedicineId(),
                transfer.getBatchNumber(),
                "Dispatched " + transfer.getDispatchedTablets() + " tab, received " + receivedTablets + " tab",
                null
            ));
        }

        return transferRepository.save(transfer);
    }
}
