package com.crm.foundation.Controller;

import com.crm.foundation.Component.JwtTokenProvider;
import com.crm.foundation.Config.WebSecurityConfig;
import com.crm.foundation.DTO.CreateUserRequest;
import com.crm.foundation.DTO.UserResponse;
import com.crm.foundation.Domain.User;
import com.crm.foundation.Security.CorePermissions;
import com.crm.foundation.Service.IdempotentUserCreationService;
import com.crm.foundation.Service.UserService;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.test.context.support.WithMockUser;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

import java.util.List;
import java.util.UUID;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.authentication;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@WebMvcTest(UserController.class)
@Import(WebSecurityConfig.class)
class UserControllerCreateTest {

    @Autowired MockMvc mvc;
    @Autowired ObjectMapper objectMapper;

    @MockitoBean UserService userService;
    @MockitoBean IdempotentUserCreationService idempotentUserCreationService;
    @MockitoBean JwtTokenProvider jwtTokenProvider;

    @Test
    void createUser_withUsersWriteAuthority_returns201() throws Exception {
        // Same principal shape JwtAuthenticationFilter installs: the User entity
        UUID actorId = UUID.fromString("00000000-0000-0000-0000-000000000001");
        User actor = new User();
        actor.setId(actorId);
        actor.setUsername("admin");
        var actorAuth = new UsernamePasswordAuthenticationToken(
            actor, null, List.of(new SimpleGrantedAuthority(CorePermissions.USERS_WRITE)));

        User created = new User();
        created.setId(UUID.fromString("00000000-0000-0000-0000-000000000077"));
        created.setUsername("charlie");
        created.setEmail("charlie@hotel.local");
        created.setEnabled(true);

        when(idempotentUserCreationService.createUser(any(), any(CreateUserRequest.class), any(), any()))
            .thenReturn(new IdempotentUserCreationService.Result(created, false));

        mvc.perform(post("/api/v1/users")
                .with(authentication(actorAuth))
                .header("Idempotency-Key", "create-charlie-1")
                .contentType(MediaType.APPLICATION_JSON)
                .content(objectMapper.writeValueAsString(
                    new CreateUserRequest("charlie", "charlie@hotel.local", "pass123"))))
            .andExpect(status().isCreated())
            .andExpect(header().string("Idempotency-Replayed", "false"))
            .andExpect(jsonPath("$.success").value(true))
            .andExpect(jsonPath("$.code").value("USER_CREATE_OK"))
            .andExpect(jsonPath("$.data.username").value("charlie"));

        verify(idempotentUserCreationService)
            .createUser(eq("create-charlie-1"), any(CreateUserRequest.class), eq(actorId), any());
    }

    @Test
    @WithMockUser(username = "00000000-0000-0000-0000-000000000001", authorities = CorePermissions.USERS_WRITE)
    void createUser_replayedRequestReturnsOriginalSuccessWithoutCreatingAgain() throws Exception {
        User created = new User();
        created.setId(UUID.fromString("00000000-0000-0000-0000-000000000077"));
        created.setUsername("charlie");
        created.setEmail("charlie@hotel.local");
        created.setEnabled(true);
        when(idempotentUserCreationService.createUser(any(), any(CreateUserRequest.class), any(), any()))
            .thenReturn(new IdempotentUserCreationService.Result(created, true));

        mvc.perform(post("/api/v1/users")
                .header("Idempotency-Key", "create-charlie-1")
                .contentType(MediaType.APPLICATION_JSON)
                .content(objectMapper.writeValueAsString(
                    new CreateUserRequest("charlie", "charlie@hotel.local", "pass123"))))
            .andExpect(status().isCreated())
            .andExpect(header().string("Idempotency-Replayed", "true"))
            .andExpect(jsonPath("$.data.id").value("00000000-0000-0000-0000-000000000077"));
    }

    @Test
    @WithMockUser(username = "00000000-0000-0000-0000-000000000001", authorities = CorePermissions.USERS_WRITE)
    void createUser_withoutIdempotencyKeyReturns400() throws Exception {
        mvc.perform(post("/api/v1/users")
                .contentType(MediaType.APPLICATION_JSON)
                .content(objectMapper.writeValueAsString(
                    new CreateUserRequest("charlie", "charlie@hotel.local", "pass123"))))
            .andExpect(status().isBadRequest());
    }

    @Test
    @WithMockUser
    void createUser_withoutUsersWriteAuthority_returns403() throws Exception {
        mvc.perform(post("/api/v1/users")
                .header("Idempotency-Key", "create-eve-1")
                .contentType(MediaType.APPLICATION_JSON)
                .content(objectMapper.writeValueAsString(
                    new CreateUserRequest("eve", "eve@hotel.local", "pass123"))))
            .andExpect(status().isForbidden());
    }
}
