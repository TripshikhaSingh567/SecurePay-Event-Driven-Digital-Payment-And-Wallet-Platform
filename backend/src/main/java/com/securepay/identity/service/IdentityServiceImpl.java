package com.securepay.identity.service;

import com.securepay.identity.api.MeResponse;
import com.securepay.identity.domain.AccountType;
import com.securepay.identity.domain.SecurityActivity;
import com.securepay.identity.domain.UserProfile;
import com.securepay.identity.repo.SecurityActivityRepository;
import com.securepay.identity.repo.UserProfileRepository;
import com.securepay.ledger.service.LedgerService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.Collection;
import java.util.Collections;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

@Service
public class IdentityServiceImpl implements IdentityService {

    private static final Logger log = LoggerFactory.getLogger(IdentityServiceImpl.class);

    private final UserProfileRepository userProfileRepository;
    private final SecurityActivityRepository securityActivityRepository;
    private final LedgerService ledgerService;

    public IdentityServiceImpl(
            UserProfileRepository userProfileRepository,
            SecurityActivityRepository securityActivityRepository,
            LedgerService ledgerService) {
        this.userProfileRepository = userProfileRepository;
        this.securityActivityRepository = securityActivityRepository;
        this.ledgerService = ledgerService;
    }

    @Override
    @Transactional
    public MeResponse getCurrentUserProfile(Jwt jwt) {
        if (jwt == null) {
            return new MeResponse(null, null, null, null, Collections.emptyList(), false);
        }

        String sub = jwt.getSubject();
        String email = jwt.getClaimAsString("email");
        if (email == null) {
            email = jwt.getClaimAsString("preferred_username");
        }

        List<String> roles = extractRoles(jwt);

        UUID userUuid;
        try {
            userUuid = UUID.fromString(sub);
        } catch (IllegalArgumentException e) {
            log.warn("JWT subject is not a valid UUID: {}", sub);
            return new MeResponse(sub, email, email, "CUSTOMER", roles, false);
        }

        Optional<UserProfile> existingProfile = userProfileRepository.findById(userUuid);
        if (existingProfile.isPresent()) {
            UserProfile profile = existingProfile.get();
            // Ensure wallet account exists
            ledgerService.getOrCreateWalletAccount(userUuid);
            return new MeResponse(
                    sub,
                    profile.getEmail(),
                    profile.getFullName(),
                    profile.getAccountType().name(),
                    roles,
                    profile.isOnboardingCompleted()
            );
        }

        // Lazy creation if profile does not exist
        return createLazyUserProfile(jwt, userUuid, email, roles);
    }

    private MeResponse createLazyUserProfile(Jwt jwt, UUID userUuid, String email, List<String> roles) {
        AccountType accountType = roles.contains("MERCHANT") ? AccountType.MERCHANT : AccountType.CUSTOMER;

        String fullName = jwt.getClaimAsString("name");
        if (fullName == null || fullName.isBlank()) {
            String firstName = jwt.getClaimAsString("given_name");
            String lastName = jwt.getClaimAsString("family_name");
            if (firstName != null || lastName != null) {
                fullName = ((firstName != null ? firstName : "") + " " + (lastName != null ? lastName : "")).trim();
            }
        }
        if (fullName == null || fullName.isBlank()) {
            fullName = jwt.getClaimAsString("preferred_username");
        }
        if (fullName == null || fullName.isBlank()) {
            fullName = (email != null) ? email : "User";
        }

        String effectiveEmail = (email != null && !email.isBlank()) ? email.toLowerCase() : (userUuid + "@securepay.local");

        try {
            UserProfile profile = new UserProfile(
                    userUuid,
                    effectiveEmail,
                    fullName,
                    accountType,
                    "ACTIVE",
                    false,
                    Instant.now(),
                    Instant.now()
            );
            UserProfile saved = userProfileRepository.save(profile);
            ledgerService.getOrCreateWalletAccount(userUuid);
            securityActivityRepository.save(new SecurityActivity(
                    userUuid,
                    "PROFILE_LAZY_CREATED",
                    "SUCCESS",
                    null,
                    Instant.now()
            ));
            log.info("Lazily created user profile and wallet for user UUID: {}", userUuid);
            return new MeResponse(
                    userUuid.toString(),
                    saved.getEmail(),
                    saved.getFullName(),
                    saved.getAccountType().name(),
                    roles,
                    saved.isOnboardingCompleted()
            );
        } catch (DataIntegrityViolationException e) {
            log.info("Concurrent lazy profile creation detected for user UUID: {}. Fetching persisted profile.", userUuid);
            UserProfile profile = userProfileRepository.findById(userUuid)
                    .or(() -> userProfileRepository.findByEmailIgnoreCase(effectiveEmail))
                    .orElseThrow(() -> e);
            ledgerService.getOrCreateWalletAccount(userUuid);
            return new MeResponse(
                    userUuid.toString(),
                    profile.getEmail(),
                    profile.getFullName(),
                    profile.getAccountType().name(),
                    roles,
                    profile.isOnboardingCompleted()
            );
        }
    }

    private List<String> extractRoles(Jwt jwt) {
        Map<String, Object> realmAccess = jwt.getClaimAsMap("realm_access");
        if (realmAccess != null && realmAccess.get("roles") instanceof Collection<?> rawRoles) {
            return rawRoles.stream()
                    .map(Object::toString)
                    .toList();
        } else if (jwt.getClaim("roles") instanceof Collection<?> rawRoles) {
            return rawRoles.stream()
                    .map(Object::toString)
                    .toList();
        } else {
            Authentication auth = SecurityContextHolder.getContext().getAuthentication();
            if (auth != null && auth.getAuthorities() != null) {
                return auth.getAuthorities().stream()
                        .map(GrantedAuthority::getAuthority)
                        .map(a -> a.startsWith("ROLE_") ? a.substring(5) : a)
                        .toList();
            }
        }
        return Collections.emptyList();
    }

    @Override
    @Transactional(readOnly = true)
    public Optional<UserProfile> findById(UUID id) {
        if (id == null) {
            return Optional.empty();
        }
        return userProfileRepository.findById(id);
    }

    @Override
    @Transactional(readOnly = true)
    public Optional<UserProfile> findByEmail(String email) {
        if (email == null || email.isBlank()) {
            return Optional.empty();
        }
        return userProfileRepository.findByEmailIgnoreCase(email.trim());
    }
}
