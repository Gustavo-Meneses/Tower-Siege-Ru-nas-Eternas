// HD Anti-Aliased Canvas 2D Renderer with Dynamic Additive Lighting & Object Pooling
window.TS = window.TS || {};

TS.EffectsPool = class EffectsPool {
  constructor() {
    this.particles = [];
    this.rings = [];
    this.texts = [];
    this.bolts = [];
    this.embers = [];
    this.shake = 0;
  }

  initEmbers(W, H, count = 28) {
    this.embers = [];
    for (let i = 0; i < count; i++) {
      this.embers.push({
        x: Math.random() * W,
        y: Math.random() * H,
        vx: (Math.random() - 0.35) * 14,
        vy: -8 - Math.random() * 18,
        r: 1.2 + Math.random() * 2.4,
        phase: Math.random() * Math.PI * 2,
      });
    }
  }

  addShake(amount) {
    this.shake = Math.min(12, Math.max(this.shake, amount));
  }

  spawnParticles(x, y, color, count = 10, speed = 90, size = 3.2) {
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = (0.3 + Math.random() * 0.85) * speed;
      this.particles.push({
        x, y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        life: 0.28 + Math.random() * 0.34,
        maxLife: 0.62,
        color,
        size: size * (0.6 + Math.random() * 0.7),
      });
    }
  }

  spawnRing(x, y, maxR, color) {
    this.rings.push({ x, y, r: 5, maxR, color, life: 0.32, maxLife: 0.32 });
  }

  spawnText(x, y, text, color = '#ff6b6b', size = 14) {
    this.texts.push({ x: x + (Math.random() - 0.5) * 14, y, vy: -38, text, color, size, life: 0.72, maxLife: 0.72 });
  }

  spawnLightning(x1, y1, x2, y2, color = '#d6a4ff') {
    this.bolts.push({ x1, y1, x2, y2, color, life: 0.2, maxLife: 0.2 });
  }

  update(dt, W, H) {
    this.shake = Math.max(0, this.shake - dt * 28);

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.93;
      p.vy *= 0.93;
      p.life -= dt;
      if (p.life <= 0) this.particles.splice(i, 1);
    }

    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i];
      r.life -= dt;
      const prog = 1 - Math.max(0, r.life / r.maxLife);
      r.r = 5 + (r.maxR - 5) * prog;
      if (r.life <= 0) this.rings.splice(i, 1);
    }

    for (let i = this.texts.length - 1; i >= 0; i--) {
      const t = this.texts[i];
      t.y += t.vy * dt;
      t.life -= dt;
      if (t.life <= 0) this.texts.splice(i, 1);
    }

    for (let i = this.bolts.length - 1; i >= 0; i--) {
      this.bolts[i].life -= dt;
      if (this.bolts[i].life <= 0) this.bolts.splice(i, 1);
    }

    for (const e of this.embers) {
      e.phase += dt * 2.2;
      e.x += (e.vx + Math.sin(e.phase) * 8) * dt;
      e.y += e.vy * dt;
      if (e.y < -10) { e.y = H + 10; e.x = Math.random() * W; }
      if (e.x < -10) e.x = W + 10;
      if (e.x > W + 10) e.x = -10;
    }
  }
};

