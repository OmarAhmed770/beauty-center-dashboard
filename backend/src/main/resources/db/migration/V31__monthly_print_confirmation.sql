ALTER TABLE monthly_closing_snapshots ADD COLUMN printed_confirmed_at TIMESTAMP;
ALTER TABLE monthly_closing_snapshots ADD COLUMN printed_confirmed_by VARCHAR(150);
ALTER TABLE monthly_closing_snapshots ADD COLUMN purged_by VARCHAR(150);
CREATE VIEW hidden_purged_invoices AS
SELECT i.id FROM invoices i JOIN monthly_closing_snapshots m ON m.month_key=to_char(i.business_date,'YYYY-MM')
WHERE m.purged_at IS NOT NULL AND NOT EXISTS (SELECT 1 FROM customer_debts d WHERE d.invoice_id=i.id);
