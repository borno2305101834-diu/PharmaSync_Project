package com.pharmasync.headoffice.entity;

import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;

@Entity
@Table(name = "transfers")
public class TransferEntity {
    @Id
    private String transferId;
    private String fromBranchId;
    private String toBranchId;
    private String medicineId;
    private String batchNumber;
    private int dispatchedTablets;
    private Integer receivedTablets;
    private String status; // DISPATCHED, IN_TRANSIT, RECEIVED
    private boolean discrepancyFlagged;
    private Instant dispatchedAt;
    private Instant receivedAt;

    protected TransferEntity() {}

    public TransferEntity(
        String transferId,
        String fromBranchId,
        String toBranchId,
        String medicineId,
        String batchNumber,
        int dispatchedTablets
    ) {
        this.transferId = transferId;
        this.fromBranchId = fromBranchId;
        this.toBranchId = toBranchId;
        this.medicineId = medicineId;
        this.batchNumber = batchNumber;
        this.dispatchedTablets = dispatchedTablets;
        this.status = "IN_TRANSIT";
        this.dispatchedAt = Instant.now();
    }

    public String getTransferId() { return transferId; }
    public String getFromBranchId() { return fromBranchId; }
    public String getToBranchId() { return toBranchId; }
    public String getMedicineId() { return medicineId; }
    public String getBatchNumber() { return batchNumber; }
    public int getDispatchedTablets() { return dispatchedTablets; }
    public Integer getReceivedTablets() { return receivedTablets; }
    public void setReceivedTablets(Integer receivedTablets) { this.receivedTablets = receivedTablets; }
    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }
    public boolean isDiscrepancyFlagged() { return discrepancyFlagged; }
    public void setDiscrepancyFlagged(boolean discrepancyFlagged) { this.discrepancyFlagged = discrepancyFlagged; }
    public Instant getDispatchedAt() { return dispatchedAt; }
    public Instant getReceivedAt() { return receivedAt; }
    public void setReceivedAt(Instant receivedAt) { this.receivedAt = receivedAt; }
}
