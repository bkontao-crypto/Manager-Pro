// Déconnexion : note le départ des présences encore ouvertes (arrivée de moins de 24 h) du compte.
// Ne bloque jamais la déconnexion. L'employé peut ensuite corriger l'heure depuis « Mon pointage ».
async function departAtLogout(pool, userId) {
  try {
    await pool.query(
      `UPDATE hr_attendance a SET time_out = now(), time_out_source = 'deconnexion', updated_at = now()
         FROM employees e
        WHERE e.id = a.employee_id AND e.user_id = $1 AND e.deleted_at IS NULL AND a.station_id = e.station_id
          AND a.status IN ('present','retard') AND a.time_out IS NULL
          AND a.time_in <= now() AND a.time_in > now() - interval '24 hours'
          AND pointage_module_actif(a.station_id)`, [userId]);
  } catch (e) { console.warn('[pointage] départ à la déconnexion non enregistré :', e.message); }
}
module.exports = { departAtLogout };
