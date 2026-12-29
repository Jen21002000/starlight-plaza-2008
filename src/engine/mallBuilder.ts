import * as THREE from 'three';
import { MALL_STORES } from '../data/mallLayout';
import { FOOD_MENUS } from '../data/catalog';
import type { FoodStoreId, InteractionTarget, MallConfig, StoreDefinition } from '../types';
import { type AnimatedClerk, buildProceduralClerk } from './clerkBuilder';
import {
  createCabinetScreenTexture,
  createMenuBoardTexture,
  createOpeningSoonTexture,
  createRoomDoorTexture,
  createSignTexture,
  type MallTextures,
} from './textures';

export interface InteractableZone {
  position: THREE.Vector3;
  radius: number;
  target: InteractionTarget;
}

export interface BuiltMall {
  group: THREE.Group;
  clerks: AnimatedClerk[];
  interactables: InteractableZone[];
  fountainWater?: THREE.Mesh;
}

export function buildStarlightMall(textures: MallTextures, config: MallConfig, maxAnisotropy = 8): BuiltMall {
  const group = new THREE.Group();
  const clerks: AnimatedClerk[] = [];
  const interactables: InteractableZone[] = [];

  // ── SHARED ARCHITECTURAL MATERIALS ──
  const floorMat = new THREE.MeshStandardMaterial({
    map: textures.terrazzo,
    roughness: 0.22,
    metalness: 0.08,
  });
  const fcFloorMat = new THREE.MeshStandardMaterial({
    map: textures.foodcourtTile,
    roughness: 0.3,
    metalness: 0.05,
  });
  const wallMat = new THREE.MeshStandardMaterial({
    map: textures.wallPanel,
    roughness: 0.68,
    metalness: 0.05,
  });
  const metalMat = new THREE.MeshStandardMaterial({
    map: textures.brushedMetal,
    roughness: 0.24,
    metalness: 0.84,
  });
  const graniteMat = new THREE.MeshStandardMaterial({
    color: '#2f3238',
    roughness: 0.38,
    metalness: 0.14,
  });
  const brassMat = new THREE.MeshStandardMaterial({
    color: '#c9a24b',
    roughness: 0.28,
    metalness: 0.82,
  });
  const oakMat = new THREE.MeshStandardMaterial({
    color: '#8c6239',
    roughness: 0.58,
    metalness: 0.04,
  });
  const glassRailMat = new THREE.MeshStandardMaterial({
    color: '#d8f1ff',
    roughness: 0.08,
    metalness: 0.25,
    transparent: true,
    opacity: 0.34,
    side: THREE.DoubleSide,
  });
  const lightStripMat = new THREE.MeshStandardMaterial({
    color: '#fffbeb',
    emissive: '#fef3c7',
    emissiveIntensity: 1.4,
    roughness: 0.2,
  });

  // ── MAIN TERRAZZO FLOOR ──
  const mainFloor = new THREE.Mesh(new THREE.PlaneGeometry(168, 168), floorMat);
  mainFloor.rotation.x = -Math.PI / 2;
  mainFloor.receiveShadow = true;
  group.add(mainFloor);

  // Decorative dark granite terrazzo border inlays along concourses
  const inlayDefs: [number, number, number, number][] = [
    [0, 6, 42, 0.55],
    [0, 26, 42, 0.55],
    [-21, 16, 0.55, 20.5],
    [21, 16, 0.55, 20.5],
    [0, -4, 78, 0.5],
  ];
  inlayDefs.forEach(([x, z, w, d]) => {
    const strip = new THREE.Mesh(new THREE.PlaneGeometry(w, d), graniteMat);
    strip.rotation.x = -Math.PI / 2;
    strip.position.set(x, 0.012, z);
    group.add(strip);
  });

  // ── FOOD COURT FLOOR INLAY ──
  const fcFloor = new THREE.Mesh(new THREE.PlaneGeometry(82, 30), fcFloorMat);
  fcFloor.rotation.x = -Math.PI / 2;
  fcFloor.position.set(0, 0.016, -15);
  fcFloor.receiveShadow = true;
  group.add(fcFloor);

  // ── PERIMETER MALL WALLS WITH BASEBOARDS ──
  const wallDefs: [number, number, number, number, number, number][] = [
    [0, 7.5, -74, 154, 15, 1.6],
    [0, 7.5, 66, 154, 15, 1.6],
    [-74, 7.5, -4, 1.6, 15, 142],
    [74, 7.5, -4, 1.6, 15, 142],
  ];
  wallDefs.forEach(([x, y, z, w, h, d]) => {
    const wall = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wallMat);
    wall.position.set(x, y, z);
    wall.receiveShadow = true;
    group.add(wall);
  });

  // ── CONCOURSE ARCHITECTURAL COLUMNS (REAL 2008 MALL FEEL) ──
  const colPositions: [number, number][] = [
    [-22, 4], [-22, 26], [22, 4], [22, 26],
    [-36, 4], [-36, 26], [36, 4], [36, 26],
    [-22, -32], [22, -32],
  ];
  colPositions.forEach(([x, z]) => {
    // Granite plinth base
    const base = new THREE.Mesh(new THREE.BoxGeometry(1.55, 1.15, 1.55), graniteMat);
    base.position.set(x, 0.575, z);
    base.castShadow = true;
    base.receiveShadow = true;
    group.add(base);

    // Column shaft
    const shaft = new THREE.Mesh(new THREE.BoxGeometry(1.22, 10.6, 1.22), wallMat);
    shaft.position.set(x, 6.45, z);
    shaft.castShadow = true;
    shaft.receiveShadow = true;
    group.add(shaft);

    // Mid decorative brass/metal band
    const band = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.22, 1.36), brassMat);
    band.position.set(x, 5.2, z);
    group.add(band);

    // Top capital
    const cap = new THREE.Mesh(new THREE.BoxGeometry(1.65, 0.45, 1.65), metalMat);
    cap.position.set(x, 11.75, z);
    group.add(cap);
  });

  // ── 2ND-STORY ATRIUM MEZZANINE BALCONY & GLASS RAILINGS ──
  const mezzHeight = 6.2;
  const mezzFasciaMat = new THREE.MeshStandardMaterial({ color: '#ede7da', roughness: 0.55 });
  const mezzSides: { pos: [number, number, number]; size: [number, number, number]; railPos: [number, number, number]; railSize: [number, number, number] }[] = [
    // East & West balconies framing the skylight atrium
    { pos: [-29, mezzHeight, 15], size: [12, 0.7, 36], railPos: [-23.1, mezzHeight + 0.95, 15], railSize: [0.08, 1.15, 36] },
    { pos: [29, mezzHeight, 15], size: [12, 0.7, 36], railPos: [23.1, mezzHeight + 0.95, 15], railSize: [0.08, 1.15, 36] },
    // South balcony
    { pos: [0, mezzHeight, 33.5], size: [46, 0.7, 9], railPos: [0, mezzHeight + 0.95, 29.1], railSize: [46, 1.15, 0.08] },
  ];
  mezzSides.forEach((m) => {
    const slab = new THREE.Mesh(new THREE.BoxGeometry(...m.size), mezzFasciaMat);
    slab.position.set(...m.pos);
    slab.castShadow = true;
    slab.receiveShadow = true;
    group.add(slab);

    const glass = new THREE.Mesh(new THREE.BoxGeometry(...m.railSize), glassRailMat);
    glass.position.set(...m.railPos);
    group.add(glass);

    const handrail = new THREE.Mesh(
      new THREE.BoxGeometry(m.railSize[0] > 1 ? m.railSize[0] : 0.14, 0.1, m.railSize[2] > 1 ? m.railSize[2] : 0.14),
      metalMat
    );
    handrail.position.set(m.railPos[0], m.railPos[1] + 0.62, m.railPos[2]);
    group.add(handrail);

    // Warm cove light strip tucked under balcony fascia
    const cove = new THREE.Mesh(
      new THREE.BoxGeometry(m.railSize[0] > 1 ? m.railSize[0] : 0.16, 0.12, m.railSize[2] > 1 ? m.railSize[2] : 0.16),
      lightStripMat
    );
    cove.position.set(m.railPos[0], mezzHeight - 0.36, m.railPos[2]);
    group.add(cove);
  });

  // ── 2008 SKYLIGHT ATRIUM CEILING, TRUSSES & LIGHT TROFFERS ──
  const glassSkyMat = new THREE.MeshStandardMaterial({
    color: '#bae6fd',
    emissive: '#7dd3fc',
    emissiveIntensity: 0.42,
    roughness: 0.12,
    metalness: 0.15,
    transparent: true,
    opacity: 0.52,
    side: THREE.DoubleSide,
  });
  const skylight = new THREE.Mesh(new THREE.PlaneGeometry(48, 42), glassSkyMat);
  skylight.rotation.x = Math.PI / 2;
  skylight.position.set(0, 14.6, 12);
  group.add(skylight);

  // Arched skylight truss ribs
  for (let i = -20; i <= 20; i += 8) {
    const beamX = new THREE.Mesh(new THREE.BoxGeometry(48, 0.42, 0.34), metalMat);
    beamX.position.set(0, 14.3, 12 + i);
    group.add(beamX);

    const beamZ = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.42, 42), metalMat);
    beamZ.position.set(i, 14.3, 12);
    group.add(beamZ);
  }

  // Surrounding solid ceilings + recessed fluorescent light strips
  const ceilingMat = new THREE.MeshStandardMaterial({ color: '#ede9de', roughness: 0.85 });
  const ceilDefs: [number, number, number, number, number][] = [
    [0, 11.9, -46, 148, 56],
    [0, 11.9, 50, 148, 34],
    [-49, 11.9, 6, 50, 56],
    [49, 11.9, 6, 50, 56],
  ];
  ceilDefs.forEach(([x, y, z, w, d]) => {
    const c = new THREE.Mesh(new THREE.PlaneGeometry(w, d), ceilingMat);
    c.rotation.x = Math.PI / 2;
    c.position.set(x, y, z);
    group.add(c);
  });

  // Recessed warm light strips down concourses
  for (let x = -30; x <= 30; x += 10) {
    const troffer = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.12, 0.6), lightStripMat);
    troffer.position.set(x, 11.82, -16);
    group.add(troffer);
    const trofferS = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.12, 0.6), lightStripMat);
    trofferS.position.set(x, 11.82, 39);
    group.add(trofferS);
  }

  // ── CENTRAL ATRIUM TIERED FOUNTAIN ──
  const fBase = new THREE.Mesh(new THREE.CylinderGeometry(5.5, 5.9, 0.82, 40), graniteMat);
  fBase.position.set(0, 0.41, 16);
  fBase.receiveShadow = true;
  fBase.castShadow = true;
  group.add(fBase);

  const fInnerRim = new THREE.Mesh(new THREE.TorusGeometry(5.25, 0.22, 14, 48), brassMat);
  fInnerRim.rotation.x = Math.PI / 2;
  fInnerRim.position.set(0, 0.84, 16);
  group.add(fInnerRim);

  const fountainWater = new THREE.Mesh(
    new THREE.CylinderGeometry(5.05, 5.05, 0.14, 40),
    new THREE.MeshStandardMaterial({
      color: '#38bdf8',
      emissive: '#0284c7',
      emissiveIntensity: 0.35,
      roughness: 0.06,
      metalness: 0.35,
      transparent: true,
      opacity: 0.86,
    })
  );
  fountainWater.position.set(0, 0.72, 16);
  group.add(fountainWater);

  // Tiered basin sculpture
  const tier1 = new THREE.Mesh(new THREE.CylinderGeometry(1.9, 1.3, 1.15, 24), metalMat);
  tier1.position.set(0, 1.25, 16);
  group.add(tier1);
  const tier2 = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.5, 1.25, 20), brassMat);
  tier2.position.set(0, 2.35, 16);
  group.add(tier2);
  const jet = new THREE.Mesh(
    new THREE.ConeGeometry(0.32, 1.8, 16),
    new THREE.MeshStandardMaterial({ color: '#e0f2fe', emissive: '#7dd3fc', emissiveIntensity: 0.6, transparent: true, opacity: 0.72 })
  );
  jet.position.set(0, 3.65, 16);
  group.add(jet);

  // ── 2008 MALL BENCHES & TRASH BINS ──
  const benchPositions: [number, number, number][] = [
    [-8.5, 16, Math.PI / 2],
    [8.5, 16, -Math.PI / 2],
    [0, 24.5, 0],
    [-16, 2, 0],
    [16, 2, 0],
  ];
  benchPositions.forEach(([x, z, rotY]) => {
    const b = new THREE.Group();
    b.position.set(x, 0, z);
    b.rotation.y = rotY;
    const seat = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.14, 0.72), oakMat);
    seat.position.y = 0.48;
    seat.castShadow = true;
    b.add(seat);
    [-1.0, 0, 1.0].forEach((ox) => {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.46, 0.62), metalMat);
      leg.position.set(ox, 0.23, 0);
      b.add(leg);
    });
    group.add(b);
  });

  // Cylindrical mall trash cans
  [[-13.5, 20], [13.5, 20], [-14, -4], [14, -4]].forEach(([x, z]) => {
    const bin = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.34, 0.96, 18), graniteMat);
    bin.position.set(x, 0.48, z);
    bin.castShadow = true;
    group.add(bin);
    const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 0.1, 18), brassMat);
    lid.position.set(x, 0.98, z);
    group.add(lid);
  });

  // ── PALM PLANTERS ──
  const planterPositions: [number, number][] = [
    [-12, 11], [12, 11], [-12, 24], [12, 24], [-25, -4], [25, -4],
  ];
  planterPositions.forEach(([x, z]) => {
    const box = new THREE.Mesh(new THREE.CylinderGeometry(1.55, 1.35, 0.88, 20), graniteMat);
    box.position.set(x, 0.44, z);
    box.castShadow = true;
    box.receiveShadow = true;
    group.add(box);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(1.52, 0.08, 10, 28), oakMat);
    rim.rotation.x = Math.PI / 2;
    rim.position.set(x, 0.88, z);
    group.add(rim);
    const soil = new THREE.Mesh(new THREE.CylinderGeometry(1.42, 1.42, 0.1, 18), new THREE.MeshStandardMaterial({ color: '#3b2b1e', roughness: 0.95 }));
    soil.position.set(x, 0.84, z);
    group.add(soil);
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.24, 4.4, 10), new THREE.MeshStandardMaterial({ color: '#6b4c35', roughness: 0.92 }));
    trunk.position.set(x, 2.9, z);
    trunk.castShadow = true;
    group.add(trunk);
    const frondMat = new THREE.MeshStandardMaterial({ color: '#2d6a3e', roughness: 0.62, side: THREE.DoubleSide });
    for (let i = 0; i < 9; i++) {
      const ang = (i / 9) * Math.PI * 2;
      const frond = new THREE.Mesh(new THREE.ConeGeometry(0.55, 2.85, 5), frondMat);
      frond.position.set(x + Math.cos(ang) * 1.0, 5.1, z + Math.sin(ang) * 1.0);
      frond.rotation.z = -Math.cos(ang) * 1.15;
      frond.rotation.x = Math.sin(ang) * 1.15;
      frond.scale.set(0.36, 1, 1);
      group.add(frond);
    }
  });

  // ── FOOD COURT TABLES & CHAIRS ──
  const tableMat = new THREE.MeshStandardMaterial({ color: '#f5f0e6', roughness: 0.26 });
  const chairMat = new THREE.MeshStandardMaterial({ color: '#9a3412', roughness: 0.52 });
  for (let row = 0; row < 2; row++) {
    for (let col = -3; col <= 3; col++) {
      const tx = col * 6.8;
      const tz = -12 + row * 6.2;
      const top = new THREE.Mesh(new THREE.CylinderGeometry(1.08, 1.08, 0.09, 24), tableMat);
      top.position.set(tx, 0.78, tz);
      top.castShadow = true;
      top.receiveShadow = true;
      group.add(top);

      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.22, 0.78, 12), metalMat);
      leg.position.set(tx, 0.39, tz);
      group.add(leg);

      for (let c = 0; c < 4; c++) {
        const ang = (c / 4) * Math.PI * 2 + 0.4;
        const cx = tx + Math.cos(ang) * 1.38;
        const cz = tz + Math.sin(ang) * 1.38;
        const seat = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.25, 0.07, 12), chairMat);
        seat.position.set(cx, 0.46, cz);
        group.add(seat);
        const back = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.36, 0.06), chairMat);
        back.position.set(cx + Math.cos(ang) * 0.22, 0.66, cz + Math.sin(ang) * 0.22);
        back.lookAt(tx, 0.66, tz);
        group.add(back);
      }
    }
  }

  // ── 2008 MALL DIRECTORY SIGN ──
  const dirTex = createSignTexture(
    'STARLIGHT PLAZA • 2008',
    'NORTH: THEATERS • EAST: GALLARIES • WEST: ARCADES • SOUTH: FASHION',
    '#1e293b',
    '#334155',
    '#fde047'
  );
  const dirSign = new THREE.Mesh(
    new THREE.BoxGeometry(8.4, 2.0, 0.32),
    new THREE.MeshStandardMaterial({ map: dirTex, emissiveMap: dirTex, emissive: '#ffffff', emissiveIntensity: 0.42 })
  );
  dirSign.position.set(0, 3.6, 28);
  group.add(dirSign);
  const dirPole = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.26, 3.6, 12), metalMat);
  dirPole.position.set(0, 1.8, 28);
  group.add(dirPole);

  // ── BUILD EVERY STOREFRONT & WALK-IN INTERIOR ──
  MALL_STORES.forEach((store, idx) => {
    const storeGroup = new THREE.Group();
    storeGroup.position.set(store.position[0], store.position[1], store.position[2]);
    storeGroup.rotation.y = store.rotationY;

    const hasMedia =
      store.kind === 'clothing' ||
      store.kind === 'food' ||
      store.kind === 'lease' ||
      (store.mediaKey ? config.files[store.mediaKey].length > 0 : false);

    // Architectural storefront fascia surround
    const fascia = new THREE.Mesh(
      new THREE.BoxGeometry(store.size[0] + 0.4, 2.4, 0.9),
      new THREE.MeshStandardMaterial({ color: store.brandPrimary, roughness: 0.48, metalness: 0.15 })
    );
    fascia.position.set(0, store.size[1] - 1.1, store.size[2] / 2 + 0.02);
    storeGroup.add(fascia);

    // Header backlit lightbox sign
    const signTex = createSignTexture(
      store.name.toUpperCase(),
      hasMedia ? store.subtitle : 'OPENING SOON',
      store.brandPrimary,
      store.brandSecondary
    );
    const signMat = new THREE.MeshStandardMaterial({
      map: signTex,
      emissiveMap: signTex,
      emissive: '#ffffff',
      emissiveIntensity: 0.62,
      roughness: 0.2,
    });
    const signBox = new THREE.Mesh(new THREE.BoxGeometry(store.size[0] * 0.86, 1.75, 0.35), signMat);
    signBox.position.set(0, store.size[1] - 1.05, store.size[2] / 2 + 0.45);
    storeGroup.add(signBox);

    if (store.kind === 'lease') {
      buildLeaseBay(store, storeGroup, metalMat);
    } else if (store.kind === 'food') {
      buildFoodStall(store, storeGroup, clerks, interactables, metalMat, graniteMat);
    } else if (!hasMedia) {
      buildShutteredStore(store, storeGroup, interactables, wallMat, metalMat);
    } else if (store.kind === 'theater') {
      buildTheaterInterior(store, storeGroup, textures, config, clerks, interactables, metalMat, lightStripMat);
    } else if (store.kind === 'gallery') {
      buildGalleryInterior(store, storeGroup, textures, config, clerks, interactables, metalMat, oakMat, maxAnisotropy);
    } else if (store.kind === 'arcade') {
      buildArcadeInterior(store, storeGroup, textures, config, clerks, interactables, metalMat, lightStripMat);
    } else if (store.kind === 'clothing') {
      buildClothingInterior(store, storeGroup, textures, clerks, interactables, metalMat, glassRailMat);
    }

    // Storefront ambient illumination
    const lightColor = hasMedia ? store.accentColor : '#facc15';
    const entranceLight = new THREE.PointLight(lightColor, store.kind === 'food' ? 2.2 : 2.6, 26, 1.4);
    entranceLight.position.set(0, store.size[1] - 2.4, store.size[2] / 2 + 2.4);
    storeGroup.add(entranceLight);

    if (clerks.length > 0) {
      clerks[clerks.length - 1].phase = idx * 1.1;
    }

    group.add(storeGroup);
  });

  return { group, clerks, interactables, fountainWater };
}

