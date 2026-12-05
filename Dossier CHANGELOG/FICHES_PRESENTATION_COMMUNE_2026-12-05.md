# Fiches : présentation commune (2026-12-05)
Demande : appliquer la présentation de « Mon profil » à toutes les fiches.
Réalisé : public/ext-profiles.css (client, fournisseur, employé, produit, compte client et administrateur local) : carte d'en-tête, pastilles, actions en grille, onglets en pastilles tous visibles, période, chiffres en 2 colonnes sur téléphone. Fil d'Ariane en double retiré de « Mon profil ». Contenu, données et droits inchangés.
Tests : my-profile (11/11, 8/8), sw-coherence 8/8, detail-pages, product-profile-ui, profile-stats-ui, step57, repo-hygiene : OK. Rendu simulé 390 px clair/sombre et 1200 px sur maquette HTML reproduisant client, compte client et employé.
Non vérifié : fiches réelles sur le site (fournisseur et produit non rendus séparément), npm test.
Retour arrière : git revert -m 1 de la fusion (version précédente edb48ef).
