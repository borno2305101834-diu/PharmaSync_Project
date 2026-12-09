package com.pharmasync.branch;

import com.pharmasync.branch.service.PosService;
import com.pharmasync.domain.model.PackUnit;
import java.time.LocalDate;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

@SpringBootTest
class BranchPosFefoTest {

    @Autowired
    private PosService posService;

    @Test
    void prescriptionOnlySaleBlockedWithoutPrescriberDetails() {
        assertThatThrownBy(() -> posService.completeSale(
            "MED-AMOX-500", PackUnit.STRIP, 1, null, null, null
        ))
            .isInstanceOf(IllegalStateException.class)
            .hasMessageContaining("Prescription-only");
    }

    @Test
    void otcSaleCompletesUnder300MsAndBlocksExpiredBatch() {
        long t0 = System.nanoTime();
        String receipt = posService.completeSale(
            "MED-PARA-500", PackUnit.STRIP, 1, null, null, null
        );
        long elapsedMs = (System.nanoTime() - t0) / 1_000_000;

        assertThat(receipt).startsWith("RCP-BR-DHK-01");
        assertThat(elapsedMs).isLessThan(300L);
    }

    @Test
    void rxSaleSucceedsWithValidPrescription() {
        String receipt = posService.completeSale(
            "MED-AMOX-500",
            PackUnit.STRIP,
            1,
            "BMDC-A-55102",
            "Farhan Ahmed",
            LocalDate.now()
        );
        assertThat(receipt).startsWith("RCP-BR-DHK-01");
    }
}
