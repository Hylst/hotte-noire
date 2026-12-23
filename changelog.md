# Changelog de La Hotte Noire

## 1.1.0 (23/12/2026)

- Commandes tactiles : joystick de déplacement à gauche, six boutons de 44 px (gadgets 1 à 3, Courir, Accroupi, Agir), accroupi au tap, visée au doigt sur la scène puis lancer du gadget au relâchement ; le clavier et la souris restent disponibles.
- Le jeu n'est plus une exception clavier/souris : la fiche du portail et `deploy/tactile.json` déclarent le badge Tactile, vérifié par `check-touch`.
- Tests E2E mobiles 390 x 844 du joystick, des boutons et du lancer ; mouvement réduit testé. Documentation source et README alignés.

## 1.0.0 (23/12/2026)

- Intégration du jeu sous le nom original La Hotte Noire, à partir de l'archive `krampus-technical-architecture-document.zip`.
- Base `/hotte-noire/`, SEO complet, icônes locales et image Open Graph 1200 x 630.
- Polices Cinzel et Cormorant Garamond servies localement avec leurs licences OFL ; plus aucune requête Google Fonts.
- Crédits visibles à l'accueil et au bilan : Geoffroy Streit (Hylst), aide d'une IA, graphismes 3D générés par IA.
- Accessibilité : boutons son et pause nommés avec `aria-pressed`, emplacements de gadgets convertis en boutons, logo sur deux lignes sans débordement mobile.
- Robustesse : normalisation des rangs sauvegardés (valeur non tableau ou invalide tolérée), fermeture du contexte audio à la destruction.
- Tests Vitest (géométrie, raycasting, navigation, niveaux, sauvegarde) et Playwright (accueil, partie, pause, son, sauvegarde, fin d'acte, axe-core, mobile 390).
- CI GitHub Actions et documentation source complète. Exception clavier/souris déclarée sur le portail.
