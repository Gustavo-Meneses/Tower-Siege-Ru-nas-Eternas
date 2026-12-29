// Tower Siege 3D: DOOM Citadel — v4.0 First-Person 3D Core Engine
window.TS3D = window.TS3D || {};

TS3D.Game3D = class Game3D {
  constructor() {
    this.canvas = document.getElementById('glCanvas');
    this.radarCanvas = document.getElementById('radarCanvas');
    this.radarCtx = this.radarCanvas.getContext('2d');
    this.worldLabels = document.getElementById('worldLabels');

    this.audio = new TS3D.AudioEngine();
    this.lb = new TS3D.LeaderboardManager();

    this.biomeId = 'ruins';
    this.quality = 'high';  // high (Equilibrado - padrão leve) | low (Turbo) | ultra (Sombras)
    TS3D.WorldBuilder.outlinesEnabled = true;
    this.screen = 'menu';   // menu | game | upgrade | gameover | victory
    this.paused = false;

    // Pre-allocated scratch vectors (ZERO per-frame GC allocations!)
    this._v3a = new THREE.Vector3();
    this._v3b = new THREE.Vector3();
    this._v3c = new THREE.Vector3();
    this._v3up = new THREE.Vector3(0, 1, 0);
    this._v2zero = new THREE.Vector2(0, 0);
    this._mat4 = new THREE.Matrix4();

    // Throttling & DOM diff caches (eliminates 60fps DOM thrashing!)
    this._radarAcc = 0;
    this._spellUiAcc = 0;
    this._fpsFrames = 0;
    this._fpsTime = performance.now();
    this._lastPromptHtml = '';
    this._lastCrosshairCls = 'crosshair';
    this._hudCache = {};
    this._fxPool = [];
    this._maxFxParticles = 84;

    // Player FPS Transform & State
    this.player = {
      x: 12, y: TS3D.CONFIG.PLAYER_HEIGHT, z: 20,
      vy: 0, onGround: true,
      yaw: 0, pitch: -0.08,
      bobPhase: 0,
      fireCd: 0, recoil: 0, flashTimer: 0,
      mouseSens: Number(localStorage.getItem('ts_doom3d_sens') || 1.0),
      invertY: localStorage.getItem('ts_doom3d_inverty') === '1',
      hasMousePos: false,
      lastMouseX: window.innerWidth / 2,
      lastMouseY: window.innerHeight / 2,
      cursorNormX: 0.5, // 0..1 for smooth edge-turn fallback when PointerLock is blocked by iframe
    };
    this.keys = {};
    this.mouseDownLeft = false;
    this.pointerLocked = false;
    this.fpsActive = false;       // True while playing in active 360° mouse-look mode
    this._suppressUnlockPause = false;
    this._lastEscTime = 0;

    // Gameplay State
    this.grid = [];
    this.path = [];
    this.props = [];
    for (const e of this.enemies) { if (e.mesh && e.mesh.userData.bodyMat) e.mesh.userData.bodyMat.dispose(); }
    this.towers = [];
    this.enemies = [];
    this.projectiles = [];
    this.fxParticles = [];
    this.lavaCraters = [];
    this.meteors = [];
    this.bolts3d = [];
    this.floatingTexts = [];
    this.upgrades = [];
    this.logs = [];
    this.selectedTowerType = 'archer';
    this.aimInfo = { type: 'none' };

    this.highScore = Number(localStorage.getItem('ts_doom3d_highscore') || 0);
    this._enemySeq = 1;
    this._scoreSubmitted = false;
    this.hitMarkerTimer = 0;

    this.initThree();
    this.resetCampaign(false);
    this.bindEvents();
    this.renderHotbar();
    this.syncHUD();
    this.syncSpellBar();

    this._lastTime = performance.now();
    requestAnimationFrame((t) => this.loop(t));
  }

  initThree() {
    this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.setPixelRatio(1.0);
    this.renderer.shadowMap.enabled = false;
    this.renderer.shadowMap.type = THREE.BasicShadowMap;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(72, window.innerWidth / window.innerHeight, 0.12, 300);
    this.scene.add(this.camera);

    // Attach 3D DOOM-style Runic Crossbow directly to FPS camera
    this.weaponMesh = TS3D.WorldBuilder.createFPSWeapon();
    this.camera.add(this.weaponMesh);

    // World Containers
    this.envGroup = new THREE.Group();
    this.propGroup = new THREE.Group();
    this.towerGroup = new THREE.Group();
    this.enemyGroup = new THREE.Group();
    this.fxGroup = new THREE.Group();
    this.scene.add(this.envGroup, this.propGroup, this.towerGroup, this.enemyGroup, this.fxGroup);

    // Blueprint Hologram for proximity building
    this.blueprint = TS3D.WorldBuilder.createBlueprintMesh();
    this.scene.add(this.blueprint);

    // Base Lights
    this.ambientLight = new THREE.AmbientLight(0x667799, 0.8);
    this.hemiLight = new THREE.HemisphereLight(0xaaccff, 0x222018, 0.45);
    this.sunLight = new THREE.DirectionalLight(0xffdfb0, 1.0);
    this.sunLight.position.set(22, 42, 14);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(512, 512);
    this.sunLight.shadow.camera.left = -40; this.sunLight.shadow.camera.right = 40;
    this.sunLight.shadow.camera.top = 36;   this.sunLight.shadow.camera.bottom = -36;
    this.scene.add(this.ambientLight, this.hemiLight, this.sunLight);

    // Boosted Hemisphere fill replaces dynamic player PointLight (zero fragment overhead!)
    this.hemiLight.intensity = 0.68;

    this.raycaster = new THREE.Raycaster();
    this.groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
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
    const rng = Game3D.mulberry32(seed);
    const W = TS3D.CONFIG.GRID_W, H = TS3D.CONFIG.GRID_H;
    const grid = Array.from({ length: H }, () => Array(W).fill(0));
    const path = [];
    const flip = rng() < 0.5;
    const rStart = flip ? (1 + Math.floor(rng() * 2)) : (H - 3 + Math.floor(rng() * 2));
    const rMid1  = flip ? (H - 3 + Math.floor(rng() * 2)) : (1 + Math.floor(rng() * 2));
    const rMid2  = flip ? (1 + Math.floor(rng() * 3)) : (H - 4 + Math.floor(rng() * 3));
    const rEnd   = 2 + Math.floor(rng() * (H - 4));
    const bendCols = [2 + Math.floor(rng() * 2), 6 + Math.floor(rng() * 2), 10 + Math.floor(rng() * 2)];
    const targetRows = [rMid1, rMid2, rEnd];

    let col = 0, row = rStart;
    const push = (c, r) => { if (grid[r][c] === 0) { grid[r][c] = 1; path.push([c, r]); } };
    push(col, row);
    for (let b = 0; b < bendCols.length; b++) {
      while (col < bendCols[b]) { col++; push(col, row); }
      while (row !== targetRows[b]) { row += targetRows[b] > row ? 1 : -1; push(col, row); }
    }
    while (col < W - 1) { col++; push(col, row); }
    return { grid, path };
  }

  generateBiomeProps(grid, path, biomeId, seed) {
    const rng = Game3D.mulberry32(seed + 4242);
    const W = TS3D.CONFIG.GRID_W, H = TS3D.CONFIG.GRID_H;
    const catalog = TS3D.CONFIG.SCENERY[biomeId] || TS3D.CONFIG.SCENERY.ruins;

    for (let r = 0; r < H; r++) {
      for (let c = 0; c < W; c++) {
        if (grid[r][c] && grid[r][c].isProp) grid[r][c] = 0;
      }
    }

    const pathDist = (c, r) => {
      let best = 99;
      for (const [pc, pr] of path) { const d = Math.hypot(c - pc, r - pr); if (d < best) best = d; }
      return best;
    };

    const farCells = [], midCells = [];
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
    shuffle(farCells); shuffle(midCells);

    const props = [], used = new Set();
    const hasAdj = (c, r) => {
      for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) if (used.has(`${c+dc},${r+dr}`)) return true;
      return false;
    };
    const add = (c, r, tpl) => {
      const pr = {
        isProp: true, col: c, row: r, kind: tpl.kind, name: tpl.name, icon: tpl.icon,
        clearable: tpl.clearable, clearCost: tpl.clearCost,
        scale: 0.92 + rng() * 0.25, rot: rng() * Math.PI * 2, seed: Math.floor(rng() * 10000),
      };
      grid[r][c] = pr; props.push(pr); used.add(`${c},${r}`);
    };

    let placedMaj = 0;
    for (const [c, r] of farCells) {
      if (placedMaj >= 6) break;
      if (hasAdj(c, r)) continue;
      add(c, r, catalog.major[placedMaj % catalog.major.length]);
      placedMaj++;
    }
    const pool = [...farCells.filter(([c, r]) => !used.has(`${c},${r}`)), ...midCells];
    let placedMin = 0;
    for (const [c, r] of pool) {
      if (placedMin >= 12) break;
      if (grid[r][c] !== 0) continue;
      if (hasAdj(c, r) && rng() < 0.6) continue;
      add(c, r, catalog.minor[Math.floor(rng() * catalog.minor.length)]);
      placedMin++;
    }
    return props;
  }

  clearGroup(group) {
    while (group.children.length > 0) {
      const obj = group.children[0];
      TS3D.WorldBuilder.disposeObject(obj);
      group.remove(obj);
    }
  }

  rebuild3DEnvironment() {
    this.clearGroup(this.envGroup);
    this.clearGroup(this.propGroup);

    const biome = TS3D.CONFIG.BIOMES[this.biomeId] || TS3D.CONFIG.BIOMES.ruins;
    const T = TS3D.CONFIG.TILE;
    const W = TS3D.CONFIG.GRID_W * T;
    const H = TS3D.CONFIG.GRID_H * T;

    this.scene.background = new THREE.Color(biome.skyColor);
    this.scene.fog = new THREE.FogExp2(biome.fogColor, biome.fogDensity);
    this.ambientLight.color.setHex(biome.ambientColor);
    this.ambientLight.intensity = biome.ambientInt;
    this.sunLight.color.setHex(biome.sunColor);
    this.sunLight.intensity = biome.sunInt;

    // 0. 360° Painted Anime Skydome customized per Biome!
    this.skyDome = TS3D.WorldBuilder.createSkyDome(this.biomeId);
    this.skyDome.position.set(W / 2, -4, H / 2);
    this.envGroup.add(this.skyDome);

    // 1. Hand-Painted Anime Cel-Shaded Ground Plane (properly tagged for VRAM disposal)
    const groundTex = TS3D.WorldBuilder.makeGroundTexture(biome);
    const groundMat = TS3D.WorldBuilder.toonMat({ map: groundTex });
    groundMat.userData.disposeMap = true;
    const ground = new THREE.Mesh(TS3D.WorldBuilder.geo('env_ground', () => new THREE.PlaneGeometry(W, H)), groundMat);
    ground.rotation.x = -Math.PI / 2;
    ground.position.set(W / 2, 0, H / 2);
    ground.receiveShadow = true;
    ground.userData.disposeMat = true;
    this.envGroup.add(ground);

    // 2. INSTANCED Hand-Painted Cobblestone Road (2 draw calls total instead of 70!)
    const roadTex = TS3D.WorldBuilder.makeRoadTexture(biome);
    const roadMat = TS3D.WorldBuilder.toonMat({ map: roadTex });
    roadMat.userData.disposeMap = true;
    const curbMat = TS3D.WorldBuilder.sharedToon(biome.roadTrim);

    const slabInst = new THREE.InstancedMesh(
      TS3D.WorldBuilder.geo('env_rslab', () => new THREE.BoxGeometry(T * 0.88, 0.14, T * 0.88)),
      roadMat, this.path.length
    );
    const curbInst = new THREE.InstancedMesh(
      TS3D.WorldBuilder.geo('env_rcurb', () => new THREE.BoxGeometry(T * 0.98, 0.08, T * 0.98)),
      curbMat, this.path.length
    );
    slabInst.receiveShadow = true;
    slabInst.userData.disposeMat = true;

    for (let i = 0; i < this.path.length; i++) {
      const [c, r] = this.path[i];
      const wx = (c + 0.5) * T, wz = (r + 0.5) * T;
      this._mat4.makeTranslation(wx, 0.07, wz);
      slabInst.setMatrixAt(i, this._mat4);
      this._mat4.makeTranslation(wx, 0.04, wz);
      curbInst.setMatrixAt(i, this._mat4);
    }
    slabInst.instanceMatrix.needsUpdate = true;
    curbInst.instanceMatrix.needsUpdate = true;
    this.envGroup.add(slabInst, curbInst);

    // 3. Anime Citadel Perimeter Walls + INSTANCED Battlements (1 draw call instead of 96!)
    const brickTex = TS3D.WorldBuilder.makeBrickTexture(biome);
    const wallMat = TS3D.WorldBuilder.toonMat({ map: brickTex });
    wallMat.userData.disposeMap = true;
    const wallH = 5.6;
    const walls = [
      ['w_ns', W / 2, wallH / 2, -0.8, W + 2, wallH, 1.6],
      ['w_ns', W / 2, wallH / 2, H + 0.8, W + 2, wallH, 1.6],
      ['w_ew', -0.8, wallH / 2, H / 2, 1.6, wallH, H + 2],
      ['w_ew', W + 0.8, wallH / 2, H / 2, 1.6, wallH, H + 2],
    ];
    walls.forEach(([gk, x, y, z, sx, sy, sz], idx) => {
      const m = new THREE.Mesh(TS3D.WorldBuilder.geo(gk, () => new THREE.BoxGeometry(sx, sy, sz)), wallMat);
      m.position.set(x, y, z); m.receiveShadow = true;
      if (idx === 0) m.userData.disposeMat = true;
      this.envGroup.add(m);
    });

    const merlonCoords = [];
    for (let x = 2; x < W; x += 4) { merlonCoords.push([x, -0.8], [x, H + 0.8]); }
    for (let z = 2; z < H; z += 4) { merlonCoords.push([-0.8, z], [W + 0.8, z]); }
    const merlonInst = new THREE.InstancedMesh(
      TS3D.WorldBuilder.geo('env_merlon', () => new THREE.BoxGeometry(1.7, 1.15, 1.75)),
      TS3D.WorldBuilder.sharedToon(biome.wallAccent || 0x48547a),
      merlonCoords.length
    );
    merlonCoords.forEach(([mx, mz], i) => {
      this._mat4.makeTranslation(mx, wallH + 0.55, mz);
      merlonInst.setMatrixAt(i, this._mat4);
    });
    merlonInst.instanceMatrix.needsUpdate = true;
    this.envGroup.add(merlonInst);

    // 4. Start Portal & End Castle Gate (glow halos instead of heavy PointLights)
    const [sc, sr] = this.path[0];
    const [ec, er] = this.path[this.path.length - 1];
    this._build3DGate((sc + 0.5) * T, (sr + 0.5) * T, 0x34d399, true);
    this._build3DGate((ec + 0.5) * T, (er + 0.5) * T, 0xef4444, false);

    // 5. Biome 3D Scenery Props
    for (const pr of this.props) {
      const mesh = TS3D.WorldBuilder.createPropMesh(pr);
      mesh.position.set((pr.col + 0.5) * T, 0, (pr.row + 0.5) * T);
      pr.mesh = mesh;
      this.propGroup.add(mesh);
    }

    // 6. Soft Glowing Anime Sparkle Particles (scaled by quality mode, properly disposed on switch)
    const pCount = this.quality === 'low' ? 75 : this.quality === 'high' ? 120 : 165;
    const pos = new Float32Array(pCount * 3);
    for (let i = 0; i < pCount; i++) {
      pos[i * 3]     = Math.random() * W;
      pos[i * 3 + 1] = 0.6 + Math.random() * 14;
      pos[i * 3 + 2] = Math.random() * H;
    }
    const pGeo = new THREE.BufferGeometry();
    pGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const pTex = TS3D.WorldBuilder.makeParticleTexture(this.biomeId);
    const pMat = new THREE.PointsMaterial({
      color: biome.particleColor,
      map: pTex,
      size: this.biomeId === 'glacial' ? 0.52 : 0.48,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    pMat.userData.disposeMap = true;
    this.atmoPoints = new THREE.Points(pGeo, pMat);
    this.atmoPoints.userData.disposeGeo = true;
    this.atmoPoints.userData.disposeMat = true;
    this.envGroup.add(this.atmoPoints);
  }

  _build3DGate(x, z, colorHex, isPortal) {
    const g = new THREE.Group();
    const stone = TS3D.WorldBuilder.getTowerStoneMat(0xa2a7c4);
    const colGeo = TS3D.WorldBuilder.geo('gate_col', () => new THREE.BoxGeometry(1.0, 5.2, 1.0));
    for (const dz of [-1.45, 1.45]) {
      const col = TS3D.WorldBuilder.addInkEdges(new THREE.Mesh(colGeo, stone), 'gate_col');
      col.position.set(0, 2.6, dz); col.castShadow = true; g.add(col);
    }
    const lintel = TS3D.WorldBuilder.addInkEdges(new THREE.Mesh(TS3D.WorldBuilder.geo('gate_lin', () => new THREE.BoxGeometry(1.35, 1.15, 4.3)), stone), 'gate_lin');
    lintel.position.set(0, 5.4, 0); g.add(lintel);

    const rift = new THREE.Mesh(
      TS3D.WorldBuilder.geo('gate_rift', () => new THREE.PlaneGeometry(2.2, 4.4)),
      TS3D.WorldBuilder.basicMat(colorHex, { side: THREE.DoubleSide, transparent: true, opacity: 0.52 })
    );
    rift.rotation.y = Math.PI / 2;
    rift.position.set(0, 2.3, 0);
    g.add(rift);

    const halo = TS3D.WorldBuilder.createGlowHalo(colorHex, 5.5, 0.55);
    halo.position.set(isPortal ? 0.6 : -0.6, 2.6, 0);
    g.add(halo);

    g.position.set(x, 0, z);
    this.envGroup.add(g);
  }

  resetCampaign(goToGame = true) {
    this.mapSeed = Math.floor(1000 + Math.random() * 98000);
    const { grid, path } = this.generateGrid(this.mapSeed);
    this.grid = grid;
    this.path = path;
    this.props = this.generateBiomeProps(this.grid, this.path, this.biomeId, this.mapSeed);

    this.wave = 0;
    this.gold = TS3D.CONFIG.START_GOLD;
    this.lives = TS3D.CONFIG.START_LIVES;
    this.score = 0;
    this.kills = 0;
    this.towers = [];
    this.enemies = [];
    this.projectiles = [];
    this.fxParticles = [];
    this.lavaCraters = [];
    this.meteors = [];
    this.bolts3d = [];
    this.floatingTexts = [];
    this.upgrades = [];
    this.spawnQueue = [];
    this.spawnTimer = 0;
    this.waveActive = false;
    this.spellCooldowns = { meteor: 0, blizzard: 0, edict: 0 };
    this.blizzardTimer = 0; this.blizzardTick = 0;
    this.edictTimer = 0;
    this.logs = [];
    this.paused = false;
    this._scoreSubmitted = false;

    this.clearGroup(this.towerGroup);
    this.clearGroup(this.enemyGroup);
    this._fxPool.length = 0;
    this.clearGroup(this.fxGroup);
    this.worldLabels.innerHTML = '';

    this.rebuild3DEnvironment();

    // Place player on the battlefield near the first road bend looking toward the Portal!
    const T = TS3D.CONFIG.TILE;
    const [pc, pr] = this.path[Math.min(4, this.path.length - 1)];
    const [sc, sr] = this.path[0];
    this.player.x = (pc + 0.5) * T;
    this.player.z = Math.max(4, Math.min(TS3D.CONFIG.GRID_H * T - 4, (pr + 1.5) * T));
    this.player.y = TS3D.CONFIG.PLAYER_HEIGHT;
    this.player.vy = 0;
    // Compute yaw so Three.js camera forward (-sin(yaw), 0, -cos(yaw)) points cleanly toward Portal
    const toPortalX = ((sc + 0.5) * T) - this.player.x;
    const toPortalZ = ((sr + 0.5) * T) - this.player.z;
    this.player.yaw = Math.atan2(-toPortalX, -toPortalZ);
    this.player.pitch = -0.08;
    this.player.hasMousePos = false;
    // CRITICAL: Reset camera roll (rotation.z = 0) after menu orbit lookAt()!
    this.camera.rotation.set(this.player.pitch, this.player.yaw, 0, 'YXZ');

    this.audio.setMood('calm');
    const bn = (TS3D.CONFIG.BIOMES[this.biomeId] || TS3D.CONFIG.BIOMES.ruins).name;
    this.log(`🗺️ ${bn} 3D #${this.mapSeed} — Corra pela estrada e construa suas torres!`, 'info');

    if (goToGame) {
      this.audio.unlock();
      this.screen = 'game';
      this.hideAllModals();
      this.updateLockHint();
    }
    this._hudCache = {};
    this._lastPromptHtml = '';
    this.renderHotbar();
    this.renderRelics();
    this.syncBossBar();
    this.syncSpellBar();
    this.syncHUD();
  }

  getCost(base) {
    return this.upgrades.includes('arcane_nexus') ? Math.round(base * 0.8) : base;
  }

  getUpgradeCost(tw) {
    const spec = TS3D.CONFIG.TOWERS[tw.type];
    return this.getCost(Math.round(spec.cost * (tw.level === 1 ? 0.75 : 1.25)));
  }

  getTowerStats(tw) {
    const base = TS3D.CONFIG.TOWERS[tw.type];
    const lv = tw.level;
    let dmg = base.damage * (1 + (lv - 1) * 0.55);
    let range = base.range + (lv - 1) * 1.4;
    let fireRate = base.fireRate * (1 + (lv - 1) * 0.14);
    if (this.edictTimer > 0) fireRate *= 1.35;
    let splash = base.splash || 0, splashRatio = base.splashRatio || 0;
    let slow = base.slow || 0, slowDur = base.slowDur || 0;
    let chain = 0, shots = 1;

    if (tw.type === 'archer') {
      if (this.upgrades.includes('iron_arrows')) dmg *= 1.25;
      if (this.upgrades.includes('double_shot')) shots = 2;
    }
    if (tw.type === 'mage') {
      if (this.upgrades.includes('mana_surge')) dmg *= 1.4;
      if (this.upgrades.includes('chain_lightning')) chain = 3;
    }
    if (tw.type === 'frost' && this.upgrades.includes('permafrost')) { slow = 0.60; slowDur = 3.4; }
    if (tw.type === 'ballista' && this.upgrades.includes('explosive_tip')) { splash = 5.0; splashRatio = 0.55; }
    if (tw.type === 'cannon' && this.upgrades.includes('titan_barrel')) { dmg *= 1.75; splash = 8.6; }

    return { damage: Math.round(dmg), dmgType: base.dmgType, range, fireRate, splash, splashRatio, slow, slowDur, chain, shots };
  }

  // ── FPS Player Weapon Fire (Left Click) ──
  firePlayerWeapon() {
    if (this.player.fireCd > 0 || this.screen !== 'game' || this.paused) return;
    const rapid = this.upgrades.includes('rapid_trigger');
    const explosive = this.upgrades.includes('doom_cannon');
    const rateMult = (rapid ? 1.4 : 1.0) * (this.edictTimer > 0 ? 1.35 : 1.0);
    this.player.fireCd = 0.24 / rateMult;
    this.player.recoil = 1.0;
    this.player.flashTimer = 0.08;
    this.audio.playPlayerFire(explosive);

    // Spawn a glowing 3D Runic Bolt from camera weapon forward along aim ray
    const dir = new THREE.Vector3(0, 0, -1).applyQuaternion(this.camera.quaternion).normalize();
    const start = this.camera.position.clone()
      .addScaledVector(dir, 0.85)
      .add(new THREE.Vector3(0.18, -0.15, 0).applyQuaternion(this.camera.quaternion));

    const boltColor = explosive ? 0xff5a1f : 0xffd966;
    const mesh = new THREE.Mesh(
      TS3D.WorldBuilder.geo(explosive ? 'proj_exp' : 'proj_pl', () => new THREE.SphereGeometry(explosive ? 0.22 : 0.14, 6, 6)),
      TS3D.WorldBuilder.basicMat(boltColor)
    );
    mesh.position.copy(start);
    this.fxGroup.add(mesh);

    const baseDmg = (58 + Math.max(1, this.wave) * 14) * (explosive ? 1.5 : 1.0);
    this.projectiles.push({
      fromPlayer: true,
      explosive,
      pos: start,
      vel: dir.multiplyScalar(78),
      mesh,
      color: boltColor,
      damage: Math.round(baseDmg),
      dmgType: 'magic',
      life: 1.5,
      alive: true,
    });
  }

  // ── Proximity Crosshair Raycast for Building / Upgrading / Clearing ──
  _setCrosshairUI(cls, html) {
    if (cls !== this._lastCrosshairCls) {
      document.getElementById('crosshair').className = cls;
      this._lastCrosshairCls = cls;
    }
    if (html !== this._lastPromptHtml) {
      const prompt = document.getElementById('contextPrompt');
      if (html) {
        prompt.innerHTML = html;
        prompt.classList.add('visible');
      } else {
        prompt.classList.remove('visible');
      }
      this._lastPromptHtml = html;
    }
  }

  updateCrosshairTargeting() {
    const T = TS3D.CONFIG.TILE;
    this.raycaster.setFromCamera(this._v2zero, this.camera);

    let aimedEnemy = false;
    const ray = this.raycaster.ray;
    for (const e of this.enemies) {
      if (!e.alive) continue;
      this._v3a.set(e.x, e.y + 1.15 * e.scale, e.z);
      if (ray.distanceToPoint(this._v3a) < 1.05 * e.scale) { aimedEnemy = true; break; }
    }

    const hitGround = ray.intersectPlane(this.groundPlane, this._v3b);
    if (hitGround) {
      if (!this.aimWorldPoint) this.aimWorldPoint = new THREE.Vector3();
      this.aimWorldPoint.copy(this._v3b);
    } else {
      this.aimWorldPoint = null;
    }

    this.blueprint.visible = false;
    this.aimInfo = { type: 'none' };
    let nextCls = 'crosshair' + (aimedEnemy ? ' enemy' : '');
    let nextHtml = '';

    if (!hitGround) { this._setCrosshairUI(nextCls, ''); return; }

    const col = Math.floor(this._v3b.x / T);
    const row = Math.floor(this._v3b.z / T);
    if (col < 0 || col >= TS3D.CONFIG.GRID_W || row < 0 || row >= TS3D.CONFIG.GRID_H) {
      this._setCrosshairUI(nextCls, ''); return;
    }

    const wx = (col + 0.5) * T, wz = (row + 0.5) * T;
    const dist = Math.hypot(wx - this.player.x, wz - this.player.z);
    const inReach = dist <= TS3D.CONFIG.BUILD_REACH;
    const cell = this.grid[row][col];

    if (cell && cell.isTower) {
      const spec = TS3D.CONFIG.TOWERS[cell.type];
      const upgCost = this.getUpgradeCost(cell);
      const refund = Math.round(cell.spent * TS3D.CONFIG.SELL_RATIO);
      this.aimInfo = { type: 'tower', tower: cell, inReach, dist };
      if (inReach) {
        nextCls = 'crosshair build-ok';
        const upgHtml = cell.level >= TS3D.CONFIG.MAX_TOWER_LEVEL
          ? '★ MÁX'
          : `<span class="key-pill">F</span> Evoluir (${upgCost}g)`;
        nextHtml = `${spec.icon} <b>${spec.name} Nv.${cell.level}</b> · ${upgHtml} · <span class="key-pill">V</span> Vender (+${refund}g)`;
      } else {
        nextHtml = `${spec.icon} ${spec.name} Nv.${cell.level} · 📍 Aproxime-se (${Math.round(dist)}m / ${TS3D.CONFIG.BUILD_REACH}m)`;
      }
      this._setCrosshairUI(nextCls, nextHtml);
      return;
    }

    if (cell && cell.isProp) {
      this.aimInfo = { type: 'prop', prop: cell, inReach, dist };
      if (cell.clearable) {
        if (inReach) {
          nextCls = 'crosshair build-ok';
          nextHtml = `${cell.icon} <b>${cell.name}</b> · <span class="key-pill">F</span> Remover (${cell.clearCost}g)`;
        } else {
          nextHtml = `${cell.icon} ${cell.name} · 📍 Aproxime-se para remover (${cell.clearCost}g)`;
        }
      }
      this._setCrosshairUI(nextCls, nextHtml);
      return;
    }

    if (cell === 0 && this.selectedTowerType) {
      const spec = TS3D.CONFIG.TOWERS[this.selectedTowerType];
      const cost = this.getCost(spec.cost);
      const canAfford = this.gold >= cost;

      this.blueprint.visible = true;
      this.blueprint.position.set(wx, 0, wz);
      this.blueprint.userData.rangeRing.scale.setScalar(spec.range);

      const ok = inReach && canAfford;
      const colHex = ok ? 0x34d399 : (!inReach ? 0xfb923c : 0xef4444);
      this.blueprint.userData.mat.color.setHex(colHex);
      this.blueprint.userData.tileMat.color.setHex(colHex);
      this.aimInfo = { type: 'build', col, row, inReach, canAfford, cost, dist };

      if (!aimedEnemy) nextCls = 'crosshair ' + (ok ? 'build-ok' : 'build-far');

      if (ok) {
        nextHtml = `${spec.icon} <b>${spec.name}</b> (${cost}g) · <span class="key-pill">Botão Dir.</span> ou <span class="key-pill">F</span> Construir`;
      } else if (!inReach) {
        nextHtml = `📍 Corra até este ponto da estrada! (${Math.round(dist)}m / ${TS3D.CONFIG.BUILD_REACH}m)`;
      } else {
        nextHtml = `💰 Ouro insuficiente para ${spec.name} (${cost}g)`;
      }
    }
    this._setCrosshairUI(nextCls, nextHtml);
  }

  // Interact key (F or Right Click)
  handleInteract() {
    if (this.screen !== 'game' || this.paused) return;
    const a = this.aimInfo;
    if (!a || !a.inReach) {
      if (a && a.type !== 'none' && !a.inReach) {
        this.log('🏃 Chegue mais perto deste ponto da estrada para construir/interagir!', 'info');
      }
      return;
    }

    const T = TS3D.CONFIG.TILE;
    if (a.type === 'build' && a.canAfford) {
      const spec = TS3D.CONFIG.TOWERS[this.selectedTowerType];
      const mesh = TS3D.WorldBuilder.createTowerMesh(spec.id, 1);
      const wx = (a.col + 0.5) * T, wz = (a.row + 0.5) * T;
      mesh.position.set(wx, 0, wz);
      this.towerGroup.add(mesh);

      const tw = {
        isTower: true, id: Date.now() + Math.random(),
        type: spec.id, col: a.col, row: a.row, x: wx, z: wz,
        level: 1, spent: a.cost, cooldown: 0, stunTimer: 0, mesh,
      };
      this.grid[a.row][a.col] = tw;
      this.towers.push(tw);
      this.gold -= a.cost;
      this.audio.playBuild();
      this.spawnBurst(wx, 1.5, wz, spec.color, 18);
      this.log(`🏰 ${spec.name} construída em (${a.col},${a.row})!`, 'gold');
      this.renderHotbar();
      this.syncHUD();
    } else if (a.type === 'tower') {
      const tw = a.tower;
      if (tw.level >= TS3D.CONFIG.MAX_TOWER_LEVEL) return;
      const cost = this.getUpgradeCost(tw);
      if (this.gold < cost) { this.log(`💰 Precisa de ${cost}g para evoluir!`, 'danger'); return; }
      this.gold -= cost; tw.spent += cost; tw.level++;
      this.towerGroup.remove(tw.mesh);
      tw.mesh = TS3D.WorldBuilder.createTowerMesh(tw.type, tw.level);
      tw.mesh.position.set(tw.x, 0, tw.z);
      this.towerGroup.add(tw.mesh);
      this.audio.playUpgrade();
      this.spawnBurst(tw.x, 2.2, tw.z, 0xffd966, 24);
      this.log(`⬆️ ${TS3D.CONFIG.TOWERS[tw.type].name} evoluiu para Nv.${tw.level}!`, 'info');
      this.renderHotbar();
      this.syncHUD();
    } else if (a.type === 'prop' && a.prop.clearable) {
      const pr = a.prop;
      if (this.gold < pr.clearCost) { this.log(`💰 Precisa de ${pr.clearCost}g para remover!`, 'danger'); return; }
      this.gold -= pr.clearCost;
      this.grid[pr.row][pr.col] = 0;
      if (pr.mesh) this.propGroup.remove(pr.mesh);
      this.props = this.props.filter(p => p !== pr);
      this.audio.playBuild();
      this.spawnBurst((pr.col + 0.5) * T, 1.5, (pr.row + 0.5) * T, 0xffd966, 22);
      this.log(`🪓 ${pr.name} removido! Terreno liberado.`, 'info');
      this.renderHotbar();
      this.syncHUD();
    }
  }

  handleSellAimedTower() {
    if (this.screen !== 'game' || this.paused) return;
    if (this.aimInfo.type !== 'tower' || !this.aimInfo.inReach) return;
    const tw = this.aimInfo.tower;
    const refund = Math.round(tw.spent * TS3D.CONFIG.SELL_RATIO);
    this.gold += refund;
    this.grid[tw.row][tw.col] = 0;
    this.towerGroup.remove(tw.mesh);
    this.towers = this.towers.filter(t => t !== tw);
    this.spawnBurst(tw.x, 1.4, tw.z, 0xffd966, 16);
    this.log(`💰 Torre vendida (+${refund}g)`, 'gold');
    this.renderHotbar();
    this.syncHUD();
  }

  // ── Active Spells (Q / E / R) ──
  triggerSpell(id) {
    if (this.screen !== 'game' || this.paused) return;
    if (this.spellCooldowns[id] > 0) return;
    this.audio.unlock();

    if (id === 'meteor') {
      const pt = this.aimWorldPoint || new THREE.Vector3(this.player.x, 0, this.player.z);
      const T = TS3D.CONFIG.TILE;
      const cx = Math.max(2, Math.min(TS3D.CONFIG.GRID_W * T - 2, pt.x));
      const cz = Math.max(2, Math.min(TS3D.CONFIG.GRID_H * T - 2, pt.z));
      this.spellCooldowns.meteor = TS3D.CONFIG.SPELLS.meteor.cooldown;
      const dmg = 260 + Math.max(1, this.wave) * 42;
      this.log('☄️ CHUVA DE METEOROS invocada no alvo!', 'magic');

      for (let i = 0; i < 5; i++) {
        const ang = (i / 5) * Math.PI * 2 + Math.random() * 0.5;
        const d = i === 0 ? 0 : 2.5 + Math.random() * 3.5;
        const tx = cx + Math.cos(ang) * d, tz = cz + Math.sin(ang) * d;
        const mesh = new THREE.Mesh(
          TS3D.WorldBuilder.geo('fx_meteor', () => new THREE.DodecahedronGeometry(0.95, 0)),
          TS3D.WorldBuilder.basicMat(0xff7b24)
        );
        mesh.position.set(tx + 8, 28, tz - 6);
        this.fxGroup.add(mesh);
        this.meteors.push({ mesh, sx: tx + 8, sy: 28, sz: tz - 6, tx, tz, delay: i * 0.14, t: 0, dmg });
      }
      this.syncSpellBar();
      return;
    }

    if (id === 'blizzard') {
      const spec = TS3D.CONFIG.SPELLS.blizzard;
      this.spellCooldowns.blizzard = spec.cooldown;
      this.blizzardTimer = spec.duration;
      this.blizzardTick = 0;
      this.audio.playBlizzard();
      this.flashScreen('rgba(56, 217, 245, 0.35)');
      for (const e of this.enemies) {
        if (!e.alive) continue;
        e.slowFactor = Math.min(e.slowFactor, e.boss ? 0.5 : 0.25);
        e.slowTimer = Math.max(e.slowTimer, spec.duration);
        if (e.summoner) e.summonTimer = Math.max(e.summonTimer, 3.0);
      }
      this.log('❄️ NEVASCA GLOBAL! Horda congelada (-75%)!', 'info');
      this.syncSpellBar();
      return;
    }

    if (id === 'edict') {
      const spec = TS3D.CONFIG.SPELLS.edict;
      this.spellCooldowns.edict = spec.cooldown;
      this.edictTimer = spec.duration;
      const bonus = 60 + Math.max(1, this.wave) * 12;
      this.gold += bonus;
      for (const e of this.enemies) if (e.alive) e.goldMarked = true;
      this.audio.playEdict();
      this.flashScreen('rgba(255, 217, 102, 0.28)');
      this.log(`👑 ÉDITO DOURADO! +${bonus}g · 2× ouro · +35% cadência!`, 'gold');
      this.renderHotbar();
      this.syncSpellBar();
      this.syncHUD();
    }
  }

  flashScreen(rgba) {
    const el = document.getElementById('screenFlash');
    el.style.background = rgba;
    el.style.opacity = '1';
    setTimeout(() => { el.style.opacity = '0'; }, 120);
  }

  // ── Waves & Spawning ──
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
    if (wave === TS3D.CONFIG.MAX_WAVES) q.push('lich_king', 'dragon');
    return q;
  }

  startWave() {
    if (this.waveActive || this.screen !== 'game' || this.wave >= TS3D.CONFIG.MAX_WAVES) return;
    this.audio.unlock();
    this.wave++;
    this.spawnQueue = this.buildWaveQueue(this.wave);
    this.spawnTimer = 0.25;
    this.waveActive = true;
    const hasBoss = this.spawnQueue.includes('lich_king') || this.spawnQueue.includes('dragon');
    this.audio.setMood(hasBoss ? 'boss' : 'battle');
    this.log(`⚔️ ONDA ${this.wave}/${TS3D.CONFIG.MAX_WAVES} INICIADA (${this.spawnQueue.length} inimigos)!`, 'danger');
    if (hasBoss) this.log('☠️ CHEFE DAS TREVAS DETECTADO NO RADAR!', 'magic');
    this.syncHUD();
  }

  spawnEnemy(type, pathIdx = 0, progress = 0) {
    const spec = TS3D.CONFIG.ENEMIES[type];
    const scale = 1 + (this.wave - 1) * 0.16;
    const hp = Math.round(spec.hp * scale);
    const goldMult = this.upgrades.includes('gold_rush') ? 1.5 : 1.0;
    const T = TS3D.CONFIG.TILE;
    const safeIdx = Math.min(pathIdx, this.path.length - 2);
    const [c1, r1] = this.path[safeIdx], [c2, r2] = this.path[safeIdx + 1];
    const x = (c1 + (c2 - c1) * progress + 0.5) * T;
    const z = (r1 + (r2 - r1) * progress + 0.5) * T;
    const y = spec.flying || 0;

    const mesh = TS3D.WorldBuilder.createEnemyMesh(spec);
    mesh.position.set(x, y, z);
    this.enemyGroup.add(mesh);

    const enemy = {
      id: this._enemySeq++,
      type, name: spec.name, hp, hpMax: hp,
      speed: spec.speed, reward: Math.round(spec.reward * goldMult),
      scale: spec.scale, lives: spec.lives, armor: spec.armor || 0,
      boss: !!spec.boss, bossTitle: spec.bossTitle || '',
      summoner: !!spec.summoner, summonCd: spec.summonCd || 6, summonTimer: (spec.summonCd || 6) * 0.65,
      splitsInto: spec.splitsInto || null, regenPct: spec.regenPct || 0,
      hasArcaneShield: !!spec.hasArcaneShield,
      shieldThresholds: spec.hasArcaneShield ? [0.68, 0.34] : [],
      shieldHp: 0, shieldMax: 0,
      stunsTowers: !!spec.stunsTowers, breathTimer: 4.8,
      flying: spec.flying || 0,
      pathIdx: safeIdx, progress, x, y, z,
      slowTimer: 0, slowFactor: 1, hitFlash: 0,
      goldMarked: this.edictTimer > 0,
      mesh, alive: true,
    };
    this.enemies.push(enemy);
    if (enemy.boss) {
      this.audio.playBossRoar();
      this.audio.setMood('boss');
      this.spawnBurst(x, y + 2, z, spec.accent, 32);
      this.log(`👑 ${enemy.name}, ${enemy.bossTitle}, invadiu o campo!`, 'magic');
    }
    return enemy;
  }

  applyDamage(enemy, rawDmg, dmgType, fromPlayer = false, isCrit = false) {
    if (!enemy || !enemy.alive) return;
    let dmg = rawDmg;
    if (dmgType === 'physical' && enemy.armor > 0) dmg = Math.max(4, Math.round(rawDmg * (1 - enemy.armor)));
    else if (dmgType === 'piercing' && enemy.armor >= 0.4) dmg = Math.round(rawDmg * 1.25);
    if (isCrit) dmg = Math.round(dmg * 1.75);

    if (enemy.shieldHp > 0) {
      const abs = Math.min(enemy.shieldHp, dmg);
      enemy.shieldHp -= abs; dmg -= abs;
      if (enemy.shieldHp <= 0 && enemy.mesh.userData.shieldSphere) enemy.mesh.userData.shieldSphere.visible = false;
      if (dmg <= 0) return;
    }

    enemy.hp -= dmg;
    enemy.hitFlash = 0.14;
    if (fromPlayer) {
      this.audio.playHitmarker(isCrit);
      this.showHitmarker(isCrit);
      this.spawnFloatingText(enemy.x, enemy.y + 2.2 * enemy.scale, enemy.z, isCrit ? `CRIT -${dmg}!` : `-${dmg}`, isCrit ? '#ffd966' : '#ff8c42');
    }

    if (enemy.hasArcaneShield && enemy.alive && enemy.shieldThresholds.length > 0) {
      if (enemy.hp / enemy.hpMax <= enemy.shieldThresholds[0]) {
        enemy.shieldThresholds.shift();
        enemy.shieldMax = Math.round(enemy.hpMax * 0.18);
        enemy.shieldHp = enemy.shieldMax;
        if (enemy.mesh.userData.shieldSphere) enemy.mesh.userData.shieldSphere.visible = true;
        this.log('🔮 Senhor Lich ativou Escudo Arcano!', 'magic');
      }
    }

    if (enemy.hp <= 0) {
      enemy.alive = false;
      if (enemy.mesh.userData.bodyMat) enemy.mesh.userData.bodyMat.dispose();
      this.enemyGroup.remove(enemy.mesh);
      const mult = (enemy.goldMarked || this.edictTimer > 0) ? 2 : 1;
      const earned = enemy.reward * mult;
      this.gold += earned;
      this.score += enemy.reward * 10;
      this.kills++;
      this.audio.playKill();
      this.spawnBurst(enemy.x, enemy.y + 1.2, enemy.z, TS3D.CONFIG.ENEMIES[enemy.type].accent, enemy.boss ? 40 : 14);
      this.spawnFloatingText(enemy.x, enemy.y + 2.4, enemy.z, `+${earned}g`, '#ffd966');
      if (enemy.boss) this.log(`🏆 CHEFE DERROTADO: ${enemy.name}! (+${earned}g)`, 'gold');
      if (enemy.splitsInto) {
        this.spawnEnemy(enemy.splitsInto, enemy.pathIdx, Math.min(0.95, enemy.progress + 0.14));
        this.spawnEnemy(enemy.splitsInto, enemy.pathIdx, Math.max(0, enemy.progress - 0.12));
      }
      this.renderHotbar();
    }
  }

  showHitmarker(crit) {
    const hm = document.getElementById('hitMarker');
    hm.classList.toggle('crit', crit);
    hm.style.opacity = '1';
    this.hitMarkerTimer = 0.11;
  }

  spawnBurst(x, y, z, colorHex, count = 14) {
    const maxCap = this.quality === 'low' ? 36 : this._maxFxParticles;
    const budget = Math.min(this.quality === 'low' ? Math.ceil(count * 0.5) : count, maxCap - this.fxParticles.length);
    if (budget <= 0) return;

    const geo = TS3D.WorldBuilder.geo('fx_part', () => new THREE.BoxGeometry(0.18, 0.18, 0.18));
    const mat = TS3D.WorldBuilder.basicMat(colorHex);
    for (let i = 0; i < budget; i++) {
      let m = this._fxPool.pop();
      if (!m) {
        m = new THREE.Mesh(geo, mat);
        this.fxGroup.add(m);
      } else {
        m.material = mat;
        m.visible = true;
      }
      m.position.set(x, y, z);
      m.scale.setScalar(1);
      const ang = Math.random() * Math.PI * 2;
      const spd = 2.5 + Math.random() * 8;
      this.fxParticles.push({
        mesh: m,
        vx: Math.cos(ang) * spd, vy: 2.5 + Math.random() * 6, vz: Math.sin(ang) * spd,
        life: 0.32 + Math.random() * 0.30,
      });
    }
  }

  spawnBoltLine(p1, p2, colorHex = 0xd8b4fe) {
    const geo = new THREE.BufferGeometry().setFromPoints([p1, p2]);
    const line = new THREE.Line(geo, TS3D.WorldBuilder.lineMat(colorHex));
    line.userData.disposeGeo = true;
    this.fxGroup.add(line);
    this.bolts3d.push({ line, life: 0.22 });
  }

  spawnFloatingText(x, y, z, text, color) {
    const el = document.createElement('div');
    el.className = 'dmg-float';
    el.textContent = text;
    el.style.color = color;
    this.worldLabels.appendChild(el);
    this.floatingTexts.push({ el, x, y, z, life: 0.72 });
  }

  // ── Main 60 FPS Loop (Throttled Radar + Live FPS Meter + Zero Idle Work) ──
  loop(now) {
    requestAnimationFrame((t) => this.loop(t));
    if (document.hidden) { this._lastTime = now; return; }

    const dt = Math.min(0.05, (now - this._lastTime) / 1000);
    this._lastTime = now;
    const tSec = now / 1000;

    // Live FPS Counter (updates twice per second)
    this._fpsFrames++;
    if (now - this._fpsTime >= 500) {
      const fps = Math.round((this._fpsFrames * 1000) / (now - this._fpsTime));
      this._fpsFrames = 0;
      this._fpsTime = now;
      const fpsEl = document.getElementById('hudFps');
      const chip = document.getElementById('fpsChip');
      if (fpsEl) fpsEl.textContent = String(fps);
      if (chip) {
        chip.classList.toggle('warn', fps < 45 && fps >= 25);
        chip.classList.toggle('low', fps < 25);
      }
    }

    if (this.screen === 'game' && !this.paused) {
      this.updatePlayer(dt, tSec);
      this.updateGameplay(dt, tSec);
      this.updateCrosshairTargeting();
    } else if (this.screen === 'menu') {
      const W = TS3D.CONFIG.GRID_W * TS3D.CONFIG.TILE;
      const H = TS3D.CONFIG.GRID_H * TS3D.CONFIG.TILE;
      this.camera.position.set(W / 2 + Math.cos(tSec * 0.16) * 26, 17, H / 2 + Math.sin(tSec * 0.16) * 22);
      this.camera.lookAt(W / 2, 1.5, H / 2);
      this.weaponMesh.visible = false;
    }

    this.updateFX(dt, tSec);
    if (this.floatingTexts.length > 0) this.updateFloatingLabels();

    // Throttle 2D Radar redraw to ~12 FPS (huge CPU/compositor savings!)
    this._radarAcc += dt;
    if (this._radarAcc >= 0.08) {
      this._radarAcc = 0;
      this.drawRadar();
    }

    this.renderer.render(this.scene, this.camera);
  }

  updatePlayer(dt, tSec) {
    this.weaponMesh.visible = true;
    const p = this.player;

    // Arrow key rotation support (always available)
    if (this.keys['arrowleft'])  p.yaw += 2.4 * dt;
    if (this.keys['arrowright']) p.yaw -= 2.4 * dt;
    if (this.keys['arrowup'])    p.pitch = Math.min(1.15, p.pitch + 1.6 * dt);
    if (this.keys['arrowdown'])  p.pitch = Math.max(-1.25, p.pitch - 1.6 * dt);

    // Smooth Edge-Turn Assist when Pointer Lock is blocked by a sandboxed iframe (e.g. Streamlit Cloud)
    // Allows continuous 360° turning around rooms without ever hitting a wall with the OS cursor!
    if (this.fpsActive && !this.pointerLocked) {
      const edgeZone = 0.12;
      if (p.cursorNormX < edgeZone) {
        const strength = (edgeZone - p.cursorNormX) / edgeZone;
        p.yaw += 2.4 * p.mouseSens * strength * dt;
      } else if (p.cursorNormX > 1 - edgeZone) {
        const strength = (p.cursorNormX - (1 - edgeZone)) / edgeZone;
        p.yaw -= 2.4 * p.mouseSens * strength * dt;
      }
    }

    // Apply clean FPS Euler orientation with ZERO roll (fixes any roll left over from menu lookAt!)
    this.camera.rotation.set(p.pitch, p.yaw, 0, 'YXZ');
    this.camera.updateMatrixWorld(true);

    // Compute ground-projected Forward & Right directly from the camera's true world direction
    // Guarantees: W = Forward (toward crosshair), S = Back, D = Right, A = Left
    const camFwd = this._v3a;
    this.camera.getWorldDirection(camFwd);
    camFwd.y = 0;
    if (camFwd.lengthSq() > 1e-6) camFwd.normalize();
    else camFwd.set(-Math.sin(p.yaw), 0, -Math.cos(p.yaw));

    const camRight = this._v3b.crossVectors(camFwd, this._v3up).normalize();

    let fwd = 0, strafe = 0;
    if (this.keys['w']) fwd += 1;
    if (this.keys['s']) fwd -= 1;
    if (this.keys['d']) strafe += 1;
    if (this.keys['a']) strafe -= 1;

    const speedBonus = this.upgrades.includes('rapid_trigger') ? 1.15 : 1.0;
    const moveSpd = (this.keys['shift'] ? TS3D.CONFIG.SPRINT_SPEED : TS3D.CONFIG.WALK_SPEED) * speedBonus;
    let moving = false;

    if (fwd !== 0 || strafe !== 0) {
      moving = true;
      const moveVec = this._v3c.set(0, 0, 0)
        .addScaledVector(camFwd, fwd)
        .addScaledVector(camRight, strafe);
      if (moveVec.lengthSq() > 1e-6) moveVec.normalize();
      const W = TS3D.CONFIG.GRID_W * TS3D.CONFIG.TILE;
      const H = TS3D.CONFIG.GRID_H * TS3D.CONFIG.TILE;
      p.x = Math.max(1.2, Math.min(W - 1.2, p.x + moveVec.x * moveSpd * dt));
      p.z = Math.max(1.2, Math.min(H - 1.2, p.z + moveVec.z * moveSpd * dt));
    }

    // Jump & Gravity
    if (this.keys[' '] && p.onGround) { p.vy = 8.4; p.onGround = false; }
    p.vy -= 24.0 * dt;
    p.y += p.vy * dt;
    if (p.y <= TS3D.CONFIG.PLAYER_HEIGHT) { p.y = TS3D.CONFIG.PLAYER_HEIGHT; p.vy = 0; p.onGround = true; }

    // Classic DOOM Head-Bob & Weapon Sway
    if (moving && p.onGround) p.bobPhase += dt * (this.keys['shift'] ? 13.5 : 9.8);
    const bobY = moving && p.onGround ? Math.sin(p.bobPhase) * 0.085 : 0;
    const bobX = moving && p.onGround ? Math.cos(p.bobPhase * 0.5) * 0.05 : 0;

    this.camera.position.set(p.x, p.y + bobY, p.z);

    // Weapon Recoil & Crystal Spin
    p.fireCd = Math.max(0, p.fireCd - dt);
    p.recoil = Math.max(0, p.recoil - dt * 6.5);
    p.flashTimer = Math.max(0, p.flashTimer - dt);

    const wu = this.weaponMesh.userData;
    this.weaponMesh.position.set(
      wu.basePos.x + bobX * 0.45,
      wu.basePos.y - Math.abs(bobY) * 0.4 + p.recoil * 0.03,
      wu.basePos.z + p.recoil * 0.14
    );
    this.weaponMesh.rotation.x = p.recoil * 0.15;
    wu.crystal.rotation.y = tSec * 3.2;
    wu.flashLight.intensity = p.flashTimer > 0 ? 5.0 : 0;
    wu.flashMesh.material.opacity = p.flashTimer > 0 ? 0.9 : 0;

    if (this.mouseDownLeft && this.fpsActive) this.firePlayerWeapon();
  }

  updateGameplay(dt, tSec) {
    const T = TS3D.CONFIG.TILE;

    // Spell Cooldowns & Active Global Spells
    for (const k of ['meteor', 'blizzard', 'edict']) {
      if (this.spellCooldowns[k] > 0) this.spellCooldowns[k] = Math.max(0, this.spellCooldowns[k] - dt);
    }
    if (this.blizzardTimer > 0) {
      this.blizzardTimer = Math.max(0, this.blizzardTimer - dt);
      this.blizzardTick += dt;
      if (this.blizzardTick >= 0.65) {
        this.blizzardTick = 0;
        const dmg = 24 + this.wave * 6;
        for (const e of this.enemies) {
          if (!e.alive) continue;
          e.slowFactor = Math.min(e.slowFactor, e.boss ? 0.5 : 0.25);
          e.slowTimer = Math.max(e.slowTimer, 1.0);
          this.applyDamage(e, dmg, 'magic');
        }
      }
    }
    if (this.edictTimer > 0) this.edictTimer = Math.max(0, this.edictTimer - dt);

    // Falling 3D Meteors
    for (let i = this.meteors.length - 1; i >= 0; i--) {
      const m = this.meteors[i];
      if (m.delay > 0) { m.delay -= dt; continue; }
      m.t += dt / 0.45;
      const p = Math.min(1, m.t), ease = p * p;
      m.mesh.position.set(m.sx + (m.tx - m.sx) * ease, m.sy * (1 - ease), m.sz + (m.tz - m.sz) * ease);
      m.mesh.rotation.x += dt * 8;
      if (p >= 1) {
        this.fxGroup.remove(m.mesh);
        this.audio.playExplosion();
        this.spawnBurst(m.tx, 0.8, m.tz, 0xff7b24, 28);
        const rad = TS3D.CONFIG.SPELLS.meteor.radius;
        for (const e of this.enemies) {
          if (e.alive && Math.hypot(e.x - m.tx, e.z - m.tz) <= rad) this.applyDamage(e, m.dmg, 'magic');
        }
        // Spawn glowing lava crater
        const cr = new THREE.Mesh(
          TS3D.WorldBuilder.geo('fx_crater', () => new THREE.CylinderGeometry(2.6, 2.8, 0.12, 12)),
          new THREE.MeshBasicMaterial({ color: 0xff5a14, transparent: true, opacity: 0.78 })
        );
        cr.userData.disposeMat = true;
        cr.position.set(m.tx, 0.16, m.tz);
        this.fxGroup.add(cr);
        this.lavaCraters.push({ mesh: cr, x: m.tx, z: m.tz, life: 4.0, tick: 0 });
        this.meteors.splice(i, 1);
      }
    }

    // Lava Crater DoT
    for (let i = this.lavaCraters.length - 1; i >= 0; i--) {
      const c = this.lavaCraters[i];
      c.life -= dt; c.tick += dt;
      c.mesh.material.opacity = Math.min(0.78, c.life * 0.4);
      if (c.tick >= 0.45) {
        c.tick = 0;
        for (const e of this.enemies) {
          if (e.alive && Math.hypot(e.x - c.x, e.z - c.z) <= 3.2) this.applyDamage(e, 28 + this.wave * 6, 'magic');
        }
      }
      if (c.life <= 0) { c.mesh.material.dispose(); this.fxGroup.remove(c.mesh); this.lavaCraters.splice(i, 1); }
    }

    // Spawn Enemies
    if (this.waveActive && this.spawnQueue.length > 0) {
      this.spawnTimer -= dt;
      if (this.spawnTimer <= 0) {
        this.spawnEnemy(this.spawnQueue.shift());
        this.spawnTimer = Math.max(0.32, 0.88 - this.wave * 0.03);
      }
    }

    // Move & Animate Enemies
    const lastIdx = this.path.length - 1;
    const midSpawns = [];
    for (const e of this.enemies) {
      if (!e.alive) continue;
      if (e.slowTimer > 0) { e.slowTimer -= dt; if (e.slowTimer <= 0) e.slowFactor = 1; }
      if (e.hitFlash > 0) {
        e.hitFlash = Math.max(0, e.hitFlash - dt);
        e.mesh.userData.bodyMat.emissive.setHex(e.hitFlash > 0 ? 0xffffff : 0x000000);
        e.mesh.userData.bodyMat.emissiveIntensity = e.hitFlash > 0 ? 0.8 : 0;
      }
      if (e.regenPct > 0 && e.hp < e.hpMax) e.hp = Math.min(e.hpMax, e.hp + e.hpMax * e.regenPct * dt);

      if (e.summoner && this.blizzardTimer <= 0) {
        e.summonTimer -= dt;
        if (e.summonTimer <= 0) {
          e.summonTimer = e.summonCd;
          this.spawnBurst(e.x, 1.5, e.z, 0x4ade80, 14);
          midSpawns.push({ type: 'skeleton', idx: e.pathIdx, prog: Math.min(0.9, e.progress + 0.14) });
          midSpawns.push({ type: 'skeleton', idx: e.pathIdx, prog: Math.max(0, e.progress - 0.12) });
        }
      }

      if (e.stunsTowers && this.towers.length > 0 && this.blizzardTimer <= 0) {
        e.breathTimer -= dt;
        if (e.breathTimer <= 0) {
          e.breathTimer = 5.4;
          let best = null, bd = 14;
          for (const tw of this.towers) {
            if (tw.stunTimer > 0) continue;
            const d = Math.hypot(tw.x - e.x, tw.z - e.z);
            if (d < bd) { bd = d; best = tw; }
          }
          if (best) {
            best.stunTimer = 2.6;
            this.spawnBoltLine(new THREE.Vector3(e.x, e.y + 1.5, e.z), new THREE.Vector3(best.x, 2.2, best.z), 0xff5a1f);
            this.spawnBurst(best.x, 2.4, best.z, 0xff7b24, 16);
          }
        }
      }

      e.progress += (e.speed / T) * e.slowFactor * dt;
      while (e.progress >= 1 && e.pathIdx < lastIdx) { e.progress -= 1; e.pathIdx++; }

      if (e.pathIdx >= lastIdx) {
        e.alive = false;
        if (e.mesh.userData.bodyMat) e.mesh.userData.bodyMat.dispose();
        this.enemyGroup.remove(e.mesh);
        this.lives = Math.max(0, this.lives - e.lives);
        this.audio.playGateHit();
        this.flashScreen('rgba(239, 68, 68, 0.42)');
        this.log(`🚨 ${e.name} invadiu o castelo! (-${e.lives} vida)`, 'danger');
        if (this.lives <= 0) { this.endGame(false); return; }
        continue;
      }

      const [c1, r1] = this.path[e.pathIdx], [c2, r2] = this.path[e.pathIdx + 1];
      e.x = (c1 + (c2 - c1) * e.progress + 0.5) * T;
      e.z = (r1 + (r2 - r1) * e.progress + 0.5) * T;
      const bob = Math.abs(Math.sin(tSec * (5 + e.speed) + e.id)) * 0.25;
      e.mesh.position.set(e.x, e.y + bob, e.z);
      e.mesh.rotation.y = Math.atan2(c2 - c1, r2 - r1);

      if (e.mesh.userData.wings) {
        const fl = Math.sin(tSec * 9 + e.id) * 0.6;
        for (const w of e.mesh.userData.wings) w.pivot.rotation.z = w.side * fl;
      }
    }
    for (const s of midSpawns) this.spawnEnemy(s.type, s.idx, s.prog);

    // Update & Fire 3D Towers
    for (const tw of this.towers) {
      tw.cooldown = Math.max(0, tw.cooldown - dt);
      if (tw.stunTimer > 0) { tw.stunTimer = Math.max(0, tw.stunTimer - dt); continue; }
      const head = tw.mesh.userData.head;
      if (head.userData.spinMesh) {
        head.userData.spinMesh.rotation.y += dt * 2.4;
        head.userData.spinRing.rotation.x += dt * 1.8;
      }
      if (head.userData.spinSelf) head.rotation.y += dt * 1.5;

      const stats = this.getTowerStats(tw);
      let target = null, bestProg = -1;
      for (const e of this.enemies) {
        if (!e.alive) continue;
        if (Math.hypot(e.x - tw.x, e.z - tw.z) <= stats.range && (e.pathIdx + e.progress) > bestProg) {
          bestProg = e.pathIdx + e.progress; target = e;
        }
      }
      if (!target) continue;

      if (!head.userData.spinSelf && !head.userData.spinMesh) {
        head.rotation.y = Math.atan2(target.x - tw.x, target.z - tw.z);
      }
      if (tw.cooldown > 0) continue;

      tw.cooldown = 1 / stats.fireRate;
      this.audio.playTowerShoot(tw.type);
      const spec = TS3D.CONFIG.TOWERS[tw.type];
      for (let s = 0; s < stats.shots; s++) {
        const start = new THREE.Vector3(tw.x + (s === 1 ? 0.35 : 0), tw.mesh.userData.muzzleY, tw.z);
        const m = new THREE.Mesh(
          TS3D.WorldBuilder.geo(tw.type === 'cannon' ? 'proj_can' : 'proj_tw', () => new THREE.SphereGeometry(tw.type === 'cannon' ? 0.28 : 0.16, 6, 6)),
          TS3D.WorldBuilder.basicMat(spec.color)
        );
        m.position.copy(start);
        this.fxGroup.add(m);
        this.projectiles.push({
          fromPlayer: false, type: tw.type, pos: start, target,
          speed: spec.projSpeed, mesh: m, color: spec.color, stats, alive: true,
        });
      }
    }

    // Move Projectiles (Player FPS Bolts & Tower Projectiles)
    for (const pr of this.projectiles) {
      if (!pr.alive) continue;
      if (pr.fromPlayer) {
        pr.life -= dt;
        pr.pos.addScaledVector(pr.vel, dt);
        pr.mesh.position.copy(pr.pos);
        if (pr.life <= 0 || pr.pos.y <= 0.05) {
          if (pr.pos.y <= 0.05) this.spawnBurst(pr.pos.x, 0.2, pr.pos.z, pr.color, 6);
          pr.alive = false; this.fxGroup.remove(pr.mesh); continue;
        }
        // Check hit against 3D enemies
        for (const e of this.enemies) {
          if (!e.alive) continue;
          const cx = e.x, cy = e.y + 1.15 * e.scale, cz = e.z;
          const d = Math.hypot(pr.pos.x - cx, pr.pos.y - cy, pr.pos.z - cz);
          if (d <= 1.15 * e.scale) {
            const isCrit = pr.pos.y > e.y + 1.45 * e.scale;
            this.applyDamage(e, pr.damage, pr.dmgType, true, isCrit);
            if (pr.explosive) {
              this.spawnBurst(pr.pos.x, pr.pos.y, pr.pos.z, 0xff6b2b, 14);
              for (const o of this.enemies) {
                if (o.alive && o !== e && Math.hypot(o.x - e.x, o.z - e.z) <= 4.5) {
                  this.applyDamage(o, Math.round(pr.damage * 0.55), 'magic', false, false);
                }
              }
            } else {
              this.spawnBurst(pr.pos.x, pr.pos.y, pr.pos.z, pr.color, 7);
            }
            pr.alive = false; this.fxGroup.remove(pr.mesh); break;
          }
        }
      } else {
        if (!pr.target || !pr.target.alive) {
          pr.alive = false; this.fxGroup.remove(pr.mesh); continue;
        }
        const tx = pr.target.x, ty = pr.target.y + 1.1 * pr.target.scale, tz = pr.target.z;
        const dx = tx - pr.pos.x, dy = ty - pr.pos.y, dz = tz - pr.pos.z;
        const dist = Math.hypot(dx, dy, dz);
        const step = pr.speed * dt;
        if (dist <= step + 0.4) {
          this.onTowerProjectileHit(pr, tx, ty, tz);
          pr.alive = false; this.fxGroup.remove(pr.mesh);
        } else {
          pr.pos.x += (dx / dist) * step; pr.pos.y += (dy / dist) * step; pr.pos.z += (dz / dist) * step;
          pr.mesh.position.copy(pr.pos);
        }
      }
    }

    this.projectiles = this.projectiles.filter(p => p.alive);
    this.enemies = this.enemies.filter(e => e.alive);

    // Wave Clear Check
    if (this.waveActive && this.spawnQueue.length === 0 && this.enemies.length === 0) {
      this.waveActive = false;
      this.audio.setMood('calm');
      const bonus = 55 + this.wave * 18;
      this.gold += bonus;
      this.score += bonus * 5;
      this.audio.playWaveClear();
      this.log(`🏆 ONDA ${this.wave} CONCLUÍDA! Bônus +${bonus}g`, 'gold');
      if (this.wave >= TS3D.CONFIG.MAX_WAVES) { this.endGame(true); return; }
      const avail = TS3D.CONFIG.UPGRADES.filter(u => !this.upgrades.includes(u.id));
      if (avail.length > 0) this.openUpgradeModal(avail);
      this.renderHotbar();
    }

    this.syncBossBar();
    this._spellUiAcc += dt;
    if (this._spellUiAcc >= 0.12) {
      this._spellUiAcc = 0;
      this.syncSpellBar();
    }
    this.syncHUD();
  }

  onTowerProjectileHit(pr, tx, ty, tz) {
    const s = pr.stats;
    const primary = pr.target && pr.target.alive ? pr.target : null;
    if (primary) {
      this.applyDamage(primary, s.damage, s.dmgType);
      if (s.slow > 0 && primary.alive) {
        primary.slowFactor = Math.min(primary.slowFactor, 1 - s.slow);
        primary.slowTimer = Math.max(primary.slowTimer, s.slowDur);
      }
    }
    if (s.splash > 0) {
      if (pr.type === 'cannon') this.audio.playExplosion();
      this.spawnBurst(tx, ty, tz, pr.color, pr.type === 'cannon' ? 20 : 12);
      const sdmg = Math.round(s.damage * s.splashRatio);
      for (const e of this.enemies) {
        if (e.alive && e !== primary && Math.hypot(e.x - tx, e.z - tz) <= s.splash) {
          this.applyDamage(e, sdmg, s.dmgType);
        }
      }
    } else {
      this.spawnBurst(tx, ty, tz, pr.color, 6);
    }
    if (s.chain > 0) {
      let prev = new THREE.Vector3(tx, ty, tz);
      const seen = new Set(primary ? [primary] : []);
      let jumps = 0;
      for (const e of this.enemies) {
        if (!e.alive || seen.has(e)) continue;
        if (Math.hypot(e.x - prev.x, e.z - prev.z) <= 9.5) {
          const nxt = new THREE.Vector3(e.x, e.y + 1.2, e.z);
          this.spawnBoltLine(prev, nxt, 0xd8b4fe);
          this.applyDamage(e, Math.round(s.damage * 0.65), 'magic');
          seen.add(e); prev = nxt;
          if (++jumps >= s.chain) break;
        }
      }
    }
  }

  updateFX(dt, tSec) {
    if (this.hitMarkerTimer > 0) {
      this.hitMarkerTimer -= dt;
      if (this.hitMarkerTimer <= 0) document.getElementById('hitMarker').style.opacity = '0';
    }

    for (let i = this.fxParticles.length - 1; i >= 0; i--) {
      const p = this.fxParticles[i];
      p.life -= dt;
      p.vy -= 18 * dt;
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y = Math.max(0.1, p.mesh.position.y + p.vy * dt);
      p.mesh.position.z += p.vz * dt;
      p.mesh.scale.setScalar(Math.max(0.01, p.life * 2.2));
      if (p.life <= 0) {
        p.mesh.visible = false;
        this._fxPool.push(p.mesh);
        this.fxParticles.splice(i, 1);
      }
    }

    for (let i = this.bolts3d.length - 1; i >= 0; i--) {
      this.bolts3d[i].life -= dt;
      if (this.bolts3d[i].life <= 0) {
        this.bolts3d[i].line.geometry.dispose();
        this.fxGroup.remove(this.bolts3d[i].line);
        this.bolts3d.splice(i, 1);
      }
    }

    // Flickering Scenery Lights (Volcanoes, Ruin Arches, Crystals)
    for (const pr of this.props) {
      if (!pr.mesh) continue;
      if (pr.mesh.userData.animLight) {
        pr.mesh.userData.animLight.intensity = 1.4 + Math.sin(tSec * 7 + pr.seed) * 0.35;
      }
      if (pr.mesh.userData.animMesh) {
        pr.mesh.userData.animMesh.rotation.y = tSec * 3;
      }
    }

    // Gently drift Anime Skydome clouds & stars
    if (this.skyDome) this.skyDome.rotation.y += dt * 0.008;

    // Atmospheric embers / snow
    if (this.atmoPoints) {
      const biome = TS3D.CONFIG.BIOMES[this.biomeId] || TS3D.CONFIG.BIOMES.ruins;
      const arr = this.atmoPoints.geometry.attributes.position.array;
      const dirY = this.blizzardTimer > 0 ? -4.5 : biome.particleDirY;
      for (let i = 0; i < arr.length; i += 3) {
        arr[i]     += Math.sin(tSec + i) * 0.6 * dt;
        arr[i + 1] += dirY * 1.4 * dt;
        if (arr[i + 1] > 14) arr[i + 1] = 0.4;
        if (arr[i + 1] < 0.2) arr[i + 1] = 13.5;
      }
      this.atmoPoints.geometry.attributes.position.needsUpdate = true;
    }
  }

  updateFloatingLabels() {
    const W = window.innerWidth, H = window.innerHeight;
    for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
      const f = this.floatingTexts[i];
      f.life -= 0.016;
      f.y += 0.032;
      if (f.life <= 0) { f.el.remove(); this.floatingTexts.splice(i, 1); continue; }
      const v = this._v3a.set(f.x, f.y, f.z).project(this.camera);
      if (v.z > 1) { f.el.style.display = 'none'; continue; }
      f.el.style.display = 'block';
      f.el.style.left = `${(v.x * 0.5 + 0.5) * W}px`;
      f.el.style.top = `${(-v.y * 0.5 + 0.5) * H}px`;
      f.el.style.opacity = String(Math.min(1, f.life * 2));
    }
  }

  // ── Live Top-Right 2D Tactical Radar (Minimap) ──
  drawRadar() {
    const ctx = this.radarCtx;
    const W = this.radarCanvas.width, H = this.radarCanvas.height;
    const cw = W / TS3D.CONFIG.GRID_W, ch = H / TS3D.CONFIG.GRID_H;
    const T = TS3D.CONFIG.TILE;

    ctx.fillStyle = '#070a12';
    ctx.fillRect(0, 0, W, H);

    // Road
    ctx.fillStyle = '#333a4f';
    for (const [c, r] of this.path) ctx.fillRect(c * cw + 1, r * ch + 1, cw - 2, ch - 2);

    // Scenery dots
    ctx.fillStyle = 'rgba(120, 145, 130, 0.35)';
    for (const pr of this.props) {
      ctx.beginPath(); ctx.arc((pr.col + 0.5) * cw, (pr.row + 0.5) * ch, 2.5, 0, Math.PI * 2); ctx.fill();
    }

    // Portal & Castle
    const [sc, sr] = this.path[0], [ec, er] = this.path[this.path.length - 1];
    ctx.fillStyle = '#34d399'; ctx.fillRect(sc * cw + 2, sr * ch + 2, cw - 4, ch - 4);
    ctx.fillStyle = '#ef4444'; ctx.fillRect(ec * cw + 2, er * ch + 2, cw - 4, ch - 4);

    // Towers
    for (const tw of this.towers) {
      ctx.fillStyle = '#ffd966';
      ctx.beginPath(); ctx.arc((tw.col + 0.5) * cw, (tw.row + 0.5) * ch, 3.6, 0, Math.PI * 2); ctx.fill();
    }

    // Enemies
    for (const e of this.enemies) {
      if (!e.alive) continue;
      const rx = (e.x / T) * cw, ry = (e.z / T) * ch;
      ctx.fillStyle = e.boss ? '#c084fc' : '#ff4d4d';
      ctx.beginPath(); ctx.arc(rx, ry, e.boss ? 4.8 : 2.6, 0, Math.PI * 2); ctx.fill();
    }

    // Player Position + View Cone (DOOM Marine Arrow)
    const px = (this.player.x / T) * cw;
    const py = (this.player.z / T) * ch;
    const lookAngle = Math.atan2(-Math.cos(this.player.yaw), -Math.sin(this.player.yaw));

    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(lookAngle);
    ctx.fillStyle = 'rgba(56, 217, 245, 0.22)';
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, 26, -0.55, 0.55); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#38d9f5';
    ctx.beginPath(); ctx.moveTo(6.5, 0); ctx.lineTo(-4.5, -4); ctx.lineTo(-2.5, 0); ctx.lineTo(-4.5, 4); ctx.closePath(); ctx.fill();
    ctx.restore();
  }

  // ── UI Sync & Modals ──
  openUpgradeModal(avail) {
    this.screen = 'upgrade'; this.fpsActive = false; this.mouseDownLeft = false; this._suppressUnlockPause = true;
    if (document.pointerLockElement) try { document.exitPointerLock(); } catch(e) {}
    setTimeout(() => { this._suppressUnlockPause = false; }, 150);
    this.updateLockHint();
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
        this.renderRelics();
        this.renderHotbar();
        this.syncHUD();
        this.updateLockHint();
      };
      grid.appendChild(btn);
    });
    document.getElementById('upgradeWaveInfo').textContent = `Onda ${this.wave} superada · Ouro: ${this.gold}g · Score: ${this.score.toLocaleString('pt-BR')}`;
    document.getElementById('upgradeModal').classList.remove('hidden');
  }

  endGame(victory) {
    this.screen = victory ? 'victory' : 'gameover'; this.fpsActive = false; this.mouseDownLeft = false; this._suppressUnlockPause = true;
    this.waveActive = false;
    this.audio.setMood('calm');
    if (document.pointerLockElement) try { document.exitPointerLock(); } catch(e) {}
    setTimeout(() => { this._suppressUnlockPause = false; }, 150);
    this.updateLockHint();
    if (this.score > this.highScore) {
      this.highScore = this.score;
      localStorage.setItem('ts_doom3d_highscore', String(this.highScore));
    }
    document.getElementById('endTitle').textContent = victory ? '🏆 VITÓRIA NA CIDADELA 3D 🏆' : '💀 RUÍNAS CAÍDAS 💀';
    document.getElementById('endTitle').style.color = victory ? '#ffd966' : '#ef4444';
    document.getElementById('endSub').textContent = victory
      ? 'Você sobreviveu na linha de frente contra o Senhor Lich e o Dragão Ancião!'
      : 'As trevas atravessaram o portão do castelo.';
    document.getElementById('endStats').innerHTML = `
      <div class="stat-chip"><span class="lbl">Onda</span><span class="val">${this.wave}/${TS3D.CONFIG.MAX_WAVES}</span></div>
      <div class="stat-chip score"><span class="lbl">Score</span><span class="val">${this.score.toLocaleString('pt-BR')}</span></div>
      <div class="stat-chip"><span class="lbl">Recorde</span><span class="val">${this.highScore.toLocaleString('pt-BR')}</span></div>
      <div class="stat-chip"><span class="lbl">Abates</span><span class="val">${this.kills}</span></div>
    `;
    document.getElementById('playerNameInput').value = this.lb.getSavedPlayerName();
    const sBtn = document.getElementById('btnSubmitScore');
    sBtn.disabled = false; sBtn.textContent = '🏆 Registrar no Ranking';
    document.getElementById('submitFeedback').textContent = '';
    document.getElementById('endModal').classList.remove('hidden');
  }

  async openLeaderboard() {
    this.fpsActive = false; this._suppressUnlockPause = true;
    if (document.pointerLockElement) try { document.exitPointerLock(); } catch(e) {}
    setTimeout(() => { this._suppressUnlockPause = false; }, 150);
    this.updateLockHint();
    document.getElementById('leaderboardModal').classList.remove('hidden');
    const tbody = document.getElementById('lbBody');
    const status = document.getElementById('lbStatus');
    tbody.innerHTML = '<tr><td colspan="5" style="text-align:center;color:var(--text-dim);">Carregando...</td></tr>';
    const { mode, rows, error } = await this.lb.fetchTopScores(15);
    status.className = `lb-status ${mode === 'global' ? '' : 'local'}`;
    status.textContent = mode === 'global' ? '🌐 Ranking Global Online (Supabase)' : `💾 Ranking Local${error ? ' · ' + error : ''}`;
    const icons = { ruins: '🏰 Ruínas', volcanic: '🌋 Abismo', glacial: '❄️ Glacial' };
    tbody.innerHTML = (rows || []).map((r, i) => `
      <tr>
        <td>${i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : '#' + (i + 1)}</td>
        <td>${String(r.player_name || 'Anônimo').replace(/</g, '&lt;')}</td>
        <td style="font-family:Cinzel,serif;font-weight:700;">${Number(r.score || 0).toLocaleString('pt-BR')}</td>
        <td>Onda ${r.wave || 0}/15</td>
        <td>${icons[r.biome] || '🏰 Ruínas'}</td>
      </tr>
    `).join('') || '<tr><td colspan="5" style="text-align:center;">Nenhum registro ainda.</td></tr>';
  }

  hideAllModals() {
    ['menuModal', 'pauseModal', 'upgradeModal', 'endModal', 'leaderboardModal'].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.classList.add('hidden');
    });
  }

  updateLockHint() {
    const el = document.getElementById('lockHint');
    el.classList.toggle('hidden', this.screen !== 'game' || this.paused || this.fpsActive);
    this.canvas.classList.toggle('fps-active', this.screen === 'game' && !this.paused && this.fpsActive);
  }

  openPauseMenu() {
    if (this.screen !== 'game') return;
    this.paused = true;
    this.fpsActive = false;
    this.mouseDownLeft = false;
    this.keys = {};
    this._suppressUnlockPause = true;
    if (document.pointerLockElement) {
      try { document.exitPointerLock(); } catch (e) {}
    }
    setTimeout(() => { this._suppressUnlockPause = false; }, 120);
    document.getElementById('pauseBiomeSelect').value = this.biomeId;
    document.getElementById('pauseModal').classList.remove('hidden');
    this.updateLockHint();
  }

  closePauseMenu(reLock = true) {
    if (this.screen !== 'game') return;
    this.paused = false;
    document.getElementById('pauseModal').classList.add('hidden');
    if (reLock) this.requestFPSLock();
    else this.updateLockHint();
  }

  togglePauseMenu() {
    if (this.screen !== 'game') return;
    const now = performance.now();
    if (now - this._lastEscTime < 180) return;
    this._lastEscTime = now;
    if (this.paused) this.closePauseMenu(true);
    else this.openPauseMenu();
  }

  log(msg, cls = '') {
    this.logs.unshift({ msg, cls });
    if (this.logs.length > 5) this.logs.pop();
    const wrap = document.getElementById('combatFeed');
    wrap.innerHTML = this.logs.map(l => `<div class="feed-line ${l.cls}">${l.msg}</div>`).join('');
  }

  renderHotbar() {
    const wrap = document.getElementById('towerHotbar');
    wrap.innerHTML = '';
    Object.values(TS3D.CONFIG.TOWERS).forEach(t => {
      const cost = this.getCost(t.cost);
      const sel = this.selectedTowerType === t.id;
      const btn = document.createElement('button');
      btn.className = `tower-slot ${sel ? 'selected' : ''} ${this.gold < cost ? 'disabled' : ''}`;
      btn.innerHTML = `<span class="hk">${t.key}</span><span class="ico">${t.icon}</span><span class="nm">${t.name}</span><span class="cs">${cost}g</span>`;
      btn.onclick = () => { this.selectedTowerType = sel ? null : t.id; this.renderHotbar(); };
      wrap.appendChild(btn);
    });
  }

  renderRelics() {
    const wrap = document.getElementById('relicStrip');
    wrap.innerHTML = this.upgrades.map(id => {
      const u = TS3D.CONFIG.UPGRADES.find(x => x.id === id);
      return u ? `<span class="relic-pill">${u.icon} ${u.name}</span>` : '';
    }).join('');
  }

  syncBossBar() {
    const bar = document.getElementById('bossBar');
    const boss = this.enemies.find(e => e.alive && e.boss);
    if (!boss) { bar.classList.add('hidden'); return; }
    bar.classList.remove('hidden');
    document.getElementById('bossName').textContent = `☠️ ${boss.name} — ${boss.bossTitle}`;
    document.getElementById('bossHpText').textContent = `${Math.max(0, Math.round(boss.hp)).toLocaleString('pt-BR')} / ${boss.hpMax.toLocaleString('pt-BR')}`;
    document.getElementById('bossHpFill').style.width = `${Math.max(0, (boss.hp / boss.hpMax) * 100)}%`;
    document.getElementById('bossShieldFill').style.width = boss.shieldMax > 0 ? `${Math.min(100, (boss.shieldHp / boss.shieldMax) * 100)}%` : '0%';
  }

  syncSpellBar() {
    for (const id of ['meteor', 'blizzard', 'edict']) {
      const btn = document.getElementById(`spell_${id}`);
      const cd = this.spellCooldowns[id];
      const maxCd = TS3D.CONFIG.SPELLS[id].cooldown;
      btn.classList.toggle('on-cd', cd > 0);
      btn.disabled = cd > 0;
      document.getElementById(`spellCd_${id}`).style.width = cd > 0 ? `${Math.min(100, (cd / maxCd) * 100)}%` : '0%';
      document.getElementById(`spellSt_${id}`).textContent = cd > 0 ? `${Math.ceil(cd)}s` : 'PRONTO';
    }
  }

  syncHUD() {
    const c = this._hudCache;
    const rem = this.waveActive ? (this.spawnQueue.length + this.enemies.length) : 0;
    const waveStr = `${this.wave}/${TS3D.CONFIG.MAX_WAVES}`;
    if (c.wave !== waveStr) { c.wave = waveStr; document.getElementById('hudWave').textContent = waveStr; }
    if (c.lives !== this.lives) { c.lives = this.lives; document.getElementById('hudLives').textContent = this.lives; }
    if (c.gold !== this.gold) { c.gold = this.gold; document.getElementById('hudGold').textContent = `${this.gold}g`; }
    if (c.score !== this.score) { c.score = this.score; document.getElementById('hudScore').textContent = this.score.toLocaleString('pt-BR'); }
    if (c.kills !== this.kills) { c.kills = this.kills; document.getElementById('hudKills').textContent = this.kills; }
    if (c.rem !== rem) { c.rem = rem; document.getElementById('hudRem').textContent = rem; }

    const wbState = `${this.waveActive}_${this.wave}`;
    if (c.wb !== wbState) {
      c.wb = wbState;
      const wb = document.getElementById('btnStartWave');
      wb.disabled = this.waveActive || this.wave >= TS3D.CONFIG.MAX_WAVES;
      wb.textContent = this.waveActive ? `⚔️ Onda ${this.wave}...` : `⚔️ [G] Onda ${Math.min(TS3D.CONFIG.MAX_WAVES, this.wave + 1)}`;
    }
  }

  requestFPSLock() {
    if (this.screen !== 'game' || this.paused) return;
    this.audio.unlock();
    // Immediately engage seamless 360° FPS mouse-look (works even inside Streamlit sandboxed iframes!)
    this.fpsActive = true;
    this.player.hasMousePos = false;
    this.updateLockHint();

    // Also request native Pointer Lock when supported & permitted by browser/iframe
    if (this.canvas.requestPointerLock) {
      try {
        const res = this.canvas.requestPointerLock();
        if (res && typeof res.catch === 'function') res.catch(() => {});
      } catch (e) {}
    }
  }

  bindEvents() {
    document.addEventListener('pointerlockchange', () => {
      const wasLocked = this.pointerLocked;
      this.pointerLocked = document.pointerLockElement === this.canvas;
      if (this.pointerLocked) {
        this.fpsActive = true;
        this.updateLockHint();
      } else if (wasLocked && this.screen === 'game' && !this.paused && !this._suppressUnlockPause) {
        // Browser consumed ESC to release Pointer Lock -> automatically open ESC Pause Menu!
        this.openPauseMenu();
      } else {
        this.updateLockHint();
      }
    });

    document.getElementById('lockHint').onclick = () => this.requestFPSLock();

    this.canvas.addEventListener('mousedown', (ev) => {
      if (this.screen !== 'game' || this.paused) return;
      this.audio.unlock();
      if (!this.fpsActive) this.requestFPSLock();
      if (ev.button === 0) {
        this.mouseDownLeft = true;
        this.firePlayerWeapon();
      } else if (ev.button === 2) {
        this.handleInteract();
      }
    });

    window.addEventListener('mouseup', (ev) => {
      if (ev.button === 0) this.mouseDownLeft = false;
    });

    this.canvas.addEventListener('contextmenu', (ev) => ev.preventDefault());

    window.addEventListener('mousemove', (ev) => {
      if (this.screen !== 'game' || this.paused || !this.fpsActive) return;

      const sens = 0.0024 * this.player.mouseSens;
      const ySign = this.player.invertY ? -1 : 1;

      if (this.pointerLocked) {
        this.player.yaw   -= ev.movementX * sens;
        this.player.pitch = Math.max(-1.25, Math.min(1.15, this.player.pitch - ev.movementY * sens * ySign));
      } else {
        // Seamless Free-Mouse 360° Look (works natively inside Streamlit iframe without holding clicks!)
        this.player.cursorNormX = ev.clientX / Math.max(1, window.innerWidth);
        if (!this.player.hasMousePos) {
          this.player.lastMouseX = ev.clientX;
          this.player.lastMouseY = ev.clientY;
          this.player.hasMousePos = true;
          return;
        }
        const dx = (typeof ev.movementX === 'number' && Math.abs(ev.movementX) < 180)
          ? ev.movementX
          : (ev.clientX - this.player.lastMouseX);
        const dy = (typeof ev.movementY === 'number' && Math.abs(ev.movementY) < 180)
          ? ev.movementY
          : (ev.clientY - this.player.lastMouseY);
        this.player.lastMouseX = ev.clientX;
        this.player.lastMouseY = ev.clientY;

        this.player.yaw   -= dx * sens * 1.45;
        this.player.pitch = Math.max(-1.25, Math.min(1.15, this.player.pitch - dy * sens * 1.25 * ySign));
      }
    });

    window.addEventListener('keydown', (ev) => {
      if (document.activeElement && document.activeElement.tagName === 'INPUT') return;
      const k = ev.key.toLowerCase();

      // ESC opens/closes Pause Menu (or closes Leaderboard modal if open)
      if (k === 'escape') {
        ev.preventDefault();
        const lbModal = document.getElementById('leaderboardModal');
        if (lbModal && !lbModal.classList.contains('hidden')) {
          lbModal.classList.add('hidden');
          return;
        }
        if (this.screen === 'game') this.togglePauseMenu();
        return;
      }

      this.keys[k] = true;
      if (this.screen !== 'game' || this.paused) return;

      if (k === ' ') ev.preventDefault();
      if (['1', '2', '3', '4', '5'].includes(k)) {
        const t = Object.values(TS3D.CONFIG.TOWERS)[Number(k) - 1];
        if (t) { this.selectedTowerType = this.selectedTowerType === t.id ? null : t.id; this.renderHotbar(); }
      } else if (k === '0' || k === 'tab') {
        ev.preventDefault();
        this.selectedTowerType = null; this.renderHotbar();
      } else if (k === 'f') {
        this.handleInteract();
      } else if (k === 'v') {
        this.handleSellAimedTower();
      } else if (k === 'g') {
        this.startWave();
      } else if (k === 'q') {
        this.triggerSpell('meteor');
      } else if (k === 'e') {
        this.triggerSpell('blizzard');
      } else if (k === 'r') {
        this.triggerSpell('edict');
      }
    });

    window.addEventListener('keyup', (ev) => { this.keys[ev.key.toLowerCase()] = false; });

    // HUD & Modal Buttons
    document.getElementById('btnStartCampaign').onclick = () => { this.resetCampaign(true); this.requestFPSLock(); };
    document.getElementById('btnPlayAgain').onclick = () => { this.resetCampaign(true); this.requestFPSLock(); };
    document.getElementById('btnBackMenu').onclick = () => {
      this.hideAllModals(); this.screen = 'menu';
      document.getElementById('menuModal').classList.remove('hidden');
      this.updateLockHint();
    };
    document.getElementById('btnStartWave').onclick = () => this.startWave();
    document.getElementById('btnNewMap').onclick = () => this.resetCampaign(true);
    document.getElementById('btnMenuLeaderboard').onclick = () => this.openLeaderboard();
    document.getElementById('btnHudLeaderboard').onclick = () => this.openLeaderboard();
    document.getElementById('btnEndLeaderboard').onclick = () => this.openLeaderboard();
    document.getElementById('btnCloseLeaderboard').onclick = () => document.getElementById('leaderboardModal').classList.add('hidden');
    document.getElementById('btnSkipUpgrade').onclick = () => {
      this.screen = 'game';
      document.getElementById('upgradeModal').classList.add('hidden');
      this.updateLockHint();
    };

    document.getElementById('spell_meteor').onclick   = () => this.triggerSpell('meteor');
    document.getElementById('spell_blizzard').onclick = () => this.triggerSpell('blizzard');
    document.getElementById('spell_edict').onclick    = () => this.triggerSpell('edict');

    document.getElementById('btnMusic').onclick = (e) => {
      this.audio.unlock();
      const m = this.audio.toggleMusic();
      e.currentTarget.textContent = m ? '🔇 Metal' : '🎸 Metal';
      e.currentTarget.classList.toggle('active', !m);
    };
    document.getElementById('btnSfx').onclick = (e) => {
      this.audio.unlock();
      const m = this.audio.toggleSfx();
      e.currentTarget.textContent = m ? '🔇 SFX' : '🔊 SFX';
    };
    document.getElementById('btnQuality').onclick = (e) => {
      const order = ['high', 'low', 'ultra'];
      const labels = { high: '✨ 3D: Equilibrado', low: '⚡ 3D: Turbo', ultra: '🔥 3D: Ultra' };
      this.quality = order[(order.indexOf(this.quality) + 1) % order.length];
      TS3D.WorldBuilder.outlinesEnabled = this.quality !== 'low';
      this.renderer.shadowMap.enabled = this.quality === 'ultra';
      this.renderer.setPixelRatio(this.quality === 'low' ? 0.85 : this.quality === 'high' ? 1.0 : Math.min(window.devicePixelRatio || 1, 1.25));
      this.rebuild3DEnvironment();
      e.currentTarget.textContent = labels[this.quality];
      this.log(`⚙️ Modo gráfico: ${labels[this.quality]}`, 'info');
    };

    document.getElementById('btnSubmitScore').onclick = async () => {
      if (this._scoreSubmitted) return;
      const btn = document.getElementById('btnSubmitScore');
      const fb = document.getElementById('submitFeedback');
      btn.disabled = true; btn.textContent = 'Enviando...';
      const res = await this.lb.submitScore({
        player_name: document.getElementById('playerNameInput').value,
        score: this.score, wave: this.wave, biome: this.biomeId, kills: this.kills,
      });
      this._scoreSubmitted = true;
      btn.textContent = '✓ Registrado!';
      fb.textContent = res.mode === 'global' ? '🌐 Enviado ao Ranking Global!' : '💾 Salvo no Ranking Local!';
    };

    // ESC Pause Menu Controls
    document.getElementById('btnEscMenu').onclick = () => this.togglePauseMenu();
    document.getElementById('btnResumeGame').onclick = () => this.closePauseMenu(true);
    document.getElementById('btnPauseNewMap').onclick = () => { this.resetCampaign(true); this.requestFPSLock(); };
    document.getElementById('btnPauseLeaderboard').onclick = () => this.openLeaderboard();
    document.getElementById('btnPauseMainMenu').onclick = () => {
      this.paused = false; this.fpsActive = false;
      this.hideAllModals(); this.screen = 'menu';
      document.getElementById('menuModal').classList.remove('hidden');
      this.updateLockHint();
    };

    const sensSlider = document.getElementById('sensSlider');
    const sensLbl = document.getElementById('sensValLabel');
    sensSlider.value = String(this.player.mouseSens);
    sensLbl.textContent = `${this.player.mouseSens.toFixed(1)}×`;
    sensSlider.oninput = (e) => {
      this.player.mouseSens = Number(e.target.value);
      sensLbl.textContent = `${this.player.mouseSens.toFixed(1)}×`;
      localStorage.setItem('ts_doom3d_sens', String(this.player.mouseSens));
    };

    const invBtn = document.getElementById('btnInvertY');
    const syncInv = () => {
      invBtn.textContent = this.player.invertY ? 'ON' : 'OFF';
      invBtn.classList.toggle('active', this.player.invertY);
    };
    syncInv();
    invBtn.onclick = () => {
      this.player.invertY = !this.player.invertY;
      localStorage.setItem('ts_doom3d_inverty', this.player.invertY ? '1' : '0');
      syncInv();
    };

    const setBiome = (id) => {
      this.biomeId = id;
      document.getElementById('biomeSelect').value = id;
      document.getElementById('pauseBiomeSelect').value = id;
      document.querySelectorAll('.biome-card').forEach(el => el.classList.toggle('selected', el.dataset.biome === id));
      this.props = this.generateBiomeProps(this.grid, this.path, this.biomeId, this.mapSeed);
      this.rebuild3DEnvironment();
      const bn = (TS3D.CONFIG.BIOMES[id] || TS3D.CONFIG.BIOMES.ruins).name;
      this.log(`🌍 Bioma 3D alterado: ${bn}`, 'info');
    };
    document.querySelectorAll('.biome-card').forEach(el => { el.onclick = () => setBiome(el.dataset.biome); });
    document.getElementById('biomeSelect').onchange = (e) => setBiome(e.target.value);
    document.getElementById('pauseBiomeSelect').onchange = (e) => setBiome(e.target.value);

    window.addEventListener('resize', () => {
      this.camera.aspect = window.innerWidth / window.innerHeight;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(window.innerWidth, window.innerHeight);
    });
  }
};

window.addEventListener('DOMContentLoaded', () => {
  if (typeof THREE === 'undefined') {
    document.body.innerHTML = '<div style="color:#ffd966;padding:40px;font-family:sans-serif;text-align:center;"><h2>Erro ao carregar motor 3D (Three.js)</h2><p>Verifique a conexão de internet para carregar a biblioteca WebGL.</p></div>';
    return;
  }
  window.game3d = new TS3D.Game3D();
});
