package com.securepay.common.appconfig;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.servlet.HandlerInterceptor;

@Component
public class MaintenanceModeInterceptor implements HandlerInterceptor {

    private static final Logger log = LoggerFactory.getLogger(MaintenanceModeInterceptor.class);

    private final ConfigService configService;

    public MaintenanceModeInterceptor(ConfigService configService) {
        this.configService = configService;
    }

    @Override
    public boolean preHandle(HttpServletRequest request, HttpServletResponse response, Object handler) {
        if (!"POST".equalsIgnoreCase(request.getMethod())) {
            return true;
        }

        if (!configService.isMaintenanceMode()) {
            return true;
        }

        String uri = request.getRequestURI();
        // Check for money-moving endpoints:
        // 1. Top-up creation: /api/wallet/topups (including verify)
        // 2. Transfers initiation: /api/transfers
        // 3. Customer payment of merchant request: /api/payment-requests/{code}/pay
        // 4. Merchant refund creation: /api/merchant/payments/{id}/refunds
        boolean isMoneyMoving = uri.startsWith("/api/wallet/topups")
                || uri.startsWith("/api/transfers")
                || (uri.startsWith("/api/payment-requests") && uri.endsWith("/pay"))
                || (uri.startsWith("/api/merchant/payments") && uri.endsWith("/refunds"));

        if (isMoneyMoving) {
            log.warn("Blocked money-moving request {} {} due to maintenance mode", request.getMethod(), uri);
            throw new MaintenanceModeException("Platform is currently in maintenance mode. Money-moving operations are temporarily suspended.");
        }

        return true;
    }
}
