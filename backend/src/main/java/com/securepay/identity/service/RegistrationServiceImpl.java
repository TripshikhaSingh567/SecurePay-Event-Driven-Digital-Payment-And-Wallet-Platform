package com.securepay.identity.service;

import com.securepay.identity.api.EmailAlreadyRegisteredException;
import com.securepay.identity.api.RegisterRequest;
import com.securepay.identity.api.RegisterResponse;
import com.securepay.identity.domain.SecurityActivity;
import com.securepay.identity.domain.UserProfile;
import com.securepay.identity.repo.SecurityActivityRepository;
import com.securepay.identity.repo.UserProfileRepository;
import com.securepay.ledger.service.LedgerService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

import java.time.Instant;
import java.util.UUID;

@Service
public class RegistrationServiceImpl implements RegistrationService {

    private static final Logger log = LoggerFactory.getLogger(RegistrationServiceImpl.class);

    private final KeycloakAdminClient keycloakAdminClient;
    private final UserProfileRepository userProfileRepository;
    private final SecurityActivityRepository securityActivityRepository;
    private final LedgerService ledgerService;
    private final TransactionTemplate transactionTemplate;

    public RegistrationServiceImpl(
            KeycloakAdminClient keycloakAdminClient,
            UserProfileRepository userProfileRepository,
            SecurityActivityRepository securityActivityRepository,
            LedgerService ledgerService,
            PlatformTransactionManager transactionManager) {
        this.keycloakAdminClient = keycloakAdminClient;
        this.userProfileRepository = userProfileRepository;
        this.securityActivityRepository = securityActivityRepository;
        this.ledgerService = ledgerService;
        this.transactionTemplate = new TransactionTemplate(transactionManager);
    }

    @Override
    public RegisterResponse register(RegisterRequest request, String clientIp) {
        String normalizedEmail = request.email().toLowerCase().trim();

        if (userProfileRepository.existsByEmailIgnoreCase(normalizedEmail)) {
            log.warn("Registration rejected: email already exists in local database: {}", normalizedEmail);
            throw new EmailAlreadyRegisteredException("An account with this email already exists");
        }

        // 1. Create Keycloak user
        String userId = keycloakAdminClient.createUser(normalizedEmail, request.password(), request.fullName());
        UUID userUuid = UUID.fromString(userId);

        // 2. Downstream operations with compensation if any step fails
        try {
            // Assign realm role
            keycloakAdminClient.assignRealmRole(userId, request.accountType().name());

            // Trigger email verification
            keycloakAdminClient.sendVerifyEmail(userId);

            // Persist local user profile and wallet account in same DB transaction
            persistUserProfileAndWallet(userUuid, normalizedEmail, request);

            // Record security activity
            securityActivityRepository.save(new SecurityActivity(
                    userUuid,
                    "REGISTERED",
                    "SUCCESS",
                    clientIp,
                    Instant.now()
            ));

            return new RegisterResponse(
                    userId,
                    normalizedEmail,
                    request.fullName().trim(),
                    request.accountType(),
                    "Registration successful. Please verify your email via the link sent to your inbox."
            );
        } catch (Exception e) {
            log.warn("Registration step failed after user creation for user ID {}. Triggering Keycloak compensation.", userId, e);
            try {
                keycloakAdminClient.deleteUser(userId);
            } catch (Exception deleteEx) {
                log.error("Failed to compensate/delete user {} from Keycloak", userId, deleteEx);
            }
            try {
                securityActivityRepository.save(new SecurityActivity(
                        userUuid,
                        "REGISTERED",
                        "FAILED",
                        clientIp,
                        Instant.now()
                ));
            } catch (Exception actEx) {
                log.warn("Failed to record failed security activity", actEx);
            }
            throw e;
        }
    }

    protected void persistUserProfileAndWallet(UUID userUuid, String email, RegisterRequest request) {
        transactionTemplate.executeWithoutResult(status -> {
            UserProfile profile = new UserProfile(
                    userUuid,
                    email,
                    request.fullName().trim(),
                    request.accountType(),
                    "ACTIVE",
                    false,
                    Instant.now(),
                    Instant.now()
            );
            userProfileRepository.save(profile);
            ledgerService.getOrCreateWalletAccount(userUuid);
        });
    }
}
