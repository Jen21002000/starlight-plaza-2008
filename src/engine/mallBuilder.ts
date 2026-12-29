import * as THREE from 'three';
import { MALL_STORES } from '../data/mallLayout';
import { FOOD_MENUS } from '../data/catalog';
import type { FoodStoreId, InteractionTarget, MallConfig, StoreDefinition } from '../types';
import { type AnimatedClerk, buildProceduralClerk } from './clerkBuilder';
import {
  createBannerTexture,
  createCabinetScreenTexture,
  createFloorPlaqueTexture,
  createMenuBoardTexture,
  createMoviePosterTexture,
  createOpeningSoonTexture,
  createPrivacyDoorTexture,
  createSignTexture,
  createTheaterMarqueeTexture,
  type MallTextures,
} from './textures';

export interface InteractableZone {
  position: THREE.Vector3;
  radius: number;
  target: InteractionTarget;
}

export interface FloorZone {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  heightFn: (x: number, z: number) => number;
}

export interface PrivacyDoor {
  id: string;
  storeName: string;
  accent: string;
  pivot: THREE.Group;
  doorMesh: THREE.Mesh;
  isOpen: boolean;
  /** World-space barrier bounding box when closed */
  barrier: { minX: number; maxX: number; minZ: number; maxZ: number };
  interactZone: InteractableZone;
}

export interface NpcShopper {
  group: THREE.Group;
  start: THREE.Vector3;
  end: THREE.Vector3;
  speed: number;
  t: number;
  dir: 1 | -1;
  phase: number;
}

export interface BuiltMall {
  group: THREE.Group;
  clerks: AnimatedClerk[];
  npcs: NpcShopper[];
  privacyDoors: PrivacyDoor[];
  interactables: InteractableZone[];
  floorZones: FloorZone[];
  fountainWater?: THREE.Mesh;
  elevatorCab?: THREE.Group;
  fountainJet?: THREE.Mesh;
  videosToDispose: HTMLVideoElement[];
}

const GALLERY_FLOOR_H = 5.4;
const CORRIDOR_CEIL_Y = 8.4;

const LOGO_PATHS: Record<string, string> = {
  taco_bell: '/logos/taco_bell.svg',
  mcdonalds: '/logos/mcdonalds.svg',
  arbys: '/logos/arbys.svg',
  subway: '/logos/subway.svg',
};

