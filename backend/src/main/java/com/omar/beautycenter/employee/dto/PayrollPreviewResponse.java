package com.omar.beautycenter.employee.dto;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;

public record PayrollPreviewResponse(EmployeeResponse employee, LocalDate periodFrom, LocalDate periodTo,
        int presentDays, int absentDays, int unmarkedDays, int alreadyPaidDays,
        BigDecimal gross, BigDecimal absenceDeduction, BigDecimal finalAmount,
        boolean overlappingPayment, boolean legacyPaymentsPresent, LocalDateTime lastPaymentAt,
        String correctionRequired, BigDecimal manualDeductions, BigDecimal advances, BigDecimal commissions, BigDecimal dayValue) { }
