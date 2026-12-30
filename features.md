# Fonctionnalités de La Hotte Noire

## Version 1.5.0

- ✅ Guide contextuel de première nuit en trois étapes (discrétion, sabotage, cheminée), bouton Passer le tutoriel, fin à la victoire et migration `tutorialDone` dans `hotte-noire-v2`
- ✅ Feedback de discrétion : conseil sous l'œil, posture (Debout, Accroupi, Course bruyante, Caché), jauge de suspicion des gardiens et compteur de bruit libellé
- ✅ Objectifs lisibles : objectif principal et bonus, rang visé expliqué (S, A ou B), consigne de sortie vers la cheminée
- ✅ Ergonomie des gadgets : description du gadget sélectionné, quantités et état épuisé, libellés accessibles, refus d'un gadget vide avec message, bascule automatique au gadget suivant
- ✅ Relance immédiate : focus sur l'action principale du bilan, bouton Rejouer mis en avant, raccourci R et validation par Entrée
- ✅ 35 tests Vitest et 20 E2E Playwright avec axe-core (guide, migration, discrétion, objectifs, gadgets, relance, mobile 320 x 568, 390 x 844 et 844 x 390)

## Version 1.4.1

- ✅ Boutons son et pause du HUD à 44 x 44 px minimum sur mobile et pointeur grossier
- ✅ 29 tests Vitest et 11 E2E Playwright (cibles du HUD vérifiées en 390 x 844)

## Version 1.4.0

- ✅ PWA installable : manifeste, icones 192/512/maskable, service worker avec precache du jeu et hors ligne apres la premiere visite
- ✅ Cache versionne par hash du contenu et purge des anciens caches a l'activation, sans rechargement force
- ✅ Zones sures et unites dynamiques sur joystick, six boutons tactiles, gadgets et HUD, `pointercancel` libere les commandes tactiles
- ✅ 29 tests Vitest et 11 E2E Playwright (hors ligne, matrice mobile et paysage, bureau 1920 x 1080)

## Version 1.3.0

### Intégration Hylst.Games
- ✅ Nom français original, base `/hotte-noire/`, SEO complet et icônes locales
- ✅ Polices Cinzel et Cormorant Garamond servies localement (OFL), aucune requête externe
- ✅ Crédits visibles à l'accueil et au bilan (Geoffroy Streit, aide IA, graphismes 3D générés par IA)
- ✅ Volumes Musique et Effets séparés et persistés, bus audio dédiés, nappe grave et grelots en plus de la boîte à musique
- ✅ Qualité graphique Auto, Basse ou Haute persistée (pixel ratio, ombres, brume), panneau Réglages nommé au menu et en pause, fermable avec Échap
- ✅ Boutons son et pause nommés, emplacements de gadgets en vrais boutons avec `aria-pressed`
- ✅ Difficultés des gardiens : Apprenti, Rôdeur ou Fantôme au menu en trois boutons de 44 px avec `aria-pressed` ; portée de vision, vitesse de suspicion, odorat du chien et délai d'alerte ajustés
- ✅ Sauvegarde locale versionnée `hotte-noire-v2` : difficulté, sourdine et rangs par acte ; migration tolérante depuis `hotte-noire-best-v1` ; un stockage abîmé retombe sur les valeurs par défaut
- ✅ E2E d'un acte I terminé par les commandes réelles de sabotage (maintien E) et de sortie (E à la cheminée), sans appeler `finish()` ; gardiens neutralisés et positions posées par l'API de debug
- ✅ Fermeture propre du contexte audio à la destruction du moteur
- ✅ Commandes tactiles : joystick de déplacement, six boutons de 44 px (gadgets 1 à 3, Courir, Accroupi, Agir), accroupi au tap, visée au doigt sur la scène et lancer du gadget au relâchement ; le clavier et la souris restent disponibles
- ✅ Tests Vitest (géométrie, raycasting, navigation, niveaux, sauvegarde, joystick tactile) et Playwright avec axe-core, dont le parcours mobile 390 x 844 au doigt et le mouvement réduit
- ✅ CI GitHub Actions et badge Tactile sur le portail

### Jeu
- ✅ Trois actes : Le Chalet du Bûcheron, La Demeure Bourgeoise, Le Manoir du Gouverneur
- ✅ Infiltration 3D vue de dessus : pièces, meubles, cachettes, interrupteurs, prises de sapin
- ✅ Trois types de gardiens : père, enfant insomniaque et chien
- ✅ Cônes de vision raycastés, bruit propagé, exposition lumineuse calculée par occlusion
- ✅ Trois gadgets : Charbon, Bombe de suie, Nonos somnifère
- ✅ Objectifs secondaires Saboteur Gourmet et Fantôme Absolu, rangs S, A, B conservés par acte
- ✅ Graphismes 3D procéduraux Three.js et audio Web Audio adaptatif