export function buildStarlightMall(textures: MallTextures, config: MallConfig, maxAnisotropy = 8): BuiltMall {
  const group = new THREE.Group();
  const clerks: AnimatedClerk[] = [];
  const npcs: NpcShopper[] = [];
  const privacyDoors: PrivacyDoor[] = [];
  const interactables: InteractableZone[] = [];
  const floorZones: FloorZone[] = [];
  const videosToDispose: HTMLVideoElement[] = [];

  // ── SHARED HIGH-DEF MATERIALS ──
  const terrazzoMat = new THREE.MeshStandardMaterial({ map: textures.terrazzo, roughness: 0.16, metalness: 0.1 });
  const fcTileMat = new THREE.MeshStandardMaterial({ map: textures.foodcourtTile, roughness: 0.24, metalness: 0.06 });
  const wallMat = new THREE.MeshStandardMaterial({ map: textures.wallPanel, roughness: 0.64, metalness: 0.05 });
  const travertineMat = new THREE.MeshStandardMaterial({ map: textures.travertine, roughness: 0.56, metalness: 0.04 });
  const graniteMat = new THREE.MeshStandardMaterial({ map: textures.graniteDark, roughness: 0.22, metalness: 0.18 });
  const ceilingMat = new THREE.MeshStandardMaterial({ map: textures.ceilingGrid, roughness: 0.88, side: THREE.DoubleSide });
  const soffitMat = new THREE.MeshStandardMaterial({ color: '#f1ece1', roughness: 0.72, side: THREE.DoubleSide });
  const metalMat = new THREE.MeshStandardMaterial({ map: textures.brushedMetal, roughness: 0.22, metalness: 0.86 });
  const chromeMat = new THREE.MeshStandardMaterial({ color: '#e5e7eb', roughness: 0.12, metalness: 0.94 });
  const brassMat = new THREE.MeshStandardMaterial({ color: '#cca34d', roughness: 0.26, metalness: 0.85 });
  const oakMat = new THREE.MeshStandardMaterial({ map: textures.aeroWood, roughness: 0.52, metalness: 0.04 });
  const lightOakMat = new THREE.MeshStandardMaterial({ color: '#d4ab78', roughness: 0.58 });
  const creamPlasticMat = new THREE.MeshStandardMaterial({ color: '#eae4d8', roughness: 0.4 });
  const velvetMat = new THREE.MeshStandardMaterial({ map: textures.cinemaVelvet, roughness: 0.92, side: THREE.DoubleSide });
  const glassRailMat = new THREE.MeshStandardMaterial({
    color: '#d4f1ff',
    roughness: 0.08,
    metalness: 0.22,
    transparent: true,
    opacity: 0.34,
    side: THREE.DoubleSide,
  });
  const skylightGlowMat = new THREE.MeshBasicMaterial({ color: '#e0f2fe', side: THREE.DoubleSide });
  const potLightMat = new THREE.MeshBasicMaterial({ color: '#fffbeb' });
  const darkInteriorMat = new THREE.MeshStandardMaterial({ color: '#1b1e26', roughness: 0.88 });

  // ── 1. MASSIVE FLOOR (cleanly stopped East of X=+82 except the central East lobby Z:-10..+10 so underground galleries B1-B4 have NO blocking Y=0 floor!) ──
  const mainFloor = new THREE.Mesh(new THREE.PlaneGeometry(236, 384), terrazzoMat);
  mainFloor.rotation.x = -Math.PI / 2;
  mainFloor.position.set(-36, 0, -84); // covers X: -154 .. +82
  mainFloor.receiveShadow = true;
  group.add(mainFloor);
  // East floor covering North Cineplex anchor (Z < -66) & central East lobby (Z: -10..+10)
  const eastCineFloor = new THREE.Mesh(new THREE.PlaneGeometry(66, 208), terrazzoMat);
  eastCineFloor.rotation.x = -Math.PI / 2;
  eastCineFloor.position.set(115, 0, -170); // X: +82..+148, Z: -274..-66
  group.add(eastCineFloor);
  const eastLobbyFloor = new THREE.Mesh(new THREE.PlaneGeometry(66, 20), terrazzoMat);
  eastLobbyFloor.rotation.x = -Math.PI / 2;
  eastLobbyFloor.position.set(115, 0, 0); // X: +82..+148, Z: -10..+10
  group.add(eastLobbyFloor);
  const eastSouthCap = new THREE.Mesh(new THREE.PlaneGeometry(66, 38), terrazzoMat);
  eastSouthCap.rotation.x = -Math.PI / 2;
  eastSouthCap.position.set(115, 0, 85); // X: +82..+148, Z: +66..+104
  group.add(eastSouthCap);

  // Subtle dark granite accent tiles down every main corridor (like image_3.png!)
  const inlays: [number, number, number, number][] = [
    [0, 68, 0.9, 64],
    [0, -43, 0.9, 32],
    [-55, 0, 56, 0.9],
    [55, 0, 56, 0.9],
    // Center court framing border
    [0, -28, 56, 1.1],
    [0, 36, 56, 1.1],
    [-28, 4, 1.1, 64],
    [28, 4, 1.1, 64],
  ];
  inlays.forEach(([x, z, w, d]) => {
    const strip = new THREE.Mesh(new THREE.PlaneGeometry(w, d), graniteMat);
    strip.rotation.x = -Math.PI / 2;
    strip.position.set(x, 0.012, z);
    group.add(strip);
  });

  // Food court terracotta diamond tile
  const fcFloor = new THREE.Mesh(new THREE.PlaneGeometry(118, 54), fcTileMat);
  fcFloor.rotation.x = -Math.PI / 2;
  fcFloor.position.set(0, 0.016, -85);
  fcFloor.receiveShadow = true;
  group.add(fcFloor);

  // Grand Cineplex Lobby plush patterned carpet
  const cineFloor = new THREE.Mesh(
    new THREE.PlaneGeometry(256, 38),
    new THREE.MeshStandardMaterial({ map: textures.theaterCarpet, roughness: 0.9 })
  );
  cineFloor.rotation.x = -Math.PI / 2;
  cineFloor.position.set(0, 0.018, -130);
  cineFloor.receiveShadow = true;
  group.add(cineFloor);

  // ── 2. WATERTIGHT FULL-MALL ROOF & SKYLIGHT COFFERS (ZERO OPEN HOLES!) ──
  const fullRoof = new THREE.Mesh(new THREE.PlaneGeometry(310, 396), ceilingMat);
  fullRoof.rotation.x = Math.PI / 2;
  fullRoof.position.set(0, 13.8, -84);
  group.add(fullRoof);

  // Stepped corridor soffit ceiling at realistic intimate mall height (8.4m) with glowing square skylight wells!
  const addSkylightWell = (x: number, z: number, w = 8.5, d = 8.5, y = CORRIDOR_CEIL_Y) => {
    const frame = new THREE.Mesh(new THREE.BoxGeometry(w + 1.2, 0.85, d + 1.2), soffitMat);
    frame.position.set(x, y + 0.35, z);
    group.add(frame);
    const sky = new THREE.Mesh(new THREE.PlaneGeometry(w, d), skylightGlowMat);
    sky.rotation.x = Math.PI / 2;
    sky.position.set(x, y + 0.85, z);
    group.add(sky);
    const light = new THREE.PointLight('#f0f9ff', 1.6, 38, 1.15);
    light.position.set(x, y - 0.5, z);
    group.add(light);
  };

  // Downlight + skylight strips along ALL 4 Midway-style corridors
  for (let z = 44; z <= 88; z += 18) addSkylightWell(0, z, 7.5, 7.5);
  for (let z = -34; z >= -54; z -= 18) addSkylightWell(0, z, 7.5, 7.5);
  for (let x = -40; x >= -76; x -= 18) addSkylightWell(x, 0, 7.5, 7.5);
  for (let x = 40; x <= 76; x += 18) addSkylightWell(x, 0, 7.5, 7.5);
  // Central Atrium giant luminous barrel vault
  const vault = new THREE.Mesh(new THREE.PlaneGeometry(36, 48), skylightGlowMat);
  vault.rotation.x = Math.PI / 2;
  vault.position.set(0, 13.6, 4);
  group.add(vault);
  for (let z = -16; z <= 24; z += 10) {
    const rib = new THREE.Mesh(new THREE.BoxGeometry(38, 0.45, 0.55), metalMat);
    rib.position.set(0, 13.2, z);
    group.add(rib);
  }
  // Food court vaulted skylight well
  const fcSky = new THREE.Mesh(new THREE.PlaneGeometry(66, 28), skylightGlowMat);
  fcSky.rotation.x = Math.PI / 2;
  fcSky.position.set(0, 13.5, -80);
  group.add(fcSky);

  // Corridor ceiling decks framing walkways tightly at 8.4m
  const deckDefs: [number, number, number, number, number][] = [
    [-13.5, CORRIDOR_CEIL_Y, 66, 8, 60],
    [13.5, CORRIDOR_CEIL_Y, 66, 8, 60],
    [-13.5, CORRIDOR_CEIL_Y, -43, 8, 32],
    [13.5, CORRIDOR_CEIL_Y, -43, 8, 32],
    [-55, CORRIDOR_CEIL_Y, -12, 56, 8],
    [-55, CORRIDOR_CEIL_Y, 12, 56, 8],
    [55, CORRIDOR_CEIL_Y, -12, 56, 8],
    [55, CORRIDOR_CEIL_Y, 12, 56, 8],
  ];
  deckDefs.forEach(([x, y, z, w, d]) => {
    const dMesh = new THREE.Mesh(new THREE.BoxGeometry(w, 0.6, d), soffitMat);
    dMesh.position.set(x, y, z);
    group.add(dMesh);
  });

  // Recessed circular pot lights down corridors (warm glowing dots like image_2 & image_5!)
  const addPotLightRow = (positions: [number, number][]) => {
    positions.forEach(([lx, lz]) => {
      const p = new THREE.Mesh(new THREE.CircleGeometry(0.26, 12), potLightMat);
      p.rotation.x = Math.PI / 2;
      p.position.set(lx, CORRIDOR_CEIL_Y - 0.32, lz);
      group.add(p);
    });
  };
  for (let z = 38; z <= 90; z += 8) addPotLightRow([[-8.5, z], [8.5, z]]);
  for (let z = -30; z >= -54; z -= 8) addPotLightRow([[-8.5, z], [8.5, z]]);
  for (let x = -34; x >= -78; x -= 8) addPotLightRow([[x, -7.8], [x, 7.8]]);
  for (let x = 34; x <= 78; x += 8) addPotLightRow([[x, -7.8], [x, 7.8]]);

  // ── 3. MIDWAY-STYLE RECESSED STOREFRONT BAYS (Continuous walls flanking every corridor!) ──
  const buildCorridorStorefront = (x: number, z: number, rotY: number, w = 10, h = 6.8, shuttered = false, label = 'FOR LEASE') => {
    const bay = new THREE.Group();
    bay.position.set(x, 0, z);
    bay.rotation.y = rotY;

    // Dark recessed interior alcove behind glass
    const room = new THREE.Mesh(new THREE.BoxGeometry(w, h, 3.2), darkInteriorMat);
    room.position.set(0, h / 2, -1.7);
    bay.add(room);

    if (shuttered) {
      const sTex = createOpeningSoonTexture(label, true);
      const shutter = new THREE.Mesh(
        new THREE.PlaneGeometry(w * 0.88, h * 0.72),
        new THREE.MeshStandardMaterial({ map: sTex, roughness: 0.52, metalness: 0.45 })
      );
      shutter.position.set(0, h * 0.38, -0.05);
      bay.add(shutter);
    } else {
      const glass = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.88, h * 0.72), glassRailMat);
      glass.position.set(0, h * 0.38, -0.02);
      bay.add(glass);
      // Warm interior glow strip
      const glow = new THREE.Mesh(new THREE.BoxGeometry(w * 0.7, 0.14, 0.25), potLightMat);
      glow.position.set(0, h * 0.7, -1.4);
      bay.add(glow);
    }

    // Thick architectural travertine header & flanking pilasters (Midway Mall signature look!)
    const header = new THREE.Mesh(new THREE.BoxGeometry(w + 0.6, 1.8, 0.8), travertineMat);
    header.position.set(0, h - 0.9, 0.25);
    bay.add(header);
    [-w / 2 - 0.15, w / 2 + 0.15].forEach((px) => {
      const pier = new THREE.Mesh(new THREE.BoxGeometry(0.65, h, 0.75), travertineMat);
      pier.position.set(px, h / 2, 0.22);
      bay.add(pier);
    });
    const kick = new THREE.Mesh(new THREE.BoxGeometry(w, 0.5, 0.3), graniteMat);
    kick.position.set(0, 0.25, 0.05);
    bay.add(kick);

    group.add(bay);
  };

  // West & East Concourse storefront rows (tightly enclosed 20m hallways!)
  [-36, -48, -60, -72].forEach((x, idx) => {
    buildCorridorStorefront(x, -10.5, 0, 11.2, 7.6, idx % 2 === 1);
    buildCorridorStorefront(x, 10.5, Math.PI, 11.2, 7.6, idx % 2 === 0);
  });
  [36, 48, 60, 72].forEach((x, idx) => {
    buildCorridorStorefront(x, -10.5, 0, 11.2, 7.6, idx % 2 === 0);
    buildCorridorStorefront(x, 10.5, Math.PI, 11.2, 7.6, idx % 2 === 1);
  });
  // North Concourse storefront rows leading to Food Court
  [-36, -48].forEach((z, idx) => {
    buildCorridorStorefront(-11.5, z, Math.PI / 2, 11.2, 7.6, idx === 0);
    buildCorridorStorefront(11.5, z, -Math.PI / 2, 11.2, 7.6, idx === 1);
  });

  // ── 4. EXTERIOR SEALING WALLS ──
  const extWalls: [number, number, number, number, number, number][] = [
    [0, 7, -274, 306, 15, 2],
    [0, 7, 102, 306, 15, 2],
    [-146, 7, -86, 2, 15, 380],
    [146, 7, -86, 2, 15, 380],
  ];
  extWalls.forEach(([x, y, z, w, h, d]) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wallMat);
    m.position.set(x, y, z);
    group.add(m);
  });

  // ── 5. CLASSIC SLATTED OAK BENCHES, CREAM TRASH CANS & TALL SLENDER PALMS (images 2, 5, 6!) ──
  const buildMidwayBench = (x: number, z: number, rotY = 0) => {
    const b = new THREE.Group();
    b.position.set(x, 0, z);
    b.rotation.y = rotY;
    // Slatted wood seat & curved arch backrest
    for (let s = -2; s <= 2; s++) {
      const slat = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.06, 0.1), lightOakMat);
      slat.position.set(0, 0.46, s * 0.12);
      b.add(slat);
    }
    for (let bx = -1.1; bx <= 1.1; bx += 0.22) {
      const spindle = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.48, 0.05), lightOakMat);
      const arch = Math.cos((bx / 1.2) * Math.PI * 0.5) * 0.1;
      spindle.position.set(bx, 0.72 + arch * 0.5, -0.26);
      b.add(spindle);
    }
    const topRail = new THREE.Mesh(new THREE.BoxGeometry(2.65, 0.08, 0.08), lightOakMat);
    topRail.position.set(0, 0.98, -0.26);
    b.add(topRail);
    [-1.25, 1.25].forEach((ox) => {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.72, 0.58), lightOakMat);
      leg.position.set(ox, 0.36, 0);
      b.add(leg);
    });
    group.add(b);
  };

  const buildCreamTrashCan = (x: number, z: number) => {
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.34, 0.95, 18), creamPlasticMat);
    body.position.set(x, 0.475, z);
    body.castShadow = true;
    group.add(body);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.05, 10, 20), creamPlasticMat);
    rim.rotation.x = Math.PI / 2;
    rim.position.set(x, 0.96, z);
    group.add(rim);
    const hole = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.04, 16), new THREE.MeshBasicMaterial({ color: '#111827' }));
    hole.position.set(x, 0.95, z);
    group.add(hole);
  };

  const buildSlenderPalm = (x: number, z: number, height = 5.4) => {
    const p = new THREE.Mesh(new THREE.CylinderGeometry(1.3, 1.15, 0.75, 18), creamPlasticMat);
    p.position.set(x, 0.375, z);
    group.add(p);
    const soil = new THREE.Mesh(new THREE.CylinderGeometry(1.18, 1.18, 0.08, 16), new THREE.MeshStandardMaterial({ color: '#3b2b1e', roughness: 0.95 }));
    soil.position.set(x, 0.72, z);
    group.add(soil);
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.19, height, 10), new THREE.MeshStandardMaterial({ color: '#6b4c35', roughness: 0.92 }));
    trunk.position.set(x, 0.7 + height / 2, z);
    group.add(trunk);
    const frondMat = new THREE.MeshStandardMaterial({ color: '#2b6d3c', roughness: 0.58, side: THREE.DoubleSide });
    for (let i = 0; i < 10; i++) {
      const ang = (i / 10) * Math.PI * 2;
      const frond = new THREE.Mesh(new THREE.ConeGeometry(0.56, 3.0, 5), frondMat);
      frond.position.set(x + Math.cos(ang) * 1.1, 0.75 + height, z + Math.sin(ang) * 1.1);
      frond.rotation.z = -Math.cos(ang) * 1.15;
      frond.rotation.x = Math.sin(ang) * 1.15;
      frond.scale.set(0.32, 1, 1);
      group.add(frond);
    }
  };

  // Place Midway-style bench + cream trash can + palm islands under skylight wells!
  [[0, 44], [0, 82], [0, -40], [-48, 0], [48, 0]].forEach(([x, z]) => {
    const rot = Math.abs(x) > 20 ? Math.PI / 2 : 0;
    buildMidwayBench(x, z, rot);
    buildCreamTrashCan(x + (rot ? 0 : 2.1), z + (rot ? 2.1 : 0));
    buildCreamTrashCan(x - (rot ? 0 : 2.1), z - (rot ? 2.1 : 0));
    buildSlenderPalm(x + (rot ? 2.5 : 0), z + (rot ? 0 : -1.4), 5.6);
  });

  // Low oak-and-glass jewelry/wireless kiosks in center court (like image_4 & image_6!)
  const buildKiosk = (x: number, z: number, title: string, accent: string) => {
    const k = new THREE.Group();
    k.position.set(x, 0, z);
    const base = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.96, 3.4), lightOakMat);
    base.position.y = 0.48;
    base.castShadow = true;
    k.add(base);
    const glassTop = new THREE.Mesh(new THREE.BoxGeometry(7.0, 0.52, 3.2), glassRailMat);
    glassTop.position.y = 1.22;
    k.add(glassTop);
    const signTex = createSignTexture(title, 'STARLIGHT KIOSK', '#0f172a', accent);
    const sign = new THREE.Mesh(
      new THREE.BoxGeometry(4.2, 0.9, 0.24),
      new THREE.MeshStandardMaterial({ map: signTex, emissiveMap: signTex, emissive: '#ffffff', emissiveIntensity: 0.45 })
    );
    sign.position.set(0, 2.55, 0);
    k.add(sign);
    [-1.9, 1.9].forEach((px) => {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.6, 8), chromeMat);
      pole.position.set(px, 1.8, 0);
      k.add(pole);
    });
    group.add(k);
  };
  buildKiosk(-14, -14, 'PAGODA JEWELRY', '#0f766e');
  buildKiosk(14, -14, 'WIRELESS ZONE', '#0284c7');
  buildKiosk(-62, 0, 'SHADE SHACK', '#b45309');

  // ── 6. CENTRAL TIERED FOUNTAIN + ANIMATED ELEVATOR ──
  const fGroup = new THREE.Group();
  fGroup.position.set(0, 0, 6);
  const fBasin = new THREE.Mesh(new THREE.CylinderGeometry(6.2, 6.6, 0.85, 48), graniteMat);
  fBasin.position.y = 0.425;
  fGroup.add(fBasin);
  const fRim = new THREE.Mesh(new THREE.TorusGeometry(6.0, 0.24, 14, 48), brassMat);
  fRim.rotation.x = Math.PI / 2;
  fRim.position.y = 0.86;
  fGroup.add(fRim);
  const fountainWater = new THREE.Mesh(
    new THREE.CylinderGeometry(5.8, 5.8, 0.14, 48),
    new THREE.MeshStandardMaterial({ color: '#38bdf8', emissive: '#0284c7', emissiveIntensity: 0.4, roughness: 0.05, metalness: 0.42, transparent: true, opacity: 0.88 })
  );
  fountainWater.position.y = 0.72;
  fGroup.add(fountainWater);
  const bowl1 = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 1.4, 1.25, 28), graniteMat);
  bowl1.position.y = 1.35;
  fGroup.add(bowl1);
  const bowl2 = new THREE.Mesh(new THREE.CylinderGeometry(1.3, 0.65, 1.4, 24), brassMat);
  bowl2.position.y = 2.6;
  fGroup.add(bowl2);
  const fountainJet = new THREE.Mesh(new THREE.ConeGeometry(0.36, 2.3, 18), new THREE.MeshBasicMaterial({ color: '#e0f2fe', transparent: true, opacity: 0.72 }));
  fountainJet.position.y = 4.1;
  fGroup.add(fountainJet);
  group.add(fGroup);

  const elevTower = new THREE.Group();
  elevTower.position.set(22, 0, 22);
  [[-1.6, -1.6], [1.6, -1.6], [-1.6, 1.6], [1.6, 1.6]].forEach(([px, pz]) => {
    const col = new THREE.Mesh(new THREE.BoxGeometry(0.26, 13.5, 0.26), metalMat);
    col.position.set(px, 6.75, pz);
    elevTower.add(col);
  });
  const shaftGlass = new THREE.Mesh(new THREE.BoxGeometry(3.0, 13.2, 3.0), glassRailMat);
  shaftGlass.position.set(0, 6.6, 0);
  elevTower.add(shaftGlass);
  const elevatorCab = new THREE.Group();
  elevatorCab.position.set(0, 1.6, 0);
  const cabFloor = new THREE.Mesh(new THREE.BoxGeometry(2.7, 0.24, 2.7), graniteMat);
  cabFloor.position.y = -1.35;
  elevatorCab.add(cabFloor);
  const cabCeil = new THREE.Mesh(new THREE.BoxGeometry(2.7, 0.28, 2.7), brassMat);
  cabCeil.position.y = 1.45;
  elevatorCab.add(cabCeil);
  const cabGlass = new THREE.Mesh(new THREE.BoxGeometry(2.55, 2.6, 2.55), new THREE.MeshStandardMaterial({ color: '#fef9c3', transparent: true, opacity: 0.35, side: THREE.DoubleSide }));
  elevatorCab.add(cabGlass);
  elevTower.add(elevatorCab);
  group.add(elevTower);

  // ── 7. UPGRADED 2008 FOOD COURT FURNITURE (Sculpted Chrome & Wood Tables/Chairs + Booths!) ──
  const tableTopMat = new THREE.MeshStandardMaterial({ color: '#f3ede0', roughness: 0.22 });
  const woodSeatMat = new THREE.MeshStandardMaterial({ color: '#9c5a2d', roughness: 0.42 });
  const boothVinylMat = new THREE.MeshStandardMaterial({ color: '#7c2d12', roughness: 0.38 });
  const trayRedMat = new THREE.MeshStandardMaterial({ color: '#b91c1c', roughness: 0.45 });

  const buildDiningSet = (tx: number, tz: number, hasProps: boolean) => {
    const set = new THREE.Group();
    set.position.set(tx, 0, tz);
    const footA = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.05, 0.14), graniteMat);
    footA.position.y = 0.025;
    set.add(footA);
    const footB = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.05, 0.95), graniteMat);
    footB.position.y = 0.025;
    set.add(footB);
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.065, 0.74, 14), chromeMat);
    col.position.y = 0.4;
    set.add(col);
    const edgeRim = new THREE.Mesh(new THREE.CylinderGeometry(1.12, 1.12, 0.065, 28), woodSeatMat);
    edgeRim.position.y = 0.76;
    set.add(edgeRim);
    const top = new THREE.Mesh(new THREE.CylinderGeometry(1.06, 1.06, 0.072, 28), tableTopMat);
    top.position.y = 0.765;
    set.add(top);
    const napkin = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.16, 0.1), chromeMat);
    napkin.position.set(0, 0.88, 0);
    set.add(napkin);
    if (hasProps) {
      const tray = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.025, 0.3), trayRedMat);
      tray.position.set(0.35, 0.81, 0.25);
      tray.rotation.y = 0.4;
      set.add(tray);
      const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.032, 0.14, 10), creamPlasticMat);
      cup.position.set(0.42, 0.88, 0.2);
      set.add(cup);
    }
    for (let c = 0; c < 4; c++) {
      const ang = (c / 4) * Math.PI * 2 + 0.45;
      const chair = new THREE.Group();
      chair.position.set(Math.cos(ang) * 1.48, 0, Math.sin(ang) * 1.48);
      chair.lookAt(0, 0, 0);
      [[-0.19, -0.18], [0.19, -0.18], [-0.19, 0.18], [0.19, 0.18]].forEach(([lx, lz]) => {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.015, 0.45, 8), chromeMat);
        leg.position.set(lx, 0.225, lz);
        chair.add(leg);
      });
      const seat = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.045, 0.44), woodSeatMat);
      seat.position.set(0, 0.46, 0);
      chair.add(seat);
      const cushion = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.03, 0.36), boothVinylMat);
      cushion.position.set(0, 0.49, 0);
      chair.add(cushion);
      [-0.18, 0.18].forEach((bx) => {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.44, 8), chromeMat);
        post.position.set(bx, 0.67, -0.19);
        post.rotation.x = -0.14;
        chair.add(post);
      });
      const back = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.22, 0.04), woodSeatMat);
      back.position.set(0, 0.78, -0.22);
      back.rotation.x = -0.14;
      chair.add(back);
      set.add(chair);
    }
    group.add(set);
  };

  for (let row = 0; row < 4; row++) {
    for (let col = -4; col <= 4; col++) {
      if (Math.abs(col) <= 1) continue; // wide clear promenade straight to Cineplex!
      buildDiningSet(col * 7.8, -66 - row * 6.8, (row + col) % 2 === 0);
    }
  }

  // ── 8. CINEPLEX GRAND LOBBY (Crimson velvet, movie posters, concession banner) ──
  const cineSignTex = createSignTexture('STARLIGHT CINEPLEX', '40 FULL-SIZE AUDITORIUMS • 4 MULTIPLEX WINGS', '#1f0b18', '#9f1239', '#fde68a');
  const cineHeader = new THREE.Mesh(
    new THREE.BoxGeometry(24, 2.8, 0.65),
    new THREE.MeshStandardMaterial({ map: cineSignTex, emissiveMap: cineSignTex, emissive: '#ffffff', emissiveIntensity: 0.65 })
  );
  cineHeader.position.set(0, 7.6, -110);
  group.add(cineHeader);

  const posters: [string, string, string, string][] = [
    ['NEON DRIVE', 'SUMMER 2008', '#0c4a6e', '#0284c7'],
    ['LAST SIGNAL', 'IN THEATERS NOW', '#450a0a', '#b91c1c'],
    ['STARLIGHT', '40-SCREEN EVENT', '#312e81', '#7c3aed'],
    ['DRIFT 08', 'FAST. LOUD. LIVE.', '#14532d', '#16a34a'],
  ];
  [-64, -32, 0, 32, 64].forEach((px, i) => {
    const [t, tag, a, b] = posters[i % posters.length];
    const pTex = createMoviePosterTexture(t, tag, a, b);
    const frame = new THREE.Mesh(new THREE.BoxGeometry(3.2, 4.6, 0.25), metalMat);
    frame.position.set(px, 3.2, -145);
    group.add(frame);
    const face = new THREE.Mesh(new THREE.PlaneGeometry(2.85, 4.2), new THREE.MeshBasicMaterial({ map: pTex }));
    face.position.set(px, 3.2, -144.84);
    group.add(face);
  });

  // ── 8B. LIVELY 2008 MALL SCENERY (ATMs, Wet-Floor Cones, Hanging Banners, EXIT Signs, Strolling NPC Shoppers!) ──
  const buildAtm = (x: number, z: number, rotY: number) => {
    const atm = new THREE.Group();
    atm.position.set(x, 0, z);
    atm.rotation.y = rotY;
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.95, 2.0, 0.7), new THREE.MeshStandardMaterial({ color: '#1e3a8a', roughness: 0.35, metalness: 0.3 }));
    body.position.y = 1.0;
    atm.add(body);
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.48), new THREE.MeshBasicMaterial({ color: '#38bdf8' }));
    scr.position.set(0, 1.32, 0.36);
    atm.add(scr);
    const header = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.22, 0.14), new THREE.MeshBasicMaterial({ color: '#4ade80' }));
    header.position.set(0, 1.88, 0.34);
    atm.add(header);
    group.add(atm);
  };
  buildAtm(-26, -22, Math.PI / 2);
  buildAtm(26, -22, -Math.PI / 2);
  buildAtm(-12, 34, 0);

  // Yellow wet-floor caution cones near fountain & food court
  const coneMat = new THREE.MeshStandardMaterial({ color: '#facc15', roughness: 0.45 });
  [[6.8, 9.5], [-19, -71]].forEach(([cx, cz]) => {
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.65, 4), coneMat);
    cone.position.set(cx, 0.325, cz);
    cone.rotation.y = Math.PI / 4;
    group.add(cone);
  });

  // Glowing atrium hanging seasonal banners
  const banDefs: [number, number, string, string, string, string][] = [
    [-12, -10, 'STARLIGHT', '2008 SEASON', '#1d4ed8', '#0ea5e9'],
    [12, -10, 'FOOD COURT', 'NORTH WING', '#991b1b', '#f97316'],
    [-12, 18, 'ARCADES', 'WEST WING', '#312e81', '#06b6d4'],
    [12, 18, 'GALLERIES', '5 FLOORS', '#581c87', '#d946ef'],
  ];
  banDefs.forEach(([bx, bz, l1, l2, ca, cb]) => {
    const bTex = createBannerTexture(l1, l2, ca, cb);
    const banner = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 5.2), new THREE.MeshStandardMaterial({ map: bTex, side: THREE.DoubleSide }));
    banner.position.set(bx, 10.6, bz);
    group.add(banner);
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 3.0, 6), metalMat);
    rod.position.set(bx, 13.0, bz);
    group.add(rod);
  });

  // Glowing red EXIT signs framing main exits
  const exitMat = new THREE.MeshBasicMaterial({ color: '#ef4444' });
  [[0, 7.6, -111], [0, 7.6, 94], [-80, 7.6, 0], [80, 7.6, 0]].forEach(([ex, ey, ez]) => {
    const box = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.48, 0.14), exitMat);
    box.position.set(ex, ey, ez);
    group.add(box);
  });

  // Animated strolling mall shoppers (alive 2008 crowd!)
  const npcConfigs: { start: [number, number]; end: [number, number]; shirt: string; pants: string; hair: string; skin: string; speed: number }[] = [
    { start: [-6, 26], end: [-6, -52], shirt: '#2563eb', pants: '#1e293b', hair: '#2e1a12', skin: '#e8c2a6', speed: 0.032 },
    { start: [6, -48], end: [6, 30], shirt: '#be123c', pants: '#0f172a', hair: '#1c1917', skin: '#f1ccb0', speed: 0.028 },
    { start: [-74, -4], end: [74, -4], shirt: '#15803d', pants: '#c2a882', hair: '#5a3a22', skin: '#dfb191', speed: 0.024 },
    { start: [70, 5], end: [-70, 5], shirt: '#7c3aed', pants: '#1f2937', hair: '#3b2416', skin: '#c69372', speed: 0.022 },
    { start: [-36, -64], end: [36, -64], shirt: '#ea580c', pants: '#1e293b', hair: '#09090b', skin: '#e5be9e', speed: 0.03 },
    { start: [30, -86], end: [-30, -86], shirt: '#0284c7', pants: '#27272a', hair: '#4a3525', skin: '#f0cdb6', speed: 0.026 },
    { start: [-5, 42], end: [-5, 86], shirt: '#e11d48', pants: '#111827', hair: '#231a14', skin: '#d4a373', speed: 0.036 },
    { start: [5, 82], end: [5, 40], shirt: '#0f766e', pants: '#334155', hair: '#3d2817', skin: '#e8c2a6', speed: 0.033 },
    { start: [-86, -124], end: [86, -124], shirt: '#eab308', pants: '#1e293b', hair: '#1c1917', skin: '#cb997e', speed: 0.019 },
    { start: [84, -138], end: [-84, -138], shirt: '#4f46e5', pants: '#0f172a', hair: '#2e1a12', skin: '#f3d9c8', speed: 0.021 },
  ];
  npcConfigs.forEach((cfg, idx) => {
    const npcClerk = buildProceduralClerk(
      { shirt: cfg.shirt, pants: cfg.pants, accent: '#f8fafc', hair: cfg.hair, skin: cfg.skin },
      idx * 0.9
    );
    const start = new THREE.Vector3(cfg.start[0], 0, cfg.start[1]);
    const end = new THREE.Vector3(cfg.end[0], 0, cfg.end[1]);
    npcClerk.group.position.copy(start);
    group.add(npcClerk.group);
    npcs.push({
      group: npcClerk.group,
      start,
      end,
      speed: cfg.speed,
      t: (idx * 0.17) % 1,
      dir: idx % 2 === 0 ? 1 : -1,
      phase: idx * 1.3,
    });
  });

  // Directory kiosk at south entrance
  const dirTex = createSignTexture(
    'STARLIGHT PLAZA • 2008',
    'NORTH: FOOD & 40-SCREEN CINEPLEX • EAST: 5-STORY GALLERIES • WEST: MEGA ARCADES • SOUTH: FASHION',
    '#0f172a',
    '#1e293b',
    '#fde047'
  );
  const dirSign = new THREE.Mesh(
    new THREE.BoxGeometry(10.5, 2.3, 0.35),
    new THREE.MeshStandardMaterial({ map: dirTex, emissiveMap: dirTex, emissive: '#ffffff', emissiveIntensity: 0.45 })
  );
  dirSign.position.set(0, 3.6, 26);
  group.add(dirSign);
  const dirPole = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.28, 3.6, 12), metalMat);
  dirPole.position.set(0, 1.8, 26);
  group.add(dirPole);

  // ── 9. BUILD ALL MASSIVE STORES, ARCADES, GALLERIES, FOOD STALLS & 40 FULL-SIZE AUDITORIUMS ──
  MALL_STORES.forEach((store, idx) => {
    const storeGroup = new THREE.Group();
    storeGroup.position.set(store.position[0], store.position[1], store.position[2]);
    storeGroup.rotation.y = store.rotationY;

    const hasMedia =
      store.kind === 'clothing' ||
      store.kind === 'food' ||
      store.kind === 'lease' ||
      (store.mediaKey ? config.files[store.mediaKey].length > 0 : false);

    // Header fascia & brand logo
    const fascia = new THREE.Mesh(
      new THREE.BoxGeometry(store.size[0] + 0.6, 2.6, 1.0),
      new THREE.MeshStandardMaterial({ color: store.brandPrimary, roughness: 0.44, metalness: 0.16 })
    );
    fascia.position.set(0, store.size[1] - 1.2, store.size[2] / 2 + 0.05);
    storeGroup.add(fascia);

    const logoUrl = store.kind === 'food' ? LOGO_PATHS[store.id] : undefined;
    if (logoUrl) {
      const logoLoader = new THREE.TextureLoader();
      const logoMat = new THREE.MeshBasicMaterial({ color: '#ffffff' });
      const signBox = new THREE.Mesh(new THREE.BoxGeometry(store.size[0] * 0.92, 2.45, 0.36), logoMat);
      signBox.position.set(0, store.size[1] - 0.95, store.size[2] / 2 + 0.56);
      storeGroup.add(signBox);
      logoLoader.load(logoUrl, (tex) => {
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.anisotropy = Math.min(8, maxAnisotropy);
        logoMat.map = tex;
        logoMat.needsUpdate = true;
      });
    } else {
      const signTex = createSignTexture(
        store.name.toUpperCase(),
        hasMedia ? store.subtitle : 'OPENING SOON',
        store.brandPrimary,
        store.brandSecondary
      );
      const signBox = new THREE.Mesh(
        new THREE.BoxGeometry(Math.min(28, store.size[0] * 0.85), 2.1, 0.36),
        new THREE.MeshStandardMaterial({ map: signTex, emissiveMap: signTex, emissive: '#ffffff', emissiveIntensity: 0.65, roughness: 0.18 })
      );
      signBox.position.set(0, store.size[1] - 1.15, store.size[2] / 2 + 0.56);
      storeGroup.add(signBox);
    }

    if (store.kind === 'lease') {
      buildLeaseBay(store, storeGroup, metalMat);
    } else if (store.kind === 'food') {
      buildMidwayFoodStall(store, storeGroup, clerks, interactables, metalMat, graniteMat, glassRailMat, chromeMat);
    } else if (!hasMedia) {
      buildShutteredStore(store, storeGroup, interactables, wallMat, metalMat);
    } else if (store.kind === 'theater') {
      buildFullSizeMultiplex(store, storeGroup, textures, config, clerks, interactables, metalMat, potLightMat, velvetMat, videosToDispose);
    } else if (store.kind === 'gallery') {
      buildGrandGallery(store, storeGroup, textures, config, clerks, interactables, metalMat, oakMat, graniteMat, glassRailMat, maxAnisotropy, floorZones);
    } else if (store.kind === 'arcade') {
      buildMegaArcade(store, storeGroup, textures, config, clerks, interactables, metalMat, potLightMat, glassRailMat);
    } else if (store.kind === 'clothing') {
      buildFlagshipClothing(store, storeGroup, textures, clerks, interactables, metalMat, glassRailMat, oakMat, lightOakMat);
    }

    // Closed-off privacy wall + [E]-toggleable swinging door for Theater 3X & Gallari X!
    if ((store.id === 'theater_3x' || store.id === 'gallari_x') && hasMedia) {
      const [sw, sh, sd] = store.size;
      const doorW = 5.2;
      const doorH = 4.6;
      const wallH = sh - 2.4;
      const sideW = (sw - doorW) / 2;
      const privMat = new THREE.MeshStandardMaterial({ color: '#0b0c10', roughness: 0.45, metalness: 0.35 });

      // Solid opaque privacy walls flanking the door
      [-doorW / 2 - sideW / 2, doorW / 2 + sideW / 2].forEach((ox) => {
        const panel = new THREE.Mesh(new THREE.BoxGeometry(sideW, wallH, 0.45), privMat);
        panel.position.set(ox, wallH / 2, sd / 2 + 0.08);
        storeGroup.add(panel);
      });
      // Transom wall above door
      const transH = wallH - doorH;
      if (transH > 0.1) {
        const transom = new THREE.Mesh(new THREE.BoxGeometry(doorW + 0.4, transH, 0.45), privMat);
        transom.position.set(0, doorH + transH / 2, sd / 2 + 0.08);
        storeGroup.add(transom);
      }

      // Hinged door pivot on left edge
      const pivot = new THREE.Group();
      pivot.position.set(-doorW / 2, 0, sd / 2 + 0.08);
      const dTex = createPrivacyDoorTexture(store.name, store.accentColor, false);
      const doorMesh = new THREE.Mesh(
        new THREE.BoxGeometry(doorW, doorH, 0.24),
        new THREE.MeshStandardMaterial({ map: dTex, roughness: 0.35, metalness: 0.3 })
      );
      doorMesh.position.set(doorW / 2, doorH / 2, 0);
      pivot.add(doorMesh);
      // Brushed metal door handle
      const handle = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.1, 0.42), chromeMat);
      handle.position.set(doorW - 0.55, 1.3, 0.08);
      pivot.add(handle);
      storeGroup.add(pivot);

      const cos = Math.cos(store.rotationY);
      const sin = Math.sin(store.rotationY);
      const sx = store.position[0];
      const sz = store.position[2];
      const doorWorld = new THREE.Vector3(0, 0, sd / 2 + 1.8)
        .applyAxisAngle(new THREE.Vector3(0, 1, 0), store.rotationY)
        .add(new THREE.Vector3(sx, 0, sz));
      const cA = { x: sx + (-doorW / 2) * cos + (sd / 2) * sin, z: sz - (-doorW / 2) * sin + (sd / 2) * cos };
      const cB = { x: sx + (doorW / 2) * cos + (sd / 2) * sin, z: sz - (doorW / 2) * sin + (sd / 2) * cos };

      const interactZone: InteractableZone = {
        position: doorWorld,
        radius: 5.5,
        target: {
          type: 'door',
          doorId: store.id,
          storeName: store.name,
          isOpen: false,
          label: `Open ${store.name} Privacy Door`,
        },
      };
      interactables.push(interactZone);
      privacyDoors.push({
        id: store.id,
        storeName: store.name,
        accent: store.accentColor,
        pivot,
        doorMesh,
        isOpen: false,
        barrier: {
          minX: Math.min(cA.x, cB.x) - 0.8,
          maxX: Math.max(cA.x, cB.x) + 0.8,
          minZ: Math.min(cA.z, cB.z) - 0.8,
          maxZ: Math.max(cA.z, cB.z) + 0.8,
        },
        interactZone,
      });
    }

    const entranceLight = new THREE.PointLight(hasMedia ? store.accentColor : '#facc15', 2.8, 42, 1.2);
    entranceLight.position.set(0, store.size[1] - 2.6, store.size[2] / 2 + 3.0);
    storeGroup.add(entranceLight);

    if (clerks.length > 0) clerks[clerks.length - 1].phase = idx * 1.1;
    group.add(storeGroup);
  });

  return { group, clerks, npcs, privacyDoors, interactables, floorZones, fountainWater, elevatorCab, fountainJet, videosToDispose };
}

