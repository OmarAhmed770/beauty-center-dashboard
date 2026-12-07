ALTER TABLE daily_closings ADD COLUMN credit_method_total NUMERIC(19,2);
ALTER TABLE daily_closings ADD COLUMN deferred_sales NUMERIC(19,2);
ALTER TABLE daily_closings ADD COLUMN debt_collections NUMERIC(19,2);
ALTER TABLE daily_closings ADD COLUMN actual_collected NUMERIC(19,2);
CREATE TABLE closing_debt_customers (
    closing_id BIGINT NOT NULL REFERENCES daily_closings(id),
    invoice_id BIGINT NOT NULL REFERENCES invoices(id),
    customer_name VARCHAR(150) NOT NULL, invoice_code VARCHAR(50) NOT NULL,
    remaining NUMERIC(19,2) NOT NULL, PRIMARY KEY (closing_id,invoice_id)
);