function buildGlassStorefront(w: number, h: number, d: number, g: THREE.Group, metalMat: THREE.Material, glassMat: THREE.Material) {
  [-w * 0.34, w * 0.34].forEach((x) => {
    const pane = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.3, h - 2.4), glassMat);
    pane.position.set(x, (h - 2.4) / 2, d / 2 + 0.02);
    g.add(pane);

    const mullion = new THREE.Mesh(new THREE.BoxGeometry(0.14, h - 2.3, 0.2), metalMat);
    mullion.position.set(x - w * 0.15, (h - 2.4) / 2, d / 2 + 0.04);
    g.add(mullion);
    const mullionR = new THREE.Mesh(new THREE.BoxGeometry(0.14, h - 2.3, 0.2), metalMat);
    mullionR.position.set(x + w * 0.15, (h - 2.4) / 2, d / 2 + 0.04);
    g.add(mullionR);

    const kick = new THREE.Mesh(new THREE.BoxGeometry(w * 0.32, 0.45, 0.25), metalMat);
    kick.position.set(x, 0.225, d / 2 + 0.03);
    g.add(kick);
  });
}

function buildShutteredStore(
  store: StoreDefinition,
  g: THREE.Group,
  interactables: InteractableZone[],
  wallMat: THREE.Material,
  metalMat: THREE.Material
) {
  const [w, h, d] = store.size;
  const shell = new THREE.Mesh(new THREE.BoxGeometry(w, h - 2.2, d), wallMat);
  shell.position.set(0, (h - 2.2) / 2, 0);
  g.add(shell);

  const shutterTex = createOpeningSoonTexture(store.name);
  const shutter = new THREE.Mesh(
    new THREE.PlaneGeometry(w * 0.84, h * 0.66),
    new THREE.MeshStandardMaterial({
      map: shutterTex,
      emissiveMap: shutterTex,
      emissive: '#ffffff',
      emissiveIntensity: 0.24,
      roughness: 0.55,
      metalness: 0.4,
    })
  );
  shutter.position.set(0, h * 0.34, d / 2 + 0.08);
  g.add(shutter);

  const trim = new THREE.Mesh(new THREE.BoxGeometry(w * 0.88, 0.32, 0.42), metalMat);
  trim.position.set(0, h * 0.68, d / 2 + 0.06);
  g.add(trim);

  const worldPos = new THREE.Vector3(0, 0, d / 2 + 2.5).applyAxisAngle(new THREE.Vector3(0, 1, 0), store.rotationY).add(new THREE.Vector3(...store.position));
  interactables.push({
    position: worldPos,
    radius: 5.5,
    target: { type: 'closed', storeName: store.name, label: `${store.name} — Opening Soon` },
  });
}

