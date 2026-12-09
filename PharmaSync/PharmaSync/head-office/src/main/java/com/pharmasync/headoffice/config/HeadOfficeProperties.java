package com.pharmasync.headoffice.config;

import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.validation.annotation.Validated;

@Validated
@ConfigurationProperties(prefix = "pharmasync.headoffice")
public record HeadOfficeProperties(
    @NotBlank String branchApiKey,
    @Min(1) int expiryWarningDays
) {}
