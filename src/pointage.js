// Gestion des présences : pointage de l'employé (manuel ou QR code), saisie du gérant, réglages, QR code de la station.
// La présence automatique (ventes, quarts) est faite par la base : voir migrations/135_pointage_presences.sql.
const express = require('express');
const crypto = require('crypto');
const { z } = require('zod');
const { pool, tx, HttpError, wrap, body, need, audit } = require('./core');
const { sendSystemAlert } = require('./messaging');
const { encode, toSvg } = require('./qr_encoder');
const r = express.Router();

const STATUSES = ['present', 'absent', 'retard', 'conge', 'maladie', 'mission', 'repos', 'autre'];
const NO_HOURS = ['absent', 'conge', 'maladie', 'repos'];   // statuts sans heure d'arrivée ni de départ
const WINDOW_MS = 60000;   // durée d'un QR code dynamique (l'ancien reste accepté une fenêtre de plus)
const ymd = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const hm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
const today = () => new Date().toISOString().slice(0, 10);   // GMT = heure du Mali
const canSee = need('hr.attendance.view', 'hr.view', 'hr.manage');
const canConfig = need('hr.attendance.manage', 'hr.manage');
const NO_POINTING = ['ADMIN', 'GERANT'];   // ces rôles gèrent les présences mais ne pointent pas
const has = (req, ...codes) => codes.some(c => req.user.perms.has(c));

const moduleOn = wrap(async (req, res, next) => {
  const { rows: [m] } = await pool.query('SELECT pointage_module_actif($1) AS on', [req.sid]);
  if (!m.on) throw new HttpError(403, 'Module RH « attendance » désactivé dans les paramètres.');
  next();
});
const config = async (db, sid) => (await db.query('SELECT pointage_config($1) AS c', [sid])).rows[0].c;

// ---------------------------------------------------------------- QR code de la station
async function qrVersion(db, sid) {
  const { rows: [s] } = await db.query("SELECT value FROM settings WHERE station_id=$1 AND key='attendance_qr'", [sid]);
  return Number(s?.value?.version) || 1;
}
const sign = (sid, version, win) => crypto.createHmac('sha256', String(process.env.JWT_SECRET))
  .update(`pointage:${sid}:${version}:${win}`).digest('base64url').slice(0, 22);
const qrText = (sid, version, win) => `MPPT.${sid}.${version}.${win}.${sign(sid, version, win)}`;

async function checkCode(db, sid, code, cfg) {
  const m = /^MPPT\.(\d+)\.(\d+)\.(\d+)\.([A-Za-z0-9_-]{22})$/.exec(String(code || '').trim());
  if (!m) throw new HttpError(400, 'Ce QR code n’est pas un QR code de présence.');
  const [, s, v, w, sig] = m;
  if (Number(s) !== Number(sid)) throw new HttpError(400, 'Ce QR code appartient à une autre station.');
  const expected = sign(sid, v, w);
  if (!crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected)) || Number(v) !== await qrVersion(db, sid))
    throw new HttpError(400, 'QR code périmé : demandez le nouveau à votre gérant.');
  const now = Math.floor(Date.now() / WINDOW_MS);
  const fresh = cfg.qr_dynamic ? (Number(w) === now || Number(w) === now - 1) : Number(w) === 0;
  if (!fresh) throw new HttpError(400, 'QR code expiré : scannez le code affiché en ce moment.');
}

r.get('/hr/v2/pointage/qr', canConfig, moduleOn, wrap(async (req, res) => {
  const cfg = await config(pool, req.sid);
  const now = Date.now(), win = cfg.qr_dynamic ? Math.floor(now / WINDOW_MS) : 0;
  const text = qrText(req.sid, await qrVersion(pool, req.sid), win);
  res.set('Cache-Control', 'no-store').json({ svg: toSvg(encode(text, { ecl: 'M' })), dynamic: !!cfg.qr_dynamic,
    expires_in: cfg.qr_dynamic ? Math.ceil(((win + 1) * WINDOW_MS - now) / 1000) : null });
}));

