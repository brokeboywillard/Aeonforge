export const TILE = 16;
export const CHUNK = 32;
export const CAP = 2048;

export const SIZES = [
  { id: 'small', name: 'Small', size: 128, blurb: 'A swift realm' },
  { id: 'medium', name: 'Medium', size: 256, blurb: 'Room for kingdoms' },
  { id: 'large', name: 'Large', size: 384, blurb: 'A vast age' },
];

export const SHAPES = [
  { id: 'continents', name: 'Continents', blurb: 'Seas between lands' },
  { id: 'pangaea', name: 'Pangaea', blurb: 'One great land' },
  { id: 'archipelago', name: 'Archipelago', blurb: 'Chains of islands' },
  { id: 'highlands', name: 'Highlands', blurb: 'Mountains and lakes' },
];

export const RES = {
  FERTILE: 1,
  STONE: 2,
  IRON: 4,
  GOLD: 8,
  MANA: 16,
  RELIC: 32,
  LEY: 64,
};

export const BIOMES = [
  { id: 'ocean', name: 'Deep Ocean', water: true, colors: [[8, 28, 52], [10, 40, 72], [6, 22, 42]] },
  { id: 'shallows', name: 'Shallows', water: true, colors: [[22, 120, 138], [36, 158, 168], [16, 96, 120]] },
  { id: 'beach', name: 'Beach', water: false, colors: [[214, 186, 128], [232, 210, 164], [180, 150, 98]] },
  { id: 'grass', name: 'Grassland', water: false, colors: [[78, 150, 52], [96, 176, 64], [58, 122, 40]] },
  { id: 'forest', name: 'Forest', water: false, colors: [[48, 112, 46], [36, 90, 36], [62, 130, 54]] },
  { id: 'jungle', name: 'Jungle', water: false, colors: [[24, 110, 62], [16, 86, 48], [32, 130, 70]] },
  { id: 'savanna', name: 'Savanna', water: false, colors: [[176, 148, 62], [150, 122, 48], [196, 168, 78]] },
  { id: 'desert', name: 'Desert', water: false, colors: [[214, 164, 78], [186, 136, 62], [230, 190, 110]] },
  { id: 'swamp', name: 'Swamp', water: false, colors: [[52, 96, 64], [40, 74, 54], [68, 112, 74]] },
  { id: 'tundra', name: 'Tundra', water: false, colors: [[168, 180, 164], [186, 196, 184], [140, 156, 142]] },
  { id: 'taiga', name: 'Taiga', water: false, colors: [[78, 118, 78], [64, 98, 68], [96, 132, 92]] },
  { id: 'mountain', name: 'Mountain', water: false, colors: [[112, 104, 98], [78, 72, 68], [148, 140, 132]] },
  { id: 'snow', name: 'Snow Peak', water: false, colors: [[236, 242, 248], [206, 216, 228], [246, 250, 255]] },
  { id: 'volcanic', name: 'Volcanic', water: false, colors: [[58, 40, 38], [90, 48, 40], [40, 28, 28]] },
  { id: 'river', name: 'River', water: true, colors: [[48, 130, 196], [80, 168, 220], [36, 104, 170]] },
  { id: 'lake', name: 'Lake', water: true, colors: [[32, 96, 158], [48, 120, 180], [24, 74, 130]] },
];

export const BIOME_ID = Object.fromEntries(BIOMES.map((b, i) => [b.id, i]));

const quad = (extra) => ({ role: 'quad', land: 'land', diet: 'herb', ...extra });

