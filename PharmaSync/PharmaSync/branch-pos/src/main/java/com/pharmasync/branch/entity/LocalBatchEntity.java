package com.pharmasync.branch.entity;

import com.pharmasync.domain.model.BatchStatus;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.math.BigDecimal;
import java.time.LocalDate;

@Entity
@Table(name = "local_batches")
public class LocalBatchEntity {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    private String medicineId;
    private String batchNumber;
    private LocalDate expiryDate;

    @Enumerated(EnumType.STRING)
    private BatchStatus status;

    private int receiptsTablets;
    private int salesTablets;
    private int adjustmentsTablets;

    protected LocalBatchEntity() {}

    public LocalBatchEntity(
        String medicineId,
        String batchNumber,
        LocalDate expiryDate,
        BatchStatus status,
        int receiptsTablets
    ) {
        this.medicineId = medicineId;
        this.batchNumber = batchNumber;
        this.expiryDate = expiryDate;
        this.status = status;
        this.receiptsTablets = receiptsTablets;
    }

    public int getOnHandTablets() {
        return receiptsTablets - salesTablets + adjustmentsTablets;
    }

    public Long getId() { return id; }
    public String getMedicineId() { return medicineId; }
    public String getBatchNumber() { return batchNumber; }
    public LocalDate getExpiryDate() { return expiryDate; }
    public BatchStatus getStatus() { return status; }
    public void setStatus(BatchStatus status) { this.status = status; }
    public void addSales(int qty) { this.salesTablets += qty; }
    public void addReceipts(int qty) { this.receiptsTablets += qty; }
    public void addAdjustments(int qty) { this.adjustmentsTablets += qty; }
}