function buildLeaseBay(store: StoreDefinition, g: THREE.Group, metalMat: THREE.Material) {
  const [w, h, d] = store.size;
  const bay = new THREE.Mesh(new THREE.BoxGeometry(w, h - 2.0, d), new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.8 }));
  bay.position.set(0, (h - 2.0) / 2, 0);
  g.add(bay);
  const tex = createSignTexture('LEASE AVAILABLE', 'ROOM FOR FUTURE RESTAURANT', '#0f172a', '#334155', '#94a3b8');
  const panel = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.84, h * 0.52), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.5 }));
  panel.position.set(0, h * 0.38, d / 2 + 0.08);
  g.add(panel);
  const counter = new THREE.Mesh(new THREE.BoxGeometry(w * 0.9, 1.0, 0.8), metalMat);
  counter.position.set(0, 0.5, d / 2 - 0.5);
  g.add(counter);
}

function buildFoodStall(
  store: StoreDefinition,
  g: THREE.Group,
  clerks: AnimatedClerk[],
  interactables: InteractableZone[],
  metalMat: THREE.Material,
  graniteMat: THREE.Material
) {
  const [w, h, d] = store.size;
  const menu = FOOD_MENUS[store.id as FoodStoreId];

  const back = new THREE.Mesh(new THREE.BoxGeometry(w, h - 2.0, 0.5), new THREE.MeshStandardMaterial({ color: store.brandPrimary, roughness: 0.55 }));
  back.position.set(0, (h - 2.0) / 2, -d / 2 + 0.25);
  g.add(back);

  [-w / 2 + 0.25, w / 2 - 0.25].forEach((x) => {
    const side = new THREE.Mesh(new THREE.BoxGeometry(0.5, h - 2.0, d), graniteMat);
    side.position.set(x, (h - 2.0) / 2, 0);
    g.add(side);
  });

  // Backlit 2008 menu board
  const menuTex = createMenuBoardTexture(
    menu.name,
    menu.color,
    menu.accent,
    menu.items.map((it) => `${it.name} .......... $${it.price.toFixed(2)}`)
  );
  const board = new THREE.Mesh(
    new THREE.PlaneGeometry(w * 0.86, 2.25),
    new THREE.MeshStandardMaterial({ map: menuTex, emissiveMap: menuTex, emissive: '#ffffff', emissiveIntensity: 0.58 })
  );
  board.position.set(0, 2.75, -d / 2 + 0.6);
  g.add(board);

  // Ordering counter with accent strip & granite top
  const counterBase = new THREE.Mesh(new THREE.BoxGeometry(w - 0.6, 1.0, 1.2), new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.35 }));
  counterBase.position.set(0, 0.5, d / 2 - 0.75);
  counterBase.castShadow = true;
  g.add(counterBase);
  const counterTop = new THREE.Mesh(new THREE.BoxGeometry(w - 0.5, 0.12, 1.38), graniteMat);
  counterTop.position.set(0, 1.04, d / 2 - 0.75);
  g.add(counterTop);
  const trim = new THREE.Mesh(new THREE.BoxGeometry(w - 0.55, 0.15, 1.26), new THREE.MeshStandardMaterial({ color: menu.accent, roughness: 0.3 }));
  trim.position.set(0, 0.88, d / 2 - 0.75);
  g.add(trim);

  // Cash registers + napkin holder
  [-2.0, 2.0].forEach((rx) => {
    const reg = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.42, 0.45), metalMat);
    reg.position.set(rx, 1.3, d / 2 - 0.75);
    g.add(reg);
  });

  if (store.clerkUniform) {
    const clerk = buildProceduralClerk(store.clerkUniform);
    clerk.group.position.set(0, 0, d / 2 - 2.0);
    g.add(clerk.group);
    clerks.push(clerk);
  }

  const worldPos = new THREE.Vector3(0, 0, d / 2 + 2.2).applyAxisAngle(new THREE.Vector3(0, 1, 0), store.rotationY).add(new THREE.Vector3(...store.position));
  interactables.push({
    position: worldPos,
    radius: 4.8,
    target: { type: 'food', storeId: store.id as FoodStoreId, label: `Order at ${store.name} (2008 Prices)` },
  });
}

