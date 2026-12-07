package com.omar.beautycenter.closing;

import com.omar.beautycenter.closing.dto.ClosingEmployeePaymentResponse;
import java.time.LocalDate;
import java.util.List;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.stereotype.Component;

@Component
public class ClosingBonuses {
    private final JdbcTemplate db;
    private static final RowMapper<ClosingEmployeePaymentResponse> ROW = (rs, n) ->
            new ClosingEmployeePaymentResponse(rs.getLong(1), rs.getString(2), rs.getBigDecimal(3));

    public ClosingBonuses(JdbcTemplate db) { this.db = db; }

    List<ClosingEmployeePaymentResponse> live(LocalDate date) { return live(date,date); }

    List<ClosingEmployeePaymentResponse> live(LocalDate from, LocalDate to) {
        return db.query("""
                SELECT t.employee_id, e.name, SUM(t.amount) FROM employee_transactions t
                JOIN employees e ON e.id=t.employee_id
                WHERE t.business_date BETWEEN ? AND ? AND t.status='ACTIVE' AND t.transaction_type IN ('COMMISSION','BONUS')
                GROUP BY t.employee_id,e.name ORDER BY t.employee_id
                """, ROW, from, to);
    }

    void save(long closingId, List<ClosingEmployeePaymentResponse> rows) {
        for (var row : rows) db.update(
                "INSERT INTO closing_employee_bonuses(closing_id,employee_id,employee_name,amount) VALUES(?,?,?,?)",
                closingId, row.employeeId(), row.employeeName(), row.amount());
    }

    List<ClosingEmployeePaymentResponse> saved(long closingId) {
        return db.query("SELECT employee_id, employee_name, amount FROM closing_employee_bonuses WHERE closing_id=? ORDER BY employee_id",
                ROW, closingId);
    }
}
