# PharmaSync — Spring Boot Multi-Module Project

Multi-module Maven project (`shared-domain`, `head-office`, `branch-pos`) built with **Java 21** and **Spring Boot 4.0**.

## Option A: Run Directly on Laptop (No Docker / No PostgreSQL Needed)
Requirements installed on your laptop:
- **JDK 21** (Eclipse Temurin or Oracle JDK 21)
- **Maven 3.9+** (or **IntelliJ IDEA Community Edition**, which includes Maven)

1. Open two terminals inside `pharmasync-springboot/`:
   - **Terminal 1 (Head Office on port 8080, uses embedded H2 `dev` profile):**
     ```bash
     mvn -pl head-office spring-boot:run
     ```
   - **Terminal 2 (Branch POS on port 8081, uses embedded H2):**
     ```bash
     mvn -pl branch-pos spring-boot:run
     ```
2. Open the Branch POS counter in your browser: `http://localhost:8081/`
3. Open Head Office Swagger / OpenAPI UI: `http://localhost:8080/swagger-ui.html`
4. Run all JUnit 5 & ArchUnit architecture tests:
   ```bash
   mvn test
   ```

## Option B: Run Everything with One Command (Docker Compose + PostgreSQL)
```bash
docker compose up --build
```
