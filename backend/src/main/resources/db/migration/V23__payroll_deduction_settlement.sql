-- NULL deliberately leaves historical deductions outside automatic payroll.
ALTER TABLE employee_transactions ADD COLUMN payroll_deduction BOOLEAN;
ALTER TABLE employee_transactions ADD COLUMN applied_salary_id BIGINT REFERENCES salary_payments(id);
ALTER TABLE employee_transactions ADD CONSTRAINT ck_payroll_deduction_link CHECK (
    (payroll_deduction IS NULL AND applied_salary_id IS NULL)
    OR (payroll_deduction IS TRUE AND transaction_type = 'DEDUCTION'));
