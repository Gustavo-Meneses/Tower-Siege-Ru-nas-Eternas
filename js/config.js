// Tower Siege 3D: DOOM Citadel — v4.0 Configuration
window.TS3D = window.TS3D || {};

TS3D.CONFIG = {
  GRID_W: 14,
  GRID_H: 10,
  TILE: 4.0,          // 4 meters per grid tile => 56m x 40m 3D battlefield
  BUILD_REACH: 13.0,  // Max distance (meters) from player to build/upgrade/clear
  PLAYER_HEIGHT: 2.05,
  WALK_SPEED: 9.8,
  SPRINT_SPEED: 14.8,
  MAX_WAVES: 15,
  START_GOLD: 250,
  START_LIVES: 20,
  SELL_RATIO: 0.70,
  MAX_TOWER_LEVEL: 3,

  LEADERBOARD: {
    supabaseUrl: '',
    supabaseAnonKey: '',
    table: 'tower_siege_scores',
  },

  BIOMES: {
    ruins: {
      id: 'ruins', name: 'Ruínas Eternas', icon: '🏰',
      desc: 'Céu crepuscular anime com lua cheia, ruínas místicas e vaga-lumes',
      skyColor: 0x161b38, fogColor: 0x1b2042, fogDensity: 0.0072,
      ambientColor: 0x7e8ec4, ambientInt: 0.82,
      sunColor: 0xffe4b8, sunInt: 1.15,
      groundC1: '#2d5c32', groundC2: '#1d4026', groundMoss: '#529944',
      roadC1: '#8b8a99', roadC2: '#4b4c5e', roadTrim: '#2d2d3d',
      wallBase: '#333b59', wallAlt: '#262d47', wallAccent: '#48547a',
      particleColor: 0xffd266, particleDirY: 0.9,
    },
    volcanic: {
      id: 'volcanic', name: 'Abismo Vulcânico', icon: '🌋',
      desc: 'Eclipse carmesim, nuvens de cinzas incandescentes e rios de magma',
      skyColor: 0x260c10, fogColor: 0x331012, fogDensity: 0.0082,
      ambientColor: 0xa85a4a, ambientInt: 0.85,
      sunColor: 0xff9b54, sunInt: 1.25,
      groundC1: '#302429', groundC2: '#1b1318', groundMoss: '#d9481c',
      roadC1: '#6e4e47', roadC2: '#38221e', roadTrim: '#4a241c',
      wallBase: '#3b2429', wallAlt: '#29171c', wallAccent: '#693430',
      particleColor: 0xff7324, particleDirY: 1.35,
    },
    glacial: {
      id: 'glacial', name: 'Fortaleza Glacial', icon: '❄️',
      desc: 'Aurora Boreal anime, montanhas cristalinas e neve cintilante',
      skyColor: 0x0f2540, fogColor: 0x163659, fogDensity: 0.0068,
      ambientColor: 0x8bc2e8, ambientInt: 0.90,
      sunColor: 0xe3f7ff, sunInt: 1.18,
      groundC1: '#5b8fb8', groundC2: '#365f85', groundMoss: '#c7ecff',
      roadC1: '#8ca9c4', roadC2: '#48627d', roadTrim: '#2d455e',
      wallBase: '#395778', wallAlt: '#2a4361', wallAccent: '#6ea8d6',
      particleColor: 0xe3f9ff, particleDirY: -1.35,
    },
  },

  SCENERY: {
    ruins: {
      major: [
        { kind: 'ancient_oak',  name: 'Carvalho Ancestral', icon: '🌳', clearable: true,  clearCost: 45 },
        { kind: 'ruin_arch',    name: 'Arco em Ruínas',     icon: '🏛️', clearable: false, clearCost: 0 },
        { kind: 'moss_pond',    name: 'Lagoa das Ruínas',   icon: '💧', clearable: false, clearCost: 0 },
      ],
      minor: [
        { kind: 'pine_tree',    name: 'Pinheiro Sombrio',   icon: '🌲', clearable: true,  clearCost: 35 },
        { kind: 'ruin_pillar',  name: 'Pilar Quebrado',     icon: '🪨', clearable: true,  clearCost: 40 },
      ],
    },
    volcanic: {
      major: [
        { kind: 'volcano',      name: 'Vulcão Ativo',       icon: '🌋', clearable: false, clearCost: 0 },
        { kind: 'lava_pool',    name: 'Lago de Magma',      icon: '🔥', clearable: false, clearCost: 0 },
      ],
      minor: [
        { kind: 'basalt_spire', name: 'Pilar de Basalto',   icon: '🪨', clearable: true,  clearCost: 40 },
        { kind: 'charred_tree', name: 'Árvore Carbonizada', icon: '🪵', clearable: true,  clearCost: 30 },
      ],
    },
    glacial: {
      major: [
        { kind: 'ice_mountain', name: 'Montanha de Gelo',   icon: '🏔️', clearable: false, clearCost: 0 },
        { kind: 'frozen_lake',  name: 'Lago Congelado',     icon: '🧊', clearable: false, clearCost: 0 },
      ],
      minor: [
        { kind: 'snow_pine',    name: 'Pinheiro Nevado',    icon: '🎄', clearable: true,  clearCost: 35 },
        { kind: 'ice_crystal',  name: 'Cristal Glacial',    icon: '💎', clearable: true,  clearCost: 45 },
      ],
    },
  },

  SPELLS: {
    meteor:   { id: 'meteor',   name: 'Meteoros',      icon: '☄️', key: 'Q', cooldown: 24, radius: 7.5 },
    blizzard: { id: 'blizzard', name: 'Nevasca',       icon: '❄️', key: 'E', cooldown: 32, duration: 4.8 },
    edict:    { id: 'edict',    name: 'Édito Dourado', icon: '👑', key: 'R', cooldown: 38, duration: 9.0 },
  },

  TOWERS: {
    archer:   { id: 'archer',   name: 'Arqueiro', icon: '🏹', key: '1', cost: 80,  damage: 46,  range: 14.0, fireRate: 2.35, projSpeed: 46, color: 0x8bc34a, dmgType: 'physical', desc: 'Disparo rápido' },
    mage:     { id: 'mage',     name: 'Mago',     icon: '🔮', key: '2', cost: 130, damage: 92,  range: 11.5, fireRate: 1.00, projSpeed: 32, color: 0xb44cff, dmgType: 'magic',    splash: 5.0, splashRatio: 0.55, desc: 'Área · Mágico' },
    ballista: { id: 'ballista', name: 'Balista',  icon: '⚡', key: '3', cost: 200, damage: 215, range: 20.5, fireRate: 0.62, projSpeed: 64, color: 0xff9e2c, dmgType: 'piercing', desc: 'Sniper · +25% Blind.' },
    frost:    { id: 'frost',    name: 'Gelo',     icon: '❄️', key: '4', cost: 110, damage: 28,  range: 11.5, fireRate: 1.65, projSpeed: 38, color: 0x29d8f0, dmgType: 'magic',    slow: 0.44, slowDur: 2.5, desc: 'Congela -44%' },
    cannon:   { id: 'cannon',   name: 'Canhão',   icon: '💣', key: '5', cost: 160, damage: 150, range: 12.0, fireRate: 0.74, projSpeed: 28, color: 0xd96b38, dmgType: 'physical', splash: 6.8, splashRatio: 0.65, desc: 'Explosão AoE' },
  },

  ENEMIES: {
    goblin:         { id: 'goblin',         name: 'Goblin',             hp: 135,  speed: 6.0, reward: 12,  scale: 0.85, color: 0x4da347, accent: 0x86efac, lives: 1, armor: 0 },
    skeleton:       { id: 'skeleton',       name: 'Esqueleto',          hp: 210,  speed: 5.0, reward: 16,  scale: 0.95, color: 0xd8dce3, accent: 0xff4444, lives: 1, armor: 0 },
    orc:            { id: 'orc',            name: 'Orc',                hp: 490,  speed: 3.6, reward: 26,  scale: 1.25, color: 0x62733b, accent: 0xb91c1c, lives: 1, armor: 0.15 },
    armored_knight: { id: 'armored_knight', name: 'Cavaleiro Blindado', hp: 590,  speed: 3.1, reward: 36,  scale: 1.22, color: 0x8b98ad, accent: 0xffd966, lives: 1, armor: 0.62 },
    wraith:         { id: 'wraith',         name: 'Espectro',           hp: 320,  speed: 7.0, reward: 34,  scale: 1.05, color: 0x7c3aed, accent: 0xd8b4fe, lives: 1, armor: 0.18, flying: 0.8 },
    necromancer:    { id: 'necromancer',    name: 'Necromante',         hp: 470,  speed: 3.5, reward: 48,  scale: 1.18, color: 0x16382b, accent: 0x4ade80, lives: 2, armor: 0, summoner: true, summonCd: 5.6 },
    obsidian_golem: { id: 'obsidian_golem', name: 'Golem Obsidiana',    hp: 960,  speed: 2.3, reward: 52,  scale: 1.55, color: 0x261f2b, accent: 0xff6f3c, lives: 2, armor: 0.52, splitsInto: 'obsidian_shard' },
    obsidian_shard: { id: 'obsidian_shard', name: 'Estilhaço',          hp: 165,  speed: 7.2, reward: 8,   scale: 0.65, color: 0x3b2d42, accent: 0xff8a47, lives: 1, armor: 0.2 },
    troll:          { id: 'troll',          name: 'Troll Regenerador',  hp: 1220, speed: 2.4, reward: 60,  scale: 1.62, color: 0x355e32, accent: 0x86efac, lives: 2, armor: 0.1, regenPct: 0.024 },
    lich_king:      { id: 'lich_king',      name: 'Senhor Lich',        hp: 3500, speed: 2.6, reward: 180, scale: 1.85, color: 0x3b1766, accent: 0x6effb3, lives: 4, armor: 0.25, boss: true, bossTitle: 'Soberano dos Mortos', summoner: true, summonCd: 6.0, hasArcaneShield: true },
    dragon:         { id: 'dragon',         name: 'Dragão Ancião',      hp: 5400, speed: 3.2, reward: 280, scale: 2.3,  color: 0xb91c1c, accent: 0xff9e3d, lives: 6, armor: 0.28, boss: true, bossTitle: 'Flagelo das Ruínas', flying: 3.4, stunsTowers: true },
  },

  UPGRADES: [
    { id: 'doom_cannon',     name: 'Canhão Infernal',      icon: '🔥', desc: 'Sua Besta FPS causa +50% de dano e explode em pequena área' },
    { id: 'rapid_trigger',   name: 'Gatilho Furioso',      icon: '⚡', desc: 'Sua Besta FPS dispara 40% mais rápido + velocidade +15%' },
    { id: 'iron_arrows',     name: 'Flechas de Aço',       icon: '🔩', desc: '+25% de dano para todos os Arqueiros' },
    { id: 'mana_surge',      name: 'Surto de Mana',        icon: '⚗️', desc: '+40% de dano arcano para os Magos' },
    { id: 'permafrost',      name: 'Permafrost',           icon: '🌨️', desc: 'Torres de Gelo lentificam -60% por mais tempo' },
    { id: 'double_shot',     name: 'Rajada Dupla',         icon: '🏹', desc: 'Arqueiros disparam 2 flechas simultâneas' },
    { id: 'explosive_tip',   name: 'Ponta Explosiva',      icon: '💥', desc: 'Dardos da Balista explodem em área' },
    { id: 'gold_rush',       name: 'Corrida do Ouro',      icon: '💰', desc: '+50% de ouro obtido ao derrotar inimigos' },
    { id: 'fortify',         name: 'Fortalecer Portão',    icon: '🛡️', desc: 'Recupera imediatamente +3 vidas do castelo' },
    { id: 'arcane_nexus',    name: 'Nexo Arcano',          icon: '🔮', desc: 'Construir e evoluir torres custa -20%' },
    { id: 'chain_lightning', name: 'Relâmpago em Cadeia',  icon: '🌩️', desc: 'Magos saltam raios para até 3 alvos próximos' },
    { id: 'titan_barrel',    name: 'Barril Titã',          icon: '💣', desc: '+75% de dano e maior explosão no Canhão' },
  ],
};
