'use strict';
// Restauration non destructive : ne remplace jamais un objet existant différent.
// Les transferts interrompus peuvent être repris vers le même préfixe.
const fs = require('fs');
const path = require('path');
const storage = require('./supabase_storage');
const { safeRelativeKey } = require('./supabase_storage_backup');

function readManifest(sourceDir) {
  const root = path.resolve(sourceDir || '');
  if (!sourceDir || !fs.existsSync(root) || fs.lstatSync(root).isSymbolicLink() || !fs.statSync(root).isDirectory()) {
    throw new Error('Dossier source de restauration introuvable.');
  }
  const manifestPath = path.join(root, 'MANIFEST.storage.json');
  let manifest;
  try { manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8')); }
  catch (_) { throw new Error('Manifeste Storage absent ou JSON invalide.'); }
  if (!manifest || manifest.format !== 'manager-pro-supabase-storage-backup' || manifest.version !== 1 ||
      !Array.isArray(manifest.objects) || !Number.isInteger(manifest.object_count) ||
      manifest.object_count !== manifest.objects.length || typeof manifest.prefix !== 'string' ||
      (manifest.prefix && (manifest.prefix.startsWith('/') || manifest.prefix.endsWith('/') || manifest.prefix.includes('//')))) {
    throw new Error('Format de manifeste Storage non pris en charge.');
  }
  return { root, manifest };
}

function collectFiles(root, current = root, result = []) {
  for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
    const full = path.join(current, entry.name);
    const stat = fs.lstatSync(full);
    if (stat.isSymbolicLink()) throw new Error('Lien symbolique interdit dans la sauvegarde Storage.');
    if (stat.isDirectory()) collectFiles(root, full, result);
    else if (stat.isFile()) {
      const relative = path.relative(root, full).split(path.sep).join('/');
      if (relative !== 'MANIFEST.storage.json') result.push(relative);
    } else throw new Error('Fichier spécial interdit dans la sauvegarde Storage.');
  }
  return result;
}

function readVerifiedObject(root, item) {
  const relative = safeRelativeKey(item.key, '');
  const parts = relative.split('/');
  let current = root;
  for (let i = 0; i < parts.length; i += 1) {
    current = path.join(current, parts[i]);
    const stat = fs.lstatSync(current);
    if (stat.isSymbolicLink() || (i < parts.length - 1 ? !stat.isDirectory() : !stat.isFile())) {
      throw new Error('Type de chemin invalide dans la sauvegarde Storage : ' + relative);
    }
  }
  const bytes = fs.readFileSync(current);
  if (!Number.isInteger(item.size) || item.size < 0 || bytes.length !== item.size ||
      !/^[a-f0-9]{64}$/.test(item.sha256) || storage.sha256(bytes) !== item.sha256) {
    throw new Error('Taille ou SHA-256 invalide pour ' + relative + '.');
  }
  return bytes;
}

function validateManifest(manifest) {
  let total = 0;
  const seen = new Set();
  for (const item of manifest.objects) {
    if (!item || typeof item.key !== 'string') throw new Error('Entrée invalide dans le manifeste Storage.');
    safeRelativeKey(item.key, '');
    if (seen.has(item.key)) throw new Error('Doublon dans le manifeste Storage.');
    seen.add(item.key);
    if (!Number.isInteger(item.size) || item.size < 0 || !/^[a-f0-9]{64}$/.test(item.sha256) ||
        (item.content_type != null && (typeof item.content_type !== 'string' || item.content_type.length > 255 || /[\\u0000-\\u001f]/.test(item.content_type)))) {
      throw new Error('Métadonnées de manifeste Storage invalides.');
    }
    total += item.size;
  }
  if (!Number.isInteger(manifest.total_bytes) || manifest.total_bytes < 0 || total !== manifest.total_bytes) {
    throw new Error('Total d’octets incohérent dans le manifeste Storage.');
  }
  return seen;
}