TS.Renderer = class Renderer {
  constructor(canvas, texManager, fx) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.tex = texManager;
    this.fx = fx;
    this.W = TS.CONFIG.GRID_W * TS.CONFIG.TILE;
    this.H = TS.CONFIG.GRID_H * TS.CONFIG.TILE;
    this.resizeHiDPI();
  }

  resizeHiDPI() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = Math.round(this.W * dpr);
    this.canvas.height = Math.round(this.H * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.ctx.imageSmoothingEnabled = true;
    this.ctx.imageSmoothingQuality = 'high';
  }

  render(state, time) {
    const ctx = this.ctx;
    const T = TS.CONFIG.TILE;
    const biome = TS.CONFIG.BIOMES[state.biomeId] || TS.CONFIG.BIOMES.ruins;

    ctx.save();
    if (this.fx.shake > 0.2) {
      ctx.translate((Math.random() - 0.5) * this.fx.shake, (Math.random() - 0.5) * this.fx.shake);
    }

    // 1. Pre-baked HD Static Map (single fast drawImage)
    if (this.tex.staticMapCanvas) {
      ctx.drawImage(this.tex.staticMapCanvas, 0, 0, this.W, this.H);
    } else {
      ctx.fillStyle = '#0d1018';
      ctx.fillRect(0, 0, this.W, this.H);
    }

    // 2. Dynamic flickering gate brazier lighting
    this._drawGateGlows(ctx, state.path, biome, time);

    // 3. Placement preview & Range indicator
    this._drawHoverAndRanges(ctx, state, T);

    // 4. Towers (sorted subtly by row for depth)
    for (const tw of state.towers) {
      this._drawTowerHD(ctx, tw, T, time, state.inspectedTower === tw);
    }

    // 5. Enemies (sorted by Y for clean 2.5D overlap)
    const sortedEnemies = [...state.enemies].sort((a, b) => a.y - b.y);
    for (const e of sortedEnemies) {
      this._drawEnemyHD(ctx, e, time);
    }

    // 6. Projectiles with additive glow trails
    for (const p of state.projectiles) {
      this._drawProjectileHD(ctx, p);
    }

    // 7. Lightning arcs, shockwave rings & particles (additive lighting)
    this._drawFX(ctx, biome, time);

    // 8. Atmospheric dark fantasy vignette
    const vig = ctx.createRadialGradient(this.W / 2, this.H / 2, this.H * 0.36, this.W / 2, this.H / 2, this.W * 0.68);
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(1, 'rgba(4,5,10,0.48)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, this.W, this.H);

    ctx.restore();
  }

  _drawGateGlows(ctx, path, biome, time) {
    if (!path || path.length < 2) return;
    const T = TS.CONFIG.TILE;
    const pulse = 0.85 + Math.sin(time * 5.2) * 0.15;
    const pts = [
      { pt: path[0], color: 'rgba(52, 215, 130, 0.24)' },
      { pt: path[path.length - 1], color: 'rgba(255, 95, 65, 0.28)' },
    ];
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const item of pts) {
      const x = item.pt[0] * T + T / 2;
      const y = item.pt[1] * T + T / 2;
      const g = ctx.createRadialGradient(x, y, 4, x, y, 52 * pulse);
      g.addColorStop(0, item.color);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, 52 * pulse, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  _drawHoverAndRanges(ctx, state, T) {
    // Inspected tower range
    if (state.inspectedTower) {
      const tw = state.inspectedTower;
      const cx = tw.col * T + T / 2;
      const cy = tw.row * T + T / 2;
      const rad = state.getTowerStats(tw).range * T;
      ctx.save();
      ctx.fillStyle = 'rgba(212, 175, 55, 0.10)';
      ctx.strokeStyle = 'rgba(255, 217, 102, 0.65)';
      ctx.lineWidth = 1.75;
      ctx.setLineDash([7, 5]);
      ctx.beginPath();
      ctx.arc(cx, cy, rad, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // Placement hover cell + preview range
    if (state.selectedTowerType && state.hoverCol >= 0 && state.hoverRow >= 0) {
      const c = state.hoverCol, r = state.hoverRow;
      const valid = state.canPlaceAt(c, r);
      const x = c * T, y = r * T;
      const cx = x + T / 2, cy = y + T / 2;
      const spec = TS.CONFIG.TOWERS[state.selectedTowerType];

      ctx.save();
      // Range ring
      const rad = spec.range * T;
      ctx.fillStyle = valid ? 'rgba(212, 175, 55, 0.11)' : 'rgba(224, 72, 72, 0.10)';
      ctx.strokeStyle = valid ? 'rgba(255, 217, 102, 0.55)' : 'rgba(224, 72, 72, 0.5)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(cx, cy, rad, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Tile highlight
      ctx.fillStyle = valid ? 'rgba(212, 175, 55, 0.24)' : 'rgba(224, 72, 72, 0.28)';
      ctx.strokeStyle = valid ? '#ffd966' : '#ff5b5b';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(x + 3, y + 3, T - 6, T - 6, 8);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  }

  _drawTowerHD(ctx, tw, T, time, isInspected) {
    const cx = tw.col * T + T / 2;
    const cy = tw.row * T + T / 2;
    const spec = TS.CONFIG.TOWERS[tw.type];
    const lv = tw.level;

    ctx.save();
    ctx.translate(cx, cy);

    // Selection halo
    if (isInspected) {
      ctx.strokeStyle = '#ffd966';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(0, 0, 31, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Cast ground shadow
    ctx.fillStyle = 'rgba(0, 0, 0, 0.48)';
    ctx.beginPath();
    ctx.ellipse(4, 7, 26, 22, 0, 0, Math.PI * 2);
    ctx.fill();

    // Stone masonry pedestal (octagonal / circular bevel)
    const baseGrad = ctx.createRadialGradient(-8, -8, 4, 0, 0, 27);
    baseGrad.addColorStop(0, '#8a857d');
    baseGrad.addColorStop(0.65, '#4b494a');
    baseGrad.addColorStop(1, '#222126');
    ctx.fillStyle = baseGrad;
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
      const px = Math.cos(a) * 25;
      const py = Math.sin(a) * 25;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = lv >= 2 ? '#d4af37' : '#2a282e';
    ctx.lineWidth = lv >= 2 ? 2.2 : 1.5;
    ctx.stroke();

    // Inner parapet ring
    const innerGrad = ctx.createRadialGradient(-4, -4, 2, 0, 0, 18);
    innerGrad.addColorStop(0, '#625e5c');
    innerGrad.addColorStop(1, '#26252c');
    ctx.fillStyle = innerGrad;
    ctx.beginPath();
    ctx.arc(0, 0, 18, 0, Math.PI * 2);
    ctx.fill();

    // Level 3 gilded arcane crest ring
    if (lv >= 3) {
      ctx.strokeStyle = 'rgba(255, 220, 110, 0.8)';
      ctx.lineWidth = 1.6;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.arc(0, 0, 21, time * 0.8, time * 0.8 + Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Rotating weapon / tower centerpiece
    const recoil = Math.max(0, tw.recoil) * 6;
    ctx.save();
    ctx.rotate(tw.angle || 0);

    if (tw.type === 'archer') {
      // Heavy timber warbow turret
      ctx.fillStyle = '#475c28';
      ctx.beginPath(); ctx.arc(0, 0, 12, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#9c6e3b';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.arc(4 - recoil * 0.4, 0, 13, -1.15, 1.15);
      ctx.stroke();
      // Bowstring
      ctx.strokeStyle = '#e8dcc0';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(9 - recoil * 0.4, -11.5);
      ctx.lineTo(-2 - recoil, 0);
      ctx.lineTo(9 - recoil * 0.4, 11.5);
      ctx.stroke();
      // Gleaming steel arrow
      ctx.strokeStyle = '#e0f5b5';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(-4 - recoil, 0);
      ctx.lineTo(18 - recoil, 0);
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(22 - recoil, 0);
      ctx.lineTo(15 - recoil, -3.5);
      ctx.lineTo(15 - recoil, 3.5);
      ctx.closePath();
      ctx.fill();
    } else if (tw.type === 'mage') {
      // Floating glowing amethyst crystal + orbiting runes
      const pulse = 1 + Math.sin(time * 5 + tw.col) * 0.14;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const mg = ctx.createRadialGradient(0, 0, 2, 0, 0, 22 * pulse);
      mg.addColorStop(0, 'rgba(218, 128, 255, 0.85)');
      mg.addColorStop(1, 'rgba(130, 30, 220, 0)');
      ctx.fillStyle = mg;
      ctx.beginPath(); ctx.arc(0, 0, 22 * pulse, 0, Math.PI * 2); ctx.fill();
      ctx.restore();

      ctx.rotate(time * 1.4);
      const cg = ctx.createLinearGradient(-10, -10, 10, 10);
      cg.addColorStop(0, '#f3d1ff');
      cg.addColorStop(0.5, '#a83bff');
      cg.addColorStop(1, '#4b0f80');
      ctx.fillStyle = cg;
      ctx.beginPath();
      ctx.moveTo(0, -13); ctx.lineTo(9, 0); ctx.lineTo(0, 13); ctx.lineTo(-9, 0);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1;
      ctx.stroke();
    } else if (tw.type === 'ballista') {
      // Heavy siege rail + dual bronze torsion arms
      ctx.fillStyle = '#5c3c1e';
      ctx.fillRect(-14 - recoil * 0.5, -4, 30, 8);
      ctx.strokeStyle = '#d49a38';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(6, -18); ctx.quadraticCurveTo(14, 0, 6, 18);
      ctx.stroke();
      // Glowing siege bolt
      ctx.strokeStyle = '#ffbe55';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(-10 - recoil, 0); ctx.lineTo(24 - recoil, 0);
      ctx.stroke();
      ctx.fillStyle = '#fff1cc';
      ctx.beginPath();
      ctx.moveTo(28 - recoil, 0); ctx.lineTo(19 - recoil, -4.5); ctx.lineTo(19 - recoil, 4.5);
      ctx.closePath(); ctx.fill();
    } else if (tw.type === 'frost') {
      // Crystalline glacier obelisk
      const pulse = 1 + Math.sin(time * 4 + tw.row) * 0.12;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const fg = ctx.createRadialGradient(0, 0, 2, 0, 0, 22 * pulse);
      fg.addColorStop(0, 'rgba(135, 245, 255, 0.75)');
      fg.addColorStop(1, 'rgba(0, 180, 220, 0)');
      ctx.fillStyle = fg;
      ctx.beginPath(); ctx.arc(0, 0, 22 * pulse, 0, Math.PI * 2); ctx.fill();
      ctx.restore();

      ctx.rotate(-time * 0.7);
      for (let i = 0; i < 6; i++) {
        ctx.rotate(Math.PI / 3);
        ctx.fillStyle = i % 2 === 0 ? '#a8f6ff' : '#31c7e0';
        ctx.beginPath();
        ctx.moveTo(0, 0); ctx.lineTo(5, -6); ctx.lineTo(0, -15); ctx.lineTo(-5, -6);
        ctx.closePath(); ctx.fill();
      }
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.arc(0, 0, 4.5, 0, Math.PI * 2); ctx.fill();
    } else if (tw.type === 'cannon') {
      // Cast-iron heavy bombard barrel with brass reinforcement bands
      const bg = ctx.createLinearGradient(0, -9, 0, 9);
      bg.addColorStop(0, '#5a5d66');
      bg.addColorStop(0.35, '#8c909c');
      bg.addColorStop(0.7, '#2c2e36');
      bg.addColorStop(1, '#16171c');
      ctx.fillStyle = bg;
      ctx.beginPath();
      ctx.roundRect(-12 - recoil, -8.5, 32, 17, 5);
      ctx.fill();
      // Brass bands
      ctx.fillStyle = '#d4af37';
      ctx.fillRect(-4 - recoil, -9, 3.5, 18);
      ctx.fillRect(11 - recoil, -9, 3.5, 18);
      // Muzzle opening
      ctx.fillStyle = '#09090d';
      ctx.beginPath(); ctx.ellipse(19.5 - recoil, 0, 2.5, 6.5, 0, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();

    // Level stars badge at bottom of tower
    if (lv > 1) {
      ctx.fillStyle = '#ffd966';
      ctx.font = 'bold 10px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('★'.repeat(lv), 0, 27);
    }

    ctx.restore();
  }

  _drawEnemyHD(ctx, e, time) {
    const r = e.radius;
    const bob = Math.sin(time * (6 + e.speed * 3) + e.id) * 2.2;

    ctx.save();
    ctx.translate(e.x, e.y);

    // Soft ground shadow
    ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
    ctx.beginPath();
    ctx.ellipse(2, r * 0.72, r * 0.85, r * 0.42, 0, 0, Math.PI * 2);
    ctx.fill();

    // Slow frost aura under enemy
    if (e.slowTimer > 0) {
      ctx.strokeStyle = 'rgba(110, 238, 255, 0.75)';
      ctx.fillStyle = 'rgba(70, 215, 255, 0.18)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(0, 2, r + 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    ctx.save();
    ctx.translate(0, bob);

    if (e.type === 'dragon') {
      // Animated flapping wings
      const flap = Math.sin(time * 9 + e.id) * 0.45;
      ctx.fillStyle = '#7d1515';
      for (const side of [-1, 1]) {
        ctx.save();
        ctx.scale(side, 1);
        ctx.rotate(flap);
        ctx.beginPath();
        ctx.moveTo(4, -2);
        ctx.quadraticCurveTo(26, -24, 34, -4);
        ctx.quadraticCurveTo(20, 8, 6, 6);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = '#ff7b38';
        ctx.lineWidth = 1.4;
        ctx.stroke();
        ctx.restore();
      }
      // Body & horned head
      const dg = ctx.createRadialGradient(-4, -6, 3, 0, 0, r);
      dg.addColorStop(0, '#ff6842');
      dg.addColorStop(0.55, '#b82020');
      dg.addColorStop(1, '#4a0b0b');
      ctx.fillStyle = dg;
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 0.82, r * 0.92, 0, 0, Math.PI * 2);
      ctx.fill();
      // Golden horns
      ctx.strokeStyle = '#ffd070';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(-8, -14); ctx.lineTo(-15, -24);
      ctx.moveTo(8, -14); ctx.lineTo(15, -24);
      ctx.stroke();
    } else if (e.type === 'wraith') {
      // Floating ethereal cloak with glowing core
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const wg = ctx.createRadialGradient(0, -2, 2, 0, -2, r * 1.4);
      wg.addColorStop(0, 'rgba(195, 145, 255, 0.7)');
      wg.addColorStop(1, 'rgba(90, 30, 190, 0)');
      ctx.fillStyle = wg;
      ctx.beginPath(); ctx.arc(0, -2, r * 1.4, 0, Math.PI * 2); ctx.fill();
      ctx.restore();

      const cloak = ctx.createLinearGradient(0, -r, 0, r);
      cloak.addColorStop(0, '#36196b');
      cloak.addColorStop(1, 'rgba(90, 48, 175, 0.25)');
      ctx.fillStyle = cloak;
      ctx.beginPath();
      ctx.arc(0, -3, r * 0.85, Math.PI, 0);
      ctx.lineTo(r * 0.75, r * 0.9);
      ctx.lineTo(0, r * 0.55);
      ctx.lineTo(-r * 0.75, r * 0.9);
      ctx.closePath();
      ctx.fill();
    } else {
      // Painted shaded armored humanoid body (Goblin, Skeleton, Orc, Troll)
      const g = ctx.createRadialGradient(-r * 0.3, -r * 0.35, 2, 0, 0, r);
      g.addColorStop(0, e.accent);
      g.addColorStop(0.6, e.color);
      g.addColorStop(1, '#1a1b20');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.88, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.55)';
      ctx.lineWidth = 1.6;
      ctx.stroke();

      // Shoulder pauldrons for Orc / Troll
      if (e.type === 'orc' || e.type === 'troll') {
        ctx.fillStyle = '#4c382c';
        ctx.beginPath();
        ctx.ellipse(-r * 0.72, 1, r * 0.34, r * 0.48, -0.3, 0, Math.PI * 2);
        ctx.ellipse(r * 0.72, 1, r * 0.34, r * 0.48, 0.3, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Glowing eyes
    ctx.fillStyle = e.type === 'dragon' || e.type === 'wraith' ? '#fff066' : e.type === 'skeleton' ? '#ff4444' : '#ffdf70';
    ctx.beginPath();
    ctx.arc(-r * 0.28, -r * 0.18, Math.max(1.8, r * 0.13), 0, Math.PI * 2);
    ctx.arc(r * 0.28, -r * 0.18, Math.max(1.8, r * 0.13), 0, Math.PI * 2);
    ctx.fill();

    // Hit flash overlay
    if (e.hitFlash > 0) {
      ctx.fillStyle = `rgba(255, 255, 255, ${Math.min(0.8, e.hitFlash * 5)})`;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.92, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // Crisp HD Health Bar
    const bw = Math.max(28, r * 2.1);
    const bh = e.boss ? 6 : 4.5;
    const bx = -bw / 2;
    const by = -r - 12;
    const pct = Math.max(0, e.hp / e.hpMax);

    ctx.fillStyle = 'rgba(8, 10, 16, 0.85)';
    ctx.beginPath(); ctx.roundRect(bx - 1, by - 1, bw + 2, bh + 2, 3); ctx.fill();
    ctx.fillStyle = pct > 0.55 ? '#34c77b' : pct > 0.25 ? '#f5a623' : '#e04848';
    ctx.beginPath(); ctx.roundRect(bx, by, bw * pct, bh, 2); ctx.fill();

    ctx.restore();
  }

  _drawProjectileHD(ctx, p) {
    ctx.save();
    // Motion trail
    if (p.trail && p.trail.length > 1) {
      ctx.strokeStyle = p.glow;
      ctx.lineWidth = p.type === 'cannon' ? 4 : 2.2;
      ctx.lineCap = 'round';
      ctx.globalAlpha = 0.42;
      ctx.beginPath();
      p.trail.forEach((pt, idx) => {
        if (idx === 0) ctx.moveTo(pt.x, pt.y); else ctx.lineTo(pt.x, pt.y);
      });
      ctx.stroke();
    }

    // Additive light bloom
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.85;
    const r = p.type === 'cannon' ? 14 : p.type === 'mage' ? 13 : 9;
    const g = ctx.createRadialGradient(p.x, p.y, 1, p.x, p.y, r);
    g.addColorStop(0, '#ffffff');
    g.addColorStop(0.45, p.glow);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
    ctx.fill();

    // Solid projectile core
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.translate(p.x, p.y);
    ctx.rotate(p.angle);
    if (p.type === 'archer' || p.type === 'ballista') {
      const len = p.type === 'ballista' ? 16 : 11;
      ctx.strokeStyle = '#fff5d6';
      ctx.lineWidth = p.type === 'ballista' ? 3 : 2;
      ctx.beginPath(); ctx.moveTo(-len * 0.6, 0); ctx.lineTo(len * 0.6, 0); ctx.stroke();
    } else {
      ctx.fillStyle = p.type === 'cannon' ? '#2c2e38' : '#ffffff';
      ctx.beginPath(); ctx.arc(0, 0, p.type === 'cannon' ? 5.5 : 4, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }

  _drawFX(ctx, biome, time) {
    // 1. Drifting atmospheric embers/snow
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const em of this.fx.embers) {
      const a = 0.25 + Math.sin(em.phase * 2) * 0.2;
      ctx.fillStyle = biome.emberColor;
      ctx.globalAlpha = Math.max(0.05, a);
      ctx.beginPath();
      ctx.arc(em.x, em.y, em.r, 0, Math.PI * 2);
      ctx.fill();
    }

    // 2. Chain lightning arcs
    for (const b of this.fx.bolts) {
      ctx.globalAlpha = Math.max(0, b.life / b.maxLife);
      ctx.strokeStyle = b.color;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(b.x1, b.y1);
      const midX = (b.x1 + b.x2) / 2 + (Math.random() - 0.5) * 18;
      const midY = (b.y1 + b.y2) / 2 + (Math.random() - 0.5) * 18;
      ctx.lineTo(midX, midY);
      ctx.lineTo(b.x2, b.y2);
      ctx.stroke();
    }

    // 3. Shockwave rings
    for (const ring of this.fx.rings) {
      ctx.globalAlpha = Math.max(0, ring.life / ring.maxLife) * 0.75;
      ctx.strokeStyle = ring.color;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(ring.x, ring.y, ring.r, 0, Math.PI * 2);
      ctx.stroke();
    }

    // 4. Particles
    for (const p of this.fx.particles) {
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // 5. Crisp floating damage / gold text
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const t of this.fx.texts) {
      ctx.globalAlpha = Math.min(1, (t.life / t.maxLife) * 1.4);
      ctx.font = `700 ${t.size}px Inter, sans-serif`;
      ctx.fillStyle = 'rgba(0,0,0,0.78)';
      ctx.fillText(t.text, t.x + 1.2, t.y + 1.2);
      ctx.fillStyle = t.color;
      ctx.fillText(t.text, t.x, t.y);
    }
    ctx.restore();
  }
};
