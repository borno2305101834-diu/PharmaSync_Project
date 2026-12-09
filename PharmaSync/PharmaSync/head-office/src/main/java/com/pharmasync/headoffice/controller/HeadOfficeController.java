package com.pharmasync.headoffice.controller;

import com.pharmasync.domain.dto.SyncDtos.SyncPullResponse;
import com.pharmasync.domain.dto.SyncDtos.SyncPushRequest;
import com.pharmasync.domain.dto.SyncDtos.SyncPushResponse;
import com.pharmasync.headoffice.entity.BatchLedgerEntity;
import com.pharmasync.headoffice.entity.ConflictEntity;
import com.pharmasync.headoffice.entity.MedicineEntity;
import com.pharmasync.headoffice.entity.PrescriptionRegisterEntity;
import com.pharmasync.headoffice.entity.RecallEntity;
import com.pharmasync.headoffice.entity.TransferEntity;
import com.pharmasync.headoffice.repository.BatchLedgerRepository;
import com.pharmasync.headoffice.repository.ConflictRepository;
import com.pharmasync.headoffice.repository.MedicineRepository;
import com.pharmasync.headoffice.repository.PrescriptionRegisterRepository;
import com.pharmasync.headoffice.repository.TransferRepository;
import com.pharmasync.headoffice.service.SyncService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1")
public class HeadOfficeController {

    public record RecallRequest(@NotBlank String batchNumber, @NotBlank String reason) {}
    public record TransferReceiveRequest(@Min(0) int receivedTablets) {}

    private final SyncService syncService;
    private final MedicineRepository medicineRepository;
    private final BatchLedgerRepository batchLedgerRepository;
    private final ConflictRepository conflictRepository;
    private final TransferRepository transferRepository;
    private final PrescriptionRegisterRepository prescriptionRepository;

    public HeadOfficeController(
        SyncService syncService,
        MedicineRepository medicineRepository,
        BatchLedgerRepository batchLedgerRepository,
        ConflictRepository conflictRepository,
        TransferRepository transferRepository,
        PrescriptionRegisterRepository prescriptionRepository
    ) {
        this.syncService = syncService;
        this.medicineRepository = medicineRepository;
        this.batchLedgerRepository = batchLedgerRepository;
        this.conflictRepository = conflictRepository;
        this.transferRepository = transferRepository;
        this.prescriptionRepository = prescriptionRepository;
    }

    @PostMapping("/sync/push")
    public SyncPushResponse push(@Valid @RequestBody SyncPushRequest request) {
        return syncService.processPush(request);
    }

    @GetMapping("/sync/pull")
    public SyncPullResponse pull(@RequestParam String branchId) {
        return syncService.pullForBranch(branchId);
    }

    @GetMapping("/medicines")
    public Page<MedicineEntity> listMedicines(Pageable pageable) {
        return medicineRepository.findAll(pageable);
    }

    @GetMapping("/batches")
    public Page<BatchLedgerEntity> listBatches(
        @RequestParam(required = false) String branchId,
        Pageable pageable
    ) {
        return branchId != null
            ? batchLedgerRepository.findByBranchId(branchId, pageable)
            : batchLedgerRepository.findAll(pageable);
    }

    @PostMapping("/recalls")
    @ResponseStatus(HttpStatus.CREATED)
    public RecallEntity issueRecall(@Valid @RequestBody RecallRequest request) {
        return syncService.issueRecall(request.batchNumber(), request.reason());
    }

    @GetMapping("/transfers")
    public Page<TransferEntity> listTransfers(Pageable pageable) {
        return transferRepository.findAll(pageable);
    }

    @PostMapping("/transfers/{id}/receive")
    public TransferEntity receiveTransfer(
        @PathVariable String id,
        @Valid @RequestBody TransferReceiveRequest request
    ) {
        return syncService.receiveTransfer(id, request.receivedTablets());
    }

    @GetMapping("/conflicts")
    public Page<ConflictEntity> listConflicts(Pageable pageable) {
        return conflictRepository.findAll(pageable);
    }

    @GetMapping("/prescriptions")
    public Page<PrescriptionRegisterEntity> listPrescriptions(Pageable pageable) {
        return prescriptionRepository.findAll(pageable);
    }
}
