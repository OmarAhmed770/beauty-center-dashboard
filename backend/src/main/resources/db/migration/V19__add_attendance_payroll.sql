ALTER TABLE employees ADD COLUMN pay_type VARCHAR(20) DEFAULT 'DAILY';
ALTER TABLE employees ADD COLUMN pay_rate NUMERIC(19,2);
UPDATE employees SET pay_type = 'DAILY', pay_rate = default_daily_wage;
ALTER TABLE employees ADD CONSTRAINT chk_employee_pay_type CHECK (pay_type IN ('DAILY','WEEKLY','MONTHLY'));
ALTER TABLE employees ADD CONSTRAINT chk_employee_pay_rate CHECK (pay_rate >= 0);

-- Extend the existing employee ledger without rewriting any historical movement.
ALTER TABLE employee_transactions DROP CONSTRAINT chk_employee_transactions_type;
ALTER TABLE employee_transactions ADD CONSTRAINT chk_employee_transactions_type CHECK (
    transaction_type IN ('DAILY_WAGE','ADVANCE','BONUS','DEDUCTION','COMMISSION','PAYMENT','SALARY')
);
CREATE TABLE salary_payments (
    id BIGSERIAL PRIMARY KEY,
    employee_id BIGINT NOT NULL REFERENCES employees(id),
    employee_name VARCHAR(150) NOT NULL,
    amount NUMERIC(19,2) NOT NULL CHECK (amount > 0),
    pay_type VARCHAR(20) NOT NULL CHECK (pay_type IN ('DAILY','WEEKLY','MONTHLY')),
    pay_rate NUMERIC(19,2) NOT NULL CHECK (pay_rate >= 0),
    period_from DATE NOT NULL,
    period_to DATE NOT NULL CHECK (period_to >= period_from),
    present_days INTEGER NOT NULL CHECK (present_days >= 0),
    absent_days INTEGER NOT NULL CHECK (absent_days >= 0),
    unmarked_days INTEGER NOT NULL CHECK (unmarked_days >= 0),
    gross NUMERIC(19,2) NOT NULL,
    absence_deduction NUMERIC(19,2) NOT NULL,
    calculated_amount NUMERIC(19,2) NOT NULL,
    note VARCHAR(2000),
    overlap_confirmed BOOLEAN NOT NULL,
    paid_date DATE NOT NULL,
    paid_at TIMESTAMP WITHOUT TIME ZONE NOT NULL,
    paid_by VARCHAR(100) NOT NULL,
    payment_transaction_id BIGINT NOT NULL UNIQUE REFERENCES employee_transactions(id),
    accrual_transaction_id BIGINT UNIQUE REFERENCES employee_transactions(id),
    client_request_id VARCHAR(100) NOT NULL UNIQUE
);
CREATE INDEX idx_salary_payments_employee_period ON salary_payments(employee_id, period_from, period_to);
CREATE INDEX idx_salary_payments_paid_date ON salary_payments(paid_date, id);
ALTER TABLE employee_attendances ADD COLUMN salary_payment_id BIGINT REFERENCES salary_payments(id);
ALTER TABLE daily_closings ADD COLUMN salaries_paid NUMERIC(19,2);
ALTER TABLE daily_closings ADD COLUMN net_after_salaries NUMERIC(19,2);
ALTER TABLE daily_closings ADD COLUMN salary_accruals NUMERIC(19,2) CHECK (salary_accruals >= 0);
ALTER TABLE daily_closings DROP CONSTRAINT chk_daily_closings_employee_math;
ALTER TABLE daily_closings ADD CONSTRAINT chk_daily_closings_employee_math CHECK (
    employee_cost = daily_wages + bonuses + commissions + COALESCE(salary_accruals, 0)
);
ALTER TABLE daily_closings ADD CONSTRAINT chk_daily_closings_salary_cash_math CHECK (
    (salaries_paid IS NULL AND net_after_salaries IS NULL)
    OR (salaries_paid IS NOT NULL AND net_after_salaries IS NOT NULL AND salaries_paid >= 0
        AND net_after_salaries = net_sales - expense_total - salaries_paid)
);
