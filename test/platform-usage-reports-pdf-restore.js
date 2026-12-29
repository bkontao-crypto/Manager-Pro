// Test d'intégration de la sauvegarde/restauration des PDF de rapports plateforme.
// Usage : DATABASE_URL=... API=http://127.0.0.1:3998/api node test/platform-usage-reports-pdf-restore.js <login> <mot_de_passe>
// Réservé à une API locale et une base PostgreSQL jetable nommée *test* ou *ci*.
require('dotenv').config();
const crypto = require('crypto');
const zlib = require('zlib');
const { Pool } = require('pg');
const BASE = process.env.API || 'http://127.0.0.1:3998/api';
const [login, password] = process.argv.slice(2);
if (!login || !password || !process.env.DATABASE_URL) {
  console.error('Usage: DATABASE_URL=... node test/platform-usage-reports-pdf-restore.js <login> <mot_de_passe>');
  process.exit(2);
}
if (!/^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?\//.test(BASE)) {
  console.error('REFUS DE SÉCURITÉ : API locale uniquement.'); process.exit(2);
}
const db = new URL(process.env.DATABASE_URL);
const dbName = decodeURIComponent(db.pathname.replace(/^\//, ''));
if (!['localhost','127.0.0.1','::1'].includes(db.hostname.replace(/^\[|\]$/g,'')) ||
    !/(^|[_-])(test|ci)([_-]|$)/i.test(dbName)) {
  console.error('REFUS DE SÉCURITÉ : base PostgreSQL locale dédiée test/ci requise.'); process.exit(2);
}
const pool = new Pool({ connectionString: process.env.DATABASE_URL });
let token;
const assert = (condition, message) => {
  if (!condition) throw new Error('ÉCHEC : ' + message);
  console.log('  ✔ ' + message);
};
async function api(method, route, { body, raw, contentType, passwordHeader=false } = {}) {
  const headers = {};
  if (token) headers.Authorization = 'Bearer ' + token;
  if (contentType || body !== undefined) headers['Content-Type'] = contentType || 'application/json';
  if (passwordHeader) headers['x-superadmin-password'] = password;
  const response = await fetch(BASE + route, {
    method, headers, body: raw || (body === undefined ? undefined : JSON.stringify(body))
  });
  return { response, json: await response.clone().json().catch(() => null) };
}
(async () => {
  console.log('=== Sauvegarde/restauration PDF usage_reports ===');
  const loginResult = await api('POST','/auth/login',{body:{login,password}});
  assert(loginResult.response.status === 200 && loginResult.json?.token, 'connexion Super Admin locale (HTTP ' + loginResult.response.status + (loginResult.json?.error ? ' : ' + loginResult.json.error : '') + ')');
  token = loginResult.json.token;

  const pdf = Buffer.from('%PDF-1.4\nManager PRO isolated usage report test\n%%EOF\n', 'utf8');
  const expectedHash = crypto.createHash('sha256').update(pdf).digest('hex');
  const inserted = await pool.query(
    'INSERT INTO public.usage_reports(label,days,pdf,emailed_to) VALUES ($1,$2,$3,$4) RETURNING id',
    ['CI PDF restore ' + Date.now(), 7, pdf, 'ci-test@example.invalid']
  );
  const reportId = inserted.rows[0].id;
  const settingKey = 'ci_pdf_restore_json_scalar_' + Date.now();
  const settingValue = 'Station Manager PRO — valeur JSON texte à restaurer';
  const nullSettingKey = 'ci_pdf_restore_json_null_' + Date.now();
  await pool.query('INSERT INTO public.app_settings(key,value) VALUES ($1,$2::jsonb)', [settingKey, JSON.stringify(settingValue)]);
  await pool.query("INSERT INTO public.app_settings(key,value) VALUES ($1,'null'::jsonb)", [nullSettingKey]);
  let archiveName;
  try {
    const backup = await api('POST','/admin/maintenance/platform-backups',{body:{superadmin_password:password}});
    assert(backup.response.status === 200 && backup.json?.name, 'création de la sauvegarde logique plateforme');
    archiveName = backup.json.name;

    const download = await api('GET','/admin/maintenance/platform-backups/' + encodeURIComponent(archiveName));
    const archiveBytes = Buffer.from(await download.response.arrayBuffer());
    assert(download.response.status === 200 && archiveBytes.length > 50, 'téléchargement de l’archive plateforme');
    const payload = JSON.parse(zlib.gunzipSync(archiveBytes).toString('utf8'));
    const archived = (payload.tables?.usage_reports?.rows || []).find(row => String(row.id) === String(reportId));
    assert(!!archived, 'le rapport PDF est présent dans l’archive');
    const archivedPdf = archived.pdf?.type === 'Buffer' && Array.isArray(archived.pdf.data)
      ? Buffer.from(archived.pdf.data)
      : (archived.pdf?.type === 'BufferBase64' ? Buffer.from(archived.pdf.data,'base64') : null);
    assert(!!archivedPdf && crypto.createHash('sha256').update(archivedPdf).digest('hex') === expectedHash,
      'les octets PDF de l’archive correspondent au SHA-256 source');

    const clientsBefore = await pool.query('SELECT count(*)::int AS n FROM public.clients');
    await pool.query('DELETE FROM public.usage_reports WHERE id=$1',[reportId]);
    await pool.query('DELETE FROM public.app_settings WHERE key=$1',[settingKey]);
    await pool.query('DELETE FROM public.app_settings WHERE key=$1',[nullSettingKey]);
    const restore = await api('POST','/admin/maintenance/platform-restore',{
      raw:archiveBytes, contentType:'application/gzip', passwordHeader:true
    });
    assert(restore.response.status === 200 && restore.json?.ok, 'restauration de l’archive plateforme');
    const restored = await pool.query('SELECT pdf FROM public.usage_reports WHERE id=$1',[reportId]);
    assert(restored.rowCount === 1, 'le rapport est réinséré en base');
    const actualHash = crypto.createHash('sha256').update(restored.rows[0].pdf).digest('hex');
    assert(actualHash === expectedHash, 'le BYTEA restauré correspond exactement au SHA-256 original');
    const setting = await pool.query('SELECT value FROM public.app_settings WHERE key=$1',[settingKey]);
    assert(setting.rowCount === 1 && setting.rows[0].value === settingValue, 'une valeur JSONB de type chaîne est restaurée sans erreur');
    const nullSetting = await pool.query('SELECT value FROM public.app_settings WHERE key=$1',[nullSettingKey]);
    assert(nullSetting.rowCount === 1 && nullSetting.rows[0].value === null, 'une valeur JSONB null est restaurée sans devenir SQL NULL');
    const clientsAfter = await pool.query('SELECT count(*)::int AS n FROM public.clients');
    assert(clientsAfter.rows[0].n === clientsBefore.rows[0].n, 'aucune donnée client affectée par la restauration plateforme');
    console.log('PDF test restauré : ' + pdf.length + ' octets ; SHA-256 ' + actualHash);
  } finally {
    await pool.query('DELETE FROM public.usage_reports WHERE id=$1',[reportId]).catch(()=>{});
    await pool.query('DELETE FROM public.app_settings WHERE key=$1',[settingKey]).catch(()=>{});
    await pool.query('DELETE FROM public.app_settings WHERE key=$1',[nullSettingKey]).catch(()=>{});
    await pool.end();
  }
})().catch(async error => {
  console.error(error.stack || error);
  await pool.end().catch(()=>{});
  process.exitCode = 1;
});
