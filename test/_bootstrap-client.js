// Aide commune des tests d'intégration : prépare un client de test isolé.
// Contexte : le compte créé par `npm run setup` est un compte de plateforme (is_global) SANS station ;
// il ne peut ni créer d'utilisateurs de station, ni lire les données d'une station (403, voir test/superadmin.js).
// Cette aide crée donc, avec ce compte, un client de test + sa station + son propriétaire (rôle ADMIN local),
// active le module RH sur son contrat, puis connecte le propriétaire.
// Usage : const boot = await require('./_bootstrap-client')(call, { tag: 'rh' });
//         -> { token, sid, clientId, ownerLogin, ownerPass }
// `call(method, path, body, { token, sid })` est la fonction d'appel du test ; elle doit être connectée en tant que compte de plateforme.
module.exports = async function bootstrapClient(call, { tag = 'test', hr = true } = {}) {
  const t = Date.now();
  const ownerLogin = ('own' + tag + (t % 1000000)).replace(/[^a-zA-Z0-9]/g, '');
  const ownerPass = 'OwnerTest#2026x';
  const fail = (step, r) => { throw new Error('Préparation du client de test impossible (' + step + ') : ' + r.s + ' ' + JSON.stringify(r.j)); };

  let r = await call('POST', '/admin/clients', {
    name: 'Client ' + tag + ' ' + t, owner_login: ownerLogin, owner_password: ownerPass
  }, { sid: null });
  if (r.s !== 201 || !r.j?.id || !r.j?.station_id) fail('création du client', r);
  const clientId = r.j.id, stationId = Number(r.j.station_id);

  r = await call('PUT', `/admin/clients/${clientId}/contract`, {
    can_create_station: true, max_stations: 5, can_manage_users: true, max_users: 30,
    features: { can_access_hr: hr, modules: { hr }, can_customize_signature: false }
  }, { sid: null });
  if (r.s !== 200) fail('configuration du contrat', r);

  r = await call('POST', '/auth/login', { login: ownerLogin, password: ownerPass }, { token: null, sid: null });
  if (r.s !== 200 || !r.j?.token) fail('connexion du propriétaire', r);
  return { token: r.j.token, sid: stationId, clientId, ownerLogin, ownerPass };
};
