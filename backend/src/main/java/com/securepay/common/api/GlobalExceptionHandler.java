package com.securepay.common.api;

import com.securepay.common.appconfig.ConfigKeyNotFoundException;
import com.securepay.common.appconfig.InvalidConfigValueException;
import com.securepay.common.appconfig.MaintenanceModeException;
import com.securepay.common.idempotency.IdempotencyPayloadMismatchException;
import com.securepay.identity.api.EmailAlreadyRegisteredException;
import com.securepay.identity.api.IdentityProviderUnavailableException;
import com.securepay.identity.api.InvalidAccountTypeException;
import com.securepay.identity.api.WeakPasswordException;
import com.securepay.ledger.service.InsufficientFundsException;
import com.securepay.ledger.service.UnbalancedJournalException;
import com.securepay.fraud.domain.FraudAlertNotFoundException;
import com.securepay.merchant.service.exception.PaymentRequestExpiredException;
import com.securepay.merchant.service.exception.PaymentRequestNotFoundException;
import com.securepay.merchant.service.exception.PaymentRequestNotPayableException;
import com.securepay.merchant.service.exception.RefundExceedsRefundableException;
import com.securepay.notification.service.NotificationNotFoundException;
import com.securepay.transfer.service.exception.InvalidAmountException;
import com.securepay.transfer.service.exception.AlertAlreadyDecidedException;
import com.securepay.transfer.service.exception.BeneficiaryBlockedException;
import com.securepay.transfer.service.exception.BeneficiaryNotFoundException;
import com.securepay.transfer.service.exception.DailyLimitExceededException;
import com.securepay.transfer.service.exception.DuplicateBeneficiaryException;
import com.securepay.transfer.service.exception.RecipientNotAvailableException;
import com.securepay.wallet.domain.InvalidStateTransitionException;
import com.securepay.wallet.service.AmountOutOfRangeException;
import com.securepay.wallet.service.InvalidSignatureException;
import com.securepay.wallet.service.TransactionNotFoundException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.AuthenticationException;
import org.springframework.validation.FieldError;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.MissingRequestHeaderException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.server.ResponseStatusException;

import java.nio.charset.StandardCharsets;
import java.util.stream.Collectors;

@RestControllerAdvice
public class GlobalExceptionHandler {

    private static final Logger log = LoggerFactory.getLogger(GlobalExceptionHandler.class);
    private static final MediaType APPLICATION_JSON_UTF8 = new MediaType("application", "json", StandardCharsets.UTF_8);

    @ExceptionHandler(InvalidAccountTypeException.class)
    public ResponseEntity<ErrorResponse> handleInvalidAccountType(InvalidAccountTypeException ex) {
        String correlationId = CorrelationIdFilter.getCorrelationId();
        log.warn("Invalid account type [correlationId={}]: {}", correlationId, ex.getMessage());
        ErrorResponse body = new ErrorResponse(
                HttpStatus.BAD_REQUEST.value(),
                "INVALID_ACCOUNT_TYPE",
                ex.getMessage(),
                correlationId
        );
        return ResponseEntity.status(HttpStatus.BAD_REQUEST)
                .contentType(APPLICATION_JSON_UTF8)
                .body(body);
    }

    @ExceptionHandler(WeakPasswordException.class)
    public ResponseEntity<ErrorResponse> handleWeakPassword(WeakPasswordException ex) {
        String correlationId = CorrelationIdFilter.getCorrelationId();
        log.warn("Weak password rejected [correlationId={}]: {}", correlationId, ex.getMessage());
        ErrorResponse body = new ErrorResponse(
                HttpStatus.BAD_REQUEST.value(),
                "WEAK_PASSWORD",
                ex.getMessage(),
                correlationId
        );
        return ResponseEntity.status(HttpStatus.BAD_REQUEST)
                .contentType(APPLICATION_JSON_UTF8)
                .body(body);
    }

