# PharmaSync — Master Implementation & Architecture Plan

## 1. Project Overview
**PharmaSync** is an offline-first inventory and point-of-sale platform for multi-branch pharmacy chains, built for **CSE 444: Software Architecture and Design Patterns** (Project 5).

### Core Objectives
- **Offline Continuity (FR3, QA1):** Branches operate up to 72 hours offline with zero server connectivity, handling sales, returns, stock receipts, physical counts, and thermal receipts (mock printer adapter).
- **Zero Lost or Duplicated Sales (FR4, QA5):** Every mutation is recorded as an immutable `OperationCommand` in an append-only outbox with Lamport logical clocks and pushed in resumable, idempotent chunks (`opId` deduplication).
- **Medicine Safety & FEFO (FR2, FR7, FR8, QA4):** First-Expiry-First-Out batch picking, hard blocks on expired and recalled batches, 90-day near-expiry reporting, and mandatory prescription verification for controlled medicines.
- **Deterministic Convergence (FR5, QA2):** All branches and Head Office converge on the exact batch ledger invariant:
  `OnHand = Receipts - Sales + TransfersIn - TransfersOut + Adjustments`.

---

## 2. Repository & Module Structure
```text
PharmaSync/
├── plan.md
└── PharmaSync/
    ├── Agent.md
    ├── memory.md
    ├── error.md
    ├── pom.xml
    ├── docker-compose.yml
    ├── shared-domain/     # PackHierarchy, BatchStateMachine, FEFO Strategy, Sync DTOs
    ├── head-office/       # Central Inventory Service, Security, Sync Inbox, Recalls, Transfers
    ├── branch-pos/        # Offline Branch POS, Embedded H2, Outbox, RestClient Sync, Thymeleaf
    ├── scripts/           # k6 QA load test script
    └── docs/              # C4 diagrams, ADRs, Pattern Justification Table
```

---

## 3. Phased Execution Plan

### Phase 1: Shared Domain Kernel (`shared-domain`)
- [x] Implement **Composite Pattern** (`PackHierarchy`: `Box -> Strip -> Tablet` unit conversion & regional pricing).
- [x] Implement **State Pattern** (`BatchStatus`: `ACTIVE`, `QUARANTINED`, `RECALLED`, `EXPIRED` + `BatchStateMachine`).
- [x] Implement **Strategy Pattern** (`BatchPickingStrategy` & `FefoBatchPickingStrategy`).
- [x] Implement **Command & Adapter Contracts** (`SyncDtos`, `OperationType`, `BarcodeScannerAdapter`, `ReceiptPrinterAdapter`).

### Phase 2: Head Office Central Service (`head-office`)
- [x] Configure multi-profile setup (`dev` with H2 for zero-setup laptop run, `prod` with PostgreSQL + Docker Compose).
- [x] Implement `@ConfigurationProperties` (`HeadOfficeProperties`) with Jakarta Bean Validation.
- [x] Implement Spring Security device API-key filter (`X-Branch-Key`) and RFC 9457 `ProblemDetail` exception handler.
- [x] Implement `SyncService` with idempotent `SyncInboxEntity` (`opId` check), deterministic conflict detection (`PRICE_VARIANCE`, `NEGATIVE_STOCK_COUNT_TASK`, `POST_RECALL_SALE`, `TRANSFER_DISCREPANCY`), and `ApplicationEventPublisher` (**Observer Pattern**) for recalls.
- [x] Expose paginated REST APIs + OpenAPI (`springdoc`) + Spring Boot Actuator probes.

### Phase 3: Offline Branch POS (`branch-pos`)
- [x] Configure embedded H2 file database (`./data/branch-{id}`) so POS starts offline.
- [x] Implement `PosService` enforcing FEFO picking, Rx-only verification gate, and append-only `OutboxOperationEntity` persistence.
- [x] Implement `ScheduledSyncService` using Spring `RestClient` for chunked outbox push and catalogue/recall pull.
- [x] Build Spring MVC + Thymeleaf counter screen (`templates/pos.html`).

### Phase 4: Verification, Architecture Rules & QA Scripts
- [x] JUnit 5 tests (`HeadOfficeSyncIntegrationTest`, `BranchPosFefoTest`).
- [x] ArchUnit layered boundary enforcement (`ArchitectureRulesTest`).
- [x] `k6` load & latency script (`scripts/k6-qa-load.js`) validating `<300ms` p95.
- [x] C4 diagrams, 4 ADRs, and C8 Pattern Justification matrix (`docs/ARCHITECTURE.md`).
