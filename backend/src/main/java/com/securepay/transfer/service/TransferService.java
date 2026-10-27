package com.securepay.transfer.service;

import com.securepay.transfer.api.CreateTransferRequest;
import com.securepay.transfer.api.TransferInitResponse;

import java.util.UUID;

public interface TransferService {

    TransferInitResponse initiateTransfer(
            UUID senderUserId,
            String idempotencyKey,
            CreateTransferRequest request,
            String clientIp,
            String userAgent
    );
}
