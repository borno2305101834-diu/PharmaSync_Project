package com.pharmasync.headoffice.repository;

import com.pharmasync.headoffice.entity.ConflictEntity;
import org.springframework.data.jpa.repository.JpaRepository;

public interface ConflictRepository extends JpaRepository<ConflictEntity, Long> {}
