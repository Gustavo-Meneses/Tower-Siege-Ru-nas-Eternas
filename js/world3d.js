// Procedural 3D Textures, Citadel Arena, 3D Biome Scenery, 3D Towers, 3D Enemies & DOOM Viewmodel
window.TS3D = window.TS3D || {};

TS3D.WorldBuilder = class WorldBuilder {
  static makeGroundTexture(biome) {
    const cv = document.createElement('canvas');
    cv.width = 256; cv.height = 256;
    const ctx = cv.getContext('2d');
    ctx.fillStyle = biome.groundC1;
    ctx.fillRect(0, 0, 256, 256);

    for (let i = 0; i < 420; i++) {
      const x = Math.random() * 256, y = Math.random() * 256;
      const r = 4 + Math.random() * 18;
      ctx.fillStyle = i % 3 === 0 ? biome.groundC2 : (i % 5 === 0 ? biome.groundMoss : biome.groundC1);
      ctx.globalAlpha = 0.24;
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 0.18;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.strokeRect(2, 2, 252, 252);

    const tex = new THREE.CanvasTexture(cv);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(TS3D.CONFIG.GRID_W, TS3D.CONFIG.GRID_H);
    return tex;
  }

  static makeRoadTexture(biome) {
    const cv = document.createElement('canvas');
    cv.width = 256; cv.height = 256;
    const ctx = cv.getContext('2d');
    ctx.fillStyle = biome.roadC2;
    ctx.fillRect(0, 0, 256, 256);
    const rows = 4, cols = 4;
    const w = 256 / cols, h = 256 / rows;
    for (let r = 0; r < rows; r++) {
      const off = (r % 2) * (w * 0.5);
      for (let c = -1; c <= cols; c++) {
        ctx.fillStyle = biome.roadC1;
        ctx.fillRect(c * w + off + 4, r * h + 4, w - 8, h - 8);
        ctx.fillStyle = 'rgba(255,255,255,0.08)';
        ctx.fillRect(c * w + off + 4, r * h + 4, w - 8, 6);
      }
    }
    const tex = new THREE.CanvasTexture(cv);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    return tex;
  }

  static makeBrickTexture() {
    const cv = document.createElement('canvas');
    cv.width = 256; cv.height = 256;
    const ctx = cv.getContext('2d');
    ctx.fillStyle = '#141722';
    ctx.fillRect(0, 0, 256, 256);
    for (let r = 0; r < 8; r++) {
      const off = (r % 2) * 32;
      for (let c = -1; c < 5; c++) {
        ctx.fillStyle = (r + c) % 2 === 0 ? '#232838' : '#1c202e';
        ctx.fillRect(c * 64 + off + 3, r * 32 + 3, 58, 26);
      }
    }
    const tex = new THREE.CanvasTexture(cv);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(10, 2);
    return tex;
  }

  // Build DOOM-Style First-Person Arcane Crossbow / Runic Rifle attached to camera
  static createFPSWeapon() {
    const root = new THREE.Group();
    const darkMetal = new THREE.MeshStandardMaterial({ color: 0x262936, metalness: 0.72, roughness: 0.32 });
    const goldTrim  = new THREE.MeshStandardMaterial({ color: 0xd4af37, metalness: 0.85, roughness: 0.25 });
    const coreGlow  = new THREE.MeshStandardMaterial({ color: 0xff6b2b, emissive: 0xff551a, emissiveIntensity: 1.5, roughness: 0.2 });

    // Main barrel body
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.14, 0.68), darkMetal);
    body.position.set(0, -0.02, -0.18);
    root.add(body);

    // Side golden energy rails
    for (const sx of [-0.095, 0.095]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.06, 0.62), goldTrim);
      rail.position.set(sx, 0.01, -0.22);
      root.add(rail);
    }

    // Crossbow energy limbs angled forward
    for (const sx of [-1, 1]) {
      const limb = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.035, 0.055), darkMetal);
      limb.position.set(sx * 0.17, 0.02, -0.44);
      limb.rotation.y = sx * -0.35;
      root.add(limb);

      const tip = new THREE.Mesh(new THREE.OctahedronGeometry(0.032, 0), coreGlow);
      tip.position.set(sx * 0.27, 0.02, -0.48);
      root.add(tip);
    }

    // Floating glowing Hellfire crystal core above receiver
    const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.055, 0), coreGlow);
    crystal.position.set(0, 0.10, -0.26);
    root.add(crystal);

    // Muzzle flash light (off until shot)
    const flashLight = new THREE.PointLight(0xff8833, 0, 14);
    flashLight.position.set(0, 0.04, -0.62);
    root.add(flashLight);

    const flashMesh = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.11, 0),
      new THREE.MeshBasicMaterial({ color: 0xffe899, transparent: true, opacity: 0 })
    );
    flashMesh.position.set(0, 0.03, -0.58);
    root.add(flashMesh);

    root.position.set(0.32, -0.28, -0.48);
    root.userData = { crystal, flashLight, flashMesh, basePos: root.position.clone() };
    return root;
  }

  // Build 3D Tower Mesh (Nv.1 to Nv.3)
  static createTowerMesh(type, level = 1) {
    const group = new THREE.Group();
    const spec = TS3D.CONFIG.TOWERS[type];

    const stoneMat = new THREE.MeshStandardMaterial({ color: 0x54525a, roughness: 0.85, metalness: 0.15 });
    const trimMat  = new THREE.MeshStandardMaterial({
      color: level >= 2 ? 0xd4af37 : 0x353745,
      metalness: level >= 2 ? 0.8 : 0.3,
      roughness: 0.35,
    });
    const glowMat  = new THREE.MeshStandardMaterial({
      color: spec.color, emissive: spec.color, emissiveIntensity: 0.9 + level * 0.25, roughness: 0.25,
    });

    // Base octagonal pedestal
    const base = new THREE.Mesh(new THREE.CylinderGeometry(1.35, 1.58, 0.9, 8), stoneMat);
    base.position.y = 0.45;
    base.castShadow = true; base.receiveShadow = true;
    group.add(base);

    // Mid shaft
    const shaftH = 1.1 + level * 0.35;
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.18, shaftH, 8), stoneMat);
    shaft.position.y = 0.9 + shaftH / 2;
    shaft.castShadow = true; shaft.receiveShadow = true;
    group.add(shaft);

    // Collar trim
    const topY = 0.9 + shaftH;
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(1.18, 1.05, 0.28, 8), trimMat);
    collar.position.y = topY;
    group.add(collar);

    // Level 3 golden halo ring
    if (level >= 3) {
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(1.32, 0.08, 8, 24),
        new THREE.MeshBasicMaterial({ color: 0xffd966 })
      );
      ring.rotation.x = Math.PI / 2;
      ring.position.y = topY + 0.18;
      group.add(ring);
    }

    // Rotating Turret Head
    const head = new THREE.Group();
    head.position.y = topY + 0.55;
    group.add(head);

    if (type === 'archer') {
      const woodMat = new THREE.MeshStandardMaterial({ color: 0x6b4423, roughness: 0.7 });
      const bow = new THREE.Mesh(new THREE.TorusGeometry(0.75, 0.09, 6, 14, Math.PI), woodMat);
      bow.rotation.x = Math.PI / 2;
      bow.rotation.z = -Math.PI / 2;
      bow.position.z = 0.2;
      head.add(bow);
      const stock = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.24, 1.35), woodMat);
      head.add(stock);
      const bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.2, 6), glowMat);
      bolt.rotation.x = Math.PI / 2;
      bolt.position.set(0, 0.15, 0.35);
      head.add(bolt);
    } else if (type === 'mage') {
      const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.68, 0), glowMat);
      crystal.position.y = 0.45;
      head.add(crystal);
      const orbRing = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.06, 6, 20), trimMat);
      orbRing.position.y = 0.45;
      head.add(orbRing);
      head.userData.spinMesh = crystal;
      head.userData.spinRing = orbRing;
    } else if (type === 'ballista') {
      const frame = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.35, 1.9), trimMat);
      head.add(frame);
      const arms = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.18, 0.25), new THREE.MeshStandardMaterial({ color: 0x7a4c22, roughness: 0.6 }));
      arms.position.z = 0.55;
      head.add(arms);
      const spear = new THREE.Mesh(new THREE.ConeGeometry(0.14, 1.75, 6), glowMat);
      spear.rotation.x = Math.PI / 2;
      spear.position.set(0, 0.22, 0.55);
      head.add(spear);
    } else if (type === 'frost') {
      const spire = new THREE.Mesh(new THREE.ConeGeometry(0.55, 1.65, 6), glowMat);
      spire.position.y = 0.5;
      head.add(spire);
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2;
        const shard = new THREE.Mesh(new THREE.OctahedronGeometry(0.24, 0), new THREE.MeshBasicMaterial({ color: 0xb8f7ff }));
        shard.position.set(Math.cos(a) * 0.95, 0.45, Math.sin(a) * 0.95);
        head.add(shard);
      }
      head.userData.spinSelf = true;
    } else if (type === 'cannon') {
      const iron = new THREE.MeshStandardMaterial({ color: 0x222530, metalness: 0.8, roughness: 0.3 });
      const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.48, 1.85, 12), iron);
      barrel.rotation.x = Math.PI / 2;
      barrel.position.set(0, 0.15, 0.35);
      head.add(barrel);
      const muzzle = new THREE.Mesh(new THREE.TorusGeometry(0.38, 0.08, 8, 14), trimMat);
      muzzle.position.set(0, 0.15, 1.24);
      head.add(muzzle);
    }

    // Subtle colored beacon light on Mage / Frost / Level 3
    if (type === 'mage' || type === 'frost' || level >= 3) {
      const pl = new THREE.PointLight(spec.color, 1.1, 12);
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

  // Build 3D Scenery Prop Mesh per Biome
  static createPropMesh(prop) {
    const g = new THREE.Group();
    const s = prop.scale || 1;
    const k = prop.kind;

    if (k === 'pine_tree' || k === 'snow_pine') {
      const isSnow = k === 'snow_pine';
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.42, 1.8, 7), new THREE.MeshStandardMaterial({ color: 0x4a3222, roughness: 0.9 }));
      trunk.position.y = 0.9; trunk.castShadow = true;
      g.add(trunk);
      const colors = isSnow ? [0x2a4e5e, 0x4a7b94, 0xd8f3ff] : [0x1a3d1f, 0x245229, 0x336e36];
      const sizes = [[1.55, 2.2, 2.1], [1.2, 1.9, 3.2], [0.82, 1.5, 4.15]];
      sizes.forEach(([r, h, y], i) => {
        const cone = new THREE.Mesh(new THREE.ConeGeometry(r, h, 8), new THREE.MeshStandardMaterial({ color: colors[i], roughness: 0.85 }));
        cone.position.y = y; cone.castShadow = true;
        g.add(cone);
      });
    } else if (k === 'ancient_oak') {
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.65, 2.4, 8), new THREE.MeshStandardMaterial({ color: 0x3f291a, roughness: 0.95 }));
      trunk.position.y = 1.2; trunk.castShadow = true;
      g.add(trunk);
      const leafMat = new THREE.MeshStandardMaterial({ color: 0x285422, roughness: 0.85 });
      const pts = [[0, 3.2, 0, 1.45], [-0.95, 2.6, 0.5, 1.05], [0.9, 2.7, -0.45, 1.05], [0.2, 2.6, 0.95, 0.95]];
      for (const [x, y, z, r] of pts) {
        const leaf = new THREE.Mesh(new THREE.DodecahedronGeometry(r, 1), leafMat);
        leaf.position.set(x, y, z); leaf.castShadow = true;
        g.add(leaf);
      }
    } else if (k === 'ruin_arch' || k === 'ruin_pillar') {
      const st = new THREE.MeshStandardMaterial({ color: 0x6b675e, roughness: 0.92 });
      const flameMat = new THREE.MeshBasicMaterial({ color: 0xffb347 });
      if (k === 'ruin_arch') {
        for (const sx of [-1.2, 1.2]) {
          const p = new THREE.Mesh(new THREE.BoxGeometry(0.75, 3.6, 0.75), st);
          p.position.set(sx, 1.8, 0); p.castShadow = true;
          g.add(p);
        }
        const beam = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.72, 0.9), st);
        beam.position.set(0, 3.8, 0); beam.castShadow = true;
        g.add(beam);
        const flame = new THREE.Mesh(new THREE.OctahedronGeometry(0.35, 0), flameMat);
        flame.position.set(0, 4.45, 0);
        g.add(flame);
        const light = new THREE.PointLight(0xff9d3b, 1.5, 16);
        light.position.set(0, 4.5, 0);
        g.add(light);
        g.userData.animLight = light; g.userData.animMesh = flame;
      } else {
        const p = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.65, 2.5, 8), st);
        p.position.y = 1.25; p.castShadow = true; g.add(p);
        const flame = new THREE.Mesh(new THREE.OctahedronGeometry(0.28, 0), flameMat);
        flame.position.y = 2.8; g.add(flame);
        g.userData.animMesh = flame;
      }
    } else if (k === 'moss_pond' || k === 'lava_pool' || k === 'frozen_lake') {
      const col = k === 'lava_pool' ? 0xff5a14 : k === 'frozen_lake' ? 0x7dd3fc : 0x1e5c6b;
      const em  = k === 'lava_pool' ? 0xff4500 : k === 'frozen_lake' ? 0x1d4e6e : 0x09242e;
      const disc = new THREE.Mesh(
        new THREE.CylinderGeometry(1.75, 1.85, 0.14, 16),
        new THREE.MeshStandardMaterial({ color: col, emissive: em, emissiveIntensity: k === 'lava_pool' ? 1.4 : 0.35, roughness: 0.15, metalness: 0.35 })
      );
      disc.position.y = 0.06;
      g.add(disc);
      if (k === 'lava_pool') {
        const l = new THREE.PointLight(0xff6622, 1.6, 15);
        l.position.y = 1.2; g.add(l);
        g.userData.animLight = l;
      }
    } else if (k === 'volcano') {
      const rock = new THREE.MeshStandardMaterial({ color: 0x332526, roughness: 0.95 });
      const cone = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 2.1, 4.4, 10), rock);
      cone.position.y = 2.2; cone.castShadow = true; g.add(cone);
      const lava = new THREE.Mesh(
        new THREE.CylinderGeometry(0.75, 0.65, 0.25, 10),
        new THREE.MeshBasicMaterial({ color: 0xff7722 })
      );
      lava.position.y = 4.38; g.add(lava);
      const light = new THREE.PointLight(0xff551a, 2.4, 22);
      light.position.y = 5.0; g.add(light);
      g.userData.animLight = light; g.userData.animMesh = lava;
    } else if (k === 'basalt_spire') {
      const mat = new THREE.MeshStandardMaterial({ color: 0x2a242b, roughness: 0.85, metalness: 0.2 });
      const cols = [[-0.55, 1.1, 0.2, 0.45, 2.2], [0.5, 0.95, -0.3, 0.4, 1.9], [0, 1.65, 0, 0.52, 3.3]];
      for (const [x, y, z, r, h] of cols) {
        const c = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.8, r, h, 6), mat);
        c.position.set(x, y, z); c.castShadow = true; g.add(c);
      }
    } else if (k === 'charred_tree') {
      const mat = new THREE.MeshStandardMaterial({ color: 0x261d1c, roughness: 0.95 });
      const tr = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.42, 2.8, 6), mat);
      tr.position.y = 1.4; g.add(tr);
      for (const [rx, rz] of [[0.5, 0.5], [-0.45, -0.55]]) {
        const br = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.16, 1.4, 5), mat);
        br.position.set(rz * 0.6, 2.4, rx * 0.6); br.rotation.set(rx, 0, rz); g.add(br);
      }
      const ember = new THREE.Mesh(new THREE.SphereGeometry(0.18, 6, 6), new THREE.MeshBasicMaterial({ color: 0xff6a24 }));
      ember.position.y = 2.85; g.add(ember);
    } else if (k === 'ice_mountain') {
      const iceMat = new THREE.MeshStandardMaterial({ color: 0x9ad8f5, roughness: 0.35, metalness: 0.15, flatShading: true });
      const darkIce = new THREE.MeshStandardMaterial({ color: 0x3b6e96, roughness: 0.45, flatShading: true });
      const p1 = new THREE.Mesh(new THREE.ConeGeometry(2.05, 5.4, 5), iceMat);
      p1.position.y = 2.7; p1.castShadow = true; g.add(p1);
      const p2 = new THREE.Mesh(new THREE.ConeGeometry(1.3, 3.4, 5), darkIce);
      p2.position.set(-0.9, 1.7, 0.5); p2.castShadow = true; g.add(p2);
    } else if (k === 'ice_crystal') {
      const crysMat = new THREE.MeshStandardMaterial({
        color: 0x7ae8ff, emissive: 0x1ca3d4, emissiveIntensity: 0.9, roughness: 0.15, metalness: 0.25, flatShading: true,
      });
      const shards = [[0, 1.4, 0, 0.48, 2.8, 0, 0], [-0.55, 0.9, 0.25, 0.32, 1.8, 0.25, 0.35], [0.5, 0.85, -0.2, 0.3, 1.7, -0.2, -0.35]];
      for (const [x, y, z, r, h, rx, rz] of shards) {
        const m = new THREE.Mesh(new THREE.OctahedronGeometry(r, 0), crysMat);
        m.scale.set(1, h / (r * 2), 1);
        m.position.set(x, y, z); m.rotation.set(rx, 0, rz);
        g.add(m);
      }
      const light = new THREE.PointLight(0x52e0ff, 1.3, 14);
      light.position.y = 2.0; g.add(light);
      g.userData.animLight = light;
    }

    g.scale.setScalar(s);
    g.rotation.y = prop.rot || 0;
    return g;
  }

  // Build 3D Enemy Mesh with distinct silhouette & glowing eyes
  static createEnemyMesh(spec) {
    const g = new THREE.Group();
    const s = spec.scale || 1;
    const bodyMat = new THREE.MeshStandardMaterial({ color: spec.color, roughness: 0.65, metalness: spec.armor >= 0.45 ? 0.72 : 0.15 });
    const accMat  = new THREE.MeshStandardMaterial({ color: spec.accent, emissive: spec.accent, emissiveIntensity: 0.55, roughness: 0.35 });
    const eyeMat  = new THREE.MeshBasicMaterial({ color: spec.id === 'skeleton' ? 0xff3b3b : spec.id === 'necromancer' || spec.id === 'lich_king' ? 0x6effb3 : 0xffe855 });

    if (spec.id === 'dragon') {
      const torso = new THREE.Mesh(new THREE.SphereGeometry(0.95, 10, 10), bodyMat);
      torso.scale.set(0.95, 0.8, 1.45); torso.position.y = 1.2; torso.castShadow = true;
      g.add(torso);
      const head = new THREE.Mesh(new THREE.ConeGeometry(0.55, 1.25, 7), bodyMat);
      head.rotation.x = Math.PI / 2; head.position.set(0, 1.45, 1.45);
      g.add(head);
      const wings = [];
      for (const side of [-1, 1]) {
        const wPivot = new THREE.Group();
        wPivot.position.set(side * 0.7, 1.4, 0.1);
        const wing = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.08, 1.15), accMat);
        wing.position.x = side * 1.15;
        wPivot.add(wing);
        g.add(wPivot);
        wings.push({ pivot: wPivot, side });
      }
      g.userData.wings = wings;
    } else if (spec.id === 'obsidian_golem' || spec.id === 'obsidian_shard') {
      const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.88, 0), bodyMat);
      rock.position.y = 1.05; rock.castShadow = true; g.add(rock);
      const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.45, 0), accMat);
      core.position.set(0, 1.05, 0.55); g.add(core);
    } else {
      // Humanoid / Demon / Lich / Knight / Goblin body + head
      const torso = new THREE.Mesh(
        spec.id === 'wraith' || spec.id === 'necromancer' || spec.id === 'lich_king'
          ? new THREE.ConeGeometry(0.68, 1.7, 8)
          : new THREE.CylinderGeometry(0.5, 0.62, 1.35, 8),
        bodyMat
      );
      torso.position.y = 0.85; torso.castShadow = true; g.add(torso);

      const head = new THREE.Mesh(new THREE.SphereGeometry(0.44, 10, 10), spec.id === 'skeleton' ? bodyMat : bodyMat);
      head.position.y = 1.82; head.castShadow = true; g.add(head);

      // Glowing Eyes
      for (const ex of [-0.16, 0.16]) {
        const eye = new THREE.Mesh(new THREE.SphereGeometry(0.085, 6, 6), eyeMat);
        eye.position.set(ex, 1.86, 0.38); g.add(eye);
      }

      if (spec.id === 'armored_knight') {
        const shield = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.95, 0.72), accMat);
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
