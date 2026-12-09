# PharmaSync — Architecture Documentation (C7 & C8)

## C4 Context & Container Diagram
```mermaid
flowchart LR
    Cashier[Branch Cashier / Pharmacist] --> BranchApp[branch-pos\nSpring Boot 4 + Thymeleaf + Embedded H2]
    BranchApp -->|Offline Operations| LocalH2[(Embedded H2\nOutbox + Local Batches)]
    BranchApp -->|HTTPS RestClient Sync\nX-Branch-Key| HeadOffice[head-office\nSpring Boot 4 + Spring Security]
    HeadOffice --> CentralDB[(PostgreSQL / Dev H2\nLedger + SyncInbox + Recalls)]
    Manager[Head Office Operations] --> HeadOffice
```

## Architecture Decision Records (ADRs)
1. **ADR-01 (AP over CP at Branches):** Branches write locally to embedded H2 so checkout stays under 300ms during 72h outages. Trade-off: stale central price changes require deterministic conflict reconciliation on sync.
2. **ADR-02 (Append-Only Operation Outbox + Lamport Clocks):** Mutations append immutable `OperationCommand` entries rather than overwriting rows, guaranteeing zero lost or duplicated sales across 256 kbps mid-sync cuts.
3. **ADR-03 (Ledger Formula Invariant):** `OnHand = Receipts - Sales + TransfersIn - TransfersOut + Adjustments`. Converges identically across all branches after chaos runs.
4. **ADR-04 (Shared Domain Module):** `shared-domain` houses pure Java PackHierarchy, BatchStateMachine, and FEFO strategy so branch and head-office rules cannot drift.

## Pattern Justification Matrix (C8)
| Pattern | Requirement | Participating Classes | Alternative Rejected |
|---|---|---|---|
| Command | FR3, FR4, QA1, QA5 | `OutboxOperationEntity`, `OperationCommandDto` | Mutable row overwrites (loses history & breaks idempotency) |
| Strategy | FR2, FR5, QA2, QA4 | `BatchPickingStrategy`, `FefoBatchPickingStrategy` | Inline if-else picking inside controller |
| State | FR2, FR7, QA4 | `BatchStatus`, `BatchStateMachine` | Unvalidated boolean flags (`expired`, `recalled`) |
| Composite | FR1 (Box/Strip/Tablet) | `PackHierarchy` | Separate SKU rows per pack unit |
| Observer | FR1, FR7 | `ApplicationEventPublisher`, `RecallIssuedEvent` | Polling every second from branches |
| Repository / UoW | FR3, FR4 | Spring Data JPA Repositories + `@Transactional` | Raw JDBC manual transactions |
| Adapter | FR3 | `BarcodeScannerAdapter`, `ReceiptPrinterAdapter` | Direct vendor SDK coupling |
