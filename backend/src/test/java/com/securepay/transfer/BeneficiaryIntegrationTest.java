package com.securepay.transfer;

import com.securepay.TestcontainersConfiguration;
import com.securepay.identity.domain.AccountType;
import com.securepay.identity.domain.UserProfile;
import com.securepay.identity.repo.UserProfileRepository;
import com.securepay.identity.service.KeycloakAdminClient;
import com.securepay.transfer.beneficiary.domain.Beneficiary;
import com.securepay.transfer.beneficiary.domain.BeneficiaryStatus;
import com.securepay.transfer.beneficiary.repo.BeneficiaryRepository;
import com.securepay.wallet.service.RazorpayGateway;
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
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.is;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@Import(TestcontainersConfiguration.class)
class BeneficiaryIntegrationTest {

    @MockitoBean
    private JwtDecoder jwtDecoder;

    @MockitoBean
    private KeycloakAdminClient keycloakAdminClient;

    @MockitoBean
    private RazorpayGateway razorpayGateway;

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private UserProfileRepository userProfileRepository;

    @Autowired
    private BeneficiaryRepository beneficiaryRepository;

    private UUID ownerId;
    private UUID recipientId;
    private UUID inactiveUserId;

    @BeforeEach
    void setUp() {
        beneficiaryRepository.deleteAll();

        ownerId = UUID.randomUUID();
        recipientId = UUID.randomUUID();
        inactiveUserId = UUID.randomUUID();

        userProfileRepository.save(new UserProfile(
                ownerId,
                "owner." + ownerId + "@example.com",
                "Alice Owner",
                AccountType.CUSTOMER,
                "ACTIVE",
                true,
                Instant.now(),
                Instant.now()
        ));

        userProfileRepository.save(new UserProfile(
                recipientId,
                "bob." + recipientId + "@example.com",
                "Bob Recipient",
                AccountType.CUSTOMER,
                "ACTIVE",
                true,
                Instant.now(),
                Instant.now()
        ));

        userProfileRepository.save(new UserProfile(
                inactiveUserId,
                "inactive." + inactiveUserId + "@example.com",
                "Inactive User",
                AccountType.CUSTOMER,
                "SUSPENDED",
                true,
                Instant.now(),
                Instant.now()
        ));
    }