    @ExceptionHandler(EmailAlreadyRegisteredException.class)
    public ResponseEntity<ErrorResponse> handleEmailAlreadyRegistered(EmailAlreadyRegisteredException ex) {
        String correlationId = CorrelationIdFilter.getCorrelationId();
        log.warn("Duplicate registration rejected [correlationId={}]: {}", correlationId, ex.getMessage());
        ErrorResponse body = new ErrorResponse(
                HttpStatus.CONFLICT.value(),
                "EMAIL_ALREADY_REGISTERED",
                ex.getMessage(),
                correlationId
        );
        return ResponseEntity.status(HttpStatus.CONFLICT)
                .contentType(APPLICATION_JSON_UTF8)
                .body(body);
    }

    @ExceptionHandler(RateLimitExceededException.class)
    public ResponseEntity<ErrorResponse> handleRateLimitExceeded(RateLimitExceededException ex) {
        String correlationId = CorrelationIdFilter.getCorrelationId();
        log.warn("Rate limit exceeded [correlationId={}]: {}", correlationId, ex.getMessage());
        ErrorResponse body = new ErrorResponse(
                HttpStatus.TOO_MANY_REQUESTS.value(),
                "RATE_LIMITED",
                ex.getMessage(),
                correlationId
        );
        return ResponseEntity.status(HttpStatus.TOO_MANY_REQUESTS)
                .contentType(APPLICATION_JSON_UTF8)
                .body(body);
    }

    @ExceptionHandler(IdentityProviderUnavailableException.class)
    public ResponseEntity<ErrorResponse> handleIdentityProviderUnavailable(IdentityProviderUnavailableException ex) {
        String correlationId = CorrelationIdFilter.getCorrelationId();
        log.error("Identity provider unavailable [correlationId={}]: {}", correlationId, ex.getMessage());
        ErrorResponse body = new ErrorResponse(
                HttpStatus.SERVICE_UNAVAILABLE.value(),
                "IDENTITY_PROVIDER_UNAVAILABLE",
                ex.getMessage(),
                correlationId
        );
        return ResponseEntity.status(HttpStatus.SERVICE_UNAVAILABLE)
                .contentType(APPLICATION_JSON_UTF8)
                .body(body);
    }

    @ExceptionHandler(AmountOutOfRangeException.class)
    public ResponseEntity<ErrorResponse> handleAmountOutOfRange(AmountOutOfRangeException ex) {
        String correlationId = CorrelationIdFilter.getCorrelationId();
        log.warn("Amount out of range [correlationId={}]: {}", correlationId, ex.getMessage());
        ErrorResponse body = new ErrorResponse(
                HttpStatus.BAD_REQUEST.value(),
                "AMOUNT_OUT_OF_RANGE",
                ex.getMessage(),
                correlationId
        );
        return ResponseEntity.status(HttpStatus.BAD_REQUEST)
                .contentType(APPLICATION_JSON_UTF8)
                .body(body);
    }

    @ExceptionHandler(InvalidSignatureException.class)
    public ResponseEntity<ErrorResponse> handleInvalidSignature(InvalidSignatureException ex) {
        String correlationId = CorrelationIdFilter.getCorrelationId();
        log.warn("Invalid signature [correlationId={}]: {}", correlationId, ex.getMessage());
        ErrorResponse body = new ErrorResponse(
                HttpStatus.BAD_REQUEST.value(),
                "INVALID_SIGNATURE",
                ex.getMessage(),
                correlationId
        );
        return ResponseEntity.status(HttpStatus.BAD_REQUEST)
                .contentType(APPLICATION_JSON_UTF8)
                .body(body);
    }

    @ExceptionHandler(TransactionNotFoundException.class)
    public ResponseEntity<ErrorResponse> handleTransactionNotFound(TransactionNotFoundException ex) {
        String correlationId = CorrelationIdFilter.getCorrelationId();
        log.warn("Transaction not found [correlationId={}]: {}", correlationId, ex.getMessage());
        ErrorResponse body = new ErrorResponse(
                HttpStatus.NOT_FOUND.value(),
                "TRANSACTION_NOT_FOUND",
                ex.getMessage(),
                correlationId
        );
        return ResponseEntity.status(HttpStatus.NOT_FOUND)
                .contentType(APPLICATION_JSON_UTF8)
                .body(body);
    }