function buildShellRoom(w: number, h: number, d: number, floorMat: THREE.Material, wallMat: THREE.Material, g: THREE.Group) {
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(w, d), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = 0.025;
  floor.receiveShadow = true;
  g.add(floor);
  const back = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.5), wallMat);
  back.position.set(0, h / 2, -d / 2);
  g.add(back);
  [-w / 2, w / 2].forEach((x) => {
    const side = new THREE.Mesh(new THREE.BoxGeometry(0.5, h, d), wallMat);
    side.position.set(x, h / 2, 0);
    g.add(side);
  });
}

function buildShutteredStore(store: StoreDefinition, g: THREE.Group, interactables: InteractableZone[], wallMat: THREE.Material, metalMat: THREE.Material) {
  const [w, h, d] = store.size;
  const shell = new THREE.Mesh(new THREE.BoxGeometry(w, h - 2.4, d), wallMat);
  shell.position.set(0, (h - 2.4) / 2, 0);
  g.add(shell);
  const shutterTex = createOpeningSoonTexture(store.name);
  const shutter = new THREE.Mesh(
    new THREE.PlaneGeometry(Math.min(26, w * 0.8), h * 0.62),
    new THREE.MeshStandardMaterial({ map: shutterTex, emissiveMap: shutterTex, emissive: '#ffffff', emissiveIntensity: 0.25, roughness: 0.52, metalness: 0.42 })
  );
  shutter.position.set(0, h * 0.34, d / 2 + 0.12);
  g.add(shutter);
  const trim = new THREE.Mesh(new THREE.BoxGeometry(Math.min(28, w * 0.86), 0.35, 0.44), metalMat);
  trim.position.set(0, h * 0.67, d / 2 + 0.1);
  g.add(trim);
  const worldPos = new THREE.Vector3(0, 0, d / 2 + 3.0).applyAxisAngle(new THREE.Vector3(0, 1, 0), store.rotationY).add(new THREE.Vector3(...store.position));
  interactables.push({
    position: worldPos,
    radius: 7.0,
    target: { type: 'closed', storeName: store.name, label: `${store.name} — Opening Soon` },
  });
}

