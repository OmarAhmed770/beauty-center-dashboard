package com.omar.beautycenter.auth;

import jakarta.validation.Constraint;
import jakarta.validation.ConstraintValidator;
import jakarta.validation.ConstraintValidatorContext;
import jakarta.validation.Payload;
import java.lang.annotation.*;

@Target({ElementType.FIELD, ElementType.PARAMETER, ElementType.RECORD_COMPONENT})
@Retention(RetentionPolicy.RUNTIME)
@Constraint(validatedBy = PasswordInput.Check.class)
public @interface PasswordInput {
    String message() default "Invalid password.";
    Class<?>[] groups() default {};
    Class<? extends Payload>[] payload() default {};

    class Check implements ConstraintValidator<PasswordInput, String> {
        private final ClientAuthPolicy policy;
        public Check(ClientAuthPolicy policy) { this.policy = policy; }
        public boolean isValid(String value, ConstraintValidatorContext context) {
            return value != null && !value.isEmpty()
                    && (policy.offline() || (!value.isBlank() && value.length() <= 200));
        }
    }
}
