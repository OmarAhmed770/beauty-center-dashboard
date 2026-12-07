package com.omar.beautycenter.employee;

import com.omar.beautycenter.common.config.BusinessDay;

import com.omar.beautycenter.audit.AuditLogService;
import com.omar.beautycenter.closing.BusinessDateWriteGuard;
import com.omar.beautycenter.common.dto.PageResponse;
import com.omar.beautycenter.common.error.BusinessRuleException;
import com.omar.beautycenter.common.error.NotFoundException;
import com.omar.beautycenter.employee.dto.*;
import com.omar.beautycenter.payment.PaymentMethodService;
import com.omar.beautycenter.payment.PaymentMethodType;
import java.math.BigDecimal;
import java.time.*;
import java.time.temporal.ChronoUnit;
import java.util.*;
import org.springframework.data.domain.*;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@PreAuthorize("hasAnyRole('OWNER','ADMIN')")
public class PayrollService {
    private final EmployeeRepository employees;
    private final EmployeeAttendanceRepository attendance;
    private final SalaryPaymentRepository payments;
    private final EmployeeTransactionRepository transactions;
    private final PayrollCalculationService calculator;
    private final PaymentMethodService paymentMethods;
    private final BusinessDateWriteGuard dateGuard;
    private final AuditLogService audit;
    private final AuditorAware<String> auditor;
    private final Clock clock;
    private final BusinessDay days;

    public PayrollService(EmployeeRepository employees, EmployeeAttendanceRepository attendance,
            SalaryPaymentRepository payments, EmployeeTransactionRepository transactions,
            PayrollCalculationService calculator, PaymentMethodService paymentMethods,
            BusinessDateWriteGuard dateGuard, AuditLogService audit, AuditorAware<String> auditor, Clock clock, BusinessDay days) {
        this.employees = employees; this.attendance = attendance; this.payments = payments;
        this.transactions = transactions; this.calculator = calculator; this.paymentMethods = paymentMethods;
        this.dateGuard = dateGuard; this.audit = audit; this.auditor = auditor; this.clock = clock; this.days = days;
    }

    @Transactional(readOnly = true)
    public List<PayrollPreviewResponse> employees() {
        return employees.findByActiveTrueOrderByNameAscIdAsc().stream().map(employee -> preview(employee, null, null)).toList();
    }

    @Transactional(readOnly = true)
    public PayrollPreviewResponse preview(Long employeeId, LocalDate from, LocalDate to) {
        return preview(employees.findById(employeeId).orElseThrow(() -> new NotFoundException("Employee not found.")), from, to);
    }

