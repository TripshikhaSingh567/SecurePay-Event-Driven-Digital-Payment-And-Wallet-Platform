package com.securepay.payment.verify;

import com.razorpay.Order;
import com.razorpay.RazorpayClient;
import com.razorpay.RazorpayException;
import org.json.JSONObject;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.CommandLineRunner;
import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Component;

@Component
@Profile("verify-razorpay")
public class RazorpayVerificationRunner implements CommandLineRunner {

    private static final Logger log = LoggerFactory.getLogger(RazorpayVerificationRunner.class);

    private final String keyId;
    private final String keySecret;

    public RazorpayVerificationRunner(
            @Value("${securepay.razorpay.key-id:}") String keyId,
            @Value("${securepay.razorpay.key-secret:}") String keySecret) {
        this.keyId = keyId;
        this.keySecret = keySecret;
    }

    @Override
    public void run(String... args) {
        if (keyId == null || keyId.isBlank() || keyId.contains("placeholder") ||
            keySecret == null || keySecret.isBlank() || keySecret.contains("placeholder")) {
            log.warn("=================================================");
            log.warn("=== RAZORPAY SMOKE CHECK: BLOCKED ===");
            log.warn("Reason: RAZORPAY_KEY_ID or RAZORPAY_KEY_SECRET is missing or has placeholder value.");
            log.warn("=================================================");
            return;
        }

        try {
            RazorpayClient client = new RazorpayClient(keyId, keySecret);
            JSONObject orderRequest = new JSONObject();
            orderRequest.put("amount", 100); // 100 paise = 1 INR
            orderRequest.put("currency", "INR");
            orderRequest.put("receipt", "smoke_" + System.currentTimeMillis());

            Order order = client.orders.create(orderRequest);
            String orderId = order.get("id");
            String status = order.get("status");

            log.info("=================================================");
            log.info("=== RAZORPAY SMOKE CHECK: PASSED ===");
            log.info("Order ID: {}", orderId);
            log.info("Order Status: {}", status);
            log.info("=================================================");
        } catch (RazorpayException e) {
            log.error("=================================================");
            log.error("=== RAZORPAY SMOKE CHECK: FAILED ===");
            log.error("Error creating test order: {}", e.getMessage());
            log.error("=================================================");
        }
    }
}
