// Stockage durable des images et pièces jointes dans PostgreSQL ou Supabase Storage privé.
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { pool, HttpError } = require('./core');
const storage = require('./supabase_storage');
const MAX = 2 * 1024 * 1024;
const TYPES = { png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp', pdf: 'application/pdf' };

function sniff(b) {
  if (b.length > 8 && b.slice(0, 8).equals(Buffer.from([137,80,78,71,13,10,26,10]))) return 'png';
  if (b.length > 3 && b[0] === 255 && b[1] === 216 && b[2] === 255) return 'jpg';
  if (b.length > 12 && b.slice(0, 4).toString() === 'RIFF' && b.slice(8, 12).toString() === 'WEBP') return 'webp';
  if (b.length > 5 && b.slice(0, 5).toString() === '%PDF-') return 'pdf';
  return null;
}

function decode(dataUrl, allowPdf = false) {
  const m = /^data:([\w/+.-]+);base64,([A-Za-z0-9+/=\s]+)$/.exec(String(dataUrl || ''));
  if (!m) throw new HttpError(400, 'Fichier invalide : envoyez une image au format data URL (base64)');
  const buf = Buffer.from(m[2], 'base64');
  if (!buf.length || buf.length > MAX) throw new HttpError(413, 'Fichier trop volumineux ou vide (2 Mo maximum)');
  const ext = sniff(buf);
  if (!ext || (ext === 'pdf' && !allowPdf)) {
    throw new HttpError(415, allowPdf ? 'Formats acceptés : PNG, JPEG, WebP ou PDF' : 'Formats acceptés : PNG, JPEG ou WebP');
  }
  return { buf, ext };
}

const idOf = rel => {
  if (typeof rel !== 'string' || !rel.startsWith('stored_files:')) return null;
  const id = rel.slice(13).split('.')[0];
  return /^[0-9a-f-]{36}$/i.test(id) ? id : null;
};

const legacyPath = rel => {
  if (typeof rel !== 'string' || !rel || path.isAbsolute(rel)) return null;
  const root = path.resolve(process.env.UPLOAD_DIR || './uploads');
  const p = path.resolve(root, rel);
  return p.startsWith(root + path.sep) ? p : null;
};

async function save(dir, dataUrl, allowPdf = false) {
  const { buf, ext } = decode(dataUrl, allowPdf);
  const id = crypto.randomUUID();
  const folder = String(dir).replace(/[^a-zA-Z0-9/_-]/g, '').split('/').filter(Boolean).join('/').slice(0, 180);
  const key = (folder ? folder + '/' : '') + id + '.' + ext;

  if (storage.isEnabled()) {
    const uploaded = await storage.upload(key, buf, TYPES[ext]);
    try {
      await pool.query(
        'INSERT INTO stored_files(id,storage_key,mime_type,file_size,content,storage_provider,sha256) VALUES($1,$2,$3,$4,$5,$6,$7)',
        [id, key, TYPES[ext], buf.length, null, 'supabase', uploaded.sha256]
      );
    } catch (error) {
      await storage.remove(key).catch(cleanupError => console.error('Supabase Storage upload cleanup failed:', cleanupError.message));
      throw error;
    }
  } else {
    await pool.query(
      'INSERT INTO stored_files(id,storage_key,mime_type,file_size,content) VALUES($1,$2,$3,$4,$5)',
      [id, key, TYPES[ext], buf.length, buf]
    );
  }
  return 'stored_files:' + id + '.' + ext;
}

const MESSAGING_MAX = 10 * 1024 * 1024;
const MESSAGING_TYPES = {
  'application/pdf': 'pdf',
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/gif': 'gif',
  'image/webp': 'webp',
  'text/plain': 'txt',
  'application/msword': 'doc',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'docx',
  'application/vnd.ms-excel': 'xls',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': 'xlsx',
  'audio/webm': 'webm',
  'audio/ogg': 'ogg',
  'audio/mp4': 'm4a'
};

async function saveBuffer(dir, buffer, mimeType, maxSize = MESSAGING_MAX) {
  if (!Buffer.isBuffer(buffer) || !buffer.length || buffer.length > maxSize) {
    throw new HttpError(413, 'Fichier vide ou trop volumineux (10 Mo maximum).');
  }
  const ext = MESSAGING_TYPES[String(mimeType || '').toLowerCase()];
  if (!ext) throw new HttpError(415, 'Format de pièce jointe non autorisé.');
  const id = crypto.randomUUID();
  const folder = String(dir).replace(/[^a-zA-Z0-9/_-]/g, '').split('/').filter(Boolean).join('/').slice(0, 180);
  const key = (folder ? folder + '/' : '') + id + '.' + ext;
  if (storage.isEnabled()) {
    const uploaded = await storage.upload(key, buffer, mimeType);
    try {
      await pool.query(
        'INSERT INTO stored_files(id,storage_key,mime_type,file_size,content,storage_provider,sha256) VALUES($1,$2,$3,$4,$5,$6,$7)',
        [id, key, mimeType, buffer.length, null, 'supabase', uploaded.sha256]
      );
    } catch (error) {
      await storage.remove(key).catch(cleanupError => console.error('Supabase Storage upload cleanup failed:', cleanupError.message));
      throw error;
    }
  } else {
    await pool.query(
      'INSERT INTO stored_files(id,storage_key,mime_type,file_size,content) VALUES($1,$2,$3,$4,$5)',
      [id, key, mimeType, buffer.length, buffer]
    );
  }
  return 'stored_files:' + id + '.' + ext;
}

async function read(rel) {
  const id = idOf(rel);
  if (id) {
    if (storage.isConfigured()) {
      const { rows } = await pool.query(
        'SELECT content,storage_key,storage_provider,file_size,sha256 FROM stored_files WHERE id=$1', [id]
      );
      const row = rows[0];
      if (!row) return null;
      if (row.storage_provider === 'supabase') {
        const bytes = await storage.download(row.storage_key);
        if (row.file_size != null && bytes.length !== Number(row.file_size)) {
          throw new Error('Intégrité du fichier Storage invalide (taille différente).');
        }
        if (row.sha256 && storage.sha256(bytes) !== row.sha256) {
          throw new Error('Intégrité du fichier Storage invalide (SHA-256 différent).');
        }
        return bytes;
      }
      return row.content ? Buffer.from(row.content) : null;
    }
    const { rows } = await pool.query('SELECT content FROM stored_files WHERE id=$1', [id]);
    return rows[0]?.content ? Buffer.from(rows[0].content) : null;
  }
  const p = legacyPath(rel);
  try { return p ? fs.readFileSync(p) : null; } catch { return null; }
}

// Objet distant non supprimé : repris plus tard par la file de suppression (migration 144).
async function queueDeletion(id, key) {
  await pool.query(
    'INSERT INTO storage_deletion_outbox(file_id,storage_key,bucket_name,project_url) VALUES($1,$2,$3,$4) ON CONFLICT (file_id) DO NOTHING',
    [id, key, String(process.env.SUPABASE_STORAGE_BUCKET || ''), new URL(process.env.SUPABASE_URL).origin]
  );
}

async function remove(rel) {
  const id = idOf(rel);
  if (id) {
    if (storage.isConfigured()) {
      const { rows } = await pool.query(
        'SELECT storage_key,storage_provider FROM stored_files WHERE id=$1', [id]
      );
      const row = rows[0];
      await pool.query('DELETE FROM stored_files WHERE id=$1', [id]);
      if (row?.storage_provider === 'supabase') {
        try { await storage.remove(row.storage_key); }
        catch (error) {
          console.error('Supabase Storage cleanup failed:', error.message);
          await queueDeletion(id, row.storage_key).catch(e => console.error('Supabase Storage cleanup not queued:', e.message));
        }
      }
      return;
    }
    await pool.query('DELETE FROM stored_files WHERE id=$1', [id]);
    return;
  }
  const p = legacyPath(rel);
  if (p) try { fs.rmSync(p, { force: true }); } catch {}
}

async function typeOf(rel) {
  const id = idOf(rel);
  if (id) {
    const { rows } = await pool.query('SELECT mime_type FROM stored_files WHERE id=$1', [id]);
    return rows[0]?.mime_type || 'application/octet-stream';
  }
  return TYPES[path.extname(String(rel || '')).slice(1).toLowerCase()] || 'application/octet-stream';
}

module.exports = { save, saveBuffer, read, remove, typeOf };
