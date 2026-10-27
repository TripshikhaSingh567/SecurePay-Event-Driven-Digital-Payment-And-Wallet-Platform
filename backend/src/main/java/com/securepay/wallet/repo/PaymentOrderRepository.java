package com.securepay.wallet.repo;

import com.securepay.wallet.domain.PaymentOrder;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;
import java.util.UUID;

public interface PaymentOrderRepository extends JpaRepository<PaymentOrder, UUID> {

    Optional<PaymentOrder> findByTransactionId(UUID transactionId);

    Optional<PaymentOrder> findByRazorpayOrderId(String razorpayOrderId);
}
