# À propos de La Hotte Noire

**La Hotte Noire** est un jeu d'infiltration 3D de Noël développé par **Geoffroy Streit** (alias **Hylst**).

## Le jeu

Ce soir de Nuit Sainte, la hotte est noire et les cheminées sont grandes ouvertes. Le joueur incarne un rôdeur encapuchonné qui s'introduit dans trois maisons successives : le Chalet du Bûcheron, la Demeure Bourgeoise et le Manoir du Gouverneur. Objectif : remplacer tous les cadeaux sous les sapins par des blocs de charbon, saboter le lait et les biscuits du Père Noël pour décrocher le titre de Saboteur Gourmet, rester discret pour mériter le Fantôme Absolu, puis remonter par la cheminée.

Chaque maison est un décor 3D vu de dessus avec des pièces, des meubles, des interrupteurs, des prises de sapin et des cachettes sous les tables, les lits ou derrière les canapés. Les lumières se calculent par raycasting : éteindre une pièce ou débrancher le sapin réduit l'exposition du personnage, tandis que les gardiens (le père, l'enfant insomniaque) patrouillent avec un cône de vision et réagissent au bruit. Un chien flaire dans un rayon autour de son panier. Trois gadgets aident à passer : le Charbon pour faire diversion, la Bombe de suie pour couper les cônes de vision pendant huit secondes et le Nonos somnifère pour endormir un chien vingt secondes.

Le jeu se joue au clavier et à la souris, ou au doigt sur mobile et tablette : un joystick virtuel déplace le rôdeur, six boutons de 44 px remplacent le clavier et un doigt sur la scène vise puis relâche pour lancer un gadget. Trois difficultés des gardiens (Apprenti, Rôdeur, Fantôme) se choisissent au menu ; la difficulté, la sourdine, l'état du guide de première nuit et les meilleurs rangs sont conservés dans la sauvegarde locale versionnée `hotte-noire-v2`, migrée depuis `hotte-noire-best-v1`. Un guide contextuel en trois étapes accompagne le premier lancement, le HUD affiche un conseil de discrétion, la posture, la suspicion des gardiens et le bruit, les objectifs expliquent le rang visé et les gadgets sélectionnés sont décrits avec leur quantité. Le bilan met en avant l'action principale et le raccourci R rejoue immédiatement l'acte.

## Le créateur

- Développeur d'applications, ancien graphiste et compositeur
- Adepte de rétrocomputing et de démoscène
- Créateur de la plateforme [Hylst.Games](https://games.hylst.fr/)

## Stack technique

- React 19, TypeScript 5.9 et Three.js 0.187
- Vite 7 avec `vite-plugin-singlefile` et minification Terser
- Polices Cinzel et Cormorant Garamond servies localement (SIL Open Font License)
- Graphismes 3D et effets 100 % procéduraux, sans image externe
- Audio 100 % Web Audio API : nappe, battements de cœur adaptatifs, bruitages
- Le jeu est installable comme PWA et se relance hors ligne apres une premiere visite.
- Tests Vitest et Playwright, audit axe-core, CI GitHub Actions

## Transparence

Création : Geoffroy Streit (Hylst), avec l'aide d'une IA. Graphismes 3D générés par IA, sons synthétisés en Web Audio.

## Contact

- Email : geoffroy.streit@ik.me
- Site : [games.hylst.fr](https://games.hylst.fr/)

Le panneau Réglages du menu et de la pause règle les volumes Musique et Effets séparément et la qualité graphique (Auto, Basse ou Haute) ; la progression, les réglages et les rangs restent dans la sauvegarde locale `hotte-noire-v2`.
