package com.pharmasync.headoffice.repository;

import com.pharmasync.headoffice.entity.SyncInboxEntity;
import org.springframework.data.jpa.repository.JpaRepository;

public interface SyncInboxRepository extends JpaRepository<SyncInboxEntity, String> {}
