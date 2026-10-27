package com.securepay.wallet.service;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.util.HexFormat;

import static org.assertj.core.api.Assertions.assertThat;

class RazorpaySignatureTest {

    private static final String KEY_SECRET = "en5p7W8zTestSecretKeyRazorpay99";
    private RazorpayGatewayImpl gateway;

    @BeforeEach
    void setUp() {
        gateway = new RazorpayGatewayImpl("rzp_test_sample", KEY_SECRET);
    }

    @Test
    @DisplayName("Signature verification succeeds for known HMAC-SHA256 test vector")
    void testValidSignatureKnownVector() throws Exception {
        String orderId = "order_EKwxwAgItmmXdp";
        String paymentId = "pay_G34jklMnoPqrSt";
        String payload = orderId + "|" + paymentId;

        // Compute expected HMAC-SHA256
        Mac mac = Mac.getInstance("HmacSHA256");
        mac.init(new SecretKeySpec(KEY_SECRET.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
        byte[] digest = mac.doFinal(payload.getBytes(StandardCharsets.UTF_8));
        String expectedSignature = HexFormat.of().formatHex(digest);

        boolean isValid = gateway.verifySignature(orderId, paymentId, expectedSignature);
        assertThat(isValid).isTrue();
    }

    @Test
    @DisplayName("Signature verification fails when signature is tampered")
    void testTamperedSignatureFails() {
        String orderId = "order_EKwxwAgItmmXdp";
        String paymentId = "pay_G34jklMnoPqrSt";
        String fakeSignature = "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";

        boolean isValid = gateway.verifySignature(orderId, paymentId, fakeSignature);
        assertThat(isValid).isFalse();
    }

    @Test
    @DisplayName("Signature verification fails on order ID mismatch")
    void testMismatchedOrderIdFails() throws Exception {
        String orderId = "order_EKwxwAgItmmXdp";
        String paymentId = "pay_G34jklMnoPqrSt";
        String payload = orderId + "|" + paymentId;

        Mac mac = Mac.getInstance("HmacSHA256");
        mac.init(new SecretKeySpec(KEY_SECRET.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
        byte[] digest = mac.doFinal(payload.getBytes(StandardCharsets.UTF_8));
        String validSignatureForFirstOrder = HexFormat.of().formatHex(digest);

        // Verify with another order ID
        boolean isValid = gateway.verifySignature("order_DIFFERENT_12345", paymentId, validSignatureForFirstOrder);
        assertThat(isValid).isFalse();
    }
}
