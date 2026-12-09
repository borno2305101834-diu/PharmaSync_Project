# Project Memory — PharmaSync

## Active Decisions & Context
- **Stack:** Java 21, Spring Boot 4.0.0, Maven multi-module (`shared-domain`, `head-office`, `branch-pos`).
- **Database Profiles:**
  - `head-office` defaults to `dev` profile (`H2` file DB `./data/headoffice-db`) so the system runs on any laptop without installing PostgreSQL.
  - `prod` profile switches `head-office` to PostgreSQL 16 (`docker-compose.yml`).
  - `branch-pos` always uses embedded H2 (`./data/branch-{id}`) for offline availability.
- **Ports & Auth:**
  - `head-office` runs on `:8080`, authenticated via `X-Branch-Key` header (`ROLE_BRANCH`).
  - `branch-pos` runs on `:8081` with Thymeleaf counter UI at `/`.

## Seeded Test Dataset
- **Branches:** `BR-DHK-01` (Dhaka Metro), `BR-CTG-02` (Chattogram), `BR-SYL-03` (Sylhet).
- **Medicines:**
  - `MED-AMOX-500` (`Moxacil 500`, Prescription-Only, 10 strips × 10 tab)
  - `MED-PARA-500` (`Napa Extra`, OTC, 20 strips × 10 tab)
- **Batches in `BR-DHK-01`:**
  - `AMX-26A` (expires +40 days — near expiry, picked first by FEFO)
  - `AMX-25X` (expired -15 days — strictly blocked from sale)
  - `NAP-27A` (expires +365 days — healthy active stock)

## Patterns Implemented
- **Command:** `OutboxOperationEntity` + `OperationCommandDto`
- **Strategy:** `BatchPickingStrategy` / `FefoBatchPickingStrategy`
- **State:** `BatchStatus` + `BatchStateMachine`
- **Composite:** `PackHierarchy` (`Box -> Strip -> Tablet`)
- **Observer:** `ApplicationEventPublisher` + `RecallIssuedEvent`
- **Repository & Unit of Work:** Spring Data JPA + `@Transactional`
- **Adapter:** `BarcodeScannerAdapter` + `ReceiptPrinterAdapter`

## Known Scope Boundaries
- Out of scope per spec: payment terminal hardware, government drug-database APIs, accounting ledgers, home delivery, and native mobile apps.
