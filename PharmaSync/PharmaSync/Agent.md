# Agent Instructions — PharmaSync

## 1. Role & Architecture Boundaries
You are the engineering agent maintaining the **PharmaSync** multi-module Spring Boot 4.0 / Java 21 repository. Respect module boundaries strictly (enforced by `ArchitectureRulesTest` via ArchUnit):
1. `shared-domain` MUST remain framework-agnostic (only `jakarta.validation-api` allowed; zero Spring or JPA dependencies).
2. `head-office` controllers MUST call `service` classes and NEVER access repositories directly or expose internal entities without pagination.
3. `branch-pos` MUST NEVER require live connectivity to `head-office` for counter checkouts, returns, stock receipts, or cycle counts; every mutation writes to local H2 first.

## 2. Domain Invariants (Never Violate)
- **Stock Ledger Formula:** Every batch balance MUST equal `receipts - sales + transfersIn - transfersOut + adjustments`. Never overwrite stock totals directly.
- **Safety Gate (QA4):**
  - Never allocate `EXPIRED`, `RECALLED`, or `QUARANTINED` batches in `FefoBatchPickingStrategy`.
  - Never complete a `prescriptionOnly` sale without `prescriberRegNo`, `patientName`, and `prescriptionDate`.
- **Idempotency (FR4, QA5):** Every branch operation carries a globally unique `opId` and monotonic `logicalClock`. `SyncService` must safely ignore replayed `opId`s without failing or double-deducting.
- **Conflict Rules (FR5):**
  - Stale price offline sale → sale stands, `PRICE_VARIANCE` conflict recorded.
  - Negative stock after sync → `NEGATIVE_STOCK_COUNT_TASK` created.
  - Sale after recall timestamp → `POST_RECALL_SALE` flagged.
  - Transfer quantity mismatch → `TRANSFER_DISCREPANCY` flagged.

## 3. Coding & API Standards (C1–C4)
- Java 21 records for DTOs and validated `@ConfigurationProperties`.
- Return errors as RFC 9457 `ProblemDetail` via `GlobalExceptionHandler`.
- Paginate all list endpoints with Spring `Pageable`.
- Never commit secrets or hardcoded credentials; use environment variables with safe local `dev` defaults.

## 4. Verification Commands
- Run all unit, integration, and ArchUnit tests: `mvn test`
- Run Head Office (`dev` H2): `mvn -pl head-office spring-boot:run`
- Run Branch POS: `mvn -pl branch-pos spring-boot:run`
- Run full stack (PostgreSQL + both apps): `docker compose up --build`
