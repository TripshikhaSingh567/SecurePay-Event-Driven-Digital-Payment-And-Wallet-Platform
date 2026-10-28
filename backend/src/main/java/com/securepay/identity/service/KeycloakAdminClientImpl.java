package com.securepay.identity.service;

import com.securepay.identity.api.EmailAlreadyRegisteredException;
import com.securepay.identity.api.IdentityProviderUnavailableException;
import com.securepay.identity.api.WeakPasswordException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatusCode;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Service;
import org.springframework.util.LinkedMultiValueMap;
import org.springframework.util.MultiValueMap;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.ResourceAccessException;

import java.net.URI;
import java.time.Instant;
import java.util.Collections;
import java.util.List;
import java.util.Map;
import java.util.concurrent.atomic.AtomicReference;

@Service
public class KeycloakAdminClientImpl implements KeycloakAdminClient {

    private static final Logger log = LoggerFactory.getLogger(KeycloakAdminClientImpl.class);

    private final String authServerUrl;
    private final String realm;
    private final String clientId;
    private final String clientSecret;
    private final String frontendLoginUrl;
    private final RestClient restClient;

    private final AtomicReference<CachedToken> cachedToken = new AtomicReference<>();

    public KeycloakAdminClientImpl(
            @Value("${securepay.keycloak.auth-server-url:http://localhost:8080}") String authServerUrl,
            @Value("${securepay.keycloak.realm:securepay}") String realm,
            @Value("${securepay.keycloak.client-id:securepay-backend}") String clientId,
            @Value("${securepay.keycloak.client-secret:backend_service_account_secret_placeholder}") String clientSecret,
            @Value("${securepay.keycloak.frontend-login-url:http://localhost:5173/login}") String frontendLoginUrl) {
        this.authServerUrl = authServerUrl.endsWith("/") ? authServerUrl.substring(0, authServerUrl.length() - 1) : authServerUrl;
        this.realm = realm;
        this.clientId = clientId;
        this.clientSecret = clientSecret;
        this.frontendLoginUrl = frontendLoginUrl;
        this.restClient = RestClient.builder().build();
    }

    private synchronized String getServiceAccountToken() {
        CachedToken current = cachedToken.get();
        if (current != null && Instant.now().isBefore(current.expiresAt())) {
            return current.token();
        }

        try {
            MultiValueMap<String, String> form = new LinkedMultiValueMap<>();
            form.add("grant_type", "client_credentials");
            form.add("client_id", clientId);
            form.add("client_secret", clientSecret);

            String tokenEndpoint = String.format("%s/realms/%s/protocol/openid-connect/token", authServerUrl, realm);

            Map<String, Object> response = restClient.post()
                    .uri(tokenEndpoint)
                    .contentType(MediaType.APPLICATION_FORM_URLENCODED)
                    .body(form)
                    .retrieve()
                    .body(new ParameterizedTypeReference<>() {});

            if (response == null || !response.containsKey("access_token")) {
                throw new IdentityProviderUnavailableException("Keycloak token response missing access_token");
            }

            String token = (String) response.get("access_token");
            Number expiresIn = (Number) response.getOrDefault("expires_in", 300);
            Instant expiresAt = Instant.now().plusSeconds(Math.max(30, expiresIn.longValue() - 30));

            cachedToken.set(new CachedToken(token, expiresAt));
            return token;
        } catch (ResourceAccessException e) {
            log.error("Failed to connect to Keycloak token endpoint: {}", e.getMessage());
            throw new IdentityProviderUnavailableException("Keycloak service is unavailable");
        } catch (Exception e) {
            log.error("Error retrieving Keycloak service account token: {}", e.getMessage());
            throw new IdentityProviderUnavailableException("Failed to authenticate service account with Keycloak");
        }
    }

