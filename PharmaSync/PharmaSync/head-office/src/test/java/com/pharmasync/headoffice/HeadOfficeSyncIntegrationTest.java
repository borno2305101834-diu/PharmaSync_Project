package com.pharmasync.headoffice;

import com.pharmasync.domain.dto.SyncDtos.OperationCommandDto;
import com.pharmasync.domain.dto.SyncDtos.OperationPayloadDto;
import com.pharmasync.domain.dto.SyncDtos.SaleItemDto;
import com.pharmasync.domain.dto.SyncDtos.SyncPushRequest;
import com.pharmasync.domain.model.OperationType;
import com.pharmasync.domain.model.PackUnit;
import com.pharmasync.headoffice.repository.BatchLedgerRepository;
import com.pharmasync.headoffice.service.SyncService;
import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;

import static org.assertj.core.api.Assertions.assertThat;

@SpringBootTest
class HeadOfficeSyncIntegrationTest {

    @Autowired
    private SyncService syncService;

    @Autowired
    private BatchLedgerRepository batchRepository;

    @Test
    void idempotentSyncPreventsDuplicateDeductions() {
        String opId = "OP-TEST-IDEM-001";
        var cmd = new OperationCommandDto(
            opId,
            "BR-DHK-01",
            101L,
            Instant.now(),
            OperationType.SALE,
            new OperationPayloadDto(
                "RCP-TEST-101",
                "Dhaka Metro",
                List.of(new SaleItemDto(
                    "MED-PARA-500",
                    "Napa Extra",
                    "NAP-27A",
                    LocalDate.now().plusDays(365),
                    PackUnit.STRIP,
                    1,
                    10,
                    BigDecimal.valueOf(0.08),
                    false
                )),
                null,
                "MED-PARA-500",
                "NAP-27A",
                null,
                null,
                null,
                null,
                null
            )
        );

        var first = syncService.processPush(new SyncPushRequest("BR-DHK-01", 101L, 0, List.of(cmd)));
        var second = syncService.processPush(new SyncPushRequest("BR-DHK-01", 101L, 0, List.of(cmd)));

        assertThat(first.newlyAccepted()).isEqualTo(1);
        assertThat(second.newlyAccepted()).isZero();
        assertThat(second.duplicatesSkipped()).isEqualTo(1);

        var batch = batchRepository.findByBranchIdAndMedicineIdAndBatchNumber(
            "BR-DHK-01", "MED-PARA-500", "NAP-27A"
        ).orElseThrow();
        assertThat(batch.getSalesTablets()).isEqualTo(10);
    }
}