r.post('/hr/v2/pointage/qr/renew', canConfig, moduleOn, wrap(async (req, res) => {
  const version = await qrVersion(pool, req.sid) + 1;
  await pool.query(`INSERT INTO settings(station_id, key, value) VALUES ($1,'attendance_qr',$2::jsonb)
    ON CONFLICT (station_id, key) DO UPDATE SET value = EXCLUDED.value`, [req.sid, JSON.stringify({ version })]);
  await audit(pool, req, 'rh', 'Nouveau QR code de présence', 'settings', null, null, { version });
  res.json({ ok: true });
}));

// ---------------------------------------------------------------- Réglages
const configSchema = z.object({
  employee_pointing: z.boolean(), mode: z.enum(['manuel', 'qr']), qr_dynamic: z.boolean(),
  auto_sales: z.boolean(), auto_shift: z.boolean(),
  start_time: z.union([hm, z.literal('')]), tolerance: z.number().int().min(0).max(240)
});
r.get('/hr/v2/pointage/config', canSee, moduleOn, wrap(async (req, res) => res.json(await config(pool, req.sid))));
r.put('/hr/v2/pointage/config', canConfig, moduleOn, body(configSchema), wrap(async (req, res) => {
  const prev = await config(pool, req.sid);
  await pool.query(`INSERT INTO settings(station_id, key, value) VALUES ($1,'attendance_config',$2::jsonb)
    ON CONFLICT (station_id, key) DO UPDATE SET value = EXCLUDED.value`, [req.sid, JSON.stringify(req.body)]);
  await audit(pool, req, 'rh', 'Réglages de présence', 'settings', null, prev, req.body);
  res.json({ ok: true });
}));

// ---------------------------------------------------------------- Pointage par l'employé (son propre compte)
const myEmployee = async (db, req, lock = '') => (await db.query(
  `SELECT id, user_id, first_name, last_name, status FROM employees WHERE user_id=$1 AND station_id=$2 AND deleted_at IS NULL ${lock}`,
  [req.user.id, req.sid])).rows[0];
// Présence en cours : arrivée encore ouverte depuis moins de 12 h (service de nuit), sinon celle du jour.
const myRecord = async (db, empId) => (await db.query(
  `SELECT id, status, time_in, time_out, late_minutes, source, to_char(work_date,'YYYY-MM-DD') AS work_date FROM hr_attendance
    WHERE employee_id=$1 AND ((time_out IS NULL AND time_in > now() - interval '12 hours') OR work_date=$2::date)
    ORDER BY (time_out IS NULL AND time_in IS NOT NULL) DESC, work_date DESC LIMIT 1`, [empId, today()])).rows[0] || null;

// Arrivée dont le départ reste à saisir (7 jours au plus) : départ vide, ou noté automatiquement à la déconnexion.
const myOpenRecord = async (db, empId) => (await db.query(
  `SELECT id, status, time_in, time_out, to_char(work_date,'YYYY-MM-DD') AS work_date FROM hr_attendance
    WHERE employee_id=$1 AND status IN ('present','retard') AND time_in > now() - interval '7 days'
      AND (time_out IS NULL OR time_out_source = 'deconnexion')
    ORDER BY time_in DESC LIMIT 1`, [empId])).rows[0] || null;

function state(rec) {
  const auto = rec && (rec.source === 'vente' || rec.source === 'quart');
  const worked = !rec || rec.status === 'present' || rec.status === 'retard';
  return {
    can_arrive: !rec || (auto && !rec.time_out),   // un vrai pointage peut remplacer une présence automatique
    locked: !!(rec && !worked)
  };
}

r.get('/hr/v2/me/pointage', wrap(async (req, res) => {
  if (NO_POINTING.includes(req.user.role)) return res.json({ enabled: false });
  const [cfg, emp, m] = await Promise.all([config(pool, req.sid), myEmployee(pool, req),
    pool.query('SELECT pointage_module_actif($1) AS on', [req.sid])]);
  if (!emp || emp.status !== 'actif' || !m.rows[0].on || !cfg.employee_pointing) return res.json({ enabled: false, linked: !!emp });
  const [rec, open] = await Promise.all([myRecord(pool, emp.id), myOpenRecord(pool, emp.id)]);
  res.json({ enabled: true, linked: true, mode: cfg.mode, record: rec, ...state(rec), can_depart: !!open, departure: open });
}));

