package com.securepay.merchant.domain;

import jakarta.persistence.*;

import java.time.Instant;
import java.util.Objects;
import java.util.UUID;

@Entity
@Table(name = "refund")
public class Refund {

    @Id
    private UUID id;

    @Column(name = "original_transaction_id", nullable = false)
    private UUID originalTransactionId;

    @Column(name = "refund_transaction_id", nullable = false, unique = true)
    private UUID refundTransactionId;

    @Column(name = "merchant_user_id", nullable = false)
    private UUID merchantUserId;

    @Column(name = "customer_user_id", nullable = false)
    private UUID customerUserId;

    @Column(name = "amount_minor", nullable = false)
    private Long amountMinor;

    @Column(nullable = false, length = 200)
    private String reason;

    @Column(length = 500)
    private String notes;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private RefundStatus status;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    public Refund() {
    }

    public Refund(
            UUID id,
            UUID originalTransactionId,
            UUID refundTransactionId,
            UUID merchantUserId,
            UUID customerUserId,
            Long amountMinor,
            String reason,
            String notes,
            RefundStatus status
    ) {
        this.id = id;
        this.originalTransactionId = originalTransactionId;
        this.refundTransactionId = refundTransactionId;
        this.merchantUserId = merchantUserId;
        this.customerUserId = customerUserId;
        this.amountMinor = amountMinor;
        this.reason = reason;
        this.notes = notes;
        this.status = status;
        this.createdAt = Instant.now();
    }

    public UUID getId() {
        return id;
    }

    public void setId(UUID id) {
        this.id = id;
    }

    public UUID getOriginalTransactionId() {
        return originalTransactionId;
    }

    public void setOriginalTransactionId(UUID originalTransactionId) {
        this.originalTransactionId = originalTransactionId;
    }

    public UUID getRefundTransactionId() {
        return refundTransactionId;
    }

    public void setRefundTransactionId(UUID refundTransactionId) {
        this.refundTransactionId = refundTransactionId;
    }

    public UUID getMerchantUserId() {
        return merchantUserId;
    }

    public void setMerchantUserId(UUID merchantUserId) {
        this.merchantUserId = merchantUserId;
    }

    public UUID getCustomerUserId() {
        return customerUserId;
    }

    public void setCustomerUserId(UUID customerUserId) {
        this.customerUserId = customerUserId;
    }

    public Long getAmountMinor() {
        return amountMinor;
    }

    public void setAmountMinor(Long amountMinor) {
        this.amountMinor = amountMinor;
    }

    public String getReason() {
        return reason;
    }

    public void setReason(String reason) {
        this.reason = reason;
    }

    public String getNotes() {
        return notes;
    }

    public void setNotes(String notes) {
        this.notes = notes;
    }

    public RefundStatus getStatus() {
        return status;
    }

    public void setStatus(RefundStatus status) {
        this.status = status;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }

    public void setCreatedAt(Instant createdAt) {
        this.createdAt = createdAt;
    }

    @Override
    public boolean equals(Object o) {
        if (this == o) return true;
        if (o == null || getClass() != o.getClass()) return false;
        Refund refund = (Refund) o;
        return Objects.equals(id, refund.id);
    }

    @Override
    public int hashCode() {
        return Objects.hash(id);
    }
}
