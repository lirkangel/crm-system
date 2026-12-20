package com.crm.foundation.Service;

import com.crm.foundation.DTO.CreateUserRequest;
import com.crm.foundation.Domain.User;

import java.util.UUID;

public interface IdempotentUserCreationService {

    Result createUser(String idempotencyKey, CreateUserRequest request, UUID actorId, String sourceIp);

    record Result(User user, boolean replayed) {}
}
