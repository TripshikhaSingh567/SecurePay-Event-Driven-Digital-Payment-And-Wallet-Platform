package com.securepay.merchant.service;

import com.securepay.merchant.api.dto.CreatePaymentRequestDto;
import com.securepay.merchant.api.dto.CustomerPaymentRequestResponse;
import com.securepay.merchant.api.dto.PayPaymentRequestResponse;
import com.securepay.merchant.api.dto.PaymentRequestPageResponse;
import com.securepay.merchant.api.dto.PaymentRequestResponse;
import com.securepay.merchant.domain.PaymentRequestStatus;
import org.springframework.data.domain.Pageable;

import java.util.UUID;

public interface PaymentRequestService {

    PaymentRequestResponse createPaymentRequest(
            UUID merchantUserId,
            String idempotencyKey,
            CreatePaymentRequestDto request
    );

    PaymentRequestPageResponse getPaymentRequests(
            UUID merchantUserId,
            PaymentRequestStatus status,
            Pageable pageable
    );

    PaymentRequestResponse getPaymentRequest(UUID merchantUserId, UUID id);

    PaymentRequestResponse cancelPaymentRequest(UUID merchantUserId, UUID id);

    CustomerPaymentRequestResponse getPaymentRequestByCode(UUID customerUserId, String code);

    PayPaymentRequestResponse payPaymentRequest(
            UUID customerUserId,
            String code,
            String idempotencyKey,
            String clientIp,
            String userAgent
    );
}