function buildLeaseBay(store: StoreDefinition, g: THREE.Group, metalMat: THREE.Material) {
  const [w, h, d] = store.size;
  const bay = new THREE.Mesh(new THREE.BoxGeometry(w, h - 2.2, d), new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.82 }));
  bay.position.set(0, (h - 2.2) / 2, 0);
  g.add(bay);
  const tex = createOpeningSoonTexture(store.name, true);
  const panel = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.86, h * 0.56), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.5 }));
  panel.position.set(0, h * 0.38, d / 2 + 0.1);
  g.add(panel);
  const counter = new THREE.Mesh(new THREE.BoxGeometry(w * 0.9, 1.0, 0.85), metalMat);
  counter.position.set(0, 0.5, d / 2 - 0.5);
  g.add(counter);
}

/** Midway-style stone/tile fast-food stall with red/yellow juice dispensers & stainless fridge (image.png!) */
function buildMidwayFoodStall(
  store: StoreDefinition,
  g: THREE.Group,
  clerks: AnimatedClerk[],
  interactables: InteractableZone[],
  metalMat: THREE.Material,
  graniteMat: THREE.Material,
  glassMat: THREE.Material,
  chromeMat: THREE.Material
) {
  const [w, h, d] = store.size;
  const menu = FOOD_MENUS[store.id as FoodStoreId];
  const tileFrontMat = new THREE.MeshStandardMaterial({ color: '#8f6b52', roughness: 0.65 });

  const back = new THREE.Mesh(new THREE.BoxGeometry(w, h - 2.2, 0.5), new THREE.MeshStandardMaterial({ color: '#a89078', roughness: 0.62 }));
  back.position.set(0, (h - 2.2) / 2, -d / 2 + 0.25);
  g.add(back);
  [-w / 2 + 0.28, w / 2 - 0.28].forEach((x) => {
    const side = new THREE.Mesh(new THREE.BoxGeometry(0.56, h - 2.2, d), tileFrontMat);
    side.position.set(x, (h - 2.2) / 2, 0);
    g.add(side);
  });

  // Angled glowing 2008 menu boards
  const menuTex = createMenuBoardTexture(menu.name, menu.color, menu.accent, menu.items.map((it) => `${it.name} .......... $${it.price.toFixed(2)}`));
  const board = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.88, 2.35), new THREE.MeshStandardMaterial({ map: menuTex, emissiveMap: menuTex, emissive: '#ffffff', emissiveIntensity: 0.65 }));
  board.position.set(0, 3.05, d / 2 - 1.5);
  board.rotation.x = 0.2;
  g.add(board);

  // Tiled stone counter base + granite top + glass sneeze guard
  const counterBase = new THREE.Mesh(new THREE.BoxGeometry(w - 0.6, 1.05, 1.35), tileFrontMat);
  counterBase.position.set(0, 0.525, d / 2 - 0.8);
  g.add(counterBase);
  const counterTop = new THREE.Mesh(new THREE.BoxGeometry(w - 0.4, 0.12, 1.56), graniteMat);
  counterTop.position.set(0, 1.08, d / 2 - 0.8);
  g.add(counterTop);
  const sneeze = new THREE.Mesh(new THREE.BoxGeometry(w * 0.46, 0.48, 0.06), glassMat);
  sneeze.position.set(0, 1.38, d / 2 - 0.35);
  g.add(sneeze);

  // Iconic glowing red & yellow beverage dispensers (right out of image.png!)
  const redJuice = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.58, 12), new THREE.MeshStandardMaterial({ color: '#ef4444', emissive: '#dc2626', emissiveIntensity: 0.35 }));
  redJuice.position.set(-w / 2 + 1.4, 1.44, d / 2 - 0.75);
  g.add(redJuice);
  const yelJuice = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.58, 12), new THREE.MeshStandardMaterial({ color: '#facc15', emissive: '#eab308', emissiveIntensity: 0.35 }));
  yelJuice.position.set(-w / 2 + 2.0, 1.44, d / 2 - 0.75);
  g.add(yelJuice);

  // Stainless glass-door drink fridge
  const fridge = new THREE.Mesh(new THREE.BoxGeometry(1.15, 2.0, 0.85), chromeMat);
  fridge.position.set(w / 2 - 1.35, 1.0, d / 2 - 1.4);
  g.add(fridge);

  // Registers
  [-1.8, 1.8].forEach((rx) => {
    const reg = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.44, 0.48), metalMat);
    reg.position.set(rx, 1.36, d / 2 - 0.75);
    g.add(reg);
  });

  if (store.clerkUniform) {
    const clerk = buildProceduralClerk(store.clerkUniform);
    clerk.group.position.set(0, 0, d / 2 - 2.3);
    g.add(clerk.group);
    clerks.push(clerk);
  }

  const worldPos = new THREE.Vector3(0, 0, d / 2 + 2.6).applyAxisAngle(new THREE.Vector3(0, 1, 0), store.rotationY).add(new THREE.Vector3(...store.position));
  interactables.push({
    position: worldPos,
    radius: 5.5,
    target: { type: 'food', storeId: store.id as FoodStoreId, label: `Order at ${store.name} (2008 Prices)` },
  });
}

