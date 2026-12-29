-- Fixtures minimales jetables pour tester la migration 139.
CREATE TABLE purchase_attachments (id BIGSERIAL PRIMARY KEY, data BYTEA NOT NULL);
CREATE TABLE expense_receipts (id BIGSERIAL PRIMARY KEY, data BYTEA NOT NULL);
INSERT INTO purchase_attachments(data) VALUES (decode('5044462d6f6c64', 'hex'));
INSERT INTO expense_receipts(data) VALUES (decode('89504e470d0a1a0a', 'hex'));
