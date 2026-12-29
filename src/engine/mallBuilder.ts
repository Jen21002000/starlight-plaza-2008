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

export function buildStarlightMall(textures: MallTextures, config: MallConfig): BuiltMall {
  const group = new THREE.Group();
  const clerks: AnimatedClerk[] = [];
  const interactables: InteractableZone[] = [];

  // ── MAIN TERRAZZO FLOOR ──
  const floorMat = new THREE.MeshStandardMaterial({
    map: textures.terrazzo,
    roughness: 0.24,
    metalness: 0.08,
  });
  const mainFloor = new THREE.Mesh(new THREE.PlaneGeometry(160, 160), floorMat);
  mainFloor.rotation.x = -Math.PI / 2;
  mainFloor.receiveShadow = true;
  group.add(mainFloor);

  // ── FOOD COURT FLOOR INLAY ──
  const fcFloorMat = new THREE.MeshStandardMaterial({
    map: textures.foodcourtTile,
    roughness: 0.34,
    metalness: 0.06,
  });
  const fcFloor = new THREE.Mesh(new THREE.PlaneGeometry(78, 32), fcFloorMat);
  fcFloor.rotation.x = -Math.PI / 2;
  fcFloor.position.set(0, 0.015, -14);
  fcFloor.receiveShadow = true;
  group.add(fcFloor);

  // ── PERIMETER MALL WALLS ──
  const wallMat = new THREE.MeshStandardMaterial({
    map: textures.wallPanel,
    roughness: 0.72,
    metalness: 0.06,
  });
  const metalMat = new THREE.MeshStandardMaterial({
    map: textures.brushedMetal,
    roughness: 0.28,
    metalness: 0.82,
  });

  const wallDefs: [number, number, number, number, number, number][] = [
    [0, 6, -74, 152, 12, 1.5], // North
    [0, 6, 66, 152, 12, 1.5],  // South
    [-74, 6, -4, 1.5, 12, 142], // West
    [74, 6, -4, 1.5, 12, 142],  // East
  ];
  wallDefs.forEach(([x, y, z, w, h, d]) => {
    const wall = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wallMat);
    wall.position.set(x, y, z);
    wall.receiveShadow = true;
    group.add(wall);
  });

  // ── 2008 GLASS SKYLIGHT ATRIUM CEILING & TRUSSES ──
  const glassMat = new THREE.MeshStandardMaterial({
    color: '#bae6fd',
    emissive: '#38bdf8',
    emissiveIntensity: 0.28,
    roughness: 0.12,
    metalness: 0.2,
    transparent: true,
    opacity: 0.42,
    side: THREE.DoubleSide,
  });
  const skylight = new THREE.Mesh(new THREE.PlaneGeometry(52, 52), glassMat);
  skylight.rotation.x = Math.PI / 2;
  skylight.position.set(0, 12.2, 6);
  group.add(skylight);

  // Steel skylight trusses
  for (let i = -24; i <= 24; i += 8) {
    const beamX = new THREE.Mesh(new THREE.BoxGeometry(52, 0.35, 0.35), metalMat);
    beamX.position.set(0, 12, 6 + i);
    group.add(beamX);

    const beamZ = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.35, 52), metalMat);
    beamZ.position.set(i, 12, 6);
    group.add(beamZ);
  }

  // Ceiling perimeter beams & recessed warm downlights
  const ceilingMat = new THREE.MeshStandardMaterial({ color: '#e7e2d5', roughness: 0.85 });
  const ceilDefs: [number, number, number, number, number][] = [
    [0, 11.8, -44, 148, 52],
    [0, 11.8, 49, 148, 34],
    [-49, 11.8, 6, 48, 52],
    [49, 11.8, 6, 48, 52],
  ];
  ceilDefs.forEach(([x, y, z, w, d]) => {
    const c = new THREE.Mesh(new THREE.PlaneGeometry(w, d), ceilingMat);
    c.rotation.x = Math.PI / 2;
    c.position.set(x, y, z);
    group.add(c);
  });

  // ── CENTRAL ATRIUM FOUNTAIN (2008 classic centerpiece!) ──
  const fountainBase = new THREE.Mesh(
    new THREE.CylinderGeometry(5.2, 5.6, 0.75, 36),
    new THREE.MeshStandardMaterial({ color: '#d6cfc2', roughness: 0.35, metalness: 0.1 })
  );
  fountainBase.position.set(0, 0.375, 16);
  fountainBase.receiveShadow = true;
  fountainBase.castShadow = true;
  group.add(fountainBase);

  const fountainRim = new THREE.Mesh(
    new THREE.TorusGeometry(5.15, 0.24, 14, 48),
    metalMat
  );
  fountainRim.rotation.x = Math.PI / 2;
  fountainRim.position.set(0, 0.78, 16);
  group.add(fountainRim);

  const fountainWater = new THREE.Mesh(
    new THREE.CylinderGeometry(4.9, 4.9, 0.12, 36),
    new THREE.MeshStandardMaterial({
      color: '#38bdf8',
      emissive: '#0284c7',
      emissiveIntensity: 0.25,
      roughness: 0.08,
      metalness: 0.35,
      transparent: true,
      opacity: 0.85,
    })
  );
  fountainWater.position.set(0, 0.68, 16);
  group.add(fountainWater);

  const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.9, 2.5, 20), metalMat);
  spire.position.set(0, 1.5, 16);
  spire.castShadow = true;
  group.add(spire);

  // ── PALM PLANTERS & SEATING BENCHES ──
  const planterPositions: [number, number][] = [
    [-12, 16], [12, 16], [-12, 32], [12, 32], [-24, 4], [24, 4],
  ];
  planterPositions.forEach(([x, z]) => {
    const box = new THREE.Mesh(
      new THREE.CylinderGeometry(1.5, 1.3, 0.85, 18),
      new THREE.MeshStandardMaterial({ color: '#785a3c', roughness: 0.7 })
    );
    box.position.set(x, 0.425, z);
    box.castShadow = true;
    box.receiveShadow = true;
    group.add(box);

    const soil = new THREE.Mesh(
      new THREE.CylinderGeometry(1.38, 1.38, 0.1, 18),
      new THREE.MeshStandardMaterial({ color: '#3b2b1e', roughness: 0.95 })
    );
    soil.position.set(x, 0.82, z);
    group.add(soil);

    const trunk = new THREE.Mesh(
      new THREE.CylinderGeometry(0.14, 0.24, 4.2, 10),
      new THREE.MeshStandardMaterial({ color: '#6b4c35', roughness: 0.92 })
    );
    trunk.position.set(x, 2.8, z);
    trunk.castShadow = true;
    group.add(trunk);

    const frondMat = new THREE.MeshStandardMaterial({ color: '#2f6d3a', roughness: 0.65, side: THREE.DoubleSide });
    for (let i = 0; i < 8; i++) {
      const ang = (i / 8) * Math.PI * 2;
      const frond = new THREE.Mesh(new THREE.ConeGeometry(0.52, 2.7, 5), frondMat);
      frond.position.set(x + Math.cos(ang) * 0.95, 4.9, z + Math.sin(ang) * 0.95);
      frond.rotation.z = -Math.cos(ang) * 1.15;
      frond.rotation.x = Math.sin(ang) * 1.15;
      frond.scale.set(0.35, 1, 1);
      group.add(frond);
    }
  });

  // Food court tables & chairs (plenty of open space for more restaurants!)
  const tableMat = new THREE.MeshStandardMaterial({ color: '#f3ede0', roughness: 0.3 });
  const chairMat = new THREE.MeshStandardMaterial({ color: '#b45309', roughness: 0.55 });
  for (let row = 0; row < 2; row++) {
    for (let col = -3; col <= 3; col++) {
      const tx = col * 6.5;
      const tz = -12 + row * 6.5;
      const top = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.05, 0.1, 20), tableMat);
      top.position.set(tx, 0.78, tz);
      top.castShadow = true;
      top.receiveShadow = true;
      group.add(top);

      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.18, 0.78, 12), metalMat);
      leg.position.set(tx, 0.39, tz);
      group.add(leg);

      for (let c = 0; c < 4; c++) {
        const ang = (c / 4) * Math.PI * 2 + 0.4;
        const chair = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.25, 0.08, 10), chairMat);
        chair.position.set(tx + Math.cos(ang) * 1.35, 0.46, tz + Math.sin(ang) * 1.35);
        group.add(chair);
      }
    }
  }

  // ── 2008 MALL DIRECTORY SIGN ──
  const dirTex = createSignTexture('STARLIGHT PLAZA • 2008', 'NORTH: THEATERS • EAST: GALLARIES • WEST: ARCADES • SOUTH: FASHION', '#1e293b', '#334155', '#fde047');
  const dirSign = new THREE.Mesh(new THREE.BoxGeometry(8, 2, 0.3), new THREE.MeshStandardMaterial({ map: dirTex, emissiveMap: dirTex, emissive: '#ffffff', emissiveIntensity: 0.4 }));
  dirSign.position.set(0, 3.6, 28);
  group.add(dirSign);

  const dirPole = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 3.6, 12), metalMat);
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

    // Header lightbox sign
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
      emissiveIntensity: 0.55,
      roughness: 0.25,
    });
    const signBox = new THREE.Mesh(new THREE.BoxGeometry(store.size[0] * 0.88, 1.8, 0.45), signMat);
    signBox.position.set(0, store.size[1] - 0.9, store.size[2] / 2 + 0.1);
    storeGroup.add(signBox);

    if (store.kind === 'lease') {
      buildLeaseBay(store, storeGroup, metalMat);
    } else if (store.kind === 'food') {
      buildFoodStall(store, storeGroup, clerks, interactables, metalMat);
    } else if (!hasMedia) {
      buildShutteredStore(store, storeGroup, interactables, wallMat, metalMat);
    } else if (store.kind === 'theater') {
      buildTheaterInterior(store, storeGroup, textures, config, clerks, interactables, metalMat);
    } else if (store.kind === 'gallery') {
      buildGalleryInterior(store, storeGroup, textures, config, clerks, interactables, metalMat);
    } else if (store.kind === 'arcade') {
      buildArcadeInterior(store, storeGroup, textures, config, clerks, interactables, metalMat);
    } else if (store.kind === 'clothing') {
      buildClothingInterior(store, storeGroup, textures, clerks, interactables, metalMat);
    }

    // Subtle entrance point light
    const lightColor = hasMedia ? store.accentColor : '#facc15';
    const entranceLight = new THREE.PointLight(lightColor, store.kind === 'food' ? 1.8 : 2.2, 20, 1.5);
    entranceLight.position.set(0, store.size[1] - 2.2, store.size[2] / 2 + 2.2);
    storeGroup.add(entranceLight);

    // Subtle clerk animation phase offset
    if (clerks.length > 0) {
      clerks[clerks.length - 1].phase = idx * 1.1;
    }

    group.add(storeGroup);
  });

  return { group, clerks, interactables, fountainWater };
}

