package com.pharmasync.domain.pattern;

import com.pharmasync.domain.model.BatchStatus;
import java.time.LocalDate;
import java.util.List;

/**
 * Strategy Pattern: Pluggable batch-picking strategy (defaulting to FEFO).
 */
public interface BatchPickingStrategy {

    record BatchCandidate(
        String batchNumber,
        String medicineId,
        LocalDate expiryDate,
        BatchStatus status,
        int onHandTablets
    ) {}

    record BatchAllocation(
        String batchNumber,
        LocalDate expiryDate,
        int allocatedTablets
    ) {}

    record AllocationResult(
        List<BatchAllocation> allocations,
        int shortfallTablets,
        int blockedExpiredCount,
        int blockedRecalledCount
    ) {}

    AllocationResult allocate(List<BatchCandidate> candidates, int requiredTablets, LocalDate today);
}
