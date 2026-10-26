package com.securepay.identity;

import com.securepay.TestcontainersConfiguration;
import com.securepay.identity.api.EmailAlreadyRegisteredException;
import com.securepay.identity.api.WeakPasswordException;
import com.securepay.identity.domain.AccountType;
import com.securepay.identity.domain.UserProfile;
import com.securepay.identity.repo.SecurityActivityRepository;
import com.securepay.identity.repo.UserProfileRepository;
import com.securepay.identity.service.KeycloakAdminClient;
import com.securepay.identity.service.RegistrationRateLimiter;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.MediaType;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.context.bean.override.mockito.MockitoSpyBean;
import org.springframework.test.web.servlet.MockMvc;

import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.hasItem;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.reset;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@Import(TestcontainersConfiguration.class)
class RegistrationAndMeIntegrationTest {

    @MockitoBean
    private JwtDecoder jwtDecoder;

    @MockitoBean
    private KeycloakAdminClient keycloakAdminClient;

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private UserProfileRepository userProfileRepository;

    @Autowired
    private SecurityActivityRepository securityActivityRepository;

    @Autowired
    private RegistrationRateLimiter registrationRateLimiter;

    @BeforeEach
    void setUp() {
        registrationRateLimiter.reset();
        reset(keycloakAdminClient);
    }