function buildShellRoom(w: number, h: number, d: number, floorMat: THREE.Material, wallMat: THREE.Material, g: THREE.Group) {
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(w, d), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = 0.025;
  floor.receiveShadow = true;
  g.add(floor);

  const back = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.4), wallMat);
  back.position.set(0, h / 2, -d / 2);
  g.add(back);

  [-w / 2, w / 2].forEach((x) => {
    const side = new THREE.Mesh(new THREE.BoxGeometry(0.4, h, d), wallMat);
    side.position.set(x, h / 2, 0);
    g.add(side);
  });
}

function buildTheaterInterior(
  store: StoreDefinition,
  g: THREE.Group,
  textures: MallTextures,
  config: MallConfig,
  clerks: AnimatedClerk[],
  interactables: InteractableZone[],
  metalMat: THREE.Material,
  lightStripMat: THREE.Material
) {
  const [w, h, d] = store.size;
  const floorMat = new THREE.MeshStandardMaterial({ map: textures.theaterCarpet, roughness: 0.9 });
  const wallMat = new THREE.MeshStandardMaterial({ color: '#1a1824', roughness: 0.82 });
  buildShellRoom(w, h, d, floorMat, wallMat, g);

  const mediaFiles = store.mediaKey ? config.files[store.mediaKey] : [];

  // Ceiling light guide down hallway
  const runner = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.1, d - 6), lightStripMat);
  runner.position.set(0, h - 2.3, -1);
  g.add(runner);

  // Ticket podium & clerk
  const kiosk = new THREE.Mesh(new THREE.BoxGeometry(4.2, 1.15, 1.2), new THREE.MeshStandardMaterial({ color: store.brandPrimary, roughness: 0.35 }));
  kiosk.position.set(-4.5, 0.575, d / 2 - 3.6);
  g.add(kiosk);
  if (store.clerkUniform) {
    const clerk = buildProceduralClerk(store.clerkUniform);
    clerk.group.position.set(-4.5, 0, d / 2 - 4.7);
    g.add(clerk.group);
    clerks.push(clerk);
  }

  // 10-ROOM MULTIPLEX HALLWAY (5 doors left, 5 doors right)
  for (let i = 0; i < 10; i++) {
    const isLeft = i < 5;
    const row = isLeft ? i : i - 5;
    const zPos = 5.5 - row * 4.2;
    const xPos = isLeft ? -w / 2 + 0.32 : w / 2 - 0.32;
    const roomNum = i + 1;
    const assigned = mediaFiles[i % Math.max(1, mediaFiles.length)];
    const doorTex = createRoomDoorTexture(
      roomNum,
      assigned ? assigned.name.replace(/\.[^.]+$/, '') : `Room ${roomNum}`,
      store.accentColor
    );

    const door = new THREE.Mesh(
      new THREE.PlaneGeometry(2.15, 3.25),
      new THREE.MeshStandardMaterial({ map: doorTex, emissiveMap: doorTex, emissive: '#ffffff', emissiveIntensity: 0.3 })
    );
    door.position.set(xPos, 1.625, zPos);
    door.rotation.y = isLeft ? Math.PI / 2 : -Math.PI / 2;
    g.add(door);

    const sconce = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.18, 0.9), metalMat);
    sconce.position.set(isLeft ? xPos + 0.2 : xPos - 0.2, 3.55, zPos);
    g.add(sconce);

    const doorWorld = new THREE.Vector3(isLeft ? xPos + 2.2 : xPos - 2.2, 0, zPos)
      .applyAxisAngle(new THREE.Vector3(0, 1, 0), store.rotationY)
      .add(new THREE.Vector3(...store.position));
    interactables.push({
      position: doorWorld,
      radius: 2.8,
      target: {
        type: 'theater',
        mediaKey: store.mediaKey!,
        storeName: store.name,
        roomIndex: i,
        label: `Enter ${store.name} — Auditorium ${roomNum}`,
      },
    });
  }

  const entWorld = new THREE.Vector3(0, 0, d / 2 + 1.5).applyAxisAngle(new THREE.Vector3(0, 1, 0), store.rotationY).add(new THREE.Vector3(...store.position));
  interactables.push({
    position: entWorld,
    radius: 4.5,
    target: { type: 'theater', mediaKey: store.mediaKey!, storeName: store.name, label: `Browse ${store.name} (10 Rooms)` },
  });
}

