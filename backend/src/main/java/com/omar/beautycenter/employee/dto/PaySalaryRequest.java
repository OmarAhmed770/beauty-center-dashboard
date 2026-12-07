package com.omar.beautycenter.employee.dto;

import jakarta.validation.constraints.*;
import java.math.BigDecimal;
import java.time.LocalDate;

public record PaySalaryRequest(@NotNull @Positive Long employeeId,
        @NotNull LocalDate periodFrom, @NotNull LocalDate periodTo,
        @DecimalMin(value = "0", inclusive = false) @Digits(integer = 17, fraction = 2) BigDecimal amount,
        @Size(max = 2000) String note, boolean confirmOverlap,
        @NotBlank @Size(max = 100) String clientRequestId) { }
