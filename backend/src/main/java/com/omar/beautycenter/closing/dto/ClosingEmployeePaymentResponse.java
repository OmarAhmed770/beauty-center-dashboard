package com.omar.beautycenter.closing.dto;

import java.math.BigDecimal;

public record ClosingEmployeePaymentResponse(Long employeeId, String employeeName, BigDecimal amount) { }
