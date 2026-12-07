package com.omar.beautycenter.employee;

import jakarta.persistence.criteria.Predicate;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.repository.Repository;
import org.springframework.data.repository.query.Param;

public interface EmployeeTransactionRepository
        extends Repository<EmployeeTransaction, Long>, JpaSpecificationExecutor<EmployeeTransaction> {

    @Query("select coalesce(sum(p.amount),0) from SalaryPayment p where p.employeeId=:employeeId and p.paidDate between :fromDate and :toDate")
    BigDecimal salaryPaid(Long employeeId, LocalDate fromDate, LocalDate toDate);

    Optional<EmployeeTransaction> findById(Long id);

    @Query("""
            SELECT COUNT(transaction) FROM EmployeeTransaction transaction
            WHERE transaction.employee.id = :employeeId AND transaction.type = com.omar.beautycenter.employee.EmployeeTransactionType.PAYMENT
              AND transaction.status = com.omar.beautycenter.employee.EmployeeTransactionStatus.ACTIVE
              AND transaction.businessDate >= :fromDate
              AND NOT EXISTS (SELECT salary.id FROM SalaryPayment salary WHERE salary.paymentTransactionId = transaction.id)
            """)
    long countUnallocatedPayments(@Param("employeeId") Long employeeId, @Param("fromDate") LocalDate fromDate);

    @Query("""
            SELECT COUNT(salary) FROM SalaryPayment salary
            WHERE salary.paymentTransactionId = :id OR salary.accrualTransactionId = :id
               OR EXISTS (SELECT attendance.id FROM EmployeeAttendance attendance
                          WHERE attendance.salaryPaymentId = salary.id AND attendance.dailyWageTransaction.id = :id)
            """)
    long countSalaryLinks(@Param("id") Long id);

    long countByEmployeeIdAndTypeAndStatusAndBusinessDateBetween(Long employeeId, EmployeeTransactionType type,
            EmployeeTransactionStatus status, LocalDate from, LocalDate to);

    <S extends EmployeeTransaction> S saveAndFlush(S transaction);

    default Page<EmployeeTransaction> search(
            Long employeeId,
            EmployeeTransactionType type,
            EmployeeTransactionStatus status,
            LocalDate fromDate,
            LocalDate toDate,
            Pageable pageable) {
        // Omit absent filters instead of binding untyped PostgreSQL "? IS NULL" parameters.
        return findAll((root, query, builder) -> {
            List<Predicate> predicates = new ArrayList<>();
            if (employeeId != null) predicates.add(builder.equal(root.get("employee").get("id"), employeeId));
            if (type != null) predicates.add(builder.equal(root.get("type"), type));
            if (status != null) predicates.add(builder.equal(root.get("status"), status));
            if (fromDate != null) predicates.add(builder.greaterThanOrEqualTo(root.<LocalDate>get("businessDate"), fromDate));
            if (toDate != null) predicates.add(builder.lessThanOrEqualTo(root.<LocalDate>get("businessDate"), toDate));
            return builder.and(predicates.toArray(Predicate[]::new));
        }, pageable);
    }

    @Query("""
            SELECT transaction.type AS type, SUM(transaction.amount) AS total
            FROM EmployeeTransaction transaction
            WHERE transaction.employee.id = :employeeId
              AND transaction.status = com.omar.beautycenter.employee.EmployeeTransactionStatus.ACTIVE
              AND transaction.businessDate BETWEEN :fromDate AND :toDate
            GROUP BY transaction.type
            """)
    List<EmployeeTransactionTotal> sumActiveByType(
            @Param("employeeId") Long employeeId,
            @Param("fromDate") LocalDate fromDate,
            @Param("toDate") LocalDate toDate);

    @Query("""
            SELECT COALESCE(SUM(transaction.amount), 0)
            FROM EmployeeTransaction transaction
            WHERE transaction.employee.id = :employeeId
              AND transaction.status = com.omar.beautycenter.employee.EmployeeTransactionStatus.ACTIVE
              AND transaction.businessDate BETWEEN :fromDate AND :toDate
              AND transaction.type IN (
                  com.omar.beautycenter.employee.EmployeeTransactionType.DAILY_WAGE,
                  com.omar.beautycenter.employee.EmployeeTransactionType.BONUS,
                  com.omar.beautycenter.employee.EmployeeTransactionType.COMMISSION)
              AND transaction.paymentMethodType IS NOT NULL
            """)
    BigDecimal sumActiveImmediatelyPaidEntitlements(
            @Param("employeeId") Long employeeId,
            @Param("fromDate") LocalDate fromDate,
            @Param("toDate") LocalDate toDate);

    @Query("""
            SELECT transaction
            FROM EmployeeTransaction transaction
            WHERE transaction.employee.id = :employeeId
              AND transaction.businessDate = :businessDate
              AND transaction.type = com.omar.beautycenter.employee.EmployeeTransactionType.DAILY_WAGE
              AND transaction.status = com.omar.beautycenter.employee.EmployeeTransactionStatus.ACTIVE
            ORDER BY transaction.id
            """)
    List<EmployeeTransaction> findActiveDailyWages(
            @Param("employeeId") Long employeeId,
            @Param("businessDate") LocalDate businessDate);

    @Query("""
            SELECT COUNT(transaction)
            FROM EmployeeTransaction transaction
            WHERE transaction.employee.id = :employeeId
              AND transaction.type = com.omar.beautycenter.employee.EmployeeTransactionType.PAYMENT
              AND transaction.status = com.omar.beautycenter.employee.EmployeeTransactionStatus.ACTIVE
              AND transaction.businessDate >= :businessDate
            """)
    long countActivePaymentsOnOrAfter(
            @Param("employeeId") Long employeeId,
            @Param("businessDate") LocalDate businessDate);
    List<EmployeeTransaction> findByEmployeeIdAndPayrollDeductionTrueAndAppliedSalaryIdIsNullAndStatusAndBusinessDateLessThanEqual(
            Long employeeId, EmployeeTransactionStatus status, LocalDate through);

    @Query("""
            SELECT COALESCE(SUM(t.amount),0) FROM EmployeeTransaction t, SalaryPayment p
            WHERE t.appliedSalaryId=p.id AND p.employeeId=:employeeId AND p.payType <> com.omar.beautycenter.employee.PayType.DAILY
            AND p.paidDate BETWEEN :fromDate AND :toDate
            """)
    BigDecimal settledSalaryDeductions(Long employeeId, LocalDate fromDate, LocalDate toDate);

    boolean existsByIdAndAppliedSalaryIdIsNotNull(Long id);
}