    @ExceptionHandler(NotificationNotFoundException.class)
    public ResponseEntity<ErrorResponse> handleNotificationNotFound(NotificationNotFoundException ex) {
        String correlationId = CorrelationIdFilter.getCorrelationId();
        log.warn("Notification not found [correlationId={}]: {}", correlationId, ex.getMessage());
        ErrorResponse body = new ErrorResponse(
                HttpStatus.NOT_FOUND.value(),
                "NOTIFICATION_NOT_FOUND",
                ex.getMessage(),
                correlationId
        );
        return ResponseEntity.status(HttpStatus.NOT_FOUND)
                .contentType(APPLICATION_JSON_UTF8)
                .body(body);
    }

    @ExceptionHandler(IdempotencyPayloadMismatchException.class)
    public ResponseEntity<ErrorResponse> handleIdempotencyPayloadMismatch(IdempotencyPayloadMismatchException ex) {
        String correlationId = CorrelationIdFilter.getCorrelationId();
        log.warn("Idempotency payload mismatch [correlationId={}]: {}", correlationId, ex.getMessage());
        ErrorResponse body = new ErrorResponse(
                HttpStatus.UNPROCESSABLE_ENTITY.value(),
                "IDEMPOTENCY_PAYLOAD_MISMATCH",
                ex.getMessage(),
                correlationId
        );
        return ResponseEntity.status(HttpStatus.UNPROCESSABLE_ENTITY)
                .contentType(APPLICATION_JSON_UTF8)
                .body(body);
    }

    @ExceptionHandler(UnbalancedJournalException.class)
    public ResponseEntity<ErrorResponse> handleUnbalancedJournal(UnbalancedJournalException ex) {
        String correlationId = CorrelationIdFilter.getCorrelationId();
        log.error("Unbalanced journal error [correlationId={}]: {}", correlationId, ex.getMessage());
        ErrorResponse body = new ErrorResponse(
                HttpStatus.BAD_REQUEST.value(),
                "UNBALANCED_JOURNAL",
                ex.getMessage(),
                correlationId
        );
        return ResponseEntity.status(HttpStatus.BAD_REQUEST)
                .contentType(APPLICATION_JSON_UTF8)
                .body(body);
    }

    @ExceptionHandler(InsufficientFundsException.class)
    public ResponseEntity<ErrorResponse> handleInsufficientFunds(InsufficientFundsException ex) {
        String correlationId = CorrelationIdFilter.getCorrelationId();
        log.warn("Insufficient funds [correlationId={}]: {}", correlationId, ex.getMessage());
        ErrorResponse body = new ErrorResponse(
                HttpStatus.UNPROCESSABLE_ENTITY.value(),
                "INSUFFICIENT_FUNDS",
                ex.getMessage(),
                correlationId
        );
        return ResponseEntity.status(HttpStatus.UNPROCESSABLE_ENTITY)
                .contentType(APPLICATION_JSON_UTF8)
                .body(body);
    }

    @ExceptionHandler(RecipientNotAvailableException.class)
    public ResponseEntity<ErrorResponse> handleRecipientNotAvailable(RecipientNotAvailableException ex) {
        String correlationId = CorrelationIdFilter.getCorrelationId();
        log.warn("Recipient not available [correlationId={}]: {}", correlationId, ex.getMessage());
        ErrorResponse body = new ErrorResponse(
                HttpStatus.UNPROCESSABLE_ENTITY.value(),
                "RECIPIENT_NOT_AVAILABLE",
                ex.getMessage(),
                correlationId
        );
        return ResponseEntity.status(HttpStatus.UNPROCESSABLE_ENTITY)
                .contentType(APPLICATION_JSON_UTF8)
                .body(body);
    }

