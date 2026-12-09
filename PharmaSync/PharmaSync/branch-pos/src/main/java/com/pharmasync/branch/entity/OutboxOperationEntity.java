package com.pharmasync.branch.entity;

import com.pharmasync.domain.model.OperationType;
import com.pharmasync.domain.model.PackUnit;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;

@Entity
@Table(name = "outbox_operations")
public class OutboxOperationEntity {
    @Id
    private String opId;

    private String branchId;
    private long logicalClock;
    private Instant createdAt;

    @Enumerated(EnumType.STRING)
    private OperationType type;

    private String receiptNumber;
    private String region;
    private String medicineId;
    private String brandName;
    private String batchNumber;
    private LocalDate expiryDate;

    @Enumerated(EnumType.STRING)
    private PackUnit unit;

    private int quantityInUnit;
    private int tabletsCount;
    private BigDecimal unitPricePerTablet;
    private boolean prescriptionOnly;
    private String prescriberRegNo;
    private String patientName;
    private LocalDate prescriptionDate;
    private boolean synced;

    protected OutboxOperationEntity() {}

    public OutboxOperationEntity(
        String opId,
        String branchId,
        long logicalClock,
        Instant createdAt,
        OperationType type,
        String receiptNumber,
        String region,
        String medicineId,
        String brandName,
        String batchNumber,
        LocalDate expiryDate,
        PackUnit unit,
        int quantityInUnit,
        int tabletsCount,
        BigDecimal unitPricePerTablet,
        boolean prescriptionOnly,
        String prescriberRegNo,
        String patientName,
        LocalDate prescriptionDate
    ) {
        this.opId = opId;
        this.branchId = branchId;
        this.logicalClock = logicalClock;
        this.createdAt = createdAt;
        this.type = type;
        this.receiptNumber = receiptNumber;
        this.region = region;
        this.medicineId = medicineId;
        this.brandName = brandName;
        this.batchNumber = batchNumber;
        this.expiryDate = expiryDate;
        this.unit = unit;
        this.quantityInUnit = quantityInUnit;
        this.tabletsCount = tabletsCount;
        this.unitPricePerTablet = unitPricePerTablet;
        this.prescriptionOnly = prescriptionOnly;
        this.prescriberRegNo = prescriberRegNo;
        this.patientName = patientName;
        this.prescriptionDate = prescriptionDate;
        this.synced = false;
    }

    public String getOpId() { return opId; }
    public String getBranchId() { return branchId; }
    public long getLogicalClock() { return logicalClock; }
    public Instant getCreatedAt() { return createdAt; }
    public OperationType getType() { return type; }
    public String getReceiptNumber() { return receiptNumber; }
    public String getRegion() { return region; }
    public String getMedicineId() { return medicineId; }
    public String getBrandName() { return brandName; }
    public String getBatchNumber() { return batchNumber; }
    public LocalDate getExpiryDate() { return expiryDate; }
    public PackUnit getUnit() { return unit; }
    public int getQuantityInUnit() { return quantityInUnit; }
    public int getTabletsCount() { return tabletsCount; }
    public BigDecimal getUnitPricePerTablet() { return unitPricePerTablet; }
    public boolean isPrescriptionOnly() { return prescriptionOnly; }
    public String getPrescriberRegNo() { return prescriberRegNo; }
    public String getPatientName() { return patientName; }
    public LocalDate getPrescriptionDate() { return prescriptionDate; }
    public boolean isSynced() { return synced; }
    public void setSynced(boolean synced) { this.synced = synced; }
}
