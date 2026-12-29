// HD Renderer v3.0 — Real-Time 2D Dynamic Lightmap, Decals, Spells & Articulated Enemies
window.TS = window.TS || {};

TS.EffectsPool = class EffectsPool {
  constructor() {
    this.particles = [];
    this.rings = [];
    this.texts = [];
    this.bolts = [];
    this.beams = [];      // Dragon breath / summon beams
    this.decals = [];     // Lava craters, scorch marks, necromancer runes
    this.meteors = [];    // Falling meteor animations
    this.embers = [];
    this.snowflakes = [];
    this.shake = 0;
  }

  initAtmosphere(W, H) {
    this.embers = [];
    for (let i = 0; i < 32; i++) {
      this.embers.push({
        x: Math.random() * W, y: Math.random() * H,
        vx: (Math.random() - 0.35) * 14, vy: -8 - Math.random() * 18,
        r: 1.2 + Math.random() * 2.5, phase: Math.random() * Math.PI * 2,
      });
    }
    this.snowflakes = [];
    for (let i = 0; i < 75; i++) {
      this.snowflakes.push({
        x: Math.random() * W, y: Math.random() * H,
        vx: -180 - Math.random() * 140, vy: 220 + Math.random() * 160,
        r: 1.5 + Math.random() * 2.8,
      });
    }
  }

  addShake(amount) { this.shake = Math.min(15, Math.max(this.shake, amount)); }

  spawnParticles(x, y, color, count = 10, speed = 95, size = 3.2) {
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = (0.28 + Math.random() * 0.85) * speed;
      this.particles.push({
        x, y, vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd,
        life: 0.28 + Math.random() * 0.38, maxLife: 0.66,
        color, size: size * (0.6 + Math.random() * 0.75),
      });
    }
  }

  spawnRing(x, y, maxR, color) {
    this.rings.push({ x, y, r: 6, maxR, color, life: 0.36, maxLife: 0.36 });
  }

  spawnText(x, y, text, color = '#ff6b6b', size = 14) {
    this.texts.push({ x: x + (Math.random() - 0.5) * 16, y, vy: -40, text, color, size, life: 0.78, maxLife: 0.78 });
  }

  spawnLightning(x1, y1, x2, y2, color = '#d6a4ff') {
    this.bolts.push({ x1, y1, x2, y2, color, life: 0.22, maxLife: 0.22 });
  }

  spawnBeam(x1, y1, x2, y2, color = '#ff5722', width = 8, life = 0.45) {
    this.beams.push({ x1, y1, x2, y2, color, width, life, maxLife: life });
  }

  spawnDecal(x, y, type, radius, life) {
    this.decals.push({ x, y, type, radius, life, maxLife: life, tick: 0 });
  }

  spawnMeteor(tx, ty, delay, onImpact) {
    this.meteors.push({
      tx, ty,
      sx: tx + 190, sy: ty - 380,
      x: tx + 190, y: ty - 380,
      delay,
      t: 0,
      dur: 0.42,
      impacted: false,
      onImpact,
    });
  }

  update(dt, rawDt, W, H, blizzardActive) {
    this.shake = Math.max(0, this.shake - rawDt * 30);

    // Falling meteors
    for (let i = this.meteors.length - 1; i >= 0; i--) {
      const m = this.meteors[i];
      if (m.delay > 0) { m.delay -= dt; continue; }
      m.t += dt / m.dur;
      const p = Math.min(1, m.t);
      const ease = p * p;
      m.x = m.sx + (m.tx - m.sx) * ease;
      m.y = m.sy + (m.ty - m.sy) * ease;
      if (Math.random() < 0.7) {
        this.spawnParticles(m.x, m.y, '#ff9138', 1, 40, 3.2);
      }
      if (p >= 1 && !m.impacted) {
        m.impacted = true;
        if (m.onImpact) m.onImpact(m.tx, m.ty);
        this.meteors.splice(i, 1);
      }
    }

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.x += p.vx * rawDt; p.y += p.vy * rawDt;
      p.vx *= 0.93; p.vy *= 0.93;
      p.life -= rawDt;
      if (p.life <= 0) this.particles.splice(i, 1);
    }

    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i];
      r.life -= rawDt;
      const prog = 1 - Math.max(0, r.life / r.maxLife);
      r.r = 6 + (r.maxR - 6) * prog;
      if (r.life <= 0) this.rings.splice(i, 1);
    }

    for (let i = this.texts.length - 1; i >= 0; i--) {
      const t = this.texts[i];
      t.y += t.vy * rawDt; t.life -= rawDt;
      if (t.life <= 0) this.texts.splice(i, 1);
    }

    for (let i = this.bolts.length - 1; i >= 0; i--) {
      this.bolts[i].life -= rawDt;
      if (this.bolts[i].life <= 0) this.bolts.splice(i, 1);
    }

    for (let i = this.beams.length - 1; i >= 0; i--) {
      this.beams[i].life -= rawDt;
      if (this.beams[i].life <= 0) this.beams.splice(i, 1);
    }

    for (let i = this.decals.length - 1; i >= 0; i--) {
      this.decals[i].life -= dt;
      if (this.decals[i].life <= 0) this.decals.splice(i, 1);
    }

    for (const e of this.embers) {
      e.phase += rawDt * 2.2;
      const dirY = (window.game && window.game.biomeId === 'glacial') ? -e.vy * 1.25 : e.vy;
      e.x += (e.vx + Math.sin(e.phase) * 12) * rawDt;
      e.y += dirY * rawDt;
      if (e.y < -10) { e.y = H + 10; e.x = Math.random() * W; }
      if (e.y > H + 10) { e.y = -10; e.x = Math.random() * W; }
      if (e.x < -10) e.x = W + 10;
      if (e.x > W + 10) e.x = -10;
    }

    if (blizzardActive) {
      for (const s of this.snowflakes) {
        s.x += s.vx * rawDt;
        s.y += s.vy * rawDt;
        if (s.y > H + 10) { s.y = -10; s.x = Math.random() * (W + 200); }
        if (s.x < -10) { s.x = W + 10; s.y = Math.random() * H; }
      }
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
    this.quality = 'ultra'; // ultra | high | low

    // Half-resolution offscreen dynamic lightmap (super fast GPU-friendly lighting)
    this.lightScale = 0.5;
    this.lightCanvas = document.createElement('canvas');
    this.lightCanvas.width = Math.round(this.W * this.lightScale);
    this.lightCanvas.height = Math.round(this.H * this.lightScale);
    this.lightCtx = this.lightCanvas.getContext('2d');

    this.resizeHiDPI();
  }

  setQuality(q) {
    this.quality = q;
    this.resizeHiDPI();
  }

  fitToContainer() {
    const holder = this.canvas.parentElement;
    if (!holder) return;
    const availW = holder.clientWidth - 2;
    const availH = holder.clientHeight - 2;
    if (availW <= 10 || availH <= 10) return;
    const aspect = this.W / this.H; // Exact 14:10 aspect ratio
    let drawW = availW;
    let drawH = drawW / aspect;
    if (drawH > availH) {
      drawH = availH;
      drawW = drawH * aspect;
    }
    this.canvas.style.width = `${Math.floor(drawW)}px`;
    this.canvas.style.height = `${Math.floor(drawH)}px`;
  }

  resizeHiDPI() {
    const maxDpr = this.quality === 'low' ? 1 : 2;
    const dpr = Math.min(window.devicePixelRatio || 1, maxDpr);
    this.canvas.width = Math.round(this.W * dpr);
    this.canvas.height = Math.round(this.H * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.ctx.imageSmoothingEnabled = true;
    this.ctx.imageSmoothingQuality = this.quality === 'low' ? 'medium' : 'high';
    this.fitToContainer();
  }

  render(state, time) {
    const ctx = this.ctx;
    const T = TS.CONFIG.TILE;
    const biome = TS.CONFIG.BIOMES[state.biomeId] || TS.CONFIG.BIOMES.ruins;

    ctx.save();
    if (this.fx.shake > 0.2) {
      ctx.translate((Math.random() - 0.5) * this.fx.shake, (Math.random() - 0.5) * this.fx.shake);
    }

    // 1. Pre-baked HD Static Map
    if (this.tex.staticMapCanvas) {
      ctx.drawImage(this.tex.staticMapCanvas, 0, 0, this.W, this.H);
    } else {
      ctx.fillStyle = '#0d1018';
      ctx.fillRect(0, 0, this.W, this.H);
    }

    // 2. Ground Decals (Lava Craters, Necromancer Runes, Scorch Marks)
    this._drawDecals(ctx, time);

    // 3. Hover Range / Spell Targeting Reticle
    this._drawHoverAndRanges(ctx, state, T, time);

    // 4. Biome Scenery Props (Trees, Volcanoes, Ice Mountains, Ruins, Crystals)
    if (state.props && state.props.length > 0) {
      for (const pr of state.props) {
        this._drawPropHD(ctx, pr, T, time, state.inspectedProp === pr);
      }
    }

    // 5. Towers
    for (const tw of state.towers) {
      this._drawTowerHD(ctx, tw, T, time, state.inspectedTower === tw, state.edictTimer > 0);
    }

    // 6. Enemies (Y-sorted)
    const sortedEnemies = [...state.enemies].sort((a, b) => a.y - b.y);
    for (const e of sortedEnemies) {
      this._drawEnemyHD(ctx, e, time, state.edictTimer > 0);
    }

    // 6. Projectiles & Falling Meteors
    for (const p of state.projectiles) this._drawProjectileHD(ctx, p);
    this._drawMeteors(ctx);

    // 7. REAL-TIME 2D DYNAMIC LIGHTMAP (Ultra & High quality)
    if (this.quality !== 'low') {
      this._applyDynamicLightmap(ctx, state, biome, time);
    }

    // 8. Additive Emissive FX (Beams, Lightning, Rings, Particles, Blizzard, Edict)
    this._drawFX(ctx, state, biome, time);

    // 9. Atmospheric Vignette
    const vig = ctx.createRadialGradient(this.W / 2, this.H / 2, this.H * 0.38, this.W / 2, this.H / 2, this.W * 0.7);
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(1, 'rgba(4,5,10,0.46)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, this.W, this.H);

    ctx.restore();
  }

  _applyDynamicLightmap(ctx, state, biome, time) {
    const lctx = this.lightCtx;
    const S = this.lightScale;
    const LW = this.lightCanvas.width;
    const LH = this.lightCanvas.height;
    const T = TS.CONFIG.TILE;

    // Ambient twilight fill
    lctx.globalCompositeOperation = 'source-over';
    lctx.fillStyle = state.blizzardTimer > 0
      ? 'rgb(120, 155, 195)'
      : state.edictTimer > 0
      ? 'rgb(165, 150, 118)'
      : biome.ambientLight;
    lctx.fillRect(0, 0, LW, LH);

    // Punch warm/arcane lights additively onto the lightmap
    lctx.globalCompositeOperation = 'lighter';
    const addLight = (x, y, rad, color) => {
      const lx = x * S, ly = y * S, lr = rad * S;
      const g = lctx.createRadialGradient(lx, ly, 1, lx, ly, lr);
      g.addColorStop(0, color);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      lctx.fillStyle = g;
      lctx.beginPath();
      lctx.arc(lx, ly, lr, 0, Math.PI * 2);
      lctx.fill();
    };

    // Portals
    if (state.path && state.path.length > 1) {
      const pulse = 0.9 + Math.sin(time * 5) * 0.12;
      const [sc, sr] = state.path[0];
      const [ec, er] = state.path[state.path.length - 1];
      addLight(sc * T + T / 2, sr * T + T / 2, 115 * pulse, 'rgba(70, 235, 150, 0.72)');
      addLight(ec * T + T / 2, er * T + T / 2, 130 * pulse, 'rgba(255, 110, 70, 0.78)');
    }

    // Towers cast localized light
    for (const tw of state.towers) {
      const tx = tw.col * T + T / 2;
      const ty = tw.row * T + T / 2;
      const spec = TS.CONFIG.TOWERS[tw.type];
      const baseR = tw.type === 'mage' || tw.type === 'frost' ? 110 : 78;
      const r = baseR + (tw.level - 1) * 18 + (tw.recoil > 0.2 ? 32 : 0);
      addLight(tx, ty, r, tw.stunTimer > 0 ? 'rgba(255, 80, 30, 0.7)' : spec.lightColor);
    }

    // Projectiles illuminate the ground as they fly over stones!
    for (const p of state.projectiles) {
      addLight(p.x, p.y, p.type === 'cannon' || p.type === 'mage' ? 88 : 54, p.lightColor || 'rgba(255,220,140,0.65)');
    }

    // Bosses & Necromancers emit eerie lights
    for (const e of state.enemies) {
      if (e.boss) {
        addLight(e.x, e.y, 135, e.type === 'dragon' ? 'rgba(255, 95, 45, 0.75)' : 'rgba(130, 255, 180, 0.7)');
      } else if (e.type === 'necromancer') {
        addLight(e.x, e.y, 82, 'rgba(75, 255, 155, 0.52)');
      } else if (e.type === 'wraith') {
        addLight(e.x, e.y, 65, 'rgba(170, 110, 255, 0.45)');
      }
    }

    // Scenic environment lights (Volcanoes, Lava Pools, Ruin Braziers, Ice Crystals)
    if (state.props) {
      for (const pr of state.props) {
        const px = pr.col * T + T / 2, py = pr.row * T + T / 2;
        const flick = 0.9 + Math.sin(time * 6.5 + pr.seed) * 0.12;
        if (pr.kind === 'volcano')      addLight(px, py - 6, 138 * flick, 'rgba(255, 95, 28, 0.88)');
        else if (pr.kind === 'lava_pool')    addLight(px, py, 108 * flick, 'rgba(255, 110, 32, 0.72)');
        else if (pr.kind === 'ruin_arch')    addLight(px, py - 4, 105 * flick, 'rgba(255, 175, 75, 0.68)');
        else if (pr.kind === 'ruin_pillar')  addLight(px, py - 6, 78 * flick, 'rgba(255, 165, 65, 0.50)');
        else if (pr.kind === 'ice_crystal')  addLight(px, py - 4, 96 * flick, 'rgba(95, 235, 255, 0.68)');
        else if (pr.kind === 'charred_tree') addLight(px, py, 64 * flick, 'rgba(255, 95, 35, 0.36)');
      }
    }

    // Active lava craters, meteors & shockwaves
    for (const d of this.fx.decals) {
      if (d.type === 'lava') addLight(d.x, d.y, d.radius * 1.9, 'rgba(255, 110, 35, 0.85)');
      if (d.type === 'necro_rune') addLight(d.x, d.y, d.radius * 1.8, 'rgba(75, 255, 150, 0.75)');
    }
    for (const m of this.fx.meteors) {
      if (m.delay <= 0) addLight(m.x, m.y, 145, 'rgba(255, 145, 50, 0.95)');
    }
    for (const ring of this.fx.rings) {
      addLight(ring.x, ring.y, ring.maxR * 1.5, 'rgba(255, 185, 95, 0.55)');
    }

    // Multiply lightmap onto main HD canvas
    ctx.save();
    ctx.globalCompositeOperation = 'multiply';
    ctx.drawImage(this.lightCanvas, 0, 0, this.W, this.H);
    ctx.restore();
  }

  _drawDecals(ctx, time) {
    for (const d of this.fx.decals) {
      const alpha = Math.min(1, d.life / Math.min(1.0, d.maxLife));
      ctx.save();
      ctx.globalAlpha = alpha;
      if (d.type === 'lava') {
        const pulse = 0.9 + Math.sin(time * 9 + d.x) * 0.12;
        const g = ctx.createRadialGradient(d.x, d.y, 3, d.x, d.y, d.radius);
        g.addColorStop(0, 'rgba(255, 225, 120, 0.9)');
        g.addColorStop(0.4, 'rgba(255, 90, 20, 0.75)');
        g.addColorStop(0.78, 'rgba(45, 14, 10, 0.75)');
        g.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(d.x, d.y, d.radius * pulse, 0, Math.PI * 2);
        ctx.fill();
      } else if (d.type === 'necro_rune') {
        ctx.strokeStyle = '#52ff9e';
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(d.x, d.y, d.radius, 0, Math.PI * 2); ctx.stroke();
        ctx.beginPath(); ctx.arc(d.x, d.y, d.radius * 0.65, time * 2, time * 2 + Math.PI * 1.5); ctx.stroke();
      } else if (d.type === 'scorch') {
        const g = ctx.createRadialGradient(d.x, d.y, 2, d.x, d.y, d.radius);
        g.addColorStop(0, 'rgba(10, 8, 8, 0.65)');
        g.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(d.x, d.y, d.radius, 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore();
    }
  }

  _drawHoverAndRanges(ctx, state, T, time) {
    // Active Spell Target Reticle (Meteor)
    if (state.targetingSpell === 'meteor' && state.mouseX >= 0) {
      const rad = TS.CONFIG.SPELLS.meteor.radius * T;
      const pulse = 1 + Math.sin(time * 8) * 0.05;
      ctx.save();
      ctx.fillStyle = 'rgba(255, 85, 35, 0.16)';
      ctx.strokeStyle = '#ff7b38';
      ctx.lineWidth = 2.4;
      ctx.setLineDash([8, 6]);
      ctx.beginPath();
      ctx.arc(state.mouseX, state.mouseY, rad * pulse, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.setLineDash([]);
      // Crosshair center
      ctx.strokeStyle = '#ffd966';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(state.mouseX - 14, state.mouseY); ctx.lineTo(state.mouseX + 14, state.mouseY);
      ctx.moveTo(state.mouseX, state.mouseY - 14); ctx.lineTo(state.mouseX, state.mouseY + 14);
      ctx.stroke();
      ctx.restore();
      return;
    }

    if (state.inspectedTower) {
      const tw = state.inspectedTower;
      const cx = tw.col * T + T / 2, cy = tw.row * T + T / 2;
      const rad = state.getTowerStats(tw).range * T;
      ctx.save();
      ctx.fillStyle = 'rgba(212, 175, 55, 0.10)';
      ctx.strokeStyle = 'rgba(255, 217, 102, 0.68)';
      ctx.lineWidth = 1.75;
      ctx.setLineDash([7, 5]);
      ctx.beginPath(); ctx.arc(cx, cy, rad, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.restore();
    }

    if (state.selectedTowerType && state.hoverCol >= 0 && state.hoverRow >= 0) {
      const c = state.hoverCol, r = state.hoverRow;
      const valid = state.canPlaceAt(c, r);
      const x = c * T, y = r * T, cx = x + T / 2, cy = y + T / 2;
      const spec = TS.CONFIG.TOWERS[state.selectedTowerType];
      ctx.save();
      ctx.fillStyle = valid ? 'rgba(212, 175, 55, 0.11)' : 'rgba(224, 72, 72, 0.10)';
      ctx.strokeStyle = valid ? 'rgba(255, 217, 102, 0.55)' : 'rgba(224, 72, 72, 0.5)';
      ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(cx, cy, spec.range * T, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

      ctx.fillStyle = valid ? 'rgba(212, 175, 55, 0.24)' : 'rgba(224, 72, 72, 0.28)';
      ctx.strokeStyle = valid ? '#ffd966' : '#ff5b5b';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.roundRect(x + 3, y + 3, T - 6, T - 6, 8); ctx.fill(); ctx.stroke();
      ctx.restore();
    }
  }

  _drawPropHD(ctx, pr, T, time, isInspected) {
    const cx = pr.col * T + T / 2;
    const cy = pr.row * T + T / 2;
    const s = (pr.scale || 1) * 1.18;
    const sway = Math.sin(time * 1.9 + pr.seed) * 2.1;

    ctx.save();
    ctx.translate(cx, cy);

    // Selection halo when inspecting a scenery obstacle
    if (isInspected) {
      ctx.strokeStyle = pr.clearable ? '#ffd966' : '#38d9f5';
      ctx.lineWidth = 2;
      ctx.setLineDash([5, 4]);
      ctx.beginPath(); ctx.arc(0, 0, 31, 0, Math.PI * 2); ctx.stroke();
      ctx.setLineDash([]);
    }

    if (pr.kind === 'moss_pond') {
      // Gentle animated water shimmer ripples
      const r1 = 8 + ((time * 7 + pr.seed * 3) % 14);
      const a = Math.max(0, 1 - r1 / 22) * 0.25;
      ctx.strokeStyle = `rgba(170, 235, 240, ${a})`;
      ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.ellipse(0, 0, r1, r1 * 0.72, 0, 0, Math.PI * 2); ctx.stroke();
    } else if (pr.kind === 'lava_pool') {
      // Bubbling magma glow & popping lava blisters
      const pulse = 0.85 + Math.sin(time * 5 + pr.seed) * 0.15;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const g = ctx.createRadialGradient(0, 0, 2, 0, 0, 24 * s * pulse);
      g.addColorStop(0, 'rgba(255, 235, 135, 0.55)');
      g.addColorStop(0.55, 'rgba(255, 95, 20, 0.25)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.ellipse(0, 0, 24 * s * pulse, 18 * s * pulse, 0, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
      const bx = Math.sin(pr.seed * 7) * 9, by = Math.cos(pr.seed * 5) * 6;
      const br = 2 + Math.abs(Math.sin(time * 3.4 + pr.seed)) * 3.5;
      ctx.fillStyle = '#ffe588';
      ctx.beginPath(); ctx.arc(bx, by, br, 0, Math.PI * 2); ctx.fill();
    } else if (pr.kind === 'frozen_lake') {
      // Subtle specular glint moving across frozen surface
      const gl = 0.15 + Math.abs(Math.sin(time * 1.4 + pr.seed)) * 0.22;
      ctx.strokeStyle = `rgba(235, 250, 255, ${gl})`;
      ctx.lineWidth = 2.2;
      ctx.beginPath(); ctx.moveTo(-14, -9); ctx.lineTo(-4, -15); ctx.stroke();
    } else if (pr.kind === 'ancient_oak') {
      // Heavy gnarled trunk + multi-layered painted oak canopy with wind sway
      ctx.fillStyle = '#3d2a1c';
      ctx.beginPath();
      ctx.moveTo(-7, 14); ctx.quadraticCurveTo(-5, 2, -4, -4);
      ctx.lineTo(4, -4); ctx.quadraticCurveTo(5, 2, 8, 14);
      ctx.closePath(); ctx.fill();
      const clusters = [
        [-11, -2, 14, '#1b3818', '#2d5724'],
        [11, -1,  13, '#1a3417', '#2b5222'],
        [0,  -12, 17, '#22451c', '#3d702c'],
        [-6, -9,  12, '#2d5924', '#4e8736'],
        [7,  -9,  11, '#264f20', '#457c30'],
      ];
      for (const [ox, oy, rad, dark, light] of clusters) {
        const lx = ox + sway * 0.7, ly = oy;
        const g = ctx.createRadialGradient(lx - rad * 0.3, ly - rad * 0.35, 2, lx, ly, rad * s);
        g.addColorStop(0, light); g.addColorStop(1, dark);
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(lx, ly, rad * s, 0, Math.PI * 2); ctx.fill();
      }
    } else if (pr.kind === 'pine_tree' || pr.kind === 'snow_pine') {
      const isSnow = pr.kind === 'snow_pine';
      // Trunk
      ctx.fillStyle = '#3b281c';
      ctx.fillRect(-3.5, 6, 7, 12);
      // 3 tiered conifer layers (2.5D top-down perspective)
      const tiers = [
        { y: 4,  r: 22 * s, c1: isSnow ? '#355c6e' : '#1b3a22', c2: isSnow ? '#1a3342' : '#0f2214' },
        { y: -5, r: 17 * s, c1: isSnow ? '#5b8ba3' : '#26522c', c2: isSnow ? '#25485c' : '#142e18' },
        { y: -14,r: 12 * s, c1: isSnow ? '#d4f1ff' : '#3b733c', c2: isSnow ? '#6fa3bd' : '#1c3e20' },
      ];
      for (let ti = 0; ti < tiers.length; ti++) {
        const t = tiers[ti];
        const sx = sway * (0.4 + ti * 0.3);
        const g = ctx.createRadialGradient(sx - 4, t.y - 4, 2, sx, t.y, t.r);
        g.addColorStop(0, t.c1); g.addColorStop(1, t.c2);
        ctx.fillStyle = g;
        ctx.beginPath();
        const spikes = 9;
        for (let i = 0; i < spikes * 2; i++) {
          const a = (i / (spikes * 2)) * Math.PI * 2 + pr.rot;
          const rad = i % 2 === 0 ? t.r : t.r * 0.68;
          const px = sx + Math.cos(a) * rad, py = t.y + Math.sin(a) * rad * 0.88;
          if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fill();
        if (isSnow && ti >= 1) {
          ctx.fillStyle = 'rgba(235, 248, 255, 0.72)';
          ctx.beginPath();
          ctx.arc(sx - 2, t.y - 2, t.r * 0.42, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    } else if (pr.kind === 'ruin_arch' || pr.kind === 'ruin_pillar') {
      const isArch = pr.kind === 'ruin_arch';
      // Carved masonry stone pillars + mossy lintel + flickering brazier flame
      const drawStonePillar = (px, py, rad) => {
        const pg = ctx.createRadialGradient(px - 2, py - 3, 1, px, py, rad);
        pg.addColorStop(0, '#9c968a'); pg.addColorStop(0.65, '#59554e'); pg.addColorStop(1, '#2a2826');
        ctx.fillStyle = pg;
        ctx.beginPath(); ctx.arc(px, py, rad, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#1f1e1c'; ctx.lineWidth = 1.2; ctx.stroke();
      };
      if (isArch) {
        drawStonePillar(-15, 2, 10);
        drawStonePillar(15, 2, 10);
        // Broken stone arch beam across top
        const ag = ctx.createLinearGradient(-20, -14, 20, -2);
        ag.addColorStop(0, '#8d877b'); ag.addColorStop(1, '#44413c');
        ctx.fillStyle = ag;
        ctx.beginPath();
        ctx.roundRect(-21, -14, 42, 11, 3);
        ctx.fill();
        ctx.strokeStyle = '#242220'; ctx.lineWidth = 1.2; ctx.stroke();
        // Moss patches
        ctx.fillStyle = 'rgba(72, 118, 48, 0.75)';
        ctx.beginPath(); ctx.ellipse(-10, -12, 7, 3.5, 0.2, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.ellipse(12, 4, 5, 3, -0.3, 0, Math.PI * 2); ctx.fill();
      } else {
        drawStonePillar(0, 2, 13);
        // Fallen stone slab beside pillar
        ctx.fillStyle = '#5c5850';
        ctx.save(); ctx.rotate(pr.rot);
        ctx.beginPath(); ctx.roundRect(4, 4, 15, 8, 2); ctx.fill();
        ctx.restore();
      }
      // Flickering warm brazier torch flame
      const fy = isArch ? -11 : -4;
      const fp = 1 + Math.sin(time * 11 + pr.seed) * 0.2;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const fg = ctx.createRadialGradient(0, fy, 1, 0, fy, 14 * fp);
      fg.addColorStop(0, '#fff7c2'); fg.addColorStop(0.45, 'rgba(255, 140, 35, 0.8)'); fg.addColorStop(1, 'rgba(255, 80, 10, 0)');
      ctx.fillStyle = fg;
      ctx.beginPath(); ctx.arc(0, fy, 14 * fp, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
      ctx.fillStyle = '#fff1a8';
      ctx.beginPath(); ctx.arc(0, fy, 3.2 * fp, 0, Math.PI * 2); ctx.fill();
    } else if (pr.kind === 'volcano') {
      // Sculpted volcanic cone + magma crater + animated lava veins & rising ash puff
      const vg = ctx.createRadialGradient(-7, -9, 5, 0, 2, 31 * s);
      vg.addColorStop(0, '#5a433d');
      vg.addColorStop(0.55, '#332524');
      vg.addColorStop(1, '#181113');
      ctx.fillStyle = vg;
      ctx.beginPath();
      const pts = 10;
      for (let i = 0; i < pts; i++) {
        const a = (i / pts) * Math.PI * 2;
        const rad = (27 + (i % 2 === 0 ? 4 : -2)) * s;
        const px = Math.cos(a) * rad, py = 2 + Math.sin(a) * rad * 0.82;
        if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#120b0c'; ctx.lineWidth = 1.5; ctx.stroke();

      // Lava streams trickling down volcano slopes
      ctx.strokeStyle = 'rgba(255, 95, 25, 0.82)';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(-4, -8); ctx.quadraticCurveTo(-11, 2, -14, 14);
      ctx.moveTo(5, -7); ctx.quadraticCurveTo(10, 4, 16, 11);
      ctx.stroke();

      // Glowing magma crater rim at apex
      const pulse = 0.88 + Math.sin(time * 5.5 + pr.seed) * 0.16;
      const cg = ctx.createRadialGradient(0, -10, 1, 0, -10, 12 * s * pulse);
      cg.addColorStop(0, '#fff7b0'); cg.addColorStop(0.45, '#ff6d1a'); cg.addColorStop(1, '#5e140b');
      ctx.fillStyle = cg;
      ctx.beginPath(); ctx.ellipse(0, -10, 11 * s, 7.5 * s, 0, 0, Math.PI * 2); ctx.fill();

      // Soft animated smoke ring drifting upward from crater
      const smokePhase = (time * 0.55 + pr.seed) % 1;
      ctx.fillStyle = `rgba(45, 38, 42, ${(1 - smokePhase) * 0.35})`;
      ctx.beginPath();
      ctx.arc(Math.sin(time * 2 + pr.seed) * 5, -14 - smokePhase * 22, 6 + smokePhase * 11, 0, Math.PI * 2);
      ctx.fill();
    } else if (pr.kind === 'basalt_spire') {
      // Hexagonal dark volcanic rock columns with magma glow at base
      const cols = [[-8, 4, 9, 14], [7, 6, 8, 12], [0, -2, 11, 20]];
      for (const [bx, by, bw, bh] of cols) {
        const bg = ctx.createLinearGradient(bx - bw, by - bh, bx + bw, by + 6);
        bg.addColorStop(0, '#5a4e54'); bg.addColorStop(0.5, '#2b2429'); bg.addColorStop(1, '#141014');
        ctx.fillStyle = bg;
        ctx.beginPath();
        ctx.moveTo(bx - bw, by + 6); ctx.lineTo(bx - bw * 0.75, by - bh * 0.75);
        ctx.lineTo(bx, by - bh); ctx.lineTo(bx + bw * 0.75, by - bh * 0.7);
        ctx.lineTo(bx + bw, by + 6);
        ctx.closePath(); ctx.fill();
        ctx.strokeStyle = 'rgba(255, 110, 45, 0.35)'; ctx.lineWidth = 1; ctx.stroke();
      }
    } else if (pr.kind === 'charred_tree') {
      // Dead twisted ashwood branches with glowing ember tips
      ctx.strokeStyle = '#2d2220';
      ctx.lineWidth = 5; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(0, 14); ctx.quadraticCurveTo(-3, 2, -2, -10); ctx.stroke();
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(-2, -2); ctx.quadraticCurveTo(-12, -8, -16, -15);
      ctx.moveTo(-1, -6); ctx.quadraticCurveTo(9, -11, 14, -17);
      ctx.moveTo(-2, -9); ctx.lineTo(3, -20);
      ctx.stroke();
      // Glowing embers clinging to branches
      const ep = 0.65 + Math.sin(time * 7 + pr.seed) * 0.35;
      ctx.fillStyle = `rgba(255, 120, 35, ${ep})`;
      for (const [ex, ey] of [[-15, -14], [13, -16], [2, -19]]) {
        ctx.beginPath(); ctx.arc(ex, ey, 2.3, 0, Math.PI * 2); ctx.fill();
      }
    } else if (pr.kind === 'ice_mountain') {
      // Faceted 2.5D glacial mountain peak (sunlit snow side + deep cobalt shadow side)
      const h = 28 * s, w = 28 * s;
      // Back secondary peak
      ctx.fillStyle = '#315473';
      ctx.beginPath(); ctx.moveTo(-w * 0.85, 12); ctx.lineTo(-w * 0.35, -h * 0.72); ctx.lineTo(w * 0.2, 12); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#9fd3f0';
      ctx.beginPath(); ctx.moveTo(-w * 0.85, 12); ctx.lineTo(-w * 0.35, -h * 0.72); ctx.lineTo(-w * 0.22, 12); ctx.closePath(); ctx.fill();

      // Main central peak — shadow side (right)
      const shg = ctx.createLinearGradient(0, -h, w, 16);
      shg.addColorStop(0, '#5a94bc'); shg.addColorStop(0.5, '#2b5275'); shg.addColorStop(1, '#18304a');
      ctx.fillStyle = shg;
      ctx.beginPath(); ctx.moveTo(0, -h); ctx.lineTo(w, 15); ctx.lineTo(-2, 17); ctx.closePath(); ctx.fill();

      // Main central peak — sunlit snow/ice face (left)
      const lig = ctx.createLinearGradient(-w, -h, 2, 16);
      lig.addColorStop(0, '#ffffff'); lig.addColorStop(0.45, '#bce8ff'); lig.addColorStop(1, '#5894bd');
      ctx.fillStyle = lig;
      ctx.beginPath(); ctx.moveTo(0, -h); ctx.lineTo(-w * 0.92, 15); ctx.lineTo(-2, 17); ctx.closePath(); ctx.fill();

      // Crisp ridge highlight
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.75)';
      ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.moveTo(0, -h); ctx.lineTo(-2, 15); ctx.stroke();
    } else if (pr.kind === 'ice_crystal') {
      // Translucent glowing frost crystal cluster
      const pulse = 0.88 + Math.sin(time * 4.5 + pr.seed) * 0.14;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const cg = ctx.createRadialGradient(0, -4, 2, 0, -4, 22 * pulse);
      cg.addColorStop(0, 'rgba(130, 245, 255, 0.55)'); cg.addColorStop(1, 'rgba(0, 180, 230, 0)');
      ctx.fillStyle = cg;
      ctx.beginPath(); ctx.arc(0, -4, 22 * pulse, 0, Math.PI * 2); ctx.fill();
      ctx.restore();

      const shards = [
        { ang: -0.45, len: 18, w: 6, col: '#5ad8f5' },
        { ang: 0.42,  len: 16, w: 5.5, col: '#3bb5db' },
        { ang: 0.04,  len: 24, w: 7.5, col: '#b8f7ff' },
      ];
      for (const sh of shards) {
        ctx.save();
        ctx.translate(0, 8);
        ctx.rotate(sh.ang);
        const sg = ctx.createLinearGradient(-sh.w, -sh.len, sh.w, 0);
        sg.addColorStop(0, '#ffffff'); sg.addColorStop(0.4, sh.col); sg.addColorStop(1, '#1a688a');
        ctx.fillStyle = sg;
        ctx.beginPath();
        ctx.moveTo(0, -sh.len); ctx.lineTo(sh.w, -sh.len * 0.35); ctx.lineTo(sh.w * 0.7, 2);
        ctx.lineTo(-sh.w * 0.7, 2); ctx.lineTo(-sh.w, -sh.len * 0.35);
        ctx.closePath(); ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.65)'; ctx.lineWidth = 0.9; ctx.stroke();
        ctx.restore();
      }
    }

    ctx.restore();
  }

  _drawTowerHD(ctx, tw, T, time, isInspected, edictActive) {
    const cx = tw.col * T + T / 2;
    const cy = tw.row * T + T / 2;
    const lv = tw.level;

    ctx.save();
    ctx.translate(cx, cy);

    if (edictActive) {
      ctx.strokeStyle = 'rgba(255, 215, 70, 0.65)';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(0, 0, 29 + Math.sin(time * 8) * 1.5, 0, Math.PI * 2); ctx.stroke();
    }

    if (isInspected) {
      ctx.strokeStyle = '#ffd966';
      ctx.lineWidth = 2.2;
      ctx.beginPath(); ctx.arc(0, 0, 32, 0, Math.PI * 2); ctx.stroke();
    }

    // Cast ground shadow
    ctx.fillStyle = 'rgba(0, 0, 0, 0.48)';
    ctx.beginPath(); ctx.ellipse(4, 7, 26, 22, 0, 0, Math.PI * 2); ctx.fill();

    // Octagonal stone pedestal
    const baseGrad = ctx.createRadialGradient(-8, -8, 4, 0, 0, 27);
    baseGrad.addColorStop(0, '#8a857d');
    baseGrad.addColorStop(0.65, '#4b494a');
    baseGrad.addColorStop(1, '#222126');
    ctx.fillStyle = baseGrad;
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
      const px = Math.cos(a) * 25, py = Math.sin(a) * 25;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = lv >= 2 ? '#d4af37' : '#2a282e';
    ctx.lineWidth = lv >= 2 ? 2.2 : 1.5;
    ctx.stroke();

    const innerGrad = ctx.createRadialGradient(-4, -4, 2, 0, 0, 18);
    innerGrad.addColorStop(0, '#625e5c');
    innerGrad.addColorStop(1, '#26252c');
    ctx.fillStyle = innerGrad;
    ctx.beginPath(); ctx.arc(0, 0, 18, 0, Math.PI * 2); ctx.fill();

    if (lv >= 3) {
      ctx.strokeStyle = 'rgba(255, 220, 110, 0.85)';
      ctx.lineWidth = 1.6;
      ctx.setLineDash([4, 4]);
      ctx.beginPath(); ctx.arc(0, 0, 21, time * 0.8, time * 0.8 + Math.PI * 2); ctx.stroke();
      ctx.setLineDash([]);
    }

    const recoil = Math.max(0, tw.recoil) * 6;
    ctx.save();
    ctx.rotate(tw.angle || 0);

    if (tw.type === 'archer') {
      ctx.fillStyle = '#475c28';
      ctx.beginPath(); ctx.arc(0, 0, 12, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#9c6e3b'; ctx.lineWidth = 3.5;
      ctx.beginPath(); ctx.arc(4 - recoil * 0.4, 0, 13, -1.15, 1.15); ctx.stroke();
      ctx.strokeStyle = '#e8dcc0'; ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(9 - recoil * 0.4, -11.5); ctx.lineTo(-2 - recoil, 0); ctx.lineTo(9 - recoil * 0.4, 11.5);
      ctx.stroke();
      ctx.strokeStyle = '#e0f5b5'; ctx.lineWidth = 2.2;
      ctx.beginPath(); ctx.moveTo(-4 - recoil, 0); ctx.lineTo(18 - recoil, 0); ctx.stroke();
      ctx.fillStyle = '#fff';
      ctx.beginPath(); ctx.moveTo(22 - recoil, 0); ctx.lineTo(15 - recoil, -3.5); ctx.lineTo(15 - recoil, 3.5); ctx.closePath(); ctx.fill();
    } else if (tw.type === 'mage') {
      ctx.rotate(time * 1.4);
      const cg = ctx.createLinearGradient(-10, -10, 10, 10);
      cg.addColorStop(0, '#f3d1ff'); cg.addColorStop(0.5, '#a83bff'); cg.addColorStop(1, '#4b0f80');
      ctx.fillStyle = cg;
      ctx.beginPath(); ctx.moveTo(0, -13); ctx.lineTo(9, 0); ctx.lineTo(0, 13); ctx.lineTo(-9, 0); ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 1; ctx.stroke();
    } else if (tw.type === 'ballista') {
      ctx.fillStyle = '#5c3c1e'; ctx.fillRect(-14 - recoil * 0.5, -4, 30, 8);
      ctx.strokeStyle = '#d49a38'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(6, -18); ctx.quadraticCurveTo(14, 0, 6, 18); ctx.stroke();
      ctx.strokeStyle = '#ffbe55'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(-10 - recoil, 0); ctx.lineTo(24 - recoil, 0); ctx.stroke();
      ctx.fillStyle = '#fff1cc';
      ctx.beginPath(); ctx.moveTo(28 - recoil, 0); ctx.lineTo(19 - recoil, -4.5); ctx.lineTo(19 - recoil, 4.5); ctx.closePath(); ctx.fill();
    } else if (tw.type === 'frost') {
      ctx.rotate(-time * 0.7);
      for (let i = 0; i < 6; i++) {
        ctx.rotate(Math.PI / 3);
        ctx.fillStyle = i % 2 === 0 ? '#a8f6ff' : '#31c7e0';
        ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(5, -6); ctx.lineTo(0, -15); ctx.lineTo(-5, -6); ctx.closePath(); ctx.fill();
      }
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(0, 0, 4.5, 0, Math.PI * 2); ctx.fill();
    } else if (tw.type === 'cannon') {
      const bg = ctx.createLinearGradient(0, -9, 0, 9);
      bg.addColorStop(0, '#5a5d66'); bg.addColorStop(0.35, '#8c909c'); bg.addColorStop(0.7, '#2c2e36'); bg.addColorStop(1, '#16171c');
      ctx.fillStyle = bg;
      ctx.beginPath(); ctx.roundRect(-12 - recoil, -8.5, 32, 17, 5); ctx.fill();
      ctx.fillStyle = '#d4af37';
      ctx.fillRect(-4 - recoil, -9, 3.5, 18); ctx.fillRect(11 - recoil, -9, 3.5, 18);
      ctx.fillStyle = '#09090d';
      ctx.beginPath(); ctx.ellipse(19.5 - recoil, 0, 2.5, 6.5, 0, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();

    // Dragon Fire Stun indicator on tower
    if (tw.stunTimer > 0) {
      ctx.fillStyle = 'rgba(255, 75, 25, 0.35)';
      ctx.beginPath(); ctx.arc(0, 0, 24, 0, Math.PI * 2); ctx.fill();
      ctx.font = 'bold 14px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#ffdf70';
      ctx.fillText('🔥', 0, -18 + Math.sin(time * 12) * 3);
    }

    if (lv > 1) {
      ctx.fillStyle = '#ffd966';
      ctx.font = 'bold 10px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('★'.repeat(lv), 0, 27);
    }
    ctx.restore();
  }

  _drawEnemyHD(ctx, e, time, edictActive) {
    const r = e.radius;
    const bob = Math.sin(time * (6 + e.speed * 3) + e.id) * 2.2;

    ctx.save();
    ctx.translate(e.x, e.y);

    // Shadow
    ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
    ctx.beginPath(); ctx.ellipse(2, r * 0.72, r * 0.85, r * 0.42, 0, 0, Math.PI * 2); ctx.fill();

    // Golden Edict curse ring (2x gold)
    if (e.goldMarked || edictActive) {
      ctx.strokeStyle = 'rgba(255, 215, 75, 0.75)';
      ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.arc(0, 3, r + 5, 0, Math.PI * 2); ctx.stroke();
    }

    // Slow frost aura
    if (e.slowTimer > 0) {
      ctx.strokeStyle = 'rgba(110, 238, 255, 0.8)';
      ctx.fillStyle = 'rgba(70, 215, 255, 0.2)';
      ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.arc(0, 2, r + 3, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    }

    ctx.save();
    ctx.translate(0, bob);

    if (e.type === 'dragon') {
      const flap = Math.sin(time * 9 + e.id) * 0.48;
      ctx.fillStyle = '#7d1515';
      for (const side of [-1, 1]) {
        ctx.save(); ctx.scale(side, 1); ctx.rotate(flap);
        ctx.beginPath();
        ctx.moveTo(4, -2); ctx.quadraticCurveTo(28, -28, 38, -4); ctx.quadraticCurveTo(22, 10, 6, 7);
        ctx.closePath(); ctx.fill();
        ctx.strokeStyle = '#ff7b38'; ctx.lineWidth = 1.5; ctx.stroke();
        ctx.restore();
      }
      const dg = ctx.createRadialGradient(-4, -6, 3, 0, 0, r);
      dg.addColorStop(0, '#ff6842'); dg.addColorStop(0.55, '#b82020'); dg.addColorStop(1, '#4a0b0b');
      ctx.fillStyle = dg;
      ctx.beginPath(); ctx.ellipse(0, 0, r * 0.82, r * 0.92, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#ffd070'; ctx.lineWidth = 3.2;
      ctx.beginPath(); ctx.moveTo(-9, -15); ctx.lineTo(-17, -26); ctx.moveTo(9, -15); ctx.lineTo(17, -26); ctx.stroke();
    } else if (e.type === 'lich_king') {
      // Dark sovereign cloak + floating crown + emerald aura
      const cloak = ctx.createLinearGradient(0, -r, 0, r);
      cloak.addColorStop(0, '#2c1252'); cloak.addColorStop(1, '#0e071c');
      ctx.fillStyle = cloak;
      ctx.beginPath();
      ctx.arc(0, -4, r * 0.85, Math.PI, 0);
      ctx.lineTo(r * 0.9, r * 0.95); ctx.lineTo(0, r * 0.65); ctx.lineTo(-r * 0.9, r * 0.95);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#6effb3'; ctx.lineWidth = 1.6; ctx.stroke();
      // Jagged iron crown
      ctx.fillStyle = '#d4af37';
      ctx.beginPath();
      ctx.moveTo(-12, -16); ctx.lineTo(-10, -27); ctx.lineTo(-4, -20); ctx.lineTo(0, -30);
      ctx.lineTo(4, -20); ctx.lineTo(10, -27); ctx.lineTo(12, -16);
      ctx.closePath(); ctx.fill();
    } else if (e.type === 'necromancer') {
      // Hooded robe + glowing emerald staff
      ctx.fillStyle = '#142921';
      ctx.beginPath();
      ctx.moveTo(0, -r * 1.15); ctx.lineTo(r * 0.85, r * 0.85); ctx.lineTo(-r * 0.85, r * 0.85);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#4dff9b'; ctx.lineWidth = 1.3; ctx.stroke();
      // Staff orb
      ctx.strokeStyle = '#5c4632'; ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.moveTo(r * 0.78, r * 0.6); ctx.lineTo(r * 0.95, -r * 0.8); ctx.stroke();
      ctx.fillStyle = '#52ff9e';
      ctx.beginPath(); ctx.arc(r * 0.95, -r * 0.85, 4.5, 0, Math.PI * 2); ctx.fill();
    } else if (e.type === 'armored_knight') {
      // Metallic steel breastplate + kite shield
      const sg = ctx.createRadialGradient(-5, -6, 2, 0, 0, r);
      sg.addColorStop(0, '#eef4ff'); sg.addColorStop(0.5, '#8a96aa'); sg.addColorStop(1, '#2a303d');
      ctx.fillStyle = sg;
      ctx.beginPath(); ctx.arc(0, 0, r * 0.88, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#dce6f5'; ctx.lineWidth = 2; ctx.stroke();
      // Helmet visor slit
      ctx.fillStyle = '#0e1118'; ctx.fillRect(-7, -5, 14, 3.5);
      // Kite Shield on side
      ctx.fillStyle = '#4f5d75';
      ctx.strokeStyle = '#ffd966'; ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(r * 0.35, -6); ctx.lineTo(r * 1.05, -6); ctx.lineTo(r * 1.05, 5); ctx.lineTo(r * 0.7, 13); ctx.lineTo(r * 0.35, 5);
      ctx.closePath(); ctx.fill(); ctx.stroke();
    } else if (e.type === 'obsidian_golem' || e.type === 'obsidian_shard') {
      // Jagged volcanic basalt polygon with magma fissures
      ctx.fillStyle = e.color;
      ctx.strokeStyle = e.accent;
      ctx.lineWidth = e.type === 'obsidian_golem' ? 2.2 : 1.5;
      ctx.beginPath();
      const sides = 7;
      for (let i = 0; i < sides; i++) {
        const a = (i / sides) * Math.PI * 2;
        const rad = r * (i % 2 === 0 ? 0.98 : 0.78);
        const px = Math.cos(a) * rad, py = Math.sin(a) * rad;
        if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.closePath(); ctx.fill(); ctx.stroke();
    } else if (e.type === 'wraith') {
      const cloak = ctx.createLinearGradient(0, -r, 0, r);
      cloak.addColorStop(0, '#3a1a73'); cloak.addColorStop(1, 'rgba(95, 48, 185, 0.25)');
      ctx.fillStyle = cloak;
      ctx.beginPath();
      ctx.arc(0, -3, r * 0.85, Math.PI, 0);
      ctx.lineTo(r * 0.75, r * 0.9); ctx.lineTo(0, r * 0.55); ctx.lineTo(-r * 0.75, r * 0.9);
      ctx.closePath(); ctx.fill();
    } else {
      const g = ctx.createRadialGradient(-r * 0.3, -r * 0.35, 2, 0, 0, r);
      g.addColorStop(0, e.accent); g.addColorStop(0.6, e.color); g.addColorStop(1, '#1a1b20');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(0, 0, r * 0.88, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.55)'; ctx.lineWidth = 1.6; ctx.stroke();
      if (e.type === 'orc' || e.type === 'troll') {
        ctx.fillStyle = '#4c382c';
        ctx.beginPath();
        ctx.ellipse(-r * 0.72, 1, r * 0.34, r * 0.48, -0.3, 0, Math.PI * 2);
        ctx.ellipse(r * 0.72, 1, r * 0.34, r * 0.48, 0.3, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Eyes (skip visor knight)
    if (e.type !== 'armored_knight') {
      ctx.fillStyle = (e.type === 'necromancer' || e.type === 'lich_king') ? '#6effb3'
        : (e.type === 'obsidian_golem' || e.type === 'obsidian_shard') ? '#ff9138'
        : e.type === 'skeleton' ? '#ff4444' : '#fff066';
      ctx.beginPath();
      ctx.arc(-r * 0.27, -r * 0.16, Math.max(1.8, r * 0.13), 0, Math.PI * 2);
      ctx.arc(r * 0.27, -r * 0.16, Math.max(1.8, r * 0.13), 0, Math.PI * 2);
      ctx.fill();
    }

    // Lich Arcane Shield Bubble
    if (e.shieldHp > 0) {
      ctx.strokeStyle = 'rgba(130, 225, 255, 0.9)';
      ctx.fillStyle = 'rgba(130, 110, 255, 0.22)';
      ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.arc(0, 0, r + 7, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    }

    if (e.hitFlash > 0) {
      ctx.fillStyle = `rgba(255, 255, 255, ${Math.min(0.8, e.hitFlash * 5)})`;
      ctx.beginPath(); ctx.arc(0, 0, r * 0.92, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();

    // HD Health Bar (+ Armor icon if high armor)
    const bw = Math.max(28, r * 2.1);
    const bh = e.boss ? 6 : 4.5;
    const bx = -bw / 2;
    const by = -r - 12;
    const pct = Math.max(0, e.hp / e.hpMax);

    ctx.fillStyle = 'rgba(8, 10, 16, 0.85)';
    ctx.beginPath(); ctx.roundRect(bx - 1, by - 1, bw + 2, bh + 2, 3); ctx.fill();
    ctx.fillStyle = pct > 0.55 ? '#34c77b' : pct > 0.25 ? '#f5a623' : '#e04848';
    ctx.beginPath(); ctx.roundRect(bx, by, bw * pct, bh, 2); ctx.fill();

    if (e.armor >= 0.45) {
      ctx.font = '10px sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText('🛡️', bx - 2, by + 5);
    }

    ctx.restore();
  }

  _drawProjectileHD(ctx, p) {
    ctx.save();
    if (p.trail && p.trail.length > 1) {
      ctx.strokeStyle = p.glow;
      ctx.lineWidth = p.type === 'cannon' ? 4 : 2.2;
      ctx.lineCap = 'round';
      ctx.globalAlpha = 0.44;
      ctx.beginPath();
      p.trail.forEach((pt, idx) => { if (idx === 0) ctx.moveTo(pt.x, pt.y); else ctx.lineTo(pt.x, pt.y); });
      ctx.stroke();
    }

    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.88;
    const r = p.type === 'cannon' ? 14 : p.type === 'mage' ? 13 : 9;
    const g = ctx.createRadialGradient(p.x, p.y, 1, p.x, p.y, r);
    g.addColorStop(0, '#ffffff'); g.addColorStop(0.45, p.glow); g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, Math.PI * 2); ctx.fill();

    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.translate(p.x, p.y);
    ctx.rotate(p.angle);
    if (p.type === 'archer' || p.type === 'ballista') {
      const len = p.type === 'ballista' ? 16 : 11;
      ctx.strokeStyle = '#fff5d6'; ctx.lineWidth = p.type === 'ballista' ? 3 : 2;
      ctx.beginPath(); ctx.moveTo(-len * 0.6, 0); ctx.lineTo(len * 0.6, 0); ctx.stroke();
    } else {
      ctx.fillStyle = p.type === 'cannon' ? '#2c2e38' : '#ffffff';
      ctx.beginPath(); ctx.arc(0, 0, p.type === 'cannon' ? 5.5 : 4, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }

  _drawMeteors(ctx) {
    for (const m of this.fx.meteors) {
      if (m.delay > 0) continue;
      ctx.save();
      // Target warning shadow on ground
      ctx.fillStyle = 'rgba(255, 65, 25, 0.25)';
      ctx.beginPath(); ctx.arc(m.tx, m.ty, 36 * Math.min(1, m.t + 0.2), 0, Math.PI * 2); ctx.fill();

      // Fiery sky streak
      const grad = ctx.createLinearGradient(m.x, m.y, m.x + 75, m.y - 140);
      grad.addColorStop(0, '#fff2b0');
      grad.addColorStop(0.35, '#ff7b24');
      grad.addColorStop(1, 'rgba(255, 40, 10, 0)');
      ctx.strokeStyle = grad;
      ctx.lineWidth = 18;
      ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(m.x, m.y); ctx.lineTo(m.x + 75, m.y - 140); ctx.stroke();

      // Glowing meteor boulder core
      ctx.fillStyle = '#fff6d1';
      ctx.beginPath(); ctx.arc(m.x, m.y, 11, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }
  }

  _drawFX(ctx, state, biome, time) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';

    // Embers
    for (const em of this.fx.embers) {
      ctx.fillStyle = biome.emberColor;
      ctx.globalAlpha = Math.max(0.06, 0.26 + Math.sin(em.phase * 2) * 0.2);
      ctx.beginPath(); ctx.arc(em.x, em.y, em.r, 0, Math.PI * 2); ctx.fill();
    }

    // Dragon Fire Beams / Summon Beams
    for (const bm of this.fx.beams) {
      ctx.globalAlpha = Math.max(0, bm.life / bm.maxLife);
      ctx.strokeStyle = bm.color;
      ctx.lineWidth = bm.width;
      ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(bm.x1, bm.y1); ctx.lineTo(bm.x2, bm.y2); ctx.stroke();
      ctx.strokeStyle = '#fff5cc';
      ctx.lineWidth = bm.width * 0.35;
      ctx.beginPath(); ctx.moveTo(bm.x1, bm.y1); ctx.lineTo(bm.x2, bm.y2); ctx.stroke();
    }

    // Chain Lightning
    for (const b of this.fx.bolts) {
      ctx.globalAlpha = Math.max(0, b.life / b.maxLife);
      ctx.strokeStyle = b.color;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(b.x1, b.y1);
      ctx.lineTo((b.x1 + b.x2) / 2 + (Math.random() - 0.5) * 18, (b.y1 + b.y2) / 2 + (Math.random() - 0.5) * 18);
      ctx.lineTo(b.x2, b.y2);
      ctx.stroke();
    }

    // Shockwave Rings
    for (const ring of this.fx.rings) {
      ctx.globalAlpha = Math.max(0, ring.life / ring.maxLife) * 0.78;
      ctx.strokeStyle = ring.color;
      ctx.lineWidth = 2.6;
      ctx.beginPath(); ctx.arc(ring.x, ring.y, ring.r, 0, Math.PI * 2); ctx.stroke();
    }

    // Particles
    for (const p of this.fx.particles) {
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2); ctx.fill();
    }

    // Global Blizzard Storm Overlay
    if (state.blizzardTimer > 0) {
      ctx.globalCompositeOperation = 'source-over';
      ctx.fillStyle = `rgba(90, 200, 255, ${Math.min(0.22, state.blizzardTimer * 0.08)})`;
      ctx.fillRect(0, 0, this.W, this.H);
      ctx.strokeStyle = 'rgba(215, 248, 255, 0.75)';
      ctx.lineWidth = 1.6;
      for (const s of this.fx.snowflakes) {
        ctx.beginPath();
        ctx.moveTo(s.x, s.y);
        ctx.lineTo(s.x - 10, s.y + 12);
        ctx.stroke();
      }
    }

    // Golden Edict Screen Border Shimmer
    if (state.edictTimer > 0) {
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = `rgba(255, 215, 70, ${0.32 + Math.sin(time * 7) * 0.14})`;
      ctx.lineWidth = 10;
      ctx.strokeRect(5, 5, this.W - 10, this.H - 10);
    }
    ctx.restore();

    // Floating Damage / Status / Gold Texts
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const t of this.fx.texts) {
      ctx.globalAlpha = Math.min(1, (t.life / t.maxLife) * 1.4);
      ctx.font = `700 ${t.size}px Inter, sans-serif`;
      ctx.fillStyle = 'rgba(0,0,0,0.82)';
      ctx.fillText(t.text, t.x + 1.2, t.y + 1.2);
      ctx.fillStyle = t.color;
      ctx.fillText(t.text, t.x, t.y);
    }
    ctx.restore();
  }
};
