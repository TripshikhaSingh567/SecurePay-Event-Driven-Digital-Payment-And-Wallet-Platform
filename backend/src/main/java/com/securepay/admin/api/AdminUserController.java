package com.securepay.admin.api;

import com.securepay.common.util.EmailMasker;
import com.securepay.fraud.domain.FraudAlertStatus;
import com.securepay.fraud.repo.FraudAlertRepository;
import com.securepay.identity.domain.AccountType;
import com.securepay.identity.domain.UserProfile;
import com.securepay.identity.repo.UserProfileRepository;
import com.securepay.ledger.domain.LedgerAccount;
import com.securepay.ledger.repo.LedgerAccountRepository;
import com.securepay.wallet.repo.TransactionRepository;
import jakarta.persistence.criteria.Predicate;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/admin/users")
public class AdminUserController {

    private final UserProfileRepository userProfileRepository;
    private final LedgerAccountRepository ledgerAccountRepository;
    private final TransactionRepository transactionRepository;
    private final FraudAlertRepository fraudAlertRepository;

    public AdminUserController(
            UserProfileRepository userProfileRepository,
            LedgerAccountRepository ledgerAccountRepository,
            TransactionRepository transactionRepository,
            FraudAlertRepository fraudAlertRepository
    ) {
        this.userProfileRepository = userProfileRepository;
        this.ledgerAccountRepository = ledgerAccountRepository;
        this.transactionRepository = transactionRepository;
        this.fraudAlertRepository = fraudAlertRepository;
    }

    @GetMapping
    public ResponseEntity<Page<AdminUserListItemResponse>> getUsers(
            @RequestParam(required = false) String type,
            @RequestParam(required = false) String q,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size
    ) {
        Specification<UserProfile> spec = (root, query, cb) -> {
            List<Predicate> predicates = new ArrayList<>();

            if (type != null && !type.isBlank()) {
                try {
                    AccountType accountType = AccountType.valueOf(type.trim().toUpperCase());
                    predicates.add(cb.equal(root.get("accountType"), accountType));
                } catch (IllegalArgumentException ignored) {
                    // Ignore or treat as empty
                }
            }

            if (q != null && !q.isBlank()) {
                String term = "%" + q.trim().toLowerCase() + "%";
                Predicate nameMatch = cb.like(cb.lower(root.get("fullName")), term);
                Predicate emailMatch = cb.like(cb.lower(root.get("email")), term);
                predicates.add(cb.or(nameMatch, emailMatch));
            }

            return cb.and(predicates.toArray(new Predicate[0]));
        };

        Pageable pageable = PageRequest.of(
                Math.max(0, page),
                Math.min(100, Math.max(1, size)),
                Sort.by(Sort.Direction.DESC, "createdAt")
        );

        Page<AdminUserListItemResponse> result = userProfileRepository.findAll(spec, pageable)
                .map(p -> {
                    long balance = ledgerAccountRepository.findByOwnerUserId(p.getId())
                            .map(LedgerAccount::getBalanceMinor)
                            .orElse(0L);
                    return new AdminUserListItemResponse(
                            p.getId().toString(),
                            p.getFullName(),
                            EmailMasker.mask(p.getEmail()),
                            p.getAccountType().name(),
                            p.getStatus(),
                            p.getCreatedAt(),
                            balance
                    );
                });

        return ResponseEntity.ok(result);
    }

    @GetMapping("/{id}")
    public ResponseEntity<AdminUserDetailResponse> getUserDetail(@PathVariable String id) {
        UUID userId;
        try {
            userId = UUID.fromString(id.trim());
        } catch (IllegalArgumentException e) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "User not found: " + id);
        }

        UserProfile profile = userProfileRepository.findById(userId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "User not found: " + id));

        long balance = ledgerAccountRepository.findByOwnerUserId(userId)
                .map(LedgerAccount::getBalanceMinor)
                .orElse(0L);

        long txCount = transactionRepository.countAllByUserId(userId);
        long openAlertCount = fraudAlertRepository.countByUserIdAndStatus(userId, FraudAlertStatus.OPEN);

        AdminUserDetailResponse.ProfileData profileData = new AdminUserDetailResponse.ProfileData(
                profile.getId().toString(),
                profile.getFullName(),
                EmailMasker.mask(profile.getEmail()),
                profile.getAccountType().name(),
                profile.getStatus(),
                profile.getCreatedAt(),
                profile.getUpdatedAt()
        );

        return ResponseEntity.ok(new AdminUserDetailResponse(profileData, balance, txCount, openAlertCount));
    }
}
