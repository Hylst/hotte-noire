# Changelog de La Hotte Noire

## 1.5.0 (30/12/2026)

- Guide contextuel de première nuit en trois étapes (rester discret, saboter les cadeaux, filer par la cheminée) avec bouton Passer le tutoriel, fin automatique à la victoire et champ `tutorialDone` migré dans `hotte-noire-v2` (les anciennes sauvegardes avec un rang déjà acquis n'affichent plus le guide).
- Feedback de discrétion enrichi : conseil lisible sous l'œil selon l'exposition, posture affichée (Debout, Accroupi, Course bruyante, Caché), jauge de suspicion des gardiens avec état textuel, compteur de bruit libellé.
- Objectifs lisibles : ligne d'objectif claire, bonnes conditions Gourmet et Fantôme Absolu, rang visé expliqué (S, A ou B) et consigne de sortie « Rejoignez la cheminée (E) ! ».
- Ergonomie des gadgets : description du gadget sélectionné au-dessus des emplacements (Charbon, Bombe de suie, Nonos somnifère), quantité et état épuisé, libellés accessibles complets, sélection impossible d'un gadget épuisé avec message, passage automatique au gadget suivant quand le dernier est lancé.
- Relance immédiate : bouton principal mis en avant au bilan, focus automatique sur l'action principale, raccourci R pour rejouer l'acte, Entrée pour valider.
- Tests : 35 tests Vitest et 20 E2E Playwright dont guide, migration, discrétion, objectifs, gadgets, relance et mobile 320 x 568, 390 x 844 et 844 x 390 avec axe-core.

## 1.4.1 (24/12/2026)

- HUD tactile : boutons son et pause de la partie (`.btn-i`) portés à 44 x 44 px sur mobile et pointeur grossier.
- Test E2E mobile étendu aux cibles `#u-mute` et `#u-pause` du bandeau supérieur.

## 1.4.0 (24/12/2026)

- PWA installable et hors ligne : manifeste, icones 192, 512 et maskable, service worker genere au build qui precache le HTML, les icones, les polices et les ressources locales du jeu ; cache versionne par hash et purge des anciens caches a l'activation.
- Zones sures `env(safe-area-inset-*)` et unites dynamiques sur joystick, six boutons tactiles, gadgets et HUD, liberation des entrees tactiles sur `pointercancel`.
- Tests : 29 tests Vitest dont 4 sur le manifeste et le service worker, 11 E2E Playwright dont un rechargement hors ligne et une matrice 360 x 640, 412 x 915, 768 x 1024, 844 x 390 et 915 x 412 plus bureau 1280 x 720 et 1920 x 1080 ; build environ 914 Ko (245 Ko gzip).


## 1.3.0 (23/12/2026)

- Volumes Musique et Effets séparés et persistés dans `hotte-noire-v2` (migration tolérante conservée), sourdine inchangée ; bus Musique et Effets dédiés.
- Audio enrichi : nappe grave tenue en accord mineur et grelots lointains discrets s'ajoutent à la boîte à musique et à l'ambiance de feu.
- Qualité graphique Auto, Basse ou Haute persistée et appliquée aussitôt (pixel ratio plafonné, ombres, densité de brume) ; Auto choisit Basse en économie de données ou sur appareil modeste.
- Panneau Réglages nommé au menu et dans la pause, curseurs et boutons de 44 px, boutons qualité `aria-pressed`, fermable avec Échap ; 25 tests Vitest et 8 parcours Playwright avec axe-core.

## 1.2.0 (23/12/2026)

- Difficultés des gardiens : Apprenti, Rôdeur et Fantôme au menu dans un groupe nommé avec trois boutons de 44 px et `aria-pressed` ; portée de vision, vitesse de suspicion, rayon d'odorat du chien et délai d'alerte ajustés.
- Sauvegarde locale versionnée `hotte-noire-v2` : difficulté, sourdine et meilleurs rangs par acte ; migration tolérante depuis `hotte-noire-best-v1` ; un stockage abîmé des deux clés retombe sur les valeurs par défaut.
- E2E d'un acte I terminé par les commandes réelles de sabotage (maintien E) et de sortie (E à la cheminée), sans appeler `finish()` ; gardiens neutralisés et positions posées par l'API de debug.
- 20 tests Vitest et 7 parcours Playwright avec axe-core ; `check-touch` et `check-save-resilience` étendus (boutons de difficulté, `hotte-noire-v2` et legacy).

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