/**
 * FULL-SIZE REAL-WORLD MULTIPLEX: 58m wide × 122m deep!
 * 14m wide central carpeted hallway with 5 FULL-SIZE 22m × 21m × 10m AUDITORIUMS per side (10 total!),
 * each behind double doors with marquee headers, 6 tiered stadium rows × 10 velvet seats (60 seats!),
 * and a HUGE 16m × 9m widescreen movie screen playing live video!
 */
function buildFullSizeMultiplex(
  store: StoreDefinition,
  g: THREE.Group,
  textures: MallTextures,
  config: MallConfig,
  clerks: AnimatedClerk[],
  interactables: InteractableZone[],
  metalMat: THREE.Material,
  lightStripMat: THREE.Material,
  velvetMat: THREE.Material,
  videosToDispose: HTMLVideoElement[]
) {
  const [w, h, d] = store.size;
  const floorMat = new THREE.MeshStandardMaterial({ map: textures.theaterCarpet, roughness: 0.9 });
  buildShellRoom(w, h, d, floorMat, velvetMat, g);

  const mediaFiles = store.mediaKey ? config.files[store.mediaKey] : [];
  const playable = store.mediaKey === 'theater3X'
    ? mediaFiles.filter((f) => f.duration === undefined || f.duration >= 80)
    : mediaFiles;

  // Grand hallway overhead light runner
  const runner = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.14, d - 8), lightStripMat);
  runner.position.set(0, h - 0.8, 0);
  g.add(runner);

  // Lobby Concession Stand (huge popcorn warmer + soda island + clerk)
  const concession = new THREE.Mesh(new THREE.BoxGeometry(9.0, 1.15, 1.8), new THREE.MeshStandardMaterial({ color: store.brandPrimary, roughness: 0.32 }));
  concession.position.set(0, 0.575, d / 2 - 5.5);
  g.add(concession);
  const popCase = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.3, 1.0), new THREE.MeshStandardMaterial({ color: '#fef08a', emissive: '#f59e0b', emissiveIntensity: 0.5, transparent: true, opacity: 0.72 }));
  popCase.position.set(-2.8, 1.8, d / 2 - 5.5);
  g.add(popCase);
  const soda = new THREE.Mesh(new THREE.BoxGeometry(2.0, 1.1, 0.9), metalMat);
  soda.position.set(2.8, 1.7, d / 2 - 5.5);
  g.add(soda);
  if (store.clerkUniform) {
    const clerk = buildProceduralClerk(store.clerkUniform);
    clerk.group.position.set(0, 0, d / 2 - 7.1);
    g.add(clerk.group);
    clerks.push(clerk);
  }

  // 10 FULL-SIZE MOVIE THEATER AUDITORIUMS (5 West side, 5 East side along the 122m hallway!)
  const hallHalfW = 7.0; // 14m wide grand promenade hallway!
  const audW = 21.5;     // 21.5m wide auditorium!
  const audD = 21.5;     // 21.5m deep auditorium!
  const seatMat = new THREE.MeshStandardMaterial({ color: '#7f1d1d', roughness: 0.85 });
  const riserMat = new THREE.MeshStandardMaterial({ color: '#14141c', roughness: 0.92 });
  const audWallMat = new THREE.MeshStandardMaterial({ color: '#0f0e16', roughness: 0.9 });
  const doorWoodMat = new THREE.MeshStandardMaterial({ color: '#271923', roughness: 0.45 });

  for (let i = 0; i < 10; i++) {
    const isLeft = i < 5;
    const row = isLeft ? i : i - 5;
    const zCenter = d / 2 - 21 - row * 22.8;
    const roomNum = i + 1;
    const assigned = playable.length > 0 ? playable[i % playable.length] : undefined;

    const aud = new THREE.Group();
    aud.position.set(isLeft ? -(hallHalfW + audD / 2) : hallHalfW + audD / 2, 0, zCenter);
    // Rotate so local +Z faces into the central hallway!
    aud.rotation.y = isLeft ? Math.PI / 2 : -Math.PI / 2;

    // Partition walls dividing each full-size auditorium
    [-audW / 2, audW / 2].forEach((ox) => {
      const side = new THREE.Mesh(new THREE.BoxGeometry(0.45, h - 0.5, audD), audWallMat);
      side.position.set(ox, (h - 0.5) / 2, 0);
      aud.add(side);
    });
    // Front wall facing hallway with wide OPEN DOUBLE-DOOR PORTAL (5.2m wide so you can walk straight in!)
    [-audW / 2 + 4.0, audW / 2 - 4.0].forEach((ox) => {
      const fPanel = new THREE.Mesh(new THREE.BoxGeometry(8.0, h - 0.5, 0.5), velvetMat);
      fPanel.position.set(ox, (h - 0.5) / 2, audD / 2);
      aud.add(fPanel);
    });
    // Swung-open cinema double doors flanking portal
    [-2.8, 2.8].forEach((dx) => {
      const door = new THREE.Mesh(new THREE.BoxGeometry(0.14, 3.8, 1.8), doorWoodMat);
      door.position.set(dx, 1.9, audD / 2 - 0.9);
      aud.add(door);
    });

    // Ultra-crisp 2048×512 (exact 4:1 aspect ratio) glowing overhead movie marquee!
    const marqueeTex = createTheaterMarqueeTexture(roomNum, assigned ? assigned.name.replace(/\.[^.]+$/, '') : `Auditorium ${roomNum}`, store.accentColor);
    const marquee = new THREE.Mesh(new THREE.BoxGeometry(8.0, 2.0, 0.3), new THREE.MeshBasicMaterial({ map: marqueeTex }));
    marquee.position.set(0, 5.2, audD / 2 + 0.35);
    aud.add(marquee);

    // 6 STEEPLY TIERED STADIUM ROWS × 10 PLUSH CINEMA RECLINERS (pedestals, armrests, cupholders, headrest bolsters & LED step lights!)
    const armMat = new THREE.MeshStandardMaterial({ color: '#1b1c24', roughness: 0.45, metalness: 0.25 });
    const ledAmberMat = new THREE.MeshBasicMaterial({ color: '#fbbf24' });
    const bolsterMat = new THREE.MeshStandardMaterial({ color: '#991b1b', roughness: 0.72 });

    for (let sRow = 0; sRow < 6; sRow++) {
      const riserH = 0.26 + sRow * 0.44;
      const rz = -1.2 + sRow * 1.98;
      // Glowing amber LED aisle step lights flanking the center carpet aisle!
      [-1.05, 1.05].forEach((lx) => {
        const led = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.06, 0.14), ledAmberMat);
        led.position.set(lx, riserH + 0.04, rz - 0.85);
        aud.add(led);
      });

      [-5.6, 5.6].forEach((sideX) => {
        const riser = new THREE.Mesh(new THREE.BoxGeometry(8.6, riserH, 1.88), riserMat);
        riser.position.set(sideX, riserH / 2, rz);
        aud.add(riser);
        for (let sc = 0; sc < 5; sc++) {
          const sx = sideX - 3.2 + sc * 1.6;
          // Steel pedestal base
          const ped = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.3, 0.38), armMat);
          ped.position.set(sx, riserH + 0.15, rz);
          aud.add(ped);
          // Thick contoured recliner cushion
          const cushion = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.2, 0.74), seatMat);
          cushion.position.set(sx, riserH + 0.4, rz - 0.02);
          aud.add(cushion);
          // Tall angled plush backrest
          const back = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.92, 0.22), seatMat);
          back.position.set(sx, riserH + 0.86, rz + 0.3);
          back.rotation.x = 0.14;
          aud.add(back);
          // Padded headrest bolster
          const head = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.78, 10), bolsterMat);
          head.rotation.z = Math.PI / 2;
          head.position.set(sx, riserH + 1.24, rz + 0.32);
          aud.add(head);
          // Armrest consoles with cupholder rings
          [-0.48, 0.48].forEach((ax) => {
            const arm = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.14, 0.62), armMat);
            arm.position.set(sx + ax, riserH + 0.56, rz - 0.04);
            aud.add(arm);
          });
          const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.04, 10), new THREE.MeshBasicMaterial({ color: '#09090b' }));
          cup.position.set(sx + 0.48, riserH + 0.64, rz - 0.22);
          aud.add(cup);
        }
      });
    }

    // Soft atmospheric projector beam shining from rear booth onto the widescreen!
    const beamGeo = new THREE.ConeGeometry(6.8, audD - 3.2, 20, 1, true);
    beamGeo.rotateX(Math.PI / 2);
    const beam = new THREE.Mesh(
      beamGeo,
      new THREE.MeshBasicMaterial({
        color: '#e0f2fe',
        transparent: true,
        opacity: 0.055,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    beam.position.set(0, 6.2, -0.4);
    aud.add(beam);

    // Subtle warm auditorium ambient light
    const audLight = new THREE.PointLight(store.accentColor, 1.8, 30, 1.3);
    audLight.position.set(0, h - 1.5, 0);
    aud.add(audLight);

    // GIANT 16m × 8.2m WIDESCREEN CINEMA SCREEN PLAYING REAL VIDEO!
    let screenMat: THREE.Material;
    if (assigned && videosToDispose.length < 16) {
      const vid = document.createElement('video');
      vid.src = assigned.url;
      vid.muted = true;
      vid.loop = true;
      vid.playsInline = true;
      vid.crossOrigin = 'anonymous';
      vid.preload = 'metadata';
      void vid.play().catch(() => {});
      videosToDispose.push(vid);
      const vTex = new THREE.VideoTexture(vid);
      vTex.colorSpace = THREE.SRGBColorSpace;
      screenMat = new THREE.MeshBasicMaterial({ map: vTex });
    } else {
      screenMat = new THREE.MeshBasicMaterial({ map: marqueeTex });
    }

    const screenFrame = new THREE.Mesh(new THREE.BoxGeometry(17.2, 8.8, 0.25), metalMat);
    screenFrame.position.set(0, 4.9, -audD / 2 + 0.8);
    aud.add(screenFrame);
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(16.4, 8.1), screenMat);
    screen.position.set(0, 4.9, -audD / 2 + 0.96);
    aud.add(screen);

    g.add(aud);

    const doorWorld = new THREE.Vector3(isLeft ? -hallHalfW + 1.8 : hallHalfW - 1.8, 0, zCenter)
      .applyAxisAngle(new THREE.Vector3(0, 1, 0), store.rotationY)
      .add(new THREE.Vector3(...store.position));
    interactables.push({
      position: doorWorld,
      radius: 4.8,
      target: {
        type: 'theater',
        mediaKey: store.mediaKey!,
        storeName: store.name,
        roomIndex: i,
        label: `Full Screen + Audio: ${store.name} — Auditorium ${roomNum}${assigned ? ` (${assigned.name.slice(0, 22)})` : ''}`,
      },
    });
  }

  const entWorld = new THREE.Vector3(0, 0, d / 2 + 1.8).applyAxisAngle(new THREE.Vector3(0, 1, 0), store.rotationY).add(new THREE.Vector3(...store.position));
  interactables.push({
    position: entWorld,
    radius: 7.5,
    target: { type: 'theater', mediaKey: store.mediaKey!, storeName: store.name, label: `Browse ${store.name} (10 Full Auditoriums)` },
  });
}