export const SPECIES = [
  quad({
    id: 'rabbit', name: 'Rabbit', plural: 'Rabbits', diet: 'herb',
    speed: 2.4, hp: 12, atk: 1, lifespan: 8, hunger: 0.045, size: 0.72, pick: 0.7, fear: 7,
    cap: 80, colors: { body: [168, 122, 78], belly: [230, 214, 186], accent: [92, 60, 40] },
    ears: 11, legs: 3, tail: 2, snout: 2, bob: 1.4,
  }),
  quad({
    id: 'deer', name: 'Deer', plural: 'Deer', diet: 'herb',
    speed: 2.7, hp: 22, atk: 2, lifespan: 14, hunger: 0.04, size: 1.05, pick: 0.9, fear: 8,
    cap: 48, colors: { body: [168, 112, 62], belly: [214, 176, 130], accent: [92, 58, 32] },
    ears: 5, legs: 7, tail: 2, snout: 4, antler: true, bob: 0.6,
  }),
  quad({
    id: 'sheep', name: 'Sheep', plural: 'Sheep', diet: 'herb',
    speed: 1.6, hp: 20, atk: 1, lifespan: 12, hunger: 0.05, size: 0.9, pick: 0.85, fear: 6,
    cap: 40, colors: { body: [236, 236, 232], belly: [250, 250, 248], accent: [42, 40, 38] },
    ears: 3, legs: 4, tail: 1, snout: 2, wool: true, bob: 0.4,
  }),
  quad({
    id: 'boar', name: 'Boar', plural: 'Boar', diet: 'omni', eats: ['rabbit'],
    speed: 1.9, hp: 34, atk: 6, lifespan: 12, hunger: 0.05, size: 1, pick: 0.9, fear: 4,
    cap: 28, colors: { body: [92, 62, 48], belly: [140, 96, 74], accent: [48, 32, 28] },
    ears: 3, legs: 4, tail: 1, snout: 5, tusk: true, bob: 0.5,
  }),
  quad({
    id: 'wolf', name: 'Wolf', plural: 'Wolves', diet: 'meat', eats: ['rabbit', 'sheep', 'deer'],
    speed: 2.8, hp: 36, atk: 8, lifespan: 14, hunger: 0.055, size: 1.05, pick: 0.95, fear: 3,
    cap: 22, colors: { body: [120, 124, 132], belly: [186, 186, 190], accent: [48, 52, 64] },
    ears: 5, legs: 5, tail: 6, snout: 6, bob: 0.45,
  }),
  quad({
    id: 'bear', name: 'Bear', plural: 'Bears', diet: 'meat', eats: ['boar', 'deer', 'sheep', 'rabbit'],
    speed: 1.7, hp: 70, atk: 12, lifespan: 22, hunger: 0.06, size: 1.35, pick: 1.15, fear: 2,
    cap: 8, colors: { body: [110, 74, 42], belly: [160, 118, 74], accent: [48, 32, 22] },
    ears: 3, legs: 5, tail: 1, snout: 4, hump: true, bob: 0.35,
  }),
  quad({
    id: 'cat', name: 'Great Cat', plural: 'Great Cats', diet: 'meat', eats: ['rabbit', 'sheep', 'deer'],
    speed: 3, hp: 32, atk: 9, lifespan: 14, hunger: 0.05, size: 1.05, pick: 0.95, fear: 3,
    cap: 10, colors: { body: [196, 140, 62], belly: [230, 200, 140], accent: [72, 44, 24] },
    ears: 4, legs: 5, tail: 8, snout: 3, spots: true, bob: 0.4,
  }),
  {
    id: 'fish', name: 'Fish', plural: 'Fish', role: 'fish', land: 'water', diet: 'none',
    speed: 1.8, hp: 8, atk: 0, lifespan: 6, hunger: 0.01, size: 0.7, pick: 0.6, fear: 0,
    cap: 40, colors: { body: [64, 150, 170], belly: [186, 220, 210], accent: [20, 60, 90] },
  },
  {
    id: 'bird', name: 'Bird', plural: 'Birds', role: 'bird', land: 'any', diet: 'none',
    speed: 3.2, hp: 8, atk: 0, lifespan: 8, hunger: 0.01, size: 0.62, pick: 0.55, fear: 0,
    cap: 30, colors: { body: [70, 110, 170], belly: [230, 210, 140], accent: [240, 160, 50] },
    fly: 14,
  },
  {
    id: 'human', name: 'Villager', plural: 'Villagers', role: 'human', land: 'land', diet: 'omni',
    eats: [], sapient: true, speed: 1.8, hp: 28, atk: 3, lifespan: 62, hunger: 0.035,
    size: 1, pick: 0.8, fear: 6, cap: 36,
    colors: { body: [196, 148, 108], cloth: [70, 96, 150], accent: [48, 36, 28], hair: [72, 48, 32] },
  },
  {
    id: 'soldier', name: 'Spearman', plural: 'Spearmen', role: 'human', land: 'land', diet: 'omni',
    sapient: true, spear: true, speed: 1.9, hp: 40, atk: 7, lifespan: 50, hunger: 0.04,
    size: 1, pick: 0.85, fear: 5, cap: 40,
    colors: { body: [196, 148, 108], cloth: [120, 48, 42], accent: [212, 170, 70], hair: [48, 36, 28] },
  },
  {
    id: 'ogre', name: 'Ogre', plural: 'Ogres', role: 'human', land: 'land', diet: 'meat',
    eats: ['boar', 'deer', 'sheep', 'rabbit', 'wolf'], sapient: true, ogre: true,
    speed: 1.35, hp: 90, atk: 14, lifespan: 48, hunger: 0.09, size: 1.55, pick: 1.2, fear: 2,
    cap: 16, colors: { body: [96, 140, 72], cloth: [92, 62, 40], accent: [210, 196, 140], hair: [48, 42, 32] },
  },
  {
    id: 'dragon', name: 'Dragon', plural: 'Dragons', role: 'dragon', land: 'any', diet: 'meat',
    eats: ['boar', 'deer', 'bear', 'wolf', 'sheep', 'rabbit'], sapient: true,
    speed: 2.2, hp: 180, atk: 22, lifespan: 400, hunger: 0.04, size: 1.8, pick: 1.6, fear: 0,
    cap: 2, fly: 18, colors: { body: [168, 48, 36], belly: [214, 150, 64], accent: [255, 196, 80] },
  },
];

