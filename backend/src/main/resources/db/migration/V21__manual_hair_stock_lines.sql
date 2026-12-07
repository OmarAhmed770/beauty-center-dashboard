-- Legacy records and their foreign keys remain available for historical invoices and refunds.
UPDATE hair_configurations SET active = false WHERE active = true;
UPDATE catalog_items SET active = false WHERE active = true AND
    (item_type = 'HAIR_PRODUCT' OR category_id IN (SELECT id FROM catalog_categories WHERE trim(name_arabic) = 'شعر'));

ALTER TABLE hair_configurations ADD COLUMN stock_type varchar(65);
ALTER TABLE hair_configurations ADD COLUMN length_cm integer;
ALTER TABLE hair_configurations ADD COLUMN alert_grams numeric(19,3) CHECK (alert_grams >= 0);
ALTER TABLE hair_configurations ADD CONSTRAINT uk_hair_stock_pair UNIQUE(stock_type, hair_length);
ALTER TABLE invoice_items ADD COLUMN consumed_grams numeric(19,3) CHECK (consumed_grams > 0);
