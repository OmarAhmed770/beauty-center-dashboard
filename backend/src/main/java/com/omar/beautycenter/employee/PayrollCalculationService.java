package com.omar.beautycenter.employee;

import java.math.BigDecimal;
import java.math.RoundingMode;
import org.springframework.stereotype.Service;

@Service
public class PayrollCalculationService {
    public static final int WEEK_DAYS = 7;
    public static final int WORKING_DAYS_PER_MONTH = 26;

    public static BigDecimal monthlyDayValue(BigDecimal rate) {
        return rate.divide(BigDecimal.valueOf(WORKING_DAYS_PER_MONTH), 2, RoundingMode.HALF_UP);
    }

    public Calculation calculate(PayType type, BigDecimal rate, int presentDays, int absentDays) {
        BigDecimal gross = type == PayType.DAILY ? rate.multiply(BigDecimal.valueOf(presentDays)) : rate;
        BigDecimal deduction = type == PayType.DAILY ? BigDecimal.ZERO
                : type == PayType.MONTHLY ? monthlyDayValue(rate).multiply(BigDecimal.valueOf(absentDays))
                : rate.multiply(BigDecimal.valueOf(absentDays)).divide(
                        BigDecimal.valueOf(WEEK_DAYS), 2, RoundingMode.HALF_UP);
        return new Calculation(gross.setScale(2, RoundingMode.HALF_UP), deduction.setScale(2, RoundingMode.HALF_UP),
                gross.subtract(deduction).setScale(2, RoundingMode.HALF_UP));
    }

    public record Calculation(BigDecimal gross, BigDecimal absenceDeduction, BigDecimal finalAmount) { }
}