r.post('/hr/v2/me/pointage', moduleOn, body(z.object({
  action: z.enum(['arrivee', 'depart']), code: z.string().max(200).optional(),
  date: ymd.optional(), time: hm.optional()   // départ : saisis par l'employé, sans scan
})), wrap(async (req, res) => {
  if (NO_POINTING.includes(req.user.role)) throw new HttpError(403, 'L’administrateur et le gérant ne pointent pas.');
  const out = await tx(async c => {
    const emp = await myEmployee(c, req, 'FOR UPDATE');   // verrou : deux clics ne créent pas deux pointages
    if (!emp) throw new HttpError(409, 'Votre compte n’est pas rattaché à une fiche employé. Demandez à votre gérant de faire le lien.');
    if (emp.status !== 'actif') throw new HttpError(403, 'Fiche employé inactive ou suspendue.');
    const cfg = await config(c, req.sid);
    if (!cfg.employee_pointing) throw new HttpError(403, 'Le pointage par les employés est désactivé dans cette station.');
    if (cfg.mode === 'qr' && req.body.action === 'arrivee') {
      if (!req.body.code) throw new HttpError(400, 'Scannez le QR code de présence de la station.');
      await checkCode(c, req.sid, req.body.code, cfg);
    }
    if (req.body.action === 'depart') {
      const { date, time } = req.body;
      if (!date || !time) throw new HttpError(400, 'Indiquez la date et l’heure de votre descente.');
      const open = await myOpenRecord(c, emp.id);
      if (!open) throw new HttpError(409, 'Aucune arrivée en attente de départ : pointez d’abord votre arrivée.');
      const out = new Date(`${date}T${time}:00Z`);   // GMT = heure du Mali
      const tin = new Date(open.time_in); tin.setUTCSeconds(0, 0);
      if (isNaN(out) || out < tin) throw new HttpError(400, 'La descente ne peut pas précéder votre arrivée.');
      if (out > Date.now() + 60000) throw new HttpError(400, 'La descente ne peut pas être dans le futur.');
      if (out - tin > 86400000) throw new HttpError(400, 'Plus de 24 h après l’arrivée : demandez à votre gérant de corriger.');
      await c.query("UPDATE hr_attendance SET time_out=GREATEST($2::timestamptz, time_in), time_out_source='manuel_employe', updated_at=now() WHERE id=$1", [open.id, out]);
      await audit(c, req, 'rh', 'Pointage de départ', 'hr_attendance', open.id, { time_out: open.time_out }, { source: 'manuel_employe', date, time });
      return { id: open.id, emp, late: 0 };
    }
    const rec = await myRecord(c, emp.id), st = state(rec), source = cfg.mode === 'qr' ? 'qr' : 'manuel_employe';
    if (st.locked) throw new HttpError(409, `Votre gérant a déjà enregistré « ${rec.status} » aujourd’hui. Adressez-vous à lui.`);
    if (!st.can_arrive) throw new HttpError(409, 'Votre arrivée est déjà enregistrée.');
    // Heure d'arrivée : la plus ancienne entre maintenant et la première activité automatique.
    const { rows: [t] } = await c.query(
      `SELECT at, pointage_retard($1,$2,day,at) AS late, to_char(day,'YYYY-MM-DD') AS day FROM (
         SELECT LEAST(now(), COALESCE($3::timestamptz, now())) AS at, COALESCE($4::date, $5::date) AS day) x`,
      [req.sid, emp.id, rec?.time_in || null, rec?.work_date || null, today()]);
    const status = t.late > 0 ? 'retard' : 'present';
    const { rows: [x] } = await c.query(
      `INSERT INTO hr_attendance(station_id, employee_id, work_date, status, time_in, late_minutes, source, created_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
       ON CONFLICT (employee_id, work_date) DO UPDATE SET status=EXCLUDED.status, time_in=EXCLUDED.time_in,
         late_minutes=EXCLUDED.late_minutes, source=EXCLUDED.source, notes=NULL, updated_at=now()
       RETURNING id`,
      [req.sid, emp.id, t.day, status, t.at, t.late, source, req.user.id]);
    await audit(c, req, 'rh', `Pointage d'arrivée ${status}`, 'hr_attendance', x.id, null, { source, late: t.late });
    return { id: x.id, emp, late: t.late, day: t.day };
  });
  if (out.late > 0) await alertAbsence(req, out.emp, 'retard', out.day, out.late, out.id);
  res.json({ ok: true, late_minutes: out.late });
}));