    @ExceptionHandler(BeneficiaryBlockedException.class)
    public ResponseEntity<ErrorResponse> handleBeneficiaryBlocked(BeneficiaryBlockedException ex) {
        String correlationId = CorrelationIdFilter.getCorrelationId();
        log.warn("Beneficiary blocked [correlationId={}]: {}", correlationId, ex.getMessage());
        ErrorResponse body = new ErrorResponse(
                HttpStatus.UNPROCESSABLE_ENTITY.value(),
                "BENEFICIARY_BLOCKED",
                ex.getMessage(),
                correlationId
        );
        return ResponseEntity.status(HttpStatus.UNPROCESSABLE_ENTITY)
                .contentType(APPLICATION_JSON_UTF8)
                .body(body);
    }

    @ExceptionHandler(DailyLimitExceededException.class)
    public ResponseEntity<ErrorResponse> handleDailyLimitExceeded(DailyLimitExceededException ex) {
        String correlationId = CorrelationIdFilter.getCorrelationId();
        log.warn("Daily limit exceeded [correlationId={}]: {}", correlationId, ex.getMessage());
        ErrorResponse body = new ErrorResponse(
                HttpStatus.UNPROCESSABLE_ENTITY.value(),
                "DAILY_LIMIT_EXCEEDED",
                ex.getMessage(),
                correlationId
        );
        return ResponseEntity.status(HttpStatus.UNPROCESSABLE_ENTITY)
                .contentType(APPLICATION_JSON_UTF8)
                .body(body);
    }

    @ExceptionHandler(DuplicateBeneficiaryException.class)
    public ResponseEntity<ErrorResponse> handleDuplicateBeneficiary(DuplicateBeneficiaryException ex) {
        String correlationId = CorrelationIdFilter.getCorrelationId();
        log.warn("Duplicate beneficiary [correlationId={}]: {}", correlationId, ex.getMessage());
        ErrorResponse body = new ErrorResponse(
                HttpStatus.CONFLICT.value(),
                "DUPLICATE_BENEFICIARY",
                ex.getMessage(),
                correlationId
        );
        return ResponseEntity.status(HttpStatus.CONFLICT)
                .contentType(APPLICATION_JSON_UTF8)
                .body(body);
    }

    @ExceptionHandler(BeneficiaryNotFoundException.class)
    public ResponseEntity<ErrorResponse> handleBeneficiaryNotFound(BeneficiaryNotFoundException ex) {
        String correlationId = CorrelationIdFilter.getCorrelationId();
        log.warn("Beneficiary not found [correlationId={}]: {}", correlationId, ex.getMessage());
        ErrorResponse body = new ErrorResponse(
                HttpStatus.NOT_FOUND.value(),
                "BENEFICIARY_NOT_FOUND",
                ex.getMessage(),
                correlationId
        );
        return ResponseEntity.status(HttpStatus.NOT_FOUND)
                .contentType(APPLICATION_JSON_UTF8)
                .body(body);
    }

    @ExceptionHandler(InvalidAmountException.class)
    public ResponseEntity<ErrorResponse> handleInvalidAmount(InvalidAmountException ex) {
        String correlationId = CorrelationIdFilter.getCorrelationId();
        log.warn("Invalid transfer amount [correlationId={}]: {}", correlationId, ex.getMessage());
        ErrorResponse body = new ErrorResponse(
                HttpStatus.BAD_REQUEST.value(),
                "INVALID_AMOUNT",
                ex.getMessage(),
                correlationId
        );
        return ResponseEntity.status(HttpStatus.BAD_REQUEST)
                .contentType(APPLICATION_JSON_UTF8)
                .body(body);
    }

    @ExceptionHandler(FraudAlertNotFoundException.class)
    public ResponseEntity<ErrorResponse> handleFraudAlertNotFound(FraudAlertNotFoundException ex) {
        String correlationId = CorrelationIdFilter.getCorrelationId();
        log.warn("Fraud alert not found [correlationId={}]: {}", correlationId, ex.getMessage());
        ErrorResponse body = new ErrorResponse(
                HttpStatus.NOT_FOUND.value(),
                "FRAUD_ALERT_NOT_FOUND",
                ex.getMessage(),
                correlationId
        );
        return ResponseEntity.status(HttpStatus.NOT_FOUND)
                .contentType(APPLICATION_JSON_UTF8)
                .body(body);
    }

