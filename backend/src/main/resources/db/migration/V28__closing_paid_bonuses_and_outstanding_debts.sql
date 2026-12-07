ALTER TABLE daily_closings ADD COLUMN paid_bonus_total NUMERIC(19,2);
ALTER TABLE daily_closings ADD COLUMN outstanding_debts NUMERIC(19,2);

CREATE TABLE closing_employee_bonuses (
    closing_id BIGINT NOT NULL REFERENCES daily_closings(id) ON DELETE CASCADE,
    employee_id BIGINT NOT NULL REFERENCES employees(id),
    employee_name VARCHAR(150) NOT NULL,
    amount NUMERIC(19,2) NOT NULL,
    PRIMARY KEY (closing_id, employee_id)
);
