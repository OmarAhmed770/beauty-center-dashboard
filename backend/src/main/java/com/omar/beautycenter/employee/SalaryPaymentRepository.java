package com.omar.beautycenter.employee;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;
import com.omar.beautycenter.closing.dto.ClosingEmployeePaymentResponse;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Query;

public interface SalaryPaymentRepository extends JpaRepository<SalaryPayment, Long>, JpaSpecificationExecutor<SalaryPayment> {
    Optional<SalaryPayment> findByClientRequestId(String requestId);
    Optional<SalaryPayment> findFirstByEmployeeIdOrderByPaidAtDescIdDesc(Long employeeId);
    boolean existsByEmployeeIdAndPeriodFromLessThanEqualAndPeriodToGreaterThanEqual(Long employeeId, LocalDate to, LocalDate from);
    boolean existsByPaymentTransactionIdOrAccrualTransactionId(Long paymentId, Long accrualId);

    // Immutable payment/name snapshots only; exclude payments made after this closing version.
    @Query("""
            select new com.omar.beautycenter.closing.dto.ClosingEmployeePaymentResponse(
                p.employeeId, max(p.employeeName), sum(p.amount))
            from SalaryPayment p where p.paidDate between :from and :to and p.paidAt <= :closedAt
            group by p.employeeId order by p.employeeId
            """)
    List<ClosingEmployeePaymentResponse> totalsInRange(LocalDate from, LocalDate to, LocalDateTime closedAt);
    default List<ClosingEmployeePaymentResponse> totalsAtClosing(LocalDate date, LocalDateTime closedAt) {
        return totalsInRange(date,date,closedAt);
    }
}
