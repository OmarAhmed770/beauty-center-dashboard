package com.omar.beautycenter.employee;

import com.omar.beautycenter.employee.dto.PayrollPreviewResponse;
import jakarta.persistence.*;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;

/** Immutable payroll/payment snapshot; the cash movement stays in the existing employee ledger. */
@Entity
@Table(name = "salary_payments")
public class SalaryPayment {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY) private Long id;
    @Column(name = "employee_id", nullable = false, updatable = false) private Long employeeId;
    @Column(name = "employee_name", nullable = false, updatable = false, length = 150) private String employeeName;
    @Column(nullable = false, updatable = false, precision = 19, scale = 2) private BigDecimal amount;
    @Enumerated(EnumType.STRING) @Column(name = "pay_type", nullable = false, updatable = false, length = 20) private PayType payType;
    @Column(name = "pay_rate", nullable = false, updatable = false, precision = 19, scale = 2) private BigDecimal payRate;
    @Column(name = "period_from", nullable = false, updatable = false) private LocalDate periodFrom;
    @Column(name = "period_to", nullable = false, updatable = false) private LocalDate periodTo;
    @Column(name = "present_days", nullable = false, updatable = false) private int presentDays;
    @Column(name = "absent_days", nullable = false, updatable = false) private int absentDays;
    @Column(name = "unmarked_days", nullable = false, updatable = false) private int unmarkedDays;
    @Column(nullable = false, updatable = false, precision = 19, scale = 2) private BigDecimal gross;
    @Column(name = "absence_deduction", nullable = false, updatable = false, precision = 19, scale = 2) private BigDecimal absenceDeduction;
    @Column(name = "calculated_amount", nullable = false, updatable = false, precision = 19, scale = 2) private BigDecimal calculatedAmount;
    @Column(updatable = false, length = 2000) private String note;
    @Column(name = "overlap_confirmed", nullable = false, updatable = false) private boolean overlapConfirmed;
    @Column(name = "paid_date", nullable = false, updatable = false) private LocalDate paidDate;
    @Column(name = "paid_at", nullable = false, updatable = false) private LocalDateTime paidAt;
    @Column(name = "paid_by", nullable = false, updatable = false, length = 100) private String paidBy;
    @Column(name = "payment_transaction_id", nullable = false, updatable = false, unique = true) private Long paymentTransactionId;
    @Column(name = "accrual_transaction_id", updatable = false, unique = true) private Long accrualTransactionId;
    @Column(name = "client_request_id", nullable = false, updatable = false, unique = true, length = 100) private String clientRequestId;

    protected SalaryPayment() { }
    public SalaryPayment(PayrollPreviewResponse preview, BigDecimal amount, String note, boolean overlapConfirmed,
            LocalDate paidDate, LocalDateTime paidAt, String paidBy, Long paymentId, Long accrualId, String requestId) {
        employeeId = preview.employee().id(); employeeName = preview.employee().name();
        payType = preview.employee().payType(); payRate = preview.employee().payRate();
        periodFrom = preview.periodFrom(); periodTo = preview.periodTo();
        presentDays = preview.presentDays(); absentDays = preview.absentDays(); unmarkedDays = preview.unmarkedDays();
        gross = preview.gross(); absenceDeduction = preview.absenceDeduction(); calculatedAmount = preview.finalAmount();
        this.amount = amount; this.note = note; this.overlapConfirmed = overlapConfirmed;
        this.paidDate = paidDate; this.paidAt = paidAt; this.paidBy = paidBy;
        paymentTransactionId = paymentId; accrualTransactionId = accrualId; clientRequestId = requestId;
    }
    public Long getId() { return id; }
    public Long getEmployeeId() { return employeeId; }
    public String getEmployeeName() { return employeeName; }
    public BigDecimal getAmount() { return amount; }
    public PayType getPayType() { return payType; }
    public BigDecimal getPayRate() { return payRate; }
    public LocalDate getPeriodFrom() { return periodFrom; }
    public LocalDate getPeriodTo() { return periodTo; }
    public int getPresentDays() { return presentDays; }
    public int getAbsentDays() { return absentDays; }
    public int getUnmarkedDays() { return unmarkedDays; }
    public BigDecimal getGross() { return gross; }
    public BigDecimal getAbsenceDeduction() { return absenceDeduction; }
    public BigDecimal getCalculatedAmount() { return calculatedAmount; }
    public String getNote() { return note; }
    public boolean isOverlapConfirmed() { return overlapConfirmed; }
    public LocalDate getPaidDate() { return paidDate; }
    public LocalDateTime getPaidAt() { return paidAt; }
    public String getPaidBy() { return paidBy; }
    public Long getPaymentTransactionId() { return paymentTransactionId; }
    public Long getAccrualTransactionId() { return accrualTransactionId; }
}
