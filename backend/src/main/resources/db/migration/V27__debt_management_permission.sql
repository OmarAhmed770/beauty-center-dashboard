-- Extend permissions without replacing the V16 constraint or changing any existing grants.
ALTER TABLE users ADD COLUMN manage_debts BOOLEAN NOT NULL DEFAULT FALSE;
