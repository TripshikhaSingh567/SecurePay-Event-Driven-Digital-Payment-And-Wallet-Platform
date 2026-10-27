package com.securepay.wallet.api;

import com.fasterxml.jackson.annotation.JsonAlias;
import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.validation.constraints.NotBlank;

public record TopupVerifyRequest(
        @NotBlank(message = "razorpay_order_id is required")
        @JsonProperty("razorpay_order_id")
        @JsonAlias("razorpayOrderId")
        String razorpayOrderId,

        @NotBlank(message = "razorpay_payment_id is required")
        @JsonProperty("razorpay_payment_id")
        @JsonAlias("razorpayPaymentId")
        String razorpayPaymentId,

        @NotBlank(message = "razorpay_signature is required")
        @JsonProperty("razorpay_signature")
        @JsonAlias("razorpaySignature")
        String razorpaySignature
) {
}
