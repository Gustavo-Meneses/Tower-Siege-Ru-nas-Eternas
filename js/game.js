// Tower Siege: Ruínas Eternas — v3.0 Dark Citadel Core Engine
window.TS = window.TS || {};

TS.Game = class Game {
  constructor() {
    this.canvas = document.getElementById('gameCanvas');
    this.tooltip = document.getElementById('canvasTooltip');
    this.tex = new TS.TextureManager();
    this.fx = new TS.EffectsPool();
    this.audio = new TS.AudioEngine();
    this.lb = new TS.LeaderboardManager();
    this.renderer = new TS.Renderer(this.canvas, this.tex, this.fx);

    this.biomeId = 'ruins';
    this.speedMult = 1;
    this.paused = false;
    this.autoWave = false;
    this.autoWaveTimer = 0;

    this.hoverCol = -1;
    this.hoverRow = -1;
    this.mouseX = -1;
    this.mouseY = -1;
    this.selectedTowerType = null;
    this.inspectedTower = null;
    this.inspectedProp = null;
    this.props = [];
    this.targetingSpell = null;

    this.highScore = Number(localStorage.getItem('ts_ruinas_highscore') || 0);
    this.screen = 'menu';

    this.resetCampaign(false);
    this.fx.initAtmosphere(this.renderer.W, this.renderer.H);

    this.tex.tryAutoLoadExternal(() => {
      this.rebakeMap();
      this.log('🎨 Textura CC0 carregada de assets/textures/', 'info');
    });

    this.bindEvents();
    this.renderTowerShop();
    this.syncHUD();
    this.syncSpellBar();

    this._lastTime = performance.now();
    requestAnimationFrame((t) => this.loop(t));
  }

  static mulberry32(a) {
    return function() {
      let t = a += 0x6D2B79F5;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  generateGrid(seed) {
    const rng = Game.mulberry32(seed);
    const W = TS.CONFIG.GRID_W, H = TS.CONFIG.GRID_H;
    const grid = Array.from({ length: H }, () => Array(W).fill(0));
    const path = [];

    // Optimized balanced serpentine path using 3 vertical inflection columns so the whole arena is active
    const flip = rng() < 0.5;
    const rStart = flip ? (1 + Math.floor(rng() * 2)) : (H - 3 + Math.floor(rng() * 2));
    const rMid1  = flip ? (H - 3 + Math.floor(rng() * 2)) : (1 + Math.floor(rng() * 2));
    const rMid2  = flip ? (1 + Math.floor(rng() * 3)) : (H - 4 + Math.floor(rng() * 3));
    const rEnd   = 2 + Math.floor(rng() * (H - 4));

    const bendCols = [
      2 + Math.floor(rng() * 2), // col 2..3
      6 + Math.floor(rng() * 2), // col 6..7
      10 + Math.floor(rng() * 2), // col 10..11
    ];
    const targetRows = [rMid1, rMid2, rEnd];

    let col = 0, row = rStart;
    const pushCell = (c, r) => {
      if (grid[r][c] === 0) {
        grid[r][c] = 1;
        path.push([c, r]);
      }
    };
    pushCell(col, row);

    for (let b = 0; b < bendCols.length; b++) {
      const targetC = bendCols[b];
      const targetR = targetRows[b];
      while (col < targetC) { col++; pushCell(col, row); }
      while (row !== targetR) {
        row += targetR > row ? 1 : -1;
        pushCell(col, row);
      }
    }
    while (col < W - 1) { col++; pushCell(col, row); }
    return { grid, path };
  }

  generateBiomeProps(grid, path, biomeId, seed) {
    const rng = Game.mulberry32(seed + 4242);
    const W = TS.CONFIG.GRID_W, H = TS.CONFIG.GRID_H;
    const catalog = TS.CONFIG.SCENERY[biomeId] || TS.CONFIG.SCENERY.ruins;

    // Remove previous scenery props from grid while keeping towers & path intact
    for (let r = 0; r < H; r++) {
      for (let c = 0; c < W; c++) {
        if (grid[r][c] && grid[r][c].isProp) grid[r][c] = 0;
      }
    }

    const pathDist = (c, r) => {
      let best = 99;
      for (const [pc, pr] of path) {
        const d = Math.hypot(c - pc, r - pr);
        if (d < best) best = d;
      }
      return best;
    };

    // Categorize empty cells: far pockets (ideal for Volcanoes/Ice Mountains/Lakes) vs edge/near cells
    const farCells = [];
    const midCells = [];
    for (let r = 0; r < H; r++) {
      for (let c = 0; c < W; c++) {
        if (grid[r][c] !== 0) continue;
        const d = pathDist(c, r);
        if (d >= 1.85) farCells.push([c, r]);
        else if (d >= 1.25) midCells.push([c, r]);
      }
    }

    const shuffle = (arr) => {
      for (let i = arr.length - 1; i > 0; i--) {
        const j = Math.floor(rng() * (i + 1));
        [arr[i], arr[j]] = [arr[j], arr[i]];
      }
    };
    shuffle(farCells);
    shuffle(midCells);

    const props = [];
    const used = new Set();
    const hasAdjacentProp = (c, r) => {
      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          if (used.has(`${c + dc},${r + dr}`)) return true;
        }
      }
      return false;
    };

    const addProp = (c, r, tpl) => {
      const prop = {
        isProp: true,
        col: c, row: r,
        kind: tpl.kind,
        name: tpl.name,
        icon: tpl.icon,
        desc: tpl.desc,
        clearable: tpl.clearable,
        clearCost: tpl.clearCost,
        scale: 0.90 + rng() * 0.22,
        rot: rng() * Math.PI * 2,
        seed: Math.floor(rng() * 10000),
      };
      grid[r][c] = prop;
      props.push(prop);
      used.add(`${c},${r}`);
    };

    // 1. Place 4–6 Major Biome Landmarks (Volcanoes, Ice Mountains, Lakes, Ancient Oaks, Ruin Arches) in far pockets
    const majorCount = Math.min(farCells.length, 6 + Math.floor(rng() * 2));
    let placedMajor = 0;
    for (const [c, r] of farCells) {
      if (placedMajor >= majorCount) break;
      if (hasAdjacentProp(c, r)) continue;
      const tpl = catalog.major[placedMajor % catalog.major.length];
      addProp(c, r, tpl);
      placedMajor++;
    }

    // 2. Place 8–11 Minor Clearable Scenery Props (Trees, Basalt Spires, Snow Pines, Ice Crystals, Ruin Pillars)
    const minorPool = [...farCells.filter(([c, r]) => !used.has(`${c},${r}`)), ...midCells];
    const targetMinor = 11 + Math.floor(rng() * 4);
    let placedMinor = 0;
    for (const [c, r] of minorPool) {
      if (placedMinor >= targetMinor) break;
      if (grid[r][c] !== 0) continue;
      if (hasAdjacentProp(c, r) && rng() < 0.65) continue;
      const tpl = catalog.minor[Math.floor(rng() * catalog.minor.length)];
      addProp(c, r, tpl);
      placedMinor++;
    }

    // Sort props top-to-bottom by row for clean 2.5D overlap
    props.sort((a, b) => a.row - b.row || a.col - b.col);
    return props;
  }

  clearInspectedProp() {
    const pr = this.inspectedProp;
    if (!pr || !pr.clearable) return;
    if (this.gold < pr.clearCost) return;
    this.gold -= pr.clearCost;
    this.grid[pr.row][pr.col] = 0;
    this.props = this.props.filter(p => p !== pr);
    this.inspectedProp = null;

    const T = TS.CONFIG.TILE;
    const cx = pr.col * T + T / 2, cy = pr.row * T + T / 2;
    const color = this.biomeId === 'glacial' ? '#aeeeff' : this.biomeId === 'volcanic' ? '#ff8a47' : '#8bc34a';
    this.fx.spawnParticles(cx, cy, color, 16, 105, 3.4);
    this.fx.spawnRing(cx, cy, 38, color);
    this.audio.playBuild();
    this.rebakeMap();
    this.log(`🪓 ${pr.name} removido de (${pr.col},${pr.row}) (-${pr.clearCost}g)`, 'info');
    this.renderTowerShop();
    this.renderInspector();
    this.syncHUD();
  }

  resetCampaign(goToGame = true) {
    this.mapSeed = Math.floor(1000 + Math.random() * 98000);
    const { grid, path } = this.generateGrid(this.mapSeed);
    this.grid = grid;
    this.path = path;
    this.wave = 0;
    this.gold = TS.CONFIG.START_GOLD;
    this.lives = TS.CONFIG.START_LIVES;
    this.score = 0;
    this.kills = 0;
    this.towers = [];
    this.enemies = [];
    this.projectiles = [];
    this.upgrades = [];
    this.spawnQueue = [];
    this.spawnTimer = 0;
    this.waveActive = false;
    this.selectedTowerType = null;
    this.inspectedTower = null;
    this.inspectedProp = null;
    this.props = this.generateBiomeProps(this.grid, this.path, this.biomeId, this.mapSeed);
    this.targetingSpell = null;
    this.spellCooldowns = { meteor: 0, blizzard: 0, edict: 0 };
    this.blizzardTimer = 0;
    this.blizzardTick = 0;
    this.edictTimer = 0;
    this.fx.decals = [];
    this.fx.meteors = [];
    this.fx.beams = [];
    this.logs = [];
    this._enemySeq = 1;
    this.paused = false;
    this._scoreSubmitted = false;

    this.rebakeMap();
    this.audio.setMood('calm');
    const bName = (TS.CONFIG.BIOMES[this.biomeId] || TS.CONFIG.BIOMES.ruins).name;
    this.log(`🗺️ ${bName} #${this.mapSeed} (${this.props.length} elementos de cenário)`, 'info');
    if (goToGame) {
      this.audio.unlock();
      this.screen = 'game';
      this.hideAllModals();
    }
    this.renderTowerShop();
    this.renderInspector();
    this.renderUpgradeChips();
    this.syncBossBar();
    this.syncSpellBar();
    this.syncHUD();
  }

  rebakeMap() {
    this.tex.bakeStaticMap(this.grid, this.path, this.biomeId, this.mapSeed, this.props);
  }

  getCost(baseCost) {
    return this.upgrades.includes('arcane_nexus') ? Math.round(baseCost * 0.8) : baseCost;
  }

  getSpellCooldown(id) {
    const base = TS.CONFIG.SPELLS[id].cooldown;
    return this.upgrades.includes('arcane_mastery') ? base * 0.75 : base;
  }

  getUpgradeCost(tw) {
    const spec = TS.CONFIG.TOWERS[tw.type];
    const mult = tw.level === 1 ? 0.75 : 1.25;
    return this.getCost(Math.round(spec.cost * mult));
  }

  getTowerStats(tw) {
    const base = TS.CONFIG.TOWERS[tw.type];
    const lv = tw.level;
    let dmg = base.damage * (1 + (lv - 1) * 0.55);
    let range = base.range + (lv - 1) * 0.35;
    let fireRate = base.fireRate * (1 + (lv - 1) * 0.14);
    if (this.edictTimer > 0) fireRate *= 1.35;

    let slowAmount = base.slowAmount || 0;
    let slowDuration = base.slowDuration || 0;
    let splashRadius = base.splashRadius || 0;
    let splashRatio = base.splashRatio || 0;
    let chainCount = 0;
    let shots = 1;

    if (tw.type === 'archer') {
      if (this.upgrades.includes('iron_arrows')) dmg *= 1.25;
      if (this.upgrades.includes('double_shot')) shots = 2;
    }
    if (tw.type === 'mage') {
      if (this.upgrades.includes('mana_surge')) dmg *= 1.40;
      if (this.upgrades.includes('chain_lightning')) chainCount = 3;
    }
    if (tw.type === 'frost' && this.upgrades.includes('permafrost')) {
      slowAmount = 0.60; slowDuration = 3.2;
    }
    if (tw.type === 'ballista' && this.upgrades.includes('explosive_tip')) {
      splashRadius = 1.25; splashRatio = 0.55;
    }
    if (tw.type === 'cannon' && this.upgrades.includes('titan_barrel')) {
      dmg *= 1.75; splashRadius = 2.2;
    }

    return {
      damage: Math.round(dmg),
      dmgType: base.dmgType,
      range, fireRate, slowAmount, slowDuration,
      splashRadius, splashRatio, chainCount, shots,
    };
  }

  // ── Active Spells (Q / W / E) ──
  triggerSpell(id) {
    if (this.screen !== 'game' || this.paused) return;
    if (this.spellCooldowns[id] > 0) return;
    this.audio.unlock();

    if (id === 'meteor') {
      this.targetingSpell = this.targetingSpell === 'meteor' ? null : 'meteor';
      if (this.targetingSpell) {
        this.selectedTowerType = null;
        this.inspectedTower = null; this.inspectedProp = null;
        this.canvas.style.cursor = 'crosshair';
        this.renderTowerShop();
        this.renderInspector();
      } else {
        this.canvas.style.cursor = 'default';
      }
      this.syncSpellBar();
      return;
    }

    if (id === 'blizzard') {
      const spec = TS.CONFIG.SPELLS.blizzard;
      this.spellCooldowns.blizzard = this.getSpellCooldown('blizzard');
      this.blizzardTimer = spec.duration;
      this.blizzardTick = 0;
      this.audio.playBlizzard();
      this.fx.addShake(5);
      for (const e of this.enemies) {
        if (!e.alive) continue;
        const slow = e.boss ? 0.5 : 0.75;
        e.slowFactor = Math.min(e.slowFactor, 1 - slow);
        e.slowTimer = Math.max(e.slowTimer, spec.duration);
        // Interrupt summoner timers
        if (e.summoner) e.summonTimer = Math.max(e.summonTimer, 3.0);
      }
      this.log('❄️ NEVASCA GLOBAL! Horda congelada e invocações interrompidas!', 'info');
      this.syncSpellBar();
      return;
    }

    if (id === 'edict') {
      const spec = TS.CONFIG.SPELLS.edict;
      this.spellCooldowns.edict = this.getSpellCooldown('edict');
      this.edictTimer = spec.duration;
      const bonus = 55 + Math.max(1, this.wave) * 10;
      this.gold += bonus;
      for (const e of this.enemies) {
        if (e.alive) e.goldMarked = true;
      }
      this.audio.playGoldenEdict();
      this.fx.spawnText(this.renderer.W / 2, 110, `👑 ÉDITO DOURADO! +${bonus}g`, '#ffd966', 20);
      this.log(`👑 Édito Dourado! +${bonus}g, inimigos dão 2× ouro e torres +35% vel.!`, 'gold');
      this.renderTowerShop();
      this.renderInspector();
      this.syncSpellBar();
      this.syncHUD();
    }
  }

  castMeteorAt(x, y) {
    const T = TS.CONFIG.TILE;
    const radPx = TS.CONFIG.SPELLS.meteor.radius * T;
    this.targetingSpell = null;
    this.canvas.style.cursor = 'default';
    this.spellCooldowns.meteor = this.getSpellCooldown('meteor');
    const dmg = 230 + Math.max(1, this.wave) * 38;

    this.log('☄️ CHUVA DE METEOROS invocada sobre a arena!', 'magic');
    for (let i = 0; i < 5; i++) {
      const ang = (i / 5) * Math.PI * 2 + Math.random() * 0.6;
      const dist = i === 0 ? 0 : (0.28 + Math.random() * 0.55) * radPx;
      const mx = Math.max(30, Math.min(this.renderer.W - 30, x + Math.cos(ang) * dist));
      const my = Math.max(30, Math.min(this.renderer.H - 30, y + Math.sin(ang) * dist));

      this.fx.spawnMeteor(mx, my, i * 0.16, (ix, iy) => {
        this.audio.playMeteorImpact();
        this.fx.addShake(8.5);
        this.fx.spawnRing(ix, iy, radPx * 0.72, '#ff7b29');
        this.fx.spawnParticles(ix, iy, '#ff9a38', 22, 165, 4.2);
        this.fx.spawnDecal(ix, iy, 'lava', 44, 3.8);
        for (const e of this.enemies) {
          if (!e.alive) continue;
          if (Math.hypot(e.x - ix, e.y - iy) <= radPx * 0.85) {
            this.applyDamage(e, dmg, 'magic', '#ff9d42');
          }
        }
      });
    }
    this.syncSpellBar();
  }

  canPlaceAt(c, r) {
    if (c < 0 || c >= TS.CONFIG.GRID_W || r < 0 || r >= TS.CONFIG.GRID_H) return false;
    return this.grid[r][c] === 0;
  }

  placeTower(c, r) {
    if (!this.selectedTowerType || !this.canPlaceAt(c, r)) return;
    const spec = TS.CONFIG.TOWERS[this.selectedTowerType];
    const cost = this.getCost(spec.cost);
    if (this.gold < cost) return;

    const tw = {
      id: Date.now() + Math.random(),
      type: spec.id, col: c, row: r, level: 1, spent: cost,
      cooldown: 0, angle: 0, recoil: 0, stunTimer: 0, priority: 'first',
    };
    this.grid[r][c] = tw;
    this.towers.push(tw);
    this.gold -= cost;
    this.inspectedTower = tw;

    const T = TS.CONFIG.TILE;
    this.fx.spawnRing(c * T + T / 2, r * T + T / 2, 42, '#ffd966');
    this.fx.spawnParticles(c * T + T / 2, r * T + T / 2, '#ffd966', 12, 70, 2.8);
    this.audio.playBuild();
    this.log(`🏰 ${spec.name} erguida em (${c},${r})`, 'gold');

    if (this.gold < cost) this.selectedTowerType = null;
    this.renderTowerShop();
    this.renderInspector();
    this.syncHUD();
  }

  upgradeInspectedTower() {
    const tw = this.inspectedTower;
    if (!tw || tw.level >= TS.CONFIG.MAX_TOWER_LEVEL) return;
    const cost = this.getUpgradeCost(tw);
    if (this.gold < cost) return;
    this.gold -= cost; tw.spent += cost; tw.level++;
    const T = TS.CONFIG.TILE;
    this.fx.spawnRing(tw.col * T + T / 2, tw.row * T + T / 2, 54, '#38d9f5');
    this.fx.spawnParticles(tw.col * T + T / 2, tw.row * T + T / 2, '#ffd966', 18, 95, 3);
    this.audio.playUpgrade();
    this.log(`⬆️ ${TS.CONFIG.TOWERS[tw.type].name} evoluiu para Nível ${tw.level}!`, 'info');
    this.renderTowerShop();
    this.renderInspector();
    this.syncHUD();
  }

  sellInspectedTower() {
    const tw = this.inspectedTower;
    if (!tw) return;
    const refund = Math.round(tw.spent * TS.CONFIG.SELL_RATIO);
    this.gold += refund;
    this.grid[tw.row][tw.col] = 0;
    this.towers = this.towers.filter(t => t !== tw);
    this.inspectedTower = null; this.inspectedProp = null;
    const T = TS.CONFIG.TILE;
    this.fx.spawnText(tw.col * T + T / 2, tw.row * T + T / 2, `+${refund}g`, '#ffd966', 15);
    this.log(`💰 Torre vendida (+${refund}g)`, 'gold');
    this.renderTowerShop();
    this.renderInspector();
    this.syncHUD();
  }

  buildWaveQueue(wave) {
    let pool;
    if (wave <= 2)       pool = ['goblin', 'goblin', 'goblin', 'skeleton'];
    else if (wave <= 4)  pool = ['goblin', 'skeleton', 'skeleton', 'orc', 'armored_knight'];
    else if (wave <= 7)  pool = ['skeleton', 'orc', 'armored_knight', 'armored_knight', 'wraith', 'necromancer'];
    else if (wave <= 10) pool = ['orc', 'armored_knight', 'wraith', 'necromancer', 'obsidian_golem'];
    else if (wave <= 13) pool = ['armored_knight', 'wraith', 'necromancer', 'obsidian_golem', 'troll'];
    else                 pool = ['armored_knight', 'necromancer', 'obsidian_golem', 'troll', 'wraith'];

    const count = Math.min(34, 8 + wave * 2);
    const q = [];
    for (let i = 0; i < count; i++) q.push(pool[Math.floor(Math.random() * pool.length)]);
    if (wave === 5) q.push('obsidian_golem');
    if (wave === 8 || wave === 13) q.push('lich_king');
    if (wave === 11) q.push('troll', 'necromancer');
    if (wave === TS.CONFIG.MAX_WAVES) q.push('lich_king', 'dragon');
    return q;
  }

  startWave() {
    if (this.waveActive || this.screen !== 'game') return;
    if (this.wave >= TS.CONFIG.MAX_WAVES) return;
    this.audio.unlock();
    this.wave++;
    this.spawnQueue = this.buildWaveQueue(this.wave);
    this.spawnTimer = 0.25;
    this.waveActive = true;
    const hasBoss = this.spawnQueue.includes('lich_king') || this.spawnQueue.includes('dragon');
    this.audio.setMood(hasBoss ? 'boss' : 'battle');
    this.log(`⚔️ Onda ${this.wave}/${TS.CONFIG.MAX_WAVES} iniciada (${this.spawnQueue.length} inimigos)`, 'danger');
    if (hasBoss) this.log('☠️ ALERTA: Um Chefe das Trevas marcha nesta onda!', 'magic');
    this.syncHUD();
  }

  spawnEnemy(type, pathIdx = 0, progress = 0) {
    const spec = TS.CONFIG.ENEMIES[type];
    const scale = 1 + (this.wave - 1) * 0.16;
    const hp = Math.round(spec.hp * scale);
    const goldMult = this.upgrades.includes('gold_rush') ? 1.5 : 1.0;
    const T = TS.CONFIG.TILE;
    const safeIdx = Math.min(pathIdx, this.path.length - 2);
    const [c1, r1] = this.path[safeIdx];
    const [c2, r2] = this.path[safeIdx + 1];
    const enemy = {
      id: this._enemySeq++,
      type, name: spec.name,
      hp, hpMax: hp,
      speed: spec.speed,
      reward: Math.round(spec.reward * goldMult),
      radius: spec.radius,
      color: spec.color, accent: spec.accent,
      livesCost: spec.livesCost,
      armor: spec.armor || 0,
      boss: !!spec.boss,
      bossTitle: spec.bossTitle || '',
      summoner: !!spec.summoner,
      summonCd: spec.summonCd || 6,
      summonTimer: (spec.summonCd || 6) * 0.65,
      splitsInto: spec.splitsInto || null,
      regenPct: spec.regenPct || 0,
      hasArcaneShield: !!spec.hasArcaneShield,
      shieldThresholds: spec.hasArcaneShield ? [0.68, 0.34] : [],
      shieldHp: 0,
      shieldMax: 0,
      stunsTowers: !!spec.stunsTowers,
      breathTimer: 4.5,
      pathIdx: safeIdx,
      progress,
      x: (c1 + (c2 - c1) * progress) * T + T / 2,
      y: (r1 + (r2 - r1) * progress) * T + T / 2,
      slowTimer: 0, slowFactor: 1, hitFlash: 0,
      goldMarked: this.edictTimer > 0,
      alive: true,
    };
    this.enemies.push(enemy);
    if (enemy.boss) {
      this.audio.playBossRoar();
      this.audio.setMood('boss');
      this.fx.addShake(10);
      this.fx.spawnRing(enemy.x, enemy.y, 75, enemy.accent);
      this.log(`👑 ${enemy.name}, ${enemy.bossTitle}, entrou na arena!`, 'magic');
    }
    return enemy;
  }

  loop(now) {
    const rawDt = Math.min(0.05, (now - this._lastTime) / 1000);
    this._lastTime = now;
    const dt = (this.screen === 'game' && !this.paused) ? rawDt * this.speedMult : 0;

    if (dt > 0) this.update(dt);
    this.fx.update(dt, rawDt, this.renderer.W, this.renderer.H, this.blizzardTimer > 0);
    this.renderer.render(this, now / 1000);

    requestAnimationFrame((t) => this.loop(t));
  }

  update(dt) {
    const T = TS.CONFIG.TILE;

    // 0. Cooldowns & Global Spell Effects
    for (const k of ['meteor', 'blizzard', 'edict']) {
      if (this.spellCooldowns[k] > 0) this.spellCooldowns[k] = Math.max(0, this.spellCooldowns[k] - dt);
    }

    if (this.blizzardTimer > 0) {
      this.blizzardTimer = Math.max(0, this.blizzardTimer - dt);
      this.blizzardTick += dt;
      if (this.blizzardTick >= 0.65) {
        this.blizzardTick = 0;
        const frostDmg = 22 + this.wave * 5;
        for (const e of this.enemies) {
          if (!e.alive) continue;
          const slow = e.boss ? 0.5 : 0.75;
          e.slowFactor = Math.min(e.slowFactor, 1 - slow);
          e.slowTimer = Math.max(e.slowTimer, 1.0);
          this.applyDamage(e, frostDmg, 'magic', '#9ef4ff');
        }
      }
    }

    if (this.edictTimer > 0) {
      this.edictTimer = Math.max(0, this.edictTimer - dt);
    }

    // Lava Crater DoT
    for (const d of this.fx.decals) {
      if (d.type !== 'lava') continue;
      d.tick += dt;
      if (d.tick >= 0.45) {
        d.tick = 0;
        const burn = 26 + this.wave * 6;
        for (const e of this.enemies) {
          if (e.alive && Math.hypot(e.x - d.x, e.y - d.y) <= d.radius + e.radius) {
            this.applyDamage(e, burn, 'magic', '#ff9d42');
          }
        }
      }
    }

    // 1. Spawn queue
    if (this.waveActive && this.spawnQueue.length > 0) {
      this.spawnTimer -= dt;
      if (this.spawnTimer <= 0) {
        this.spawnEnemy(this.spawnQueue.shift());
        this.spawnTimer = Math.max(0.32, 0.88 - this.wave * 0.03);
      }
    }

    // 2. Move enemies & process special enemy mechanics
    const lastIdx = this.path.length - 1;
    const spawnedMidTick = [];
    for (const e of this.enemies) {
      if (!e.alive) continue;
      if (e.hitFlash > 0) e.hitFlash = Math.max(0, e.hitFlash - dt);
      if (e.slowTimer > 0) {
        e.slowTimer -= dt;
        if (e.slowTimer <= 0) e.slowFactor = 1;
      }

      // Troll HP Regeneration
      if (e.regenPct > 0 && e.hp < e.hpMax) {
        e.hp = Math.min(e.hpMax, e.hp + e.hpMax * e.regenPct * dt);
      }

      // Necromancer / Lich King Summoning
      if (e.summoner && this.blizzardTimer <= 0) {
        e.summonTimer -= dt;
        if (e.summonTimer <= 0) {
          e.summonTimer = e.summonCd;
          this.audio.playNecroSummon();
          this.fx.spawnDecal(e.x, e.y, 'necro_rune', 34, 1.4);
          this.fx.spawnParticles(e.x, e.y, '#52ff9e', 14, 80, 3);
          this.fx.spawnText(e.x, e.y - 26, '☠️ INVOCAR!', '#6effb3', 12);
          spawnedMidTick.push({ type: 'skeleton', idx: e.pathIdx, prog: Math.min(0.9, e.progress + 0.15) });
          spawnedMidTick.push({ type: 'skeleton', idx: e.pathIdx, prog: Math.max(0, e.progress - 0.12) });
        }
      }

      // Dragon Tower-Stun Fire Breath
      if (e.stunsTowers && this.towers.length > 0 && this.blizzardTimer <= 0) {
        e.breathTimer -= dt;
        if (e.breathTimer <= 0) {
          e.breathTimer = 5.2;
          let closestTw = null, bestD = 3.2 * T;
          for (const tw of this.towers) {
            if (tw.stunTimer > 0) continue;
            const d = Math.hypot(tw.col * T + T / 2 - e.x, tw.row * T + T / 2 - e.y);
            if (d < bestD) { bestD = d; closestTw = tw; }
          }
          if (closestTw) {
            closestTw.stunTimer = 2.6;
            const tx = closestTw.col * T + T / 2, ty = closestTw.row * T + T / 2;
            this.audio.playTowerStun();
            this.fx.spawnBeam(e.x, e.y, tx, ty, '#ff5e1a', 11, 0.45);
            this.fx.spawnParticles(tx, ty, '#ff8038', 16, 100, 3.5);
            this.fx.spawnText(tx, ty - 24, '🔥 ATORDOADA!', '#ff9d5c', 12);
          }
        }
      }

      e.progress += e.speed * e.slowFactor * dt;
      while (e.progress >= 1 && e.pathIdx < lastIdx) { e.progress -= 1; e.pathIdx++; }

      if (e.pathIdx >= lastIdx) {
        e.alive = false;
        this.lives = Math.max(0, this.lives - e.livesCost);
        this.fx.addShake(e.boss ? 12 : 6);
        this.fx.spawnRing(e.x, e.y, 46, '#e04848');
        this.audio.playGateHit();
        this.log(`🚨 ${e.name} invadiu o castelo! (-${e.livesCost} vida)`, 'danger');
        if (this.lives <= 0) { this.endGame(false); return; }
        continue;
      }

      const [c1, r1] = this.path[e.pathIdx];
      const [c2, r2] = this.path[e.pathIdx + 1];
      e.x = (c1 + (c2 - c1) * e.progress) * T + T / 2;
      e.y = (r1 + (r2 - r1) * e.progress) * T + T / 2;
    }

    for (const s of spawnedMidTick) {
      this.spawnEnemy(s.type, s.idx, s.prog);
    }

    // 3. Towers aim & fire
    for (const tw of this.towers) {
      tw.recoil = Math.max(0, tw.recoil - dt * 5);
      tw.cooldown = Math.max(0, tw.cooldown - dt);
      if (tw.stunTimer > 0) { tw.stunTimer = Math.max(0, tw.stunTimer - dt); continue; }

      const stats = this.getTowerStats(tw);
      const tx = tw.col * T + T / 2, ty = tw.row * T + T / 2;
      const target = this.pickTarget(tw, tx, ty, stats.range * T);
      if (!target) continue;

      tw.angle = Math.atan2(target.y - ty, target.x - tx);
      if (tw.cooldown > 0) continue;

      tw.cooldown = 1 / stats.fireRate;
      tw.recoil = 1;
      this.audio.playShoot(tw.type);

      const spec = TS.CONFIG.TOWERS[tw.type];
      for (let s = 0; s < stats.shots; s++) {
        const offset = stats.shots === 2 ? (s === 0 ? -6 : 6) : 0;
        this.projectiles.push({
          type: tw.type,
          x: tx + Math.cos(tw.angle) * 16 - Math.sin(tw.angle) * offset,
          y: ty + Math.sin(tw.angle) * 16 + Math.cos(tw.angle) * offset,
          tx: target.x, ty: target.y, angle: tw.angle, target,
          speed: spec.projSpeed * T, glow: spec.glow, lightColor: spec.lightColor,
          stats, trail: [], alive: true,
        });
      }
    }

    // 4. Move projectiles & resolve impacts
    for (const p of this.projectiles) {
      if (!p.alive) continue;
      if (p.target && p.target.alive) { p.tx = p.target.x; p.ty = p.target.y; }
      const dx = p.tx - p.x, dy = p.ty - p.y;
      const dist = Math.hypot(dx, dy);
      const step = p.speed * dt;
      p.angle = Math.atan2(dy, dx);
      p.trail.push({ x: p.x, y: p.y });
      if (p.trail.length > 6) p.trail.shift();

      if (dist <= step + 8) {
        this.onProjectileHit(p);
        p.alive = false;
      } else {
        p.x += (dx / dist) * step; p.y += (dy / dist) * step;
      }
    }

    this.projectiles = this.projectiles.filter(p => p.alive);
    this.enemies = this.enemies.filter(e => e.alive);

    // 5. Wave completion
    if (this.waveActive && this.spawnQueue.length === 0 && this.enemies.length === 0 && this.projectiles.length === 0) {
      this.waveActive = false;
      this.audio.setMood('calm');
      const bonus = 50 + this.wave * 16;
      this.gold += bonus;
      this.score += bonus * 5;
      this.audio.playWaveClear();
      this.log(`🏆 Onda ${this.wave} concluída! Bônus +${bonus}g`, 'gold');

      if (this.wave >= TS.CONFIG.MAX_WAVES) { this.endGame(true); return; }

      const avail = TS.CONFIG.UPGRADES.filter(u => !this.upgrades.includes(u.id));
      if (avail.length > 0) this.openUpgradeModal(avail);
      else if (this.autoWave) this.autoWaveTimer = 1.6;
      this.renderTowerShop();
    }

    if (!this.waveActive && this.autoWave && this.screen === 'game' && this.wave > 0) {
      this.autoWaveTimer -= dt;
      if (this.autoWaveTimer <= 0) this.startWave();
    }

    this.syncBossBar();
    this.syncSpellBar();
    this.syncHUD();
  }

  pickTarget(tw, tx, ty, rangePx) {
    let best = null, bestScore = -Infinity;
    for (const e of this.enemies) {
      if (!e.alive) continue;
      const d = Math.hypot(e.x - tx, e.y - ty);
      if (d > rangePx) continue;
      let sc = tw.priority === 'strong' ? e.hp : tw.priority === 'close' ? -d : (e.pathIdx + e.progress);
      if (sc > bestScore) { bestScore = sc; best = e; }
    }
    return best;
  }

  applyDamage(enemy, rawDmg, dmgType, hitColor) {
    if (!enemy || !enemy.alive) return;

    // Damage type vs Armor calculation
    let finalDmg = rawDmg;
    let resisted = false;
    if (dmgType === 'physical' && enemy.armor > 0) {
      const effectiveArmor = this.upgrades.includes('armor_shred') ? enemy.armor * 0.6 : enemy.armor;
      finalDmg = Math.max(4, Math.round(rawDmg * (1 - effectiveArmor)));
      if (effectiveArmor >= 0.4) resisted = true;
    } else if (dmgType === 'piercing' && enemy.armor >= 0.4) {
      finalDmg = Math.round(rawDmg * 1.25); // Piercing bonus vs armored!
    }

    // Lich Arcane Shield absorption
    if (enemy.shieldHp > 0) {
      const absorbed = Math.min(enemy.shieldHp, finalDmg);
      enemy.shieldHp -= absorbed;
      finalDmg -= absorbed;
      this.fx.spawnText(enemy.x, enemy.y - enemy.radius - 8, `🛡️-${absorbed}`, '#8ef4ff', 12);
      if (finalDmg <= 0) { enemy.hitFlash = 0.08; return; }
    }

    enemy.hp -= finalDmg;
    enemy.hitFlash = 0.14;
    const label = resisted ? `-${finalDmg}🛡️` : `-${finalDmg}`;
    this.fx.spawnText(enemy.x, enemy.y - enemy.radius - 6, label, resisted ? '#aab3c5' : hitColor, 13);

    // Lich Boss Arcane Shield Trigger
    if (enemy.hasArcaneShield && enemy.alive && enemy.shieldThresholds.length > 0) {
      const pct = enemy.hp / enemy.hpMax;
      if (pct <= enemy.shieldThresholds[0]) {
        enemy.shieldThresholds.shift();
        enemy.shieldMax = Math.round(enemy.hpMax * 0.18);
        enemy.shieldHp = enemy.shieldMax;
        this.fx.spawnRing(enemy.x, enemy.y, 65, '#8ef4ff');
        this.log('🔮 O Senhor Lich ergueu um Escudo Arcano!', 'magic');
      }
    }

    if (enemy.hp <= 0) {
      enemy.alive = false;
      const mult = (enemy.goldMarked || this.edictTimer > 0) ? 2 : 1;
      const earned = enemy.reward * mult;
      this.gold += earned;
      this.score += enemy.reward * 10;
      this.kills++;
      this.audio.playKill();
      this.fx.spawnParticles(enemy.x, enemy.y, enemy.accent, enemy.boss ? 34 : 12, enemy.boss ? 175 : 95, enemy.boss ? 4.8 : 3);
      this.fx.spawnText(enemy.x, enemy.y - 24, `+${earned}g`, '#ffd966', mult > 1 ? 15 : 13);
      if (enemy.boss) {
        this.fx.addShake(11);
        this.log(`🏆 CHEFE DERROTADO: ${enemy.name}! (+${earned}g)`, 'gold');
      }
      // Obsidian Golem splits into 2 fast shards on death!
      if (enemy.splitsInto) {
        this.fx.spawnRing(enemy.x, enemy.y, 44, '#ff6f3c');
        this.spawnEnemy(enemy.splitsInto, enemy.pathIdx, Math.min(0.95, enemy.progress + 0.12));
        this.spawnEnemy(enemy.splitsInto, enemy.pathIdx, Math.max(0, enemy.progress - 0.10));
      }
      this.renderTowerShop();
    }
  }

  onProjectileHit(p) {
    const T = TS.CONFIG.TILE;
    const s = p.stats;
    const primary = p.target && p.target.alive ? p.target : null;

    if (primary) {
      this.applyDamage(primary, s.damage, s.dmgType, p.glow);
      if (s.slowAmount > 0 && primary.alive) {
        primary.slowFactor = Math.min(primary.slowFactor, 1 - s.slowAmount);
        primary.slowTimer = Math.max(primary.slowTimer, s.slowDuration);
      }
    }

    if (s.splashRadius > 0) {
      const radPx = s.splashRadius * T;
      this.fx.spawnRing(p.tx, p.ty, radPx * 0.72, p.glow);
      this.fx.spawnParticles(p.tx, p.ty, p.glow, p.type === 'cannon' ? 18 : 10, 125, 3.6);
      if (p.type === 'cannon') {
        this.audio.playExplosion();
        this.fx.addShake(4.2);
        this.fx.spawnDecal(p.tx, p.ty, 'scorch', 26, 4.5);
      }
      const splashDmg = Math.round(s.damage * s.splashRatio);
      for (const e of this.enemies) {
        if (!e.alive || e === primary) continue;
        if (Math.hypot(e.x - p.tx, e.y - p.ty) <= radPx) {
          this.applyDamage(e, splashDmg, s.dmgType, p.glow);
        }
      }
    } else {
      this.fx.spawnParticles(p.tx, p.ty, p.glow, 6, 65, 2.4);
    }

    if (s.chainCount > 0) {
      let prevX = p.tx, prevY = p.ty;
      const hitSet = new Set(primary ? [primary] : []);
      let jumps = 0;
      for (const e of this.enemies) {
        if (!e.alive || hitSet.has(e)) continue;
        if (Math.hypot(e.x - prevX, e.y - prevY) <= 2.35 * T) {
          this.fx.spawnLightning(prevX, prevY, e.x, e.y, '#e4b8ff');
          this.applyDamage(e, Math.round(s.damage * 0.65), 'magic', '#e4b8ff');
          hitSet.add(e);
          prevX = e.x; prevY = e.y;
          if (++jumps >= s.chainCount) break;
        }
      }
    }
  }

  openUpgradeModal(avail) {
    this.screen = 'upgrade';
    const picks = [...avail].sort(() => Math.random() - 0.5).slice(0, 3);
    const grid = document.getElementById('upgradeCards');
    grid.innerHTML = '';
    picks.forEach((u) => {
      const btn = document.createElement('button');
      btn.className = 'upg-card';
      btn.innerHTML = `<span class="icon">${u.icon}</span><span class="name">${u.name}</span><span class="desc">${u.desc}</span>`;
      btn.onclick = () => {
        this.upgrades.push(u.id);
        if (u.id === 'fortify') this.lives += 3;
        this.audio.playUpgrade();
        this.log(`✨ Relíquia adquirida: ${u.name}`, 'info');
        this.screen = 'game';
        document.getElementById('upgradeModal').classList.add('hidden');
        this.renderUpgradeChips();
        this.renderTowerShop();
        this.renderInspector();
        this.syncHUD();
        if (this.autoWave) this.autoWaveTimer = 1.4;
      };
      grid.appendChild(btn);
    });
    document.getElementById('upgradeWaveInfo').textContent = `Onda ${this.wave} superada · Ouro: ${this.gold}g · Score: ${this.score.toLocaleString('pt-BR')}`;
    document.getElementById('upgradeModal').classList.remove('hidden');
  }

  endGame(victory) {
    this.screen = victory ? 'victory' : 'gameover';
    this.waveActive = false;
    this.audio.setMood('calm');
    if (this.score > this.highScore) {
      this.highScore = this.score;
      localStorage.setItem('ts_ruinas_highscore', String(this.highScore));
    }
    document.getElementById('endTitle').textContent = victory ? '🏆 VITÓRIA ETERNA 🏆' : '💀 RUÍNAS CAÍDAS 💀';
    document.getElementById('endTitle').style.color = victory ? '#ffd966' : '#e04848';
    document.getElementById('endSub').textContent = victory
      ? 'Você derrotou o Senhor Lich, o Dragão Ancião e salvou o portão sagrado!'
      : 'As trevas atravessaram o portão do castelo.';
    document.getElementById('endStats').innerHTML = `
      <div class="stat-pill"><span class="label">Onda</span><span class="val">${this.wave}/${TS.CONFIG.MAX_WAVES}</span></div>
      <div class="stat-pill score"><span class="label">Score</span><span class="val">${this.score.toLocaleString('pt-BR')}</span></div>
      <div class="stat-pill"><span class="label">Recorde</span><span class="val">${this.highScore.toLocaleString('pt-BR')}</span></div>
      <div class="stat-pill"><span class="label">Abates</span><span class="val">${this.kills}</span></div>
    `;
    const nameIn = document.getElementById('playerNameInput');
    nameIn.value = this.lb.getSavedPlayerName();
    const submitBtn = document.getElementById('btnSubmitScore');
    submitBtn.disabled = false;
    submitBtn.textContent = '🏆 Registrar no Ranking';
    document.getElementById('submitFeedback').textContent = '';
    document.getElementById('endModal').classList.remove('hidden');
  }

  async openLeaderboard() {
    document.getElementById('leaderboardModal').classList.remove('hidden');
    const tbody = document.getElementById('lbBody');
    const status = document.getElementById('lbStatus');
    tbody.innerHTML = '<tr><td colspan="5" style="text-align:center;color:var(--text-dim);">Carregando ranking...</td></tr>';

    const { mode, rows, error } = await this.lb.fetchTopScores(15);
    status.className = `lb-status ${mode === 'global' ? '' : 'local'}`;
    status.textContent = mode === 'global'
      ? '🌐 Ranking Global Online (Supabase)'
      : `💾 Ranking Local${error ? ' · ' + error : ' (Configure Supabase para Global)'}`;

    if (!rows || rows.length === 0) {
      tbody.innerHTML = '<tr><td colspan="5" style="text-align:center;color:var(--text-dim);">Nenhuma pontuação registrada ainda.</td></tr>';
      return;
    }

    const biomeIcons = { ruins: '🏰 Ruínas', volcanic: '🌋 Abismo', glacial: '❄️ Glacial' };
    tbody.innerHTML = rows.map((r, i) => `
      <tr>
        <td>${i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : '#' + (i + 1)}</td>
        <td>${String(r.player_name || 'Anônimo').replace(/</g, '&lt;')}</td>
        <td style="font-family:Cinzel,serif;font-weight:700;">${Number(r.score || 0).toLocaleString('pt-BR')}</td>
        <td>Onda ${r.wave || 0}/15</td>
        <td>${biomeIcons[r.biome] || '🏰 Ruínas'}</td>
      </tr>
    `).join('');
  }

  hideAllModals() {
    ['menuModal', 'upgradeModal', 'endModal', 'leaderboardModal'].forEach(id => {
      document.getElementById(id).classList.add('hidden');
    });
  }

  log(msg, cls = '') {
    this.logs.unshift({ msg, cls });
    if (this.logs.length > 40) this.logs.pop();
    const box = document.getElementById('combatLog');
    if (box) box.innerHTML = this.logs.map(l => `<div class="entry ${l.cls}">${l.msg}</div>`).join('');
  }

  syncBossBar() {
    const bar = document.getElementById('bossBar');
    const boss = this.enemies.find(e => e.alive && e.boss);
    if (!boss) { bar.classList.add('hidden'); return; }
    bar.classList.remove('hidden');
    document.getElementById('bossName').textContent = `☠️ ${boss.name} — ${boss.bossTitle}`;
    const shieldTxt = boss.shieldHp > 0 ? ` (+${Math.round(boss.shieldHp)} 🛡️)` : '';
    document.getElementById('bossHpText').textContent = `${Math.max(0, Math.round(boss.hp)).toLocaleString('pt-BR')} / ${boss.hpMax.toLocaleString('pt-BR')}${shieldTxt}`;
    document.getElementById('bossHpFill').style.width = `${Math.max(0, (boss.hp / boss.hpMax) * 100)}%`;
    document.getElementById('bossShieldFill').style.width = boss.shieldMax > 0
      ? `${Math.min(100, (boss.shieldHp / boss.shieldMax) * 100)}%` : '0%';
  }

  syncSpellBar() {
    for (const id of ['meteor', 'blizzard', 'edict']) {
      const btn = document.getElementById(`spell_${id}`);
      const cdEl = document.getElementById(`spellCd_${id}`);
      const tmEl = document.getElementById(`spellTimer_${id}`);
      const cd = this.spellCooldowns[id];
      const maxCd = this.getSpellCooldown(id);
      const onCd = cd > 0;
      btn.classList.toggle('on-cd', onCd);
      btn.classList.toggle('casting', this.targetingSpell === id);
      btn.disabled = onCd;
      cdEl.style.width = onCd ? `${Math.min(100, (cd / maxCd) * 100)}%` : '0%';
      tmEl.textContent = onCd ? `${Math.ceil(cd)}s` : (this.targetingSpell === id ? 'MIRA' : 'PRONTO');
    }
  }

  syncHUD() {
    document.getElementById('hudWave').textContent = `${this.wave}/${TS.CONFIG.MAX_WAVES}`;
    document.getElementById('hudLives').textContent = this.lives;
    document.getElementById('hudGold').textContent = `${this.gold}g`;
    document.getElementById('hudScore').textContent = this.score.toLocaleString('pt-BR');
    document.getElementById('hudKills').textContent = this.kills;
    document.getElementById('hudRem').textContent = this.waveActive ? (this.spawnQueue.length + this.enemies.length) : 0;
    document.getElementById('mapSeedLabel').textContent = `Mapa #${this.mapSeed}`;
    document.getElementById('highScoreLabel').textContent = `Recorde: ${this.highScore.toLocaleString('pt-BR')}`;

    const waveBtn = document.getElementById('btnStartWave');
    waveBtn.disabled = this.waveActive || this.wave >= TS.CONFIG.MAX_WAVES;
    waveBtn.textContent = this.waveActive
      ? `⚔️ Onda ${this.wave} em curso...`
      : `⚔️ Iniciar Onda ${Math.min(TS.CONFIG.MAX_WAVES, this.wave + 1)}`;
  }

  renderTowerShop() {
    const list = document.getElementById('towerList');
    list.innerHTML = '';
    Object.values(TS.CONFIG.TOWERS).forEach((t) => {
      const cost = this.getCost(t.cost);
      const canAfford = this.gold >= cost;
      const sel = this.selectedTowerType === t.id;
      const btn = document.createElement('button');
      btn.className = `tower-item ${sel ? 'selected' : ''} ${!canAfford ? 'disabled' : ''}`;
      btn.innerHTML = `
        <div class="tower-swatch" style="box-shadow: inset 0 0 12px ${t.color}55">${t.icon}</div>
        <div class="tower-meta">
          <div class="name">
            ${t.name}
            <span class="hotkey">${t.hotkey}</span>
            <span class="dmg-tag dmg-${t.dmgType}">${t.dmgLabel}</span>
          </div>
          <div class="desc">${t.desc}</div>
        </div>
        <div class="tower-cost">${cost}g</div>
      `;
      btn.onclick = () => {
        if (!canAfford) return;
        this.targetingSpell = null;
        this.selectedTowerType = sel ? null : t.id;
        if (this.selectedTowerType) { this.inspectedTower = null; this.inspectedProp = null; }
        this.canvas.style.cursor = this.selectedTowerType ? 'crosshair' : 'default';
        this.renderTowerShop();
        this.renderInspector();
        this.syncSpellBar();
      };
      list.appendChild(btn);
    });
  }

  renderInspector() {
    const body = document.getElementById('inspectorBody');
    const empty = document.getElementById('inspectorEmpty');
    const propBox = document.getElementById('inspectorProp');
    const tw = this.inspectedTower;
    const pr = this.inspectedProp;

    if (pr) {
      body.style.display = 'none';
      empty.style.display = 'none';
      propBox.style.display = 'flex';
      document.getElementById('inspTitle').textContent = `${pr.icon} ${pr.name}`;
      document.getElementById('propDesc').textContent = pr.desc;
      const btnClear = document.getElementById('btnClearProp');
      if (pr.clearable) {
        btnClear.style.display = 'inline-flex';
        btnClear.textContent = `🪓 Remover Obstáculo (${pr.clearCost}g)`;
        btnClear.disabled = this.gold < pr.clearCost;
      } else {
        btnClear.style.display = 'none';
      }
      return;
    }

    propBox.style.display = 'none';
    if (!tw) {
      body.style.display = 'none';
      empty.style.display = 'flex';
      document.getElementById('inspTitle').textContent = '🎯 Comando Tático';
      return;
    }
    empty.style.display = 'none';
    body.style.display = 'block';
    const spec = TS.CONFIG.TOWERS[tw.type];
    const stats = this.getTowerStats(tw);
    const upgCost = this.getUpgradeCost(tw);
    const refund = Math.round(tw.spent * TS.CONFIG.SELL_RATIO);

    document.getElementById('inspTitle').textContent = `${spec.icon} ${spec.name} · Nv.${tw.level}`;
    document.getElementById('inspDmg').textContent = stats.damage;
    document.getElementById('inspRange').textContent = stats.range.toFixed(1);
    document.getElementById('inspRate').textContent = `${stats.fireRate.toFixed(1)}/s`;

    ['first', 'strong', 'close'].forEach((mode) => {
      document.getElementById(`prio_${mode}`).classList.toggle('active', tw.priority === mode);
    });

    const btnUpg = document.getElementById('btnUpgradeTower');
    if (tw.level >= TS.CONFIG.MAX_TOWER_LEVEL) {
      btnUpg.textContent = '★ Nível Máximo'; btnUpg.disabled = true;
    } else {
      btnUpg.textContent = `⬆️ Evoluir (${upgCost}g)`; btnUpg.disabled = this.gold < upgCost;
    }
    document.getElementById('btnSellTower').textContent = `💰 Vender (+${refund}g)`;
  }

  renderUpgradeChips() {
    const wrap = document.getElementById('upgradeChips');
    if (this.upgrades.length === 0) {
      wrap.innerHTML = '<span style="font-size:.71rem;color:var(--text-dim)">Nenhuma relíquia adquirida ainda.</span>';
      return;
    }
    wrap.innerHTML = this.upgrades.map(id => {
      const u = TS.CONFIG.UPGRADES.find(x => x.id === id);
      return u ? `<span class="upg-chip" title="${u.desc}">${u.icon} ${u.name}</span>` : '';
    }).join('');
  }

  getCoordsFromPointer(ev) {
    const rect = this.canvas.getBoundingClientRect();
    const x = ((ev.clientX - rect.left) / rect.width) * this.renderer.W;
    const y = ((ev.clientY - rect.top) / rect.height) * this.renderer.H;
    return { x, y, c: Math.floor(x / TS.CONFIG.TILE), r: Math.floor(y / TS.CONFIG.TILE) };
  }

  bindEvents() {
    this.canvas.addEventListener('mousemove', (ev) => {
      const { x, y, c, r } = this.getCoordsFromPointer(ev);
      this.mouseX = x; this.mouseY = y;
      if (c >= 0 && c < TS.CONFIG.GRID_W && r >= 0 && r < TS.CONFIG.GRID_H) {
        this.hoverCol = c; this.hoverRow = r;
        const cell = this.grid[r][c];
        let txt = this.targetingSpell === 'meteor' ? '☄️ Clique para lançar Chuva de Meteoros!' : `(${c}, ${r})`;
        if (!this.targetingSpell) {
          if (cell === 1) txt += ' · Estrada de Pedra';
          else if (cell && cell.isProp) txt += ` · ${cell.icon} ${cell.name}${cell.clearable ? ` (Remover ${cell.clearCost}g)` : ' (Cenário)'}`;
          else if (typeof cell === 'object') txt += ` · ${TS.CONFIG.TOWERS[cell.type].name} Nv.${cell.level}`;
          else if (this.selectedTowerType) txt += ' · Clique para construir';
          else txt += ' · Terreno livre';
        }
        const rect = this.canvas.parentElement.getBoundingClientRect();
        this.tooltip.textContent = txt;
        this.tooltip.style.display = 'block';
        this.tooltip.style.left = `${Math.min(rect.width - 190, ev.clientX - rect.left + 14)}px`;
        this.tooltip.style.top = `${Math.max(6, ev.clientY - rect.top - 26)}px`;
      } else {
        this.hoverCol = -1; this.hoverRow = -1;
        this.tooltip.style.display = 'none';
      }
    });

    this.canvas.addEventListener('mouseleave', () => {
      this.hoverCol = -1; this.hoverRow = -1; this.mouseX = -1; this.mouseY = -1;
      this.tooltip.style.display = 'none';
    });

    this.canvas.addEventListener('click', (ev) => {
      if (this.screen !== 'game') return;
      this.audio.unlock();
      const { x, y, c, r } = this.getCoordsFromPointer(ev);

      if (this.targetingSpell === 'meteor') {
        this.castMeteorAt(x, y);
        return;
      }

      if (c < 0 || c >= TS.CONFIG.GRID_W || r < 0 || r >= TS.CONFIG.GRID_H) return;
      const cell = this.grid[r][c];
      if (cell && cell.isProp) {
        this.selectedTowerType = null;
        this.inspectedTower = null;
        this.inspectedProp = cell;
        this.canvas.style.cursor = 'default';
        this.renderTowerShop();
        this.renderInspector();
      } else if (typeof cell === 'object' && cell !== null) {
        this.selectedTowerType = null;
        this.inspectedProp = null;
        this.inspectedTower = cell;
        this.canvas.style.cursor = 'default';
        this.renderTowerShop();
        this.renderInspector();
      } else if (this.selectedTowerType) {
        this.placeTower(c, r);
      } else {
        this.inspectedTower = null;
        this.inspectedProp = null;
        this.renderInspector();
      }
    });

    // Keyboard shortcuts
    window.addEventListener('keydown', (ev) => {
      if (document.activeElement && document.activeElement.tagName === 'INPUT') return;
      if (this.screen !== 'game') return;
      const k = ev.key.toLowerCase();
      if (k === 'escape') {
        this.selectedTowerType = null;
        this.inspectedTower = null; this.inspectedProp = null;
        this.targetingSpell = null;
        this.canvas.style.cursor = 'default';
        this.renderTowerShop();
        this.renderInspector();
        this.syncSpellBar();
      } else if (k === ' ') {
        ev.preventDefault();
        if (!this.waveActive) this.startWave(); else this.togglePause();
      } else if (k === 'q') {
        this.triggerSpell('meteor');
      } else if (k === 'w') {
        this.triggerSpell('blizzard');
      } else if (k === 'e') {
        this.triggerSpell('edict');
      } else if (['1', '2', '3', '4', '5'].includes(k)) {
        const t = Object.values(TS.CONFIG.TOWERS)[Number(k) - 1];
        if (t && this.gold >= this.getCost(t.cost)) {
          this.targetingSpell = null;
          this.selectedTowerType = this.selectedTowerType === t.id ? null : t.id;
          this.inspectedTower = null; this.inspectedProp = null;
          this.canvas.style.cursor = this.selectedTowerType ? 'crosshair' : 'default';
          this.renderTowerShop();
          this.renderInspector();
          this.syncSpellBar();
        }
      }
    });

    // Spell buttons
    document.getElementById('spell_meteor').onclick   = () => this.triggerSpell('meteor');
    document.getElementById('spell_blizzard').onclick = () => this.triggerSpell('blizzard');
    document.getElementById('spell_edict').onclick    = () => this.triggerSpell('edict');

    // Main UI buttons
    document.getElementById('btnStartCampaign').onclick = () => this.resetCampaign(true);
    document.getElementById('btnMenuLeaderboard').onclick = () => this.openLeaderboard();
    document.getElementById('btnHudLeaderboard').onclick = () => this.openLeaderboard();
    document.getElementById('btnCloseLeaderboard').onclick = () => {
      document.getElementById('leaderboardModal').classList.add('hidden');
    };
    document.getElementById('btnPlayAgain').onclick = () => this.resetCampaign(true);
    document.getElementById('btnBackMenu').onclick = () => {
      this.hideAllModals();
      this.screen = 'menu';
      document.getElementById('menuModal').classList.remove('hidden');
    };
    document.getElementById('btnStartWave').onclick = () => this.startWave();
    document.getElementById('btnNewMap').onclick = () => this.resetCampaign(true);
    document.getElementById('btnUpgradeTower').onclick = () => this.upgradeInspectedTower();
    document.getElementById('btnSellTower').onclick = () => this.sellInspectedTower();
    document.getElementById('btnClearProp').onclick = () => this.clearInspectedProp();

    ['first', 'strong', 'close'].forEach((mode) => {
      document.getElementById(`prio_${mode}`).onclick = () => {
        if (!this.inspectedTower) return;
        this.inspectedTower.priority = mode;
        this.renderInspector();
      };
    });

    document.getElementById('btnSpeed').onclick = (e) => {
      this.speedMult = this.speedMult === 1 ? 2 : 1;
      e.currentTarget.textContent = this.speedMult === 2 ? '⏩ 2×' : '▶ 1×';
      e.currentTarget.classList.toggle('active', this.speedMult === 2);
    };

    document.getElementById('btnPause').onclick = () => this.togglePause();

    document.getElementById('btnAutoWave').onclick = (e) => {
      this.autoWave = !this.autoWave;
      e.currentTarget.classList.toggle('active', this.autoWave);
      e.currentTarget.textContent = this.autoWave ? '🔁 Auto: ON' : '🔁 Auto: OFF';
      if (this.autoWave && !this.waveActive && this.wave > 0) this.autoWaveTimer = 1.0;
    };

    document.getElementById('btnMusic').onclick = (e) => {
      this.audio.unlock();
      const muted = this.audio.toggleMusic();
      e.currentTarget.textContent = muted ? '🔇 Música' : '🎵 Música';
      e.currentTarget.classList.toggle('active', !muted);
    };

    document.getElementById('btnSfx').onclick = (e) => {
      this.audio.unlock();
      const muted = this.audio.toggleSfx();
      e.currentTarget.textContent = muted ? '🔇 SFX' : '🔊 SFX';
    };

    document.getElementById('btnQuality').onclick = (e) => {
      const order = ['ultra', 'high', 'low'];
      const labels = { ultra: '✨ Luz: Ultra', high: '✨ Luz: Alto', low: '⚡ Luz: Leve' };
      const next = order[(order.indexOf(this.renderer.quality) + 1) % order.length];
      this.renderer.setQuality(next);
      e.currentTarget.textContent = labels[next];
    };

    document.getElementById('btnSkipUpgrade').onclick = () => {
      this.screen = 'game';
      document.getElementById('upgradeModal').classList.add('hidden');
      if (this.autoWave) this.autoWaveTimer = 1.2;
    };

    // Submit score to Global/Local Leaderboard
    document.getElementById('btnSubmitScore').onclick = async () => {
      if (this._scoreSubmitted) return;
      const btn = document.getElementById('btnSubmitScore');
      const fb = document.getElementById('submitFeedback');
      const name = document.getElementById('playerNameInput').value;
      btn.disabled = true;
      btn.textContent = 'Enviando...';
      const res = await this.lb.submitScore({
        player_name: name,
        score: this.score,
        wave: this.wave,
        biome: this.biomeId,
        kills: this.kills,
      });
      this._scoreSubmitted = true;
      btn.textContent = '✓ Registrado!';
      fb.textContent = res.mode === 'global'
        ? '🌐 Pontuação enviada ao Ranking Global!'
        : (res.warning || '💾 Pontuação salva no Ranking Local!');
    };

    document.getElementById('btnEndLeaderboard').onclick = () => this.openLeaderboard();

    // Biome selectors
    const setBiome = (id) => {
      this.biomeId = id;
      document.getElementById('biomeSelect').value = id;
      document.querySelectorAll('.biome-card').forEach(el => {
        el.classList.toggle('selected', el.dataset.biome === id);
      });
      this.inspectedProp = null;
      this.props = this.generateBiomeProps(this.grid, this.path, this.biomeId, this.mapSeed);
      this.rebakeMap();
      this.renderInspector();
      const bn = (TS.CONFIG.BIOMES[id] || TS.CONFIG.BIOMES.ruins).name;
      this.log(`🌍 Bioma alterado: ${bn} (${this.props.length} elementos de cenário)`, 'info');
    };
    document.querySelectorAll('.biome-card').forEach(el => { el.onclick = () => setBiome(el.dataset.biome); });
    document.getElementById('biomeSelect').onchange = (e) => setBiome(e.target.value);

    // Live CC0 Texture Upload
    document.getElementById('btnUploadTerrain').onclick = () => document.getElementById('inputTerrainTex').click();
    document.getElementById('btnUploadPath').onclick = () => document.getElementById('inputPathTex').click();
    document.getElementById('inputTerrainTex').onchange = (e) => {
      const f = e.target.files[0]; if (!f) return;
      this.tex.loadFromFile(f, 'terrain', () => { this.rebakeMap(); this.log(`🎨 Textura de terreno: ${f.name}`, 'info'); });
    };
    document.getElementById('inputPathTex').onchange = (e) => {
      const f = e.target.files[0]; if (!f) return;
      this.tex.loadFromFile(f, 'path', () => { this.rebakeMap(); this.log(`🪨 Textura de estrada: ${f.name}`, 'info'); });
    };
    document.getElementById('btnResetTex').onclick = () => {
      this.tex.clearCustomTextures(); this.rebakeMap();
      this.log('✨ Restauradas texturas HD procedurais do bioma', 'info');
    };

    window.addEventListener('resize', () => this.renderer.resizeHiDPI());
    if (window.ResizeObserver) {
      const ro = new ResizeObserver(() => this.renderer.fitToContainer());
      ro.observe(this.canvas.parentElement);
    }
    requestAnimationFrame(() => this.renderer.fitToContainer());
  }

  togglePause() {
    this.paused = !this.paused;
    const btn = document.getElementById('btnPause');
    btn.textContent = this.paused ? '▶ Retomar' : '⏸ Pausar';
    btn.classList.toggle('active', this.paused);
  }
};

window.addEventListener('DOMContentLoaded', () => {
  window.game = new TS.Game();
});
