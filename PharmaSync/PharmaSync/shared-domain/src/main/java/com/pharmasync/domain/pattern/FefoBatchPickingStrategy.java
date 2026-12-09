package com.pharmasync.domain.pattern;

import com.pharmasync.domain.model.BatchStatus;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;

/**
 * First-Expiry-First-Out (FEFO) Batch Picking Strategy (FR2, QA4).
 */
public class FefoBatchPickingStrategy implements BatchPickingStrategy {

    @Override
    public AllocationResult allocate(
        List<BatchCandidate> candidates,
        int requiredTablets,
        LocalDate today
    ) {
        int blockedExpired = 0;
        int blockedRecalled = 0;
        List<BatchCandidate> eligible = new ArrayList<>();

        for (BatchCandidate candidate : candidates) {
            if (candidate.onHandTablets() <= 0) {
                continue;
            }
            BatchStatus effective = BatchStateMachine.resolveEffectiveStatus(
                candidate.status(),
                candidate.expiryDate(),
                today
            );
            if (effective == BatchStatus.EXPIRED) {
                blockedExpired++;
            } else if (effective == BatchStatus.RECALLED) {
                blockedRecalled++;
            } else if (effective == BatchStatus.ACTIVE) {
                eligible.add(candidate);
            }
        }

        eligible.sort(
            Comparator.comparing(BatchCandidate::expiryDate)
                .thenComparing(BatchCandidate::batchNumber)
        );

        int remaining = Math.max(0, requiredTablets);
        List<BatchAllocation> allocations = new ArrayList<>();
        for (BatchCandidate candidate : eligible) {
            if (remaining <= 0) break;
            int take = Math.min(remaining, candidate.onHandTablets());
            allocations.add(new BatchAllocation(candidate.batchNumber(), candidate.expiryDate(), take));
            remaining -= take;
        }

        return new AllocationResult(allocations, remaining, blockedExpired, blockedRecalled);
    }
}
