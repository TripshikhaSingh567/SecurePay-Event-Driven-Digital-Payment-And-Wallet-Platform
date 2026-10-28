package com.securepay.admin.api;

import com.securepay.common.appconfig.ApplicationConfiguration;
import com.securepay.common.appconfig.ConfigService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/admin/config")
public class AdminConfigController {

    private final ConfigService configService;

    public AdminConfigController(ConfigService configService) {
        this.configService = configService;
    }

    @GetMapping
    public ResponseEntity<List<AdminConfigItemResponse>> getAllConfigs() {
        List<AdminConfigItemResponse> responses = configService.getAllConfigurations().stream()
                .map(this::mapToResponse)
                .toList();
        return ResponseEntity.ok(responses);
    }

    @GetMapping("/{key}")
    public ResponseEntity<AdminConfigItemResponse> getConfig(@PathVariable String key) {
        ApplicationConfiguration config = configService.getConfiguration(key);
        return ResponseEntity.ok(mapToResponse(config));
    }

    @PutMapping("/{key}")
    public ResponseEntity<AdminConfigItemResponse> updateConfig(
            @PathVariable String key,
            @Valid @RequestBody UpdateConfigRequest request,
            @AuthenticationPrincipal Jwt jwt,
            HttpServletRequest httpRequest
    ) {
        String actor = (jwt != null && jwt.getSubject() != null) ? jwt.getSubject() : "ADMIN";
        String clientIp = httpRequest.getRemoteAddr();
        String userAgent = httpRequest.getHeader("User-Agent");

        ApplicationConfiguration updated = configService.updateConfiguration(
                key,
                request.value(),
                actor,
                clientIp,
                userAgent
        );
        return ResponseEntity.ok(mapToResponse(updated));
    }

    private AdminConfigItemResponse mapToResponse(ApplicationConfiguration config) {
        return new AdminConfigItemResponse(
                config.getConfigKey(),
                config.getConfigValue(),
                config.getDescription(),
                config.getUpdatedBy(),
                config.getUpdatedAt()
        );
    }
}
