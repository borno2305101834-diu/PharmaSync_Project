package com.pharmasync.headoffice;

import com.pharmasync.headoffice.config.HeadOfficeProperties;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.context.properties.EnableConfigurationProperties;

@SpringBootApplication
@EnableConfigurationProperties(HeadOfficeProperties.class)
public class HeadOfficeApplication {
    public static void main(String[] args) {
        SpringApplication.run(HeadOfficeApplication.class, args);
    }
}