    @ExceptionHandler(PaymentRequestNotFoundException.class)
    public ResponseEntity<ErrorResponse> handlePaymentRequestNotFound(PaymentRequestNotFoundException ex) {
        String correlationId = CorrelationIdFilter.getCorrelationId();
        log.warn("Payment request not found [correlationId={}]: {}", correlationId, ex.getMessage());
        ErrorResponse body = new ErrorResponse(
                HttpStatus.NOT_FOUND.value(),
                "PAYMENT_REQUEST_NOT_FOUND",
                ex.getMessage(),
                correlationId
        );
        return ResponseEntity.status(HttpStatus.NOT_FOUND)
                .contentType(APPLICATION_JSON_UTF8)
                .body(body);
    }

    @ExceptionHandler(PaymentRequestExpiredException.class)
    public ResponseEntity<ErrorResponse> handlePaymentRequestExpired(PaymentRequestExpiredException ex) {
        String correlationId = CorrelationIdFilter.getCorrelationId();
        log.warn("Payment request expired [correlationId={}]: {}", correlationId, ex.getMessage());
        ErrorResponse body = new ErrorResponse(
                HttpStatus.GONE.value(),
                "PAYMENT_REQUEST_EXPIRED",
                ex.getMessage(),
                correlationId
        );
        return ResponseEntity.status(HttpStatus.GONE)
                .contentType(APPLICATION_JSON_UTF8)
                .body(body);
    }

    @ExceptionHandler(PaymentRequestNotPayableException.class)
    public ResponseEntity<ErrorResponse> handlePaymentRequestNotPayable(PaymentRequestNotPayableException ex) {
        String correlationId = CorrelationIdFilter.getCorrelationId();
        log.warn("Payment request not payable [correlationId={}]: {}", correlationId, ex.getMessage());
        ErrorResponse body = new ErrorResponse(
                HttpStatus.CONFLICT.value(),
                "PAYMENT_REQUEST_NOT_PAYABLE",
                ex.getMessage(),
                correlationId
        );
        return ResponseEntity.status(HttpStatus.CONFLICT)
                .contentType(APPLICATION_JSON_UTF8)
                .body(body);
    }

    @ExceptionHandler(RefundExceedsRefundableException.class)
    public ResponseEntity<ErrorResponse> handleRefundExceedsRefundable(RefundExceedsRefundableException ex) {
        String correlationId = CorrelationIdFilter.getCorrelationId();
        log.warn("Refund exceeds refundable [correlationId={}]: {}", correlationId, ex.getMessage());
        ErrorResponse body = new ErrorResponse(
                HttpStatus.UNPROCESSABLE_ENTITY.value(),
                "REFUND_EXCEEDS_REFUNDABLE",
                ex.getMessage(),
                correlationId
        );
        return ResponseEntity.status(HttpStatus.UNPROCESSABLE_ENTITY)
                .contentType(APPLICATION_JSON_UTF8)
                .body(body);
    }

    @ExceptionHandler(AlertAlreadyDecidedException.class)
    public ResponseEntity<ErrorResponse> handleAlertAlreadyDecided(AlertAlreadyDecidedException ex) {
        String correlationId = CorrelationIdFilter.getCorrelationId();
        log.warn("Alert already decided [correlationId={}]: {}", correlationId, ex.getMessage());
        ErrorResponse body = new ErrorResponse(
                HttpStatus.CONFLICT.value(),
                "ALERT_ALREADY_DECIDED",
                ex.getMessage(),
                correlationId
        );
        return ResponseEntity.status(HttpStatus.CONFLICT)
                .contentType(APPLICATION_JSON_UTF8)
                .body(body);
    }

