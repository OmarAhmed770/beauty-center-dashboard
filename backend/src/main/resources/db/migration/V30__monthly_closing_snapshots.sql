CREATE TABLE monthly_closing_snapshots (
    month_key VARCHAR(7) PRIMARY KEY,
    payload JSON NOT NULL,
    source_hash VARCHAR(64) NOT NULL,
    created_at TIMESTAMP NOT NULL,
    created_by VARCHAR(150) NOT NULL,
    purged_at TIMESTAMP,
    purge_summary JSON
);
