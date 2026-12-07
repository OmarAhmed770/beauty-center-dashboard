package com.omar.beautycenter.employee;

import static org.assertj.core.api.Assertions.*;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.math.BigDecimal;
import java.time.*;
import java.util.*;
import java.util.concurrent.*;
import org.junit.jupiter.api.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.test.context.support.WithMockUser;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.*;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

@SpringBootTest(properties = "spring.datasource.url=jdbc:h2:mem:payroll_test;MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE;DB_CLOSE_DELAY=-1")
@AutoConfigureMockMvc
@ActiveProfiles("test")
@WithMockUser(username = "payroll-owner", roles = "OWNER")
class PayrollIntegrationTest {
    @Autowired MockMvc mvc;
    @Autowired ObjectMapper json;
    @Autowired JdbcTemplate jdbc;
    @Autowired Clock clock;
    @Autowired PlatformTransactionManager transactions;

    @Autowired com.omar.beautycenter.common.config.BusinessDay days;
    LocalDate today() { return days.today(); }

    @BeforeEach void cleanIsolatedTestDatabase() {
        jdbc.update("UPDATE employee_transactions SET applied_salary_id=NULL WHERE applied_salary_id IS NOT NULL");
        for (String table : List.of("daily_closing_payment_totals", "daily_closing_expense_totals", "daily_closings",
                "employee_attendances", "salary_payments", "employee_transactions", "employees", "audit_logs")) {
            jdbc.update("DELETE FROM " + table);
        }
    }