    @ExceptionHandler(InvalidStateTransitionException.class)
    public ResponseEntity<ErrorResponse> handleInvalidStateTransition(InvalidStateTransitionException ex) {
        String correlationId = CorrelationIdFilter.getCorrelationId();
        log.warn("Invalid state transition [correlationId={}]: {}", correlationId, ex.getMessage());
        ErrorResponse body = new ErrorResponse(
                HttpStatus.BAD_REQUEST.value(),
                "INVALID_STATE_TRANSITION",
                ex.getMessage(),
                correlationId
        );
        return ResponseEntity.status(HttpStatus.BAD_REQUEST)
                .contentType(APPLICATION_JSON_UTF8)
                .body(body);
    }

    @ExceptionHandler(MissingRequestHeaderException.class)
    public ResponseEntity<ErrorResponse> handleMissingRequestHeader(MissingRequestHeaderException ex) {
        String correlationId = CorrelationIdFilter.getCorrelationId();
        log.warn("Missing request header [correlationId={}]: {}", correlationId, ex.getHeaderName());
        ErrorResponse body = new ErrorResponse(
                HttpStatus.BAD_REQUEST.value(),
                "MISSING_HEADER",
                "Required request header '" + ex.getHeaderName() + "' is not present",
                correlationId
        );
        return ResponseEntity.status(HttpStatus.BAD_REQUEST)
                .contentType(APPLICATION_JSON_UTF8)
                .body(body);
    }

    @ExceptionHandler(HttpMessageNotReadableException.class)
    public ResponseEntity<ErrorResponse> handleHttpMessageNotReadable(HttpMessageNotReadableException ex) {
        Throwable cause = ex.getCause();
        while (cause != null) {
            if (cause instanceof InvalidAccountTypeException iate) {
                return handleInvalidAccountType(iate);
            }
            cause = cause.getCause();
        }

        String correlationId = CorrelationIdFilter.getCorrelationId();
        log.warn("Malformed HTTP message [correlationId={}]: {}", correlationId, ex.getMessage());
        ErrorResponse body = new ErrorResponse(
                HttpStatus.BAD_REQUEST.value(),
                "MALFORMED_REQUEST",
                "Malformed JSON request payload",
                correlationId
        );
        return ResponseEntity.status(HttpStatus.BAD_REQUEST)
                .contentType(APPLICATION_JSON_UTF8)
                .body(body);
    }

    @ExceptionHandler(MethodArgumentNotValidException.class)
    public ResponseEntity<ErrorResponse> handleValidationException(MethodArgumentNotValidException ex) {
        String details = ex.getBindingResult().getFieldErrors().stream()
                .map(FieldError::getDefaultMessage)
                .collect(Collectors.joining(", "));
        String correlationId = CorrelationIdFilter.getCorrelationId();
        log.warn("Validation error [correlationId={}]: {}", correlationId, details);
        ErrorResponse body = new ErrorResponse(
                HttpStatus.BAD_REQUEST.value(),
                "VALIDATION_ERROR",
                details.isBlank() ? "Invalid request payload" : details,
                correlationId
        );
        return ResponseEntity.status(HttpStatus.BAD_REQUEST)
                .contentType(APPLICATION_JSON_UTF8)
                .body(body);
    }

    @ExceptionHandler(MaintenanceModeException.class)
    public ResponseEntity<ErrorResponse> handleMaintenanceMode(MaintenanceModeException ex) {
        String correlationId = CorrelationIdFilter.getCorrelationId();
        log.warn("Request rejected due to maintenance mode [correlationId={}]: {}", correlationId, ex.getMessage());
        ErrorResponse body = new ErrorResponse(
                HttpStatus.SERVICE_UNAVAILABLE.value(),
                "MAINTENANCE_MODE",
                ex.getMessage(),
                correlationId
        );
        return ResponseEntity.status(HttpStatus.SERVICE_UNAVAILABLE)
                .contentType(APPLICATION_JSON_UTF8)
                .body(body);
    }