async function alertAbsence(req, employee, status, day, late, id) {
  try {
    if (!req.user.client_id) return;
    await sendSystemAlert({
      clientId: req.user.client_id, actorUserId: req.user.id, employeeUserId: employee.user_id || null,
      kind: status === 'absent' ? 'absence' : 'late_arrival',
      body: `${status === 'absent' ? 'Absence' : `Retard de ${late || 0} minute(s)`} : ${employee.first_name} ${employee.last_name}, date ${day}`,
      refTable: 'hr_attendance', refId: id, stationId: req.sid, metricValue: Number(late || 0), metricUnit: 'minutes'
    });
  } catch (e) { console.warn('[alertes] Présence enregistrée mais non notifiée:', e.message); }
}

// ---------------------------------------------------------------- Gestion par le gérant
r.get('/hr/v2/pointage/day', canSee, moduleOn, wrap(async (req, res) => {
  const day = ymd.safeParse(req.query.date).success ? req.query.date : today();
  const { rows } = await pool.query(
    `SELECT e.id AS employee_id, TRIM(e.first_name || ' ' || e.last_name) AS employee, e.position,
            a.id, a.status, a.time_in, a.time_out, a.late_minutes, a.notes, a.source, a.correction_reason
       FROM employees e LEFT JOIN hr_attendance a ON a.employee_id = e.id AND a.work_date = $2::date
      WHERE e.station_id = $1 AND (a.id IS NOT NULL OR (e.deleted_at IS NULL AND e.status = 'actif'))
      ORDER BY e.last_name, e.first_name`, [req.sid, day]);
  res.json({ date: day, rows });
}));

// Liste détaillée entre deux dates (les présences enregistrées seulement).
const RANGE_MAX = 2000;
r.get('/hr/v2/pointage/list', canSee, moduleOn, wrap(async (req, res) => {
  const to = ymd.safeParse(req.query.to).success ? req.query.to : today();
  const from = ymd.safeParse(req.query.from).success ? req.query.from : to;
  if (from > to) throw new HttpError(400, 'La date « Du » doit précéder la date « Au ».');
  const { rows } = await pool.query(
    `SELECT e.id AS employee_id, TRIM(e.first_name || ' ' || e.last_name) AS employee, e.position, to_char(a.work_date,'YYYY-MM-DD') AS work_date,
            a.id, a.status, a.time_in, a.time_out, a.late_minutes, a.notes, a.source, a.correction_reason
       FROM hr_attendance a JOIN employees e ON e.id = a.employee_id
      WHERE a.station_id = $1 AND a.work_date BETWEEN $2::date AND $3::date
      ORDER BY a.work_date DESC, e.last_name, e.first_name LIMIT ${RANGE_MAX + 1}`, [req.sid, from, to]);
  res.json({ from, to, truncated: rows.length > RANGE_MAX, rows: rows.slice(0, RANGE_MAX) });
}));

r.get('/hr/v2/pointage/summary', canSee, moduleOn, wrap(async (req, res) => {
  const to = ymd.safeParse(req.query.to).success ? req.query.to : today();
  const from = ymd.safeParse(req.query.from).success ? req.query.from : to.slice(0, 8) + '01';
  const { rows } = await pool.query(
    `SELECT TRIM(e.first_name || ' ' || e.last_name) AS employee,
            COUNT(*) FILTER (WHERE a.status IN ('present','retard','mission'))::int AS presences,
            COUNT(*) FILTER (WHERE a.status='retard')::int AS retards,
            COALESCE(SUM(a.late_minutes),0)::int AS minutes_retard,
            COUNT(*) FILTER (WHERE a.status='absent')::int AS absences,
            COUNT(*) FILTER (WHERE a.status IN ('conge','maladie','repos','autre'))::int AS autres,
            ROUND(COALESCE(SUM(EXTRACT(EPOCH FROM (a.time_out - a.time_in))) / 3600, 0), 1) AS heures
       FROM hr_attendance a JOIN employees e ON e.id = a.employee_id
      WHERE a.station_id=$1 AND a.work_date BETWEEN $2::date AND $3::date
      GROUP BY e.id ORDER BY e.last_name, e.first_name`, [req.sid, from, to]);
  res.json({ from, to, rows });
}));

