package com.pharmasync.branch.repository;

import com.pharmasync.branch.entity.LocalBatchEntity;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;

public interface LocalBatchRepository extends JpaRepository<LocalBatchEntity, Long> {
    List<LocalBatchEntity> findByMedicineId(String medicineId);
    List<LocalBatchEntity> findByBatchNumber(String batchNumber);
}
