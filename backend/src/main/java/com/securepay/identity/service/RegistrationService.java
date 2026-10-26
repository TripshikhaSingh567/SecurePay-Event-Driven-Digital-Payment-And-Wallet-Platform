package com.securepay.identity.service;

import com.securepay.identity.api.RegisterRequest;
import com.securepay.identity.api.RegisterResponse;

public interface RegistrationService {

    RegisterResponse register(RegisterRequest request, String clientIp);
}
