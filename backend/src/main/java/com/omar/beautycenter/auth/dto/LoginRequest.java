package com.omar.beautycenter.auth.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record LoginRequest(
        @NotBlank(message = "Username is required.")
        @Size(max = 100, message = "Username must not exceed 100 characters.")
        String username,
        @com.omar.beautycenter.auth.PasswordInput(message = "Password is required.")
        String password) {
}
