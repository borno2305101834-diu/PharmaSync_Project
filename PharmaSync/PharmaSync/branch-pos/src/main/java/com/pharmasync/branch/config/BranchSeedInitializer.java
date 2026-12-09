package com.pharmasync.branch.config;

import com.pharmasync.branch.entity.LocalBatchEntity;
import com.pharmasync.branch.entity.LocalMedicineEntity;
import com.pharmasync.branch.repository.LocalBatchRepository;
import com.pharmasync.branch.repository.LocalMedicineRepository;
import com.pharmasync.domain.model.BatchStatus;
import java.math.BigDecimal;
import java.time.LocalDate;
import org.springframework.boot.CommandLineRunner;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

@Configuration
public class BranchSeedInitializer {

    @Bean
    CommandLineRunner seedBranchLocalDb(
        LocalMedicineRepository medicines,
        LocalBatchRepository batches
    ) {
        return args -> {
            if (medicines.count() > 0) return;

            medicines.save(new LocalMedicineEntity(
                "MED-AMOX-500", "8901100100011", "Amoxicillin Trihydrate", "Moxacil 500", "500mg",
                10, 10, true, BigDecimal.valueOf(0.28)
            ));
            medicines.save(new LocalMedicineEntity(
                "MED-PARA-500", "8901100100035", "Paracetamol", "Napa Extra", "500mg",
                20, 10, false, BigDecimal.valueOf(0.08)
            ));

            batches.save(new LocalBatchEntity(
                "MED-AMOX-500", "AMX-26A", LocalDate.now().plusDays(40), BatchStatus.ACTIVE, 300
            ));
            batches.save(new LocalBatchEntity(
                "MED-AMOX-500", "AMX-25X", LocalDate.now().minusDays(15), BatchStatus.ACTIVE, 50
            ));
            batches.save(new LocalBatchEntity(
                "MED-PARA-500", "NAP-27A", LocalDate.now().plusDays(365), BatchStatus.ACTIVE, 2000
            ));
        };
    }
}
