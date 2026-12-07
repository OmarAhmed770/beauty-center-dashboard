package com.omar.beautycenter.closing;

import com.omar.beautycenter.closing.dto.ClosingEmployeePaymentResponse;
import com.omar.beautycenter.common.config.BusinessDay;
import com.omar.beautycenter.employee.SalaryPaymentRepository;
import com.omar.beautycenter.report.FinancialQueryService;
import com.omar.beautycenter.report.dto.FinancialSummaryResponse;
import com.omar.beautycenter.sales.InvoiceItemRepository;
import java.math.BigDecimal;
import java.security.Principal;
import java.time.*;
import java.util.List;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.transaction.annotation.*;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/closings")
public class MonthlyClosingController {
    private final FinancialQueryService financials;
    private final ClosingBonuses bonuses;
    private final SalaryPaymentRepository salaries;
    private final InvoiceItemRepository items;
    private final JdbcTemplate db;
    private final BusinessDay days;
    private final Clock clock;
    private final MonthlySnapshotStore snapshots;

    public MonthlyClosingController(FinancialQueryService financials, ClosingBonuses bonuses,
            SalaryPaymentRepository salaries, InvoiceItemRepository items, JdbcTemplate db, BusinessDay days, Clock clock, MonthlySnapshotStore snapshots) {
        this.snapshots=snapshots;
        this.financials=financials; this.bonuses=bonuses; this.salaries=salaries; this.items=items;
        this.db=db; this.days=days; this.clock=clock;
    }
    public record Monthly(String month, LocalDateTime generatedAt, String generatedBy, FinancialSummaryResponse summary,
            BigDecimal hairSoldGrams, List<ClosingEmployeePaymentResponse> salaryPaymentBreakdown,
            List<ClosingEmployeePaymentResponse> bonusBreakdown, ClosingDebts.Summary debt) {}

    @GetMapping("/monthly")
    @PreAuthorize("hasAnyRole('OWNER','ADMIN')")
    @Transactional(readOnly=true, isolation=Isolation.REPEATABLE_READ)
    public Monthly monthly(@RequestParam YearMonth month, Principal actor) {
        return snapshots.read(month,false).orElseGet(()->calculate(month,actor));
    }
    Monthly calculate(YearMonth month, Principal actor) {
        var from=month.atDay(1); var to=month.atEndOfMonth();
        var start=days.storedStart(from); var end=days.storedStart(to.plusDays(1));
        var now=LocalDateTime.now(clock);
        var summary=financials.summary(from,to);
        var deferred=db.queryForObject("""
                SELECT COALESCE(SUM(d.total_amount-d.initial_paid),0) FROM customer_debts d
                JOIN invoices i ON i.id=d.invoice_id WHERE i.business_date BETWEEN ? AND ? AND d.status<>'CANCELLED'
                """, BigDecimal.class,from,to);
        var collections=db.queryForObject("""
                SELECT COALESCE(SUM(p.amount),0) FROM debt_payments p JOIN customer_debts d ON d.id=p.debt_id
                WHERE NOT p.cancelled AND d.status<>'CANCELLED' AND p.paid_at>=? AND p.paid_at<?
                """, BigDecimal.class,start,end);
        // Reconstruct the balance at the exclusive cutoff, including later-cancelled debts/payments.
        var outstanding=db.queryForObject("""
                SELECT COALESCE(SUM(d.total_amount-d.initial_paid-COALESCE(
                    (SELECT SUM(p.amount) FROM debt_payments p WHERE p.debt_id=d.id AND p.paid_at<?
                     AND (p.cancelled_at IS NULL OR p.cancelled_at>=?)),0)),0)
                FROM customer_debts d JOIN invoices i ON i.id=d.invoice_id
                WHERE d.created_at<? AND (i.cancelled_at IS NULL OR i.cancelled_at>=?)
                """,BigDecimal.class,end,end,end,end);
        var debt=new ClosingDebts.Summary(deferred,deferred,collections,summary.netSales().subtract(deferred).add(collections),List.of(),outstanding);
        return new Monthly(month.toString(),now,actor.getName(),summary,items.soldHairGrams(from,to),
                salaries.totalsInRange(from,to,now),bonuses.live(from,to),debt);
    }
}