function buildGalleryInterior(
  store: StoreDefinition,
  g: THREE.Group,
  textures: MallTextures,
  config: MallConfig,
  clerks: AnimatedClerk[],
  interactables: InteractableZone[],
  metalMat: THREE.Material,
  oakMat: THREE.Material,
  maxAnisotropy: number
) {
  const [w, h, d] = store.size;
  const floorMat = new THREE.MeshStandardMaterial({ map: textures.terrazzo, roughness: 0.18, metalness: 0.1 });
  const wallMat = new THREE.MeshStandardMaterial({ map: textures.galleryWall, roughness: 0.85 });
  buildShellRoom(w, h, d, floorMat, wallMat, g);

  const files = store.mediaKey ? config.files[store.mediaKey] : [];
  const texLoader = new THREE.TextureLoader();

  // Warm museum interior lighting so every artwork reads clearly & sharply
  const galleryLight = new THREE.PointLight('#fffaf0', 2.8, 42, 1.1);
  galleryLight.position.set(0, h - 2.6, 0);
  g.add(galleryLight);

  // Overhead track light bars along all 3 walls
  const trackMat = new THREE.MeshStandardMaterial({ color: '#18181b', roughness: 0.4, metalness: 0.7 });
  const backTrack = new THREE.Mesh(new THREE.BoxGeometry(w - 4, 0.14, 0.16), trackMat);
  backTrack.position.set(0, h - 2.8, -d / 2 + 2.4);
  g.add(backTrack);
  [-w / 2 + 2.4, w / 2 - 2.4].forEach((tx) => {
    const sideTrack = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.14, d - 6), trackMat);
    sideTrack.position.set(tx, h - 2.8, -1);
    g.add(sideTrack);
  });

  // Museum center bench
  const bench = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.48, 1.4), new THREE.MeshStandardMaterial({ color: '#27272a', roughness: 0.65 }));
  bench.position.set(0, 0.24, 0);
  g.add(bench);

  // Reception desk & clerk
  const desk = new THREE.Mesh(new THREE.BoxGeometry(4.0, 1.05, 1.1), oakMat);
  desk.position.set(-7, 0.525, d / 2 - 4);
  g.add(desk);
  if (store.clerkUniform) {
    const clerk = buildProceduralClerk(store.clerkUniform);
    clerk.group.position.set(-7, 0, d / 2 - 5.2);
    g.add(clerk.group);
    clerks.push(clerk);
  }

  // Evenly spaced museum gallery hanging slots — aspect ratio is ALWAYS locked to real image dimensions!
  const spots: { pos: [number, number, number]; rotY: number }[] = [];
  for (let i = 0; i < 6; i++) {
    spots.push({ pos: [-10.5 + i * 4.2, 3.2, -d / 2 + 0.3], rotY: 0 });
  }
  for (let i = 0; i < 5; i++) {
    spots.push({ pos: [-w / 2 + 0.3, 3.2, -9 + i * 4.6], rotY: Math.PI / 2 });
    spots.push({ pos: [w / 2 - 0.3, 3.2, -9 + i * 4.6], rotY: -Math.PI / 2 });
  }

  const frameMat = new THREE.MeshStandardMaterial({ color: '#18181b', roughness: 0.35, metalness: 0.4 });
  const matteMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.92 });
  const maxBoxW = 3.6;
  const maxBoxH = 3.2;

  spots.forEach((spot, idx) => {
    if (idx >= files.length) return; // Don't duplicate/spam images needlessly
    const entry = files[idx];

    const holder = new THREE.Group();
    holder.position.set(...spot.pos);
    holder.rotation.y = spot.rotY;
    g.add(holder);

    // Default placeholder until image loads & reports exact natural dimensions
    const frameMesh = new THREE.Mesh(new THREE.BoxGeometry(2.6, 2.2, 0.1), frameMat);
    const matteMesh = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 2.0), matteMat);
    matteMesh.position.z = 0.055;
    const artMat = new THREE.MeshBasicMaterial({ color: '#ffffff' });
    const artMesh = new THREE.Mesh(new THREE.PlaneGeometry(2.15, 1.75), artMat);
    artMesh.position.z = 0.065;

    holder.add(frameMesh, matteMesh, artMesh);

    texLoader.load(entry.url, (tex) => {
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = Math.min(8, maxAnisotropy);
      tex.generateMipmaps = true;
      tex.minFilter = THREE.LinearMipmapLinearFilter;
      tex.magFilter = THREE.LinearFilter;
      artMat.map = tex;
      artMat.needsUpdate = true;

      const img = tex.image as HTMLImageElement;
      if (img && img.naturalWidth > 0 && img.naturalHeight > 0) {
        const aspect = img.naturalWidth / img.naturalHeight;
        let fw = maxBoxW;
        let fh = fw / aspect;
        if (fh > maxBoxH) {
          fh = maxBoxH;
          fw = fh * aspect;
        }
        artMesh.geometry.dispose();
        artMesh.geometry = new THREE.PlaneGeometry(fw, fh);
        matteMesh.geometry.dispose();
        matteMesh.geometry = new THREE.PlaneGeometry(fw + 0.24, fh + 0.24);
        frameMesh.geometry.dispose();
        frameMesh.geometry = new THREE.BoxGeometry(fw + 0.4, fh + 0.4, 0.1);
      }
    });
  });

  // Subtle brass plaque near entrance
  const plaque = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.45, 0.08), metalMat);
  plaque.position.set(0, 1.25, d / 2 - 1.5);
  g.add(plaque);

  const entWorld = new THREE.Vector3(0, 0, d / 2 + 1.5).applyAxisAngle(new THREE.Vector3(0, 1, 0), store.rotationY).add(new THREE.Vector3(...store.position));
  interactables.push({
    position: entWorld,
    radius: 6.5,
    target: { type: 'gallery', mediaKey: store.mediaKey!, storeName: store.name, label: `View ${store.name} Exhibition (${files.length} works)` },
  });
}