    @Test void threeDailyWagesAreSettledOnceOnPaymentDayWithoutDuplicatingTheirCost() throws Exception {
        long employee = employee("DAILY", "100");
        LocalDate from = today().minusDays(2);
        for (int day = 0; day < 3; day++) attendance(employee, from.plusDays(day), "PRESENT");
        preview(employee, from, today()).andExpect(jsonPath("$.finalAmount").value(300))
                .andExpect(jsonPath("$.presentDays").value(3)).andExpect(jsonPath("$.unmarkedDays").value(0));
        JsonNode payment = read(pay(employee, from, today(), false, "daily-once", null).andExpect(status().isCreated()));
        assertThat(read(pay(employee, from, today(), false, "daily-once", null).andExpect(status().isCreated())).get("id"))
                .isEqualTo(payment.get("id"));
        pay(employee, from, today(), true, "daily-again", null).andExpect(status().isConflict());
        assertThat(count("salary_payments")).isEqualTo(1);
        assertThat(count("expenses")).isZero();
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM employee_attendances WHERE salary_payment_id IS NOT NULL", Integer.class)).isEqualTo(3);
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM employee_transactions WHERE transaction_type = 'SALARY'", Integer.class)).isZero();
        summary(today()).andExpect(jsonPath("$.dailyWages").value(100))
                .andExpect(jsonPath("$.netProfit").value(-100)).andExpect(jsonPath("$.salariesPaid").value(300))
                .andExpect(jsonPath("$.netAfterSalaries").value(-300)).andExpect(jsonPath("$.expectedCashBalance").value(-300));
        summary(from).andExpect(jsonPath("$.salariesPaid").value(0)).andExpect(jsonPath("$.netProfit").value(-100));
        totals(employee, from, today()).andExpect(jsonPath("$.dailyWages").value(300))
                .andExpect(jsonPath("$.payments").value(300)).andExpect(jsonPath("$.netEntitlement").value(0));
        saveAttendance(employee, from, "ABSENT").andExpect(status().isConflict());
        for (Long id : jdbc.queryForList("SELECT id FROM employee_transactions", Long.class)) {
            mvc.perform(post("/api/v1/employee-transactions/{id}/cancel", id).with(csrf())
                    .contentType(MediaType.APPLICATION_JSON).content("{\"reason\":\"Do not break payroll\"}"))
                    .andExpect(status().isConflict());
        }
        mvc.perform(get("/api/v1/payroll/payments").param("employeeId", "" + employee).param("size", "1"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.totalElements").value(1))
                .andExpect(jsonPath("$.content[0].paidBy").value("payroll-owner"));
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM audit_logs WHERE action = 'SALARY_PAID'", Integer.class)).isEqualTo(1);
    }

    @Test void weeklyAndMonthlyReuseAttendanceAndRequireExplicitOverlapConfirmation() throws Exception {
        LocalDate from = today().minusDays(6);
        long weekly = employee("WEEKLY", "700");
        attendance(weekly, from, "ABSENT");
        attendance(weekly, from.plusDays(1), "PRESENT");
        attendance(weekly, from.plusDays(1), "PRESENT");
        assertThat(count("employee_attendances")).isEqualTo(2);
        assertThat(count("employee_transactions")).isZero();
        preview(weekly, from, today()).andExpect(jsonPath("$.finalAmount").value(600))
                .andExpect(jsonPath("$.absentDays").value(1)).andExpect(jsonPath("$.unmarkedDays").value(5));
        pay(weekly, from, today(), false, "weekly", null).andExpect(status().isCreated());
        totals(weekly, from, today()).andExpect(jsonPath("$.salaryAccruals").value(600)).andExpect(jsonPath("$.netEntitlement").value(0));
        preview(weekly, from, today()).andExpect(jsonPath("$.overlappingPayment").value(true));
        pay(weekly, from, today(), false, "overlap", null).andExpect(status().isConflict());
        pay(weekly, from, today(), true, "overlap", "50").andExpect(status().isCreated()).andExpect(jsonPath("$.amount").value(50));
        long monthly = employee("MONTHLY", "2600");
        attendance(monthly, from, "ABSENT");
        preview(monthly, from, today()).andExpect(jsonPath("$.finalAmount").value(2500)).andExpect(jsonPath("$.unmarkedDays").value(6));
        mvc.perform(post("/api/v1/employee-transactions").with(csrf()).contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(Map.of("employeeId",monthly,"type","DEDUCTION","amount",150,"notes","Manual correction","businessDate",today())))).andExpect(status().isCreated());
        preview(monthly, from, today()).andExpect(jsonPath("$.finalAmount").value(2350));
        pay(monthly, from, today(), false, "monthly", null).andExpect(status().isCreated());
        preview(monthly, from, today()).andExpect(jsonPath("$.manualDeductions").value(0));
        totals(monthly, from, today()).andExpect(jsonPath("$.netEntitlement").value(0));
        summary(today()).andExpect(jsonPath("$.employeeCost").value(3000)).andExpect(jsonPath("$.salariesPaid").value(3000))
                .andExpect(jsonPath("$.netProfit").value(-3000)).andExpect(jsonPath("$.netAfterSalaries").value(-3000))
                .andExpect(jsonPath("$.expectedCashBalance").value(-3000));
        close().andExpect(jsonPath("$.employeeCost").value(3000)).andExpect(jsonPath("$.salaryAccruals").value(3000))
                .andExpect(jsonPath("$.salariesPaid").value(3000)).andExpect(jsonPath("$.netAfterSalaries").value(-3000))
                .andExpect(jsonPath("$.salaryPaymentBreakdown.length()").value(2))
                .andExpect(jsonPath("$.salaryPaymentBreakdown[0].amount").value(650))
                .andExpect(jsonPath("$.salaryPaymentBreakdown[1].amount").value(2350));
        assertThat(count("expenses")).isZero();
    }

    @Test void closingBlocksPaymentsAndNewVersionPreservesThePreviousSnapshot() throws Exception {
        long employee = employee("DAILY", "100");
        attendance(employee, today(), "PRESENT");
        close().andExpect(jsonPath("$.salariesPaid").value(0)).andExpect(jsonPath("$.netAfterSalaries").value(0));
        pay(employee, today(), today(), false, "closed", null).andExpect(status().isConflict());
        assertThat(count("salary_payments")).isZero();
        mvc.perform(post("/api/v1/daily-closings/{date}/reopen", today()).with(csrf()).contentType(MediaType.APPLICATION_JSON)
                .content("{\"reason\":\"Salary payment\"}")).andExpect(status().isOk());
        pay(employee, today(), today(), false, "closed", null).andExpect(status().isCreated());
        close().andExpect(jsonPath("$.closingVersion").value(2)).andExpect(jsonPath("$.salariesPaid").value(100))
                .andExpect(jsonPath("$.netAfterSalaries").value(-100)).andExpect(jsonPath("$.netProfit").value(-100));
        mvc.perform(get("/api/v1/daily-closings/{date}/versions", today())).andExpect(status().isOk())
                .andExpect(jsonPath("$[0].salariesPaid").value(100)).andExpect(jsonPath("$[1].salariesPaid").value(0))
                .andExpect(jsonPath("$[0].salaryPaymentBreakdown[0].amount").value(100))
                .andExpect(jsonPath("$[1].salaryPaymentBreakdown.length()").value(0));
        mvc.perform(get("/api/v1/daily-closings/{date}", today())).andExpect(status().isOk())
                .andExpect(jsonPath("$.closingVersion").value(2)).andExpect(jsonPath("$.netAfterSalaries").value(-100));
    }

    @Test void aFailedTransactionLeavesNoSalaryPaymentCashMovementOrPaidAttendance() throws Exception {
        long employee = employee("DAILY", "100"); attendance(employee, today(), "PRESENT");
        assertThatThrownBy(() -> new TransactionTemplate(transactions).execute(status -> {
            try { pay(employee, today(), today(), false, "rollback", null).andExpect(status().isCreated()); }
            catch (Exception exception) { throw new IllegalStateException(exception); }
            throw new IllegalStateException("Simulated failure after payment");
        })).isInstanceOf(IllegalStateException.class);
        assertThat(count("salary_payments")).isZero();
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM employee_transactions WHERE transaction_type = 'PAYMENT'", Integer.class)).isZero();
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM employee_attendances WHERE salary_payment_id IS NOT NULL", Integer.class)).isZero();
    }

    @Test @org.springframework.transaction.annotation.Transactional
    void closingReceiptUsesSavedTotalsAndImmutablePaidNamesAcrossReopening() throws Exception {
        long employee = employee("DAILY", "100");
        attendance(employee, today(), "PRESENT");
        pay(employee, today(), today(), false, "receipt-pay", null).andExpect(status().isCreated());
        int amount = 100;
        for (String code : List.of("CASH", "VISA", "INSTAPAY")) {
            long method = jdbc.queryForObject("SELECT id FROM payment_methods WHERE code = ?", Long.class, code);
            mvc.perform(post("/api/v1/invoices/simple-orders").with(csrf()).contentType(MediaType.APPLICATION_JSON)
                    .content(json.writeValueAsString(Map.of("businessDate", today(), "description", "Receipt test service",
                            "totalAmount", amount, "paymentMethodId", method, "paymentReference", "test-reference"))))
                    .andExpect(status().isCreated());
            amount += 100;
        }
        long cash = jdbc.queryForObject("SELECT id FROM payment_methods WHERE code = 'CASH'", Long.class);
        long category = jdbc.queryForObject("SELECT MIN(id) FROM expense_categories", Long.class);
        mvc.perform(post("/api/v1/expenses").with(csrf()).contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(Map.of("categoryId", category, "amount", 50, "businessDate", today(),
                        "paymentMethodId", cash, "description", "Receipt test expense")))).andExpect(status().isCreated());
        JsonNode first = read(close().andExpect(jsonPath("$.netSales").value(600))
                .andExpect(jsonPath("$.expenseTotal").value(50)).andExpect(jsonPath("$.salariesPaid").value(100))
                .andExpect(jsonPath("$.netAfterSalaries").value(450)).andExpect(jsonPath("$.completedInvoiceCount").value(3))
                .andExpect(jsonPath("$.salaryPaymentBreakdown[0].employeeId").value(employee))
                .andExpect(jsonPath("$.salaryPaymentBreakdown[0].amount").value(100)));
        BigDecimal methodTotal = BigDecimal.ZERO;
        for (JsonNode method : first.path("paymentMethodBreakdown")) methodTotal = methodTotal.add(method.path("netAmount").decimalValue());
        assertThat(methodTotal).isEqualByComparingTo(first.path("netSales").decimalValue());
        JsonNode reprint = read(mvc.perform(get("/api/v1/daily-closings/{date}", today())).andExpect(status().isOk()));
        assertThat(reprint).isEqualTo(first);
        jdbc.update("UPDATE employees SET name = 'Changed later' WHERE id = ?", employee);
        mvc.perform(post("/api/v1/daily-closings/{date}/reopen", today()).with(csrf()).contentType(MediaType.APPLICATION_JSON)
                .content("{\"reason\":\"Test second closing version\"}")).andExpect(status().isOk());
        long weekly = employee("WEEKLY", "700");
        pay(weekly, today(), today(), false, "receipt-weekly", "200").andExpect(status().isCreated());
        close().andExpect(jsonPath("$.salariesPaid").value(300)).andExpect(jsonPath("$.netAfterSalaries").value(250));
        JsonNode versions = read(mvc.perform(get("/api/v1/daily-closings/{date}/versions", today())).andExpect(status().isOk()));
        for (String field : List.of("netSales", "expenseTotal", "salariesPaid", "netAfterSalaries", "paymentMethodBreakdown", "salaryPaymentBreakdown")) {
            assertThat(versions.get(1).path(field)).as(field).isEqualTo(first.path(field));
        }
        assertThat(versions.get(0).path("salaryPaymentBreakdown").size()).isEqualTo(2);
    }

