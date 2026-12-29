-- Tables jetables pour valider la migration 140.
CREATE TABLE message_attachments (
  id BIGSERIAL PRIMARY KEY,
  file_path TEXT NOT NULL,
  file_name TEXT NOT NULL DEFAULT 'legacy.pdf',
  mime_type TEXT,
  size_bytes INTEGER
);
INSERT INTO message_attachments(file_path) VALUES ('uploads/messaging/legacy.pdf');
