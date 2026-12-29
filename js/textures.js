// HD Procedural PBR-Style Texture Bakery + Biome Scenery Renderer + CC0 Texture Loader
window.TS = window.TS || {};

TS.TextureManager = class TextureManager {
  constructor() {
    this.customTerrainImg = null;
    this.customPathImg = null;
    this.autoLoadedExternal = { terrain: false, path: false };
    this.biomeId = 'ruins';
    this.terrainPatternCanvas = null;
    this.roadPatternCanvas = null;
    this.staticMapCanvas = null;
  }

  static hash(x, y, seed) {
    let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 1442695041);
    n = (n ^ (n >>> 13)) * 1274126177;
    return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
  }

  static smoothNoise(x, y, period, seed) {
    const xi = Math.floor(x), yi = Math.floor(y);
    const xf = x - xi, yf = y - yi;
    const u = xf * xf * (3 - 2 * xf);
    const v = yf * yf * (3 - 2 * yf);
    const x0 = ((xi % period) + period) % period, x1 = (x0 + 1) % period;
    const y0 = ((yi % period) + period) % period, y1 = (y0 + 1) % period;

    const a = TextureManager.hash(x0, y0, seed);
    const b = TextureManager.hash(x1, y0, seed);
    const c = TextureManager.hash(x0, y1, seed);
    const d = TextureManager.hash(x1, y1, seed);
    return (a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + d * u) * v;
  }

  static fbm(x, y, basePeriod, seed, octaves = 4) {
    let value = 0, amp = 0.5, freq = 1, maxAmp = 0;
    for (let i = 0; i < octaves; i++) {
      value += amp * TextureManager.smoothNoise(x * freq, y * freq, basePeriod * freq, seed + i * 31);
      maxAmp += amp;
      amp *= 0.5;
      freq *= 2;
    }
    return value / maxAmp;
  }

  tryAutoLoadExternal(onReady) {
    const loadOne = (url, key) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        if (key === 'terrain') this.customTerrainImg = img;
        else this.customPathImg = img;
        this.autoLoadedExternal[key] = true;
        if (onReady) onReady(key);
      };
      img.onerror = () => {};
      img.src = url;
    };
    if (location.protocol !== 'file:') {
      loadOne(TS.CONFIG.EXTERNAL_TEXTURES.terrain, 'terrain');
      loadOne(TS.CONFIG.EXTERNAL_TEXTURES.path, 'path');
    }
  }

  loadFromFile(file, slot, onDone) {
    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        if (slot === 'terrain') this.customTerrainImg = img;
        else this.customPathImg = img;
        if (onDone) onDone();
      };
      img.src = e.target.result;
    };
    reader.readAsDataURL(file);
  }

  clearCustomTextures() {
    this.customTerrainImg = null;
    this.customPathImg = null;
  }

  bakeTerrainTile(biome) {
    const size = 256;
    const cv = document.createElement('canvas');
    cv.width = size; cv.height = size;
    const ctx = cv.getContext('2d');

    if (this.customTerrainImg) {
      ctx.drawImage(this.customTerrainImg, 0, 0, size, size);
      ctx.fillStyle = 'rgba(8, 10, 18, 0.24)';
      ctx.fillRect(0, 0, size, size);
      this.terrainPatternCanvas = cv;
      return cv;
    }

    const img = ctx.createImageData(size, size);
    const data = img.data;
    const seed = biome.id === 'ruins' ? 101 : biome.id === 'volcanic' ? 307 : 509;
    const heightMap = new Float32Array(size * size);

    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const u = (x / size) * 8, v = (y / size) * 8;
        heightMap[y * size + x] = TextureManager.fbm(u, v, 8, seed, 4) * 0.72 + TextureManager.fbm(u * 2, v * 2, 16, seed + 77, 3) * 0.28;
      }
    }

    const [br, bg, bb] = biome.grassBase;
    const [lr, lg, lb] = biome.grassLight;
    const [dr, dg, db] = biome.grassDark;
    const [mr, mg, mb] = biome.moss;

    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const idx = y * size + x;
        const h = heightMap[idx];
        const hx = heightMap[y * size + ((x + 1) % size)] - heightMap[y * size + ((x - 1 + size) % size)];
        const hy = heightMap[((y + 1) % size) * size + x] - heightMap[((y - 1 + size) % size) * size + x];
        const shade = Math.max(-0.28, Math.min(0.28, (-hx - hy) * 2.8));

        let r, g, b;
        if (h < 0.45) {
          const t = h / 0.45;
          r = dr + (br - dr) * t; g = dg + (bg - dg) * t; b = db + (bb - db) * t;
        } else {
          const t = (h - 0.45) / 0.55;
          r = br + (lr - br) * t; g = bg + (lg - bg) * t; b = bb + (lb - bb) * t;
        }

        if (h > 0.67) {
          const mt = Math.min(1, (h - 0.67) * 3.2);
          r = r * (1 - mt * 0.55) + mr * (mt * 0.55);
          g = g * (1 - mt * 0.55) + mg * (mt * 0.55);
          b = b * (1 - mt * 0.55) + mb * (mt * 0.55);
        }

        const p = idx * 4;
        data[p]     = Math.max(0, Math.min(255, r + shade * 65));
        data[p + 1] = Math.max(0, Math.min(255, g + shade * 65));
        data[p + 2] = Math.max(0, Math.min(255, b + shade * 65));
        data[p + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);

    // Organic painted terrain detail strokes (grass tufts / lava fissures / snow drifts)
    ctx.save();
    for (let i = 0; i < 150; i++) {
      const px = TextureManager.hash(i, 1, seed) * size;
      const py = TextureManager.hash(i, 2, seed) * size;
      const len = 4 + TextureManager.hash(i, 3, seed) * 8;
      const ang = -Math.PI / 2 + (TextureManager.hash(i, 4, seed) - 0.5) * 0.85;
      ctx.strokeStyle = biome.id === 'volcanic'
        ? 'rgba(255, 110, 45, 0.16)'
        : biome.id === 'glacial'
        ? 'rgba(215, 245, 255, 0.22)'
        : 'rgba(135, 185, 88, 0.24)';
      ctx.lineWidth = 1.25;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.quadraticCurveTo(px + Math.cos(ang) * len * 0.5, py + Math.sin(ang) * len * 0.6, px + Math.cos(ang) * len, py + Math.sin(ang) * len);
      ctx.stroke();
    }
    ctx.restore();

    this.terrainPatternCanvas = cv;
    return cv;
  }

  bakeRoadTile(biome) {
    const size = 256;
    const cv = document.createElement('canvas');
    cv.width = size; cv.height = size;
    const ctx = cv.getContext('2d');

    if (this.customPathImg) {
      ctx.drawImage(this.customPathImg, 0, 0, size, size);
      ctx.fillStyle = 'rgba(10, 10, 16, 0.16)';
      ctx.fillRect(0, 0, size, size);
      this.roadPatternCanvas = cv;
      return cv;
    }

    const seed = biome.id === 'ruins' ? 701 : biome.id === 'volcanic' ? 809 : 907;
    const cells = 6;
    const pts = [];
    for (let gy = 0; gy < cells; gy++) {
      for (let gx = 0; gx < cells; gx++) {
        pts.push({
          x: (gx + 0.18 + TextureManager.hash(gx, gy, seed) * 0.64) / cells,
          y: (gy + 0.18 + TextureManager.hash(gx, gy, seed + 19) * 0.64) / cells,
          tint: (TextureManager.hash(gx, gy, seed + 41) - 0.5) * 28,
        });
      }
    }

    const img = ctx.createImageData(size, size);
    const data = img.data;
    const [rb, gb, bb] = biome.roadBase;
    const [rd, gd, bd] = biome.roadDark;
    const [rh, gh, bh] = biome.roadHighlight;

    for (let y = 0; y < size; y++) {
      const ny = y / size;
      for (let x = 0; x < size; x++) {
        const nx = x / size;
        let d1 = 999, d2 = 999, bestTint = 0, bestDx = 0, bestDy = 0;

        for (let i = 0; i < pts.length; i++) {
          let dx = nx - pts[i].x, dy = ny - pts[i].y;
          if (dx > 0.5) dx -= 1; else if (dx < -0.5) dx += 1;
          if (dy > 0.5) dy -= 1; else if (dy < -0.5) dy += 1;
          const dist = Math.hypot(dx, dy);
          if (dist < d1) { d2 = d1; d1 = dist; bestTint = pts[i].tint; bestDx = dx; bestDy = dy; }
          else if (dist < d2) d2 = dist;
        }

        const edge = d2 - d1;
        const grain = (TextureManager.fbm(nx * 14, ny * 14, 14, seed + 99, 3) - 0.5) * 26;
        const p = (y * size + x) * 4;

        if (edge < 0.015) {
          const m = edge / 0.015;
          data[p]     = Math.max(0, rd * (0.55 + 0.45 * m) + grain * 0.3);
          data[p + 1] = Math.max(0, gd * (0.55 + 0.45 * m) + grain * 0.3);
          data[p + 2] = Math.max(0, bd * (0.55 + 0.45 * m) + grain * 0.3);
        } else {
          const bevel = Math.min(1, (edge - 0.015) / 0.035);
          const light = (-bestDx - bestDy) * 140;
          const mix = bevel * 0.35;
          data[p]     = Math.max(0, Math.min(255, rb * (1 - mix) + rh * mix + bestTint + grain + light));
          data[p + 1] = Math.max(0, Math.min(255, gb * (1 - mix) + gh * mix + bestTint + grain + light));
          data[p + 2] = Math.max(0, Math.min(255, bb * (1 - mix) + bh * mix + bestTint + grain + light));
        }
        data[p + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    this.roadPatternCanvas = cv;
    return cv;
  }

  // Pre-render the complete HD Static Map + Ground Scenery Beds (Zero per-frame cost!)
  bakeStaticMap(grid, path, biomeId, mapSeed, props = []) {
    this.biomeId = biomeId;
    const biome = TS.CONFIG.BIOMES[biomeId] || TS.CONFIG.BIOMES.ruins;
    const T = TS.CONFIG.TILE;
    const W = TS.CONFIG.GRID_W * T;
    const H = TS.CONFIG.GRID_H * T;

    this.bakeTerrainTile(biome);
    this.bakeRoadTile(biome);

    const cv = document.createElement('canvas');
    cv.width = W; cv.height = H;
    const ctx = cv.getContext('2d');
    ctx.imageSmoothingEnabled = true;

    // 1. Seamless terrain base
    const terrainPat = ctx.createPattern(this.terrainPatternCanvas, 'repeat');
    ctx.fillStyle = terrainPat;
    ctx.fillRect(0, 0, W, H);

    // 2. Macro lighting depth across landscape
    const macroGrad = ctx.createRadialGradient(W * 0.35, H * 0.3, 60, W * 0.5, H * 0.5, W * 0.72);
    macroGrad.addColorStop(0, 'rgba(255, 248, 220, 0.08)');
    macroGrad.addColorStop(0.6, 'rgba(0, 0, 0, 0.02)');
    macroGrad.addColorStop(1, 'rgba(0, 0, 0, 0.42)');
    ctx.fillStyle = macroGrad;
    ctx.fillRect(0, 0, W, H);

    // 3. Subtle tactical grid lines ONLY on buildable cells (0)
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.045)';
    ctx.lineWidth = 1;
    for (let r = 0; r < TS.CONFIG.GRID_H; r++) {
      for (let c = 0; c < TS.CONFIG.GRID_W; c++) {
        if (grid[r][c] === 0) {
          ctx.strokeRect(c * T + 0.5, r * T + 0.5, T - 1, T - 1);
        }
      }
    }

    // 4. Cobblestone path with recessed AO shadow, curb & directional chevrons
    const buildPathStroke = () => {
      ctx.beginPath();
      path.forEach(([c, r], idx) => {
        const x = c * T + T / 2, y = r * T + T / 2;
        if (idx === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      });
    };

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    buildPathStroke();
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.55)';
    ctx.lineWidth = T * 0.90;
    ctx.stroke();

    buildPathStroke();
    ctx.strokeStyle = biome.id === 'glacial' ? '#5e768c' : biome.id === 'volcanic' ? '#523832' : '#4a453c';
    ctx.lineWidth = T * 0.80;
    ctx.stroke();

    const roadPat = ctx.createPattern(this.roadPatternCanvas, 'repeat');
    buildPathStroke();
    ctx.strokeStyle = roadPat;
    ctx.lineWidth = T * 0.68;
    ctx.stroke();

    buildPathStroke();
    ctx.strokeStyle = 'rgba(15, 10, 6, 0.22)';
    ctx.lineWidth = T * 0.28;
    ctx.stroke();

    // Subtle etched chevrons along path
    ctx.fillStyle = biome.id === 'glacial' ? 'rgba(180, 235, 255, 0.24)' : 'rgba(235, 205, 130, 0.22)';
    for (let i = 1; i < path.length; i += 2) {
      const [c1, r1] = path[i - 1], [c2, r2] = path[i];
      const mx = ((c1 + c2) / 2) * T + T / 2, my = ((r1 + r2) / 2) * T + T / 2;
      ctx.save();
      ctx.translate(mx, my);
      ctx.rotate(Math.atan2(r2 - r1, c2 - c1));
      ctx.beginPath();
      ctx.moveTo(8, 0); ctx.lineTo(-5, -6); ctx.lineTo(-2, 0); ctx.lineTo(-5, 6);
      ctx.closePath(); ctx.fill();
      ctx.restore();
    }
    ctx.restore();

    // 5. Biome micro-decorations on free cells (flowers, pebbles, volcanic cracks, snow mounds)
    for (let r = 0; r < TS.CONFIG.GRID_H; r++) {
      for (let c = 0; c < TS.CONFIG.GRID_W; c++) {
        if (grid[r][c] !== 0) continue;
        const h = TextureManager.hash(c, r, mapSeed + 13);
        if (h > 0.72) {
          const cx = c * T + 11 + TextureManager.hash(c, r, mapSeed + 29) * (T - 22);
          const cy = r * T + 11 + TextureManager.hash(c, r, mapSeed + 47) * (T - 22);
          const rad = 2.8 + TextureManager.hash(c, r, mapSeed + 61) * 4.2;
          ctx.save();
          if (biome.id === 'volcanic' && h > 0.86) {
            // Subtle glowing magma crack in ground
            ctx.strokeStyle = 'rgba(255, 95, 30, 0.45)';
            ctx.lineWidth = 1.6;
            ctx.beginPath();
            ctx.moveTo(cx - 8, cy - 4); ctx.lineTo(cx, cy + 2); ctx.lineTo(cx + 9, cy - 3);
            ctx.stroke();
          } else {
            ctx.fillStyle = 'rgba(0,0,0,0.34)';
            ctx.beginPath(); ctx.ellipse(cx + 2, cy + 2, rad * 1.15, rad * 0.75, 0.3, 0, Math.PI * 2); ctx.fill();
            const rg = ctx.createRadialGradient(cx - 1.5, cy - 1.5, 0.5, cx, cy, rad);
            if (biome.id === 'glacial') { rg.addColorStop(0, '#c8e4f5'); rg.addColorStop(1, '#4c6882'); }
            else if (biome.id === 'volcanic') { rg.addColorStop(0, '#6b5856'); rg.addColorStop(1, '#261e1f'); }
            else { rg.addColorStop(0, '#8d877c'); rg.addColorStop(1, '#363430'); }
            ctx.fillStyle = rg;
            ctx.beginPath(); ctx.ellipse(cx, cy, rad, rad * 0.72, 0.3, 0, Math.PI * 2); ctx.fill();
          }
          ctx.restore();
        }
      }
    }

    // 6. Bake ground-level static scenery props (lakes, lava pools, stone ruins bases) directly into static canvas
    for (const pr of props) {
      this._bakeStaticPropBase(ctx, pr, T);
    }

    // 7. Start Portal & End Castle Sanctum Gate
    const [sc, sr] = path[0];
    const [ec, er] = path[path.length - 1];
    this._drawGate(ctx, sc * T + T / 2, sr * T + T / 2, '#34c77b', 'PORTAL', true);
    this._drawGate(ctx, ec * T + T / 2, er * T + T / 2, '#e04848', 'CASTELO', false);

    // 8. Subtle biome color grading
    ctx.fillStyle = biome.ambientTint;
    ctx.fillRect(0, 0, W, H);

    this.staticMapCanvas = cv;
    return cv;
  }

  _bakeStaticPropBase(ctx, pr, T) {
    const cx = pr.col * T + T / 2;
    const cy = pr.row * T + T / 2;
    const s = pr.scale || 1;
    ctx.save();
    ctx.translate(cx, cy);

    if (pr.kind === 'moss_pond') {
      // Deep ancient forest pond with stone rim & lily pads
      ctx.fillStyle = 'rgba(0,0,0,0.42)';
      ctx.beginPath(); ctx.ellipse(0, 2, 35 * s, 29 * s, pr.rot * 0.2, 0, Math.PI * 2); ctx.fill();
      const wg = ctx.createRadialGradient(-6, -5, 4, 0, 0, 28 * s);
      wg.addColorStop(0, '#2b6f7a');
      wg.addColorStop(0.55, '#174352');
      wg.addColorStop(1, '#0b222e');
      ctx.fillStyle = wg;
      ctx.beginPath(); ctx.ellipse(0, 0, 32 * s, 26 * s, pr.rot * 0.2, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(130, 195, 160, 0.25)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      // Lily pads
      for (const [lx, ly, lr] of [[-9, -4, 5.5], [10, 5, 4.8], [-2, 9, 4]]) {
        ctx.fillStyle = '#3d7d3a';
        ctx.beginPath();
        ctx.arc(lx, ly, lr, 0.3, Math.PI * 2 - 0.3);
        ctx.lineTo(lx, ly);
        ctx.closePath();
        ctx.fill();
      }
    } else if (pr.kind === 'lava_pool') {
      // Cracked volcanic rim + glowing magma bed
      ctx.fillStyle = '#241414';
      ctx.beginPath(); ctx.ellipse(0, 1, 35 * s, 29 * s, pr.rot * 0.2, 0, Math.PI * 2); ctx.fill();
      const lg = ctx.createRadialGradient(-4, -3, 3, 0, 0, 26 * s);
      lg.addColorStop(0, '#fff299');
      lg.addColorStop(0.35, '#ff7b1c');
      lg.addColorStop(0.75, '#c42b12');
      lg.addColorStop(1, '#3b100c');
      ctx.fillStyle = lg;
      ctx.beginPath(); ctx.ellipse(0, 0, 31 * s, 25 * s, pr.rot * 0.2, 0, Math.PI * 2); ctx.fill();
    } else if (pr.kind === 'frozen_lake') {
      // Reflective alpine frozen lake with white ice cracks
      ctx.fillStyle = 'rgba(10, 24, 42, 0.5)';
      ctx.beginPath(); ctx.ellipse(0, 2, 35 * s, 29 * s, pr.rot * 0.2, 0, Math.PI * 2); ctx.fill();
      const ig = ctx.createLinearGradient(-24, -20, 24, 20);
      ig.addColorStop(0, '#a8e4ff');
      ig.addColorStop(0.45, '#59a6d4');
      ig.addColorStop(1, '#265378');
      ctx.fillStyle = ig;
      ctx.beginPath(); ctx.ellipse(0, 0, 32 * s, 26 * s, pr.rot * 0.2, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(235, 250, 255, 0.55)';
      ctx.lineWidth = 1.4;
      ctx.stroke();
      // Diagonal ice sheen & cracks
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(-14, -6); ctx.lineTo(2, 2); ctx.lineTo(14, -4);
      ctx.moveTo(2, 2); ctx.lineTo(-4, 13);
      ctx.stroke();
    } else {
      // Soft ambient ground shadow under tall 2.5D props (trees, volcanoes, mountains, ruins)
      ctx.fillStyle = 'rgba(0, 0, 0, 0.44)';
      ctx.beginPath();
      ctx.ellipse(6, 11, 29 * s, 21 * s, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  _drawGate(ctx, x, y, glowColor, label, isStart) {
    ctx.save();
    const g = ctx.createRadialGradient(x, y, 4, x, y, 32);
    g.addColorStop(0, glowColor);
    g.addColorStop(0.55, isStart ? 'rgba(52,199,123,0.24)' : 'rgba(224,72,72,0.30)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(x, y, 32, 0, Math.PI * 2); ctx.fill();

    for (const dx of [-21, 21]) {
      ctx.fillStyle = 'rgba(0,0,0,0.48)';
      ctx.beginPath(); ctx.arc(x + dx + 2, y + 3, 8.5, 0, Math.PI * 2); ctx.fill();
      const pg = ctx.createRadialGradient(x + dx - 2, y - 2, 1, x + dx, y, 8.5);
      pg.addColorStop(0, '#a69f92'); pg.addColorStop(1, '#3b3834');
      ctx.fillStyle = pg;
      ctx.beginPath(); ctx.arc(x + dx, y, 8, 0, Math.PI * 2); ctx.fill();
    }

    ctx.font = '700 10px Cinzel, serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#000';
    ctx.fillText(label, x + 1, y + 1);
    ctx.fillStyle = '#fff3d1';
    ctx.fillText(label, x, y);
    ctx.restore();
  }
};
