// La sauvegarde est copiée dans un bucket privé distinct ; un échec de copie est signalé (node test/sauvegarde-copie-static.js)
const http = require('http'), fs = require('fs'), os = require('os'), path = require('path');
let fails = 0;
const ok = (c, m) => { if (!c) fails++; console.log((c ? '  ✔ ' : '  ✖ ') + m); };
const got = [], removed = [];
let isPublic = false;
const srv = http.createServer((req, res) => {
  const chunks = [];
  req.on('data', c => chunks.push(c)).on('end', () => {
    const send = v => { res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify(v)); };
    if (req.url.startsWith('/storage/v1/bucket/')) return send({ public: isPublic });
    if (req.url.startsWith('/storage/v1/object/list/')) return send([{ id: '1', name: 'smp-2020-01-01T00-00-00-000Z.sql.gz', metadata: { size: 1 } }]);
    if (req.method === 'DELETE') { removed.push(JSON.parse(Buffer.concat(chunks)).prefixes[0]); return send([]); }
    got.push({ url: req.url, size: Buffer.concat(chunks).length }); send({});
  });
});
srv.listen(0, async () => {
  const file = path.join(os.tmpdir(), 'smp-essai-copie.sql.gz');
  fs.writeFileSync(file, Buffer.alloc(200, 1));
  Object.assign(process.env, { SUPABASE_URL: 'http://127.0.0.1:' + srv.address().port, SUPABASE_SERVICE_ROLE_KEY: 'essai', SUPABASE_STORAGE_BUCKET: 'fichiers', BACKUP_ENCRYPTION_KEY: '' });
  const { copyOffsite } = require('../src/backup');
  delete process.env.SUPABASE_BACKUP_BUCKET;
  ok((await copyOffsite('smp-2027-01-01T00-00-00-000Z.sql.gz', file)).copied === false, 'sans bucket dédié : aucune copie');
  process.env.SUPABASE_BACKUP_BUCKET = 'fichiers';
  ok((await copyOffsite('smp-2027-01-01T00-00-00-000Z.sql.gz', file)).copied === false && !got.length, 'bucket des fichiers refusé');
  process.env.SUPABASE_BACKUP_BUCKET = 'sauvegardes';
  const r = await copyOffsite('smp-2027-01-01T00-00-00-000Z.sql.gz', file);
  ok(r.copied && got[0]?.url === '/storage/v1/object/sauvegardes/smp-2027-01-01T00-00-00-000Z.sql.gz' && got[0].size === 200, 'copie envoyée dans le bucket dédié');
  ok(removed.length === 1 && removed[0].startsWith('smp-2020'), 'ancienne copie supprimée');
  process.env.BACKUP_ENCRYPTION_KEY = 'cle-d-essai-assez-longue-123456';
  const enc = await copyOffsite('smp-2027-01-02T00-00-00-000Z.sql.gz', file);
  ok(enc.copied && enc.key.endsWith('.enc'), 'copie chiffrée quand une clé est définie');
  isPublic = true;
  ok((await copyOffsite('smp-2027-01-03T00-00-00-000Z.sql.gz', file)).copied === false, 'bucket public refusé');
  fs.rmSync(file, { force: true }); srv.close();
  process.exit(fails ? 1 : 0);
});
