package com.securepay.identity.service;

public interface KeycloakAdminClient {

    /**
     * Creates a new user in Keycloak with enabled=true, emailVerified=false, non-temporary password.
     *
     * @param email    user's email address (also used as username)
     * @param password user's password (never logged)
     * @param fullName user's full name
     * @return the created Keycloak user ID (UUID string)
     */
    String createUser(String email, String password, String fullName);

    /**
     * Assigns a realm role to the user.
     *
     * @param userId   Keycloak user ID
     * @param roleName realm role name
     */
    void assignRealmRole(String userId, String roleName);

    /**
     * Triggers the VERIFY_EMAIL action email with 24-hour lifespan redirecting to frontend login.
     *
     * @param userId Keycloak user ID
     */
    void sendVerifyEmail(String userId);

    /**
     * Deletes a user in Keycloak (compensation mechanism).
     *
     * @param userId Keycloak user ID
     */
    void deleteUser(String userId);
}
