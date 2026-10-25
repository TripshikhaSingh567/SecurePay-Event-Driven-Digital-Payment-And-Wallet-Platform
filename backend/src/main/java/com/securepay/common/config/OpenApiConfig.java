package com.securepay.common.config;

import io.swagger.v3.oas.models.Components;
import io.swagger.v3.oas.models.OpenAPI;
import io.swagger.v3.oas.models.info.Info;
import io.swagger.v3.oas.models.security.SecurityRequirement;
import io.swagger.v3.oas.models.security.SecurityScheme;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

@Configuration
public class OpenApiConfig {

    @Bean
    public OpenAPI securePayOpenAPI() {
        return new OpenAPI()
                .info(new Info()
                        .title("SecurePay REST API")
                        .description("Test-mode digital payment, wallet, and fraud monitoring platform API")
                        .version("1.0.0"))
                .addSecurityItem(new SecurityRequirement().addList("KeycloakBearerAuth"))
                .components(new Components()
                        .addSecuritySchemes("KeycloakBearerAuth", new SecurityScheme()
                                .name("KeycloakBearerAuth")
                                .type(SecurityScheme.Type.HTTP)
                                .scheme("bearer")
                                .bearerFormat("JWT")));
    }
}
