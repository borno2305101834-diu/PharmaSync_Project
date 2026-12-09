package com.pharmasync.headoffice.repository;

import com.pharmasync.headoffice.entity.PrescriptionRegisterEntity;
import org.springframework.data.jpa.repository.JpaRepository;

public interface PrescriptionRegisterRepository extends JpaRepository<PrescriptionRegisterEntity, Long> {}
