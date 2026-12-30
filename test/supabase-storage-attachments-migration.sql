-- Vérifie la compatibilité des anciennes lignes et les nouvelles références externes.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM purchase_attachments WHERE id = 1 AND data = decode('5044462d6f6c64','hex') AND storage_ref IS NULL) THEN
    RAISE EXCEPTION 'La ligne historique purchase_attachments a été altérée';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM expense_receipts WHERE id = 1 AND data = decode('89504e470d0a1a0a','hex') AND storage_ref IS NULL) THEN
    RAISE EXCEPTION 'La ligne historique expense_receipts a été altérée';
  END IF;
END $$;
INSERT INTO purchase_attachments(data, storage_ref) VALUES (NULL, 'stored_files:11111111-1111-4111-8111-111111111111.pdf');
INSERT INTO expense_receipts(data, storage_ref) VALUES (NULL, 'stored_files:22222222-2222-4222-8222-222222222222.png');
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM purchase_attachments WHERE storage_ref LIKE 'stored_files:%' AND data IS NULL) THEN
    RAISE EXCEPTION 'Référence externe purchase_attachments refusée';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM expense_receipts WHERE storage_ref LIKE 'stored_files:%' AND data IS NULL) THEN
    RAISE EXCEPTION 'Référence externe expense_receipts refusée';
  END IF;
  BEGIN
    INSERT INTO purchase_attachments(data, storage_ref) VALUES (decode('01','hex'), 'stored_files:33333333-3333-4333-8333-333333333333.png');
    RAISE EXCEPTION 'Le double emplacement purchase_attachments aurait dû être refusé';
  EXCEPTION WHEN check_violation THEN NULL;
  END;
END $$;
