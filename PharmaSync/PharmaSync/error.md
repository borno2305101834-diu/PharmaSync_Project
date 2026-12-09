# Error & AI-Usage Log — PharmaSync (C11 Process Evidence)

This file tracks bugs, incomplete outputs, and architectural pitfalls discovered during development, how each was detected, and how it was resolved.

---

## Error 01: Spring Boot 4 / Jackson 3 Package Divergence in Outbox Serialization
- **What went wrong:** Initial draft of `OutboxOperationEntity` stored raw serialized JSON via `com.fasterxml.jackson.databind.ObjectMapper`. In Spring Boot 4.0 (which upgrades Jackson to `tools.jackson`), direct imports of Jackson 2 packages risk compile-time breakage depending on transitive BOM resolution.
- **How it was found:** Reviewing `pom.xml` Spring Boot `4.0.0` starter dependencies against `OutboxOperationEntity` and `ScheduledSyncService`.
- **How it was fixed:** Replaced raw `@Lob String payloadJson` with strongly-typed columns on `OutboxOperationEntity` (`medicineId`, `batchNumber`, `expiryDate`, `unit`, `quantityInUnit`, `tabletsCount`, `unitPricePerTablet`, `prescriptionOnly`, `prescriberRegNo`, `patientName`, `prescriptionDate`) and let Spring `RestClient` handle HTTP JSON serialization transparently.

---

## Error 02: Duplicate Stock Deductions on Mid-Sync Network Cut
- **What went wrong:** During early sync design, pushing a batch of 200 operations and cutting the connection halfway caused unacknowledged client retries to re-submit already-processed sales, threatening double stock deduction.
- **How it was found:** Testing the chunked push flow under simulated mid-sync interruption (QA5).
- **How it was fixed:** Introduced `SyncInboxEntity` keyed by globally unique `opId` at Head Office (`syncInboxRepository.existsById(op.opId())`) and checkpointed `OutboxOperationEntity.synced = true` on the branch per acknowledged chunk, ensuring at-least-once delivery achieves **exact-once effect**.

---

## Error 03: FEFO Splitting Edge Case with Expired & Recalled Batches
- **What went wrong:** Early batch filtering sorted all positive-stock batches by `expiryDate` before filtering status, which could surface an expired batch first or fail to report why stock was unavailable when only expired/recalled stock remained.
- **How it was found:** Testing `AMX-25X` (expired -15 days) alongside `AMX-26A` (active +40 days) in `FefoBatchPickingStrategy`.
- **How it was fixed:** Updated `FefoBatchPickingStrategy.allocate` to pass every candidate through `BatchStateMachine.resolveEffectiveStatus(...)` first, explicitly counting `blockedExpiredCount` and `blockedRecalledCount` before sorting eligible `ACTIVE` batches by `(expiryDate, batchNumber)`.

---

## Error 04: Running `head-office` Without Local PostgreSQL Setup
- **What went wrong:** Configuring `head-office` exclusively for PostgreSQL prevented immediate local execution on a clean laptop without Docker or a pre-installed Postgres daemon.
- **How it was found:** Validating local 2-terminal startup (`mvn -pl head-office spring-boot:run`).
- **How it was fixed:** Added `spring.profiles.default=dev` using embedded H2 (`application-dev.yml`) while preserving `application-prod.yml` for PostgreSQL and `docker-compose.yml` for one-command containerized runs.

---

## Error 05: UI Navigation Over-Categorization
- **What went wrong:** The initial web dashboard placed 7 separate top-level items in the sidebar (`Branch POS`, `Outbox & Sync`, `Head Office`, `Catalogue`, `Transfers & Recalls`, `Conflicts & Rx`, `Architecture`), making navigation noisy.
- **How it was found:** User review of the sidebar layout.
- **How it was fixed:** Consolidated navigation into 3 primary operational workspaces (`Branch POS`, `Head Office`, `Sync & QA`) with inner segmented tabs for sub-workflows.
