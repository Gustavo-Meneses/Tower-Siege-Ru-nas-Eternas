// HD Procedural PBR-Style Texture Bakery + Open-Source CC0 Image Texture Loader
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

  // Deterministic hash & smooth 2D Value Noise (for organic, non-8bit painted textures)
  static hash(x, y, seed) {
    let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 1442695041);
    n = (n ^ (n >>> 13)) * 1274126177;
    return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
  }

  static smoothNoise(x, y, period, seed) {
    const xi = Math.floor(x);
    const yi = Math.floor(y);
    const xf = x - xi;
    const yf = y - yi;
    const u = xf * xf * (3 - 2 * xf);
    const v = yf * yf * (3 - 2 * yf);
    const x0 = ((xi % period) + period) % period;
    const x1 = (x0 + 1) % period;
    const y0 = ((yi % period) + period) % period;
    const y1 = (y0 + 1) % period;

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

  // Attempt to auto-load optional CC0 PNG/JPG files if user placed them in ./assets/textures/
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
      img.onerror = () => {}; // Silent fallback to HD procedural PBR textures
      img.src = url;
    };
    if (location.protocol !== 'file:') {
      loadOne(TS.CONFIG.EXTERNAL_TEXTURES.terrain, 'terrain');
      loadOne(TS.CONFIG.EXTERNAL_TEXTURES.path, 'path');
    }
  }

  // Allow user to load a local CC0 texture (from Poly Haven / ambientCG) right in the browser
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

  // Bake seamless 256x256 HD Painted Terrain texture (Perlin FBM + directional bump shading + grass/pebble strokes)
  bakeTerrainTile(biome) {
    const size = 256;
    const cv = document.createElement('canvas');
    cv.width = size; cv.height = size;
    const ctx = cv.getContext('2d');

    if (this.customTerrainImg) {
      ctx.drawImage(this.customTerrainImg, 0, 0, size, size);
      // Slight dark fantasy grading so towers & projectiles pop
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
        const u = (x / size) * 8;
        const v = (y / size) * 8;
        const n1 = TextureManager.fbm(u, v, 8, seed, 4);
        const n2 = TextureManager.fbm(u * 2, v * 2, 16, seed + 77, 3);
        heightMap[y * size + x] = n1 * 0.72 + n2 * 0.28;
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
        // Directional top-left light normal shading
        const shade = Math.max(-0.28, Math.min(0.28, (-hx - hy) * 2.8));

        let r, g, b;
        if (h < 0.45) {
          const t = h / 0.45;
          r = dr + (br - dr) * t;
          g = dg + (bg - dg) * t;
          b = db + (bb - db) * t;
        } else {
          const t = (h - 0.45) / 0.55;
          r = br + (lr - br) * t;
          g = bg + (lg - bg) * t;
          b = bb + (lb - bb) * t;
        }

        // Subtle moss / magma / frost veins
        if (h > 0.68) {
          const mt = Math.min(1, (h - 0.68) * 3.2);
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

    // Smooth anti-aliased painted micro details (grass tufts / pebbles / ice glints)
    ctx.save();
    for (let i = 0; i < 140; i++) {
      const px = TextureManager.hash(i, 1, seed) * size;
      const py = TextureManager.hash(i, 2, seed) * size;
      const len = 4 + TextureManager.hash(i, 3, seed) * 7;
      const ang = -Math.PI / 2 + (TextureManager.hash(i, 4, seed) - 0.5) * 0.8;
      ctx.strokeStyle = biome.id === 'volcanic'
        ? 'rgba(255, 110, 45, 0.14)'
        : biome.id === 'glacial'
        ? 'rgba(210, 240, 255, 0.18)'
        : 'rgba(130, 175, 85, 0.22)';
      ctx.lineWidth = 1.2;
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

  // Bake seamless 256x256 HD Flagstone / Cobblestone Road texture (Voronoi stones + bevel lighting)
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
    // Generate tileable Voronoi stone centers on a 6x6 jittered grid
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
          let dx = nx - pts[i].x;
          let dy = ny - pts[i].y;
          if (dx > 0.5) dx -= 1; else if (dx < -0.5) dx += 1;
          if (dy > 0.5) dy -= 1; else if (dy < -0.5) dy += 1;
          const dist = Math.hypot(dx, dy);
          if (dist < d1) {
            d2 = d1; d1 = dist;
            bestTint = pts[i].tint;
            bestDx = dx; bestDy = dy;
          } else if (dist < d2) {
            d2 = dist;
          }
        }

        const edge = d2 - d1; // Mortar crevice width
        const grain = (TextureManager.fbm(nx * 14, ny * 14, 14, seed + 99, 3) - 0.5) * 26;
        const p = (y * size + x) * 4;

        if (edge < 0.015) {
          // Deep mortar crevice
          const m = edge / 0.015;
          data[p]     = Math.max(0, rd * (0.55 + 0.45 * m) + grain * 0.3);
          data[p + 1] = Math.max(0, gd * (0.55 + 0.45 * m) + grain * 0.3);
          data[p + 2] = Math.max(0, bd * (0.55 + 0.45 * m) + grain * 0.3);
        } else {
          // Stone face with top-left bevel highlight
          const bevel = Math.min(1, (edge - 0.015) / 0.035);
          const light = (-bestDx - bestDy) * 140;
          const mix = bevel * 0.35;
          const r = rb * (1 - mix) + rh * mix + bestTint + grain + light;
          const g = gb * (1 - mix) + gh * mix + bestTint + grain + light;
          const b = bb * (1 - mix) + bh * mix + bestTint + grain + light;
          data[p]     = Math.max(0, Math.min(255, r));
          data[p + 1] = Math.max(0, Math.min(255, g));
          data[p + 2] = Math.max(0, Math.min(255, b));
        }
        data[p + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    this.roadPatternCanvas = cv;
    return cv;
  }

  // Pre-render the complete static HD map (Terrain + Beveled Road + Ambient Occlusion + Ruins Props)
  bakeStaticMap(grid, path, biomeId, mapSeed) {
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

    // 1. Fill seamless terrain pattern across whole arena
    const terrainPat = ctx.createPattern(this.terrainPatternCanvas, 'repeat');
    ctx.fillStyle = terrainPat;
    ctx.fillRect(0, 0, W, H);

    // 2. Soft macro lighting & cloud-shadow depth variation over terrain
    const macroGrad = ctx.createRadialGradient(W * 0.35, H * 0.3, 60, W * 0.5, H * 0.5, W * 0.72);
    macroGrad.addColorStop(0, 'rgba(255, 248, 220, 0.07)');
    macroGrad.addColorStop(0.6, 'rgba(0, 0, 0, 0.02)');
    macroGrad.addColorStop(1, 'rgba(0, 0, 0, 0.38)');
    ctx.fillStyle = macroGrad;
    ctx.fillRect(0, 0, W, H);

    // 3. Subtle tactical grid lines on buildable grass cells
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.045)';
    ctx.lineWidth = 1;
    for (let r = 0; r < TS.CONFIG.GRID_H; r++) {
      for (let c = 0; c < TS.CONFIG.GRID_W; c++) {
        if (grid[r][c] === 0) {
          ctx.strokeRect(c * T + 0.5, r * T + 0.5, T - 1, T - 1);
        }
      }
    }

    // 4. Smoothly rendered cobblestone path with recessed shadow & raised curb
    const buildPathStroke = () => {
      ctx.beginPath();
      path.forEach(([c, r], idx) => {
        const x = c * T + T / 2;
        const y = r * T + T / 2;
        if (idx === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
    };

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // Outer grass-to-road ambient occlusion shadow
    buildPathStroke();
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.52)';
    ctx.lineWidth = T * 0.88;
    ctx.stroke();

    // Stone curb border
    buildPathStroke();
    ctx.strokeStyle = biome.id === 'glacial' ? '#586d80' : '#4a453c';
    ctx.lineWidth = T * 0.78;
    ctx.stroke();

    // Inner textured cobblestone surface
    const roadPat = ctx.createPattern(this.roadPatternCanvas, 'repeat');
    buildPathStroke();
    ctx.strokeStyle = roadPat;
    ctx.lineWidth = T * 0.68;
    ctx.stroke();

    // Subtle worn dirt center track
    buildPathStroke();
    ctx.strokeStyle = 'rgba(15, 10, 6, 0.22)';
    ctx.lineWidth = T * 0.28;
    ctx.stroke();

    // Soft directional chevrons etched into the stone road
    ctx.fillStyle = 'rgba(235, 205, 130, 0.22)';
    for (let i = 1; i < path.length; i += 2) {
      const [c1, r1] = path[i - 1];
      const [c2, r2] = path[i];
      const mx = ((c1 + c2) / 2) * T + T / 2;
      const my = ((r1 + r2) / 2) * T + T / 2;
      const ang = Math.atan2(r2 - r1, c2 - c1);
      ctx.save();
      ctx.translate(mx, my);
      ctx.rotate(ang);
      ctx.beginPath();
      ctx.moveTo(8, 0);
      ctx.lineTo(-5, -6);
      ctx.lineTo(-2, 0);
      ctx.lineTo(-5, 6);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();

    // 5. Paint subtle atmospheric rocks / ruined masonry chips on edges of tiles (never obscuring buildability)
    for (let r = 0; r < TS.CONFIG.GRID_H; r++) {
      for (let c = 0; c < TS.CONFIG.GRID_W; c++) {
        if (grid[r][c] !== 0) continue;
        const h = TextureManager.hash(c, r, mapSeed + 13);
        if (h > 0.78) {
          const cx = c * T + 12 + TextureManager.hash(c, r, mapSeed + 29) * (T - 24);
          const cy = r * T + 12 + TextureManager.hash(c, r, mapSeed + 47) * (T - 24);
          const rad = 3 + TextureManager.hash(c, r, mapSeed + 61) * 4.5;
          ctx.save();
          ctx.fillStyle = 'rgba(0,0,0,0.35)';
          ctx.beginPath();
          ctx.ellipse(cx + 2, cy + 2, rad * 1.1, rad * 0.75, 0.3, 0, Math.PI * 2);
          ctx.fill();
          const rg = ctx.createRadialGradient(cx - 1.5, cy - 1.5, 0.5, cx, cy, rad);
          rg.addColorStop(0, biome.id === 'glacial' ? '#9cb8cc' : '#858078');
          rg.addColorStop(1, '#343230');
          ctx.fillStyle = rg;
          ctx.beginPath();
          ctx.ellipse(cx, cy, rad, rad * 0.72, 0.3, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      }
    }

    // 6. Start Portal Archway & End Castle Sanctum Gate (painted HD landmarks)
    const [sc, sr] = path[0];
    const [ec, er] = path[path.length - 1];
    this._drawGate(ctx, sc * T + T / 2, sr * T + T / 2, '#34c77b', 'PORTAL', true);
    this._drawGate(ctx, ec * T + T / 2, er * T + T / 2, '#e04848', 'CASTELO', false);

    // 7. Subtle biome color grading
    ctx.fillStyle = biome.ambientTint;
    ctx.fillRect(0, 0, W, H);

    this.staticMapCanvas = cv;
    return cv;
  }

  _drawGate(ctx, x, y, glowColor, label, isStart) {
    ctx.save();
    // Glowing magic rune circle on ground
    const g = ctx.createRadialGradient(x, y, 4, x, y, 30);
    g.addColorStop(0, glowColor);
    g.addColorStop(0.55, isStart ? 'rgba(52,199,123,0.22)' : 'rgba(224,72,72,0.28)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, 30, 0, Math.PI * 2);
    ctx.fill();

    // Stone pillars framing the gate
    for (const dx of [-20, 20]) {
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      ctx.beginPath(); ctx.arc(x + dx + 2, y + 3, 8, 0, Math.PI * 2); ctx.fill();
      const pg = ctx.createRadialGradient(x + dx - 2, y - 2, 1, x + dx, y, 8);
      pg.addColorStop(0, '#9e978b');
      pg.addColorStop(1, '#3b3834');
      ctx.fillStyle = pg;
      ctx.beginPath(); ctx.arc(x + dx, y, 7.5, 0, Math.PI * 2); ctx.fill();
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
