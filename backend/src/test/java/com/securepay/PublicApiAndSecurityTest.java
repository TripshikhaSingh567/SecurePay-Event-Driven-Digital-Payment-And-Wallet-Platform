package com.securepay;

import com.securepay.common.config.SecurityConfig;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.oauth2.core.OAuth2TokenValidatorResult;
import org.springframework.security.oauth2.jwt.BadJwtException;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.hasItem;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@Import(TestcontainersConfiguration.class)
class PublicApiAndSecurityTest {

    @MockitoBean
    private JwtDecoder jwtDecoder;

    @Autowired
    private MockMvc mockMvc;

    @Test
    void publicPingShouldReturn200AndPong() throws Exception {
        mockMvc.perform(get("/api/public/ping"))
                .andExpect(status().isOk())
                .andExpect(header().exists("X-Correlation-Id"))
                .andExpect(jsonPath("$.status").value("UP"))
                .andExpect(jsonPath("$.message").value("pong"));
    }

    @Test
    void protectedEndpointWithoutTokenShouldReturn401StandardError() throws Exception {
        mockMvc.perform(get("/api/wallet/balance"))
                .andExpect(status().isUnauthorized())
                .andExpect(header().string("Content-Type", "application/json;charset=UTF-8"))
                .andExpect(header().exists("X-Correlation-Id"))
                .andExpect(jsonPath("$.status").value(401))
                .andExpect(jsonPath("$.code").value("UNAUTHORIZED"))
                .andExpect(jsonPath("$.message", containsString("authentication is required")))
                .andExpect(jsonPath("$.correlationId").isNotEmpty());
    }

    @Test
    void getMeWithoutTokenShouldReturn401() throws Exception {
        mockMvc.perform(get("/api/me"))
                .andExpect(status().isUnauthorized())
                .andExpect(header().string("Content-Type", "application/json;charset=UTF-8"))
                .andExpect(header().exists("X-Correlation-Id"))
                .andExpect(jsonPath("$.status").value(401))
                .andExpect(jsonPath("$.code").value("UNAUTHORIZED"))
                .andExpect(jsonPath("$.message", containsString("authentication is required")))
                .andExpect(jsonPath("$.correlationId").isNotEmpty());
    }

    @Test
    void getMeWithValidCustomerTokenShouldReturn200() throws Exception {
        mockMvc.perform(get("/api/me")
                        .with(jwt().jwt(builder -> builder
                                .subject("sub-cust-001")
                                .claim("email", "test.customer@example.com")
                                .claim("realm_access", Map.of("roles", List.of("CUSTOMER")))
                                .audience(List.of("securepay-api"))
                        ).authorities(new SimpleGrantedAuthority("ROLE_CUSTOMER"))))
                .andExpect(status().isOk())
                .andExpect(header().string("Content-Type", containsString("application/json")))
                .andExpect(jsonPath("$.sub").value("sub-cust-001"))
                .andExpect(jsonPath("$.email").value("test.customer@example.com"))
                .andExpect(jsonPath("$.roles", hasItem("CUSTOMER")));
    }

    @Test
    void wrongAudienceTokenShouldBeRejectedWith401() throws Exception {
        when(jwtDecoder.decode("wrong-aud-token"))
                .thenThrow(new BadJwtException("The token audience does not contain expected audience: securepay-api"));

        mockMvc.perform(get("/api/me").header("Authorization", "Bearer wrong-aud-token"))
                .andExpect(status().isUnauthorized())
                .andExpect(header().string("Content-Type", "application/json;charset=UTF-8"))
                .andExpect(header().exists("X-Correlation-Id"))
                .andExpect(jsonPath("$.status").value(401))
                .andExpect(jsonPath("$.code").value("UNAUTHORIZED"))
                .andExpect(jsonPath("$.message", containsString("authentication is required")));
    }

    @Test
    void audienceValidatorShouldRejectTokenWithoutSecurepayApiAudience() {
        SecurityConfig.AudienceValidator validator = new SecurityConfig.AudienceValidator("securepay-api");
        Jwt wrongAudJwt = Jwt.withTokenValue("mock")
                .header("alg", "none")
                .audience(List.of("other-api"))
                .build();
        OAuth2TokenValidatorResult result = validator.validate(wrongAudJwt);
        assertThat(result.hasErrors()).isTrue();
    }

    @Test
    void customerTokenOnAdminEndpointShouldReturn403() throws Exception {
        mockMvc.perform(get("/api/admin/dashboard")
                        .with(jwt().jwt(builder -> builder
                                .subject("sub-cust-001")
                                .claim("email", "test.customer@example.com")
                                .claim("realm_access", Map.of("roles", List.of("CUSTOMER")))
                                .audience(List.of("securepay-api"))
                        ).authorities(new SimpleGrantedAuthority("ROLE_CUSTOMER"))))
                .andExpect(status().isForbidden())
                .andExpect(header().string("Content-Type", "application/json;charset=UTF-8"))
                .andExpect(header().exists("X-Correlation-Id"))
                .andExpect(jsonPath("$.status").value(403))
                .andExpect(jsonPath("$.code").value("ACCESS_DENIED"))
                .andExpect(jsonPath("$.message", containsString("Access is denied")));
    }
}
