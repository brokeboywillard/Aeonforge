# Aeonforge

A god-sim you can also play from the ground. Shape a seeded world, watch creatures live in it, and spend the worship they give you. Or pick a people and take the map from the others.

This repository is a playable vertical slice. The built game is the single file `index.html` at the root, so GitHub Pages (branch `main`, folder `/`) serves it directly. PixiJS 8 loads from the jsDelivr CDN. Everything you see and hear besides that, and the optional Google fonts, is generated in the page.

## Play it on a phone

Open the GitHub Pages URL in Safari or Chrome. Add it to the home screen if you want it full screen.

- **One finger** uses the tool you picked. **Hand** drags the map and a tap inspects whoever or whatever is under it.
- **Two fingers** pan and pinch to zoom. A **double tap** zooms in. The mouse wheel does the same on a computer.
- **Land, Life, Sky, and Divine** open powers. Brushes paint while you drag. **Smite** and **Meteor** ask you to hold so they do not fire by accident.
- The gold bar is **Divine Will**. It returns while mortals worship, and big acts spend it. Fear and faith move when you bless, smite, or ignore a prayer.
- **Conquest** is the other way to play. Tap one of your own, then tap ground to move them or an enemy to strike. Recruit spends food. Ability is your people's power. Fog hides what you have not seen.
- The gear opens pause, save, load, the chronicle, the ledger, and settings. Mute is always on screen. The game pauses and autosaves when you leave the tab.

## Build

```bash
npm install
npm run dev
npm run build
```

`npm run dev` serves the Vite app from `src/` (its own `index.html`, so it does not collide with the published file). `npm run build` and `npm run release` inline the game into one file and copy it to `/index.html`. A `.nojekyll` file is included so Pages does not rewrite the site.

## In this version

- Seeded worlds at three sizes (128, 256, 384) and four shapes (continents, pangaea, archipelago, highlands). Oceans, shallows, beaches, grassland, forest, jungle, savanna, desert, swamp, tundra, taiga, mountains, snow, volcanoes, rivers, and lakes. Fertile soil, wood, stone, iron, gold, mana, ley lines, and relics.
- Painted terrain with hillshade, dithered shores, trees, clouds, shore foam, water sparkle, drifting snow in winter, rain, fire, scorch, ley glow, and window-light at night. The clock runs through day, dusk, night, dawn, and the four seasons.
- A touch camera with pan, pinch, wheel, double-tap zoom, inertia, and follow.
- Living creatures with code-drawn sprites: rabbits, deer, sheep, boar, wolves, bears, cats, fish, birds, villagers, soldiers, ogres, and a dragon. They walk, idle, strike, and die. They eat, flee, breed, inherit a few traits, take names, and can go extinct. Tap one to inspect them.
- God powers: raise, lower, forest, sea, rabbits, deer, wolves, bears, people, rain, bless, inspire, and held smite and meteor. Will, faith, fear, an altar, a shrine, prayers you can grant, refuse, or punish, skyfall trauma, and land that can dry out or green again.
- One mortal village of huts and a farm.
- Species conquest for Humans, Ogres, and Wolves. Move, attack, recruit, one ability each, two rival minds, fog of war, and a win or a loss.
- Three IndexedDB save slots plus an autosave about every two minutes and when the page hides.
- A small synthesized score and effects. Mute stays on screen. Short tutorials, a minimap, a chronicle you can tap to fly the camera, a ledger, and an optional frame-time overlay.

## Not yet

- The other peoples: Arcanists, Sylvari, Deepforged, Swarm, Hollow, and the rest of the wildkin.
- Ages, paths, laws, spellbooks, evolution, and grudges.
- Diplomacy, trade, disease, succession, and civil war.
- A camp that builds itself into a capital, and hierarchical pathfinding.
- A simulation web worker.
- Weather as systems: fog banks, sandstorms, tornadoes, earthquakes, tsunamis, and blizzards. Winter already snows, and rain and lightning already exist.
- Religions, sects, and holy wars.
- Ironman, population graphs, and an achievement gallery.
- Delayed-consequence event cards, building scaffolds, overgrown ruins, named eras, and chronicle filters.

PixiJS 8 draws with WebGL2 or WebGPU. A browser with only WebGL1 cannot run the map.
