package com.securepay.identity.service;

import com.securepay.identity.api.MeResponse;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.stereotype.Service;

import java.util.Collection;
import java.util.Collections;
import java.util.List;
import java.util.Map;

@Service
public class IdentityServiceImpl implements IdentityService {

    @Override
    public MeResponse getCurrentUserProfile(Jwt jwt) {
        if (jwt == null) {
            return new MeResponse(null, null, Collections.emptyList());
        }

        String sub = jwt.getSubject();
        String email = jwt.getClaimAsString("email");
        if (email == null) {
            email = jwt.getClaimAsString("preferred_username");
        }

        List<String> roles = Collections.emptyList();
        Map<String, Object> realmAccess = jwt.getClaimAsMap("realm_access");
        if (realmAccess != null && realmAccess.get("roles") instanceof Collection<?> rawRoles) {
            roles = rawRoles.stream()
                    .map(Object::toString)
                    .toList();
        } else if (jwt.getClaim("roles") instanceof Collection<?> rawRoles) {
            roles = rawRoles.stream()
                    .map(Object::toString)
                    .toList();
        } else {
            Authentication auth = SecurityContextHolder.getContext().getAuthentication();
            if (auth != null && auth.getAuthorities() != null) {
                roles = auth.getAuthorities().stream()
                        .map(GrantedAuthority::getAuthority)
                        .map(a -> a.startsWith("ROLE_") ? a.substring(5) : a)
                        .toList();
            }
        }

        return new MeResponse(sub, email, roles);
    }
}
