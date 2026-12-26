// Identifiant produit : attribué automatiquement à partir du numéro interne (PRD-00012).
const productRef = id => 'PRD-' + String(id).padStart(5, '0');
module.exports = { productRef };
// Même règle en SQL, pour les produits sans référence enregistrée (alias de table « p »).
const PRODUCT_REF_SQL = "COALESCE(NULLIF(p.sku,''), 'PRD-' || lpad(p.id::text, GREATEST(5, length(p.id::text)), '0'))";
module.exports.PRODUCT_REF_SQL = PRODUCT_REF_SQL;