function buildShutteredStore(
  store: StoreDefinition,
  g: THREE.Group,
  interactables: InteractableZone[],
  wallMat: THREE.Material,
  metalMat: THREE.Material
) {
  const [w, h, d] = store.size;
  const shell = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wallMat);
  shell.position.set(0, h / 2, 0);
  g.add(shell);

  const shutterTex = createOpeningSoonTexture(store.name);
  const shutter = new THREE.Mesh(
    new THREE.PlaneGeometry(w * 0.82, h * 0.68),
    new THREE.MeshStandardMaterial({
      map: shutterTex,
      emissiveMap: shutterTex,
      emissive: '#ffffff',
      emissiveIntensity: 0.22,
      roughness: 0.55,
      metalness: 0.4,
    })
  );
  shutter.position.set(0, h * 0.36, d / 2 + 0.08);
  g.add(shutter);

  // Frame trim
  const trim = new THREE.Mesh(new THREE.BoxGeometry(w * 0.88, 0.3, 0.4), metalMat);
  trim.position.set(0, h * 0.72, d / 2 + 0.05);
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
  const bay = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.8 }));
  bay.position.set(0, h / 2, 0);
  g.add(bay);

  const tex = createSignTexture('LEASE AVAILABLE', 'ROOM FOR FUTURE RESTAURANT', '#0f172a', '#334155', '#94a3b8');
  const panel = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.85, h * 0.55), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.5 }));
  panel.position.set(0, h * 0.42, d / 2 + 0.08);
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
  metalMat: THREE.Material
) {
  const [w, h, d] = store.size;
  const menu = FOOD_MENUS[store.id as FoodStoreId];

  // Stall shell
  const back = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.5), new THREE.MeshStandardMaterial({ color: store.brandPrimary, roughness: 0.6 }));
  back.position.set(0, h / 2, -d / 2 + 0.25);
  g.add(back);

  const sideMat = new THREE.MeshStandardMaterial({ color: '#27272a', roughness: 0.65 });
  [-w / 2 + 0.25, w / 2 - 0.25].forEach((x) => {
    const side = new THREE.Mesh(new THREE.BoxGeometry(0.5, h, d), sideMat);
    side.position.set(x, h / 2, 0);
    g.add(side);
  });

  // Backlit 2008 Menu Board
  const menuTex = createMenuBoardTexture(
    menu.name,
    menu.color,
    menu.accent,
    menu.items.map((it) => `${it.name} .......... $${it.price.toFixed(2)}`)
  );
  const board = new THREE.Mesh(
    new THREE.PlaneGeometry(w * 0.84, 2.3),
    new THREE.MeshStandardMaterial({ map: menuTex, emissiveMap: menuTex, emissive: '#ffffff', emissiveIntensity: 0.5 })
  );
  board.position.set(0, 3.05, -d / 2 + 0.62);
  g.add(board);

  // Ordering counter
  const counter = new THREE.Mesh(new THREE.BoxGeometry(w - 0.8, 1.05, 1.2), new THREE.MeshStandardMaterial({ color: '#f1f5f9', roughness: 0.28, metalness: 0.1 }));
  counter.position.set(0, 0.525, d / 2 - 0.8);
  counter.castShadow = true;
  g.add(counter);

  // Counter trim strip
  const trim = new THREE.Mesh(new THREE.BoxGeometry(w - 0.78, 0.14, 1.24), new THREE.MeshStandardMaterial({ color: menu.accent, roughness: 0.35 }));
  trim.position.set(0, 0.96, d / 2 - 0.8);
  g.add(trim);

  // Cash registers
  [-1.8, 1.8].forEach((rx) => {
    const reg = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.42, 0.45), metalMat);
    reg.position.set(rx, 1.26, d / 2 - 0.8);
    g.add(reg);
  });

  // Procedural Clerk behind counter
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

