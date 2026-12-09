package com.pharmasync.domain.dto;

import com.pharmasync.domain.model.OperationType;
import com.pharmasync.domain.model.PackUnit;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;

public final class SyncDtos {

    private SyncDtos() {}

    public record SaleItemDto(
        @NotBlank String medicineId,
        @NotBlank String brandName,
        @NotBlank String batchNumber,
        @NotNull LocalDate expiryDate,
        @NotNull PackUnit unit,
        @Min(1) int quantityInUnit,
        @Min(1) int tabletsCount,
        @NotNull BigDecimal unitPricePerTablet,
        boolean prescriptionOnly
    ) {}

    public record PrescriptionDto(
        @NotBlank String prescriberRegNo,
        @NotBlank String patientName,
        @NotNull LocalDate prescriptionDate
    ) {}

    public record OperationPayloadDto(
        String receiptNumber,
        String region,
        List<SaleItemDto> items,
        PrescriptionDto prescription,
        String medicineId,
        String batchNumber,
        LocalDate expiryDate,
        Integer tabletsDelta,
        BigDecimal unitCost,
        String transferId,
        String targetBranchId
    ) {}

    public record OperationCommandDto(
        @NotBlank String opId,
        @NotBlank String branchId,
        @Min(1) long logicalClock,
        @NotNull Instant createdAt,
        @NotNull OperationType type,
        @NotNull @Valid OperationPayloadDto payload
    ) {}

    public record SyncPushRequest(
        @NotBlank String branchId,
        long reportedLogicalClock,
        int pendingRemaining,
        @NotEmpty List<@Valid OperationCommandDto> operations
    ) {}

    public record SyncPushResponse(
        List<String> acknowledgedOpIds,
        int newlyAccepted,
        int duplicatesSkipped,
        int conflictsFlagged,
        long serverSeq
    ) {}

    public record MedicineSnapshotDto(
        String id,
        String barcode,
        String genericName,
        String brandName,
        String strength,
        int stripsPerBox,
        int tabletsPerStrip,
        boolean prescriptionOnly,
        BigDecimal regionalPricePerTablet
    ) {}

    public record RecallNoticeDto(
        String recallId,
        String batchNumber,
        String medicineId,
        Instant recalledAt,
        String reason
    ) {}

    public record SyncPullResponse(
        long serverSeq,
        List<MedicineSnapshotDto> medicines,
        List<RecallNoticeDto> recalls
    ) {}
}
