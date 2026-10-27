package com.securepay.identity.service;

import com.securepay.identity.api.MeResponse;
import com.securepay.identity.domain.UserProfile;
import org.springframework.security.oauth2.jwt.Jwt;

import java.util.Optional;
import java.util.UUID;

public interface IdentityService {

    MeResponse getCurrentUserProfile(Jwt jwt);

    Optional<UserProfile> findById(UUID id);

    Optional<UserProfile> findByEmail(String email);
}
