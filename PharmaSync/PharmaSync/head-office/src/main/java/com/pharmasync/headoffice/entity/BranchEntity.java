package com.pharmasync.headoffice.entity;

import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;

@Entity
@Table(name = "branches")
public class BranchEntity {
    @Id
    private String id;
    private String code;
    private String name;
    private String region;
    private Instant lastSyncAt;
    private long logicalClock;
    private int pendingOpsReported;

    protected BranchEntity() {}

    public BranchEntity(String id, String code, String name, String region) {
        this.id = id;
        this.code = code;
        this.name = name;
        this.region = region;
        this.logicalClock = 0L;
        this.pendingOpsReported = 0;
    }

    public String getId() { return id; }
    public String getCode() { return code; }
    public String getName() { return name; }
    public String getRegion() { return region; }
    public Instant getLastSyncAt() { return lastSyncAt; }
    public void setLastSyncAt(Instant lastSyncAt) { this.lastSyncAt = lastSyncAt; }
    public long getLogicalClock() { return logicalClock; }
    public void setLogicalClock(long logicalClock) { this.logicalClock = logicalClock; }
    public int getPendingOpsReported() { return pendingOpsReported; }
    public void setPendingOpsReported(int pendingOpsReported) { this.pendingOpsReported = pendingOpsReported; }
}
