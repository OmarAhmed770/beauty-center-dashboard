-- business_date already exists and is the accounting date (drafts may be backdated).
-- The counter is scoped to the Cairo calendar date on which completion occurs.
CREATE TABLE invoice_daily_counters (
    business_date DATE PRIMARY KEY,
    last_no INTEGER NOT NULL CHECK (last_no > 0)
);
ALTER TABLE invoices ADD COLUMN daily_no INTEGER CHECK (daily_no > 0);
ALTER TABLE invoices ADD COLUMN numbering_date DATE;
ALTER TABLE invoices ADD CONSTRAINT ck_invoice_daily_pair CHECK ((daily_no IS NULL) = (numbering_date IS NULL));
ALTER TABLE invoices ADD CONSTRAINT uk_invoice_daily_no UNIQUE (numbering_date, daily_no);
