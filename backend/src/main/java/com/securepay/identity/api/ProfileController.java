package com.securepay.identity.api;

import com.securepay.audit.service.AuditService;
import com.securepay.identity.domain.SecurityActivity;
import com.securepay.identity.domain.UserProfile;
import com.securepay.identity.repo.SecurityActivityRepository;
import com.securepay.identity.repo.UserProfileRepository;
import com.securepay.identity.service.KeycloakAdminClient;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.time.Instant;
import java.util.UUID;

@RestController
@RequestMapping("/api/profile")
public class ProfileController {

    private final UserProfileRepository userProfileRepository;
    private final KeycloakAdminClient keycloakAdminClient;
    private final AuditService auditService;
    private final SecurityActivityRepository securityActivityRepository;

    public ProfileController(
            UserProfileRepository userProfileRepository,
            KeycloakAdminClient keycloakAdminClient,
            AuditService auditService,
            SecurityActivityRepository securityActivityRepository
    ) {
        this.userProfileRepository = userProfileRepository;
        this.keycloakAdminClient = keycloakAdminClient;
        this.auditService = auditService;
        this.securityActivityRepository = securityActivityRepository;
    }

    @GetMapping
    public ResponseEntity<UserProfileResponse> getProfile(@AuthenticationPrincipal Jwt jwt) {
        UUID userId = extractUserId(jwt);
        UserProfile userProfile = userProfileRepository.findById(userId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "User profile not found"));

        Boolean mfaEnabled = keycloakAdminClient.isMfaEnabled(userId.toString());

        UserProfileResponse response = new UserProfileResponse(
                userProfile.getId(),
                userProfile.getEmail(),
                userProfile.getFullName(),
                userProfile.getAccountType(),
                userProfile.getCreatedAt(),
                userProfile.getUpdatedAt(),
                mfaEnabled
        );
        return ResponseEntity.ok(response);
    }

    @PutMapping
    public ResponseEntity<UserProfileResponse> updateProfile(
            @AuthenticationPrincipal Jwt jwt,
            @Valid @RequestBody UpdateProfileRequest request,
            HttpServletRequest httpRequest
    ) {
        UUID userId = extractUserId(jwt);
        UserProfile userProfile = userProfileRepository.findById(userId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "User profile not found"));

        String trimmedName = request.fullName().trim();
        userProfile.setFullName(trimmedName);
        userProfile.setUpdatedAt(Instant.now());
        UserProfile saved = userProfileRepository.save(userProfile);

        // Sync with Keycloak
        keycloakAdminClient.updateUserFullName(userId.toString(), trimmedName);

        String clientIp = httpRequest.getRemoteAddr();
        String userAgent = httpRequest.getHeader("User-Agent");

        // Audit change
        auditService.record(
                userId.toString(),
                "PROFILE_UPDATED",
                "USER_PROFILE",
                userId.toString(),
                clientIp != null ? clientIp : "127.0.0.1",
                userAgent != null ? userAgent : "web",
                "Updated full name to: " + trimmedName
        );

        // Record security activity
        securityActivityRepository.save(new SecurityActivity(
                userId,
                "PROFILE_UPDATE",
                "SUCCESS",
                clientIp != null ? clientIp : "127.0.0.1",
                Instant.now()
        ));

        Boolean mfaEnabled = keycloakAdminClient.isMfaEnabled(userId.toString());

        UserProfileResponse response = new UserProfileResponse(
                saved.getId(),
                saved.getEmail(),
                saved.getFullName(),
                saved.getAccountType(),
                saved.getCreatedAt(),
                saved.getUpdatedAt(),
                mfaEnabled
        );
        return ResponseEntity.ok(response);
    }

    private UUID extractUserId(Jwt jwt) {
        if (jwt == null || jwt.getSubject() == null) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "User identity not found in token");
        }
        try {
            return UUID.fromString(jwt.getSubject());
        } catch (IllegalArgumentException e) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Invalid user UUID in token subject");
        }
    }
}
