// Tower Siege 3D — v4.2 Anime Cel-Shading Engine, Hand-Painted Textures & 360° Biome Skydomes
window.TS3D = window.TS3D || {};

TS3D.WorldBuilder = class WorldBuilder {
  // Crisp 4-band Anime Cel-Shading Ramp (NearestFilter => sharp stepped anime lighting!)
  static getToonGradient() {
    if (this._toonGrad) return this._toonGrad;
    const levels = [78, 138, 206, 255];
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

  // Deep ink-indigo outline material (classic anime contour)
  static getOutlineMat(colorHex = 0x0b0a16) {
    this._outlineCache = this._outlineCache || {};
    if (!this._outlineCache[colorHex]) {
      this._outlineCache[colorHex] = new THREE.MeshBasicMaterial({
        color: colorHex,
        side: THREE.BackSide,
      });
    }
    return this._outlineCache[colorHex];
  }

  // Add crisp inverted-hull anime ink silhouette to a mesh
  static addInkOutline(mesh, scale = 1.055, colorHex = 0x0b0a16) {
    const hull = new THREE.Mesh(mesh.geometry, this.getOutlineMat(colorHex));
    hull.scale.setScalar(scale);
    mesh.add(hull);
    return mesh;
  }

  // Add sharp comic/anime edge lines on architectural/mechanical boxes
  static addInkEdges(mesh, threshold = 24, colorHex = 0x0c0b18) {
    const edges = new THREE.EdgesGeometry(mesh.geometry, threshold);
    const line = new THREE.LineSegments(edges, new THREE.LineBasicMaterial({ color: colorHex }));
    mesh.add(line);
    return mesh;
  }

  // ── 360° Painted Anime Skydome per Biome (2048x1024 Equirectangular Canvas) ──
  static createSkyDome(biomeId) {
    const cv = document.createElement('canvas');
    cv.width = 2048; cv.height = 1024;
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
      // Ruínas Eternas: Makoto Shinkai / Dark Fantasy Anime Twilight
      skyGrad.addColorStop(0.00, '#080b21');
      skyGrad.addColorStop(0.30, '#151d47');
      skyGrad.addColorStop(0.58, '#2d326e');
      skyGrad.addColorStop(0.82, '#69447a');
      skyGrad.addColorStop(1.00, '#cf7d72');
    }
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, W, H);

    // Lower hemisphere solid match
    ctx.fillStyle = biomeId === 'volcanic' ? '#240b0d' : biomeId === 'glacial' ? '#132a42' : '#141930';
    ctx.fillRect(0, H * 0.60, W, H * 0.40);

    // Deterministic RNG for sky stars & clouds
    let seed = biomeId === 'volcanic' ? 771 : biomeId === 'glacial' ? 993 : 421;
    const rng = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };

    // 1. Anime 4-point Twinkling Stars (upper dome)
    const starCount = biomeId === 'volcanic' ? 110 : 280;
    for (let i = 0; i < starCount; i++) {
      const sx = rng() * W;
      const sy = rng() * H * 0.44;
      const r = 1.0 + rng() * 2.5;
      ctx.fillStyle = biomeId === 'volcanic' ? '#ffcf99' : (i % 4 === 0 ? '#a8ecff' : '#fff8e3');
      ctx.globalAlpha = 0.45 + rng() * 0.55;
      ctx.beginPath(); ctx.arc(sx, sy, r, 0, Math.PI * 2); ctx.fill();
      if (r > 2.6) {
        // 4-point anime sparkle cross
        ctx.fillRect(sx - r * 3.2, sy - 0.8, r * 6.4, 1.6);
        ctx.fillRect(sx - 0.8, sy - r * 3.2, 1.6, r * 6.4);
      }
    }
    ctx.globalAlpha = 1;

    // 2. Biome Celestial Centerpiece
    if (biomeId === 'ruins') {
      // Giant Glowing Anime Full Moon + Halo Rings
      const mx = W * 0.24, my = H * 0.26, mr = 78;
      const halo = ctx.createRadialGradient(mx, my, mr * 0.6, mx, my, mr * 3.6);
      halo.addColorStop(0, 'rgba(255, 244, 212, 0.55)');
      halo.addColorStop(0.4, 'rgba(186, 168, 255, 0.18)');
      halo.addColorStop(1, 'rgba(20, 24, 60, 0)');
      ctx.fillStyle = halo;
      ctx.beginPath(); ctx.arc(mx, my, mr * 3.6, 0, Math.PI * 2); ctx.fill();

      ctx.fillStyle = '#fff8e6';
      ctx.beginPath(); ctx.arc(mx, my, mr, 0, Math.PI * 2); ctx.fill();
      // Stylized anime moon craters
      ctx.fillStyle = 'rgba(195, 185, 218, 0.35)';
      ctx.beginPath(); ctx.arc(mx - 22, my - 14, 20, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(mx + 26, my + 18, 26, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(mx + 8, my - 30, 12, 0, Math.PI * 2); ctx.fill();
      // Crisp bright moon rim
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.arc(mx, my, mr, 0, Math.PI * 2); ctx.stroke();
    } else if (biomeId === 'volcanic') {
      // Dramatic Anime Blood Eclipse (Black Sun + Fiery Corona)
      const ex = W * 0.28, ey = H * 0.28, er = 72;
      const cor = ctx.createRadialGradient(ex, ey, er * 0.85, ex, ey, er * 4.0);
      cor.addColorStop(0, 'rgba(255, 215, 100, 0.95)');
      cor.addColorStop(0.22, 'rgba(255, 90, 25, 0.65)');
      cor.addColorStop(0.55, 'rgba(180, 25, 25, 0.22)');
      cor.addColorStop(1, 'rgba(40, 8, 12, 0)');
      ctx.fillStyle = cor;
      ctx.beginPath(); ctx.arc(ex, ey, er * 4.0, 0, Math.PI * 2); ctx.fill();

      // Blazing corona ring
      ctx.strokeStyle = '#ffd066'; ctx.lineWidth = 10;
      ctx.beginPath(); ctx.arc(ex, ey, er + 4, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = '#140408';
      ctx.beginPath(); ctx.arc(ex, ey, er, 0, Math.PI * 2); ctx.fill();
    } else if (biomeId === 'glacial') {
      // Sweeping Luminous Anime Aurora Borealis Ribbons + Crescent Moon
      for (let band = 0; band < 3; band++) {
        const baseY = H * (0.16 + band * 0.085);
        ctx.save();
        for (let x = 0; x < W; x += 14) {
          const wave = Math.sin(x * 0.0055 + band * 2.1) * 42 + Math.cos(x * 0.011 - band) * 22;
          const hBand = 85 + Math.sin(x * 0.008 + band) * 35;
          const g = ctx.createLinearGradient(0, baseY + wave - hBand, 0, baseY + wave + 35);
          if (band === 0) {
            g.addColorStop(0, 'rgba(168, 85, 247, 0)');
            g.addColorStop(0.45, 'rgba(192, 132, 252, 0.34)');
            g.addColorStop(0.85, 'rgba(52, 211, 153, 0.50)');
            g.addColorStop(1, 'rgba(52, 211, 153, 0)');
          } else {
            g.addColorStop(0, 'rgba(56, 217, 245, 0)');
            g.addColorStop(0.5, 'rgba(56, 217, 245, 0.42)');
            g.addColorStop(0.85, 'rgba(110, 255, 200, 0.55)');
            g.addColorStop(1, 'rgba(56, 217, 245, 0)');
          }
          ctx.fillStyle = g;
          ctx.fillRect(x, baseY + wave - hBand, 18, hBand + 35);
        }
        ctx.restore();
      }
      // Crisp Crescent Ice Moon
      const cx = W * 0.72, cy = H * 0.22, cr = 56;
      ctx.fillStyle = '#e8fbff';
      ctx.beginPath(); ctx.arc(cx, cy, cr, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#091836';
      ctx.beginPath(); ctx.arc(cx + 22, cy - 10, cr * 0.92, 0, Math.PI * 2); ctx.fill();
    }

    // 3. Painterly Cel-Shaded Anime Clouds with Bright Rim Lighting
    const drawAnimeCloud = (cx, cy, sc, bodyCol, shadowCol, rimCol) => {
      const puffs = [
        [-65, 10, 38], [-25, -14, 52], [28, -10, 48], [72, 12, 34], [0, 14, 46]
      ];
      // Bright anime rim highlight behind puffs
      ctx.fillStyle = rimCol;
      for (const [dx, dy, r] of puffs) {
        ctx.beginPath(); ctx.arc(cx + dx * sc, cy + (dy - 6) * sc, r * sc * 1.04, 0, Math.PI * 2); ctx.fill();
      }
      // Main cloud body
      ctx.fillStyle = bodyCol;
      for (const [dx, dy, r] of puffs) {
        ctx.beginPath(); ctx.arc(cx + dx * sc, cy + dy * sc, r * sc, 0, Math.PI * 2); ctx.fill();
      }
      // Stepped anime underside shadow
      ctx.fillStyle = shadowCol;
      ctx.beginPath();
      ctx.ellipse(cx, cy + 20 * sc, 92 * sc, 20 * sc, 0, 0, Math.PI * 2);
      ctx.fill();
    };

    const cloudPal = biomeId === 'volcanic'
      ? ['#472128', '#260d14', '#ff7b3b']
      : biomeId === 'glacial'
        ? ['#bfeaff', '#5c8cb5', '#ffffff']
        : ['#786399', '#362d59', '#ffc7a8'];

    for (let i = 0; i < 16; i++) {
      const cx = (i / 16) * W + (rng() - 0.5) * 90;
      const cy = H * (0.34 + rng() * 0.14);
      const sc = 0.75 + rng() * 0.85;
      drawAnimeCloud(cx, cy, sc, cloudPal[0], cloudPal[1], cloudPal[2]);
    }

    // 4. Distant Anime Mountain / Spire Silhouettes around the full 360° Horizon
    const mColFar  = biomeId === 'volcanic' ? '#3d1317' : biomeId === 'glacial' ? '#2c5b82' : '#24254d';
    const mColNear = biomeId === 'volcanic' ? '#1f080b' : biomeId === 'glacial' ? '#183754' : '#131630';
    const mRim     = biomeId === 'volcanic' ? '#ff6a2b' : biomeId === 'glacial' ? '#9be8ff' : '#9c7eb8';

    for (let layer = 0; layer < 2; layer++) {
      const baseLine = H * (layer === 0 ? 0.57 : 0.60);
      ctx.beginPath();
      ctx.moveTo(0, H);
      ctx.lineTo(0, baseLine);
      const steps = layer === 0 ? 28 : 20;
      for (let i = 1; i <= steps; i++) {
        const x = (i / steps) * W;
        const peak = baseLine - (layer === 0 ? 45 + rng() * 88 : 28 + rng() * 62);
        ctx.lineTo(x - (W / steps) * 0.5, peak);
        ctx.lineTo(x, baseLine - rng() * 20);
      }
      ctx.lineTo(W, H);
      ctx.closePath();
      ctx.fillStyle = layer === 0 ? mColFar : mColNear;
      ctx.fill();
      if (layer === 0) {
        ctx.strokeStyle = mRim;
        ctx.lineWidth = 3;
        ctx.globalAlpha = 0.55;
        ctx.stroke();
        ctx.globalAlpha = 1;
      }
    }

    const tex = new THREE.CanvasTexture(cv);
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(142, 32, 20),
      new THREE.MeshBasicMaterial({ map: tex, side: THREE.BackSide, fog: false, depthWrite: false })
    );
    return dome;
  }

  // ── 512x512 Hand-Painted Anime Ground Texture ──
  static makeGroundTexture(biome) {
    const cv = document.createElement('canvas');
    cv.width = 512; cv.height = 512;
    const ctx = cv.getContext('2d');
    const id = biome.id;

    // Base cel-painted tone
    ctx.fillStyle = biome.groundC1;
    ctx.fillRect(0, 0, 512, 512);

    // Painterly organic anime patches (soft stepped tones)
    for (let i = 0; i < 90; i++) {
      const x = Math.random() * 512, y = Math.random() * 512;
      const rx = 24 + Math.random() * 55, ry = 18 + Math.random() * 42;
      ctx.fillStyle = i % 3 === 0 ? biome.groundC2 : biome.groundMoss;
      ctx.globalAlpha = i % 3 === 0 ? 0.36 : 0.26;
      ctx.beginPath();
      ctx.ellipse(x, y, rx, ry, Math.random() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    if (id === 'ruins') {
      // Stylized anime grass blade clusters + glowing little wild flowers
      for (let i = 0; i < 220; i++) {
        const x = Math.random() * 512, y = Math.random() * 512;
        ctx.strokeStyle = i % 2 === 0 ? '#78cf5b' : '#1b3d22';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(x, y); ctx.lineTo(x - 6, y - 14);
        ctx.moveTo(x + 3, y); ctx.lineTo(x + 9, y - 12);
        ctx.stroke();
      }
      for (let i = 0; i < 26; i++) {
        const x = Math.random() * 512, y = Math.random() * 512;
        ctx.fillStyle = i % 2 === 0 ? '#ffe57f' : '#d8b4fe';
        ctx.beginPath(); ctx.arc(x, y, 4.5, 0, Math.PI * 2); ctx.fill();
      }
    } else if (id === 'volcanic') {
      // Jagged anime obsidian cracks with glowing magma veins
      ctx.strokeStyle = '#ff6a1f';
      ctx.lineWidth = 4;
      for (let i = 0; i < 18; i++) {
        let x = Math.random() * 512, y = Math.random() * 512;
        ctx.beginPath(); ctx.moveTo(x, y);
        for (let s = 0; s < 4; s++) {
          x += (Math.random() - 0.5) * 75;
          y += (Math.random() - 0.5) * 75;
          ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
      ctx.strokeStyle = '#ffd166';
      ctx.lineWidth = 1.6;
      for (let i = 0; i < 10; i++) {
        const x = Math.random() * 512, y = Math.random() * 512;
        ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 28, y + 18); ctx.stroke();
      }
    } else if (id === 'glacial') {
      // Crisp anime snowdrifts & ice sparkles
      ctx.strokeStyle = 'rgba(255,255,255,0.45)';
      ctx.lineWidth = 5;
      for (let i = 0; i < 45; i++) {
        const x = Math.random() * 512, y = Math.random() * 512;
        ctx.beginPath();
        ctx.arc(x, y, 20 + Math.random() * 30, 0.2, 1.5);
        ctx.stroke();
      }
      ctx.fillStyle = '#ffffff';
      for (let i = 0; i < 50; i++) {
        const x = Math.random() * 512, y = Math.random() * 512;
        ctx.fillRect(x - 4, y - 1, 8, 2);
        ctx.fillRect(x - 1, y - 4, 2, 8);
      }
    }

    // Subtle anime tactical tile corner markers (replaces ugly bright grid lines)
    ctx.strokeStyle = 'rgba(15, 18, 30, 0.32)';
    ctx.lineWidth = 5;
    ctx.strokeRect(3, 3, 506, 506);

    const tex = new THREE.CanvasTexture(cv);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(TS3D.CONFIG.GRID_W, TS3D.CONFIG.GRID_H);
    return tex;
  }

  // ── 512x512 Hand-Painted Anime Cobblestone Road Texture ──
  static makeRoadTexture(biome) {
    const cv = document.createElement('canvas');
    cv.width = 512; cv.height = 512;
    const ctx = cv.getContext('2d');
    ctx.fillStyle = '#181624'; // Deep ink mortar
    ctx.fillRect(0, 0, 512, 512);

    const rows = 4, cols = 4;
    const w = 512 / cols, h = 512 / rows;
    for (let r = 0; r < rows; r++) {
      const off = (r % 2) * (w * 0.5);
      for (let c = -1; c <= cols; c++) {
        const x = c * w + off + 7, y = r * h + 7, bw = w - 14, bh = h - 14;
        // Main cel stone fill
        ctx.fillStyle = (r + c) % 2 === 0 ? biome.roadC1 : biome.roadC2;
        ctx.fillRect(x, y, bw, bh);
        // Crisp anime top-left highlight band
        ctx.fillStyle = 'rgba(255, 252, 240, 0.22)';
        ctx.fillRect(x, y, bw, 12);
        ctx.fillRect(x, y, 10, bh);
        // Stepped bottom-right anime shadow
        ctx.fillStyle = 'rgba(12, 10, 24, 0.32)';
        ctx.fillRect(x, y + bh - 12, bw, 12);
        // Dark ink stone border
        ctx.strokeStyle = '#141221';
        ctx.lineWidth = 4;
        ctx.strokeRect(x, y, bw, bh);
      }
    }
    // Biome crevice accents (moss / embers / frost)
    ctx.fillStyle = biome.id === 'volcanic' ? 'rgba(255, 110, 35, 0.45)' : biome.id === 'glacial' ? 'rgba(180, 240, 255, 0.45)' : 'rgba(95, 185, 85, 0.38)';
    for (let i = 0; i < 36; i++) {
      ctx.beginPath(); ctx.arc(Math.random() * 512, Math.random() * 512, 4 + Math.random() * 9, 0, Math.PI * 2); ctx.fill();
    }

    const tex = new THREE.CanvasTexture(cv);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    return tex;
  }

  // ── 512x512 Biome-Tinted Anime Fortress Wall Texture ──
  static makeBrickTexture(biome) {
    const cv = document.createElement('canvas');
    cv.width = 512; cv.height = 512;
    const ctx = cv.getContext('2d');
    ctx.fillStyle = '#0f0e1a';
    ctx.fillRect(0, 0, 512, 512);

    const b1 = biome.wallBase || '#333b59';
    const b2 = biome.wallAlt || '#262d47';
    const bHi = biome.wallAccent || '#48547a';

    for (let r = 0; r < 8; r++) {
      const off = (r % 2) * 64;
      for (let c = -1; c < 5; c++) {
        const x = c * 128 + off + 5, y = r * 64 + 5, bw = 118, bh = 54;
        ctx.fillStyle = (r + c) % 3 === 0 ? bHi : ((r + c) % 2 === 0 ? b1 : b2);
        ctx.fillRect(x, y, bw, bh);
        // Anime top bevel highlight
        ctx.fillStyle = 'rgba(255,255,255,0.14)';
        ctx.fillRect(x, y, bw, 7);
        // Stepped bottom shadow
        ctx.fillStyle = 'rgba(8, 8, 18, 0.36)';
        ctx.fillRect(x, y + bh - 8, bw, 8);
        // Subtle anime ink diagonal crack on some bricks
        if ((r * 7 + c * 3) % 5 === 0) {
          ctx.strokeStyle = '#0e0d1a';
          ctx.lineWidth = 2.5;
          ctx.beginPath(); ctx.moveTo(x + 28, y + 6); ctx.lineTo(x + 42, y + 26); ctx.lineTo(x + 36, y + 44); ctx.stroke();
        }
      }
    }
    const tex = new THREE.CanvasTexture(cv);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(9, 1.5);
    return tex;
  }

  // ── 256x256 Stylized Anime Carved Tower Pedestal Stone Texture ──
  static makeTowerStoneTexture() {
    if (this._towerTex) return this._towerTex;
    const cv = document.createElement('canvas');
    cv.width = 256; cv.height = 256;
    const ctx = cv.getContext('2d');
    ctx.fillStyle = '#626378';
    ctx.fillRect(0, 0, 256, 256);

    for (let r = 0; r < 4; r++) {
      const y = r * 64;
      ctx.fillStyle = r % 2 === 0 ? '#74768f' : '#58596e';
      ctx.fillRect(0, y + 3, 256, 58);
      ctx.fillStyle = 'rgba(255,255,255,0.14)';
      ctx.fillRect(0, y + 3, 256, 7);
      ctx.strokeStyle = '#151424';
      ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(256, y); ctx.stroke();
      for (let c = 0; c < 4; c++) {
        const vx = c * 64 + (r % 2) * 32;
        ctx.beginPath(); ctx.moveTo(vx, y); ctx.lineTo(vx, y + 64); ctx.stroke();
      }
    }
    const tex = new THREE.CanvasTexture(cv);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    this._towerTex = tex;
    return tex;
  }

  // ── 64x64 Soft Glowing Anime Sparkle / Firefly / Snowflake Particle Sprite ──
  static makeParticleTexture(biomeId) {
    const cv = document.createElement('canvas');
    cv.width = 64; cv.height = 64;
    const ctx = cv.getContext('2d');
    const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
    g.addColorStop(0.0, 'rgba(255, 255, 255, 1.0)');
    g.addColorStop(0.3, 'rgba(255, 255, 255, 0.85)');
    g.addColorStop(0.7, 'rgba(255, 255, 255, 0.22)');
    g.addColorStop(1.0, 'rgba(255, 255, 255, 0.0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);

    if (biomeId === 'glacial' || biomeId === 'ruins') {
      // Crisp 4-point anime star sparkle inside glow
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(32, 6); ctx.lineTo(36, 28); ctx.lineTo(58, 32); ctx.lineTo(36, 36);
      ctx.lineTo(32, 58); ctx.lineTo(28, 36); ctx.lineTo(6, 32); ctx.lineTo(28, 28);
      ctx.closePath();
      ctx.fill();
    }
    return new THREE.CanvasTexture(cv);
  }

  // ── DOOM-Anime Cel-Shaded First-Person Runic Crossbow ──
  static createFPSWeapon() {
    const root = new THREE.Group();
    const darkMetal = this.toonMat({ color: 0x2f354d });
    const goldTrim  = this.toonMat({ color: 0xf2c94c, emissive: 0x452f00, emissiveIntensity: 0.35 });
    const coreGlow  = new THREE.MeshBasicMaterial({ color: 0xffd24d });
    const energyArc = new THREE.MeshBasicMaterial({ color: 0xff7b29, transparent: true, opacity: 0.75 });

    const body = this.addInkEdges(new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.14, 0.68), darkMetal));
    body.position.set(0, -0.02, -0.18);
    root.add(body);

    for (const sx of [-0.095, 0.095]) {
      const rail = this.addInkEdges(new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.062, 0.62), goldTrim));
      rail.position.set(sx, 0.01, -0.22);
      root.add(rail);
    }

    for (const sx of [-1, 1]) {
      const limb = this.addInkEdges(new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.038, 0.058), darkMetal));
      limb.position.set(sx * 0.17, 0.02, -0.44);
      limb.rotation.y = sx * -0.35;
      root.add(limb);

      const tip = this.addInkOutline(new THREE.Mesh(new THREE.OctahedronGeometry(0.036, 0), coreGlow), 1.18);
      tip.position.set(sx * 0.28, 0.02, -0.48);
      root.add(tip);
    }

    // Glowing anime bowstring energy beam connecting tips
    const stringMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.56, 6), energyArc);
    stringMesh.rotation.z = Math.PI / 2;
    stringMesh.position.set(0, 0.02, -0.48);
    root.add(stringMesh);

    const crystal = this.addInkOutline(new THREE.Mesh(new THREE.OctahedronGeometry(0.06, 0), coreGlow), 1.15);
    crystal.position.set(0, 0.105, -0.26);
    root.add(crystal);

    const flashLight = new THREE.PointLight(0xff9933, 0, 14);
    flashLight.position.set(0, 0.04, -0.62);
    root.add(flashLight);

    const flashMesh = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.12, 0),
      new THREE.MeshBasicMaterial({ color: 0xfff3b0, transparent: true, opacity: 0 })
    );
    flashMesh.position.set(0, 0.03, -0.58);
    root.add(flashMesh);

    root.position.set(0.32, -0.28, -0.48);
    root.userData = { crystal, flashLight, flashMesh, basePos: root.position.clone() };
    return root;
  }

  // ── 3D Anime Cel-Shaded Tower Mesh (with Ink Contours & Carved Stone Texture) ──
  static createTowerMesh(type, level = 1) {
    const group = new THREE.Group();
    const spec = TS3D.CONFIG.TOWERS[type];

    const stoneMat = this.toonMat({ map: this.makeTowerStoneTexture(), color: 0xd0d4e6 });
    const trimMat  = this.toonMat({
      color: level >= 2 ? 0xf5c842 : 0x3b4261,
      emissive: level >= 2 ? 0x4a3400 : 0x000000,
      emissiveIntensity: level >= 2 ? 0.35 : 0,
    });
    const glowMat  = this.toonMat({
      color: spec.color, emissive: spec.color, emissiveIntensity: 0.65 + level * 0.18,
    });

    const base = this.addInkOutline(new THREE.Mesh(new THREE.CylinderGeometry(1.35, 1.58, 0.9, 8), stoneMat), 1.045);
    base.position.y = 0.45;
    base.castShadow = true; base.receiveShadow = true;
    group.add(base);

    const shaftH = 1.1 + level * 0.35;
    const shaft = this.addInkOutline(new THREE.Mesh(new THREE.CylinderGeometry(0.96, 1.18, shaftH, 8), stoneMat), 1.05);
    shaft.position.y = 0.9 + shaftH / 2;
    shaft.castShadow = true; shaft.receiveShadow = true;
    group.add(shaft);

    const topY = 0.9 + shaftH;
    const collar = this.addInkOutline(new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.06, 0.3, 8), trimMat), 1.05);
    collar.position.y = topY;
    group.add(collar);

    // Glowing anime rune ring around tower neck
    const runeBand = new THREE.Mesh(
      new THREE.TorusGeometry(1.12, 0.055, 6, 16),
      new THREE.MeshBasicMaterial({ color: spec.color })
    );
    runeBand.rotation.x = Math.PI / 2;
    runeBand.position.y = topY - 0.16;
    group.add(runeBand);

    if (level >= 3) {
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(1.38, 0.085, 8, 24),
        new THREE.MeshBasicMaterial({ color: 0xffe066 })
      );
      ring.rotation.x = Math.PI / 2;
      ring.position.y = topY + 0.18;
      group.add(ring);
    }

    const head = new THREE.Group();
    head.position.y = topY + 0.55;
    group.add(head);

    if (type === 'archer') {
      const woodMat = this.toonMat({ color: 0x9c6131 });
      const bow = this.addInkOutline(new THREE.Mesh(new THREE.TorusGeometry(0.75, 0.095, 6, 14, Math.PI), woodMat), 1.14);
      bow.rotation.x = Math.PI / 2; bow.rotation.z = -Math.PI / 2; bow.position.z = 0.2;
      head.add(bow);
      const stock = this.addInkEdges(new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.24, 1.35), woodMat));
      head.add(stock);
      const bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 1.25, 6), glowMat);
      bolt.rotation.x = Math.PI / 2; bolt.position.set(0, 0.15, 0.35);
      head.add(bolt);
    } else if (type === 'mage') {
      const crystal = this.addInkOutline(new THREE.Mesh(new THREE.OctahedronGeometry(0.7, 0), glowMat), 1.09);
      crystal.position.y = 0.45;
      head.add(crystal);
      const orbRing = this.addInkOutline(new THREE.Mesh(new THREE.TorusGeometry(0.96, 0.065, 6, 20), trimMat), 1.12);
      orbRing.position.y = 0.45;
      head.add(orbRing);
      head.userData.spinMesh = crystal;
      head.userData.spinRing = orbRing;
    } else if (type === 'ballista') {
      const frame = this.addInkEdges(new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.35, 1.92), trimMat));
      head.add(frame);
      const arms = this.addInkEdges(new THREE.Mesh(new THREE.BoxGeometry(2.08, 0.18, 0.25), this.toonMat({ color: 0xa6662e })));
      arms.position.z = 0.55;
      head.add(arms);
      const spear = this.addInkOutline(new THREE.Mesh(new THREE.ConeGeometry(0.15, 1.78, 6), glowMat), 1.14);
      spear.rotation.x = Math.PI / 2; spear.position.set(0, 0.22, 0.55);
      head.add(spear);
    } else if (type === 'frost') {
      const spire = this.addInkOutline(new THREE.Mesh(new THREE.ConeGeometry(0.56, 1.68, 6), glowMat), 1.07);
      spire.position.y = 0.52;
      head.add(spire);
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2;
        const shard = this.addInkOutline(new THREE.Mesh(new THREE.OctahedronGeometry(0.25, 0), new THREE.MeshBasicMaterial({ color: 0xc2f9ff })), 1.15);
        shard.position.set(Math.cos(a) * 0.96, 0.45, Math.sin(a) * 0.96);
        head.add(shard);
      }
      head.userData.spinSelf = true;
    } else if (type === 'cannon') {
      const iron = this.toonMat({ color: 0x353b4f });
      const barrel = this.addInkOutline(new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.48, 1.85, 12), iron), 1.08);
      barrel.rotation.x = Math.PI / 2; barrel.position.set(0, 0.15, 0.35);
      head.add(barrel);
      const muzzle = this.addInkOutline(new THREE.Mesh(new THREE.TorusGeometry(0.39, 0.085, 8, 14), trimMat), 1.14);
      muzzle.position.set(0, 0.15, 1.24);
      head.add(muzzle);
    }

    if (type === 'mage' || type === 'frost' || level >= 3) {
      const pl = new THREE.PointLight(spec.color, 1.2, 13);
      pl.position.y = topY + 1.1;
      group.add(pl);
    }

    group.userData = { head, muzzleY: topY + 0.7 };
    return group;
  }

  // Build 3D Hologram Preview for placement
  static createBlueprintMesh() {
    const g = new THREE.Group();
    const mat = new THREE.MeshBasicMaterial({ color: 0x34d399, wireframe: true, transparent: true, opacity: 0.85 });
    const base = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.55, 2.2, 8), mat);
    base.position.y = 1.1;
    g.add(base);

    const tileOutline = new THREE.Mesh(
      new THREE.RingGeometry(1.65, 1.9, 4),
      new THREE.MeshBasicMaterial({ color: 0x34d399, side: THREE.DoubleSide, transparent: true, opacity: 0.8 })
    );
    tileOutline.rotation.x = -Math.PI / 2;
    tileOutline.rotation.z = Math.PI / 4;
    tileOutline.position.y = 0.08;
    g.add(tileOutline);

    const rangeRing = new THREE.Mesh(
      new THREE.RingGeometry(0.96, 1.0, 48),
      new THREE.MeshBasicMaterial({ color: 0xffd966, side: THREE.DoubleSide, transparent: true, opacity: 0.4 })
    );
    rangeRing.rotation.x = -Math.PI / 2;
    rangeRing.position.y = 0.09;
    g.add(rangeRing);

    g.visible = false;
    g.userData = { mat, tileMat: tileOutline.material, rangeRing };
    return g;
  }

  // ── 3D Anime Cel-Shaded Biome Props with Crisp Outlines ──
  static createPropMesh(prop) {
    const g = new THREE.Group();
    const s = prop.scale || 1;
    const k = prop.kind;

    if (k === 'pine_tree' || k === 'snow_pine') {
      const isSnow = k === 'snow_pine';
      const trunk = this.addInkOutline(new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.42, 1.8, 7), this.toonMat({ color: 0x6b452c })), 1.08);
      trunk.position.y = 0.9; trunk.castShadow = true;
      g.add(trunk);
      const colors = isSnow ? [0x3d738c, 0x66a3c2, 0xe8f9ff] : [0x246331, 0x338740, 0x52b856];
      const sizes = [[1.58, 2.2, 2.1], [1.22, 1.9, 3.25], [0.84, 1.55, 4.2]];
      sizes.forEach(([r, h, y], i) => {
        const cone = this.addInkOutline(new THREE.Mesh(new THREE.ConeGeometry(r, h, 8), this.toonMat({ color: colors[i] })), 1.055);
        cone.position.y = y; cone.castShadow = true;
        g.add(cone);
      });
    } else if (k === 'ancient_oak') {
      const trunk = this.addInkOutline(new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.65, 2.4, 8), this.toonMat({ color: 0x5c3a24 })), 1.07);
      trunk.position.y = 1.2; trunk.castShadow = true;
      g.add(trunk);
      const leafMat = this.toonMat({ color: 0x3d8a3c });
      const leafHi  = this.toonMat({ color: 0x5eb84d });
      const pts = [[0, 3.25, 0, 1.48, true], [-0.95, 2.65, 0.5, 1.08, false], [0.92, 2.72, -0.45, 1.06, false], [0.2, 2.62, 0.95, 0.96, true]];
      for (const [x, y, z, r, hi] of pts) {
        const leaf = this.addInkOutline(new THREE.Mesh(new THREE.DodecahedronGeometry(r, 1), hi ? leafHi : leafMat), 1.05);
        leaf.position.set(x, y, z); leaf.castShadow = true;
        g.add(leaf);
      }
    } else if (k === 'ruin_arch' || k === 'ruin_pillar') {
      const st = this.toonMat({ map: this.makeTowerStoneTexture(), color: 0xb8b5c9 });
      const flameMat = new THREE.MeshBasicMaterial({ color: 0xffc857 });
      if (k === 'ruin_arch') {
        for (const sx of [-1.2, 1.2]) {
          const p = this.addInkEdges(new THREE.Mesh(new THREE.BoxGeometry(0.76, 3.6, 0.76), st));
          p.position.set(sx, 1.8, 0); p.castShadow = true; g.add(p);
        }
        const beam = this.addInkEdges(new THREE.Mesh(new THREE.BoxGeometry(3.45, 0.74, 0.92), st));
        beam.position.set(0, 3.8, 0); beam.castShadow = true; g.add(beam);
        const flame = this.addInkOutline(new THREE.Mesh(new THREE.OctahedronGeometry(0.36, 0), flameMat), 1.15);
        flame.position.set(0, 4.48, 0); g.add(flame);
        const light = new THREE.PointLight(0xffaa44, 1.6, 17);
        light.position.set(0, 4.5, 0); g.add(light);
        g.userData.animLight = light; g.userData.animMesh = flame;
      } else {
        const p = this.addInkOutline(new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.66, 2.5, 8), st), 1.06);
        p.position.y = 1.25; p.castShadow = true; g.add(p);
        const flame = this.addInkOutline(new THREE.Mesh(new THREE.OctahedronGeometry(0.30, 0), flameMat), 1.15);
        flame.position.y = 2.82; g.add(flame);
        g.userData.animMesh = flame;
      }
    } else if (k === 'moss_pond' || k === 'lava_pool' || k === 'frozen_lake') {
      const col = k === 'lava_pool' ? 0xff6b1a : k === 'frozen_lake' ? 0x8be4ff : 0x2aa8c4;
      const em  = k === 'lava_pool' ? 0xff4500 : k === 'frozen_lake' ? 0x2c6e96 : 0x0e4459;
      const disc = new THREE.Mesh(
        new THREE.CylinderGeometry(1.78, 1.88, 0.14, 16),
        this.toonMat({ color: col, emissive: em, emissiveIntensity: k === 'lava_pool' ? 1.25 : 0.4 })
      );
      disc.position.y = 0.06; g.add(disc);
      // Crisp anime water/magma rim ring
      const rim = new THREE.Mesh(
        new THREE.TorusGeometry(1.82, 0.09, 6, 20),
        new THREE.MeshBasicMaterial({ color: k === 'lava_pool' ? 0xffd166 : 0xd8f8ff })
      );
      rim.rotation.x = Math.PI / 2; rim.position.y = 0.11; g.add(rim);
      if (k === 'lava_pool') {
        const l = new THREE.PointLight(0xff6622, 1.7, 15);
        l.position.y = 1.2; g.add(l);
        g.userData.animLight = l;
      }
    } else if (k === 'volcano') {
      const rock = this.toonMat({ color: 0x453136 });
      const cone = this.addInkOutline(new THREE.Mesh(new THREE.CylinderGeometry(0.86, 2.12, 4.4, 10), rock), 1.045);
      cone.position.y = 2.2; cone.castShadow = true; g.add(cone);
      const lava = new THREE.Mesh(new THREE.CylinderGeometry(0.76, 0.66, 0.25, 10), new THREE.MeshBasicMaterial({ color: 0xff8c24 }));
      lava.position.y = 4.38; g.add(lava);
      const light = new THREE.PointLight(0xff551a, 2.6, 24);
      light.position.y = 5.0; g.add(light);
      g.userData.animLight = light; g.userData.animMesh = lava;
    } else if (k === 'basalt_spire') {
      const mat = this.toonMat({ color: 0x3b3242 });
      const cols = [[-0.55, 1.1, 0.2, 0.45, 2.2], [0.5, 0.95, -0.3, 0.4, 1.9], [0, 1.65, 0, 0.52, 3.3]];
      for (const [x, y, z, r, h] of cols) {
        const c = this.addInkOutline(new THREE.Mesh(new THREE.CylinderGeometry(r * 0.8, r, h, 6), mat), 1.07);
        c.position.set(x, y, z); c.castShadow = true; g.add(c);
      }
    } else if (k === 'charred_tree') {
      const mat = this.toonMat({ color: 0x362829 });
      const tr = this.addInkOutline(new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.42, 2.8, 6), mat), 1.09);
      tr.position.y = 1.4; g.add(tr);
      for (const [rx, rz] of [[0.5, 0.5], [-0.45, -0.55]]) {
        const br = this.addInkOutline(new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.16, 1.4, 5), mat), 1.12);
        br.position.set(rz * 0.6, 2.4, rx * 0.6); br.rotation.set(rx, 0, rz); g.add(br);
      }
      const ember = new THREE.Mesh(new THREE.SphereGeometry(0.20, 6, 6), new THREE.MeshBasicMaterial({ color: 0xff7b29 }));
      ember.position.y = 2.85; g.add(ember);
    } else if (k === 'ice_mountain') {
      const iceMat = this.toonMat({ color: 0xa8e4ff });
      const darkIce = this.toonMat({ color: 0x4b87b8 });
      const p1 = this.addInkOutline(new THREE.Mesh(new THREE.ConeGeometry(2.05, 5.4, 5), iceMat), 1.045);
      p1.position.y = 2.7; p1.castShadow = true; g.add(p1);
      const p2 = this.addInkOutline(new THREE.Mesh(new THREE.ConeGeometry(1.3, 3.4, 5), darkIce), 1.055);
      p2.position.set(-0.9, 1.7, 0.5); p2.castShadow = true; g.add(p2);
    } else if (k === 'ice_crystal') {
      const crysMat = this.toonMat({ color: 0x8ef0ff, emissive: 0x22b5e6, emissiveIntensity: 0.7 });
      const shards = [[0, 1.4, 0, 0.48, 2.8, 0, 0], [-0.55, 0.9, 0.25, 0.32, 1.8, 0.25, 0.35], [0.5, 0.85, -0.2, 0.3, 1.7, -0.2, -0.35]];
      for (const [x, y, z, r, h, rx, rz] of shards) {
        const m = this.addInkOutline(new THREE.Mesh(new THREE.OctahedronGeometry(r, 0), crysMat), 1.08);
        m.scale.set(1, h / (r * 2), 1);
        m.position.set(x, y, z); m.rotation.set(rx, 0, rz);
        g.add(m);
      }
      const light = new THREE.PointLight(0x52e0ff, 1.4, 14);
      light.position.y = 2.0; g.add(light);
      g.userData.animLight = light;
    }

    g.scale.setScalar(s);
    g.rotation.y = prop.rot || 0;
    return g;
  }

  // ── 3D Anime Cel-Shaded Enemies with Bold Ink Silhouettes & Glowing Eyes ──
  static createEnemyMesh(spec) {
    const g = new THREE.Group();
    const s = spec.scale || 1;
    const bodyMat = this.toonMat({ color: spec.color });
    const accMat  = this.toonMat({ color: spec.accent, emissive: spec.accent, emissiveIntensity: 0.45 });
    const eyeMat  = new THREE.MeshBasicMaterial({ color: spec.id === 'skeleton' ? 0xff3b3b : spec.id === 'necromancer' || spec.id === 'lich_king' ? 0x6effb3 : 0xffe855 });

    if (spec.id === 'dragon') {
      const torso = this.addInkOutline(new THREE.Mesh(new THREE.SphereGeometry(0.95, 10, 10), bodyMat), 1.06);
      torso.scale.set(0.95, 0.8, 1.45); torso.position.y = 1.2; torso.castShadow = true;
      g.add(torso);
      const head = this.addInkOutline(new THREE.Mesh(new THREE.ConeGeometry(0.55, 1.25, 7), bodyMat), 1.08);
      head.rotation.x = Math.PI / 2; head.position.set(0, 1.45, 1.45);
      g.add(head);
      const wings = [];
      for (const side of [-1, 1]) {
        const wPivot = new THREE.Group();
        wPivot.position.set(side * 0.7, 1.4, 0.1);
        const wing = this.addInkEdges(new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.08, 1.15), accMat));
        wing.position.x = side * 1.15;
        wPivot.add(wing);
        g.add(wPivot);
        wings.push({ pivot: wPivot, side });
      }
      g.userData.wings = wings;
    } else if (spec.id === 'obsidian_golem' || spec.id === 'obsidian_shard') {
      const rock = this.addInkOutline(new THREE.Mesh(new THREE.DodecahedronGeometry(0.88, 0), bodyMat), 1.07);
      rock.position.y = 1.05; rock.castShadow = true; g.add(rock);
      const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.45, 0), accMat);
      core.position.set(0, 1.05, 0.55); g.add(core);
    } else {
      const torso = this.addInkOutline(new THREE.Mesh(
        spec.id === 'wraith' || spec.id === 'necromancer' || spec.id === 'lich_king'
          ? new THREE.ConeGeometry(0.68, 1.7, 8)
          : new THREE.CylinderGeometry(0.5, 0.62, 1.35, 8),
        bodyMat
      ), 1.07);
      torso.position.y = 0.85; torso.castShadow = true; g.add(torso);

      const head = this.addInkOutline(new THREE.Mesh(new THREE.SphereGeometry(0.44, 10, 10), bodyMat), 1.09);
      head.position.y = 1.82; head.castShadow = true; g.add(head);

      for (const ex of [-0.16, 0.16]) {
        const eye = new THREE.Mesh(new THREE.SphereGeometry(0.09, 6, 6), eyeMat);
        eye.position.set(ex, 1.86, 0.39); g.add(eye);
      }

      if (spec.id === 'armored_knight') {
        const shield = this.addInkEdges(new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.95, 0.72), accMat));
        shield.position.set(0.62, 1.0, 0.2); g.add(shield);
      }
      if (spec.id === 'lich_king') {
        const crown = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.08, 6, 12), new THREE.MeshBasicMaterial({ color: 0xffd966 }));
        crown.rotation.x = Math.PI / 2; crown.position.y = 2.25; g.add(crown);
        const shieldSphere = new THREE.Mesh(
          new THREE.SphereGeometry(1.45, 14, 14),
          new THREE.MeshBasicMaterial({ color: 0x67e8f9, wireframe: true, transparent: true, opacity: 0.55 })
        );
        shieldSphere.position.y = 1.25; shieldSphere.visible = false;
        g.add(shieldSphere);
        g.userData.shieldSphere = shieldSphere;
      }
      if (spec.id === 'necromancer') {
        const orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.24, 0), accMat);
        orb.position.set(0.65, 1.75, 0.35); g.add(orb);
      }
    }

    g.scale.setScalar(s);
    g.userData.bodyMat = bodyMat;
    g.userData.baseColor = spec.color;
    return g;
  }
};
