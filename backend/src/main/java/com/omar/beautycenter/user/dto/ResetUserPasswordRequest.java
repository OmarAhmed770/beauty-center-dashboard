package com.omar.beautycenter.user.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record ResetUserPasswordRequest(
        @com.omar.beautycenter.auth.PasswordInput(message = "Password is required.")
        String password) {
}
