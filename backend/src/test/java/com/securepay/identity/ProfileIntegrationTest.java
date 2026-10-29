package com.securepay.identity;

import com.securepay.TestcontainersConfiguration;
import com.securepay.identity.domain.AccountType;
import com.securepay.identity.domain.UserProfile;
import com.securepay.identity.repo.UserProfileRepository;
import com.securepay.identity.service.KeycloakAdminClient;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@Import(TestcontainersConfiguration.class)
class ProfileIntegrationTest {

    @MockitoBean
    private JwtDecoder jwtDecoder;

    @MockitoBean
    private KeycloakAdminClient keycloakAdminClient;

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private UserProfileRepository userProfileRepository;

    private UUID userId;

    @BeforeEach
    void setUp() {
        userProfileRepository.deleteAll();
        userId = UUID.randomUUID();
        UserProfile profile = new UserProfile(
                userId,
                "profile." + userId + "@example.com",
                "Profile Test User",
                AccountType.CUSTOMER,
                "ACTIVE",
                true,
                Instant.now(),
                Instant.now()
        );
        userProfileRepository.save(profile);
    }

    @Test
    @DisplayName("GET /api/profile returns mfaEnabled=true when Keycloak user has OTP credential")
    void getProfile_whenMfaEnabled_returnsTrue() throws Exception {
        when(keycloakAdminClient.isMfaEnabled(userId.toString())).thenReturn(Boolean.TRUE);

        mockMvc.perform(get("/api/profile")
                        .with(jwt().jwt(j -> j.subject(userId.toString()))
                                .authorities(new SimpleGrantedAuthority("ROLE_CUSTOMER"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(userId.toString()))
                .andExpect(jsonPath("$.email").value("profile." + userId + "@example.com"))
                .andExpect(jsonPath("$.fullName").value("Profile Test User"))
                .andExpect(jsonPath("$.accountType").value("CUSTOMER"))
                .andExpect(jsonPath("$.mfaEnabled").value(true));
    }

    @Test
    @DisplayName("GET /api/profile returns mfaEnabled=false when Keycloak user has no OTP credential")
    void getProfile_whenMfaDisabled_returnsFalse() throws Exception {
        when(keycloakAdminClient.isMfaEnabled(userId.toString())).thenReturn(Boolean.FALSE);

        mockMvc.perform(get("/api/profile")
                        .with(jwt().jwt(j -> j.subject(userId.toString()))
                                .authorities(new SimpleGrantedAuthority("ROLE_CUSTOMER"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(userId.toString()))
                .andExpect(jsonPath("$.mfaEnabled").value(false));
    }

    @Test
    @DisplayName("GET /api/profile returns mfaEnabled=null when Keycloak status cannot be determined")
    void getProfile_whenMfaUnknown_returnsNull() throws Exception {
        when(keycloakAdminClient.isMfaEnabled(userId.toString())).thenReturn(null);

        mockMvc.perform(get("/api/profile")
                        .with(jwt().jwt(j -> j.subject(userId.toString()))
                                .authorities(new SimpleGrantedAuthority("ROLE_CUSTOMER"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(userId.toString()))
                .andExpect(jsonPath("$.mfaEnabled").doesNotExist()); // Jackson omits null or serializes as null
    }

    @Test
    @DisplayName("PUT /api/profile updates full name and returns updated profile with MFA status")
    void updateProfile_updatesNameAndReturnsProfile() throws Exception {
        when(keycloakAdminClient.isMfaEnabled(userId.toString())).thenReturn(Boolean.TRUE);

        mockMvc.perform(put("/api/profile")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"fullName\": \"Updated Full Name\"}")
                        .with(jwt().jwt(j -> j.subject(userId.toString()))
                                .authorities(new SimpleGrantedAuthority("ROLE_CUSTOMER"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(userId.toString()))
                .andExpect(jsonPath("$.fullName").value("Updated Full Name"))
                .andExpect(jsonPath("$.mfaEnabled").value(true));
    }
}