    @Override
    public String createUser(String email, String password, String fullName) {
        String token = getServiceAccountToken();

        String firstName = fullName;
        String lastName = "";
        int spaceIdx = fullName.trim().indexOf(' ');
        if (spaceIdx > 0) {
            firstName = fullName.trim().substring(0, spaceIdx);
            lastName = fullName.trim().substring(spaceIdx + 1);
        }

        Map<String, Object> credentials = Map.of(
                "type", "password",
                "value", password,
                "temporary", false
        );

        Map<String, Object> userPayload = Map.of(
                "username", email.toLowerCase(),
                "email", email.toLowerCase(),
                "firstName", firstName,
                "lastName", lastName,
                "enabled", true,
                "emailVerified", false,
                "credentials", List.of(credentials)
        );

        String usersEndpoint = String.format("%s/admin/realms/%s/users", authServerUrl, realm);

        try {
            return restClient.post()
                    .uri(usersEndpoint)
                    .header(HttpHeaders.AUTHORIZATION, "Bearer " + token)
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(userPayload)
                    .exchange((req, res) -> {
                        HttpStatusCode status = res.getStatusCode();
                        if (status.value() == 201) {
                            URI location = res.getHeaders().getLocation();
                            if (location != null) {
                                String path = location.getPath();
                                return path.substring(path.lastIndexOf('/') + 1);
                            }
                            return fetchUserIdByEmail(token, email);
                        } else if (status.value() == 409) {
                            throw new EmailAlreadyRegisteredException("An account with this email already exists");
                        } else if (status.value() == 400) {
                            String errBody = new String(res.getBody().readAllBytes());
                            log.warn("Keycloak user creation returned 400: {}", errBody);
                            if (errBody.toLowerCase().contains("password")) {
                                throw new WeakPasswordException("Password does not meet policy requirements (minimum 10 characters, at least 1 uppercase, 1 lowercase, 1 number, and 1 special character)");
                            }
                            throw new IllegalArgumentException("Invalid user registration data: " + errBody);
                        } else if (status.is5xxServerError()) {
                            throw new IdentityProviderUnavailableException("Identity provider server error: " + status);
                        } else {
                            String errBody = new String(res.getBody().readAllBytes());
                            log.error("Unexpected Keycloak user creation response {}: {}", status, errBody);
                            throw new IdentityProviderUnavailableException("Failed to create user in Keycloak: HTTP " + status.value());
                        }
                    });
        } catch (EmailAlreadyRegisteredException | WeakPasswordException | IdentityProviderUnavailableException | IllegalArgumentException e) {
            throw e;
        } catch (ResourceAccessException e) {
            log.error("Network error communicating with Keycloak: {}", e.getMessage());
            throw new IdentityProviderUnavailableException("Identity provider is currently unreachable");
        } catch (Exception e) {
            log.error("Error creating user in Keycloak: {}", e.getMessage());
            throw new IdentityProviderUnavailableException("Failed to register user with identity provider");
        }
    }

    private String fetchUserIdByEmail(String token, String email) {
        String searchEndpoint = String.format("%s/admin/realms/%s/users?email=%s&exact=true", authServerUrl, realm, email.toLowerCase());
        List<Map<String, Object>> users = restClient.get()
                .uri(searchEndpoint)
                .header(HttpHeaders.AUTHORIZATION, "Bearer " + token)
                .retrieve()
                .body(new ParameterizedTypeReference<>() {});

        if (users != null && !users.isEmpty() && users.get(0).containsKey("id")) {
            return (String) users.get(0).get("id");
        }
        throw new IdentityProviderUnavailableException("Created user ID could not be retrieved from Keycloak");
    }

    @Override
    public void assignRealmRole(String userId, String roleName) {
        String token = getServiceAccountToken();
        try {
            String roleEndpoint = String.format("%s/admin/realms/%s/roles/%s", authServerUrl, realm, roleName);
            Map<String, Object> role = restClient.get()
                    .uri(roleEndpoint)
                    .header(HttpHeaders.AUTHORIZATION, "Bearer " + token)
                    .retrieve()
                    .body(new ParameterizedTypeReference<>() {});

            if (role == null || !role.containsKey("id")) {
                throw new IdentityProviderUnavailableException("Role " + roleName + " not found in Keycloak");
            }

            String roleMappingEndpoint = String.format("%s/admin/realms/%s/users/%s/role-mappings/realm", authServerUrl, realm, userId);
            restClient.post()
                    .uri(roleMappingEndpoint)
                    .header(HttpHeaders.AUTHORIZATION, "Bearer " + token)
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(List.of(role))
                    .retrieve()
                    .toBodilessEntity();
        } catch (ResourceAccessException e) {
            log.error("Network error while assigning realm role: {}", e.getMessage());
            throw new IdentityProviderUnavailableException("Identity provider unreachable during role assignment");
        } catch (Exception e) {
            log.error("Failed to assign realm role {} to user {}: {}", roleName, userId, e.getMessage());
            throw new IdentityProviderUnavailableException("Failed to assign role to user in identity provider");
        }
    }