/**
 * HUGE 56m × 56m 5-LEVEL UNDERGROUND ART MUSEUM (1F = 0m, B1 = -5.4m, B2 = -10.8m, B3 = -16.2m, B4 = -21.6m)
 * ZERO mall ceiling slicing through ANY gallery artwork!
 */
function buildGrandGallery(
  store: StoreDefinition,
  g: THREE.Group,
  textures: MallTextures,
  config: MallConfig,
  clerks: AnimatedClerk[],
  interactables: InteractableZone[],
  metalMat: THREE.Material,
  oakMat: THREE.Material,
  graniteMat: THREE.Material,
  glassRailMat: THREE.Material,
  maxAnisotropy: number,
  floorZones: FloorZone[]
) {
  const [w, _unusedH, d] = store.size;
  const totalFloors = 5;
  const fH = GALLERY_FLOOR_H; // 5.4m per subterranean floor
  const bottomY = -(totalFloors - 1) * fH; // -21.6m (B4 floor!)
  const ceilY = 12.2; // Sits neatly below the global Y=13.8m mall roof — ZERO clipping!
  const totalH = ceilY - bottomY;
  const balcDepth = 9.5;
  const backInnerEdgeZ = -d / 2 + balcDepth; // -18.5 — EVERY staircase hits FLUSH here!
  const labels = ['1F', 'B1', 'B2', 'B3', 'B4'];

  const floorMat = new THREE.MeshStandardMaterial({ map: textures.terrazzo, roughness: 0.16, metalness: 0.12 });
  const wallMat = new THREE.MeshStandardMaterial({ map: textures.galleryWall, roughness: 0.85, side: THREE.DoubleSide });
  const goldMat = new THREE.MeshStandardMaterial({ color: '#d4af37', roughness: 0.28, metalness: 0.86 });

  // Solid bottom floor slab at B4 (-21.6m)
  const b4Floor = new THREE.Mesh(new THREE.PlaneGeometry(w, d), floorMat);
  b4Floor.rotation.x = -Math.PI / 2;
  b4Floor.position.y = bottomY;
  b4Floor.receiveShadow = true;
  g.add(b4Floor);

  // Full subterranean museum walls descending from ceiling (12.2m) down to B4 (-21.6m)
  const backWall = new THREE.Mesh(new THREE.BoxGeometry(w, totalH, 0.5), wallMat);
  backWall.position.set(0, bottomY + totalH / 2, -d / 2);
  g.add(backWall);
  [-w / 2, w / 2].forEach((sx) => {
    const side = new THREE.Mesh(new THREE.BoxGeometry(0.5, totalH, d), wallMat);
    side.position.set(sx, bottomY + totalH / 2, 0);
    g.add(side);
  });
  // Front wall BELOW ground level (seals B1..B4 cleanly!)
  const subFrontH = -bottomY;
  const subFront = new THREE.Mesh(new THREE.BoxGeometry(w, subFrontH, 0.5), wallMat);
  subFront.position.set(0, bottomY + subFrontH / 2, d / 2);
  g.add(subFront);

  // Bright skylight coffer ceiling above 1F (sits cleanly beneath the mall roof!)
  const roof = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshStandardMaterial({ color: '#f5f2ea', roughness: 0.8, side: THREE.DoubleSide }));
  roof.rotation.x = Math.PI / 2;
  roof.position.set(0, ceilY, 0);
  g.add(roof);
  const coffer = new THREE.Mesh(new THREE.BoxGeometry(28, 0.3, 28), new THREE.MeshBasicMaterial({ color: '#fefce8' }));
  coffer.position.set(0, ceilY - 0.25, 0);
  g.add(coffer);

  // Warm even gallery lighting on EVERY underground floor (1F, B1, B2, B3, B4)
  for (let f = 0; f < totalFloors; f++) {
    const fy = -f * fH;
    const flLight = new THREE.PointLight('#fffaf0', 3.6, 72, 1.0);
    flLight.position.set(0, fy + 4.2, 0);
    g.add(flLight);
  }

  const addLocalZone = (lx0: number, lx1: number, lz0: number, lz1: number, hFn: (lx: number, lz: number) => number) => {
    const cos = Math.cos(store.rotationY);
    const sin = Math.sin(store.rotationY);
    const sx = store.position[0];
    const sz = store.position[2];
    const corners = [[lx0, lz0], [lx1, lz0], [lx0, lz1], [lx1, lz1]].map(([lx, lz]) => [sx + lx * cos + lz * sin, sz - lx * sin + lz * cos]);
    floorZones.push({
      minX: Math.min(...corners.map((c) => c[0])),
      maxX: Math.max(...corners.map((c) => c[0])),
      minZ: Math.min(...corners.map((c) => c[1])),
      maxZ: Math.max(...corners.map((c) => c[1])),
      heightFn: (wx, wz) => {
        const dx = wx - sx;
        const dz = wz - sz;
        return hFn(dx * cos - dz * sin, dx * sin + dz * cos);
      },
    });
  };

  // Build 1F (f=0, Y=0) through B3 (f=3, Y=-16.2) wrap-around balconies overlooking the grand subterranean atrium!
  // B4 (f=4, Y=-21.6) is the solid bottom exhibition hall.
  const stairW = 5.4;
  const stairRunZ = 14.0;
  const stairStartZ = backInnerEdgeZ + stairRunZ; // -4.5 → descends FLUSH to -18.5 (B-level balcony!)
  const stairEndZ = backInnerEdgeZ;               // -18.5

  for (let f = 0; f < totalFloors; f++) {
    const y = -f * fH;
    const isBottom = f === totalFloors - 1;

    // Glowing floor indicator plaque (1F, B1, B2, B3, B4)
    const fp = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 1.6), new THREE.MeshBasicMaterial({ map: createFloorPlaqueTexture(labels[f], store.accentColor) }));
    fp.position.set(0, y + 3.8, -d / 2 + 0.45);
    g.add(fp);

    if (!isBottom) {
      // Back balcony slab
      const backSlab = new THREE.Mesh(new THREE.BoxGeometry(w - 0.5, 0.55, balcDepth), floorMat);
      backSlab.position.set(0, y - 0.275, -d / 2 + balcDepth / 2);
      g.add(backSlab);

      // Front entrance apron slab on 1F (so walking in from mall hallway lands solidly on Y=0!)
      const frontDepth = f === 0 ? 12.0 : 4.0;
      const frontSlab = new THREE.Mesh(new THREE.BoxGeometry(w - 0.5, 0.55, frontDepth), floorMat);
      frontSlab.position.set(0, y - 0.275, d / 2 - frontDepth / 2);
      g.add(frontSlab);
      addLocalZone(-w / 2, w / 2, d / 2 - frontDepth, d / 2 + 0.5, () => y);

      // Front atrium edge glass safety balustrade overlooking the underground shaft
      const frontRailW = w - balcDepth * 2;
      const frontEdgeZ = d / 2 - frontDepth + 0.14;
      const fRail = new THREE.Mesh(new THREE.BoxGeometry(frontRailW, 1.15, 0.1), glassRailMat);
      fRail.position.set(0, y + 0.58, frontEdgeZ);
      g.add(fRail);
      const fHand = new THREE.Mesh(new THREE.BoxGeometry(frontRailW, 0.1, 0.16), goldMat);
      fHand.position.set(0, y + 1.18, frontEdgeZ);
      g.add(fHand);

      // Side balcony slabs (leaving an open doorway in the glass railing where the descending stair landing joins!)
      const sideMinZ = backInnerEdgeZ;
      const sideMaxZ = d / 2 - frontDepth;
      const sideLen = sideMaxZ - sideMinZ;
      const sideCenterZ = (sideMinZ + sideMaxZ) / 2;
      const incomingSideIdx = f >= 1 ? ((f - 1) % 2 === 0 ? 1 : 0) : -1;
      const doorStartZ = -5.0; // matches landing bridge Z (-4.9..-0.1)
      const doorEndZ = 0.0;

      [-w / 2 + balcDepth / 2, w / 2 - balcDepth / 2].forEach((sx, sIdx) => {
        const sideSlab = new THREE.Mesh(new THREE.BoxGeometry(balcDepth, 0.55, sideLen), floorMat);
        sideSlab.position.set(sx, y - 0.275, sideCenterZ);
        g.add(sideSlab);
        const railX = sIdx === 0 ? sx + balcDepth / 2 - 0.14 : sx - balcDepth / 2 + 0.14;

        const addRailSeg = (z0: number, z1: number) => {
          const segLen = z1 - z0;
          if (segLen < 0.3) return;
          const zc = (z0 + z1) / 2;
          const sRail = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.15, segLen), glassRailMat);
          sRail.position.set(railX, y + 0.58, zc);
          g.add(sRail);
          const sHand = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.1, segLen), goldMat);
          sHand.position.set(railX, y + 1.18, zc);
          g.add(sHand);
        };

        if (sIdx === incomingSideIdx) {
          addRailSeg(sideMinZ, doorStartZ);
          addRailSeg(doorEndZ, sideMaxZ);
        } else {
          addRailSeg(sideMinZ, sideMaxZ);
        }
      });

      // Back railing leaving open stair portal on the descending stair side!
      const nextY = -(f + 1) * fH;
      const useRightStair = f % 2 === 0; // 1F→B1 right, B1→B2 left, B2→B3 right, B3→B4 left
      const stairX = useRightStair ? 11.5 : -11.5;
      const openMin = stairX - stairW / 2 - 0.2;
      const openMax = stairX + stairW / 2 + 0.2;
      const leftEdge = -w / 2 + balcDepth;
      const rightEdge = w / 2 - balcDepth;

      if (openMin > leftEdge + 0.5) {
        const segW = openMin - leftEdge;
        const segR = new THREE.Mesh(new THREE.BoxGeometry(segW, 1.15, 0.1), glassRailMat);
        segR.position.set(leftEdge + segW / 2, y + 0.58, backInnerEdgeZ - 0.14);
        g.add(segR);
        const segH = new THREE.Mesh(new THREE.BoxGeometry(segW, 0.1, 0.16), goldMat);
        segH.position.set(leftEdge + segW / 2, y + 1.18, backInnerEdgeZ - 0.14);
        g.add(segH);
      }
      if (rightEdge > openMax + 0.5) {
        const segW = rightEdge - openMax;
        const segR = new THREE.Mesh(new THREE.BoxGeometry(segW, 1.15, 0.1), glassRailMat);
        segR.position.set(openMax + segW / 2, y + 0.58, backInnerEdgeZ - 0.14);
        g.add(segR);
        const segH = new THREE.Mesh(new THREE.BoxGeometry(segW, 0.1, 0.16), goldMat);
        segH.position.set(openMax + segW / 2, y + 1.18, backInnerEdgeZ - 0.14);
        g.add(segH);
      }

      // Walkable FloorZones for this upper floor's balconies
      addLocalZone(-w / 2, w / 2, -d / 2, backInnerEdgeZ, () => y);
      addLocalZone(-w / 2, -w / 2 + balcDepth, -d / 2, d / 2, () => y);
      addLocalZone(w / 2 - balcDepth, w / 2, -d / 2, d / 2, () => y);

      // Flush DESCENDING staircase: starts at backInnerEdgeZ (-18.5, Y=y) → climbs DOWN to stairStartZ (-4.5, Y=nextY)!
      const steps = 20;
      for (let s = 0; s < steps; s++) {
        const t = s / steps;
        const sy = y + (t + 0.5 / steps) * (nextY - y);
        const sz = backInnerEdgeZ + t * stairRunZ;
        const step = new THREE.Mesh(new THREE.BoxGeometry(stairW, 0.28, stairRunZ / steps + 0.16), oakMat);
        step.position.set(stairX, sy, sz);
        g.add(step);
      }
      // Flush landing bridge tying bottom of staircase directly into side balcony edge (±18.5)!
      const innerSideEdgeX = useRightStair ? w / 2 - balcDepth : -w / 2 + balcDepth;
      const stairOuterX = useRightStair ? stairX - stairW / 2 : stairX + stairW / 2;
      const landMinX = Math.min(innerSideEdgeX, stairOuterX);
      const landMaxX = Math.max(innerSideEdgeX, stairOuterX);
      const landing = new THREE.Mesh(new THREE.BoxGeometry(landMaxX - landMinX, 0.36, 4.8), floorMat);
      landing.position.set((landMinX + landMaxX) / 2, nextY - 0.18, stairStartZ + 2.0);
      g.add(landing);
      addLocalZone(landMinX - 0.5, landMaxX + 0.5, stairStartZ - 0.6, stairStartZ + 4.6, () => nextY);

      // Glass balustrades along descending flight
      [-stairW / 2, stairW / 2].forEach((ox) => {
        const sGlass = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.1, Math.hypot(stairRunZ, y - nextY)), glassRailMat);
        sGlass.position.set(stairX + ox, (y + nextY) / 2 + 0.72, (backInnerEdgeZ + stairStartZ) / 2);
        sGlass.rotation.x = -Math.atan2(y - nextY, stairRunZ);
        g.add(sGlass);
      });

      // Exact descending stair ramp FloorZone!
      addLocalZone(stairX - stairW / 2 - 0.3, stairX + stairW / 2 + 0.3, stairEndZ - 0.5, stairStartZ + 0.5, (_lx, lz) => {
        const t = Math.max(0, Math.min(1, (lz - backInnerEdgeZ) / stairRunZ));
        return y + t * (nextY - y);
      });
    } else {
      // Bottom floor B4 solid walkable FloorZone
      addLocalZone(-w / 2, w / 2, -d / 2, d / 2, () => bottomY);
    }
  }

  // Grand central marble sculpture soaring in the B4 subterranean atrium!
  const ped = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.6, 1.4, 8), graniteMat);
  ped.position.set(0, bottomY + 0.7, 4);
  g.add(ped);
  const sculpt = new THREE.Mesh(new THREE.TorusKnotGeometry(1.8, 0.38, 72, 16), goldMat);
  sculpt.position.set(0, bottomY + 4.0, 4);
  g.add(sculpt);

  // Reception desk & clerk on 1F entrance apron
  const desk = new THREE.Mesh(new THREE.BoxGeometry(5.2, 1.05, 1.3), oakMat);
  desk.position.set(-14, 0.525, d / 2 - 4.2);
  g.add(desk);
  if (store.clerkUniform) {
    const clerk = buildProceduralClerk(store.clerkUniform);
    clerk.group.position.set(-14, 0, d / 2 - 5.5);
    g.add(clerk.group);
    clerks.push(clerk);
  }

  // Up to 120 SHARP, ASPECT-RATIO-LOCKED artworks across 1F, B1, B2, B3 & B4 (24 per floor!)
  const files = store.mediaKey ? config.files[store.mediaKey] : [];
  const texLoader = new THREE.TextureLoader();
  const spots: { pos: [number, number, number]; rotY: number; maxW: number; maxH: number }[] = [];
  for (let f = 0; f < totalFloors; f++) {
    const fy = -f * fH + 2.85;
    for (let i = 0; i < 8; i++) spots.push({ pos: [-21 + i * 6.0, fy, -d / 2 + 0.42], rotY: 0, maxW: 4.8, maxH: 3.7 });
    for (let i = 0; i < 8; i++) spots.push({ pos: [-w / 2 + 0.42, fy, -20 + i * 5.8], rotY: Math.PI / 2, maxW: 4.5, maxH: 3.6 });
    for (let i = 0; i < 8; i++) spots.push({ pos: [w / 2 - 0.42, fy, -20 + i * 5.8], rotY: -Math.PI / 2, maxW: 4.5, maxH: 3.6 });
  }

  const frameMat = new THREE.MeshStandardMaterial({ color: '#18181b', roughness: 0.35, metalness: 0.45 });
  const matteMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.92 });
  spots.forEach((spot, idx) => {
    if (idx >= files.length) return;
    const entry = files[idx];
    const holder = new THREE.Group();
    holder.position.set(...spot.pos);
    holder.rotation.y = spot.rotY;
    g.add(holder);
    const frameMesh = new THREE.Mesh(new THREE.BoxGeometry(2.8, 2.3, 0.1), frameMat);
    const matteMesh = new THREE.Mesh(new THREE.PlaneGeometry(2.55, 2.1), matteMat);
    matteMesh.position.z = 0.055;
    const artMat = new THREE.MeshBasicMaterial({ color: '#ffffff' });
    const artMesh = new THREE.Mesh(new THREE.PlaneGeometry(2.3, 1.85), artMat);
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
        let fw = spot.maxW;
        let fh = fw / aspect;
        if (fh > spot.maxH) { fh = spot.maxH; fw = fh * aspect; }
        artMesh.geometry.dispose(); artMesh.geometry = new THREE.PlaneGeometry(fw, fh);
        matteMesh.geometry.dispose(); matteMesh.geometry = new THREE.PlaneGeometry(fw + 0.26, fh + 0.26);
        frameMesh.geometry.dispose(); frameMesh.geometry = new THREE.BoxGeometry(fw + 0.44, fh + 0.44, 0.1);
      }
    });
  });

  const plaque = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.48, 0.08), metalMat);
  plaque.position.set(0, 1.3, d / 2 - 2);
  g.add(plaque);

  const entWorld = new THREE.Vector3(0, 0, d / 2 + 2.0).applyAxisAngle(new THREE.Vector3(0, 1, 0), store.rotationY).add(new THREE.Vector3(...store.position));
  interactables.push({
    position: entWorld,
    radius: 8.5,
    target: { type: 'gallery', mediaKey: store.mediaKey!, storeName: store.name, label: `View ${store.name} Underground Museum (1F–B4, ${files.length} works)` },
  });
}

