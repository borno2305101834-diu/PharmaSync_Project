package com.pharmasync.branch.config;

import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.validation.annotation.Validated;

@Validated
@ConfigurationProperties(prefix = "pharmasync.branch")
public record BranchProperties(
    @NotBlank String branchId,
    @NotBlank String region,
    @NotBlank String headOfficeUrl,
    @NotBlank String branchApiKey,
    @Min(1000) long syncIntervalMs,
    @Min(1) int syncBatchSize
) {}