    @ExceptionHandler(InvalidConfigValueException.class)
    public ResponseEntity<ErrorResponse> handleInvalidConfigValue(InvalidConfigValueException ex) {
        String correlationId = CorrelationIdFilter.getCorrelationId();
        log.warn("Invalid config value [correlationId={}]: {}", correlationId, ex.getMessage());
        ErrorResponse body = new ErrorResponse(
                HttpStatus.BAD_REQUEST.value(),
                "INVALID_CONFIG_VALUE",
                ex.getMessage(),
                correlationId
        );
        return ResponseEntity.status(HttpStatus.BAD_REQUEST)
                .contentType(APPLICATION_JSON_UTF8)
                .body(body);
    }

    @ExceptionHandler(ConfigKeyNotFoundException.class)
    public ResponseEntity<ErrorResponse> handleConfigKeyNotFound(ConfigKeyNotFoundException ex) {
        String correlationId = CorrelationIdFilter.getCorrelationId();
        log.warn("Config key not found [correlationId={}]: {}", correlationId, ex.getMessage());
        ErrorResponse body = new ErrorResponse(
                HttpStatus.NOT_FOUND.value(),
                "CONFIG_KEY_NOT_FOUND",
                ex.getMessage(),
                correlationId
        );
        return ResponseEntity.status(HttpStatus.NOT_FOUND)
                .contentType(APPLICATION_JSON_UTF8)
                .body(body);
    }

    @ExceptionHandler(AccessDeniedException.class)
    public ResponseEntity<ErrorResponse> handleAccessDenied(AccessDeniedException ex) {
        String correlationId = CorrelationIdFilter.getCorrelationId();
        log.warn("Access denied [correlationId={}]: {}", correlationId, ex.getMessage());
        ErrorResponse body = new ErrorResponse(
                HttpStatus.FORBIDDEN.value(),
                "ACCESS_DENIED",
                "Access is denied to the requested resource",
                correlationId
        );
        return ResponseEntity.status(HttpStatus.FORBIDDEN)
                .contentType(APPLICATION_JSON_UTF8)
                .body(body);
    }

    @ExceptionHandler(AuthenticationException.class)
    public ResponseEntity<ErrorResponse> handleAuthenticationException(AuthenticationException ex) {
        String correlationId = CorrelationIdFilter.getCorrelationId();
        log.warn("Authentication failed [correlationId={}]: {}", correlationId, ex.getMessage());
        ErrorResponse body = new ErrorResponse(
                HttpStatus.UNAUTHORIZED.value(),
                "UNAUTHORIZED",
                "Full authentication is required to access this resource",
                correlationId
        );
        return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                .contentType(APPLICATION_JSON_UTF8)
                .body(body);
    }

    @ExceptionHandler(ResponseStatusException.class)
    public ResponseEntity<ErrorResponse> handleResponseStatus(ResponseStatusException ex) {
        String correlationId = CorrelationIdFilter.getCorrelationId();
        int statusCode = ex.getStatusCode().value();
        String reason = ex.getReason() != null ? ex.getReason() : ex.getMessage();
        log.warn("Response status exception [correlationId={}]: {} {}", correlationId, statusCode, reason);
        ErrorResponse body = new ErrorResponse(
                statusCode,
                "HTTP_" + statusCode,
                reason,
                correlationId
        );
        return ResponseEntity.status(ex.getStatusCode())
                .contentType(APPLICATION_JSON_UTF8)
                .body(body);
    }

    @ExceptionHandler(Exception.class)
    public ResponseEntity<ErrorResponse> handleGenericException(Exception ex) {
        String correlationId = CorrelationIdFilter.getCorrelationId();
        log.error("Unhandled internal error [correlationId={}]:", correlationId, ex);
        ErrorResponse body = new ErrorResponse(
                HttpStatus.INTERNAL_SERVER_ERROR.value(),
                "INTERNAL_ERROR",
                "An unexpected server error occurred. Please contact support with the correlation ID.",
                correlationId
        );
        return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR)
                .contentType(APPLICATION_JSON_UTF8)
                .body(body);
    }
}
