package com.pharmasync.branch.repository;

import com.pharmasync.branch.entity.LocalMedicineEntity;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface LocalMedicineRepository extends JpaRepository<LocalMedicineEntity, String> {
    Optional<LocalMedicineEntity> findByBarcode(String barcode);
}