/** HUGE 58m × 48m Arcade Arena with wide breathable aisles, 32 cabinets, redemption counter & live EmulatorJS! */
function buildMegaArcade(
  store: StoreDefinition,
  g: THREE.Group,
  textures: MallTextures,
  config: MallConfig,
  clerks: AnimatedClerk[],
  interactables: InteractableZone[],
  metalMat: THREE.Material,
  lightStripMat: THREE.Material,
  glassMat: THREE.Material
) {
  const [w, h, d] = store.size;
  const floorMat = new THREE.MeshStandardMaterial({ map: textures.arcadeCarpet, roughness: 0.85 });
  const wallMat = new THREE.MeshStandardMaterial({ color: '#11121d', roughness: 0.78 });
  buildShellRoom(w, h, d, floorMat, wallMat, g);

  const system: 'gba' | 'nds' = store.mediaKey === 'gameGold' ? 'nds' : 'gba';
  const roms = store.mediaKey ? config.files[store.mediaKey] : [];

  for (let i = -20; i <= 20; i += 10) {
    const strip = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.12, d - 8), lightStripMat);
    strip.position.set(i, h - 1.2, 0);
    g.add(strip);
  }

  // Huge glass Prize Redemption Counter
  const counter = new THREE.Mesh(new THREE.BoxGeometry(8.5, 1.05, 1.5), metalMat);
  counter.position.set(0, 0.525, d / 2 - 5.2);
  g.add(counter);
  const prizeCase = new THREE.Mesh(new THREE.BoxGeometry(8.3, 0.75, 1.3), glassMat);
  prizeCase.position.set(0, 1.4, d / 2 - 5.2);
  g.add(prizeCase);
  if (store.clerkUniform) {
    const clerk = buildProceduralClerk(store.clerkUniform);
    clerk.group.position.set(0, 0, d / 2 - 6.7);
    g.add(clerk.group);
    clerks.push(clerk);
  }

  const cabBodyMat = new THREE.MeshStandardMaterial({ color: system === 'gba' ? '#1e293b' : '#27272a', roughness: 0.4, metalness: 0.35 });
  const trimMat = new THREE.MeshStandardMaterial({ color: store.accentColor, emissive: store.accentColor, emissiveIntensity: 0.7 });
  const stickMat = new THREE.MeshStandardMaterial({ color: '#ef4444', roughness: 0.25 });
  const btnColors = ['#22c55e', '#3b82f6', '#eab308', '#ec4899'];

  // Generous breathable 4 rows × 8 columns = 32 FULL-SIZE CABINETS!
  const cols = 8;
  const count = Math.min(32, Math.max(16, roms.length));
  for (let i = 0; i < count; i++) {
    const row = Math.floor(i / cols);
    const col = i % cols;
    const x = -21 + col * 6.0; // Wide 6m horizontal spacing!
    const z = 8 - row * 8.2;   // Wide 8.2m aisle spacing!
    const rom = roms[i % Math.max(1, roms.length)];
    const cab = new THREE.Group();
    cab.position.set(x, 0, z);

    const base = new THREE.Mesh(new THREE.BoxGeometry(1.38, 1.12, 1.05), cabBodyMat);
    base.position.y = 0.56;
    cab.add(base);
    const upper = new THREE.Mesh(new THREE.BoxGeometry(1.38, 1.28, 0.9), cabBodyMat);
    upper.position.set(0, 1.72, -0.06);
    cab.add(upper);
    const marquee = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.32, 0.26), trimMat);
    marquee.position.set(0, 2.26, 0.44);
    cab.add(marquee);
    const deck = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.16, 0.5), cabBodyMat);
    deck.position.set(0, 1.12, 0.62);
    deck.rotation.x = 0.14;
    cab.add(deck);
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.16, 8), metalMat);
    shaft.position.set(-0.32, 1.24, 0.64);
    cab.add(shaft);
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.05, 10, 10), stickMat);
    ball.position.set(-0.32, 1.33, 0.64);
    cab.add(ball);
    for (let b = 0; b < 4; b++) {
      const btn = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.035, 10), new THREE.MeshStandardMaterial({ color: btnColors[b], emissive: btnColors[b], emissiveIntensity: 0.4 }));
      btn.position.set(0.06 + (b % 2) * 0.13, 1.2, 0.56 + Math.floor(b / 2) * 0.13);
      cab.add(btn);
    }

    const screenTex = createCabinetScreenTexture(rom ? rom.name : `${system.toUpperCase()} Slot ${i + 1}`, system, i);
    const screenMat = new THREE.MeshBasicMaterial({ map: screenTex });
    if (system === 'nds') {
      const topScr = new THREE.Mesh(new THREE.PlaneGeometry(1.04, 0.54), screenMat);
      topScr.position.set(0, 1.84, 0.41);
      cab.add(topScr);
      const botScr = new THREE.Mesh(new THREE.PlaneGeometry(1.04, 0.44), screenMat);
      botScr.position.set(0, 1.36, 0.43);
      botScr.rotation.x = -0.2;
      cab.add(botScr);
    } else {
      const scr = new THREE.Mesh(new THREE.PlaneGeometry(1.08, 0.8), screenMat);
      scr.position.set(0, 1.62, 0.41);
      cab.add(scr);
    }

    const stoolTop = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.09, 14), new THREE.MeshStandardMaterial({ color: '#18181b', roughness: 0.55 }));
    stoolTop.position.set(0, 0.6, 1.4);
    cab.add(stoolTop);
    const stoolLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.18, 0.58, 10), metalMat);
    stoolLeg.position.set(0, 0.29, 1.4);
    cab.add(stoolLeg);
    g.add(cab);

    if (roms.length > 0 && i < roms.length) {
      const cabWorld = new THREE.Vector3(x, 0, z + 1.6).applyAxisAngle(new THREE.Vector3(0, 1, 0), store.rotationY).add(new THREE.Vector3(...store.position));
      interactables.push({
        position: cabWorld,
        radius: 2.3,
        target: { type: 'arcade', mediaKey: store.mediaKey!, storeName: store.name, system, gameIndex: i, label: `Play ${rom.name.replace(/\.(gba|nds|zip)$/i, '')}` },
      });
    }
  }

  const entWorld = new THREE.Vector3(0, 0, d / 2 + 2.0).applyAxisAngle(new THREE.Vector3(0, 1, 0), store.rotationY).add(new THREE.Vector3(...store.position));
  interactables.push({
    position: entWorld,
    radius: 8.0,
    target: { type: 'arcade', mediaKey: store.mediaKey!, storeName: store.name, system, label: `Play at ${store.name} (${roms.length} ROMs)` },
  });
}