    private PayrollPreviewResponse preview(Employee employee, LocalDate from, LocalDate to) {
        SalaryPayment last = payments.findFirstByEmployeeIdOrderByPaidAtDescIdDesc(employee.getId()).orElse(null);
        LocalDate today = today();
        if (from == null && to == null) {
            to = today;
            from = last != null ? last.getPeriodTo().plusDays(1)
                    : employee.getPayType() == PayType.MONTHLY ? today.withDayOfMonth(1) : today.minusDays(6);
            if (from.isAfter(to)) from = to;
        }
        validateRange(from, to);
        List<EmployeeAttendance> days = attendance.findByEmployeeIdAndBusinessDateBetweenOrderByBusinessDateAsc(employee.getId(), from, to);
        int present = (int) days.stream().filter(day -> day.getStatus() == EmployeeAttendanceStatus.PRESENT).count();
        int absent = days.size() - present;
        int alreadyPaid = (int) days.stream().filter(day -> day.getStatus() == EmployeeAttendanceStatus.PRESENT && !unpaid(day)).count();
        int eligible = employee.getPayType() == PayType.DAILY ? present - alreadyPaid : present;
        String correction = null;
        if (employee.getPayType() != PayType.DAILY && transactions.countByEmployeeIdAndTypeAndStatusAndBusinessDateBetween(
                employee.getId(), EmployeeTransactionType.DAILY_WAGE, EmployeeTransactionStatus.ACTIVE, from, to) > 0) {
            correction = "الفترة بها أجور يومية مسجلة بالفعل. اختر فترة تبدأ بعد هذه الأجور لمنع احتسابها مرتين.";
        } else if (employee.getPayType() == PayType.DAILY && days.stream().anyMatch(day ->
                day.getStatus() == EmployeeAttendanceStatus.PRESENT && unpaid(day) && day.getDailyWageTransaction() == null)) {
            correction = "يوجد حضور بدون استحقاق أجر يومي. راجع الحضور بعد تغيير نوع الأجر قبل الصرف.";
        }
        var calculation = calculator.calculate(employee.getPayType(), employee.getPayRate(), eligible, absent);
        BigDecimal deductions = pendingDeductions(employee.getId(), today).stream().map(EmployeeTransaction::getAmount).reduce(BigDecimal.ZERO, BigDecimal::add);
        var movements = new EnumMap<EmployeeTransactionType,BigDecimal>(EmployeeTransactionType.class);
        transactions.sumActiveByType(employee.getId(), from, to).forEach(row -> movements.put(row.getType(), row.getTotal()));
        return new PayrollPreviewResponse(EmployeeResponse.from(employee), from, to, eligible, absent,
                Math.toIntExact(ChronoUnit.DAYS.between(from, to) + 1 - days.size()), alreadyPaid,
                calculation.gross(), calculation.absenceDeduction(), calculation.finalAmount().subtract(deductions),
                payments.existsByEmployeeIdAndPeriodFromLessThanEqualAndPeriodToGreaterThanEqual(employee.getId(), to, from),
                employee.getPayType() == PayType.DAILY && transactions.countUnallocatedPayments(employee.getId(), from) > 0,
                last == null ? null : last.getPaidAt(), correction, deductions, movements.getOrDefault(EmployeeTransactionType.ADVANCE, BigDecimal.ZERO),
                movements.getOrDefault(EmployeeTransactionType.COMMISSION, BigDecimal.ZERO).add(movements.getOrDefault(EmployeeTransactionType.BONUS, BigDecimal.ZERO)), employee.getPayType() == PayType.MONTHLY ? PayrollCalculationService.monthlyDayValue(employee.getPayRate()) : null);
    }

    private List<EmployeeTransaction> pendingDeductions(Long employeeId, LocalDate through) {
        return transactions.findByEmployeeIdAndPayrollDeductionTrueAndAppliedSalaryIdIsNullAndStatusAndBusinessDateLessThanEqual(employeeId, EmployeeTransactionStatus.ACTIVE, through);
    }

