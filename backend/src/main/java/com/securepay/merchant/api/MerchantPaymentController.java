package com.securepay.merchant.api;

import com.securepay.merchant.api.dto.*;
import com.securepay.merchant.service.MerchantRefundService;
import com.securepay.wallet.domain.TransactionStatus;
import io.swagger.v3.oas.annotations.Operation;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.time.Instant;
import java.util.UUID;

@RestController
@RequestMapping("/api/merchant")
@PreAuthorize("hasRole('MERCHANT')")
public class MerchantPaymentController {

    private final MerchantRefundService merchantRefundService;

    public MerchantPaymentController(MerchantRefundService merchantRefundService) {
        this.merchantRefundService = merchantRefundService;
    }

    @GetMapping(value = "/payments", produces = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<MerchantPaymentPageResponse> getPayments(
            @AuthenticationPrincipal Jwt jwt,
            @RequestParam(required = false) TransactionStatus status,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) Instant from,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) Instant to,
            @RequestParam(required = false) String q,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "10") int size,
            @RequestParam(defaultValue = "createdAt,desc") String sort
    ) {
        UUID merchantUserId = extractUserUuid(jwt);
        Sort sorting = parseSort(sort);
        Pageable pageable = PageRequest.of(page, Math.min(size, 100), sorting);
        MerchantPaymentPageResponse response = merchantRefundService.getMerchantPayments(
                merchantUserId,
                status,
                from,
                to,
                q,
                pageable
        );
        return ResponseEntity.ok(response);
    }

    @GetMapping(value = "/payments/{id}", produces = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<MerchantPaymentDetailResponse> getPayment(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable UUID id
    ) {
        UUID merchantUserId = extractUserUuid(jwt);
        MerchantPaymentDetailResponse response = merchantRefundService.getMerchantPayment(merchantUserId, id);
        return ResponseEntity.ok(response);
    }

    @PostMapping(value = "/payments/{transactionId}/refunds", consumes = MediaType.APPLICATION_JSON_VALUE, produces = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<MerchantRefundDetailResponse> createRefund(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable UUID transactionId,
            @RequestHeader(value = "Idempotency-Key", required = true) String idempotencyKey,
            @Valid @RequestBody CreateRefundRequestDto request,
            HttpServletRequest servletRequest
    ) {
        UUID merchantUserId = extractUserUuid(jwt);
        String clientIp = servletRequest.getRemoteAddr();
        String userAgent = servletRequest.getHeader("User-Agent");

        MerchantRefundDetailResponse response = merchantRefundService.createRefund(
                merchantUserId,
                transactionId,
                idempotencyKey,
                request,
                clientIp,
                userAgent
        );

        return ResponseEntity.status(HttpStatus.CREATED).body(response);
    }

    @GetMapping(value = "/refunds", produces = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<MerchantRefundPageResponse> getRefunds(
            @AuthenticationPrincipal Jwt jwt,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "10") int size,
            @RequestParam(defaultValue = "createdAt,desc") String sort
    ) {
        UUID merchantUserId = extractUserUuid(jwt);
        Sort sorting = parseSort(sort);
        Pageable pageable = PageRequest.of(page, Math.min(size, 100), sorting);
        MerchantRefundPageResponse response = merchantRefundService.getMerchantRefunds(merchantUserId, pageable);
        return ResponseEntity.ok(response);
    }

    @Operation(
            summary = "Merchant Revenue Summary",
            description = "Returns merchant revenue metrics: grossSuccessfulMinor (sum of SUCCESSFUL MERCHANT_PAYMENT to this merchant), successfulCount, pendingCount (the merchant's payment requests in OPEN or PROCESSING), refundedMinor (sum of COMPLETED refunds), netMinor = gross - refunded, walletBalanceMinor, and monthly series for the last 6 months [{month, grossMinor, refundedMinor, netMinor}] computed from persisted rows in Asia/Kolkata. No fees."
    )
    @GetMapping(value = "/summary", produces = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<MerchantSummaryResponse> getSummary(
            @AuthenticationPrincipal Jwt jwt
    ) {
        UUID merchantUserId = extractUserUuid(jwt);
        MerchantSummaryResponse response = merchantRefundService.getMerchantSummary(merchantUserId);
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

    private Sort parseSort(String sort) {
        if (sort == null || sort.isBlank()) {
            return Sort.by(Sort.Direction.DESC, "createdAt");
        }
        String[] parts = sort.split(",");
        String property = parts[0].trim();
        Sort.Direction direction = (parts.length > 1 && parts[1].equalsIgnoreCase("asc"))
                ? Sort.Direction.ASC
                : Sort.Direction.DESC;
        return Sort.by(direction, property);
    }
}
