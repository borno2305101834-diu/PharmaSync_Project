package com.pharmasync.headoffice.repository;

import com.pharmasync.headoffice.entity.MedicineEntity;
import org.springframework.data.jpa.repository.JpaRepository;

public interface MedicineRepository extends JpaRepository<MedicineEntity, String> {}
