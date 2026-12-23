# Fonctionnalités de La Hotte Noire

## Version 1.1.0

### Intégration Hylst.Games
- ✅ Nom français original, base `/hotte-noire/`, SEO complet et icônes locales
- ✅ Polices Cinzel et Cormorant Garamond servies localement (OFL), aucune requête externe
- ✅ Crédits visibles à l'accueil et au bilan (Geoffroy Streit, aide IA, graphismes 3D générés par IA)
- ✅ Boutons son et pause nommés, emplacements de gadgets en vrais boutons avec `aria-pressed`
- ✅ Sauvegarde des rangs normalisée : un stockage abîmé ou d'une autre forme ne bloque jamais le menu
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
