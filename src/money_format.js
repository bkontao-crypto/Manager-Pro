'use strict';
// Ajoute la devise de la station aux MONTANTS des rapports. On décide d'après le libellé
// (colonne, ligne, indicateur) : quantités, litres, nombres et pourcentages restent nus.
const plain = s => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

const NOT_MONEY = /%|\(l\)|\b(qte|quantites?|litres?|nb|nombre|taux|index|points?|jours?|delai|duree|id|matricule|operations|mouvements|articles|employes|salaries|pompes|quarts ouverts|stock (bas|debut|fin|ouverture)|ecarts? de stock|lignes|fidelite)\b|^n°/;
const MONEY = /\b(montants?|total|totaux|prix|p\.?u\.?|couts?|soldes?|debit|credits?|solde [dc]|report [dc]|ca|chiffre d'affaires|paye|reste|dette|avances?|remboursee?s?|encaisse(e|es)?|encaissements?|decaissements?|depenses?|recettes?|marge|resultat|salaires?|salarie|employeur|net|brut|commission|primes?|a payer|du|regle|reglement|engage|valeur|val\.|tva|ttc|ht|taxe|caisse|especes|ventes (produits|carburant|annulees)|carburant|produits|achats|frais|retraits|virements (recus|emis)|entrees|sorties|benefice|charges|limite|objectif|estimation|amort\.|valorise|remises?|collectee|deductible|restant)\b/;
const PLAIN_NUMBER = /^\s*[-+−]?(\d{1,3}([ .  ]\d{3})+|\d+)([,.]\d+)?\s*$/;

const isMoneyLabel = label => { const l = plain(label).trim(); return !NOT_MONEY.test(l) && MONEY.test(l); };
const isAmount = v => (typeof v === 'number' && Number.isFinite(v)) || (typeof v === 'string' && PLAIN_NUMBER.test(v));

// Libellés génériques : la nature de la valeur est donnée par la première cellule de la ligne.
const GENERIC = /^(montant|valeur|montant \/ valeur)$/;

/** Indique, pour la cellule i d'un tableau, si elle porte un montant. */
function isMoneyCell(head, row, i) {
  if (!isAmount(row[i])) return false;
  const h = plain(head[i]).trim();
  const pairs = head.length > 1 && /^(libelle|indicateur|element|poste|description|champ)$/.test(plain(head[0]).trim());
  if (pairs && i > 0 && GENERIC.test(h)) {
    const label = plain(row[0]);
    if (/^(taxe|tva)\b/.test(label)) return true;          // « Taxe (18 %) » est un montant
    return h === 'montant' ? !NOT_MONEY.test(label) : isMoneyLabel(label);
  }
  if (h === 'reste' && head.some(x => /^commande$/.test(plain(x)))) return false;   // reste à livrer : une quantité
  if (h === 'tva') return true;
  return isMoneyLabel(head[i]);
}

module.exports = { isMoneyLabel, isAmount, isMoneyCell };
