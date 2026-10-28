package com.securepay.merchant.api;

import com.securepay.merchant.api.dto.CreatePaymentRequestDto;
import com.securepay.merchant.api.dto.PaymentRequestPageResponse;
import com.securepay.merchant.api.dto.PaymentRequestResponse;
import com.securepay.merchant.domain.PaymentRequestStatus;
import com.securepay.merchant.service.PaymentRequestService;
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
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.util.UUID;

@RestController
@RequestMapping("/api/merchant/payment-requests")
@PreAuthorize("hasRole('MERCHANT')")
public class MerchantPaymentRequestController {

    private final PaymentRequestService paymentRequestService;

    public MerchantPaymentRequestController(PaymentRequestService paymentRequestService) {
        this.paymentRequestService = paymentRequestService;
    }

    @PostMapping(consumes = MediaType.APPLICATION_JSON_VALUE, produces = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<PaymentRequestResponse> createPaymentRequest(
            @AuthenticationPrincipal Jwt jwt,
            @RequestHeader(value = "Idempotency-Key", required = true) String idempotencyKey,
            @Valid @RequestBody CreatePaymentRequestDto request
    ) {
        UUID merchantUserId = extractUserUuid(jwt);
        PaymentRequestResponse response = paymentRequestService.createPaymentRequest(merchantUserId, idempotencyKey, request);
        return ResponseEntity.status(HttpStatus.CREATED).body(response);
    }

    @GetMapping(produces = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<PaymentRequestPageResponse> getPaymentRequests(
            @AuthenticationPrincipal Jwt jwt,
            @RequestParam(required = false) PaymentRequestStatus status,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "10") int size,
            @RequestParam(defaultValue = "createdAt,desc") String sort
    ) {
        UUID merchantUserId = extractUserUuid(jwt);
        Sort sorting = parseSort(sort);
        Pageable pageable = PageRequest.of(page, Math.min(size, 100), sorting);
        PaymentRequestPageResponse response = paymentRequestService.getPaymentRequests(merchantUserId, status, pageable);
        return ResponseEntity.ok(response);
    }

    @GetMapping(value = "/{id}", produces = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<PaymentRequestResponse> getPaymentRequest(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable UUID id
    ) {
        UUID merchantUserId = extractUserUuid(jwt);
        PaymentRequestResponse response = paymentRequestService.getPaymentRequest(merchantUserId, id);
        return ResponseEntity.ok(response);
    }

    @PostMapping(value = "/{id}/cancel", produces = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<PaymentRequestResponse> cancelPaymentRequest(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable UUID id
    ) {
        UUID merchantUserId = extractUserUuid(jwt);
        PaymentRequestResponse response = paymentRequestService.cancelPaymentRequest(merchantUserId, id);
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
