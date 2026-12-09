package com.pharmasync.domain.pattern;

import com.pharmasync.domain.model.BatchStatus;
import java.time.LocalDate;

/**
 * State Pattern: Resolves effective batch sellability and enforces safety rules (QA4).
 */
public final class BatchStateMachine {

    private BatchStateMachine() {}

    public static BatchStatus resolveEffectiveStatus(
        BatchStatus storedStatus,
        LocalDate expiryDate,
        LocalDate today
    ) {
        if (storedStatus == BatchStatus.RECALLED) {
            return BatchStatus.RECALLED;
        }
        if (storedStatus == BatchStatus.QUARANTINED) {
            return BatchStatus.QUARANTINED;
        }
        if (expiryDate.isBefore(today)) {
            return BatchStatus.EXPIRED;
        }
        return BatchStatus.ACTIVE;
    }

    public static boolean isSellable(BatchStatus storedStatus, LocalDate expiryDate, LocalDate today) {
        return resolveEffectiveStatus(storedStatus, expiryDate, today) == BatchStatus.ACTIVE;
    }
}
