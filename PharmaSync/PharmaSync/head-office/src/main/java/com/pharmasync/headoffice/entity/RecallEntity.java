package com.pharmasync.headoffice.entity;

import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;

@Entity
@Table(name = "recalls")
public class RecallEntity {
    @Id
    private String recallId;
    private String batchNumber;
    private String medicineId;
    private Instant recalledAt;
    private String reason;

    protected RecallEntity() {}

    public RecallEntity(String recallId, String batchNumber, String medicineId, Instant recalledAt, String reason) {
        this.recallId = recallId;
        this.batchNumber = batchNumber;
        this.medicineId = medicineId;
        this.recalledAt = recalledAt;
        this.reason = reason;
    }

    public String getRecallId() { return recallId; }
    public String getBatchNumber() { return batchNumber; }
    public String getMedicineId() { return medicineId; }
    public Instant getRecalledAt() { return recalledAt; }
    public String getReason() { return reason; }
}
