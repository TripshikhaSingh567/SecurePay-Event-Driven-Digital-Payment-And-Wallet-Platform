package com.securepay.wallet.api;

import com.securepay.wallet.service.WalletService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.util.UUID;

@RestController
@RequestMapping("/api/wallet")
@PreAuthorize("hasAnyRole('CUSTOMER', 'MERCHANT')")
public class WalletController {

    private final WalletService walletService;

    public WalletController(WalletService walletService) {
        this.walletService = walletService;
    }

    @GetMapping(produces = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<WalletResponse> getWallet(@AuthenticationPrincipal Jwt jwt) {
        UUID userId = extractUserUuid(jwt);
        WalletResponse response = walletService.getWallet(userId);
        return ResponseEntity.ok(response);
    }

    @GetMapping(value = "/summary", produces = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<WalletSummaryResponse> getSummary(@AuthenticationPrincipal Jwt jwt) {
        UUID userId = extractUserUuid(jwt);
        WalletSummaryResponse response = walletService.getSummary(userId);
        return ResponseEntity.ok(response);
    }

    @PostMapping(value = "/topups", consumes = MediaType.APPLICATION_JSON_VALUE, produces = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<TopupInitResponse> createTopup(
            @AuthenticationPrincipal Jwt jwt,
            @RequestHeader(value = "Idempotency-Key") String idempotencyKey,
            @Valid @RequestBody TopupInitRequest request
    ) {
        if (idempotencyKey == null || idempotencyKey.isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Idempotency-Key header is required");
        }
        UUID userId = extractUserUuid(jwt);
        TopupInitResponse response = walletService.createTopup(userId, idempotencyKey, request);
        return ResponseEntity.ok(response);
    }

    @PostMapping(value = "/topups/{transactionId}/verify", consumes = MediaType.APPLICATION_JSON_VALUE, produces = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<TopupVerifyResponse> verifyTopup(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable UUID transactionId,
            @Valid @RequestBody TopupVerifyRequest request,
            HttpServletRequest httpRequest
    ) {
        UUID userId = extractUserUuid(jwt);
        String clientIp = httpRequest.getRemoteAddr();
        String userAgent = httpRequest.getHeader("User-Agent");
        TopupVerifyResponse response = walletService.verifyTopup(userId, transactionId, request, clientIp, userAgent);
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