async function restoreObjects(sourceDir, options = {}) {
  const { root, manifest } = readManifest(sourceDir);
  const targetPrefix = String(options.targetPrefix || '');
  if (!targetPrefix) throw new Error('Un préfixe de destination explicite est obligatoire.');
  if (targetPrefix.startsWith('/') || targetPrefix.endsWith('/') || targetPrefix.includes('//')) {
    throw new Error('Préfixe de restauration invalide.');
  }
  storage.cleanObjectPath(targetPrefix);
  if (manifest.prefix && (targetPrefix === manifest.prefix || targetPrefix.startsWith(manifest.prefix + '/') || manifest.prefix.startsWith(targetPrefix + '/'))) {
    throw new Error('Le préfixe de restauration doit être distinct et non imbriqué avec la source.');
  }
  const maxObjects = Math.max(1, Math.min(100000, Number(options.maxObjects) || 100000));
  const maxTotalBytes = Math.max(1, Math.min(10 * 1024 * 1024 * 1024, Number(options.maxTotalBytes) || 10 * 1024 * 1024 * 1024));
  if (manifest.objects.length > maxObjects || manifest.total_bytes > maxTotalBytes) {
    throw new Error('Manifeste Storage dépassant les limites autorisées.');
  }
  const expected = validateManifest(manifest);
  const diskFiles = collectFiles(root).sort();
  const manifestFiles = [...expected].sort();
  if (JSON.stringify(diskFiles) !== JSON.stringify(manifestFiles)) {
    throw new Error('Le contenu du dossier ne correspond pas exactement au manifeste Storage.');
  }

  const listObjects = options.listObjects || storage.listObjects;
  const download = options.download || storage.download;
  const upload = options.upload || storage.upload;
  const existing = await listObjects(targetPrefix, { maxObjects });
  if (!Array.isArray(existing) || existing.length > maxObjects) throw new Error('Inventaire de destination Storage invalide.');
  const existingByRelative = new Map();
  for (const item of existing) {
    const relative = safeRelativeKey(item.name, targetPrefix);
    if (existingByRelative.has(relative)) throw new Error('Doublon dans le préfixe de restauration.');
    existingByRelative.set(relative, item);
  }
  for (const relative of existingByRelative.keys()) {
    if (!expected.has(relative)) throw new Error('Objet supplémentaire déjà présent dans le préfixe de restauration : ' + relative);
  }

  let restored = 0;
  let skipped = 0;
  for (const item of manifest.objects) {
    const bytes = readVerifiedObject(root, item);
    const targetKey = targetPrefix + '/' + item.key;
    if (existingByRelative.has(item.key)) {
      const current = Buffer.from(await download(targetKey));
      if (current.length !== item.size || storage.sha256(current) !== item.sha256) {
        throw new Error('Conflit : un objet de destination existe avec un contenu différent (' + item.key + ').');
      }
      skipped += 1;
      continue;
    }
    const result = await upload(targetKey, bytes, item.content_type || 'application/octet-stream');
    if (!result || result.size !== item.size || result.sha256 !== item.sha256) {
      throw new Error('Résultat d’upload non conforme pour ' + item.key + '.');
    }
    const verified = Buffer.from(await download(targetKey));
    if (verified.length !== item.size || storage.sha256(verified) !== item.sha256) {
      throw new Error('Vérification après restauration échouée pour ' + item.key + '.');
    }
    restored += 1;
  }

  const finalInventory = await listObjects(targetPrefix, { maxObjects });
  if (!Array.isArray(finalInventory) || finalInventory.length !== manifest.objects.length) {
    throw new Error('Nombre d’objets restaurés différent du manifeste.');
  }
  const finalByKey = new Map(finalInventory.map(item => [safeRelativeKey(item.name, targetPrefix), Number(item.size)]));
  for (const item of manifest.objects) {
    if (finalByKey.get(item.key) !== item.size) throw new Error('Inventaire final différent du manifeste pour ' + item.key + '.');
  }
  return { object_count: finalInventory.length, restored, skipped, total_bytes: manifest.total_bytes, target_prefix: targetPrefix };
}

module.exports = { restoreObjects, readManifest, validateManifest };