    @Transactional
    public SalaryPaymentResponse pay(PaySalaryRequest request) {
        SalaryPayment retry = payments.findByClientRequestId(request.clientRequestId()).orElse(null);
        if (retry != null) return replay(retry, request.employeeId());
        var paidInstant = clock.instant();
        LocalDate paidDate = days.of(paidInstant);
        // Keep the same lock order as attendance and all financial writes: business date, then employee.
        dateGuard.assertWritable(paidDate);
        // Serialize payments and attendance corrections for this employee; never lock a browser/user session.
        Employee employee = employees.findByIdForUpdate(request.employeeId()).orElseThrow(() -> new NotFoundException("Employee not found."));
        SalaryPayment existing = payments.findByClientRequestId(request.clientRequestId()).orElse(null);
        if (existing != null) return replay(existing, employee.getId());
        if (!employee.isActive()) throw new BusinessRuleException("لا يمكن صرف مرتب لموظف غير نشط.");
        PayrollPreviewResponse preview = preview(employee, request.periodFrom(), request.periodTo());
        if (preview.correctionRequired() != null) throw new BusinessRuleException(preview.correctionRequired());
        if (employee.getPayType() == PayType.DAILY && preview.presentDays() == 0) {
            throw new BusinessRuleException("لا توجد أيام حضور غير مصروفة في هذه الفترة.");
        }
        if (((employee.getPayType() != PayType.DAILY && preview.overlappingPayment()) || preview.legacyPaymentsPresent())
                && !request.confirmOverlap()) throw new BusinessRuleException("الفترة تتداخل مع صرف سابق؛ راجع الدفعات وأكّد الصرف صراحة.");
        BigDecimal amount = EmployeeService.nonNegativeMoney(request.amount() == null ? preview.finalAmount() : request.amount(), "Salary amount");
        if (amount.signum() <= 0) throw new BusinessRuleException("المبلغ النهائي يجب أن يكون أكبر من صفر.");
        String note = EmployeeService.optionalText(request.note(), "Note", 2000);
        if (amount.compareTo(preview.finalAmount()) != 0 && note == null) throw new BusinessRuleException("اكتب سبب تعديل مبلغ المرتب.");
        var cash = paymentMethods.getActiveEntityByCode("CASH");
        if (cash == null || cash.getType() != PaymentMethodType.CASH) throw new BusinessRuleException("فعّل طريقة الدفع النقدي قبل صرف المرتبات.");
        Long accrualId = null;
        if (employee.getPayType() != PayType.DAILY) {
            accrualId = transactions.saveAndFlush(new EmployeeTransaction(employee, EmployeeTransactionType.SALARY,
                    amount, paidDate, null, "استحقاق مرتب " + preview.periodFrom() + " — " + preview.periodTo())).getId();
        }
        EmployeeTransaction payment = transactions.saveAndFlush(new EmployeeTransaction(employee, EmployeeTransactionType.PAYMENT,
                amount, paidDate, cash, "صرف مرتب " + preview.periodFrom() + " — " + preview.periodTo()));
        SalaryPayment saved = payments.saveAndFlush(new SalaryPayment(preview, amount, note, request.confirmOverlap(),
                paidDate, LocalDateTime.ofInstant(paidInstant, clock.getZone()), auditor.getCurrentAuditor().orElse("SYSTEM"),
                payment.getId(), accrualId, request.clientRequestId()));
        pendingDeductions(employee.getId(), paidDate).forEach(d -> d.applyToSalary(saved.getId()));
        if (employee.getPayType() == PayType.DAILY) {
            var payableDays = attendance.findByEmployeeIdAndBusinessDateBetweenOrderByBusinessDateAsc(employee.getId(), preview.periodFrom(), preview.periodTo());
            payableDays.stream().filter(day -> day.getStatus() == EmployeeAttendanceStatus.PRESENT && unpaid(day))
                    .forEach(day -> day.markSalaryPaid(saved.getId()));
            attendance.saveAllAndFlush(payableDays);
        }
        audit.record("SALARY_PAID", "SALARY_PAYMENT", saved.getId(), paidDate, Map.of(
                "employeeId", employee.getId(), "amount", amount, "calculatedAmount", preview.finalAmount(),
                "periodFrom", preview.periodFrom(), "periodTo", preview.periodTo(), "payType", employee.getPayType(),
                "overlapConfirmed", request.confirmOverlap(), "paymentTransactionId", payment.getId()));
        return SalaryPaymentResponse.from(saved);
    }

    @Transactional(readOnly = true)
    public PageResponse<SalaryPaymentResponse> history(Long employeeId, LocalDate from, LocalDate to, int page, int size) {
        if (from != null && to != null && from.isAfter(to)) throw new BusinessRuleException("بداية الفترة يجب أن تسبق نهايتها.");
        return PageResponse.from(payments.findAll((root, query, builder) -> {
            List<jakarta.persistence.criteria.Predicate> filters = new ArrayList<>();
            if (employeeId != null) filters.add(builder.equal(root.get("employeeId"), employeeId));
            if (from != null) filters.add(builder.greaterThanOrEqualTo(root.get("paidDate"), from));
            if (to != null) filters.add(builder.lessThanOrEqualTo(root.get("paidDate"), to));
            return builder.and(filters.toArray(jakarta.persistence.criteria.Predicate[]::new));
        }, PageRequest.of(page, size, Sort.by(Sort.Order.desc("paidAt"), Sort.Order.desc("id")))).map(SalaryPaymentResponse::from));
    }

    private static boolean unpaid(EmployeeAttendance day) {
        return day.getSalaryPaymentId() == null && (day.getDailyWageTransaction() == null
                || (day.getDailyWageTransaction().getStatus() == EmployeeTransactionStatus.ACTIVE
                    && day.getDailyWageTransaction().getPaymentMethodType() == null));
    }
    private static SalaryPaymentResponse replay(SalaryPayment payment, Long employeeId) {
        if (!payment.getEmployeeId().equals(employeeId)) throw new BusinessRuleException("طلب الصرف مستخدم لموظف آخر.");
        return SalaryPaymentResponse.from(payment);
    }
    private LocalDate today() { return days.today(); }
    private void validateRange(LocalDate from, LocalDate to) {
        if (from == null || to == null || from.isAfter(to) || to.isAfter(today()) || ChronoUnit.DAYS.between(from, to) > 365) {
            throw new BusinessRuleException("اختر فترة صحيحة لا تتجاوز سنة ولا تنتهي بعد اليوم.");
        }
    }
}
