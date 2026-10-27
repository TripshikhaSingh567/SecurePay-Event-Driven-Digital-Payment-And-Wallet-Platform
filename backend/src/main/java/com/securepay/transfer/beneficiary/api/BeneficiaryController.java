package com.securepay.transfer.beneficiary.api;

import com.securepay.transfer.beneficiary.domain.BeneficiaryStatus;
import com.securepay.transfer.beneficiary.service.BeneficiaryService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.util.UUID;

@RestController
@RequestMapping("/api/beneficiaries")
@PreAuthorize("hasAnyRole('CUSTOMER', 'MERCHANT')")
public class BeneficiaryController {

    private final BeneficiaryService beneficiaryService;

    public BeneficiaryController(BeneficiaryService beneficiaryService) {
        this.beneficiaryService = beneficiaryService;
    }

    @PostMapping(consumes = MediaType.APPLICATION_JSON_VALUE, produces = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<BeneficiaryResponse> addBeneficiary(
            @AuthenticationPrincipal Jwt jwt,
            @Valid @RequestBody CreateBeneficiaryRequest request,
            HttpServletRequest httpRequest
    ) {
        UUID ownerUserId = extractUserUuid(jwt);
        String clientIp = httpRequest.getRemoteAddr();
        String userAgent = httpRequest.getHeader("User-Agent");
        BeneficiaryResponse response = beneficiaryService.addBeneficiary(ownerUserId, request, clientIp, userAgent);
        return ResponseEntity.status(HttpStatus.CREATED).body(response);
    }

    @GetMapping(produces = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<BeneficiaryPageResponse> getBeneficiaries(
            @AuthenticationPrincipal Jwt jwt,
            @RequestParam(required = false) BeneficiaryStatus status,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "10") int size,
            @RequestParam(defaultValue = "createdAt,desc") String sort
    ) {
        UUID ownerUserId = extractUserUuid(jwt);

        Sort sorting = Sort.by(Sort.Direction.DESC, "createdAt");
        if (sort != null && !sort.isBlank()) {
            String[] parts = sort.split(",");
            String property = parts[0].trim();
            Sort.Direction direction = (parts.length > 1 && parts[1].equalsIgnoreCase("asc"))
                    ? Sort.Direction.ASC
                    : Sort.Direction.DESC;
            sorting = Sort.by(direction, property);
        }

        Pageable pageable = PageRequest.of(page, Math.min(size, 100), sorting);
        BeneficiaryPageResponse response = beneficiaryService.getBeneficiaries(ownerUserId, status, pageable);
        return ResponseEntity.ok(response);
    }

    @GetMapping(value = "/{id}", produces = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<BeneficiaryResponse> getBeneficiary(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable UUID id
    ) {
        UUID ownerUserId = extractUserUuid(jwt);
        BeneficiaryResponse response = beneficiaryService.getBeneficiary(ownerUserId, id);
        return ResponseEntity.ok(response);
    }

    @PostMapping(value = "/{id}/block", produces = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<BeneficiaryResponse> blockBeneficiary(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable UUID id,
            HttpServletRequest httpRequest
    ) {
        UUID ownerUserId = extractUserUuid(jwt);
        String clientIp = httpRequest.getRemoteAddr();
        String userAgent = httpRequest.getHeader("User-Agent");
        BeneficiaryResponse response = beneficiaryService.blockBeneficiary(ownerUserId, id, clientIp, userAgent);
        return ResponseEntity.ok(response);
    }

    @PostMapping(value = "/{id}/unblock", produces = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<BeneficiaryResponse> unblockBeneficiary(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable UUID id,
            HttpServletRequest httpRequest
    ) {
        UUID ownerUserId = extractUserUuid(jwt);
        String clientIp = httpRequest.getRemoteAddr();
        String userAgent = httpRequest.getHeader("User-Agent");
        BeneficiaryResponse response = beneficiaryService.unblockBeneficiary(ownerUserId, id, clientIp, userAgent);
        return ResponseEntity.ok(response);
    }

    private UUID extractUserUuid(Jwt jwt) {
        if (jwt == null || jwt.getSubject() == null) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "User identity not found in token");
        }
        try {
            return UUID.fromString(jwt.getSubject());
        } catch (IllegalArgumentException e) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Invalid user UUID in token subject");
        }
    }
}
