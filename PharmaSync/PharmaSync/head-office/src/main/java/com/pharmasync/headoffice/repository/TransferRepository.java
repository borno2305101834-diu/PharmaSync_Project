package com.pharmasync.headoffice.repository;

import com.pharmasync.headoffice.entity.TransferEntity;
import org.springframework.data.jpa.repository.JpaRepository;

public interface TransferRepository extends JpaRepository<TransferEntity, String> {}
