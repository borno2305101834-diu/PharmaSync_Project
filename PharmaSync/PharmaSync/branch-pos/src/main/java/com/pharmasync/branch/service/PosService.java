package com.pharmasync.branch.service;

import com.pharmasync.branch.config.BranchProperties;
import com.pharmasync.branch.entity.LocalBatchEntity;
import com.pharmasync.branch.entity.LocalMedicineEntity;
import com.pharmasync.branch.entity.OutboxOperationEntity;
import com.pharmasync.branch.repository.LocalBatchRepository;
import com.pharmasync.branch.repository.LocalMedicineRepository;
import com.pharmasync.branch.repository.OutboxOperationRepository;
import com.pharmasync.domain.model.OperationType;
import com.pharmasync.domain.model.PackUnit;
import com.pharmasync.domain.pattern.BatchPickingStrategy.BatchAllocation;
import com.pharmasync.domain.pattern.BatchPickingStrategy.BatchCandidate;
import com.pharmasync.domain.pattern.FefoBatchPickingStrategy;
import com.pharmasync.domain.pattern.HardwareAdapters.ReceiptPrinterAdapter;
import com.pharmasync.domain.pattern.PackHierarchy;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicLong;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class PosService {

    private final FefoBatchPickingStrategy fefoStrategy = new FefoBatchPickingStrategy();
    private final AtomicLong logicalClock = new AtomicLong(10L);

    private final BranchProperties properties;
    private final LocalMedicineRepository medicineRepository;
    private final LocalBatchRepository batchRepository;
    private final OutboxOperationRepository outboxRepository;
    private final ReceiptPrinterAdapter printerAdapter =
        text -> System.out.println("=== MOCK THERMAL RECEIPT ===\n" + text + "\n============================");

    public PosService(
        BranchProperties properties,
        LocalMedicineRepository medicineRepository,
        LocalBatchRepository batchRepository,
        OutboxOperationRepository outboxRepository
    ) {
        this.properties = properties;
        this.medicineRepository = medicineRepository;
        this.batchRepository = batchRepository;
        this.outboxRepository = outboxRepository;
    }

    @Transactional
    public String completeSale(
        String medicineId,
        PackUnit unit,
        int quantity,
        String prescriberRegNo,
        String patientName,
        LocalDate prescriptionDate
    ) {
        LocalMedicineEntity med = medicineRepository.findById(medicineId)
            .orElseThrow(() -> new IllegalArgumentException("Medicine not found: " + medicineId));

        if (med.isPrescriptionOnly()) {
            if (prescriberRegNo == null || prescriberRegNo.isBlank()
                || patientName == null || patientName.isBlank()
                || prescriptionDate == null) {
                throw new IllegalStateException(
                    "Prescription-only medicine requires prescriber registration number, patient name, and prescription date."
                );
            }
        }

        PackHierarchy hierarchy = new PackHierarchy(med.getStripsPerBox(), med.getTabletsPerStrip());
        int requiredTablets = hierarchy.toTablets(unit, quantity);

        List<LocalBatchEntity> localBatches = batchRepository.findByMedicineId(medicineId);
        List<BatchCandidate> candidates = localBatches.stream()
            .map(b -> new BatchCandidate(
                b.getBatchNumber(),
                b.getMedicineId(),
                b.getExpiryDate(),
                b.getStatus(),
                b.getOnHandTablets()
            ))
            .toList();

        var allocationResult = fefoStrategy.allocate(candidates, requiredTablets, LocalDate.now());
        if (allocationResult.shortfallTablets() > 0) {
            throw new IllegalStateException(
                "Insufficient sellable active stock (expired/recalled batches blocked). Shortfall: "
                    + allocationResult.shortfallTablets() + " tablets."
            );
        }

        long clock = logicalClock.incrementAndGet();
        String receiptNo = "RCP-" + properties.branchId() + "-" + clock;
        Instant now = Instant.now();

        for (BatchAllocation alloc : allocationResult.allocations()) {
            LocalBatchEntity batch = localBatches.stream()
                .filter(b -> b.getBatchNumber().equals(alloc.batchNumber()))
                .findFirst()
                .orElseThrow();
            batch.addSales(alloc.allocatedTablets());
            batchRepository.save(batch);

            outboxRepository.save(new OutboxOperationEntity(
                "OP-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase(),
                properties.branchId(),
                clock,
                now,
                OperationType.SALE,
                receiptNo,
                properties.region(),
                med.getId(),
                med.getBrandName(),
                alloc.batchNumber(),
                alloc.expiryDate(),
                unit,
                quantity,
                alloc.allocatedTablets(),
                med.getLocalPricePerTablet(),
                med.isPrescriptionOnly(),
                prescriberRegNo,
                patientName,
                prescriptionDate
            ));
        }

        printerAdapter.printReceipt(
            "Receipt: " + receiptNo + "\nItem: " + med.getBrandName() + " x " + requiredTablets + " tab"
        );
        return receiptNo;
    }
}
