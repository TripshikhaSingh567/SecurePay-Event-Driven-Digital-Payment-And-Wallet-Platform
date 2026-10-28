package com.securepay.merchant.service;

import com.securepay.merchant.repo.PaymentRequestRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;

@Component
public class PaymentRequestExpiryJob {

    private static final Logger log = LoggerFactory.getLogger(PaymentRequestExpiryJob.class);

    private final PaymentRequestRepository paymentRequestRepository;

    public PaymentRequestExpiryJob(PaymentRequestRepository paymentRequestRepository) {
        this.paymentRequestRepository = paymentRequestRepository;
    }

    @Scheduled(cron = "0 * * * * *")
    @Transactional
    public void expireOpenRequests() {
        int count = paymentRequestRepository.expireOpenRequestsOlderThan(Instant.now());
        if (count > 0) {
            log.info("Expired {} open payment requests past expiry time", count);
        }
    }
}
