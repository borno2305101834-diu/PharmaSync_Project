package com.pharmasync.headoffice.config;

import com.pharmasync.domain.model.BatchStatus;
import com.pharmasync.headoffice.entity.BatchLedgerEntity;
import com.pharmasync.headoffice.entity.BranchEntity;
import com.pharmasync.headoffice.entity.MedicineEntity;
import com.pharmasync.headoffice.repository.BatchLedgerRepository;
import com.pharmasync.headoffice.repository.BranchRepository;
import com.pharmasync.headoffice.repository.MedicineRepository;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.Map;
import org.springframework.boot.CommandLineRunner;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

@Configuration
public class SeedDataInitializer {

    @Bean
    CommandLineRunner seedHeadOfficeData(
        BranchRepository branches,
        MedicineRepository medicines,
        BatchLedgerRepository batches
    ) {
        return args -> {
            if (branches.count() > 0) return;

            branches.save(new BranchEntity("BR-DHK-01", "DHK-01", "Dhaka Dhanmondi Flagship", "Dhaka Metro"));
            branches.save(new BranchEntity("BR-CTG-02", "CTG-02", "Chattogram Agrabad", "Chattogram"));
            branches.save(new BranchEntity("BR-SYL-03", "SYL-03", "Sylhet Zindabazar", "Sylhet"));

            medicines.save(new MedicineEntity(
                "MED-AMOX-500", "8901100100011", "Amoxicillin Trihydrate", "Moxacil 500", "500mg", "Capsule",
                10, 10, true, 5, 150,
                Map.of("Dhaka Metro", BigDecimal.valueOf(0.28), "Chattogram", BigDecimal.valueOf(0.29), "Sylhet", BigDecimal.valueOf(0.30))
            ));
            medicines.save(new MedicineEntity(
                "MED-PARA-500", "8901100100035", "Paracetamol", "Napa Extra", "500mg", "Tablet",
                20, 10, false, 3, 400,
                Map.of("Dhaka Metro", BigDecimal.valueOf(0.08), "Chattogram", BigDecimal.valueOf(0.08), "Sylhet", BigDecimal.valueOf(0.09))
            ));

            batches.save(new BatchLedgerEntity(
                "BR-DHK-01", "MED-AMOX-500", "AMX-26A",
                LocalDate.now().plusDays(40), BatchStatus.ACTIVE, BigDecimal.valueOf(0.19), 300
            ));
            batches.save(new BatchLedgerEntity(
                "BR-DHK-01", "MED-AMOX-500", "AMX-25X",
                LocalDate.now().minusDays(15), BatchStatus.ACTIVE, BigDecimal.valueOf(0.18), 50
            ));
            batches.save(new BatchLedgerEntity(
                "BR-DHK-01", "MED-PARA-500", "NAP-27A",
                LocalDate.now().plusDays(365), BatchStatus.ACTIVE, BigDecimal.valueOf(0.04), 2000
            ));
        };
    }
}
