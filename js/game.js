// Tower Siege: Ruínas Eternas — v2.0 HD Core Game Loop & UI Controller
window.TS = window.TS || {};

TS.Game = class Game {
  constructor() {
    this.canvas = document.getElementById('gameCanvas');
    this.tooltip = document.getElementById('canvasTooltip');
    this.tex = new TS.TextureManager();
    this.fx = new TS.EffectsPool();
    this.audio = new TS.AudioEngine();
    this.renderer = new TS.Renderer(this.canvas, this.tex, this.fx);

    this.biomeId = 'ruins';
    this.speedMult = 1;
    this.paused = false;
    this.autoWave = false;
    this.autoWaveTimer = 0;

    this.hoverCol = -1;
    this.hoverRow = -1;
    this.selectedTowerType = null;
    this.inspectedTower = null;

    this.highScore = Number(localStorage.getItem('ts_ruinas_highscore') || 0);
    this.screen = 'menu';

    this.resetCampaign(false);
    this.fx.initEmbers(this.renderer.W, this.renderer.H, 30);

    this.tex.tryAutoLoadExternal(() => {
      this.rebakeMap();
      this.log('🎨 Textura CC0 carregada de assets/textures/', 'info');
    });

    this.bindEvents();
    this.renderTowerShop();
    this.syncHUD();

    this._lastTime = performance.now();
    requestAnimationFrame((t) => this.loop(t));
  }

  // Seeded PRNG (Mulberry32)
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
    const entryRow = 2 + Math.floor(rng() * (H - 4));
    const exitRow = 2 + Math.floor(rng() * (H - 4));
    const path = [];
    let col = 0, row = entryRow;
    grid[row][col] = 1;
    path.push([col, row]);

    while (col < W - 1) {
      if (rng() < 0.48 && col > 0 && col < W - 2) {
        const dir = rng() < 0.5 ? -1 : 1;
        const steps = 1 + Math.floor(rng() * 3);
        for (let s = 0; s < steps; s++) {
          const nr = row + dir;
          if (nr >= 1 && nr <= H - 2 && grid[nr][col] === 0) {
            row = nr;
            grid[row][col] = 1;
            path.push([col, row]);
          } else break;
        }
      }
      col++;
      if (grid[row][col] === 0) {
        grid[row][col] = 1;
        path.push([col, row]);
      }
    }
    while (row !== exitRow) {
      const dir = exitRow > row ? 1 : -1;
      const nr = row + dir;
      if (nr >= 1 && nr <= H - 2 && grid[nr][col] === 0) {
        row = nr;
        grid[row][col] = 1;
        path.push([col, row]);
      } else break;
    }
    return { grid, path };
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
    this.logs = [];
    this._enemySeq = 1;
    this.paused = false;

    this.rebakeMap();
    this.log(`🗺️ Nova ruína gerada (Mapa #${this.mapSeed})`, 'info');
    if (goToGame) {
      this.screen = 'game';
      this.hideAllModals();
    }
    this.renderTowerShop();
    this.renderInspector();
    this.renderUpgradeChips();
    this.syncHUD();
  }

  rebakeMap() {
    this.tex.bakeStaticMap(this.grid, this.path, this.biomeId, this.mapSeed);
  }

  getCost(baseCost) {
    return this.upgrades.includes('arcane_nexus') ? Math.round(baseCost * 0.8) : baseCost;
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
      slowAmount = 0.60;
      slowDuration = 3.2;
    }
    if (tw.type === 'ballista' && this.upgrades.includes('explosive_tip')) {
      splashRadius = 1.25;
      splashRatio = 0.55;
    }
    if (tw.type === 'cannon' && this.upgrades.includes('titan_barrel')) {
      dmg *= 1.75;
      splashRadius = 2.15;
    }

    return {
      damage: Math.round(dmg),
      range,
      fireRate,
      slowAmount,
      slowDuration,
      splashRadius,
      splashRatio,
      chainCount,
      shots,
    };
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
      type: spec.id,
      col: c,
      row: r,
      level: 1,
      spent: cost,
      cooldown: 0,
      angle: 0,
      recoil: 0,
      priority: 'first', // first | strong | close
    };
    this.grid[r][c] = tw;
    this.towers.push(tw);
    this.gold -= cost;
    this.inspectedTower = tw;

    const T = TS.CONFIG.TILE;
    this.fx.spawnRing(c * T + T / 2, r * T + T / 2, 42, '#ffd966');
    this.fx.spawnParticles(c * T + T / 2, r * T + T / 2, '#ffd966', 12, 70, 2.8);
    this.audio.playBuild();
    this.log(`🏰 ${spec.name} construída em (${c},${r})`, 'gold');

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
    this.gold -= cost;
    tw.spent += cost;
    tw.level++;
    const T = TS.CONFIG.TILE;
    this.fx.spawnRing(tw.col * T + T / 2, tw.row * T + T / 2, 52, '#38d9f5');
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
    this.inspectedTower = null;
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
    else if (wave <= 5)  pool = ['goblin', 'goblin', 'skeleton', 'skeleton', 'orc'];
    else if (wave <= 8)  pool = ['goblin', 'skeleton', 'skeleton', 'orc', 'orc', 'wraith'];
    else if (wave <= 12) pool = ['skeleton', 'orc', 'orc', 'wraith', 'wraith', 'troll'];
    else                 pool = ['orc', 'orc', 'wraith', 'wraith', 'troll', 'troll'];

    const count = Math.min(34, 8 + wave * 2);
    const q = [];
    for (let i = 0; i < count; i++) {
      q.push(pool[Math.floor(Math.random() * pool.length)]);
    }
    if (wave === 5 || wave === 10) q.push('troll');
    if (wave === 10 || wave >= 14) q.push('dragon');
    if (wave === TS.CONFIG.MAX_WAVES) q.push('dragon');
    return q;
  }

  startWave() {
    if (this.waveActive || this.screen !== 'game') return;
    if (this.wave >= TS.CONFIG.MAX_WAVES) return;
    this.wave++;
    this.spawnQueue = this.buildWaveQueue(this.wave);
    this.spawnTimer = 0.25;
    this.waveActive = true;
    this.log(`⚔️ Onda ${this.wave}/${TS.CONFIG.MAX_WAVES} iniciada (${this.spawnQueue.length} inimigos)`, 'danger');
    this.syncHUD();
  }

  spawnEnemy(type) {
    const spec = TS.CONFIG.ENEMIES[type];
    const scale = 1 + (this.wave - 1) * 0.16;
    const hp = Math.round(spec.hp * scale);
    const goldMult = this.upgrades.includes('gold_rush') ? 1.5 : 1.0;
    const T = TS.CONFIG.TILE;
    const [sc, sr] = this.path[0];
    this.enemies.push({
      id: this._enemySeq++,
      type,
      name: spec.name,
      hp,
      hpMax: hp,
      speed: spec.speed,
      reward: Math.round(spec.reward * goldMult),
      radius: spec.radius,
      color: spec.color,
      accent: spec.accent,
      livesCost: spec.livesCost,
      boss: !!spec.boss,
      pathIdx: 0,
      progress: 0,
      x: sc * T + T / 2,
      y: sr * T + T / 2,
      slowTimer: 0,
      slowFactor: 1,
      hitFlash: 0,
      alive: true,
    });
  }

  loop(now) {
    const rawDt = Math.min(0.05, (now - this._lastTime) / 1000);
    this._lastTime = now;
    const dt = (this.screen === 'game' && !this.paused) ? rawDt * this.speedMult : 0;

    if (dt > 0) this.update(dt);
    this.fx.update(rawDt, this.renderer.W, this.renderer.H);
    this.renderer.render(this, now / 1000);

    requestAnimationFrame((t) => this.loop(t));
  }

  update(dt) {
    const T = TS.CONFIG.TILE;

    // 1. Spawn enemies
    if (this.waveActive && this.spawnQueue.length > 0) {
      this.spawnTimer -= dt;
      if (this.spawnTimer <= 0) {
        this.spawnEnemy(this.spawnQueue.shift());
        this.spawnTimer = Math.max(0.32, 0.88 - this.wave * 0.03);
      }
    }

    // 2. Move enemies smoothly along waypoints
    const lastIdx = this.path.length - 1;
    for (const e of this.enemies) {
      if (!e.alive) continue;
      if (e.hitFlash > 0) e.hitFlash = Math.max(0, e.hitFlash - dt);
      if (e.slowTimer > 0) {
        e.slowTimer -= dt;
        if (e.slowTimer <= 0) e.slowFactor = 1;
      }

      e.progress += e.speed * e.slowFactor * dt;
      while (e.progress >= 1 && e.pathIdx < lastIdx) {
        e.progress -= 1;
        e.pathIdx++;
      }

      if (e.pathIdx >= lastIdx) {
        e.alive = false;
        this.lives = Math.max(0, this.lives - e.livesCost);
        this.fx.addShake(e.boss ? 11 : 6);
        this.fx.spawnRing(e.x, e.y, 44, '#e04848');
        this.audio.playGateHit();
        this.log(`🚨 ${e.name} invadiu o castelo! (-${e.livesCost} vida)`, 'danger');
        if (this.lives <= 0) {
          this.endGame(false);
          return;
        }
        continue;
      }

      const [c1, r1] = this.path[e.pathIdx];
      const [c2, r2] = this.path[e.pathIdx + 1];
      e.x = (c1 + (c2 - c1) * e.progress) * T + T / 2;
      e.y = (r1 + (r2 - r1) * e.progress) * T + T / 2;
    }

    // 3. Towers aim & fire
    for (const tw of this.towers) {
      tw.recoil = Math.max(0, tw.recoil - dt * 5);
      tw.cooldown = Math.max(0, tw.cooldown - dt);
      const stats = this.getTowerStats(tw);
      const tx = tw.col * T + T / 2;
      const ty = tw.row * T + T / 2;
      const rangePx = stats.range * T;

      const target = this.pickTarget(tw, tx, ty, rangePx);
      if (!target) continue;

      tw.angle = Math.atan2(target.y - ty, target.x - tx);
      if (tw.cooldown > 0) continue;

      tw.cooldown = 1 / stats.fireRate;
      tw.recoil = 1;
      this.audio.playShoot(tw.type);

      const spec = TS.CONFIG.TOWERS[tw.type];
      const shots = stats.shots;
      for (let s = 0; s < shots; s++) {
        const offset = shots === 2 ? (s === 0 ? -6 : 6) : 0;
        const perpX = -Math.sin(tw.angle) * offset;
        const perpY = Math.cos(tw.angle) * offset;
        this.projectiles.push({
          type: tw.type,
          x: tx + Math.cos(tw.angle) * 16 + perpX,
          y: ty + Math.sin(tw.angle) * 16 + perpY,
          tx: target.x,
          ty: target.y,
          angle: tw.angle,
          target,
          speed: spec.projSpeed * T,
          glow: spec.glow,
          stats,
          trail: [],
          alive: true,
        });
      }
    }

    // 4. Move projectiles & resolve impacts
    for (const p of this.projectiles) {
      if (!p.alive) continue;
      if (p.target && p.target.alive) {
        p.tx = p.target.x;
        p.ty = p.target.y;
      }
      const dx = p.tx - p.x;
      const dy = p.ty - p.y;
      const dist = Math.hypot(dx, dy);
      const step = p.speed * dt;
      p.angle = Math.atan2(dy, dx);
      p.trail.push({ x: p.x, y: p.y });
      if (p.trail.length > 6) p.trail.shift();

      if (dist <= step + 8) {
        this.onProjectileHit(p);
        p.alive = false;
      } else {
        p.x += (dx / dist) * step;
        p.y += (dy / dist) * step;
      }
    }

    this.projectiles = this.projectiles.filter(p => p.alive);
    this.enemies = this.enemies.filter(e => e.alive);

    // 5. Wave completion
    if (this.waveActive && this.spawnQueue.length === 0 && this.enemies.length === 0 && this.projectiles.length === 0) {
      this.waveActive = false;
      const bonus = 45 + this.wave * 15;
      this.gold += bonus;
      this.score += bonus * 5;
      this.audio.playWaveClear();
      this.log(`🏆 Onda ${this.wave} concluída! Bônus +${bonus}g`, 'gold');

      if (this.wave >= TS.CONFIG.MAX_WAVES) {
        this.endGame(true);
        return;
      }

      const avail = TS.CONFIG.UPGRADES.filter(u => !this.upgrades.includes(u.id));
      if (avail.length > 0) {
        this.openUpgradeModal(avail);
      } else if (this.autoWave) {
        this.autoWaveTimer = 1.6;
      }
      this.renderTowerShop();
    }

    // 6. Auto-wave countdown
    if (!this.waveActive && this.autoWave && this.screen === 'game' && this.wave > 0) {
      this.autoWaveTimer -= dt;
      if (this.autoWaveTimer <= 0) this.startWave();
    }

    this.syncHUD();
  }

  pickTarget(tw, tx, ty, rangePx) {
    let best = null;
    let bestScore = -Infinity;
    for (const e of this.enemies) {
      if (!e.alive) continue;
      const d = Math.hypot(e.x - tx, e.y - ty);
      if (d > rangePx) continue;
      let sc;
      if (tw.priority === 'strong') sc = e.hp;
      else if (tw.priority === 'close') sc = -d;
      else sc = e.pathIdx + e.progress;
      if (sc > bestScore) { bestScore = sc; best = e; }
    }
    return best;
  }

  applyDamage(enemy, dmg, hitColor) {
    if (!enemy || !enemy.alive) return;
    enemy.hp -= dmg;
    enemy.hitFlash = 0.14;
    this.fx.spawnText(enemy.x, enemy.y - enemy.radius - 6, `-${dmg}`, hitColor, 13);
    if (enemy.hp <= 0) {
      enemy.alive = false;
      this.gold += enemy.reward;
      this.score += enemy.reward * 10;
      this.kills++;
      this.audio.playKill();
      this.fx.spawnParticles(enemy.x, enemy.y, enemy.accent, enemy.boss ? 28 : 12, enemy.boss ? 160 : 95, enemy.boss ? 4.5 : 3);
      this.fx.spawnText(enemy.x, enemy.y - 24, `+${enemy.reward}g`, '#ffd966', 13);
      if (enemy.boss) this.fx.addShake(9);
      this.renderTowerShop();
    }
  }

  onProjectileHit(p) {
    const T = TS.CONFIG.TILE;
    const s = p.stats;
    const primary = p.target && p.target.alive ? p.target : null;

    if (primary) {
      this.applyDamage(primary, s.damage, p.glow);
      if (s.slowAmount > 0 && primary.alive) {
        primary.slowFactor = Math.min(primary.slowFactor, 1 - s.slowAmount);
        primary.slowTimer = Math.max(primary.slowTimer, s.slowDuration);
      }
    }

    // Splash damage (Cannon, Mage, Explosive Ballista)
    if (s.splashRadius > 0) {
      const radPx = s.splashRadius * T;
      this.fx.spawnRing(p.tx, p.ty, radPx * 0.72, p.glow);
      this.fx.spawnParticles(p.tx, p.ty, p.glow, p.type === 'cannon' ? 18 : 10, 125, 3.6);
      if (p.type === 'cannon') {
        this.audio.playExplosion();
        this.fx.addShake(4.2);
      }
      const splashDmg = Math.round(s.damage * s.splashRatio);
      for (const e of this.enemies) {
        if (!e.alive || e === primary) continue;
        if (Math.hypot(e.x - p.tx, e.y - p.ty) <= radPx) {
          this.applyDamage(e, splashDmg, p.glow);
        }
      }
    } else {
      this.fx.spawnParticles(p.tx, p.ty, p.glow, 6, 65, 2.4);
    }

    // Chain Lightning (Mage upgrade)
    if (s.chainCount > 0) {
      let prevX = p.tx, prevY = p.ty;
      const hitSet = new Set(primary ? [primary] : []);
      let jumps = 0;
      for (const e of this.enemies) {
        if (!e.alive || hitSet.has(e)) continue;
        if (Math.hypot(e.x - prevX, e.y - prevY) <= 2.3 * T) {
          this.fx.spawnLightning(prevX, prevY, e.x, e.y, '#e4b8ff');
          this.applyDamage(e, Math.round(s.damage * 0.65), '#e4b8ff');
          hitSet.add(e);
          prevX = e.x; prevY = e.y;
          jumps++;
          if (jumps >= s.chainCount) break;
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
        this.log(`✨ Melhoria adquirida: ${u.name}`, 'info');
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
    if (this.score > this.highScore) {
      this.highScore = this.score;
      localStorage.setItem('ts_ruinas_highscore', String(this.highScore));
    }
    document.getElementById('endTitle').textContent = victory ? '🏆 VITÓRIA ETERNA 🏆' : '💀 RUÍNAS CAÍDAS 💀';
    document.getElementById('endTitle').style.color = victory ? '#ffd966' : '#e04848';
    document.getElementById('endSub').textContent = victory
      ? 'Você resistiu às 15 ondas e protegeu o portão sagrado!'
      : 'As trevas atravessaram o portão do castelo.';
    document.getElementById('endStats').innerHTML = `
      <div class="stat-pill"><span class="label">Onda</span><span class="val">${this.wave}/${TS.CONFIG.MAX_WAVES}</span></div>
      <div class="stat-pill score"><span class="label">Score</span><span class="val">${this.score.toLocaleString('pt-BR')}</span></div>
      <div class="stat-pill"><span class="label">Recorde</span><span class="val">${this.highScore.toLocaleString('pt-BR')}</span></div>
      <div class="stat-pill"><span class="label">Abates</span><span class="val">${this.kills}</span></div>
    `;
    document.getElementById('endModal').classList.remove('hidden');
  }

  hideAllModals() {
    ['menuModal', 'upgradeModal', 'endModal'].forEach(id => {
      document.getElementById(id).classList.add('hidden');
    });
  }

  log(msg, cls = '') {
    this.logs.unshift({ msg, cls });
    if (this.logs.length > 35) this.logs.pop();
    const box = document.getElementById('combatLog');
    if (box) {
      box.innerHTML = this.logs.map(l => `<div class="entry ${l.cls}">${l.msg}</div>`).join('');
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
          <div class="name">${t.name} <span class="hotkey">${t.hotkey}</span></div>
          <div class="desc">${t.desc}</div>
        </div>
        <div class="tower-cost">${cost}g</div>
      `;
      btn.onclick = () => {
        if (!canAfford) return;
        this.selectedTowerType = sel ? null : t.id;
        if (this.selectedTowerType) this.inspectedTower = null;
        this.canvas.style.cursor = this.selectedTowerType ? 'crosshair' : 'default';
        this.renderTowerShop();
        this.renderInspector();
      };
      list.appendChild(btn);
    });
  }

  renderInspector() {
    const card = document.getElementById('inspectorCard');
    const tw = this.inspectedTower;
    if (!tw) { card.style.display = 'none'; return; }
    card.style.display = 'block';
    const spec = TS.CONFIG.TOWERS[tw.type];
    const stats = this.getTowerStats(tw);
    const upgCost = this.getUpgradeCost(tw);
    const refund = Math.round(tw.spent * TS.CONFIG.SELL_RATIO);

    document.getElementById('inspTitle').textContent = `${spec.icon} ${spec.name} · Nv.${tw.level}`;
    document.getElementById('inspDmg').textContent = stats.damage;
    document.getElementById('inspRange').textContent = stats.range.toFixed(1);
    document.getElementById('inspRate').textContent = `${stats.fireRate.toFixed(1)}/s`;

    ['first', 'strong', 'close'].forEach((mode) => {
      const b = document.getElementById(`prio_${mode}`);
      b.classList.toggle('active', tw.priority === mode);
    });

    const btnUpg = document.getElementById('btnUpgradeTower');
    if (tw.level >= TS.CONFIG.MAX_TOWER_LEVEL) {
      btnUpg.textContent = '★ Nível Máximo';
      btnUpg.disabled = true;
    } else {
      btnUpg.textContent = `⬆️ Evoluir (${upgCost}g)`;
      btnUpg.disabled = this.gold < upgCost;
    }
    document.getElementById('btnSellTower').textContent = `💰 Vender (+${refund}g)`;
  }

  renderUpgradeChips() {
    const wrap = document.getElementById('upgradeChips');
    if (this.upgrades.length === 0) {
      wrap.innerHTML = '<span style="font-size:.72rem;color:var(--text-dim)">Nenhuma melhoria adquirida ainda.</span>';
      return;
    }
    wrap.innerHTML = this.upgrades.map(id => {
      const u = TS.CONFIG.UPGRADES.find(x => x.id === id);
      return u ? `<span class="upg-chip" title="${u.desc}">${u.icon} ${u.name}</span>` : '';
    }).join('');
  }

  getCellFromPointer(ev) {
    const rect = this.canvas.getBoundingClientRect();
    const x = ((ev.clientX - rect.left) / rect.width) * this.renderer.W;
    const y = ((ev.clientY - rect.top) / rect.height) * this.renderer.H;
    return [Math.floor(x / TS.CONFIG.TILE), Math.floor(y / TS.CONFIG.TILE)];
  }

  bindEvents() {
    // Canvas hover & click
    this.canvas.addEventListener('mousemove', (ev) => {
      const [c, r] = this.getCellFromPointer(ev);
      if (c >= 0 && c < TS.CONFIG.GRID_W && r >= 0 && r < TS.CONFIG.GRID_H) {
        this.hoverCol = c; this.hoverRow = r;
        const cell = this.grid[r][c];
        let txt = `(${c}, ${r})`;
        if (cell === 1) txt += ' · Estrada de Pedra';
        else if (typeof cell === 'object') txt += ` · ${TS.CONFIG.TOWERS[cell.type].name} Nv.${cell.level}`;
        else if (this.selectedTowerType) txt += ' · Clique para construir';
        else txt += ' · Terreno livre';
        const rect = this.canvas.parentElement.getBoundingClientRect();
        this.tooltip.textContent = txt;
        this.tooltip.style.display = 'block';
        this.tooltip.style.left = `${Math.min(rect.width - 170, ev.clientX - rect.left + 14)}px`;
        this.tooltip.style.top = `${Math.max(6, ev.clientY - rect.top - 26)}px`;
      } else {
        this.hoverCol = -1; this.hoverRow = -1;
        this.tooltip.style.display = 'none';
      }
    });

    this.canvas.addEventListener('mouseleave', () => {
      this.hoverCol = -1; this.hoverRow = -1;
      this.tooltip.style.display = 'none';
    });

    this.canvas.addEventListener('click', (ev) => {
      if (this.screen !== 'game') return;
      const [c, r] = this.getCellFromPointer(ev);
      if (c < 0 || c >= TS.CONFIG.GRID_W || r < 0 || r >= TS.CONFIG.GRID_H) return;
      const cell = this.grid[r][c];
      if (typeof cell === 'object') {
        this.selectedTowerType = null;
        this.inspectedTower = cell;
        this.canvas.style.cursor = 'default';
        this.renderTowerShop();
        this.renderInspector();
      } else if (this.selectedTowerType) {
        this.placeTower(c, r);
      } else {
        this.inspectedTower = null;
        this.renderInspector();
      }
    });

    // Keyboard shortcuts
    window.addEventListener('keydown', (ev) => {
      if (this.screen !== 'game') return;
      if (ev.key === 'Escape') {
        this.selectedTowerType = null;
        this.inspectedTower = null;
        this.canvas.style.cursor = 'default';
        this.renderTowerShop();
        this.renderInspector();
      } else if (ev.key === ' ') {
        ev.preventDefault();
        if (!this.waveActive) this.startWave();
        else this.togglePause();
      } else if (['1', '2', '3', '4', '5'].includes(ev.key)) {
        const list = Object.values(TS.CONFIG.TOWERS);
        const t = list[Number(ev.key) - 1];
        if (t && this.gold >= this.getCost(t.cost)) {
          this.selectedTowerType = this.selectedTowerType === t.id ? null : t.id;
          this.inspectedTower = null;
          this.canvas.style.cursor = this.selectedTowerType ? 'crosshair' : 'default';
          this.renderTowerShop();
          this.renderInspector();
        }
      }
    });

    // UI Controls
    document.getElementById('btnStartCampaign').onclick = () => this.resetCampaign(true);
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

    document.getElementById('btnMute').onclick = (e) => {
      this.audio.muted = !this.audio.muted;
      e.currentTarget.textContent = this.audio.muted ? '🔇 Mudo' : '🔊 Som';
    };

    document.getElementById('btnSkipUpgrade').onclick = () => {
      this.screen = 'game';
      document.getElementById('upgradeModal').classList.add('hidden');
      if (this.autoWave) this.autoWaveTimer = 1.2;
    };

    // Biome selection (Menu cards + Footer dropdown)
    const setBiome = (id) => {
      this.biomeId = id;
      document.getElementById('biomeSelect').value = id;
      document.querySelectorAll('.biome-card').forEach(el => {
        el.classList.toggle('selected', el.dataset.biome === id);
      });
      this.rebakeMap();
    };
    document.querySelectorAll('.biome-card').forEach(el => {
      el.onclick = () => setBiome(el.dataset.biome);
    });
    document.getElementById('biomeSelect').onchange = (e) => setBiome(e.target.value);

    // Live CC0 Texture File Upload (Terrain & Road)
    document.getElementById('btnUploadTerrain').onclick = () => document.getElementById('inputTerrainTex').click();
    document.getElementById('btnUploadPath').onclick = () => document.getElementById('inputPathTex').click();

    document.getElementById('inputTerrainTex').onchange = (e) => {
      const f = e.target.files[0];
      if (!f) return;
      this.tex.loadFromFile(f, 'terrain', () => {
        this.rebakeMap();
        this.log(`🎨 Textura de terreno aplicada: ${f.name}`, 'info');
      });
    };
    document.getElementById('inputPathTex').onchange = (e) => {
      const f = e.target.files[0];
      if (!f) return;
      this.tex.loadFromFile(f, 'path', () => {
        this.rebakeMap();
        this.log(`🪨 Textura de estrada aplicada: ${f.name}`, 'info');
      });
    };
    document.getElementById('btnResetTex').onclick = () => {
      this.tex.clearCustomTextures();
      this.rebakeMap();
      this.log('✨ Restauradas texturas HD procedurais do bioma', 'info');
    };

    window.addEventListener('resize', () => this.renderer.resizeHiDPI());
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