SPECIES.forEach((s, i) => {
  s.index = i;
});

export const SPECIES_BY_ID = Object.fromEntries(SPECIES.map((s) => [s.id, s]));

export const TRAITS = [
  { id: 'brave', name: 'Brave', blurb: 'Stands against predators', flee: -0.85, atk: 1 },
  { id: 'coward', name: 'Coward', blurb: 'Breaks and runs', flee: 0.9, speed: 0.1 },
  { id: 'genius', name: 'Genius', blurb: 'Learns fast, inspires kin', faith: 0.25, work: 0.4 },
  { id: 'greedy', name: 'Greedy', blurb: 'Eats more than their share', hunger: 0.3 },
  { id: 'zealous', name: 'Zealous', blurb: 'Worships with fervor', faith: 0.45 },
  { id: 'paranoid', name: 'Paranoid', blurb: 'Startles at shadows', flee: 0.35, sight: 2 },
  { id: 'charismatic', name: 'Charismatic', blurb: 'Others trust them', faith: 0.2, breed: 0.05 },
  { id: 'sickly', name: 'Sickly', blurb: 'Frail constitution', hp: -8, hunger: 0.1 },
  { id: 'strong', name: 'Strong', blurb: 'Hits harder', atk: 3, hp: 8 },
  { id: 'cruel', name: 'Cruel', blurb: 'Hunts for the joy of it', hunt: 0.45, atk: 1 },
  { id: 'kind', name: 'Kind', blurb: 'Shares and calms', hunt: -0.25, faith: 0.1 },
  { id: 'ambitious', name: 'Ambitious', blurb: 'Roams far from home', roam: 4 },
  { id: 'lazy', name: 'Lazy', blurb: 'Moves slowly, rests often', speed: -0.25, rest: 0.45 },
  { id: 'fertile', name: 'Fertile', blurb: 'Raises more young', breed: 0.35 },
  { id: 'keen', name: 'Keen', blurb: 'Spots prey and danger', sight: 3 },
  { id: 'swift', name: 'Swift', blurb: 'Quick on their feet', speed: 0.28 },
  { id: 'tough', name: 'Tough', blurb: 'Hard to put down', hp: 12 },
  { id: 'gentle', name: 'Gentle', blurb: 'Avoids a fight', atk: -1, flee: 0.15 },
  { id: 'stubborn', name: 'Stubborn', blurb: 'Refuses to yield', flee: -0.35, hp: 4 },
  { id: 'curious', name: 'Curious', blurb: 'Wanders toward the new', roam: 2 },
  { id: 'nocturnal', name: 'Nocturnal', blurb: 'Livelier after dusk', night: 0.2 },
  { id: 'glutton', name: 'Glutton', blurb: 'Feasts when food is near', hunger: 0.15, eat: 0.25 },
  { id: 'loyal', name: 'Loyal', blurb: 'Stays by the hearth', leash: 1 },
  { id: 'wildborn', name: 'Wildborn', blurb: 'Ignores the village leash', leash: -1, roam: 2 },
  { id: 'ancientblood', name: 'Ancient Blood', blurb: 'Lives longer', life: 0.35, hp: 4 },
  { id: 'tiny', name: 'Tiny', blurb: 'Small and slight', size: -0.12, hp: -4, speed: 0.08 },
  { id: 'giant', name: 'Giant', blurb: 'Grown huge', size: 0.22, hp: 14, hunger: 0.12 },
  { id: 'marked', name: 'Marked', blurb: 'Touched by a sign', faith: 0.15 },
  { id: 'bitter', name: 'Bitter', blurb: 'Holds a grudge', hunt: 0.15, faith: -0.1 },
  { id: 'serene', name: 'Serene', blurb: 'Recovers while resting', rest: 0.3, flee: -0.1 },
  { id: 'hunter', name: 'Hunter', blurb: 'Born to the chase', hunt: 0.35, sight: 1, atk: 1 },
  { id: 'warden', name: 'Warden', blurb: 'Works the land', work: 0.35 },
  { id: 'pyrophobe', name: 'Pyrophobe', blurb: 'Flees open flame', fire: 1 },
  { id: 'blessed', name: 'Blessed', blurb: 'Wounds close', regen: 0.4, faith: 0.1 },
  { id: 'cursed', name: 'Cursed', blurb: 'Life runs thin', regen: -0.35, life: -0.2 },
  { id: 'twinborn', name: 'Twinborn', blurb: 'Kin cluster near them', breed: 0.12 },
];

