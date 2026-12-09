package com.pharmasync.headoffice.entity;

import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;
import java.time.LocalDate;

@Entity
@Table(name = "prescription_register")
public class PrescriptionRegisterEntity {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    private String receiptNumber;
    private String branchId;
    private String prescriberRegNo;
    private String patientName;
    private LocalDate prescriptionDate;
    private String medicineSummary;
    private Instant recordedAt;

    protected PrescriptionRegisterEntity() {}

    public PrescriptionRegisterEntity(
        String receiptNumber,
        String branchId,
        String prescriberRegNo,
        String patientName,
        LocalDate prescriptionDate,
        String medicineSummary
    ) {
        this.receiptNumber = receiptNumber;
        this.branchId = branchId;
        this.prescriberRegNo = prescriberRegNo;
        this.patientName = patientName;
        this.prescriptionDate = prescriptionDate;
        this.medicineSummary = medicineSummary;
        this.recordedAt = Instant.now();
    }

    public Long getId() { return id; }
    public String getReceiptNumber() { return receiptNumber; }
    public String getBranchId() { return branchId; }
    public String getPrescriberRegNo() { return prescriberRegNo; }
    public String getPatientName() { return patientName; }
    public LocalDate getPrescriptionDate() { return prescriptionDate; }
    public String getMedicineSummary() { return medicineSummary; }
    public Instant getRecordedAt() { return recordedAt; }
}
