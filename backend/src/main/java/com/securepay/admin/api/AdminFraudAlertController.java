package com.securepay.admin.api;

import com.securepay.admin.service.AdminFraudAlertService;
import com.securepay.fraud.domain.FraudAlertStatus;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

import java.util.UUID;

@RestController
@RequestMapping("/api/admin/fraud-alerts")
@PreAuthorize("hasRole('ADMIN')")
public class AdminFraudAlertController {

    private final AdminFraudAlertService adminFraudAlertService;

    public AdminFraudAlertController(AdminFraudAlertService adminFraudAlertService) {
        this.adminFraudAlertService = adminFraudAlertService;
    }

    @GetMapping(produces = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<AdminFraudAlertPageResponse> getFraudAlerts(
            @RequestParam(required = false) FraudAlertStatus status,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "10") int size
    ) {
        Pageable pageable = PageRequest.of(page, Math.min(size, 100), Sort.by(Sort.Direction.DESC, "createdAt"));
        AdminFraudAlertPageResponse response = adminFraudAlertService.getFraudAlerts(status, pageable);
        return ResponseEntity.ok(response);
    }

    @GetMapping(value = "/{id}", produces = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<AdminFraudAlertResponse> getFraudAlert(@PathVariable UUID id) {
        AdminFraudAlertResponse response = adminFraudAlertService.getFraudAlert(id);
        return ResponseEntity.ok(response);
    }

    @PostMapping(value = "/{id}/approve", consumes = MediaType.APPLICATION_JSON_VALUE, produces = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<AdminFraudAlertResponse> approveAlert(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable UUID id,
            @Valid @RequestBody(required = false) AdminFraudDecisionRequest request,
            HttpServletRequest servletRequest
    ) {
        UUID adminUserId = extractUserUuid(jwt);
        String clientIp = servletRequest.getRemoteAddr();
        String userAgent = servletRequest.getHeader("User-Agent");

        AdminFraudAlertResponse response = adminFraudAlertService.approveAlert(
                adminUserId,
                id,
                request,
                clientIp,
                userAgent
        );
        return ResponseEntity.ok(response);
    }

    @PostMapping(value = "/{id}/reject", consumes = MediaType.APPLICATION_JSON_VALUE, produces = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<AdminFraudAlertResponse> rejectAlert(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable UUID id,
            @Valid @RequestBody(required = false) AdminFraudDecisionRequest request,
            HttpServletRequest servletRequest
    ) {
        UUID adminUserId = extractUserUuid(jwt);
        String clientIp = servletRequest.getRemoteAddr();
        String userAgent = servletRequest.getHeader("User-Agent");

        AdminFraudAlertResponse response = adminFraudAlertService.rejectAlert(
                adminUserId,
                id,
                request,
                clientIp,
                userAgent
        );
        return ResponseEntity.ok(response);
    }

    private UUID extractUserUuid(Jwt jwt) {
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