    @Test void changedPayTypeCannotAccrueTheSameDailyWageAgain() throws Exception {
        long employee = employee("DAILY", "100"); attendance(employee, today(), "PRESENT");
        mvc.perform(put("/api/v1/employees/{id}", employee).with(csrf()).contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(Map.of("name", "Payroll employee", "position", "Stylist", "defaultDailyWage", 100,
                        "payType", "WEEKLY", "payRate", 700)))).andExpect(status().isOk());
        preview(employee, today(), today()).andExpect(jsonPath("$.correctionRequired").isString());
        pay(employee, today(), today(), true, "changed", null).andExpect(status().isConflict());
        assertThat(count("salary_payments")).isZero();
    }

    @Test void legacyUnallocatedPaymentsRequireReviewInsteadOfSilentDoublePayment() throws Exception {
        long employee = employee("DAILY", "100"); attendance(employee, today(), "PRESENT");
        mvc.perform(post("/api/v1/employee-transactions").with(csrf()).contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(Map.of("employeeId", employee, "type", "PAYMENT", "amount", 50,
                        "businessDate", today(), "paymentMethod", "CASH")))).andExpect(status().isCreated());
        preview(employee, today(), today()).andExpect(jsonPath("$.legacyPaymentsPresent").value(true));
        pay(employee, today(), today(), false, "legacy", null).andExpect(status().isConflict());
    }

    @Test void simultaneousDailyPaymentsCannotCoverTheSameAttendanceTwice() throws Exception {
        long employee = employee("DAILY", "100"); attendance(employee, today(), "PRESENT");
        ExecutorService executor = Executors.newFixedThreadPool(2);
        CountDownLatch ready = new CountDownLatch(2), start = new CountDownLatch(1);
        try {
            List<Future<Integer>> results = new ArrayList<>();
            for (int index = 0; index < 2; index++) {
                String key = "concurrent-" + index;
                results.add(executor.submit(() -> {
                    ready.countDown();
                    if (!start.await(10, TimeUnit.SECONDS)) throw new IllegalStateException("Start timed out");
                    return mvc.perform(post("/api/v1/payroll/payments").with(csrf())
                            .with(org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user("payroll-owner").roles("OWNER"))
                            .contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(Map.of(
                                    "employeeId", employee, "periodFrom", today(), "periodTo", today(), "clientRequestId", key))))
                            .andReturn().getResponse().getStatus();
                }));
            }
            assertThat(ready.await(10, TimeUnit.SECONDS)).isTrue(); start.countDown();
            assertThat(List.of(results.get(0).get(20, TimeUnit.SECONDS), results.get(1).get(20, TimeUnit.SECONDS)))
                    .containsExactlyInAnyOrder(201, 409);
            assertThat(count("salary_payments")).isEqualTo(1);
        } finally { start.countDown(); executor.shutdownNow(); }
    }

    @Test @WithMockUser(authorities = {"ROLE_RECEPTIONIST", "PERMISSION_EMPLOYEES", "PERMISSION_INVOICES_AND_RETURNS"})
    void staffCannotReadOrWritePayrollEvenWithEmployeeManagementPermission() throws Exception {
        for (String path : List.of("/api/v1/payroll/employees", "/api/v1/payroll/employees/1/preview", "/api/v1/payroll/payments")) {
            mvc.perform(get(path)).andExpect(status().isForbidden());
        }
        pay(1, today(), today(), false, "staff", null).andExpect(status().isForbidden());
        mvc.perform(post("/api/v1/employees").with(csrf()).contentType(MediaType.APPLICATION_JSON)
                .content("{\"name\":\"Forbidden payroll\",\"position\":\"Stylist\",\"defaultDailyWage\":100,\"payType\":\"MONTHLY\",\"payRate\":3000}"))
                .andExpect(status().isForbidden());
        assertThat(count("employees")).isZero();
    }

    private long employee(String type, String rate) throws Exception {
        return read(mvc.perform(post("/api/v1/employees").with(csrf()).contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(Map.of("name", "Payroll " + type, "position", "Stylist", "defaultDailyWage", 100,
                        "payType", type, "payRate", rate)))).andExpect(status().isCreated())).path("id").asLong();
    }
    private void attendance(long id, LocalDate date, String value) throws Exception { saveAttendance(id, date, value).andExpect(status().isOk()); }
    private ResultActions saveAttendance(long id, LocalDate date, String value) throws Exception {
        return mvc.perform(put("/api/v1/employees/{id}/attendance", id).with(csrf()).param("businessDate", date.toString())
                .contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(Map.of("status", value))));
    }
    private ResultActions preview(long id, LocalDate from, LocalDate to) throws Exception {
        return mvc.perform(get("/api/v1/payroll/employees/{id}/preview", id).param("fromDate", from.toString()).param("toDate", to.toString()))
                .andExpect(status().isOk());
    }
    private ResultActions pay(long employee, LocalDate from, LocalDate to, boolean confirm, String requestId, String amount) throws Exception {
        Map<String, Object> body = new HashMap<>(Map.of("employeeId", employee, "periodFrom", from, "periodTo", to,
                "confirmOverlap", confirm, "clientRequestId", requestId, "note", "Test salary"));
        if (amount != null) body.put("amount", amount);
        return mvc.perform(post("/api/v1/payroll/payments").with(csrf()).contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(body)));
    }
    private ResultActions summary(LocalDate date) throws Exception {
        return mvc.perform(get("/api/v1/dashboard").param("filter", "CUSTOM").param("fromDate", date.toString()).param("toDate", date.toString()))
                .andExpect(status().isOk());
    }
    private ResultActions totals(long employee, LocalDate from, LocalDate to) throws Exception {
        return mvc.perform(get("/api/v1/employees/{id}/totals", employee).param("fromDate", from.toString()).param("toDate", to.toString())).andExpect(status().isOk());
    }
    private ResultActions close() throws Exception {
        return mvc.perform(post("/api/v1/daily-closings/{date}/close", today()).with(csrf()).contentType(MediaType.APPLICATION_JSON)
                .content("{\"actualCash\":0}")).andExpect(status().isOk());
    }
    private JsonNode read(ResultActions result) throws Exception { return json.readTree(result.andReturn().getResponse().getContentAsString()); }
    private int count(String table) { return jdbc.queryForObject("SELECT COUNT(*) FROM " + table, Integer.class); }
}
