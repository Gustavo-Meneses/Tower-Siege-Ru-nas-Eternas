// Tower Siege: Ruínas Eternas — v3.4 Vivid Biome Scenery & Map Optimization Configuration
window.TS = window.TS || {};

TS.CONFIG = {
  GRID_W: 14,
  GRID_H: 10,
  TILE: 70, // 980x700 HD logical canvas (scaled cleanly by DPR)
  MAX_WAVES: 15,
  START_GOLD: 230,
  START_LIVES: 20,
  SELL_RATIO: 0.70,
  MAX_TOWER_LEVEL: 3,

  // Global Leaderboard (Supabase REST API — optional, falls back seamlessly to LocalStorage)
  // Preencha com a URL e a chave pública "anon" do seu projeto Supabase (ou via st.secrets no Streamlit)
  LEADERBOARD: {
    supabaseUrl: '',
    supabaseAnonKey: '',
    table: 'tower_siege_scores',
  },

  EXTERNAL_TEXTURES: {
    terrain: './assets/textures/terrain.jpg',
    path: './assets/textures/path.jpg',
  },

  BIOMES: {
    ruins: {
      id: 'ruins', name: 'Ruínas Eternas', icon: '🏰',
      desc: 'Musgo antigo, lajes de ardósia e brasas noturnas',
      grassBase: [34, 52, 28], grassLight: [52, 76, 38], grassDark: [18, 30, 16], moss: [64, 92, 42],
      roadBase: [78, 74, 68], roadDark: [44, 42, 40], roadHighlight: [112, 106, 95],
      ambientLight: 'rgb(148, 156, 178)', // Used in dynamic lightmap multiply pass
      ambientTint: 'rgba(8, 12, 24, 0.14)',
      emberColor: '#ffaa44',
    },
    volcanic: {
      id: 'volcanic', name: 'Abismo Vulcânico', icon: '🌋',
      desc: 'Basalto negro, cinzas ardentes e brilho de magma',
      grassBase: [36, 30, 32], grassLight: [56, 44, 44], grassDark: [18, 14, 17], moss: [130, 44, 22],
      roadBase: [74, 56, 50], roadDark: [36, 24, 22], roadHighlight: [118, 86, 74],
      ambientLight: 'rgb(168, 128, 118)',
      ambientTint: 'rgba(32, 8, 6, 0.16)',
      emberColor: '#ff5522',
    },
    glacial: {
      id: 'glacial', name: 'Fortaleza Glacial', icon: '❄️',
      desc: 'Tundra congelada, pedras geadas e aurora ártica',
      grassBase: [38, 56, 74], grassLight: [64, 92, 116], grassDark: [20, 32, 48], moss: [125, 174, 204],
      roadBase: [86, 98, 114], roadDark: [46, 56, 68], roadHighlight: [145, 168, 188],
      ambientLight: 'rgb(148, 174, 204)',
      ambientTint: 'rgba(8, 22, 42, 0.14)',
      emberColor: '#aeeeff',
    },
  },

  SPELLS: {
    meteor: {
      id: 'meteor', name: 'Chuva de Meteoros', icon: '☄️', key: 'Q',
      cooldown: 26, targeted: true, radius: 1.9,
      desc: 'Clique no mapa: 5 meteoros mágicos + cratera em chamas',
    },
    blizzard: {
      id: 'blizzard', name: 'Nevasca Global', icon: '❄️', key: 'W',
      cooldown: 34, targeted: false, duration: 4.6,
      desc: 'Congela todo o mapa (-75% vel.) e interrompe invocações',
    },
    edict: {
      id: 'edict', name: 'Édito Dourado', icon: '👑', key: 'E',
      cooldown: 40, targeted: false, duration: 9.0,
      desc: '+Ouro imediato, inimigos dão 2× ouro e torres +35% cadência',
    },
  },


  SCENERY: {
    ruins: {
      major: [
        { kind: 'ancient_oak',   name: 'Carvalho Ancestral',   icon: '🌳', clearable: true,  clearCost: 45, desc: 'Árvore secular de raízes profundas. Pode ser removida para liberar espaço.' },
        { kind: 'ruin_arch',     name: 'Arco em Ruínas',       icon: '🏛️', clearable: false, clearCost: 0,  desc: 'Monumento antigo iluminado por braseiros. Marco permanente do mapa.' },
        { kind: 'moss_pond',     name: 'Lagoa das Ruínas',     icon: '💧', clearable: false, clearCost: 0,  desc: 'Águas paradas com vitórias-régias e névoa suave.' },
      ],
      minor: [
        { kind: 'pine_tree',     name: 'Pinheiro Sombrio',     icon: '🌲', clearable: true,  clearCost: 35, desc: 'Pinheiro denso. Remova para construir uma torre nesta célula.' },
        { kind: 'ruin_pillar',   name: 'Pilar Quebrado',       icon: '🪨', clearable: true,  clearCost: 40, desc: 'Coluna de mármore caída com musgo e tocha.' },
      ],
    },
    volcanic: {
      major: [
        { kind: 'volcano',       name: 'Vulcão Ativo',         icon: '🌋', clearable: false, clearCost: 0,  desc: 'Cratera fumegante que projeta luz de magma pela arena.' },
        { kind: 'lava_pool',     name: 'Lago de Magma',        icon: '🔥', clearable: false, clearCost: 0,  desc: 'Poça borbulhante de lava incandescente.' },
      ],
      minor: [
        { kind: 'basalt_spire',  name: 'Pilar de Basalto',     icon: '🪨', clearable: true,  clearCost: 40, desc: 'Formação vulcânica escura. Pode ser demolida por ouro.' },
        { kind: 'charred_tree',  name: 'Árvore Carbonizada',   icon: '🪵', clearable: true,  clearCost: 30, desc: 'Tronco retorcido com brasas. Remova para abrir espaço.' },
      ],
    },
    glacial: {
      major: [
        { kind: 'ice_mountain',  name: 'Montanha de Gelo',     icon: '🏔️', clearable: false, clearCost: 0,  desc: 'Pico glacial maciço e permanente que domina o horizonte.' },
        { kind: 'frozen_lake',   name: 'Lago Congelado',       icon: '🧊', clearable: false, clearCost: 0,  desc: 'Superfície espelhada com fissuras de gelo profundo.' },
      ],
      minor: [
        { kind: 'snow_pine',     name: 'Pinheiro Nevado',      icon: '🎄', clearable: true,  clearCost: 35, desc: 'Pinheiro ártico coberto de neve. Pode ser removido.' },
        { kind: 'ice_crystal',   name: 'Cristal Glacial',      icon: '💎', clearable: true,  clearCost: 45, desc: 'Aglomerado cristalino brilhante. Remova para liberar o terreno.' },
      ],
    },
  },

  TOWERS: {
    archer: {
      id: 'archer', name: 'Arqueiro', icon: '🏹', hotkey: '1',
      cost: 80, damage: 44, range: 3.45, fireRate: 2.35,
      projSpeed: 14.0, color: '#8BC34A', glow: '#b8ff6b', lightColor: 'rgba(180,255,110,0.45)',
      dmgType: 'physical', dmgLabel: 'Físico',
      desc: 'Disparo rápido · reduzido por Armadura',
    },
    mage: {
      id: 'mage', name: 'Mago', icon: '🔮', hotkey: '2',
      cost: 130, damage: 90, range: 2.75, fireRate: 0.98,
      projSpeed: 9.0, color: '#b44cff', glow: '#e09eff', lightColor: 'rgba(195,110,255,0.72)',
      splashRadius: 1.25, splashRatio: 0.55,
      dmgType: 'magic', dmgLabel: 'Mágico',
      desc: 'Dano em área · ignora Armadura',
    },
    ballista: {
      id: 'ballista', name: 'Balista', icon: '⚡', hotkey: '3',
      cost: 200, damage: 205, range: 5.0, fireRate: 0.60,
      projSpeed: 18.5, color: '#ff9e2c', glow: '#ffd280', lightColor: 'rgba(255,190,90,0.65)',
      dmgType: 'piercing', dmgLabel: 'Perfurante',
      desc: 'Longo alcance · +25% vs Blindados',
    },
    frost: {
      id: 'frost', name: 'Gelo', icon: '❄️', hotkey: '4',
      cost: 110, damage: 26, range: 2.75, fireRate: 1.65,
      projSpeed: 11.5, color: '#29d8f0', glow: '#9ef4ff', lightColor: 'rgba(90,230,255,0.70)',
      slowAmount: 0.42, slowDuration: 2.3,
      dmgType: 'magic', dmgLabel: 'Mágico',
      desc: 'Congela hordas (-42%) · ignora Armadura',
    },
    cannon: {
      id: 'cannon', name: 'Canhão', icon: '💣', hotkey: '5',
      cost: 160, damage: 142, range: 2.85, fireRate: 0.74,
      projSpeed: 7.6, color: '#d96b38', glow: '#ff9d5c', lightColor: 'rgba(255,135,60,0.72)',
      splashRadius: 1.7, splashRatio: 0.65,
      dmgType: 'physical', dmgLabel: 'Físico',
      desc: 'Explosão pesada 3×3 · limpa hordas',
    },
  },

  ENEMIES: {
    goblin:         { id: 'goblin',         name: 'Goblin',            hp: 135,  speed: 1.58, reward: 12,  radius: 13, color: '#4da347', accent: '#78d968', livesCost: 1, armor: 0 },
    skeleton:       { id: 'skeleton',       name: 'Esqueleto',         hp: 215,  speed: 1.28, reward: 16,  radius: 14, color: '#d8dce3', accent: '#8e99ad', livesCost: 1, armor: 0 },
    orc:            { id: 'orc',            name: 'Orc',               hp: 495,  speed: 0.86, reward: 26,  radius: 18, color: '#6b7a40', accent: '#993d2b', livesCost: 1, armor: 0.15 },
    armored_knight: { id: 'armored_knight', name: 'Cavaleiro Blindado',hp: 580,  speed: 0.76, reward: 36,  radius: 19, color: '#8894a8', accent: '#dce6f5', livesCost: 1, armor: 0.65 },
    wraith:         { id: 'wraith',         name: 'Espectro',          hp: 315,  speed: 1.76, reward: 34,  radius: 16, color: '#7b4ce0', accent: '#cbb2ff', livesCost: 1, armor: 0.20 },
    necromancer:    { id: 'necromancer',    name: 'Necromante',        hp: 460,  speed: 0.88, reward: 48,  radius: 18, color: '#1b3a2e', accent: '#4dff9b', livesCost: 2, armor: 0, summoner: true, summonCd: 5.4 },
    obsidian_golem: { id: 'obsidian_golem', name: 'Golem Obsidiana',   hp: 960,  speed: 0.56, reward: 52,  radius: 23, color: '#2b2430', accent: '#ff6f3c', livesCost: 2, armor: 0.55, splitsInto: 'obsidian_shard' },
    obsidian_shard: { id: 'obsidian_shard', name: 'Estilhaço',         hp: 160,  speed: 1.85, reward: 8,   radius: 11, color: '#3b2e42', accent: '#ff8a47', livesCost: 1, armor: 0.2 },
    troll:          { id: 'troll',          name: 'Troll Regenerador', hp: 1220, speed: 0.58, reward: 60,  radius: 23, color: '#3b6136', accent: '#7bc46c', livesCost: 2, armor: 0.1, regenPct: 0.024 },
    lich_king:      { id: 'lich_king',      name: 'Senhor Lich',       hp: 3400, speed: 0.66, reward: 175, radius: 27, color: '#3a1b66', accent: '#6effb3', livesCost: 4, armor: 0.25, boss: true, bossTitle: 'Soberano dos Mortos', summoner: true, summonCd: 5.8, hasArcaneShield: true },
    dragon:         { id: 'dragon',         name: 'Dragão Ancião',     hp: 5200, speed: 0.78, reward: 260, radius: 30, color: '#c42b2b', accent: '#ff9e3d', livesCost: 6, armor: 0.30, boss: true, bossTitle: 'Flagelo das Ruínas', stunsTowers: true },
  },

  UPGRADES: [
    { id: 'iron_arrows',     name: 'Flechas de Aço',       icon: '🔩', desc: '+25% de dano para todos os Arqueiros' },
    { id: 'mana_surge',      name: 'Surto de Mana',        icon: '⚗️', desc: '+40% de dano arcano para os Magos' },
    { id: 'permafrost',      name: 'Permafrost',           icon: '🌨️', desc: 'Torres de Gelo lentificam -60% por mais tempo' },
    { id: 'double_shot',     name: 'Rajada Dupla',         icon: '🏹', desc: 'Arqueiros disparam 2 flechas simultâneas' },
    { id: 'explosive_tip',   name: 'Ponta Explosiva',      icon: '💥', desc: 'Dardos da Balista causam explosão perfurante em área' },
    { id: 'gold_rush',       name: 'Corrida do Ouro',      icon: '💰', desc: '+50% de ouro obtido ao derrotar inimigos' },
    { id: 'fortify',         name: 'Fortalecer Portão',    icon: '🛡️', desc: 'Recupera imediatamente +3 vidas do castelo' },
    { id: 'arcane_nexus',    name: 'Nexo Arcano',          icon: '🔮', desc: 'Construir e evoluir torres custa -20%' },
    { id: 'chain_lightning', name: 'Relâmpago em Cadeia',  icon: '⚡', desc: 'Magos saltam raios para até 3 alvos próximos' },
    { id: 'titan_barrel',    name: 'Barril Titã',          icon: '🪣', desc: '+75% de dano e maior raio de explosão no Canhão' },
    { id: 'arcane_mastery',  name: 'Grimório Arcano',      icon: '📖', desc: 'Feitiços ativos (Q/W/E) recarregam 25% mais rápido' },
    { id: 'armor_shred',     name: 'Quebra-Armadura',      icon: '🔨', desc: 'Torres físicas (Arqueiro/Canhão) ignoram 40% da armadura' },
  ],
};
