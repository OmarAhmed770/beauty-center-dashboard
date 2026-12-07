-- Additive only: historical invoices have no queue rows and are not backfilled.
CREATE TABLE invoice_department_queues (
    invoice_id BIGINT NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
    category_id BIGINT NOT NULL REFERENCES catalog_categories(id),
    category_name VARCHAR(150) NOT NULL,
    queue_date DATE NOT NULL,
    queue_number BIGINT NOT NULL CHECK (queue_number > 0),
    item_ids TEXT NOT NULL,
    PRIMARY KEY (invoice_id, category_id),
    CONSTRAINT uk_department_queue_day UNIQUE (queue_date, category_id, queue_number)
);
