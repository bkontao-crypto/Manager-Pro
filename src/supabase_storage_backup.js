'use strict';
// Export local d'objets Supabase Storage privés vers un dossier de sauvegarde.
// Ne lit aucune clé depuis un fichier et n'expose jamais les identifiants dans le manifeste.
const fs = require('fs');
const path = require('path');
const storage = require('./supabase_storage');

const DEFAULT_MAX_OBJECTS = 100000;
const DEFAULT_MAX_TOTAL_BYTES = 10 * 1024 * 1024 * 1024;

function safeRelativeKey(key, prefix) {
  if (typeof key !== 'string' || !key || key.startsWith('/') || key.includes('\\') || /[\u0000-\u001f]/.test(key)) {
    throw new Error('Clé Storage invalide pendant l’export.');
  }
  const parts = key.split('/');
  if (parts.some(part => !part || part === '.' || part === '..')) throw new Error('Clé Storage invalide pendant l’export.');
  const cleanPrefix = prefix ? prefix + '/' : '';
  if (cleanPrefix && !key.startsWith(cleanPrefix)) throw new Error('Objet Storage hors du préfixe autorisé.');
  const relative = cleanPrefix ? key.slice(cleanPrefix.length) : key;
  if (!relative || relative.split('/').some(part => !part || part === '.' || part === '..')) {
    throw new Error('Chemin relatif Storage invalide.');
  }
  return relative;
}

/**
 * Vérifie que le manifeste exporté représente exactement les objets Supabase
 * déclarés dans stored_files. Détecte les références manquantes, les objets
 * orphelins dans le périmètre exporté et les métadonnées divergentes.
 */
function verifyDatabaseInventory(manifest, rows) {
  if (!manifest || typeof manifest.prefix !== 'string' || !Array.isArray(manifest.objects) || !Array.isArray(rows)) {
    throw new Error('Manifeste ou inventaire PostgreSQL Storage invalide.');
  }
  if (manifest.object_count !== manifest.objects.length) {
    throw new Error('Nombre d’objets du manifeste Storage incohérent.');
  }
  const byKey = new Map();
  for (const item of manifest.objects) {
    if (!item || typeof item.key !== 'string' || !Number.isInteger(item.size) || item.size < 0 ||
        !/^[a-f0-9]{64}$/i.test(String(item.sha256 || ''))) {
      throw new Error('Métadonnées invalides dans le manifeste Storage.');
    }
    safeRelativeKey(item.key, '');
    if (byKey.has(item.key)) throw new Error('Doublon de clé dans le manifeste Storage.');
    byKey.set(item.key, item);
  }
  const seen = new Set();
  for (const row of rows) {
    const relative = safeRelativeKey(String(row.storage_key || ''), manifest.prefix);
    if (seen.has(relative)) throw new Error('Clé Storage dupliquée dans stored_files.');
    seen.add(relative);
    const item = byKey.get(relative);
    if (!item) throw new Error('Fichier stored_files absent du manifeste Storage : ' + relative + '.');
    if (Number(row.file_size) !== item.size) throw new Error('Taille PostgreSQL/manifeste incohérente pour ' + relative + '.');
    if (String(row.sha256 || '').toLowerCase() !== String(item.sha256).toLowerCase()) {
      throw new Error('SHA-256 PostgreSQL/manifeste incohérent pour ' + relative + '.');
    }
  }
  if (seen.size !== byKey.size) {
    const orphan = [...byKey.keys()].find(key => !seen.has(key));
    throw new Error('Objet Supabase sans ligne stored_files dans le périmètre exporté : ' + orphan + '.');
  }
  return { stored_files: rows.length, storage_objects: manifest.objects.length };
}

async function exportObjects(destination, options = {}) {
  const prefix = options.prefix ? String(options.prefix) : '';
  const maxObjects = Math.max(1, Math.min(DEFAULT_MAX_OBJECTS, Number(options.maxObjects) || DEFAULT_MAX_OBJECTS));
  const maxTotalBytes = Math.max(1, Math.min(DEFAULT_MAX_TOTAL_BYTES, Number(options.maxTotalBytes) || DEFAULT_MAX_TOTAL_BYTES));
  const listObjects = options.listObjects || storage.listObjects;
  const download = options.download || storage.download;
  const target = path.resolve(destination || '');
  if (!destination || target === path.parse(target).root) throw new Error('Dossier de destination Storage invalide.');
  if (fs.existsSync(target)) throw new Error('Le dossier de destination Storage doit être nouveau et inexistant.');
  fs.mkdirSync(target, { recursive: false });

  let completed = false;
  try {
    const objects = await listObjects(prefix, { maxObjects });
    if (!Array.isArray(objects) || objects.length > maxObjects) throw new Error('Inventaire Storage invalide ou trop volumineux.');
    const seen = new Set();
    const manifestObjects = [];
    let totalBytes = 0;

    for (const item of objects) {
      const relative = safeRelativeKey(item && item.name, prefix);
      if (seen.has(relative)) throw new Error('Doublon de clé Storage dans l’inventaire.');
      seen.add(relative);
      const output = path.resolve(target, ...relative.split('/'));
      if (!output.startsWith(target + path.sep)) throw new Error('Chemin de sortie Storage hors destination.');
      const bytes = Buffer.from(await download(item.name));
      const listedSize = Number(item.size);
      if (!Number.isFinite(listedSize) || listedSize < 0 || bytes.length !== listedSize) {
        throw new Error('Taille téléchargée différente ou invalide dans l’inventaire pour ' + relative + '.');
      }
      totalBytes += bytes.length;
      if (totalBytes > maxTotalBytes) throw new Error('Export Storage dépassant la limite totale autorisée.');
      fs.mkdirSync(path.dirname(output), { recursive: true });
      fs.writeFileSync(output, bytes, { flag: 'wx', mode: 0o600 });
      manifestObjects.push({
        key: relative.split(path.sep).join('/'),
        size: bytes.length,
        content_type: item.content_type || null,
        sha256: storage.sha256(bytes),
        updated_at: item.updated_at || null
      });
    }

    manifestObjects.sort((a, b) => a.key.localeCompare(b.key));
    const manifest = {
      format: 'manager-pro-supabase-storage-backup',
      version: 1,
      created_at: new Date().toISOString(),
      prefix,
      object_count: manifestObjects.length,
      total_bytes: totalBytes,
      objects: manifestObjects
    };
    fs.writeFileSync(path.join(target, 'MANIFEST.storage.json'), JSON.stringify(manifest, null, 2) + '\n', { flag: 'wx', mode: 0o600 });
    completed = true;
    return { destination: target, object_count: manifest.object_count, total_bytes: totalBytes, manifest };
  } finally {
    if (!completed) fs.rmSync(target, { recursive: true, force: true });
  }
}

module.exports = { exportObjects, safeRelativeKey, verifyDatabaseInventory };
