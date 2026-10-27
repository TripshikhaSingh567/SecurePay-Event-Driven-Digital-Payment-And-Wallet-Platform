package com.securepay.wallet.service;

import java.util.List;

public interface RazorpayGateway {

    RazorpayOrder createOrder(long amountMinor, String currency, String receipt);

    RazorpayPayment fetchPayment(String paymentId);

    RazorpayPayment capturePayment(String paymentId, long amountMinor, String currency);

    List<RazorpayPayment> fetchOrderPayments(String orderId);

    boolean verifySignature(String orderId, String paymentId, String signature);

    String getKeyId();
}