/** HUGE 42m × 54m Clothing Flagships with wide aisles, 12 racks, folded tables, fitting rooms & checkout island! */
function buildFlagshipClothing(
  store: StoreDefinition,
  g: THREE.Group,
  textures: MallTextures,
  clerks: AnimatedClerk[],
  interactables: InteractableZone[],
  metalMat: THREE.Material,
  glassMat: THREE.Material,
  oakMat: THREE.Material,
  lightOakMat: THREE.Material
) {
  const [w, h, d] = store.size;
  const isGoth = store.id === 'raven_thorn';
  const floorMat = new THREE.MeshStandardMaterial({ map: isGoth ? textures.gothFloor : textures.aeroWood, roughness: isGoth ? 0.24 : 0.42, metalness: isGoth ? 0.16 : 0.04 });
  const wallMat = new THREE.MeshStandardMaterial({ color: isGoth ? '#141219' : '#f1ece2', roughness: 0.68 });
  buildShellRoom(w, h, d, floorMat, wallMat, g);

  // Full glass storefront panes flanking wide entrance portal
  [-w * 0.34, w * 0.34].forEach((x) => {
    const pane = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.3, h - 2.6), glassMat);
    pane.position.set(x, (h - 2.6) / 2, d / 2 + 0.04);
    g.add(pane);
  });

  const shopLight = new THREE.PointLight(isGoth ? '#fda4af' : '#fff7ed', 3.6, 62, 1.0);
  shopLight.position.set(0, h - 2.4, 0);
  g.add(shopLight);

  for (let z = -d / 2 + 6; z <= d / 2 - 6; z += 7) {
    const beam = new THREE.Mesh(new THREE.BoxGeometry(w - 2, 0.32, 0.32), isGoth ? new THREE.MeshStandardMaterial({ color: '#18181b', metalness: 0.6, roughness: 0.4 }) : oakMat);
    beam.position.set(0, h - 2.4, z);
    g.add(beam);
  }

  const swatchColors = isGoth ? ['#111114', '#8b1e2d', '#4c1d95', '#3f3f46'] : ['#1d4ed8', '#f8fafc', '#c9404b', '#2d6a4f'];
  // 4 rows × 3 columns = 12 spacious garment racks
  for (let row = 0; row < 4; row++) {
    for (let col = -1; col <= 1; col++) {
      const rx = col * 11.5;
      const rz = -14 + row * 10;
      const rack = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.08, 0.08), metalMat);
      rack.position.set(rx, 1.65, rz);
      g.add(rack);
      [-2.1, 2.1].forEach((ox) => {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.65, 0.78), metalMat);
        leg.position.set(rx + ox, 0.825, rz);
        g.add(leg);
      });
      for (let gIdx = 0; gIdx < 6; gIdx++) {
        const gar = new THREE.Mesh(new THREE.CapsuleGeometry(0.18, 0.62, 6, 10), new THREE.MeshStandardMaterial({ color: swatchColors[(gIdx + row) % swatchColors.length], roughness: 0.75 }));
        gar.scale.set(1.0, 1.0, 0.45);
        gar.position.set(rx - 1.5 + gIdx * 0.6, 1.12, rz);
        g.add(gar);
      }
      const tbl = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.08, 1.25), isGoth ? new THREE.MeshStandardMaterial({ color: '#18181b' }) : lightOakMat);
      tbl.position.set(rx, 0.05, rz);
      g.add(tbl);
    }
  }

  const desk = new THREE.Mesh(new THREE.BoxGeometry(7.2, 1.08, 1.5), new THREE.MeshStandardMaterial({ color: isGoth ? '#09090b' : '#f1ebe0', roughness: 0.3 }));
  desk.position.set(0, 0.54, -d / 2 + 4.5);
  g.add(desk);
  if (store.clerkUniform) {
    const clerk = buildProceduralClerk(store.clerkUniform);
    clerk.group.position.set(0, 0, -d / 2 + 3.0);
    g.add(clerk.group);
    clerks.push(clerk);
  }

  const entWorld = new THREE.Vector3(0, 0, d / 2 + 2.0).applyAxisAngle(new THREE.Vector3(0, 1, 0), store.rotationY).add(new THREE.Vector3(...store.position));
  interactables.push({
    position: entWorld,
    radius: 11.0,
    target: { type: 'clothing', storeId: store.id as 'raven_thorn' | 'harbor_coast', label: `Shop at ${store.name} (230 Pieces)` },
  });
}
