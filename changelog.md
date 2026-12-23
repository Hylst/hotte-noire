# Changelog de La Hotte Noire

## 1.0.0 (23/12/2026)

- Intégration du jeu sous le nom original La Hotte Noire, à partir de l'archive `krampus-technical-architecture-document.zip`.
- Base `/hotte-noire/`, SEO complet, icônes locales et image Open Graph 1200 x 630.
- Polices Cinzel et Cormorant Garamond servies localement avec leurs licences OFL ; plus aucune requête Google Fonts.
- Crédits visibles à l'accueil et au bilan : Geoffroy Streit (Hylst), aide d'une IA, graphismes 3D générés par IA.
- Accessibilité : boutons son et pause nommés avec `aria-pressed`, emplacements de gadgets convertis en boutons, logo sur deux lignes sans débordement mobile.
- Robustesse : normalisation des rangs sauvegardés (valeur non tableau ou invalide tolérée), fermeture du contexte audio à la destruction.
- Tests Vitest (géométrie, raycasting, navigation, niveaux, sauvegarde) et Playwright (accueil, partie, pause, son, sauvegarde, fin d'acte, axe-core, mobile 390).
- CI GitHub Actions et documentation source complète. Exception clavier/souris déclarée sur le portail.
