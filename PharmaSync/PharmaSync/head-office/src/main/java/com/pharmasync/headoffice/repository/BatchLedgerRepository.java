package com.pharmasync.headoffice.repository;

import com.pharmasync.headoffice.entity.BatchLedgerEntity;
import java.util.List;
import java.util.Optional;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;

public interface BatchLedgerRepository extends JpaRepository<BatchLedgerEntity, Long> {
    Optional<BatchLedgerEntity> findByBranchIdAndMedicineIdAndBatchNumber(
        String branchId,
        String medicineId,
        String batchNumber
    );
    List<BatchLedgerEntity> findByBatchNumber(String batchNumber);
    Page<BatchLedgerEntity> findByBranchId(String branchId, Pageable pageable);
}
