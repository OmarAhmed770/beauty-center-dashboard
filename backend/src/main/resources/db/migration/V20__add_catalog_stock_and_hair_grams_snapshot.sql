-- Historical closings did not record grams. Do not backfill from current data.
ALTER TABLE daily_closings ADD COLUMN hair_sold_grams NUMERIC(19,3) CHECK (hair_sold_grams >= 0);

ALTER TABLE catalog_items ADD COLUMN track_stock BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE catalog_items ADD COLUMN stock_qty NUMERIC(19,3);
ALTER TABLE catalog_items ADD COLUMN low_stock_level NUMERIC(19,3) CHECK (low_stock_level >= 0);
ALTER TABLE catalog_items ADD CONSTRAINT chk_item_tracked_balance CHECK (NOT track_stock OR stock_qty IS NOT NULL);
ALTER TABLE catalog_categories ADD COLUMN track_stock BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE catalog_categories ADD COLUMN stock_qty NUMERIC(19,3);
ALTER TABLE catalog_categories ADD COLUMN low_stock_level NUMERIC(19,3) CHECK (low_stock_level >= 0);
ALTER TABLE catalog_categories ADD CONSTRAINT chk_category_tracked_balance CHECK (NOT track_stock OR stock_qty IS NOT NULL);

-- One allocation per sold line: returns credit the original pool even after catalog edits.
CREATE TABLE catalog_stock_sales (
    invoice_item_id BIGINT PRIMARY KEY REFERENCES invoice_items(id),
    item_pool_id BIGINT REFERENCES catalog_items(id),
    category_pool_id BIGINT REFERENCES catalog_categories(id),
    sold_qty NUMERIC(19,3) NOT NULL CHECK (sold_qty > 0),
    restored_qty NUMERIC(19,3) NOT NULL DEFAULT 0 CHECK (restored_qty >= 0 AND restored_qty <= sold_qty),
    warning VARCHAR(200),
    CHECK ((item_pool_id IS NULL) <> (category_pool_id IS NULL))
);