    @Test
    @DisplayName("Anti-enumeration: Unknown email returns 422 RECIPIENT_NOT_AVAILABLE")
    void addBeneficiaryUnknownEmailAntiEnumeration() throws Exception {
        String body = """
                {
                    "email": "doesnotexist@example.com",
                    "nickname": "Nobody"
                }
                """;

        mockMvc.perform(post("/api/beneficiaries")
                        .with(jwt().jwt(builder -> builder.subject(ownerId.toString()).claim("aud", "securepay-api"))
                                .authorities(new SimpleGrantedAuthority("ROLE_CUSTOMER")))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body))
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.code", is("RECIPIENT_NOT_AVAILABLE")));
    }

    @Test
    @DisplayName("Anti-enumeration: Self email returns 422 RECIPIENT_NOT_AVAILABLE")
    void addBeneficiarySelfEmailAntiEnumeration() throws Exception {
        String body = String.format("{\"email\": \"owner.%s@example.com\"}", ownerId);

        mockMvc.perform(post("/api/beneficiaries")
                        .with(jwt().jwt(builder -> builder.subject(ownerId.toString()).claim("aud", "securepay-api"))
                                .authorities(new SimpleGrantedAuthority("ROLE_CUSTOMER")))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body))
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.code", is("RECIPIENT_NOT_AVAILABLE")));
    }

    @Test
    @DisplayName("Anti-enumeration: Non-active user returns 422 RECIPIENT_NOT_AVAILABLE")
    void addBeneficiaryNonActiveUserAntiEnumeration() throws Exception {
        String body = String.format("{\"email\": \"inactive.%s@example.com\"}", inactiveUserId);

        mockMvc.perform(post("/api/beneficiaries")
                        .with(jwt().jwt(builder -> builder.subject(ownerId.toString()).claim("aud", "securepay-api"))
                                .authorities(new SimpleGrantedAuthority("ROLE_CUSTOMER")))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body))
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.code", is("RECIPIENT_NOT_AVAILABLE")));
    }

    @Test
    @DisplayName("Add beneficiary successfully maps response with masked email")
    void addBeneficiarySuccess() throws Exception {
        String body = String.format("""
                {
                    "email": "bob.%s@example.com",
                    "nickname": "Bobby"
                }
                """, recipientId);

        mockMvc.perform(post("/api/beneficiaries")
                        .with(jwt().jwt(builder -> builder.subject(ownerId.toString()).claim("aud", "securepay-api"))
                                .authorities(new SimpleGrantedAuthority("ROLE_CUSTOMER")))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.beneficiaryUserId", is(recipientId.toString())))
                .andExpect(jsonPath("$.fullName", is("Bob Recipient")))
                .andExpect(jsonPath("$.nickname", is("Bobby")))
                .andExpect(jsonPath("$.status", is("ACTIVE")))
                .andExpect(jsonPath("$.maskedEmail").value(org.hamcrest.Matchers.containsString("***")));

        assertThat(beneficiaryRepository.existsByOwnerUserIdAndBeneficiaryUserId(ownerId, recipientId)).isTrue();
    }

    @Test
    @DisplayName("Duplicate beneficiary throws 409 DUPLICATE_BENEFICIARY")
    void addBeneficiaryDuplicateThrowsConflict() throws Exception {
        beneficiaryRepository.save(new Beneficiary(
                UUID.randomUUID(),
                ownerId,
                recipientId,
                "Bobby",
                BeneficiaryStatus.ACTIVE
        ));

        String body = String.format("{\"email\": \"bob.%s@example.com\"}", recipientId);

        mockMvc.perform(post("/api/beneficiaries")
                        .with(jwt().jwt(builder -> builder.subject(ownerId.toString()).claim("aud", "securepay-api"))
                                .authorities(new SimpleGrantedAuthority("ROLE_CUSTOMER")))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code", is("DUPLICATE_BENEFICIARY")));
    }

    @Test
    @DisplayName("Resource ownership: User cannot view or mutate another user's beneficiary (404)")
    void resourceOwnershipProtected() throws Exception {
        UUID otherOwner = UUID.randomUUID();
        userProfileRepository.save(new UserProfile(
                otherOwner,
                "other." + otherOwner + "@example.com",
                "Other Owner",
                AccountType.CUSTOMER,
                "ACTIVE",
                true,
                Instant.now(),
                Instant.now()
        ));
        UUID benId = UUID.randomUUID();
        beneficiaryRepository.save(new Beneficiary(
                benId,
                otherOwner,
                recipientId,
                "Secret Ben",
                BeneficiaryStatus.ACTIVE
        ));

        // Attempting to get another user's beneficiary returns 404
        mockMvc.perform(get("/api/beneficiaries/" + benId)
                        .with(jwt().jwt(builder -> builder.subject(ownerId.toString()).claim("aud", "securepay-api"))
                                .authorities(new SimpleGrantedAuthority("ROLE_CUSTOMER"))))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code", is("BENEFICIARY_NOT_FOUND")));

        // Attempting to block another user's beneficiary returns 404
        mockMvc.perform(post("/api/beneficiaries/" + benId + "/block")
                        .with(jwt().jwt(builder -> builder.subject(ownerId.toString()).claim("aud", "securepay-api"))
                                .authorities(new SimpleGrantedAuthority("ROLE_CUSTOMER"))))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code", is("BENEFICIARY_NOT_FOUND")));
    }

    @Test
    @DisplayName("Block and unblock beneficiary successfully transitions status")
    void blockAndUnblock() throws Exception {
        UUID benId = UUID.randomUUID();
        beneficiaryRepository.save(new Beneficiary(
                benId,
                ownerId,
                recipientId,
                "Bobby",
                BeneficiaryStatus.ACTIVE
        ));

        // Block
        mockMvc.perform(post("/api/beneficiaries/" + benId + "/block")
                        .with(jwt().jwt(builder -> builder.subject(ownerId.toString()).claim("aud", "securepay-api"))
                                .authorities(new SimpleGrantedAuthority("ROLE_CUSTOMER"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status", is("BLOCKED")));

        Beneficiary blocked = beneficiaryRepository.findById(benId).orElseThrow();
        assertThat(blocked.getStatus()).isEqualTo(BeneficiaryStatus.BLOCKED);

        // Unblock
        mockMvc.perform(post("/api/beneficiaries/" + benId + "/unblock")
                        .with(jwt().jwt(builder -> builder.subject(ownerId.toString()).claim("aud", "securepay-api"))
                                .authorities(new SimpleGrantedAuthority("ROLE_CUSTOMER"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status", is("ACTIVE")));

        Beneficiary unblocked = beneficiaryRepository.findById(benId).orElseThrow();
        assertThat(unblocked.getStatus()).isEqualTo(BeneficiaryStatus.ACTIVE);
    }
}
