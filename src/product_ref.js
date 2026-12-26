// Identifiant produit : attribué automatiquement à partir du numéro interne (Prd-012).
const productRef = id => 'Prd-' + String(id).padStart(3, '0');
module.exports = { productRef };
// Même règle en SQL, pour les produits sans référence enregistrée (alias de table « p »).
const PRODUCT_REF_SQL = "COALESCE(NULLIF(p.sku,''), 'Prd-' || lpad(p.id::text, GREATEST(3, length(p.id::text)), '0'))";
module.exports.PRODUCT_REF_SQL = PRODUCT_REF_SQL;