r.post('/hr/v2/pointage/mark', moduleOn, body(z.object({
  employee_id: z.number().int().positive(), work_date: ymd, status: z.enum(STATUSES),
  time_in: hm.nullable().optional(), time_out: hm.nullable().optional(),
  late_minutes: z.number().int().min(0).max(1440).optional(),
  notes: z.string().max(500).nullable().optional(), reason: z.string().trim().max(400).optional()
})), wrap(async (req, res) => {
  const b = req.body;
  if (!has(req, 'hr.attendance.manage', 'hr.attendance.correct', 'hr.manage')) throw new HttpError(403, 'Permission refusée : hr.attendance.manage');
  if (b.work_date > today() && !['conge', 'repos', 'mission'].includes(b.status))
    throw new HttpError(400, 'Date future : seuls un congé, un repos ou une mission peuvent être saisis.');
  const out = await tx(async c => {
    const { rows: [emp] } = await c.query('SELECT id, user_id, first_name, last_name FROM employees WHERE id=$1 AND station_id=$2 FOR UPDATE', [b.employee_id, req.sid]);
    if (!emp) throw new HttpError(404, 'Employé introuvable dans cette station.');
    const { rows: [old] } = await c.query('SELECT * FROM hr_attendance WHERE employee_id=$1 AND work_date=$2::date FOR UPDATE', [emp.id, b.work_date]);
    if (old) {
      if (!has(req, 'hr.attendance.correct', 'hr.manage')) throw new HttpError(403, 'Permission refusée : hr.attendance.correct');
      if (!b.reason || b.reason.length < 3) throw new HttpError(400, 'Une présence existe déjà : indiquez le motif de la correction (3 caractères minimum).');
    } else if (!has(req, 'hr.attendance.manage', 'hr.manage')) throw new HttpError(403, 'Permission refusée : hr.attendance.manage');
    const hours = !NO_HOURS.includes(b.status);
    const stamp = t => (t ? new Date(`${b.work_date}T${t}:00Z`) : null);
    // Champ absent = on garde l'ancienne valeur ; champ vide (null) = on efface.
    const tin = !hours ? null : b.time_in === undefined ? old?.time_in || null : stamp(b.time_in);
    let tout = !hours ? null : b.time_out === undefined ? old?.time_out || null : stamp(b.time_out);
    if (tin && tout && tout < tin) tout = new Date(tout.getTime() + 86400000);   // départ après minuit
    const late = b.status !== 'retard' ? 0 : b.late_minutes ?? old?.late_minutes ?? 0;
    const notes = b.notes === undefined ? old?.notes || null : b.notes || null;
    const { rows: [x] } = old
      ? await c.query(`UPDATE hr_attendance SET status=$2, time_in=$3, time_out=$4, late_minutes=$5, notes=$6, source='manuel_gerant', time_out_source=NULL,
           corrected_by=$7, correction_reason=$8, previous_values=$9::jsonb, updated_at=now() WHERE id=$1 RETURNING id`,
        [old.id, b.status, tin, tout, late, notes, req.user.id, b.reason,
          JSON.stringify({ status: old.status, time_in: old.time_in, time_out: old.time_out, late_minutes: old.late_minutes, source: old.source })])
      : await c.query(`INSERT INTO hr_attendance(station_id, employee_id, work_date, status, time_in, time_out, late_minutes, notes, source, created_by)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,'manuel_gerant',$9) RETURNING id`,
        [req.sid, emp.id, b.work_date, b.status, tin, tout, late, notes, req.user.id]);
    await audit(c, req, 'rh', old ? `Correction présence ${x.id} : ${b.reason}` : `Présence ${b.work_date} ${b.status}`, 'hr_attendance', x.id,
      old ? { status: old.status } : null, b);
    return { id: x.id, emp, changed: old?.status !== b.status, late };
  });
  if (out.changed && ['absent', 'retard'].includes(b.status)) await alertAbsence(req, out.emp, b.status, b.work_date, out.late, out.id);
  res.json({ ok: true, id: out.id });
}));

module.exports = r;
