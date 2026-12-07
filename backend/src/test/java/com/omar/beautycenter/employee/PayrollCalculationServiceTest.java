package com.omar.beautycenter.employee;

import static org.assertj.core.api.Assertions.assertThat;
import java.math.BigDecimal;
import org.junit.jupiter.api.Test;

class PayrollCalculationServiceTest {
    private final PayrollCalculationService service = new PayrollCalculationService();

    @Test void dailyPaysOnlyEligiblePresentDays() {
        var result = service.calculate(PayType.DAILY, new BigDecimal("100"), 3, 2);
        assertThat(result.gross()).isEqualByComparingTo("300");
        assertThat(result.absenceDeduction()).isZero();
        assertThat(result.finalAmount()).isEqualByComparingTo("300");
    }
    @Test void weeklyUsesSevenAndMonthlyUsesTwentySixWithoutTreatingUnmarkedDaysAsAbsence() {
        assertThat(service.calculate(PayType.WEEKLY, new BigDecimal("700"), 0, 1).finalAmount()).isEqualByComparingTo("600");
        assertThat(service.calculate(PayType.MONTHLY, new BigDecimal("3000"), 0, 2).finalAmount()).isEqualByComparingTo("2769.24");
        assertThat(service.calculate(PayType.MONTHLY, new BigDecimal("3000"), 0, 0).finalAmount()).isEqualByComparingTo("3000");
        assertThat(service.calculate(PayType.WEEKLY, new BigDecimal("100"), 1, 1).finalAmount()).isEqualByComparingTo("85.71");
    }

    @Test void additiveMigrationBackfillsPayTermsWithoutChangingExistingWagesOrLedgerRows() throws Exception {
        var source = new org.springframework.jdbc.datasource.DriverManagerDataSource(
                "jdbc:h2:mem:payroll_migration_" + java.util.UUID.randomUUID() + ";MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE;DB_CLOSE_DELAY=-1", "sa", "");
        com.omar.beautycenter.H2FlywayCompatibilityConfiguration.migrateThroughV16(source);
        org.flywaydb.core.Flyway.configure().dataSource(source).target("18").load().migrate();
        var jdbc = new org.springframework.jdbc.core.JdbcTemplate(source);
        jdbc.update("INSERT INTO employees (id,name,position,default_daily_wage) VALUES (500,'Existing employee','Stylist',125.50)");
        jdbc.update("INSERT INTO employee_transactions (employee_id,transaction_type,amount,business_date) VALUES (500,'DAILY_WAGE',125.50,DATE '2026-11-01')");
        var original = jdbc.queryForMap("SELECT * FROM employee_transactions");
        jdbc.update("INSERT INTO daily_closings (business_date,status,closed_by,closed_at,gross_sales,net_sales,net_profit) VALUES (DATE '2026-11-01','CLOSED','existing-owner',CURRENT_TIMESTAMP,475,475,475)");
        var originalClosing = jdbc.queryForMap("SELECT * FROM daily_closings");
        org.flywaydb.core.Flyway.configure().dataSource(source).load().migrate();
        var migratedTransaction = jdbc.queryForMap("SELECT * FROM employee_transactions");
        assertThat(migratedTransaction.remove("payroll_deduction")).isNull();
        assertThat(migratedTransaction.remove("applied_salary_id")).isNull();
        assertThat(migratedTransaction).isEqualTo(original);
        assertThat(jdbc.queryForObject("SELECT default_daily_wage FROM employees WHERE id=500", BigDecimal.class)).isEqualByComparingTo("125.50");
        assertThat(jdbc.queryForObject("SELECT pay_rate FROM employees WHERE id=500", BigDecimal.class)).isEqualByComparingTo("125.50");
        assertThat(jdbc.queryForObject("SELECT pay_type FROM employees WHERE id=500", String.class)).isEqualTo("DAILY");
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM salary_payments", Integer.class)).isZero();
        var migratedClosing = jdbc.queryForMap("SELECT * FROM daily_closings");
        assertThat(migratedClosing).containsEntry("hair_sold_grams", null);
        migratedClosing.remove("hair_sold_grams"); // V20 adds a nullable field; all previous values must still match.
        assertThat(migratedClosing.remove("salaries_paid")).isNull();
        assertThat(migratedClosing.remove("net_after_salaries")).isNull();
        assertThat(migratedClosing.remove("salary_accruals")).isNull();
        for (var column : java.util.List.of("credit_method_total","deferred_sales","debt_collections","actual_collected",
                "paid_bonus_total","outstanding_debts")) {
            assertThat(migratedClosing).containsEntry(column, null);
            migratedClosing.remove(column);
        }
        assertThat(migratedClosing).isEqualTo(originalClosing);
    }
}