function buildArcadeInterior(
  store: StoreDefinition,
  g: THREE.Group,
  textures: MallTextures,
  config: MallConfig,
  clerks: AnimatedClerk[],
  interactables: InteractableZone[],
  metalMat: THREE.Material,
  lightStripMat: THREE.Material
) {
  const [w, h, d] = store.size;
  const floorMat = new THREE.MeshStandardMaterial({ map: textures.arcadeCarpet, roughness: 0.85 });
  const wallMat = new THREE.MeshStandardMaterial({ color: '#11121d', roughness: 0.78 });
  buildShellRoom(w, h, d, floorMat, wallMat, g);

  const system: 'gba' | 'nds' = store.mediaKey === 'gameGold' ? 'nds' : 'gba';
  const roms = store.mediaKey ? config.files[store.mediaKey] : [];

  // Neon ceiling grid
  for (let i = -8; i <= 8; i += 8) {
    const strip = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.1, d - 6), lightStripMat);
    strip.position.set(i, h - 2.3, -1);
    g.add(strip);
  }

  // Counter & clerk
  const counter = new THREE.Mesh(new THREE.BoxGeometry(3.8, 1.05, 1.1), metalMat);
  counter.position.set(0, 0.525, d / 2 - 4);
  g.add(counter);
  if (store.clerkUniform) {
    const clerk = buildProceduralClerk(store.clerkUniform);
    clerk.group.position.set(0, 0, d / 2 - 5.2);
    g.add(clerk.group);
    clerks.push(clerk);
  }

  // Detailed upright arcade cabinets with control decks, joysticks, buttons, coin doors & stools!
  const cabBodyMat = new THREE.MeshStandardMaterial({ color: system === 'gba' ? '#1e293b' : '#27272a', roughness: 0.4, metalness: 0.35 });
  const trimMat = new THREE.MeshStandardMaterial({ color: store.accentColor, emissive: store.accentColor, emissiveIntensity: 0.55 });
  const stickMat = new THREE.MeshStandardMaterial({ color: '#ef4444', roughness: 0.25, metalness: 0.2 });
  const btnColors = ['#22c55e', '#3b82f6', '#eab308', '#ec4899'];

  const count = Math.min(24, Math.max(12, roms.length));
  const cols = 6;
  for (let i = 0; i < count; i++) {
    const row = Math.floor(i / cols);
    const col = i % cols;
    const x = -9.5 + col * 3.8;
    const z = 5 - row * 4.8;
    const rom = roms[i % Math.max(1, roms.length)];
    const cabGroup = new THREE.Group();
    cabGroup.position.set(x, 0, z);

    // Lower cabinet base
    const base = new THREE.Mesh(new THREE.BoxGeometry(1.18, 1.02, 0.92), cabBodyMat);
    base.position.y = 0.51;
    base.castShadow = true;
    cabGroup.add(base);

    // Upper monitor housing
    const upper = new THREE.Mesh(new THREE.BoxGeometry(1.18, 1.12, 0.78), cabBodyMat);
    upper.position.set(0, 1.56, -0.06);
    upper.castShadow = true;
    cabGroup.add(upper);

    // Glowing marquee header
    const marquee = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.26, 0.24), trimMat);
    marquee.position.set(0, 2.02, 0.38);
    cabGroup.add(marquee);

    // Coin door
    const coinDoor = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.42, 0.04), metalMat);
    coinDoor.position.set(0, 0.48, 0.47);
    cabGroup.add(coinDoor);
    [-0.1, 0.1].forEach((ox) => {
      const slot = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 0.05), new THREE.MeshBasicMaterial({ color: '#f97316' }));
      slot.position.set(ox, 0.56, 0.48);
      cabGroup.add(slot);
    });

    // Control deck protruding forward
    const deck = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.14, 0.44), cabBodyMat);
    deck.position.set(0, 1.02, 0.55);
    deck.rotation.x = 0.14;
    cabGroup.add(deck);

    // Joystick
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.14, 8), metalMat);
    shaft.position.set(-0.28, 1.14, 0.56);
    cabGroup.add(shaft);
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.042, 10, 10), stickMat);
    ball.position.set(-0.28, 1.22, 0.56);
    cabGroup.add(ball);

    // Colorful arcade buttons
    for (let b = 0; b < 4; b++) {
      const btn = new THREE.Mesh(
        new THREE.CylinderGeometry(0.028, 0.028, 0.03, 10),
        new THREE.MeshStandardMaterial({ color: btnColors[b], emissive: btnColors[b], emissiveIntensity: 0.3 })
      );
      btn.position.set(0.05 + (b % 2) * 0.11, 1.09, 0.50 + Math.floor(b / 2) * 0.11);
      cabGroup.add(btn);
    }

    // Crisp CRT / Dual-Screen DS Display
    const screenTex = createCabinetScreenTexture(rom ? rom.name : `${system.toUpperCase()} Slot ${i + 1}`, system, i);
    const screenMat = new THREE.MeshBasicMaterial({ map: screenTex });
    if (system === 'nds') {
      const topScr = new THREE.Mesh(new THREE.PlaneGeometry(0.88, 0.46), screenMat);
      topScr.position.set(0, 1.65, 0.34);
      cabGroup.add(topScr);
      const botScr = new THREE.Mesh(new THREE.PlaneGeometry(0.88, 0.38), screenMat);
      botScr.position.set(0, 1.22, 0.36);
      botScr.rotation.x = -0.2;
      cabGroup.add(botScr);
    } else {
      const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.92, 0.68), screenMat);
      scr.position.set(0, 1.48, 0.34);
      cabGroup.add(scr);
    }

    // Padded arcade stool in front
    const stoolTop = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.08, 14), new THREE.MeshStandardMaterial({ color: '#18181b', roughness: 0.55 }));
    stoolTop.position.set(0, 0.58, 1.22);
    cabGroup.add(stoolTop);
    const stoolLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.16, 0.56, 10), metalMat);
    stoolLeg.position.set(0, 0.28, 1.22);
    cabGroup.add(stoolLeg);

    g.add(cabGroup);

    // Make individual front-row cabinets directly playable
    if (roms.length > 0 && i < roms.length) {
      const cabWorld = new THREE.Vector3(x, 0, z + 1.4)
        .applyAxisAngle(new THREE.Vector3(0, 1, 0), store.rotationY)
        .add(new THREE.Vector3(...store.position));
      interactables.push({
        position: cabWorld,
        radius: 1.9,
        target: {
          type: 'arcade',
          mediaKey: store.mediaKey!,
          storeName: store.name,
          system,
          gameIndex: i,
          label: `Play ${rom.name.replace(/\.(gba|nds|zip)$/i, '')}`,
        },
      });
    }
  }

  const entWorld = new THREE.Vector3(0, 0, d / 2 + 1.5).applyAxisAngle(new THREE.Vector3(0, 1, 0), store.rotationY).add(new THREE.Vector3(...store.position));
  interactables.push({
    position: entWorld,
    radius: 5.5,
    target: {
      type: 'arcade',
      mediaKey: store.mediaKey!,
      storeName: store.name,
      system,
      label: `Play at ${store.name} (${roms.length} ROMs loaded)`,
    },
  });
}

