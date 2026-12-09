package com.pharmasync.branch;

import com.pharmasync.branch.config.BranchProperties;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.scheduling.annotation.EnableScheduling;

@SpringBootApplication
@EnableScheduling
@EnableConfigurationProperties(BranchProperties.class)
public class BranchPosApplication {
    public static void main(String[] args) {
        SpringApplication.run(BranchPosApplication.class, args);
    }
}
