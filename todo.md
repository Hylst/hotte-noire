## UX-1 1.5.0 (30/12/2026)

- [x] Guide contextuel de première nuit en trois étapes, bouton Passer, fin à la victoire et migration `tutorialDone` dans `hotte-noire-v2`.
- [x] Feedback de discrétion : conseil sous l'œil, posture, jauge de suspicion des gardiens et compteur de bruit libellé.
- [x] Objectifs lisibles : objectif, bonus, rang visé expliqué et consigne de sortie vers la cheminée.
- [x] Ergonomie des gadgets : description du gadget sélectionné, quantités et état épuisé, libellés accessibles, refus d'un gadget vide avec message, bascule automatique.
- [x] Relance immédiate : focus sur l'action principale, bouton Rejouer mis en avant, raccourci R et validation par Entrée.
- [x] 35 tests Vitest, 20 E2E Playwright, axe-core sur mobile 320 x 568, 390 x 844 et 844 x 390.
- [ ] Validation sur smartphone Android reel (installation PWA, mode avion, rotation, tactile).

## PWA et confort mobile 1.4.0 (24/12/2026)

- [x] Manifeste PWA, icones 192/512/maskable et metadonnees iOS/Android.
- [x] Service worker genere au build, precache du jeu, cache versionne et purge des anciens caches.
- [x] Test Playwright du rechargement hors ligne et matrice mobile, paysage et bureau.
- [x] Zones sures et unites dynamiques sur joystick, six boutons tactiles, gadgets et HUD, liberation sur `pointercancel`.
- [ ] Validation sur smartphone Android reel (installation PWA, mode avion, rotation, tactile).

# TODO de La Hotte Noire

## Correctif tactile 1.4.1 (24/12/2026)

- [x] Boutons `.btn-i` du HUD (son, pause) portés à 44 x 44 px sur mobile et pointeur grossier.
- [x] Test E2E mobile des cibles `#u-mute` et `#u-pause`.
- [ ] Validation sur smartphone Android reel (installation PWA, mode avion, rotation, tactile).


## Intégration 1.3.0 (23/12/2026)

- [x] Volumes Musique et Effets séparés persistés dans `hotte-noire-v2`, bus audio dédiés, nappe grave et grelots ajoutés à la boîte à musique.
- [x] Qualité graphique Auto, Basse ou Haute persistée (pixel ratio, ombres, brume), Auto Basse si économie de données ou appareil modeste.
- [x] Panneau Réglages nommé au menu et en pause, 44 px, fermable avec Échap, testé avec axe-core ; 25 tests Vitest et 8 E2E Playwright.

## Intégration 1.2.0 (23/12/2026)

- [x] Difficultés Apprenti, Rôdeur et Fantôme au menu (trois boutons de 44 px, `aria-pressed`), portée de vision, suspicion, odorat du chien et délai d'alerte ajustés.
- [x] Sauvegarde versionnée `hotte-noire-v2` (difficulté, sourdine, rangs), migration depuis `hotte-noire-best-v1`, tolérance aux données abîmées.
- [x] E2E d'un acte I terminé par les commandes E de sabotage et de sortie, sans `finish()` ; 20 tests Vitest et 7 E2E Playwright.
- [x] `check-touch` et `check-save-resilience` étendus.

## Intégration 1.1.0 (23/12/2026)

- [x] Commandes tactiles : joystick, six boutons de 44 px, accroupi, visée et lancer au doigt.
- [x] Test E2E mobile 390 x 844 du joystick, des boutons, de l'accroupi et du lancer ; mouvement réduit testé.
- [x] Badge Tactile et `deploy/tactile.json` alignés (fin de l'exception clavier/souris).

## Intégration 1.0.0 (23/12/2026)

- [x] Renommage en La Hotte Noire, base `/hotte-noire/`, SEO complet et crédits visibles.
- [x] Remplacement des Google Fonts par Cinzel et Cormorant Garamond locales avec licences OFL.
- [x] Boutons son et pause nommés, emplacements de gadgets en boutons accessibles.
- [x] Sauvegarde des rangs normalisée contre les données abîmées ou non tableau.
- [x] Fermeture du contexte audio dans `dispose()`.
- [x] Tests Vitest (géométrie, raycasting, navigation, niveaux, sauvegarde) et Playwright avec axe-core.
- [x] Build single-file Terser, icônes, image Open Graph et documentation source.

## Améliorations futures proposées

- [ ] Actes supplémentaires et nouveaux gadgets.
