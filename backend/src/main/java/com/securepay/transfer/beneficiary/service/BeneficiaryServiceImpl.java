package com.securepay.transfer.beneficiary.service;

import com.securepay.audit.service.AuditService;
import com.securepay.common.util.EmailMasker;
import com.securepay.identity.domain.UserProfile;
import com.securepay.identity.service.IdentityService;
import com.securepay.transfer.beneficiary.api.BeneficiaryPageResponse;
import com.securepay.transfer.beneficiary.api.BeneficiaryResponse;
import com.securepay.transfer.beneficiary.api.CreateBeneficiaryRequest;
import com.securepay.transfer.beneficiary.domain.Beneficiary;
import com.securepay.transfer.beneficiary.domain.BeneficiaryStatus;
import com.securepay.transfer.beneficiary.repo.BeneficiaryRepository;
import com.securepay.transfer.service.exception.BeneficiaryNotFoundException;
import com.securepay.transfer.service.exception.DuplicateBeneficiaryException;
import com.securepay.transfer.service.exception.RecipientNotAvailableException;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Service
public class BeneficiaryServiceImpl implements BeneficiaryService {

    private final BeneficiaryRepository beneficiaryRepository;
    private final IdentityService identityService;
    private final BeneficiaryRateLimiter rateLimiter;
    private final AuditService auditService;

    public BeneficiaryServiceImpl(
            BeneficiaryRepository beneficiaryRepository,
            IdentityService identityService,
            BeneficiaryRateLimiter rateLimiter,
            AuditService auditService
    ) {
        this.beneficiaryRepository = beneficiaryRepository;
        this.identityService = identityService;
        this.rateLimiter = rateLimiter;
        this.auditService = auditService;
    }

    @Override
    @Transactional
    public BeneficiaryResponse addBeneficiary(UUID ownerUserId, CreateBeneficiaryRequest request, String clientIp, String userAgent) {
        // Enforce 10 req/min rate limit per user
        rateLimiter.checkRateLimit(ownerUserId);

        String normalizedEmail = request.email().trim().toLowerCase();
        Optional<UserProfile> recipientOpt = identityService.findByEmail(normalizedEmail);

        // Anti-enumeration: Missing, self, or non-active accounts return identical error
        if (recipientOpt.isEmpty()
                || recipientOpt.get().getId().equals(ownerUserId)
                || !"ACTIVE".equalsIgnoreCase(recipientOpt.get().getStatus())) {
            throw new RecipientNotAvailableException("Recipient is not available");
        }

        UserProfile recipient = recipientOpt.get();

        if (beneficiaryRepository.existsByOwnerUserIdAndBeneficiaryUserId(ownerUserId, recipient.getId())) {
            throw new DuplicateBeneficiaryException("Beneficiary is already added");
        }

        UUID beneficiaryId = UUID.randomUUID();
        String nickname = (request.nickname() != null && !request.nickname().isBlank())
                ? request.nickname().trim()
                : null;

        Beneficiary beneficiary = new Beneficiary(
            beneficiaryId,
            ownerUserId,
            recipient.getId(),
            nickname,
            BeneficiaryStatus.ACTIVE
        );

        beneficiaryRepository.save(beneficiary);

        auditService.record(
                ownerUserId.toString(),
                "BENEFICIARY_ADDED",
                "BENEFICIARY",
                beneficiaryId.toString(),
                clientIp,
                userAgent,
                "Added beneficiary: " + recipient.getId()
        );

        return mapToResponse(beneficiary, recipient);
    }

    @Override
    @Transactional(readOnly = true)
    public BeneficiaryPageResponse getBeneficiaries(UUID ownerUserId, BeneficiaryStatus status, Pageable pageable) {
        Page<Beneficiary> page = (status == null)
                ? beneficiaryRepository.findByOwnerUserId(ownerUserId, pageable)
                : beneficiaryRepository.findByOwnerUserIdAndStatus(ownerUserId, status, pageable);

        List<BeneficiaryResponse> content = page.getContent().stream()
                .map(this::mapToResponse)
                .toList();

        return new BeneficiaryPageResponse(content, page.getNumber(), page.getSize(), page.getTotalElements(), page.getTotalPages());
    }

    @Override
    @Transactional(readOnly = true)
    public BeneficiaryResponse getBeneficiary(UUID ownerUserId, UUID beneficiaryId) {
        Beneficiary beneficiary = beneficiaryRepository.findByIdAndOwnerUserId(beneficiaryId, ownerUserId)
                .orElseThrow(() -> new BeneficiaryNotFoundException("Beneficiary not found: " + beneficiaryId));

        return mapToResponse(beneficiary);
    }

    @Override
    @Transactional
    public BeneficiaryResponse blockBeneficiary(UUID ownerUserId, UUID beneficiaryId, String clientIp, String userAgent) {
        Beneficiary beneficiary = beneficiaryRepository.findByIdAndOwnerUserId(beneficiaryId, ownerUserId)
                .orElseThrow(() -> new BeneficiaryNotFoundException("Beneficiary not found: " + beneficiaryId));

        beneficiary.setStatus(BeneficiaryStatus.BLOCKED);
        beneficiary.setUpdatedAt(Instant.now());
        beneficiaryRepository.save(beneficiary);

        auditService.record(
                ownerUserId.toString(),
                "BENEFICIARY_BLOCKED",
                "BENEFICIARY",
                beneficiary.getId().toString(),
                clientIp,
                userAgent,
                "Blocked beneficiary: " + beneficiary.getBeneficiaryUserId()
        );

        return mapToResponse(beneficiary);
    }

    @Override
    @Transactional
    public BeneficiaryResponse unblockBeneficiary(UUID ownerUserId, UUID beneficiaryId, String clientIp, String userAgent) {
        Beneficiary beneficiary = beneficiaryRepository.findByIdAndOwnerUserId(beneficiaryId, ownerUserId)
                .orElseThrow(() -> new BeneficiaryNotFoundException("Beneficiary not found: " + beneficiaryId));

        beneficiary.setStatus(BeneficiaryStatus.ACTIVE);
        beneficiary.setUpdatedAt(Instant.now());
        beneficiaryRepository.save(beneficiary);

        auditService.record(
                ownerUserId.toString(),
                "BENEFICIARY_UNBLOCKED",
                "BENEFICIARY",
                beneficiary.getId().toString(),
                clientIp,
                userAgent,
                "Unblocked beneficiary: " + beneficiary.getBeneficiaryUserId()
        );

        return mapToResponse(beneficiary);
    }

    private BeneficiaryResponse mapToResponse(Beneficiary beneficiary) {
        UserProfile recipient = identityService.findById(beneficiary.getBeneficiaryUserId())
                .orElse(null);
        return mapToResponse(beneficiary, recipient);
    }

    private BeneficiaryResponse mapToResponse(Beneficiary beneficiary, UserProfile recipient) {
        String fullName = recipient != null ? recipient.getFullName() : "Unknown User";
        String rawEmail = recipient != null ? recipient.getEmail() : "";
        String maskedEmail = EmailMasker.mask(rawEmail);

        return new BeneficiaryResponse(
                beneficiary.getId(),
                beneficiary.getBeneficiaryUserId(),
                fullName,
                maskedEmail,
                beneficiary.getNickname(),
                beneficiary.getStatus(),
                beneficiary.getCreatedAt()
        );
    }
}
