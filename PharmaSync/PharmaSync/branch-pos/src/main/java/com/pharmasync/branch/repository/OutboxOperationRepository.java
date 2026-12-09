package com.pharmasync.branch.repository;

import com.pharmasync.branch.entity.OutboxOperationEntity;
import java.util.List;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;

public interface OutboxOperationRepository extends JpaRepository<OutboxOperationEntity, String> {
    List<OutboxOperationEntity> findBySyncedFalseOrderByLogicalClockAsc(Pageable pageable);
    long countBySyncedFalse();
    List<OutboxOperationEntity> findTop20ByOrderByLogicalClockDesc();
}
