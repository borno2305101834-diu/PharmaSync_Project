package com.pharmasync.headoffice.entity;

import com.pharmasync.domain.model.BatchStatus;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import jakarta.persistence.UniqueConstraint;
import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;

@Entity
@Table(
    name = "batch_ledger",
    uniqueConstraints = @UniqueConstraint(columnNames = {"branchId", "medicineId", "batchNumber"})
)
public class BatchLedgerEntity {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    private String branchId;
    private String medicineId;
    private String batchNumber;
    private LocalDate expiryDate;

    @Enumerated(EnumType.STRING)
    private BatchStatus status;

    private BigDecimal unitCost;
    private int receiptsTablets;
    private int salesTablets;
    private int transfersInTablets;
    private int transfersOutTablets;
    private int adjustmentsTablets;
    private Instant recalledAt;
    private String recallReason;

    protected BatchLedgerEntity() {}

    public BatchLedgerEntity(
        String branchId,
        String medicineId,
        String batchNumber,
        LocalDate expiryDate,
        BatchStatus status,
        BigDecimal unitCost,
        int receiptsTablets
    ) {
        this.branchId = branchId;
        this.medicineId = medicineId;
        this.batchNumber = batchNumber;
        this.expiryDate = expiryDate;
        this.status = status;
        this.unitCost = unitCost;
        this.receiptsTablets = receiptsTablets;
    }

    public int computeOnHandTablets() {
        return receiptsTablets - salesTablets + transfersInTablets - transfersOutTablets + adjustmentsTablets;
    }

    public Long getId() { return id; }
    public String getBranchId() { return branchId; }
    public String getMedicineId() { return medicineId; }
    public String getBatchNumber() { return batchNumber; }
    public LocalDate getExpiryDate() { return expiryDate; }
    public BatchStatus getStatus() { return status; }
    public void setStatus(BatchStatus status) { this.status = status; }
    public BigDecimal getUnitCost() { return unitCost; }
    public int getReceiptsTablets() { return receiptsTablets; }
    public void addReceipts(int qty) { this.receiptsTablets += qty; }
    public int getSalesTablets() { return salesTablets; }
    public void addSales(int qty) { this.salesTablets += qty; }
    public int getTransfersInTablets() { return transfersInTablets; }
    public void addTransfersIn(int qty) { this.transfersInTablets += qty; }
    public int getTransfersOutTablets() { return transfersOutTablets; }
    public void addTransfersOut(int qty) { this.transfersOutTablets += qty; }
    public int getAdjustmentsTablets() { return adjustmentsTablets; }
    public void addAdjustments(int qty) { this.adjustmentsTablets += qty; }
    public Instant getRecalledAt() { return recalledAt; }
    public void setRecalledAt(Instant recalledAt) { this.recalledAt = recalledAt; }
    public String getRecallReason() { return recallReason; }
    public void setRecallReason(String recallReason) { this.recallReason = recallReason; }
}
