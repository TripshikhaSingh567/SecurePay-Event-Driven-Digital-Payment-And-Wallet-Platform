package com.securepay.merchant.service;

import java.util.UUID;

public interface MerchantPaymentSagaHook {

    void onTransactionCompleted(UUID transactionId);

    void onTransactionReversed(UUID transactionId);

    void onTransactionFailed(UUID transactionId);
}
