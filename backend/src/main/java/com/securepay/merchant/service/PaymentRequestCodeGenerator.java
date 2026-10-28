package com.securepay.merchant.service;

import java.security.SecureRandom;

public final class PaymentRequestCodeGenerator {

    // Unambiguous alphabet without 0, O, 1, I, L
    private static final String ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";
    private static final SecureRandom RANDOM = new SecureRandom();
    private static final int CODE_LENGTH = 12;

    private PaymentRequestCodeGenerator() {
    }

    public static String generateCode() {
        char[] chars = new char[CODE_LENGTH];
        for (int i = 0; i < CODE_LENGTH; i++) {
            chars[i] = ALPHABET.charAt(RANDOM.nextInt(ALPHABET.length()));
        }
        return new String(chars);
    }
}