export const TRAIT_BY_ID = Object.fromEntries(TRAITS.map((t, i) => [t.id, { ...t, index: i }]));
TRAITS.forEach((t, i) => {
  t.index = i;
});

export const TABS = [
  { id: 'hand', name: 'Hand' },
  { id: 'terrain', name: 'Land' },
  { id: 'life', name: 'Life' },
  { id: 'nature', name: 'Sky' },
  { id: 'divine', name: 'Divine' },
];

export const POWERS = [
  { id: 'hand', tab: 'hand', name: 'Pan & Look', cost: 0, kind: 'tool', blurb: 'Drag to move. Tap to inspect.' },
  { id: 'raise', tab: 'terrain', name: 'Raise', cost: 3, kind: 'brush', mode: 'raise', blurb: 'Lift the earth.' },
  { id: 'lower', tab: 'terrain', name: 'Lower', cost: 3, kind: 'brush', mode: 'lower', blurb: 'Carve the land down.' },
  { id: 'forest', tab: 'terrain', name: 'Forest', cost: 2, kind: 'brush', mode: 'forest', blurb: 'Grow trees.' },
  { id: 'sea', tab: 'terrain', name: 'Sea', cost: 5, kind: 'brush', mode: 'sea', blurb: 'Call in the water.' },
  { id: 'rabbit', tab: 'life', name: 'Rabbits', cost: 2, kind: 'spawn', species: 'rabbit', blurb: 'A nervous herd.' },
  { id: 'deer', tab: 'life', name: 'Deer', cost: 3, kind: 'spawn', species: 'deer', blurb: 'Grace on the grass.' },
  { id: 'wolf', tab: 'life', name: 'Wolves', cost: 6, kind: 'spawn', species: 'wolf', blurb: 'A hunting pack.' },
  { id: 'bear', tab: 'life', name: 'Bear', cost: 8, kind: 'spawn', species: 'bear', blurb: 'One great bear.' },
  { id: 'human', tab: 'life', name: 'People', cost: 10, kind: 'spawn', species: 'human', blurb: 'Founders, if they live.' },
  { id: 'rain', tab: 'nature', name: 'Rain', cost: 14, kind: 'tap', blurb: 'Feeds the grass. Answers famine.' },
  { id: 'meteor', tab: 'nature', name: 'Meteor', cost: 28, kind: 'hold', radius: 6.5, blurb: 'Hold to call down the sky.' },
  { id: 'bless', tab: 'divine', name: 'Bless', cost: 8, kind: 'tap', blurb: 'Heal and lift their faith.' },
  { id: 'smite', tab: 'divine', name: 'Smite', cost: 12, kind: 'hold', radius: 3.4, blurb: 'Hold to strike with lightning.' },
  { id: 'inspire', tab: 'divine', name: 'Inspire', cost: 10, kind: 'tap', blurb: 'Grant the Genius trait.' },
];

