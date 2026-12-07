package com.omar.beautycenter.closing.dto;

import com.omar.beautycenter.closing.DailyClosingStatus;
import com.omar.beautycenter.report.dto.FinancialSummaryResponse;
import java.time.LocalDate;

public record DailyClosingPreviewResponse(
        LocalDate businessDate,
        DailyClosingStatus status,
        FinancialSummaryResponse liveFinancials, @com.fasterxml.jackson.annotation.JsonInclude(com.fasterxml.jackson.annotation.JsonInclude.Include.NON_NULL) com.omar.beautycenter.closing.ClosingDebts.Summary debt,
        java.util.List<ClosingEmployeePaymentResponse> bonusBreakdown) {
}
