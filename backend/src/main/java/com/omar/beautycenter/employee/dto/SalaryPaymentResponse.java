package com.omar.beautycenter.employee.dto;

import com.omar.beautycenter.employee.PayType;
import com.omar.beautycenter.employee.SalaryPayment;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;

public record SalaryPaymentResponse(Long id, Long employeeId, String employeeName, PayType payType,
        BigDecimal payRate, LocalDate periodFrom, LocalDate periodTo, int presentDays, int absentDays,
        int unmarkedDays, BigDecimal gross, BigDecimal absenceDeduction, BigDecimal calculatedAmount,
        BigDecimal amount, String note, boolean overlapConfirmed, LocalDate paidDate, LocalDateTime paidAt, String paidBy) {
    public static SalaryPaymentResponse from(SalaryPayment payment) {
        return new SalaryPaymentResponse(payment.getId(), payment.getEmployeeId(), payment.getEmployeeName(),
                payment.getPayType(), payment.getPayRate(), payment.getPeriodFrom(), payment.getPeriodTo(),
                payment.getPresentDays(), payment.getAbsentDays(), payment.getUnmarkedDays(), payment.getGross(),
                payment.getAbsenceDeduction(), payment.getCalculatedAmount(), payment.getAmount(), payment.getNote(),
                payment.isOverlapConfirmed(), payment.getPaidDate(), payment.getPaidAt(), payment.getPaidBy());
    }
}
