package com.pharmasync.headoffice.repository;

import com.pharmasync.headoffice.entity.BranchEntity;
import org.springframework.data.jpa.repository.JpaRepository;

public interface BranchRepository extends JpaRepository<BranchEntity, String> {}
