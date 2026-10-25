package com.securepay.identity.service;

import com.securepay.identity.api.MeResponse;
import org.springframework.security.oauth2.jwt.Jwt;

public interface IdentityService {

    MeResponse getCurrentUserProfile(Jwt jwt);
}