export const POWER_BY_ID = Object.fromEntries(POWERS.map((p) => [p.id, p]));

export const CONQUEST_SPECIES = [
  {
    id: 'human',
    name: 'Humans',
    title: 'The Crowned',
    unit: 'soldier',
    blurb: 'Fast to recruit, steady in a line. They spend Food to field spears.',
    ability: 'Banner Call',
    abilityBlurb: 'Nearby spears hit harder for a short while.',
    unique: 'Influence',
  },
  {
    id: 'ogre',
    name: 'Ogres',
    title: 'The Gorge',
    unit: 'ogre',
    blurb: 'Few, huge, and always hungry. A slam breaks tight ranks.',
    ability: 'Ground Slam',
    abilityBlurb: 'Smash the ground and hurt everyone nearby who is not yours.',
    unique: 'Feast',
  },
  {
    id: 'wolf',
    name: 'Wolves',
    title: 'The Wildkin',
    unit: 'wolf',
    blurb: 'A fast pack. Howl to surge and scout the fog.',
    ability: 'Pack Howl',
    abilityBlurb: 'The pack runs faster and the fog peels back.',
    unique: 'Scent',
  },
];

export const PLACE_A = ['Ash', 'Gold', 'River', 'High', 'Oak', 'Storm', 'Grey', 'Red', 'White', 'Deep', 'Fair', 'Moss', 'Sun', 'Iron', 'Crow', 'Briar'];
export const PLACE_B = ['ford', 'haven', 'hold', 'watch', 'glen', 'barrow', 'fall', 'wick', 'gate', 'moor', 'crest', 'dale', 'keep', 'hollow'];
export const SYLLABLES = ['al', 'ric', 'dor', 'wyn', 'kael', 'mar', 'thos', 'bri', 'sae', 'lyn', 'gor', 'un', 'dra', 'vek', 'ish', 'or', 'fen', 'hal', 'jor', 'mae', 'syl', 'en', 'ta', 'ri', 'os', 'ul', 'ned', 'pia'];

export const SEASONS = ['Spring', 'Summer', 'Autumn', 'Winter'];

export function seasonName(i) {
  return SEASONS[i] || 'Spring';
}

export function dayPhase(day) {
  if (day < 0.18 || day > 0.84) return 'Night';
  if (day < 0.28) return 'Dawn';
  if (day < 0.72) return 'Day';
  return 'Dusk';
}
