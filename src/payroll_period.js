'use strict';
// Clôture de paie : un mois clôturé n'accepte plus ni bulletin, ni rectification, ni prime/retenue, ni avance.
// Réouvrir la période (motif obligatoire) pour le modifier.
const { HttpError } = require('./core');

async function assertPeriodOpen(db, stationId, month) {
  const { rows: [p] } = await db.query(
    'SELECT status FROM payroll_periods WHERE station_id = $1 AND month = $2::date', [stationId, month]);
  if (p && p.status === 'cloture') {
    throw new HttpError(409, 'Période de paie clôturée pour ce mois : réouvrez-la avant de la modifier.');
  }
}
module.exports = { assertPeriodOpen };
