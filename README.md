# La Hotte Noire

**L'Ombre de la Nuit Sainte : infiltration 3D de Noël, trois maisons et des cadeaux à remplacer par du charbon.**

Joue sur : [games.hylst.fr/hotte-noire/](https://games.hylst.fr/hotte-noire/)

Glissez-vous dans l'ombre, éteignez les lumières, cachez-vous sous une table, remplacez chaque cadeau par du charbon et remontez par la cheminée. Au clavier, à la souris ou au doigt.

## Comment jouer

- Choisissez une difficulté des gardiens (Apprenti, Rôdeur ou Fantôme) puis l'un des trois actes : Le Chalet du Bûcheron, La Demeure Bourgeoise ou Le Manoir du Gouverneur.
- Chaque acte demande de saboter tous les cadeaux (3, 5 puis 7 selon l'acte) puis de rejoindre la cheminée.
- Les objectifs secondaires sont le Saboteur Gourmet (saboter le lait et les biscuits) et le Fantôme Absolu (terminer sans aucune alerte).
- Éteignez les lampes avec E près d'un interrupteur ou débranchez le sapin pour réduire votre exposition.
- Accroupissez-vous avec C ou Ctrl pour vous cacher sous une table, un lit ou derrière un canapé, et pour faire moins de bruit.
- Maintenez E sur un cadeau ou sur le lait et les biscuits pour les saboter.
- Lancez un gadget en maintenant le clic gauche pour viser puis en relâchant : Charbon (bruit de diversion), Bombe de suie (coupe les cônes de vision 8 s) ou Nonos somnifère (endort un chien 20 s).
- Si un gardien vous repère, une alerte rouge de 10 secondes démarre : sprintez vers la cheminée pour fuir, ou terminez la mission si tous les cadeaux sont sabotés.
- Le rang final (S, A ou B) dépend du Saboteur Gourmet et du Fantôme Absolu ; la difficulté, la sourdine et les meilleurs rangs par acte sont conservés dans `hotte-noire-v2` (migration depuis `hotte-noire-best-v1`).
- Le bouton Réglages (menu ou pause) règle les volumes Musique et Effets séparément et la qualité graphique Auto, Basse ou Haute ; tout est conservé dans `hotte-noire-v2`.

## Contrôles

| Action | Clavier et souris | Tactile |
| --- | --- | --- |
| Se déplacer | ZQSD, WASD ou flèches | Joystick virtuel |
| Courir | Maintenir Maj | Bouton Courir |
| S'accroupir ou se cacher | C ou Ctrl | Bouton Accroupi |
| Interagir, éteindre, saboter | E (maintenir pour les cadeaux et la collation) | Bouton Agir |
| Choisir un gadget | Molette, 1, 2, 3 ou clic sur les emplacements | Boutons 1 à 3 |
| Viser et lancer | Maintenir le clic gauche, viser, relâcher | Toucher la scène pour viser, relâcher pour lancer |
| Pause | P ou Échap | Bouton Pause |
| Difficulté des gardiens | Menu : Apprenti, Rôdeur, Fantôme | Boutons tactiles de 44 px |
| Couper le son | Bouton son | Bouton son |

## Structure

```
hotte-noire-game-development/
├── index.html               # Page unique, SEO complet et polices locales
├── package.json
├── vite.config.ts           # base /hotte-noire/, single-file et Terser
├── playwright.config.ts
├── vitest.config.mts
├── public/
│   ├── favicon.png
│   ├── apple-touch-icon.png
│   ├── icon.webp
│   ├── og-image.png
│   └── fonts/               # Cinzel et Cormorant Garamond, licences OFL
├── scripts/
│   └── validate-levels.ts   # Diagnostic des niveaux et de la navigation
├── src/
│   ├── App.tsx
│   ├── main.tsx
│   ├── index.css
│   └── game/
│       ├── GameEngine.ts
│       ├── UIManager.ts
│       ├── storage.ts       # Sauvegarde v2 (difficulté, sourdine, rangs) et migration v1
│       ├── Input.ts
│       ├── Player.ts
│       ├── Enemy.ts
│       ├── StealthAndLightEngine.ts
│       ├── World.ts
│       ├── LevelBuilder.ts
│       ├── PathfindingGrid.ts
│       ├── VisionConeMesh.ts
│       ├── AudioSynthesizer.ts
│       ├── models.ts
│       ├── furnitureModels.ts
│       ├── geometry.ts
│       ├── levels.ts
│       ├── raycast2d.ts
│       ├── textures.ts
│       ├── types.ts
│       ├── pure.test.ts
│       └── storage.test.ts
├── e2e/                     # Tests Playwright et axe-core
└── .github/workflows/ci.yml
```

## PWA et hors ligne

- `public/manifest.webmanifest` : nom, icones 192, 512 et maskable, mode autonome.
- `scripts/build-sw.mjs` : genere `dist/sw.js` apres le build avec un cache versionne par hash du contenu.
- Le service worker precache le jeu complet ; apres une premiere visite en ligne, le jeu se relance hors ligne.
- `src/pwa.ts` enregistre le service worker en production, sans bloquer le demarrage.

## Développement

```bash
npm ci
npm run dev        # serveur Vite local
npm run typecheck
npm test           # Vitest
npm run build      # build single-file dans dist/
npx playwright test  # nécessite Chromium (npx playwright install chromium)
```
