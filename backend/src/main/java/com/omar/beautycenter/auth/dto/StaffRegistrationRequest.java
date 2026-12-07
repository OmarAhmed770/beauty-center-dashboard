package com.omar.beautycenter.auth.dto;

import com.omar.beautycenter.common.EgyptianMobile;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record StaffRegistrationRequest(
        @NotBlank(message = "Full name is required.")
        @Size(max = 150, message = "Full name must not exceed 150 characters.")
        String displayName,
        @NotBlank(message = "Username is required.")
        @Size(max = 100, message = "Username must not exceed 100 characters.")
        String username,
        @com.omar.beautycenter.auth.PasswordInput(message = "Password is required.")
        String password,
        @com.omar.beautycenter.auth.PasswordInput(message = "Password confirmation is required.")
        String passwordConfirmation,
        @jakarta.validation.constraints.Pattern(regexp=EgyptianMobile.FORMAT, message=EgyptianMobile.MESSAGE)
        String phone) {
    public StaffRegistrationRequest { phone = EgyptianMobile.clean(phone); }

}
