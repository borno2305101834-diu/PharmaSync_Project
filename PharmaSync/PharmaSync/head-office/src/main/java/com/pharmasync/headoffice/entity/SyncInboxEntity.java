package com.pharmasync.headoffice.entity;

import com.pharmasync.domain.model.ConflictType;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.math.BigDecimal;
import java.time.Instant;

@Entity
@Table(name = "sync_inbox")
public class SyncInboxEntity {
    @Id
    private String opId;
    private String branchId;
    private long logicalClock;
    private Instant processedAt;

    protected SyncInboxEntity() {}

    public SyncInboxEntity(String opId, String branchId, long logicalClock) {
        this.opId = opId;
        this.branchId = branchId;
        this.logicalClock = logicalClock;
        this.processedAt = Instant.now();
    }

    public String getOpId() { return opId; }
    public String getBranchId() { return branchId; }
    public long getLogicalClock() { return logicalClock; }
    public Instant getProcessedAt() { return processedAt; }
}