    @Override
    public void sendVerifyEmail(String userId) {
        String token = getServiceAccountToken();
        try {
            String actionsEndpoint = String.format(
                    "%s/admin/realms/%s/users/%s/send-verify-email?client_id=securepay-web&redirect_uri=%s&lifespan=86400",
                    authServerUrl, realm, userId, frontendLoginUrl
            );

            restClient.put()
                    .uri(actionsEndpoint)
                    .header(HttpHeaders.AUTHORIZATION, "Bearer " + token)
                    .retrieve()
                    .toBodilessEntity();
        } catch (ResourceAccessException e) {
            log.error("Network error while sending verification email: {}", e.getMessage());
            throw new IdentityProviderUnavailableException("Identity provider unreachable during email verification trigger");
        } catch (Exception e) {
            log.error("Failed to trigger verification email for user {}: {}", userId, e.getMessage());
            throw new IdentityProviderUnavailableException("Failed to trigger verification email in identity provider");
        }
    }

    @Override
    public void deleteUser(String userId) {
        String token = getServiceAccountToken();
        try {
            String deleteEndpoint = String.format("%s/admin/realms/%s/users/%s", authServerUrl, realm, userId);
            restClient.delete()
                    .uri(deleteEndpoint)
                    .header(HttpHeaders.AUTHORIZATION, "Bearer " + token)
                    .retrieve()
                    .toBodilessEntity();
            log.info("Successfully compensated/deleted Keycloak user {}", userId);
        } catch (Exception e) {
            log.warn("Failed to delete Keycloak user {} during compensation: {}", userId, e.getMessage());
        }
    }

    @Override
    public void updateUserFullName(String userId, String fullName) {
        try {
            String token = getServiceAccountToken();
            String firstName = fullName;
            String lastName = "";
            int spaceIdx = fullName.trim().indexOf(' ');
            if (spaceIdx > 0) {
                firstName = fullName.trim().substring(0, spaceIdx);
                lastName = fullName.trim().substring(spaceIdx + 1);
            }

            Map<String, Object> payload = Map.of(
                    "firstName", firstName,
                    "lastName", lastName
            );

            String userEndpoint = String.format("%s/admin/realms/%s/users/%s", authServerUrl, realm, userId);

            restClient.put()
                    .uri(userEndpoint)
                    .header(HttpHeaders.AUTHORIZATION, "Bearer " + token)
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(payload)
                    .retrieve()
                    .toBodilessEntity();
            log.info("Successfully synced updated full name for user {} to Keycloak", userId);
        } catch (Exception e) {
            log.warn("Could not sync name to Keycloak for user {}: {}", userId, e.getMessage());
        }
    }

    @Override
    public Boolean isMfaEnabled(String userId) {
        try {
            String token = getServiceAccountToken();
            String credsEndpoint = String.format("%s/admin/realms/%s/users/%s/credentials", authServerUrl, realm, userId);

            List<Map<String, Object>> creds = restClient.get()
                    .uri(credsEndpoint)
                    .header(HttpHeaders.AUTHORIZATION, "Bearer " + token)
                    .retrieve()
                    .body(new ParameterizedTypeReference<>() {});

            if (creds == null || creds.isEmpty()) {
                return Boolean.FALSE;
            }

            return creds.stream()
                    .anyMatch(c -> "otp".equalsIgnoreCase((String) c.get("type")));
        } catch (Exception e) {
            log.warn("Could not check MFA status from Keycloak for user {}: {}", userId, e.getMessage());
            return null;
        }
    }

    private record CachedToken(String token, Instant expiresAt) {}
}
