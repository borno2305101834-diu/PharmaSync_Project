package com.pharmasync.headoffice.entity;

import com.pharmasync.domain.model.ConflictType;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.math.BigDecimal;
import java.time.Instant;

@Entity
@Table(name = "conflicts")
public class ConflictEntity {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    private String branchId;
    private String opId;

    @Enumerated(EnumType.STRING)
    private ConflictType type;

    private String medicineId;
    private String batchNumber;
    private String summary;
    private BigDecimal financialImpact;
    private Instant detectedAt;
    private boolean resolved;

    protected ConflictEntity() {}

    public ConflictEntity(
        String branchId,
        String opId,
        ConflictType type,
        String medicineId,
        String batchNumber,
        String summary,
        BigDecimal financialImpact
    ) {
        this.branchId = branchId;
        this.opId = opId;
        this.type = type;
        this.medicineId = medicineId;
        this.batchNumber = batchNumber;
        this.summary = summary;
        this.financialImpact = financialImpact;
        this.detectedAt = Instant.now();
        this.resolved = false;
    }

    public Long getId() { return id; }
    public String getBranchId() { return branchId; }
    public String getOpId() { return opId; }
    public ConflictType getType() { return type; }
    public String getMedicineId() { return medicineId; }
    public String getBatchNumber() { return batchNumber; }
    public String getSummary() { return summary; }
    public BigDecimal getFinancialImpact() { return financialImpact; }
    public Instant getDetectedAt() { return detectedAt; }
    public boolean isResolved() { return resolved; }
    public void setResolved(boolean resolved) { this.resolved = resolved; }
}
