// Tower Siege 3D — v4.3 Zero-Leak Anime Engine (Shared Pools, Low-VRAM Textures & Fast Cel-Shading)
window.TS3D = window.TS3D || {};

TS3D.WorldBuilder = class WorldBuilder {
  // Shared Geometry Cache — avoids creating duplicate WebGL buffers per tower/enemy/particle
  static geo(key, factory) {
    this._geoCache = this._geoCache || {};
    if (!this._geoCache[key]) this._geoCache[key] = factory();
    return this._geoCache[key];
  }

  // Shared Basic Material Cache (keyed by color + flags)
  static basicMat(colorHex, opts = {}) {
    this._basicCache = this._basicCache || {};
    const key = `${colorHex}_${opts.transparent ? 1 : 0}_${opts.opacity ?? 1}_${opts.wireframe ? 1 : 0}_${opts.side ?? 0}`;
    if (!this._basicCache[key]) {
      this._basicCache[key] = new THREE.MeshBasicMaterial({ color: colorHex, ...opts });
    }
    return this._basicCache[key];
  }

  // Shared Toon Material Cache for static/shared colors (towers, props, weapons)
  static sharedToon(colorHex, emHex = 0x000000, emInt = 0) {
    this._toonCache = this._toonCache || {};
    const key = `${colorHex}_${emHex}_${emInt}`;
    if (!this._toonCache[key]) {
      this._toonCache[key] = this.toonMat({
        color: colorHex,
        emissive: emHex,
        emissiveIntensity: emInt,
      });
    }
    return this._toonCache[key];
  }

  // Crisp 4-band Anime Cel-Shading Ramp
  static getToonGradient() {
    if (this._toonGrad) return this._toonGrad;
    const levels = [84, 144, 210, 255];
    const data = new Uint8Array(levels.length * 4);
    for (let i = 0; i < levels.length; i++) {
      data[i * 4] = data[i * 4 + 1] = data[i * 4 + 2] = levels[i];
      data[i * 4 + 3] = 255;
    }
    const tex = new THREE.DataTexture(data, levels.length, 1, THREE.RGBAFormat);
    tex.minFilter = THREE.NearestFilter;
    tex.magFilter = THREE.NearestFilter;
    tex.generateMipmaps = false;
    tex.needsUpdate = true;
    this._toonGrad = tex;
    return tex;
  }

  static toonMat(opts = {}) {
    return new THREE.MeshToonMaterial({
      gradientMap: this.getToonGradient(),
      ...opts,
    });
  }

  // Deep ink-indigo outline material (single shared instance!)
  static getOutlineMat(colorHex = 0x0b0a16) {
    return this.basicMat(colorHex, { side: THREE.BackSide });
  }

  // Shared glow halo texture (replaces expensive dynamic PointLights on towers/props!)
  static getGlowTexture() {
    if (this._glowTex) return this._glowTex;
    const cv = document.createElement('canvas');
    cv.width = 64; cv.height = 64;
    const ctx = cv.getContext('2d');
    const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
    g.addColorStop(0.0, 'rgba(255,255,255,0.95)');
    g.addColorStop(0.35, 'rgba(255,255,255,0.45)');
    g.addColorStop(1.0, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
    const tex = new THREE.CanvasTexture(cv);
    tex.generateMipmaps = false;
    tex.minFilter = THREE.LinearFilter;
    this._glowTex = tex;
    return tex;
  }

  static createGlowHalo(colorHex, scale = 2.6, opacity = 0.55) {
    this._haloMatCache = this._haloMatCache || {};
    const key = `${colorHex}_${opacity}`;
    if (!this._haloMatCache[key]) {
      this._haloMatCache[key] = new THREE.SpriteMaterial({
        map: this.getGlowTexture(),
        color: colorHex,
        transparent: true,
        opacity,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
    }
    const sp = new THREE.Sprite(this._haloMatCache[key]);
    sp.scale.set(scale, scale, 1);
    return sp;
  }

  // Optional inverted-hull anime ink silhouette (skipped automatically in Turbo/Low mode)
  static addInkOutline(mesh, scale = 1.055, colorHex = 0x0b0a16) {
    if (this.outlinesEnabled === false) return mesh;
    const hull = new THREE.Mesh(mesh.geometry, this.getOutlineMat(colorHex));
    hull.scale.setScalar(scale);
    hull.userData.isOutline = true;
    mesh.add(hull);
    return mesh;
  }

  // Shared LineBasicMaterial cache (for ink edges & chain lightning bolts)
  static lineMat(colorHex = 0x0c0b18) {
    this._lineMatCache = this._lineMatCache || {};
    if (!this._lineMatCache[colorHex]) {
      this._lineMatCache[colorHex] = new THREE.LineBasicMaterial({ color: colorHex });
    }
    return this._lineMatCache[colorHex];
  }

  // Shared edge geometry cache so identical boxes never leak EdgesGeometry!
  static addInkEdges(mesh, geoKey, threshold = 24, colorHex = 0x0c0b18) {
    if (this.outlinesEnabled === false) return mesh;
    this._edgeGeoCache = this._edgeGeoCache || {};
    const eKey = `edge_${geoKey}_${threshold}`;
    if (!this._edgeGeoCache[eKey]) {
      this._edgeGeoCache[eKey] = new THREE.EdgesGeometry(mesh.geometry, threshold);
    }
    const line = new THREE.LineSegments(this._edgeGeoCache[eKey], this.lineMat(colorHex));
    line.userData.isOutline = true;
    mesh.add(line);
    return mesh;
  }

  // Safely free GPU memory ONLY for unshared/owned resources (prevents all RAM/VRAM leaks!)
  static disposeObject(root) {
    if (!root) return;
    root.traverse((obj) => {
      if (obj.userData && obj.userData.disposeGeo && obj.geometry) {
        obj.geometry.dispose();
      }
      if (obj.userData && obj.userData.disposeMat && obj.material) {
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const m of mats) {
          if (m.map && m.userData && m.userData.disposeMap) m.map.dispose();
          m.dispose();
        }
      }
    });
  }

  // ── 360° Painted Anime Skydome per Biome (1024x512 Low-VRAM, Zero Mipmaps = ~2MB vs 11MB) ──
  static createSkyDome(biomeId) {
    const cv = document.createElement('canvas');
    cv.width = 1024; cv.height = 512;
    const ctx = cv.getContext('2d');
    const W = cv.width, H = cv.height;

    const skyGrad = ctx.createLinearGradient(0, 0, 0, H * 0.62);
    if (biomeId === 'volcanic') {
      skyGrad.addColorStop(0.00, '#10040c');
      skyGrad.addColorStop(0.28, '#2b0b18');
      skyGrad.addColorStop(0.56, '#6e191c');
      skyGrad.addColorStop(0.80, '#c73e1d');
      skyGrad.addColorStop(1.00, '#ff8e3c');
    } else if (biomeId === 'glacial') {
      skyGrad.addColorStop(0.00, '#040a1a');
      skyGrad.addColorStop(0.30, '#0c2045');
      skyGrad.addColorStop(0.62, '#1c4d7a');
      skyGrad.addColorStop(0.85, '#4c9bc4');
      skyGrad.addColorStop(1.00, '#b5ecff');
    } else {
      skyGrad.addColorStop(0.00, '#080b21');
      skyGrad.addColorStop(0.30, '#151d47');
      skyGrad.addColorStop(0.58, '#2d326e');
      skyGrad.addColorStop(0.82, '#69447a');
      skyGrad.addColorStop(1.00, '#cf7d72');
    }
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, W, H);

    ctx.fillStyle = biomeId === 'volcanic' ? '#240b0d' : biomeId === 'glacial' ? '#132a42' : '#141930';
    ctx.fillRect(0, H * 0.60, W, H * 0.40);

    let seed = biomeId === 'volcanic' ? 771 : biomeId === 'glacial' ? 993 : 421;
    const rng = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };

    // 1. Anime 4-point Twinkling Stars
    const starCount = biomeId === 'volcanic' ? 70 : 180;
    for (let i = 0; i < starCount; i++) {
      const sx = rng() * W, sy = rng() * H * 0.44, r = 0.7 + rng() * 1.6;
      ctx.fillStyle = biomeId === 'volcanic' ? '#ffcf99' : (i % 4 === 0 ? '#a8ecff' : '#fff8e3');
      ctx.globalAlpha = 0.45 + rng() * 0.55;
      ctx.beginPath(); ctx.arc(sx, sy, r, 0, Math.PI * 2); ctx.fill();
      if (r > 1.75) {
        ctx.fillRect(sx - r * 3, sy - 0.6, r * 6, 1.2);
        ctx.fillRect(sx - 0.6, sy - r * 3, 1.2, r * 6);
      }
    }
    ctx.globalAlpha = 1;

    // 2. Biome Celestial Centerpiece
    if (biomeId === 'ruins') {
      const mx = W * 0.24, my = H * 0.26, mr = 39;
      const halo = ctx.createRadialGradient(mx, my, mr * 0.6, mx, my, mr * 3.5);
      halo.addColorStop(0, 'rgba(255, 244, 212, 0.55)');
      halo.addColorStop(0.4, 'rgba(186, 168, 255, 0.18)');
      halo.addColorStop(1, 'rgba(20, 24, 60, 0)');
      ctx.fillStyle = halo;
      ctx.beginPath(); ctx.arc(mx, my, mr * 3.5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#fff8e6';
      ctx.beginPath(); ctx.arc(mx, my, mr, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(195, 185, 218, 0.35)';
      ctx.beginPath(); ctx.arc(mx - 11, my - 7, 10, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(mx + 13, my + 9, 13, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.arc(mx, my, mr, 0, Math.PI * 2); ctx.stroke();
    } else if (biomeId === 'volcanic') {
      const ex = W * 0.28, ey = H * 0.28, er = 36;
      const cor = ctx.createRadialGradient(ex, ey, er * 0.85, ex, ey, er * 3.8);
      cor.addColorStop(0, 'rgba(255, 215, 100, 0.95)');
      cor.addColorStop(0.24, 'rgba(255, 90, 25, 0.65)');
      cor.addColorStop(0.55, 'rgba(180, 25, 25, 0.22)');
      cor.addColorStop(1, 'rgba(40, 8, 12, 0)');
      ctx.fillStyle = cor;
      ctx.beginPath(); ctx.arc(ex, ey, er * 3.8, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#ffd066'; ctx.lineWidth = 5;
      ctx.beginPath(); ctx.arc(ex, ey, er + 2, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = '#140408';
      ctx.beginPath(); ctx.arc(ex, ey, er, 0, Math.PI * 2); ctx.fill();
    } else if (biomeId === 'glacial') {
      for (let band = 0; band < 2; band++) {
        const baseY = H * (0.17 + band * 0.10);
        for (let x = 0; x < W; x += 12) {
          const wave = Math.sin(x * 0.011 + band * 2.1) * 20 + Math.cos(x * 0.022 - band) * 10;
          const hBand = 46 + Math.sin(x * 0.016 + band) * 18;
          const g = ctx.createLinearGradient(0, baseY + wave - hBand, 0, baseY + wave + 18);
          if (band === 0) {
            g.addColorStop(0, 'rgba(168, 85, 247, 0)');
            g.addColorStop(0.45, 'rgba(192, 132, 252, 0.36)');
            g.addColorStop(0.85, 'rgba(52, 211, 153, 0.52)');
            g.addColorStop(1, 'rgba(52, 211, 153, 0)');
          } else {
            g.addColorStop(0, 'rgba(56, 217, 245, 0)');
            g.addColorStop(0.5, 'rgba(56, 217, 245, 0.44)');
            g.addColorStop(0.85, 'rgba(110, 255, 200, 0.56)');
            g.addColorStop(1, 'rgba(56, 217, 245, 0)');
          }
          ctx.fillStyle = g;
          ctx.fillRect(x, baseY + wave - hBand, 14, hBand + 18);
        }
      }
      const cx = W * 0.72, cy = H * 0.22, cr = 28;
      ctx.fillStyle = '#e8fbff';
      ctx.beginPath(); ctx.arc(cx, cy, cr, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#091836';
      ctx.beginPath(); ctx.arc(cx + 11, cy - 5, cr * 0.92, 0, Math.PI * 2); ctx.fill();
    }

    // 3. Cel-Shaded Anime Clouds with Rim Highlights
    const drawAnimeCloud = (cx, cy, sc, bodyCol, shadowCol, rimCol) => {
      const puffs = [[-32, 5, 19], [-12, -7, 26], [14, -5, 24], [36, 6, 17], [0, 7, 23]];
      ctx.fillStyle = rimCol;
      for (const [dx, dy, r] of puffs) { ctx.beginPath(); ctx.arc(cx + dx * sc, cy + (dy - 3) * sc, r * sc * 1.05, 0, Math.PI * 2); ctx.fill(); }
      ctx.fillStyle = bodyCol;
      for (const [dx, dy, r] of puffs) { ctx.beginPath(); ctx.arc(cx + dx * sc, cy + dy * sc, r * sc, 0, Math.PI * 2); ctx.fill(); }
      ctx.fillStyle = shadowCol;
      ctx.beginPath(); ctx.ellipse(cx, cy + 10 * sc, 46 * sc, 10 * sc, 0, 0, Math.PI * 2); ctx.fill();
    };

    const cloudPal = biomeId === 'volcanic'
      ? ['#472128', '#260d14', '#ff7b3b']
      : biomeId === 'glacial'
        ? ['#bfeaff', '#5c8cb5', '#ffffff']
        : ['#786399', '#362d59', '#ffc7a8'];

    for (let i = 0; i < 14; i++) {
      const cx = (i / 14) * W + (rng() - 0.5) * 45;
      const cy = H * (0.34 + rng() * 0.14);
      const sc = 0.75 + rng() * 0.8;
      drawAnimeCloud(cx, cy, sc, cloudPal[0], cloudPal[1], cloudPal[2]);
    }

    // 4. Distant 360° Anime Mountain Silhouettes
    const mColFar  = biomeId === 'volcanic' ? '#3d1317' : biomeId === 'glacial' ? '#2c5b82' : '#24254d';
    const mColNear = biomeId === 'volcanic' ? '#1f080b' : biomeId === 'glacial' ? '#183754' : '#131630';
    const mRim     = biomeId === 'volcanic' ? '#ff6a2b' : biomeId === 'glacial' ? '#9be8ff' : '#9c7eb8';

    for (let layer = 0; layer < 2; layer++) {
      const baseLine = H * (layer === 0 ? 0.57 : 0.60);
      ctx.beginPath();
      ctx.moveTo(0, H); ctx.lineTo(0, baseLine);
      const steps = layer === 0 ? 24 : 18;
      for (let i = 1; i <= steps; i++) {
        const x = (i / steps) * W;
        const peak = baseLine - (layer === 0 ? 22 + rng() * 44 : 14 + rng() * 30);
        ctx.lineTo(x - (W / steps) * 0.5, peak);
        ctx.lineTo(x, baseLine - rng() * 10);
      }
      ctx.lineTo(W, H); ctx.closePath();
      ctx.fillStyle = layer === 0 ? mColFar : mColNear;
      ctx.fill();
      if (layer === 0) {
        ctx.strokeStyle = mRim; ctx.lineWidth = 2; ctx.globalAlpha = 0.55; ctx.stroke(); ctx.globalAlpha = 1;
      }
    }

    const tex = new THREE.CanvasTexture(cv);
    tex.generateMipmaps = false;
    tex.minFilter = THREE.LinearFilter;
    const mat = new THREE.MeshBasicMaterial({ map: tex, side: THREE.BackSide, fog: false, depthWrite: false });
    mat.userData.disposeMap = true;

    const dome = new THREE.Mesh(this.geo('skyDome', () => new THREE.SphereGeometry(142, 24, 16)), mat);
    dome.userData.disposeMat = true;
    return dome;
  }

  // ── 256x256 Hand-Painted Anime Ground Texture (4x less VRAM!) ──
  static makeGroundTexture(biome) {
    const cv = document.createElement('canvas');
    cv.width = 256; cv.height = 256;
    const ctx = cv.getContext('2d');
    const id = biome.id;

    ctx.fillStyle = biome.groundC1;
    ctx.fillRect(0, 0, 256, 256);

    for (let i = 0; i < 48; i++) {
      const x = Math.random() * 256, y = Math.random() * 256;
      const rx = 12 + Math.random() * 28, ry = 9 + Math.random() * 20;
      ctx.fillStyle = i % 3 === 0 ? biome.groundC2 : biome.groundMoss;
      ctx.globalAlpha = i % 3 === 0 ? 0.36 : 0.26;
      ctx.beginPath(); ctx.ellipse(x, y, rx, ry, Math.random() * Math.PI, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;

    if (id === 'ruins') {
      for (let i = 0; i < 110; i++) {
        const x = Math.random() * 256, y = Math.random() * 256;
        ctx.strokeStyle = i % 2 === 0 ? '#78cf5b' : '#1b3d22';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(x, y); ctx.lineTo(x - 3, y - 7);
        ctx.moveTo(x + 2, y); ctx.lineTo(x + 5, y - 6);
        ctx.stroke();
      }
      for (let i = 0; i < 16; i++) {
        ctx.fillStyle = i % 2 === 0 ? '#ffe57f' : '#d8b4fe';
        ctx.beginPath(); ctx.arc(Math.random() * 256, Math.random() * 256, 2.5, 0, Math.PI * 2); ctx.fill();
      }
    } else if (id === 'volcanic') {
      ctx.strokeStyle = '#ff6a1f'; ctx.lineWidth = 2.4;
      for (let i = 0; i < 12; i++) {
        let x = Math.random() * 256, y = Math.random() * 256;
        ctx.beginPath(); ctx.moveTo(x, y);
        for (let s = 0; s < 3; s++) { x += (Math.random() - 0.5) * 42; y += (Math.random() - 0.5) * 42; ctx.lineTo(x, y); }
        ctx.stroke();
      }
    } else if (id === 'glacial') {
      ctx.strokeStyle = 'rgba(255,255,255,0.45)'; ctx.lineWidth = 3;
      for (let i = 0; i < 24; i++) {
        ctx.beginPath(); ctx.arc(Math.random() * 256, Math.random() * 256, 10 + Math.random() * 16, 0.2, 1.5); ctx.stroke();
      }
      ctx.fillStyle = '#ffffff';
      for (let i = 0; i < 28; i++) {
        const x = Math.random() * 256, y = Math.random() * 256;
        ctx.fillRect(x - 2.5, y - 0.6, 5, 1.2); ctx.fillRect(x - 0.6, y - 2.5, 1.2, 5);
      }
    }

    ctx.strokeStyle = 'rgba(15, 18, 30, 0.30)'; ctx.lineWidth = 3;
    ctx.strokeRect(2, 2, 252, 252);

    const tex = new THREE.CanvasTexture(cv);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(TS3D.CONFIG.GRID_W, TS3D.CONFIG.GRID_H);
    return tex;
  }

  // ── 256x256 Hand-Painted Anime Cobblestone Road Texture ──
  static makeRoadTexture(biome) {
    const cv = document.createElement('canvas');
    cv.width = 256; cv.height = 256;
    const ctx = cv.getContext('2d');
    ctx.fillStyle = '#181624';
    ctx.fillRect(0, 0, 256, 256);

    const w = 64, h = 64;
    for (let r = 0; r < 4; r++) {
      const off = (r % 2) * 32;
      for (let c = -1; c <= 4; c++) {
        const x = c * w + off + 4, y = r * h + 4, bw = w - 8, bh = h - 8;
        ctx.fillStyle = (r + c) % 2 === 0 ? biome.roadC1 : biome.roadC2;
        ctx.fillRect(x, y, bw, bh);
        ctx.fillStyle = 'rgba(255, 252, 240, 0.22)';
        ctx.fillRect(x, y, bw, 6); ctx.fillRect(x, y, 5, bh);
        ctx.fillStyle = 'rgba(12, 10, 24, 0.32)';
        ctx.fillRect(x, y + bh - 6, bw, 6);
        ctx.strokeStyle = '#141221'; ctx.lineWidth = 2;
        ctx.strokeRect(x, y, bw, bh);
      }
    }
    const tex = new THREE.CanvasTexture(cv);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    return tex;
  }

  // ── 256x256 Biome-Tinted Anime Fortress Wall Texture ──
  static makeBrickTexture(biome) {
    const cv = document.createElement('canvas');
    cv.width = 256; cv.height = 256;
    const ctx = cv.getContext('2d');
    ctx.fillStyle = '#0f0e1a';
    ctx.fillRect(0, 0, 256, 256);

    const b1 = biome.wallBase || '#333b59', b2 = biome.wallAlt || '#262d47', bHi = biome.wallAccent || '#48547a';
    for (let r = 0; r < 8; r++) {
      const off = (r % 2) * 32;
      for (let c = -1; c < 5; c++) {
        const x = c * 64 + off + 3, y = r * 32 + 3, bw = 58, bh = 26;
        ctx.fillStyle = (r + c) % 3 === 0 ? bHi : ((r + c) % 2 === 0 ? b1 : b2);
        ctx.fillRect(x, y, bw, bh);
        ctx.fillStyle = 'rgba(255,255,255,0.14)'; ctx.fillRect(x, y, bw, 4);
        ctx.fillStyle = 'rgba(8, 8, 18, 0.36)'; ctx.fillRect(x, y + bh - 4, bw, 4);
      }
    }
    const tex = new THREE.CanvasTexture(cv);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(9, 1.5);
    return tex;
  }

  // ── 128x128 Cached Anime Tower Stone Texture (reused by all towers & gates) ──
  static makeTowerStoneTexture() {
    if (this._towerTex) return this._towerTex;
    const cv = document.createElement('canvas');
    cv.width = 128; cv.height = 128;
    const ctx = cv.getContext('2d');
    ctx.fillStyle = '#626378';
    ctx.fillRect(0, 0, 128, 128);
    for (let r = 0; r < 4; r++) {
      const y = r * 32;
      ctx.fillStyle = r % 2 === 0 ? '#74768f' : '#58596e';
      ctx.fillRect(0, y + 2, 128, 28);
      ctx.fillStyle = 'rgba(255,255,255,0.14)'; ctx.fillRect(0, y + 2, 128, 4);
      ctx.strokeStyle = '#151424'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(128, y); ctx.stroke();
      for (let c = 0; c < 4; c++) {
        const vx = c * 32 + (r % 2) * 16;
        ctx.beginPath(); ctx.moveTo(vx, y); ctx.lineTo(vx, y + 32); ctx.stroke();
      }
    }
    const tex = new THREE.CanvasTexture(cv);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    this._towerTex = tex;
    return tex;
  }

  static getTowerStoneMat(tintHex = 0xd0d4e6) {
    this._stoneMatCache = this._stoneMatCache || {};
    if (!this._stoneMatCache[tintHex]) {
      this._stoneMatCache[tintHex] = this.toonMat({ map: this.makeTowerStoneTexture(), color: tintHex });
    }
    return this._stoneMatCache[tintHex];
  }

  // ── 64x64 Glowing Anime Sparkle Particle Sprite ──
  static makeParticleTexture(biomeId) {
    const cv = document.createElement('canvas');
    cv.width = 64; cv.height = 64;
    const ctx = cv.getContext('2d');
    const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
    g.addColorStop(0.0, 'rgba(255,255,255,1.0)');
    g.addColorStop(0.35, 'rgba(255,255,255,0.8)');
    g.addColorStop(1.0, 'rgba(255,255,255,0.0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, 64, 64);

    if (biomeId === 'glacial' || biomeId === 'ruins') {
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(32, 6); ctx.lineTo(36, 28); ctx.lineTo(58, 32); ctx.lineTo(36, 36);
      ctx.lineTo(32, 58); ctx.lineTo(28, 36); ctx.lineTo(6, 32); ctx.lineTo(28, 28);
      ctx.closePath(); ctx.fill();
    }
    const tex = new THREE.CanvasTexture(cv);
    tex.generateMipmaps = false;
    tex.minFilter = THREE.LinearFilter;
    return tex;
  }

  // ── DOOM-Anime Cel-Shaded First-Person Runic Crossbow ──
  static createFPSWeapon() {
    const root = new THREE.Group();
    const darkMetal = this.sharedToon(0x2f354d);
    const goldTrim  = this.sharedToon(0xf2c94c, 0x452f00, 0.35);
    const coreGlow  = this.basicMat(0xffd24d);
    const energyArc = this.basicMat(0xff7b29, { transparent: true, opacity: 0.75 });

    const body = this.addInkEdges(new THREE.Mesh(this.geo('wpn_body', () => new THREE.BoxGeometry(0.16, 0.14, 0.68)), darkMetal), 'wpn_body');
    body.position.set(0, -0.02, -0.18); root.add(body);

    for (const sx of [-0.095, 0.095]) {
      const rail = this.addInkEdges(new THREE.Mesh(this.geo('wpn_rail', () => new THREE.BoxGeometry(0.036, 0.062, 0.62)), goldTrim), 'wpn_rail');
      rail.position.set(sx, 0.01, -0.22); root.add(rail);
    }

    for (const sx of [-1, 1]) {
      const limb = this.addInkEdges(new THREE.Mesh(this.geo('wpn_limb', () => new THREE.BoxGeometry(0.25, 0.038, 0.058)), darkMetal), 'wpn_limb');
      limb.position.set(sx * 0.17, 0.02, -0.44); limb.rotation.y = sx * -0.35; root.add(limb);

      const tip = this.addInkOutline(new THREE.Mesh(this.geo('wpn_tip', () => new THREE.OctahedronGeometry(0.036, 0)), coreGlow), 1.18);
      tip.position.set(sx * 0.28, 0.02, -0.48); root.add(tip);
    }

    const stringMesh = new THREE.Mesh(this.geo('wpn_str', () => new THREE.CylinderGeometry(0.008, 0.008, 0.56, 6)), energyArc);
    stringMesh.rotation.z = Math.PI / 2; stringMesh.position.set(0, 0.02, -0.48); root.add(stringMesh);

    const crystal = this.addInkOutline(new THREE.Mesh(this.geo('wpn_crys', () => new THREE.OctahedronGeometry(0.06, 0)), coreGlow), 1.15);
    crystal.position.set(0, 0.105, -0.26); root.add(crystal);

    // Single permanent muzzle PointLight (never added/removed -> zero shader recompilation!)
    const flashLight = new THREE.PointLight(0xff9933, 0, 14);
    flashLight.position.set(0, 0.04, -0.62); root.add(flashLight);

    const flashMesh = new THREE.Mesh(
      this.geo('wpn_flash', () => new THREE.OctahedronGeometry(0.12, 0)),
      new THREE.MeshBasicMaterial({ color: 0xfff3b0, transparent: true, opacity: 0 })
    );
    flashMesh.position.set(0, 0.03, -0.58); root.add(flashMesh);

    root.position.set(0.32, -0.28, -0.48);
    root.userData = { crystal, flashLight, flashMesh, basePos: root.position.clone() };
    return root;
  }

  // ── 3D Anime Cel-Shaded Tower Mesh (100% Pooled Geometries & Materials, ZERO PointLights!) ──
  static createTowerMesh(type, level = 1) {
    const group = new THREE.Group();
    const spec = TS3D.CONFIG.TOWERS[type];

    const stoneMat = this.getTowerStoneMat(0xd0d4e6);
    const trimMat  = level >= 2 ? this.sharedToon(0xf5c842, 0x4a3400, 0.35) : this.sharedToon(0x3b4261);
    const glowMat  = this.sharedToon(spec.color, spec.color, 0.65 + level * 0.18);

    const base = this.addInkOutline(new THREE.Mesh(this.geo('tw_base', () => new THREE.CylinderGeometry(1.35, 1.58, 0.9, 8)), stoneMat), 1.045);
    base.position.y = 0.45; base.castShadow = true; base.receiveShadow = true;
    group.add(base);

    const shaftH = 1.1 + level * 0.35;
    const shaft = this.addInkOutline(new THREE.Mesh(this.geo(`tw_shaft_${level}`, () => new THREE.CylinderGeometry(0.96, 1.18, shaftH, 8)), stoneMat), 1.05);
    shaft.position.y = 0.9 + shaftH / 2; shaft.castShadow = true; shaft.receiveShadow = true;
    group.add(shaft);

    const topY = 0.9 + shaftH;
    const collar = this.addInkOutline(new THREE.Mesh(this.geo('tw_collar', () => new THREE.CylinderGeometry(1.2, 1.06, 0.3, 8)), trimMat), 1.05);
    collar.position.y = topY; group.add(collar);

    const runeBand = new THREE.Mesh(this.geo('tw_rune', () => new THREE.TorusGeometry(1.12, 0.055, 6, 16)), this.basicMat(spec.color));
    runeBand.rotation.x = Math.PI / 2; runeBand.position.y = topY - 0.16; group.add(runeBand);

    if (level >= 3) {
      const ring = new THREE.Mesh(this.geo('tw_lv3', () => new THREE.TorusGeometry(1.38, 0.085, 6, 18)), this.basicMat(0xffe066));
      ring.rotation.x = Math.PI / 2; ring.position.y = topY + 0.18; group.add(ring);
    }

    const head = new THREE.Group();
    head.position.y = topY + 0.55;
    group.add(head);

    if (type === 'archer') {
      const woodMat = this.sharedToon(0x9c6131);
      const bow = this.addInkOutline(new THREE.Mesh(this.geo('tw_bow', () => new THREE.TorusGeometry(0.75, 0.095, 6, 12, Math.PI)), woodMat), 1.14);
      bow.rotation.x = Math.PI / 2; bow.rotation.z = -Math.PI / 2; bow.position.z = 0.2; head.add(bow);
      const stock = this.addInkEdges(new THREE.Mesh(this.geo('tw_stock', () => new THREE.BoxGeometry(0.28, 0.24, 1.35)), woodMat), 'tw_stock');
      head.add(stock);
      const bolt = new THREE.Mesh(this.geo('tw_bolt', () => new THREE.CylinderGeometry(0.055, 0.055, 1.25, 6)), glowMat);
      bolt.rotation.x = Math.PI / 2; bolt.position.set(0, 0.15, 0.35); head.add(bolt);
    } else if (type === 'mage') {
      const crystal = this.addInkOutline(new THREE.Mesh(this.geo('tw_mcrys', () => new THREE.OctahedronGeometry(0.7, 0)), glowMat), 1.09);
      crystal.position.y = 0.45; head.add(crystal);
      const orbRing = this.addInkOutline(new THREE.Mesh(this.geo('tw_mring', () => new THREE.TorusGeometry(0.96, 0.065, 6, 16)), trimMat), 1.12);
      orbRing.position.y = 0.45; head.add(orbRing);
      head.userData.spinMesh = crystal; head.userData.spinRing = orbRing;
    } else if (type === 'ballista') {
      const frame = this.addInkEdges(new THREE.Mesh(this.geo('tw_bframe', () => new THREE.BoxGeometry(0.46, 0.35, 1.92)), trimMat), 'tw_bframe');
      head.add(frame);
      const arms = this.addInkEdges(new THREE.Mesh(this.geo('tw_barms', () => new THREE.BoxGeometry(2.08, 0.18, 0.25)), this.sharedToon(0xa6662e)), 'tw_barms');
      arms.position.z = 0.55; head.add(arms);
      const spear = this.addInkOutline(new THREE.Mesh(this.geo('tw_bspear', () => new THREE.ConeGeometry(0.15, 1.78, 6)), glowMat), 1.14);
      spear.rotation.x = Math.PI / 2; spear.position.set(0, 0.22, 0.55); head.add(spear);
    } else if (type === 'frost') {
      const spire = this.addInkOutline(new THREE.Mesh(this.geo('tw_fspire', () => new THREE.ConeGeometry(0.56, 1.68, 6)), glowMat), 1.07);
      spire.position.y = 0.52; head.add(spire);
      const sGeo = this.geo('tw_fshard', () => new THREE.OctahedronGeometry(0.25, 0));
      const sMat = this.basicMat(0xc2f9ff);
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2;
        const shard = this.addInkOutline(new THREE.Mesh(sGeo, sMat), 1.15);
        shard.position.set(Math.cos(a) * 0.96, 0.45, Math.sin(a) * 0.96); head.add(shard);
      }
      head.userData.spinSelf = true;
    } else if (type === 'cannon') {
      const iron = this.sharedToon(0x353b4f);
      const barrel = this.addInkOutline(new THREE.Mesh(this.geo('tw_cbarrel', () => new THREE.CylinderGeometry(0.38, 0.48, 1.85, 10)), iron), 1.08);
      barrel.rotation.x = Math.PI / 2; barrel.position.set(0, 0.15, 0.35); head.add(barrel);
      const muzzle = this.addInkOutline(new THREE.Mesh(this.geo('tw_cmuzzle', () => new THREE.TorusGeometry(0.39, 0.085, 6, 12)), trimMat), 1.14);
      muzzle.position.set(0, 0.15, 1.24); head.add(muzzle);
    }

    // Zero-cost additive Glow Halo Sprite instead of dynamic PointLight!
    if (type === 'mage' || type === 'frost' || level >= 3) {
      const halo = this.createGlowHalo(spec.color, level >= 3 ? 3.4 : 2.6, 0.5);
      halo.position.y = topY + 1.05;
      group.add(halo);
    }

    group.userData = { head, muzzleY: topY + 0.7 };
    return group;
  }

  static createBlueprintMesh() {
    const g = new THREE.Group();
    const mat = new THREE.MeshBasicMaterial({ color: 0x34d399, wireframe: true, transparent: true, opacity: 0.85 });
    const base = new THREE.Mesh(this.geo('bp_base', () => new THREE.CylinderGeometry(1.4, 1.55, 2.2, 8)), mat);
    base.position.y = 1.1; g.add(base);

    const tileMat = new THREE.MeshBasicMaterial({ color: 0x34d399, side: THREE.DoubleSide, transparent: true, opacity: 0.8 });
    const tileOutline = new THREE.Mesh(this.geo('bp_tile', () => new THREE.RingGeometry(1.65, 1.9, 4)), tileMat);
    tileOutline.rotation.x = -Math.PI / 2; tileOutline.rotation.z = Math.PI / 4; tileOutline.position.y = 0.08;
    g.add(tileOutline);

    const rangeRing = new THREE.Mesh(
      this.geo('bp_range', () => new THREE.RingGeometry(0.96, 1.0, 36)),
      this.basicMat(0xffd966, { side: THREE.DoubleSide, transparent: true, opacity: 0.38 })
    );
    rangeRing.rotation.x = -Math.PI / 2; rangeRing.position.y = 0.09;
    g.add(rangeRing);

    g.visible = false;
    g.userData = { mat, tileMat, rangeRing };
    return g;
  }

  // ── 3D Anime Cel-Shaded Biome Props (100% Pooled Geometries & Glow Sprites, ZERO PointLights!) ──
  static createPropMesh(prop) {
    const g = new THREE.Group();
    const s = prop.scale || 1;
    const k = prop.kind;

    if (k === 'pine_tree' || k === 'snow_pine') {
      const isSnow = k === 'snow_pine';
      const trunk = this.addInkOutline(new THREE.Mesh(this.geo('pr_ptrunk', () => new THREE.CylinderGeometry(0.28, 0.42, 1.8, 7)), this.sharedToon(0x6b452c)), 1.08);
      trunk.position.y = 0.9; trunk.castShadow = true; g.add(trunk);
      const colors = isSnow ? [0x3d738c, 0x66a3c2, 0xe8f9ff] : [0x246331, 0x338740, 0x52b856];
      const sizes = [[1.58, 2.2, 2.1], [1.22, 1.9, 3.25], [0.84, 1.55, 4.2]];
      sizes.forEach(([r, h, y], i) => {
        const cone = this.addInkOutline(new THREE.Mesh(this.geo(`pr_pcone_${i}`, () => new THREE.ConeGeometry(r, h, 7)), this.sharedToon(colors[i])), 1.055);
        cone.position.y = y; cone.castShadow = true; g.add(cone);
      });
    } else if (k === 'ancient_oak') {
      const trunk = this.addInkOutline(new THREE.Mesh(this.geo('pr_otrunk', () => new THREE.CylinderGeometry(0.42, 0.65, 2.4, 7)), this.sharedToon(0x5c3a24)), 1.07);
      trunk.position.y = 1.2; trunk.castShadow = true; g.add(trunk);
      const leafMat = this.sharedToon(0x3d8a3c), leafHi = this.sharedToon(0x5eb84d);
      const pts = [[0, 3.25, 0, 1.48, true], [-0.95, 2.65, 0.5, 1.08, false], [0.92, 2.72, -0.45, 1.06, false]];
      const sphereGeo = this.geo('pr_oleaf', () => new THREE.DodecahedronGeometry(1.0, 0));
      for (const [x, y, z, r, hi] of pts) {
        const leaf = this.addInkOutline(new THREE.Mesh(sphereGeo, hi ? leafHi : leafMat), 1.055);
        leaf.scale.setScalar(r); leaf.position.set(x, y, z); leaf.castShadow = true; g.add(leaf);
      }
    } else if (k === 'ruin_arch' || k === 'ruin_pillar') {
      const st = this.getTowerStoneMat(0xb8b5c9);
      const flameMat = this.basicMat(0xffc857);
      if (k === 'ruin_arch') {
        const pGeo = this.geo('pr_archp', () => new THREE.BoxGeometry(0.76, 3.6, 0.76));
        for (const sx of [-1.2, 1.2]) {
          const p = this.addInkEdges(new THREE.Mesh(pGeo, st), 'pr_archp');
          p.position.set(sx, 1.8, 0); p.castShadow = true; g.add(p);
        }
        const beam = this.addInkEdges(new THREE.Mesh(this.geo('pr_archb', () => new THREE.BoxGeometry(3.45, 0.74, 0.92)), st), 'pr_archb');
        beam.position.set(0, 3.8, 0); beam.castShadow = true; g.add(beam);
        const flame = this.addInkOutline(new THREE.Mesh(this.geo('pr_flame', () => new THREE.OctahedronGeometry(0.36, 0)), flameMat), 1.15);
        flame.position.set(0, 4.48, 0); g.add(flame);
        const halo = this.createGlowHalo(0xffaa44, 3.0, 0.6);
        halo.position.set(0, 4.5, 0); g.add(halo);
        g.userData.animMesh = flame;
      } else {
        const p = this.addInkOutline(new THREE.Mesh(this.geo('pr_pill', () => new THREE.CylinderGeometry(0.55, 0.66, 2.5, 8)), st), 1.06);
        p.position.y = 1.25; p.castShadow = true; g.add(p);
        const flame = this.addInkOutline(new THREE.Mesh(this.geo('pr_flame2', () => new THREE.OctahedronGeometry(0.30, 0)), flameMat), 1.15);
        flame.position.y = 2.82; g.add(flame);
        g.userData.animMesh = flame;
      }
    } else if (k === 'moss_pond' || k === 'lava_pool' || k === 'frozen_lake') {
      const col = k === 'lava_pool' ? 0xff6b1a : k === 'frozen_lake' ? 0x8be4ff : 0x2aa8c4;
      const em  = k === 'lava_pool' ? 0xff4500 : k === 'frozen_lake' ? 0x2c6e96 : 0x0e4459;
      const disc = new THREE.Mesh(this.geo('pr_pond', () => new THREE.CylinderGeometry(1.78, 1.88, 0.14, 14)), this.sharedToon(col, em, k === 'lava_pool' ? 1.25 : 0.4));
      disc.position.y = 0.06; g.add(disc);
      const rim = new THREE.Mesh(this.geo('pr_pond_rim', () => new THREE.TorusGeometry(1.82, 0.09, 6, 16)), this.basicMat(k === 'lava_pool' ? 0xffd166 : 0xd8f8ff));
      rim.rotation.x = Math.PI / 2; rim.position.y = 0.11; g.add(rim);
      if (k === 'lava_pool') {
        const halo = this.createGlowHalo(0xff6622, 3.8, 0.45);
        halo.position.y = 0.7; g.add(halo);
      }
    } else if (k === 'volcano') {
      const cone = this.addInkOutline(new THREE.Mesh(this.geo('pr_volc', () => new THREE.CylinderGeometry(0.86, 2.12, 4.4, 9)), this.sharedToon(0x453136)), 1.045);
      cone.position.y = 2.2; cone.castShadow = true; g.add(cone);
      const lava = new THREE.Mesh(this.geo('pr_vlava', () => new THREE.CylinderGeometry(0.76, 0.66, 0.25, 9)), this.basicMat(0xff8c24));
      lava.position.y = 4.38; g.add(lava);
      const halo = this.createGlowHalo(0xff551a, 4.8, 0.65);
      halo.position.y = 4.8; g.add(halo);
      g.userData.animMesh = lava;
    } else if (k === 'basalt_spire') {
      const mat = this.sharedToon(0x3b3242);
      const cols = [[-0.55, 1.1, 0.2, 0.45, 2.2], [0.5, 0.95, -0.3, 0.4, 1.9], [0, 1.65, 0, 0.52, 3.3]];
      const cGeo = this.geo('pr_basalt', () => new THREE.CylinderGeometry(0.8, 1.0, 1.0, 6));
      for (const [x, y, z, r, h] of cols) {
        const c = this.addInkOutline(new THREE.Mesh(cGeo, mat), 1.07);
        c.scale.set(r, h, r); c.position.set(x, y, z); c.castShadow = true; g.add(c);
      }
    } else if (k === 'charred_tree') {
      const mat = this.sharedToon(0x362829);
      const tr = this.addInkOutline(new THREE.Mesh(this.geo('pr_ctrunk', () => new THREE.CylinderGeometry(0.22, 0.42, 2.8, 6)), mat), 1.09);
      tr.position.y = 1.4; g.add(tr);
      const brGeo = this.geo('pr_cbr', () => new THREE.CylinderGeometry(0.08, 0.16, 1.4, 5));
      for (const [rx, rz] of [[0.5, 0.5], [-0.45, -0.55]]) {
        const br = this.addInkOutline(new THREE.Mesh(brGeo, mat), 1.12);
        br.position.set(rz * 0.6, 2.4, rx * 0.6); br.rotation.set(rx, 0, rz); g.add(br);
      }
      const ember = new THREE.Mesh(this.geo('pr_ember', () => new THREE.SphereGeometry(0.20, 6, 6)), this.basicMat(0xff7b29));
      ember.position.y = 2.85; g.add(ember);
    } else if (k === 'ice_mountain') {
      const p1 = this.addInkOutline(new THREE.Mesh(this.geo('pr_icem1', () => new THREE.ConeGeometry(2.05, 5.4, 5)), this.sharedToon(0xa8e4ff)), 1.045);
      p1.position.y = 2.7; p1.castShadow = true; g.add(p1);
      const p2 = this.addInkOutline(new THREE.Mesh(this.geo('pr_icem2', () => new THREE.ConeGeometry(1.3, 3.4, 5)), this.sharedToon(0x4b87b8)), 1.055);
      p2.position.set(-0.9, 1.7, 0.5); p2.castShadow = true; g.add(p2);
    } else if (k === 'ice_crystal') {
      const crysMat = this.sharedToon(0x8ef0ff, 0x22b5e6, 0.7);
      const sGeo = this.geo('pr_icrys', () => new THREE.OctahedronGeometry(0.45, 0));
      const shards = [[0, 1.4, 0, 1.0, 3.1, 0, 0], [-0.55, 0.9, 0.25, 0.7, 2.0, 0.25, 0.35], [0.5, 0.85, -0.2, 0.65, 1.9, -0.2, -0.35]];
      for (const [x, y, z, sr, sh, rx, rz] of shards) {
        const m = this.addInkOutline(new THREE.Mesh(sGeo, crysMat), 1.08);
        m.scale.set(sr, sh, sr); m.position.set(x, y, z); m.rotation.set(rx, 0, rz); g.add(m);
      }
      const halo = this.createGlowHalo(0x52e0ff, 3.2, 0.5);
      halo.position.y = 2.0; g.add(halo);
    }

    g.scale.setScalar(s);
    g.rotation.y = prop.rot || 0;
    return g;
  }

  // ── 3D Anime Cel-Shaded Enemies (Shared Geometries + Disposable per-Enemy HitFlash Mat) ──
  static createEnemyMesh(spec) {
    const g = new THREE.Group();
    const s = spec.scale || 1;
    // Only bodyMat is unique per enemy (for independent white hit-flash), disposed on death!
    const bodyMat = this.toonMat({ color: spec.color });
    const accMat  = this.sharedToon(spec.accent, spec.accent, 0.45);
    const eyeHex  = spec.id === 'skeleton' ? 0xff3b3b : (spec.id === 'necromancer' || spec.id === 'lich_king') ? 0x6effb3 : 0xffe855;
    const eyeMat  = this.basicMat(eyeHex);

    if (spec.id === 'dragon') {
      const torso = this.addInkOutline(new THREE.Mesh(this.geo('en_dtorso', () => new THREE.SphereGeometry(0.95, 8, 8)), bodyMat), 1.06);
      torso.scale.set(0.95, 0.8, 1.45); torso.position.y = 1.2; torso.castShadow = true; g.add(torso);
      const head = this.addInkOutline(new THREE.Mesh(this.geo('en_dhead', () => new THREE.ConeGeometry(0.55, 1.25, 7)), bodyMat), 1.08);
      head.rotation.x = Math.PI / 2; head.position.set(0, 1.45, 1.45); g.add(head);
      const wings = [];
      const wGeo = this.geo('en_dwing', () => new THREE.BoxGeometry(2.3, 0.08, 1.15));
      for (const side of [-1, 1]) {
        const wPivot = new THREE.Group();
        wPivot.position.set(side * 0.7, 1.4, 0.1);
        const wing = this.addInkEdges(new THREE.Mesh(wGeo, accMat), 'en_dwing');
        wing.position.x = side * 1.15; wPivot.add(wing); g.add(wPivot);
        wings.push({ pivot: wPivot, side });
      }
      g.userData.wings = wings;
    } else if (spec.id === 'obsidian_golem' || spec.id === 'obsidian_shard') {
      const rock = this.addInkOutline(new THREE.Mesh(this.geo('en_golem', () => new THREE.DodecahedronGeometry(0.88, 0)), bodyMat), 1.07);
      rock.position.y = 1.05; rock.castShadow = true; g.add(rock);
      const core = new THREE.Mesh(this.geo('en_gcore', () => new THREE.OctahedronGeometry(0.45, 0)), accMat);
      core.position.set(0, 1.05, 0.55); g.add(core);
    } else {
      const isRobe = spec.id === 'wraith' || spec.id === 'necromancer' || spec.id === 'lich_king';
      const torsoGeo = isRobe
        ? this.geo('en_robe', () => new THREE.ConeGeometry(0.68, 1.7, 7))
        : this.geo('en_body', () => new THREE.CylinderGeometry(0.5, 0.62, 1.35, 7));
      const torso = this.addInkOutline(new THREE.Mesh(torsoGeo, bodyMat), 1.07);
      torso.position.y = 0.85; torso.castShadow = true; g.add(torso);

      const head = this.addInkOutline(new THREE.Mesh(this.geo('en_head', () => new THREE.SphereGeometry(0.44, 8, 8)), bodyMat), 1.09);
      head.position.y = 1.82; head.castShadow = true; g.add(head);

      const eyeGeo = this.geo('en_eye', () => new THREE.SphereGeometry(0.09, 5, 5));
      for (const ex of [-0.16, 0.16]) {
        const eye = new THREE.Mesh(eyeGeo, eyeMat);
        eye.position.set(ex, 1.86, 0.39); g.add(eye);
      }

      if (spec.id === 'armored_knight') {
        const shield = this.addInkEdges(new THREE.Mesh(this.geo('en_shield', () => new THREE.BoxGeometry(0.14, 0.95, 0.72)), accMat), 'en_shield');
        shield.position.set(0.62, 1.0, 0.2); g.add(shield);
      }
      if (spec.id === 'lich_king') {
        const crown = new THREE.Mesh(this.geo('en_crown', () => new THREE.TorusGeometry(0.42, 0.08, 6, 10)), this.basicMat(0xffd966));
        crown.rotation.x = Math.PI / 2; crown.position.y = 2.25; g.add(crown);
        const shieldSphere = new THREE.Mesh(
          this.geo('en_ashield', () => new THREE.SphereGeometry(1.45, 10, 10)),
          this.basicMat(0x67e8f9, { wireframe: true, transparent: true, opacity: 0.55 })
        );
        shieldSphere.position.y = 1.25; shieldSphere.visible = false;
        g.add(shieldSphere);
        g.userData.shieldSphere = shieldSphere;
      }
      if (spec.id === 'necromancer') {
        const orb = new THREE.Mesh(this.geo('en_norb', () => new THREE.OctahedronGeometry(0.24, 0)), accMat);
        orb.position.set(0.65, 1.75, 0.35); g.add(orb);
      }
    }

    g.scale.setScalar(s);
    g.userData.bodyMat = bodyMat;
    g.userData.baseColor = spec.color;
    return g;
  }
};
