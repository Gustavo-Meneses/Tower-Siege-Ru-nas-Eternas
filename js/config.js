// Tower Siege: Ruínas Eternas — v2.0 HD Configuration & Balance
window.TS = window.TS || {};

TS.CONFIG = {
  GRID_W: 14,
  GRID_H: 10,
  TILE: 70, // Internal logical tile size (980x700 HD resolution, scaled by DPR)
  MAX_WAVES: 15,
  START_GOLD: 220,
  START_LIVES: 20,
  SELL_RATIO: 0.70,
  MAX_TOWER_LEVEL: 3,

  // Automatic CC0 texture file paths if user drops Poly Haven / ambientCG textures in repo
  EXTERNAL_TEXTURES: {
    terrain: './assets/textures/terrain.jpg',
    path: './assets/textures/path.jpg',
  },

  BIOMES: {
    ruins: {
      id: 'ruins',
      name: 'Ruínas Eternas',
      icon: '🏰',
      desc: 'Musgo antigo, lajes de ardósia e brasas flutuantes',
      grassBase: [34, 52, 28],
      grassLight: [52, 76, 38],
      grassDark: [20, 32, 18],
      moss: [64, 92, 42],
      roadBase: [78, 74, 68],
      roadDark: [44, 42, 40],
      roadHighlight: [112, 106, 95],
      ambientTint: 'rgba(10, 14, 24, 0.14)',
      emberColor: '#ffaa44',
      brazierColor: '#ff7b29',
    },
    volcanic: {
      id: 'volcanic',
      name: 'Abismo Vulcânico',
      icon: '🌋',
      desc: 'Basalto negro, cinzas ardentes e fissuras de magma',
      grassBase: [36, 30, 32],
      grassLight: [56, 44, 44],
      grassDark: [20, 16, 19],
      moss: [120, 42, 22],
      roadBase: [74, 56, 50],
      roadDark: [38, 26, 24],
      roadHighlight: [115, 86, 74],
      ambientTint: 'rgba(30, 8, 6, 0.16)',
      emberColor: '#ff5522',
      brazierColor: '#ff3b14',
    },
    glacial: {
      id: 'glacial',
      name: 'Fortaleza Glacial',
      icon: '❄️',
      desc: 'Tundra congelada, pedras geadas e cristais árticos',
      grassBase: [38, 56, 72],
      grassLight: [64, 92, 114],
      grassDark: [22, 34, 48],
      moss: [120, 168, 196],
      roadBase: [86, 98, 112],
      roadDark: [46, 56, 68],
      roadHighlight: [142, 164, 184],
      ambientTint: 'rgba(8, 22, 40, 0.15)',
      emberColor: '#aeeeff',
      brazierColor: '#4de1ff',
    },
  },

  TOWERS: {
    archer: {
      id: 'archer', name: 'Arqueiro', icon: '🏹', hotkey: '1',
      cost: 80, damage: 42, range: 3.4, fireRate: 2.3,
      projSpeed: 13.5, color: '#8BC34A', glow: '#b8ff6b',
      desc: 'Disparo rápido de precisão',
    },
    mage: {
      id: 'mage', name: 'Mago', icon: '🔮', hotkey: '2',
      cost: 130, damage: 88, range: 2.7, fireRate: 0.95,
      projSpeed: 8.8, color: '#b44cff', glow: '#e09eff',
      splashRadius: 1.25, splashRatio: 0.55,
      desc: 'Orbes arcanos com dano em área',
    },
    ballista: {
      id: 'ballista', name: 'Balista', icon: '⚡', hotkey: '3',
      cost: 200, damage: 195, range: 4.9, fireRate: 0.58,
      projSpeed: 18.0, color: '#ff9e2c', glow: '#ffd280',
      desc: 'Longo alcance e dano perfurante',
    },
    frost: {
      id: 'frost', name: 'Gelo', icon: '❄️', hotkey: '4',
      cost: 110, damage: 24, range: 2.7, fireRate: 1.65,
      projSpeed: 11.0, color: '#29d8f0', glow: '#9ef4ff',
      slowAmount: 0.40, slowDuration: 2.2,
      desc: 'Congela e lentifica hordas (-40%)',
    },
    cannon: {
      id: 'cannon', name: 'Canhão', icon: '💣', hotkey: '5',
      cost: 160, damage: 135, range: 2.8, fireRate: 0.72,
      projSpeed: 7.4, color: '#d96b38', glow: '#ff9d5c',
      splashRadius: 1.65, splashRatio: 0.65,
      desc: 'Impacto explosivo pesado 3×3',
    },
  },

  ENEMIES: {
    goblin:   { id: 'goblin',   name: 'Goblin',    hp: 135,  speed: 1.55, reward: 12, radius: 14, color: '#4da347', accent: '#78d968', livesCost: 1 },
    skeleton: { id: 'skeleton', name: 'Esqueleto', hp: 220,  speed: 1.25, reward: 18, radius: 15, color: '#d8dce3', accent: '#8e99ad', livesCost: 1 },
    orc:      { id: 'orc',      name: 'Orc',       hp: 490,  speed: 0.85, reward: 26, radius: 19, color: '#6b7a40', accent: '#993d2b', livesCost: 1 },
    wraith:   { id: 'wraith',   name: 'Espectro',  hp: 310,  speed: 1.72, reward: 34, radius: 16, color: '#7b4ce0', accent: '#cbb2ff', livesCost: 1 },
    troll:    { id: 'troll',    name: 'Troll',     hp: 1180, speed: 0.56, reward: 58, radius: 24, color: '#3b6136', accent: '#8c6d46', livesCost: 2 },
    dragon:   { id: 'dragon',   name: 'Dragão',    hp: 2650, speed: 0.82, reward: 160, radius: 28, color: '#c42b2b', accent: '#ff9e3d', livesCost: 5, boss: true },
  },

  UPGRADES: [
    { id: 'iron_arrows',     name: 'Flechas de Aço',      icon: '🔩', desc: '+25% de dano para todos os Arqueiros' },
    { id: 'mana_surge',      name: 'Surto de Mana',       icon: '⚗️', desc: '+40% de dano arcano para os Magos' },
    { id: 'permafrost',      name: 'Permafrost',          icon: '🌨️', desc: 'Torres de Gelo lentificam -60% por mais tempo' },
    { id: 'double_shot',     name: 'Rajada Dupla',        icon: '🏹', desc: 'Arqueiros disparam 2 flechas simultâneas' },
    { id: 'explosive_tip',   name: 'Ponta Explosiva',     icon: '💥', desc: 'Dardos da Balista causam explosão em área' },
    { id: 'gold_rush',       name: 'Corrida do Ouro',     icon: '💰', desc: '+50% de ouro obtido ao derrotar inimigos' },
    { id: 'fortify',         name: 'Fortalecer Portão',   icon: '🛡️', desc: 'Recupera imediatamente +3 vidas do castelo' },
    { id: 'arcane_nexus',    name: 'Nexo Arcano',         icon: '🔮', desc: 'Construir e evoluir torres custa -20%' },
    { id: 'chain_lightning', name: 'Relâmpago em Cadeia', icon: '⚡', desc: 'Magos saltam raios para até 3 alvos próximos' },
    { id: 'titan_barrel',    name: 'Barril Titã',         icon: '🪣', desc: '+75% de dano e maior raio de explosão no Canhão' },
  ],
};
