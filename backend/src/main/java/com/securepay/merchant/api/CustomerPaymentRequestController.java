package com.securepay.merchant.api;

import com.securepay.common.api.CorrelationIdFilter;
import com.securepay.merchant.api.dto.CustomerPaymentRequestResponse;
import com.securepay.merchant.api.dto.PayPaymentRequestResponse;
import com.securepay.merchant.service.PaymentRequestService;
import jakarta.servlet.http.HttpServletRequest;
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
@RequestMapping("/api/payment-requests")
@PreAuthorize("hasRole('CUSTOMER')")
public class CustomerPaymentRequestController {

    private final PaymentRequestService paymentRequestService;

    public CustomerPaymentRequestController(PaymentRequestService paymentRequestService) {
        this.paymentRequestService = paymentRequestService;
    }

    @GetMapping(value = "/{code}", produces = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<CustomerPaymentRequestResponse> getPaymentRequest(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable String code
    ) {
        UUID customerUserId = extractUserUuid(jwt);
        CustomerPaymentRequestResponse response = paymentRequestService.getPaymentRequestByCode(customerUserId, code);
        return ResponseEntity.ok(response);
    }

    @PostMapping(value = "/{code}/pay", produces = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<PayPaymentRequestResponse> payPaymentRequest(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable String code,
            @RequestHeader(value = "Idempotency-Key", required = true) String idempotencyKey,
            HttpServletRequest request
    ) {
        UUID customerUserId = extractUserUuid(jwt);
        String clientIp = request.getRemoteAddr();
        String userAgent = request.getHeader("User-Agent");

        PayPaymentRequestResponse response = paymentRequestService.payPaymentRequest(
                customerUserId,
                code,
                idempotencyKey,
                clientIp,
                userAgent
        );

        return ResponseEntity.status(HttpStatus.ACCEPTED)
                .header(CorrelationIdFilter.CORRELATION_ID_HEADER, CorrelationIdFilter.getCorrelationId())
                .body(response);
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