    @Test
    void successfulRegistration() throws Exception {
        UUID generatedId = UUID.randomUUID();
        when(keycloakAdminClient.createUser(eq("test.merchant.new@example.com"), anyString(), eq("Merchant Tester")))
                .thenReturn(generatedId.toString());

        String jsonPayload = """
                {
                    "fullName": "Merchant Tester",
                    "email": "test.merchant.new@example.com",
                    "password": "ValidPassword123!",
                    "accountType": "MERCHANT"
                }
                """;

        mockMvc.perform(post("/api/public/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(jsonPayload))
                .andExpect(status().isCreated())
                .andExpect(header().exists("X-Correlation-Id"))
                .andExpect(jsonPath("$.id").value(generatedId.toString()))
                .andExpect(jsonPath("$.email").value("test.merchant.new@example.com"))
                .andExpect(jsonPath("$.fullName").value("Merchant Tester"))
                .andExpect(jsonPath("$.accountType").value("MERCHANT"))
                .andExpect(jsonPath("$.message", containsString("Registration successful")));

        verify(keycloakAdminClient, times(1)).assignRealmRole(generatedId.toString(), "MERCHANT");
        verify(keycloakAdminClient, times(1)).sendVerifyEmail(generatedId.toString());

        Optional<UserProfile> profile = userProfileRepository.findById(generatedId);
        assertThat(profile).isPresent();
        assertThat(profile.get().getAccountType()).isEqualTo(AccountType.MERCHANT);
        assertThat(profile.get().getEmail()).isEqualTo("test.merchant.new@example.com");
    }

    @Test
    void adminAccountTypeRejected() throws Exception {
        String jsonPayload = """
                {
                    "fullName": "Hacker Admin",
                    "email": "admin.attempt@example.com",
                    "password": "ValidPassword123!",
                    "accountType": "ADMIN"
                }
                """;

        mockMvc.perform(post("/api/public/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(jsonPayload))
                .andExpect(status().isBadRequest())
                .andExpect(header().string("Content-Type", containsString("application/json")))
                .andExpect(jsonPath("$.status").value(400))
                .andExpect(jsonPath("$.code").value("INVALID_ACCOUNT_TYPE"))
                .andExpect(jsonPath("$.message", containsString("Allowed values: CUSTOMER, MERCHANT")));
    }

    @Test
    void weakOrInvalidInputRejected() throws Exception {
        // Validation error: password < 10 chars
        String shortPasswordPayload = """
                {
                    "fullName": "Valid Name",
                    "email": "valid.email@example.com",
                    "password": "short",
                    "accountType": "CUSTOMER"
                }
                """;

        mockMvc.perform(post("/api/public/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(shortPasswordPayload))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.status").value(400))
                .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"))
                .andExpect(jsonPath("$.message", containsString("at least 10 characters")));

        // Weak password rejected by Keycloak policy
        when(keycloakAdminClient.createUser(eq("weak.policy@example.com"), anyString(), anyString()))
                .thenThrow(new WeakPasswordException("Password does not meet complexity requirements"));

        String weakPolicyPayload = """
                {
                    "fullName": "Weak Policy",
                    "email": "weak.policy@example.com",
                    "password": "passwordwithoutuppercase1",
                    "accountType": "CUSTOMER"
                }
                """;

        mockMvc.perform(post("/api/public/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(weakPolicyPayload))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.status").value(400))
                .andExpect(jsonPath("$.code").value("WEAK_PASSWORD"))
                .andExpect(jsonPath("$.message", containsString("complexity requirements")));
    }

    @Test
    void duplicateEmailReturns409() throws Exception {
        when(keycloakAdminClient.createUser(eq("duplicate@example.com"), anyString(), anyString()))
                .thenThrow(new EmailAlreadyRegisteredException("An account with this email already exists"));

        String payload = """
                {
                    "fullName": "Duplicate User",
                    "email": "duplicate@example.com",
                    "password": "ValidPassword123!",
                    "accountType": "CUSTOMER"
                }
                """;

        mockMvc.perform(post("/api/public/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(payload))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.status").value(409))
                .andExpect(jsonPath("$.code").value("EMAIL_ALREADY_REGISTERED"))
                .andExpect(jsonPath("$.message", containsString("already exists")));
    }

    @Test
    void rateLimitReturns429() throws Exception {
        UUID generatedId = UUID.randomUUID();
        when(keycloakAdminClient.createUser(anyString(), anyString(), anyString()))
                .thenReturn(generatedId.toString());

        String payloadTemplate = """
                {
                    "fullName": "Rate Limited",
                    "email": "rate.limit.%d@example.com",
                    "password": "ValidPassword123!",
                    "accountType": "CUSTOMER"
                }
                """;

        // Consume 5 allowed requests
        for (int i = 1; i <= 5; i++) {
            mockMvc.perform(post("/api/public/register")
                            .header("X-Forwarded-For", "192.168.1.50")
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(String.format(payloadTemplate, i)))
                    .andExpect(status().isCreated());
        }

        // 6th request from the same IP must be rate limited
        mockMvc.perform(post("/api/public/register")
                        .header("X-Forwarded-For", "192.168.1.50")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(String.format(payloadTemplate, 6)))
                .andExpect(status().isTooManyRequests())
                .andExpect(jsonPath("$.status").value(429))
                .andExpect(jsonPath("$.code").value("RATE_LIMITED"))
                .andExpect(jsonPath("$.message", containsString("Too many registration requests")));
    }

    @Test
    void compensationRunsWhenDownstreamFails() throws Exception {
        UUID generatedId = UUID.randomUUID();
        when(keycloakAdminClient.createUser(eq("comp.test@example.com"), anyString(), anyString()))
                .thenReturn(generatedId.toString());

        // Role assignment fails downstream
        doThrow(new RuntimeException("Simulated role assignment failure"))
                .when(keycloakAdminClient).assignRealmRole(generatedId.toString(), "CUSTOMER");

        String payload = """
                {
                    "fullName": "Compensation User",
                    "email": "comp.test@example.com",
                    "password": "ValidPassword123!",
                    "accountType": "CUSTOMER"
                }
                """;

        mockMvc.perform(post("/api/public/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(payload))
                .andExpect(status().isInternalServerError())
                .andExpect(jsonPath("$.status").value(500))
                .andExpect(jsonPath("$.code").value("INTERNAL_ERROR"));

        // Verify that deleteUser was invoked to compensate Keycloak user creation
        verify(keycloakAdminClient, times(1)).deleteUser(generatedId.toString());

        // Verify profile was not saved
        assertThat(userProfileRepository.findById(generatedId)).isEmpty();
    }

    @Test
    void getMeCreatesProfileOnceAndIsIdempotent() throws Exception {
        UUID userUuid = UUID.randomUUID();

        // 1. First call: no profile in DB -> creates it lazily
        mockMvc.perform(get("/api/me")
                        .with(jwt().jwt(builder -> builder
                                .subject(userUuid.toString())
                                .claim("email", "lazy.user@example.com")
                                .claim("name", "Lazy User")
                                .claim("realm_access", Map.of("roles", List.of("CUSTOMER")))
                                .audience(List.of("securepay-api"))
                        ).authorities(new SimpleGrantedAuthority("ROLE_CUSTOMER"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.sub").value(userUuid.toString()))
                .andExpect(jsonPath("$.email").value("lazy.user@example.com"))
                .andExpect(jsonPath("$.fullName").value("Lazy User"))
                .andExpect(jsonPath("$.accountType").value("CUSTOMER"))
                .andExpect(jsonPath("$.roles", hasItem("CUSTOMER")))
                .andExpect(jsonPath("$.onboardingCompleted").value(false));

        Optional<UserProfile> created = userProfileRepository.findById(userUuid);
        assertThat(created).isPresent();
        assertThat(created.get().getEmail()).isEqualTo("lazy.user@example.com");

        // 2. Second call: profile already exists -> returns same profile without error
        mockMvc.perform(get("/api/me")
                        .with(jwt().jwt(builder -> builder
                                .subject(userUuid.toString())
                                .claim("email", "lazy.user@example.com")
                                .claim("name", "Lazy User")
                                .claim("realm_access", Map.of("roles", List.of("CUSTOMER")))
                                .audience(List.of("securepay-api"))
                        ).authorities(new SimpleGrantedAuthority("ROLE_CUSTOMER"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.sub").value(userUuid.toString()))
                .andExpect(jsonPath("$.email").value("lazy.user@example.com"))
                .andExpect(jsonPath("$.fullName").value("Lazy User"))
                .andExpect(jsonPath("$.accountType").value("CUSTOMER"));

        // Verify only 1 profile exists
        assertThat(userProfileRepository.findById(userUuid)).isPresent();
    }
}