function buildShellRoom(
  w: number,
  h: number,
  d: number,
  floorMat: THREE.Material,
  wallMat: THREE.Material,
  g: THREE.Group
) {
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

  // Front doorway headers so player can walk cleanly inside!
  [-w * 0.34, w * 0.34].forEach((x) => {
    const frontPillar = new THREE.Mesh(new THREE.BoxGeometry(w * 0.32, h, 0.4), wallMat);
    frontPillar.position.set(x, h / 2, d / 2);
    g.add(frontPillar);
  });
}

function buildTheaterInterior(
  store: StoreDefinition,
  g: THREE.Group,
  textures: MallTextures,
  config: MallConfig,
  clerks: AnimatedClerk[],
  interactables: InteractableZone[],
  metalMat: THREE.Material
) {
  const [w, h, d] = store.size;
  const floorMat = new THREE.MeshStandardMaterial({ map: textures.theaterCarpet, roughness: 0.9 });
  const wallMat = new THREE.MeshStandardMaterial({ color: '#1b1a24', roughness: 0.85 });
  buildShellRoom(w, h, d, floorMat, wallMat, g);

  const mediaFiles = store.mediaKey ? config.files[store.mediaKey] : [];

  // Ticket kiosk & clerk near front lobby
  const kiosk = new THREE.Mesh(new THREE.BoxGeometry(4.2, 1.15, 1.2), new THREE.MeshStandardMaterial({ color: store.brandPrimary, roughness: 0.35 }));
  kiosk.position.set(-4.5, 0.575, d / 2 - 3.6);
  g.add(kiosk);

  if (store.clerkUniform) {
    const clerk = buildProceduralClerk(store.clerkUniform);
    clerk.group.position.set(-4.5, 0, d / 2 - 4.7);
    g.add(clerk.group);
    clerks.push(clerk);
  }

  // ACCURATE 10-ROOM MULTIPLEX HALLWAY (5 doors on left: 1–5, 5 doors on right: 6–10)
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
      new THREE.PlaneGeometry(2.1, 3.2),
      new THREE.MeshStandardMaterial({
        map: doorTex,
        emissiveMap: doorTex,
        emissive: '#ffffff',
        emissiveIntensity: 0.25,
      })
    );
    door.position.set(xPos, 1.6, zPos);
    door.rotation.y = isLeft ? Math.PI / 2 : -Math.PI / 2;
    g.add(door);

    // Overhead glowing room sconce
    const sconce = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.18, 0.9), metalMat);
    sconce.position.set(isLeft ? xPos + 0.2 : xPos - 0.2, 3.5, zPos);
    g.add(sconce);

    // Individual room interaction zone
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

  // Main entrance interaction
  const entWorld = new THREE.Vector3(0, 0, d / 2 + 1.5)
    .applyAxisAngle(new THREE.Vector3(0, 1, 0), store.rotationY)
    .add(new THREE.Vector3(...store.position));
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
  metalMat: THREE.Material
) {
  const [w, h, d] = store.size;
  const floorMat = new THREE.MeshStandardMaterial({ map: textures.terrazzo, roughness: 0.2, metalness: 0.1 });
  const wallMat = new THREE.MeshStandardMaterial({ map: textures.galleryWall, roughness: 0.85 });
  buildShellRoom(w, h, d, floorMat, wallMat, g);

  const files = store.mediaKey ? config.files[store.mediaKey] : [];
  const texLoader = new THREE.TextureLoader();

  // Front reception desk + clerk
  const desk = new THREE.Mesh(new THREE.BoxGeometry(4.0, 1.05, 1.1), metalMat);
  desk.position.set(-6, 0.525, d / 2 - 4);
  g.add(desk);
  if (store.clerkUniform) {
    const clerk = buildProceduralClerk(store.clerkUniform);
    clerk.group.position.set(-6, 0, d / 2 - 5.2);
    g.add(clerk.group);
    clerks.push(clerk);
  }

  // Dynamically hang varying-size artworks along all 3 massive gallery walls!
  const frameSizes: [number, number][] = [
    [4.6, 3.2], [2.4, 3.4], [3.6, 2.5], [2.8, 2.8], [5.2, 2.9], [2.2, 3.0],
  ];
  const frameMat = new THREE.MeshStandardMaterial({ color: '#18181b', roughness: 0.35, metalness: 0.4 });
  const spots: { pos: [number, number, number]; rotY: number }[] = [];

  for (let i = 0; i < 6; i++) {
    spots.push({ pos: [-10 + i * 4.0, 3.4 + (i % 2) * 0.5, -d / 2 + 0.32], rotY: 0 });
  }
  for (let i = 0; i < 5; i++) {
    spots.push({ pos: [-w / 2 + 0.32, 3.4 + (i % 2) * 0.4, -9 + i * 4.5], rotY: Math.PI / 2 });
    spots.push({ pos: [w / 2 - 0.32, 3.4 + ((i + 1) % 2) * 0.4, -9 + i * 4.5], rotY: -Math.PI / 2 });
  }

  spots.forEach((spot, idx) => {
    if (files.length === 0) return;
    const entry = files[idx % files.length];
    const [fw, fh] = frameSizes[idx % frameSizes.length];
    const frame = new THREE.Mesh(new THREE.BoxGeometry(fw + 0.25, fh + 0.25, 0.12), frameMat);
    frame.position.set(...spot.pos);
    frame.rotation.y = spot.rotY;
    g.add(frame);

    const artMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.45 });
    texLoader.load(entry.url, (tex) => {
      tex.colorSpace = THREE.SRGBColorSpace;
      artMat.map = tex;
      artMat.needsUpdate = true;
    });
    const art = new THREE.Mesh(new THREE.PlaneGeometry(fw, fh), artMat);
    art.position.set(0, 0, 0.07);
    frame.add(art);
  });

  const entWorld = new THREE.Vector3(0, 0, d / 2 + 1.5)
    .applyAxisAngle(new THREE.Vector3(0, 1, 0), store.rotationY)
    .add(new THREE.Vector3(...store.position));
  interactables.push({
    position: entWorld,
    radius: 6.0,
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
  metalMat: THREE.Material
) {
  const [w, h, d] = store.size;
  const floorMat = new THREE.MeshStandardMaterial({ map: textures.arcadeCarpet, roughness: 0.85 });
  const wallMat = new THREE.MeshStandardMaterial({ color: '#11121d', roughness: 0.78 });
  buildShellRoom(w, h, d, floorMat, wallMat, g);

  const system: 'gba' | 'nds' = store.mediaKey === 'gameGold' ? 'nds' : 'gba';
  const roms = store.mediaKey ? config.files[store.mediaKey] : [];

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

  // Massive rows of arcade cabinets populated from user ROM folder!
  const cabBodyMat = new THREE.MeshStandardMaterial({ color: system === 'gba' ? '#1e293b' : '#27272a', roughness: 0.42, metalness: 0.35 });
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

    const body = new THREE.Mesh(new THREE.BoxGeometry(1.15, 2.05, 1.05), cabBodyMat);
    body.position.y = 1.025;
    body.castShadow = true;
    cabGroup.add(body);

    const screenTex = createCabinetScreenTexture(rom ? rom.name : `${system.toUpperCase()} Slot ${i + 1}`, system, i);
    const screenMat = new THREE.MeshStandardMaterial({
      map: screenTex,
      emissiveMap: screenTex,
      emissive: '#ffffff',
      emissiveIntensity: 0.72,
    });

    if (system === 'nds') {
      // Dual-screen arcade cabinet for GameGold!
      const topScr = new THREE.Mesh(new THREE.PlaneGeometry(0.86, 0.54), screenMat);
      topScr.position.set(0, 1.56, 0.54);
      cabGroup.add(topScr);
      const botScr = new THREE.Mesh(new THREE.PlaneGeometry(0.86, 0.48), screenMat);
      botScr.position.set(0, 1.06, 0.56);
      botScr.rotation.x = -0.3;
      cabGroup.add(botScr);
    } else {
      const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.7), screenMat);
      scr.position.set(0, 1.38, 0.54);
      cabGroup.add(scr);
    }

    // Marquee light bar
    const marquee = new THREE.Mesh(
      new THREE.BoxGeometry(1.12, 0.26, 0.24),
      new THREE.MeshStandardMaterial({ color: store.accentColor, emissive: store.accentColor, emissiveIntensity: 0.9 })
    );
    marquee.position.set(0, 1.98, 0.45);
    cabGroup.add(marquee);

    g.add(cabGroup);
  }

  const entWorld = new THREE.Vector3(0, 0, d / 2 + 1.5)
    .applyAxisAngle(new THREE.Vector3(0, 1, 0), store.rotationY)
    .add(new THREE.Vector3(...store.position));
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
  metalMat: THREE.Material
) {
  const [w, h, d] = store.size;
  const isGoth = store.id === 'raven_thorn';
  const floorMat = new THREE.MeshStandardMaterial({
    map: isGoth ? textures.gothFloor : textures.aeroWood,
    roughness: isGoth ? 0.28 : 0.48,
    metalness: isGoth ? 0.14 : 0.04,
  });
  const wallMat = new THREE.MeshStandardMaterial({
    color: isGoth ? '#16141a' : '#ece5d8',
    roughness: 0.72,
  });
  buildShellRoom(w, h, d, floorMat, wallMat, g);

  // Display clothing racks inside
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
          new THREE.BoxGeometry(0.42, 0.9, 0.16),
          new THREE.MeshStandardMaterial({ color: swatchColors[(gIdx + row) % swatchColors.length], roughness: 0.8 })
        );
        garment.position.set(rx - 1.0 + gIdx * 0.5, 1.05, rz);
        g.add(garment);
      }
      // Subtle plinth
      const base = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.08, 1.0), new THREE.MeshStandardMaterial({ color: rackColor, roughness: 0.6 }));
      base.position.set(rx, 0.06, rz);
      g.add(base);
    }
  }

  // Checkout desk + clerk
  const desk = new THREE.Mesh(new THREE.BoxGeometry(4.4, 1.05, 1.2), new THREE.MeshStandardMaterial({ color: isGoth ? '#09090b' : '#f1ebe0', roughness: 0.3 }));
  desk.position.set(0, 0.525, -d / 2 + 2.8);
  g.add(desk);
  if (store.clerkUniform) {
    const clerk = buildProceduralClerk(store.clerkUniform);
    clerk.group.position.set(0, 0, -d / 2 + 1.6);
    g.add(clerk.group);
    clerks.push(clerk);
  }

  // Entrance + desk interactable
  const entWorld = new THREE.Vector3(0, 0, d / 2 + 1.5)
    .applyAxisAngle(new THREE.Vector3(0, 1, 0), store.rotationY)
    .add(new THREE.Vector3(...store.position));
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
