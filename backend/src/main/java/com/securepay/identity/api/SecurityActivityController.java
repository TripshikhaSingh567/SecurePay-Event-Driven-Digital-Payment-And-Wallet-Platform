package com.securepay.identity.api;

import com.securepay.identity.domain.SecurityActivity;
import com.securepay.identity.repo.SecurityActivityRepository;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

import java.util.UUID;

@RestController
@RequestMapping("/api/security/activity")
public class SecurityActivityController {

    private final SecurityActivityRepository securityActivityRepository;

    public SecurityActivityController(SecurityActivityRepository securityActivityRepository) {
        this.securityActivityRepository = securityActivityRepository;
    }

    @GetMapping
    public ResponseEntity<Page<SecurityActivityResponse>> getSecurityActivity(
            @AuthenticationPrincipal Jwt jwt,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size
    ) {
        UUID userId = extractUserId(jwt);
        Pageable pageable = PageRequest.of(Math.max(0, page), Math.min(Math.max(1, size), 100));

        Page<SecurityActivityResponse> response = securityActivityRepository
                .findByUserIdOrderByCreatedAtDesc(userId, pageable)
                .map(act -> new SecurityActivityResponse(
                        act.getId(),
                        act.getEventType(),
                        act.getOutcome(),
                        act.getIp(),
                        act.getCreatedAt()
                ));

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
