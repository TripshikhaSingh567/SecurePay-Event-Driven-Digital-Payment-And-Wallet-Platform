package com.securepay.wallet.service;

import com.razorpay.Order;
import com.razorpay.Payment;
import com.razorpay.RazorpayClient;
import com.razorpay.RazorpayException;
import org.json.JSONObject;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.ArrayList;
import java.util.HexFormat;
import java.util.List;

@Service
public class RazorpayGatewayImpl implements RazorpayGateway {

    private static final Logger log = LoggerFactory.getLogger(RazorpayGatewayImpl.class);

    private final String keyId;
    private final String keySecret;

    public RazorpayGatewayImpl(
            @Value("${securepay.razorpay.key-id:}") String keyId,
            @Value("${securepay.razorpay.key-secret:}") String keySecret
    ) {
        this.keyId = keyId;
        this.keySecret = keySecret;
    }

    private RazorpayClient getClient() throws RazorpayException {
        if (keyId == null || keyId.isBlank() || keySecret == null || keySecret.isBlank()) {
            throw new IllegalStateException("Razorpay credentials are not configured");
        }
        return new RazorpayClient(keyId, keySecret);
    }

    @Override
    public RazorpayOrder createOrder(long amountMinor, String currency, String receipt) {
        try {
            RazorpayClient client = getClient();
            JSONObject orderRequest = new JSONObject();
            orderRequest.put("amount", amountMinor);
            orderRequest.put("currency", currency != null ? currency : "INR");
            orderRequest.put("receipt", receipt);

            Order order = client.orders.create(orderRequest);
            String id = order.get("id");
            long amount = ((Number) order.get("amount")).longValue();
            String curr = order.get("currency");
            String status = order.get("status");

            return new RazorpayOrder(id, amount, curr, status);
        } catch (RazorpayException e) {
            log.error("Failed to create Razorpay order for receipt {}", receipt, e);
            throw new RuntimeException("Failed to create Razorpay order: " + e.getMessage(), e);
        }
    }

    @Override
    public RazorpayPayment fetchPayment(String paymentId) {
        try {
            RazorpayClient client = getClient();
            Payment payment = client.payments.fetch(paymentId);
            return mapPayment(payment);
        } catch (RazorpayException e) {
            log.error("Failed to fetch Razorpay payment {}", paymentId, e);
            throw new RuntimeException("Failed to fetch Razorpay payment: " + e.getMessage(), e);
        }
    }

    @Override
    public RazorpayPayment capturePayment(String paymentId, long amountMinor, String currency) {
        try {
            RazorpayClient client = getClient();
            JSONObject captureRequest = new JSONObject();
            captureRequest.put("amount", amountMinor);
            captureRequest.put("currency", currency != null ? currency : "INR");

            Payment captured = client.payments.capture(paymentId, captureRequest);
            return mapPayment(captured);
        } catch (RazorpayException e) {
            log.error("Failed to capture Razorpay payment {}", paymentId, e);
            throw new RuntimeException("Failed to capture Razorpay payment: " + e.getMessage(), e);
        }
    }

    @Override
    public List<RazorpayPayment> fetchOrderPayments(String orderId) {
        try {
            RazorpayClient client = getClient();
            List<Payment> payments = client.orders.fetchPayments(orderId);
            List<RazorpayPayment> result = new ArrayList<>();
            if (payments != null) {
                for (Payment p : payments) {
                    result.add(mapPayment(p));
                }
            }
            return result;
        } catch (RazorpayException e) {
            log.error("Failed to fetch payments for Razorpay order {}", orderId, e);
            throw new RuntimeException("Failed to fetch payments for order: " + e.getMessage(), e);
        }
    }

    @Override
    public boolean verifySignature(String orderId, String paymentId, String signature) {
        if (orderId == null || paymentId == null || signature == null || keySecret == null) {
            return false;
        }
        try {
            String payload = orderId + "|" + paymentId;
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(keySecret.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
            byte[] hmacBytes = mac.doFinal(payload.getBytes(StandardCharsets.UTF_8));
            String expectedSignature = HexFormat.of().formatHex(hmacBytes);

            return MessageDigest.isEqual(
                    expectedSignature.getBytes(StandardCharsets.UTF_8),
                    signature.toLowerCase().getBytes(StandardCharsets.UTF_8)
            );
        } catch (Exception e) {
            log.error("Error during signature verification", e);
            return false;
        }
    }

    @Override
    public String getKeyId() {
        return keyId;
    }

    private RazorpayPayment mapPayment(Payment payment) {
        String id = payment.get("id");
        String orderId = payment.has("order_id") && payment.get("order_id") != null ? payment.get("order_id") : null;
        long amount = ((Number) payment.get("amount")).longValue();
        String status = payment.get("status");
        String method = payment.has("method") && payment.get("method") != null ? payment.get("method") : null;

        return new RazorpayPayment(id, orderId, amount, status, method);
    }
}
