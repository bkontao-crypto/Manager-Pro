'use strict';
// Excel : modèles, import réel d'un fichier envoyé, exports et aller-retour de la bibliothèque (exceljs avec unzipper / uuid corrigés).
const assert = require('assert');
const ExcelJS = require('exceljs');
const API = process.env.API || 'http://localhost:3999/api';
let A, ko = 0;
const check = (c, m) => { console.log((c ? '  ✔ ' : '  ✖ ') + m); if (!c) ko++; };
async function call(method, path, body, { token = A, sid = null } = {}) {
  const h = { 'Content-Type': 'application/json' }; if (token) h.Authorization = 'Bearer ' + token; if (sid) h['X-Station-Id'] = String(sid);
  const res = await fetch(API + path, { method, headers: h, body: body ? JSON.stringify(body) : undefined });
  const buf = Buffer.from(await res.arrayBuffer()); let j = null; try { j = JSON.parse(buf); } catch {}
  return { s: res.status, j, buf };
}
const open = async buf => { const wb = new ExcelJS.Workbook(); await wb.xlsx.load(buf); return wb; };

(async () => {
  A = (await call('POST', '/auth/login', { login: process.argv[2] || process.env.ADMIN_LOGIN || 'admin', password: process.argv[3] || process.env.ADMIN_PASSWORD || 'MotDePasse123' }, { token: null })).j.token;
  const boot = await require('./_bootstrap-client')(call, { tag: 'xls', hr: true });
  const o = { token: boot.token, sid: boot.sid };

  const rows = { customers: ['particulier', 'Client Excel é', '+22370000001', '', '', '50000', 'test'], suppliers: null, products: ['LUBRIFIANT', 'Huile Excel', 'L', '1000', '1500'] };
  const kinds = (await call('GET', '/imports/kinds', null, o)).j;
  for (const k of kinds) {
    const t = await call('GET', '/imports/template/' + k.key, null, o);
    check(t.s === 200 && (await open(t.buf)).worksheets.length === 1, 'modèle « ' + k.key + ' » téléchargé et relu');
    if (!rows[k.key]) continue;
    const wb = new ExcelJS.Workbook(); const ws = wb.addWorksheet('x');
    ws.addRow(k.columns.map(c => c.label)); ws.addRow(rows[k.key]);
    const file_base64 = Buffer.from(await wb.xlsx.writeBuffer()).toString('base64');
    let r = await call('POST', `/imports/${k.key}/preview`, { file_base64 }, o);
    check(r.s === 200 && r.j.total === 1, 'aperçu d’import « ' + k.key + ' » : 1 ligne lue ' + (r.s === 200 ? '' : JSON.stringify(r.j)));
    r = await call('POST', '/imports/' + k.key, { file_base64 }, o);
    check(r.s === 201 && r.j.ok === 1, 'import réel « ' + k.key + ' » ' + (r.j && r.j.ok === 1 ? '' : JSON.stringify(r.j)));
  }
  let r = await call('POST', '/imports/customers/preview', { file_base64: Buffer.from('ceci n’est pas un fichier Excel').toString('base64') }, o);
  check(r.s === 400 && /\.xlsx/.test(r.j?.error || r.j?.message || ''), 'fichier invalide refusé avec un message clair (' + r.s + ')');

  for (const d of (await call('GET', '/admin/platform/reports')).j) {
    r = await call('GET', `/admin/platform/reports/${d.key}?format=xlsx`);
    check(r.s === 200 && (await open(r.buf)).worksheets.length >= 1, 'export plateforme « ' + d.key + ' »');
  }
  r = await call('POST', '/docs/render-xlsx', { title: 'Essai', sections: [{ type: 'table', title: 'Soldes', head: ['Nom', 'Montant'], rows: [['Traoré', 1500]] }] }, o);
  check(r.s === 200 && (await open(r.buf)).worksheets.length >= 1, 'export d’un document en Excel ' + (r.s === 200 ? '' : r.s + ' ' + JSON.stringify(r.j)));

  // Bibliothèque : mise en forme conditionnelle (seul usage de uuid) et lecture en continu (seul usage d'unzipper).
  const wb = new ExcelJS.Workbook(); const ws = wb.addWorksheet('cf');
  for (let i = 1; i <= 3000; i++) ws.addRow([i, 'ligne ' + i]);
  ws.addConditionalFormatting({ ref: 'A1:A3000', rules: [{ type: 'dataBar', cfvo: [{ type: 'min' }, { type: 'max' }], color: { argb: 'FF0A6B5C' } }] });
  const buf = Buffer.from(await wb.xlsx.writeBuffer());
  check((await open(buf)).worksheets[0].rowCount === 3000, 'aller-retour avec mise en forme conditionnelle (3000 lignes)');
  const file = require('path').join(require('os').tmpdir(), 'smp-excel-test.xlsx');
  require('fs').writeFileSync(file, buf);
  let n = 0;
  for await (const sheet of new ExcelJS.stream.xlsx.WorkbookReader(file, { worksheets: 'emit', sharedStrings: 'cache' })) for await (const row of sheet) n += row.hasValues ? 1 : 0;
  require('fs').unlinkSync(file);
  check(n === 3000, 'lecture en continu : ' + n + ' lignes');

  assert.strictEqual(ko, 0, ko + ' contrôle(s) en échec');
})().catch(e => { console.error(e.message); process.exit(1); });