function buildClothingInterior(
  store: StoreDefinition,
  g: THREE.Group,
  textures: MallTextures,
  clerks: AnimatedClerk[],
  interactables: InteractableZone[],
  metalMat: THREE.Material,
  glassMat: THREE.Material
) {
  const [w, h, d] = store.size;
  const isGoth = store.id === 'raven_thorn';
  const floorMat = new THREE.MeshStandardMaterial({
    map: isGoth ? textures.gothFloor : textures.aeroWood,
    roughness: isGoth ? 0.26 : 0.44,
    metalness: isGoth ? 0.14 : 0.04,
  });
  const wallMat = new THREE.MeshStandardMaterial({
    color: isGoth ? '#16141a' : '#f1ece2',
    roughness: 0.7,
  });
  buildShellRoom(w, h, d, floorMat, wallMat, g);
  buildGlassStorefront(w, h, d, g, metalMat, glassMat);

  // Warm interior retail lighting
  const shopLight = new THREE.PointLight(isGoth ? '#fda4af' : '#fff7ed', 2.4, 34, 1.2);
  shopLight.position.set(0, h - 2.6, 0);
  g.add(shopLight);

  const rackColor = isGoth ? '#27272a' : '#1b365d';
  const swatchColors = isGoth
    ? ['#111114', '#8b1e2d', '#4c1d95', '#3f3f46']
    : ['#1d4ed8', '#f8fafc', '#c9404b', '#2d6a4f'];

  for (let row = 0; row < 2; row++) {
    for (let col = -1; col <= 1; col++) {
      const rx = col * 6.2;
      const rz = -3 + row * 6;
      const rack = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.08, 0.08), metalMat);
      rack.position.set(rx, 1.55, rz);
      g.add(rack);
      [-1.5, 1.5].forEach((ox) => {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.55, 0.7), metalMat);
        leg.position.set(rx + ox, 0.775, rz);
        g.add(leg);
      });
      for (let gIdx = 0; gIdx < 5; gIdx++) {
        const garment = new THREE.Mesh(
          new THREE.CapsuleGeometry(0.16, 0.56, 6, 10),
          new THREE.MeshStandardMaterial({ color: swatchColors[(gIdx + row) % swatchColors.length], roughness: 0.75 })
        );
        garment.scale.set(1.0, 1.0, 0.45);
        garment.position.set(rx - 1.0 + gIdx * 0.5, 1.05, rz);
        g.add(garment);
      }
      const base = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.08, 1.0), new THREE.MeshStandardMaterial({ color: rackColor, roughness: 0.6 }));
      base.position.set(rx, 0.06, rz);
      g.add(base);
    }
  }

  const desk = new THREE.Mesh(new THREE.BoxGeometry(4.4, 1.05, 1.2), new THREE.MeshStandardMaterial({ color: isGoth ? '#09090b' : '#f1ebe0', roughness: 0.3 }));
  desk.position.set(0, 0.525, -d / 2 + 2.8);
  g.add(desk);
  if (store.clerkUniform) {
    const clerk = buildProceduralClerk(store.clerkUniform);
    clerk.group.position.set(0, 0, -d / 2 + 1.6);
    g.add(clerk.group);
    clerks.push(clerk);
  }

  const entWorld = new THREE.Vector3(0, 0, d / 2 + 1.5).applyAxisAngle(new THREE.Vector3(0, 1, 0), store.rotationY).add(new THREE.Vector3(...store.position));
  interactables.push({
    position: entWorld,
    radius: 7.5,
    target: {
      type: 'clothing',
      storeId: store.id as 'raven_thorn' | 'harbor_coast',
      label: `Shop at ${store.name} (230 Pieces)`,
    },
  });
}
