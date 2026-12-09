package com.pharmasync.branch.service;

import com.pharmasync.branch.config.BranchProperties;
import com.pharmasync.branch.entity.LocalBatchEntity;
import com.pharmasync.branch.entity.LocalMedicineEntity;
import com.pharmasync.branch.entity.OutboxOperationEntity;
import com.pharmasync.branch.repository.LocalBatchRepository;
import com.pharmasync.branch.repository.LocalMedicineRepository;
import com.pharmasync.branch.repository.OutboxOperationRepository;
import com.pharmasync.domain.dto.SyncDtos.OperationCommandDto;
import com.pharmasync.domain.dto.SyncDtos.OperationPayloadDto;
import com.pharmasync.domain.dto.SyncDtos.PrescriptionDto;
import com.pharmasync.domain.dto.SyncDtos.SaleItemDto;
import com.pharmasync.domain.dto.SyncDtos.SyncPullResponse;
import com.pharmasync.domain.dto.SyncDtos.SyncPushRequest;
import com.pharmasync.domain.dto.SyncDtos.SyncPushResponse;
import com.pharmasync.domain.model.BatchStatus;
import java.util.List;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.data.domain.PageRequest;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClient;

@Service
public class ScheduledSyncService {

    private static final Logger log = LoggerFactory.getLogger(ScheduledSyncService.class);

    private final BranchProperties properties;
    private final OutboxOperationRepository outboxRepository;
    private final LocalMedicineRepository medicineRepository;
    private final LocalBatchRepository batchRepository;
    private final RestClient restClient;

    public ScheduledSyncService(
        BranchProperties properties,
        OutboxOperationRepository outboxRepository,
        LocalMedicineRepository medicineRepository,
        LocalBatchRepository batchRepository
    ) {
        this.properties = properties;
        this.outboxRepository = outboxRepository;
        this.medicineRepository = medicineRepository;
        this.batchRepository = batchRepository;
        this.restClient = RestClient.builder()
            .baseUrl(properties.headOfficeUrl())
            .defaultHeader("X-Branch-Key", properties.branchApiKey())
            .build();
    }

    @Scheduled(fixedDelayString = "${pharmasync.branch.sync-interval-ms:15000}")
    public void scheduledSync() {
        try {
            pushPendingOutbox();
            pullHeadOfficeUpdates();
        } catch (Exception ex) {
            log.warn("Head Office unreachable (branch remains in offline mode): {}", ex.getMessage());
        }
    }

    public int pushPendingOutbox() {
        int totalAcked = 0;
        while (true) {
            List<OutboxOperationEntity> batch = outboxRepository.findBySyncedFalseOrderByLogicalClockAsc(
                PageRequest.of(0, properties.syncBatchSize())
            );
            if (batch.isEmpty()) break;

            long maxClock = batch.getLast().getLogicalClock();
            long remaining = outboxRepository.countBySyncedFalse() - batch.size();

            List<OperationCommandDto> commands = batch.stream()
                .map(op -> new OperationCommandDto(
                    op.getOpId(),
                    op.getBranchId(),
                    op.getLogicalClock(),
                    op.getCreatedAt(),
                    op.getType(),
                    new OperationPayloadDto(
                        op.getReceiptNumber(),
                        op.getRegion(),
                        List.of(new SaleItemDto(
                            op.getMedicineId(),
                            op.getBrandName(),
                            op.getBatchNumber(),
                            op.getExpiryDate(),
                            op.getUnit(),
                            op.getQuantityInUnit(),
                            op.getTabletsCount(),
                            op.getUnitPricePerTablet(),
                            op.isPrescriptionOnly()
                        )),
                        op.isPrescriptionOnly()
                            ? new PrescriptionDto(op.getPrescriberRegNo(), op.getPatientName(), op.getPrescriptionDate())
                            : null,
                        op.getMedicineId(),
                        op.getBatchNumber(),
                        op.getExpiryDate(),
                        op.getTabletsCount(),
                        null,
                        null,
                        null
                    )
                ))
                .toList();

            SyncPushResponse response = restClient.post()
                .uri("/api/v1/sync/push")
                .body(new SyncPushRequest(properties.branchId(), maxClock, (int) Math.max(0, remaining), commands))
                .retrieve()
                .body(SyncPushResponse.class);

            if (response != null && response.acknowledgedOpIds() != null) {
                for (OutboxOperationEntity op : batch) {
                    if (response.acknowledgedOpIds().contains(op.getOpId())) {
                        op.setSynced(true);
                        totalAcked++;
                    }
                }
                outboxRepository.saveAll(batch);
            } else {
                break;
            }
        }
        return totalAcked;
    }

    public void pullHeadOfficeUpdates() {
        SyncPullResponse pull = restClient.get()
            .uri("/api/v1/sync/pull?branchId=" + properties.branchId())
            .retrieve()
            .body(SyncPullResponse.class);

        if (pull == null) return;

        if (pull.medicines() != null) {
            for (var m : pull.medicines()) {
                medicineRepository.save(new LocalMedicineEntity(
                    m.id(), m.barcode(), m.genericName(), m.brandName(), m.strength(),
                    m.stripsPerBox(), m.tabletsPerStrip(), m.prescriptionOnly(), m.regionalPricePerTablet()
                ));
            }
        }

        if (pull.recalls() != null) {
            for (var r : pull.recalls()) {
                List<LocalBatchEntity> localBatches = batchRepository.findByBatchNumber(r.batchNumber());
                for (LocalBatchEntity b : localBatches) {
                    b.setStatus(BatchStatus.RECALLED);
                }
                batchRepository.saveAll(localBatches);
            }
        }
    }
}
