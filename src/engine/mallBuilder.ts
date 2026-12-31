import * as THREE from 'three';
import { MALL_STORES } from '../data/mallLayout';
import { FOOD_MENUS } from '../data/catalog';
import type { FoodStoreId, InteractionTarget, MallConfig, StoreDefinition } from '../types';
import { type AnimatedClerk, buildProceduralClerk } from './clerkBuilder';
import {
  createArcadeCoinDoorTexture,
  createArcadeMarqueeTexture,
  createAtmScreenTexture,
  createBannerTexture,
  createCabinetScreenTexture,
  createConcessionMenuTexture,
  createDirectoryMapTexture,
  createElevatorPanelTexture,
  createExitSignTexture,
  createFloorPlaqueTexture,
  createFridgeDoorTexture,
  createMenuBoardTexture,
  createMoviePosterTexture,
  createOpeningSoonTexture,
  createPrivacyDoorTexture,
  createSignTexture,
  createTheaterMarqueeTexture,
  createWetFloorTexture,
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

export interface TheaterSeat {
  id: string;
  mediaKey: string;
  storeName: string;
  roomIndex: number;
  rowLabel: string;
  seatPos: THREE.Vector3;
  facingYaw: number;
  standPos: THREE.Vector3;
}

export interface GalleryElevatorInfo {
  id: string;
  storeName: string;
  landPos: (floorIdx: number) => THREE.Vector3;
  facingYaw: number;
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
  seats: TheaterSeat[];
  galleryElevators: GalleryElevatorInfo[];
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
  const seats: TheaterSeat[] = [];
  const galleryElevators: GalleryElevatorInfo[] = [];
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

  // ── 5. SCULPTED CURVED BENCHES, ARCHITECTURAL TRASH RECEPTACLES & ARCHED PALM TREES ──
  const bronzeMat = new THREE.MeshStandardMaterial({ color: '#3b332c', roughness: 0.36, metalness: 0.72 });
  const buildMidwayBench = (x: number, z: number, rotY = 0) => {
    const b = new THREE.Group();
    b.position.set(x, 0, z);
    b.rotation.y = rotY;
    // Curved oak seat slats with slight ergonomic tilt
    for (let s = -2; s <= 2; s++) {
      const slat = new THREE.Mesh(new THREE.BoxGeometry(2.7, 0.055, 0.11), lightOakMat);
      const curveY = s === 2 ? -0.02 : s === -2 ? -0.025 : 0;
      slat.position.set(0, 0.45 + curveY, s * 0.115);
      slat.castShadow = true;
      b.add(slat);
    }
    // Curved arched oak backrest slats
    const backShape = new THREE.Shape();
    backShape.moveTo(-1.35, 0);
    backShape.lineTo(-1.35, 0.34);
    backShape.quadraticCurveTo(0, 0.56, 1.35, 0.34);
    backShape.lineTo(1.35, 0);
    backShape.closePath();
    const backGeo = new THREE.ExtrudeGeometry(backShape, { depth: 0.05, bevelEnabled: true, bevelThickness: 0.012, bevelSize: 0.01, bevelSegments: 2 });
    const back = new THREE.Mesh(backGeo, lightOakMat);
    back.position.set(0, 0.56, -0.32);
    back.rotation.x = -0.18;
    back.castShadow = true;
    b.add(back);
    // Cast-bronze curved side armrests & flared legs
    [-1.24, 0, 1.24].forEach((ox, i) => {
      const frame = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.46, 0.56), bronzeMat);
      frame.position.set(ox, 0.23, 0);
      b.add(frame);
      if (i !== 1) {
        const arm = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.03, 8, 16, Math.PI), bronzeMat);
        arm.rotation.y = Math.PI / 2;
        arm.position.set(ox, 0.54, 0.02);
        b.add(arm);
      }
      const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 0.04, 10), bronzeMat);
      foot.position.set(ox, 0.02, 0.22);
      b.add(foot);
      const footB = foot.clone();
      footB.position.z = -0.22;
      b.add(footB);
    });
    group.add(b);
  };

  const buildCreamTrashCan = (x: number, z: number) => {
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.34, 0.92, 24), creamPlasticMat);
    body.position.set(x, 0.46, z);
    body.castShadow = true;
    group.add(body);
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.428, 0.422, 0.07, 24), bronzeMat);
    band.position.set(x, 0.86, z);
    group.add(band);
    const baseRing = new THREE.Mesh(new THREE.CylinderGeometry(0.355, 0.365, 0.06, 24), bronzeMat);
    baseRing.position.set(x, 0.03, z);
    group.add(baseRing);
    // Domed brushed-steel receptacle hood
    const hood = new THREE.Mesh(new THREE.SphereGeometry(0.415, 22, 12, 0, Math.PI * 2, 0, Math.PI * 0.46), metalMat);
    hood.position.set(x, 0.91, z);
    group.add(hood);
    const slot = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.14, 0.22), new THREE.MeshBasicMaterial({ color: '#09090b' }));
    slot.position.set(x, 1.07, z + 0.26);
    group.add(slot);
  };

  // True curved arching palm fronds built from custom swept Ribbon Geometry (ZERO upside-down cones!)
  const makeCurvedPalmFrondGeo = (): THREE.BufferGeometry => {
    const segs = 9;
    const len = 3.2;
    const pos: number[] = [];
    const idx: number[] = [];
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const dist = t * len;
      const archY = Math.sin(t * Math.PI * 0.72) * 1.15 - t * t * 1.35;
      const halfW = Math.sin(t * Math.PI) * 0.56 * (1 - t * 0.2);
      pos.push(dist, archY, -halfW);
      pos.push(dist, archY + 0.09, 0);
      pos.push(dist, archY, halfW);
      if (i < segs) {
        const b = i * 3;
        idx.push(b, b + 3, b + 1, b + 1, b + 3, b + 4);
        idx.push(b + 1, b + 4, b + 2, b + 2, b + 4, b + 5);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    return geo;
  };
  const sharedFrondGeo = makeCurvedPalmFrondGeo();

  const buildSlenderPalm = (x: number, z: number, height = 5.4) => {
    // Ribbed travertine planter with brass rim & dark river pebbles
    const p = new THREE.Mesh(new THREE.CylinderGeometry(1.42, 1.24, 0.78, 24), travertineMat);
    p.position.set(x, 0.39, z);
    p.castShadow = true;
    group.add(p);
    const pRim = new THREE.Mesh(new THREE.TorusGeometry(1.42, 0.075, 10, 28), brassMat);
    pRim.rotation.x = Math.PI / 2;
    pRim.position.set(x, 0.78, z);
    group.add(pRim);
    const soil = new THREE.Mesh(new THREE.CylinderGeometry(1.3, 1.3, 0.08, 20), new THREE.MeshStandardMaterial({ color: '#3b2b1e', roughness: 0.96 }));
    soil.position.set(x, 0.74, z);
    group.add(soil);
    // Decorative river pebbles
    const pebbleMat = new THREE.MeshStandardMaterial({ color: '#9ca3af', roughness: 0.72 });
    for (let s = 0; s < 10; s++) {
      const ang = (s / 10) * Math.PI * 2 + 0.2;
      const peb = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 6), pebbleMat);
      peb.scale.set(1.2, 0.55, 1);
      peb.position.set(x + Math.cos(ang) * 0.85, 0.79, z + Math.sin(ang) * 0.85);
      group.add(peb);
    }
    // Gently segmented ringed palm trunk
    const trunkMat = new THREE.MeshStandardMaterial({ color: '#6b4c35', roughness: 0.92 });
    const ringMat = new THREE.MeshStandardMaterial({ color: '#523824', roughness: 0.95 });
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.2, height, 12), trunkMat);
    trunk.position.set(x, 0.74 + height / 2, z);
    trunk.castShadow = true;
    group.add(trunk);
    for (let r = 0.6; r < height - 0.3; r += 0.52) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.18 - (r / height) * 0.065, 0.025, 6, 12), ringMat);
      ring.rotation.x = Math.PI / 2;
      ring.position.set(x, 0.74 + r, z);
      group.add(ring);
    }
    const frondMat = new THREE.MeshStandardMaterial({ color: '#2b6d3c', roughness: 0.56, side: THREE.DoubleSide });
    const frondLightMat = new THREE.MeshStandardMaterial({ color: '#3b8c4e', roughness: 0.54, side: THREE.DoubleSide });
    for (let i = 0; i < 12; i++) {
      const ang = (i / 12) * Math.PI * 2 + (i % 2) * 0.14;
      const frond = new THREE.Mesh(sharedFrondGeo, i % 2 === 0 ? frondMat : frondLightMat);
      frond.position.set(x, 0.72 + height - (i % 3) * 0.14, z);
      frond.rotation.y = ang;
      frond.rotation.z = i % 3 === 0 ? 0.24 : i % 3 === 1 ? 0.04 : -0.14;
      group.add(frond);
    }
  };

  // Place Midway-style bench + trash receptacle + arched palm islands under skylight wells!
  [[0, 44], [0, 82], [0, -40], [-48, 0], [48, 0]].forEach(([x, z]) => {
    const rot = Math.abs(x) > 20 ? Math.PI / 2 : 0;
    buildMidwayBench(x, z, rot);
    buildCreamTrashCan(x + (rot ? 0 : 2.15), z + (rot ? 2.15 : 0));
    buildCreamTrashCan(x - (rot ? 0 : 2.15), z - (rot ? 2.15 : 0));
    buildSlenderPalm(x + (rot ? 2.6 : 0), z + (rot ? 0 : -1.6), 5.6);
  });

  // Rich oak-and-glass jewelry/wireless kiosks with velvet display trays, glowing LED strips & registers!
  const buildKiosk = (x: number, z: number, title: string, accent: string) => {
    const k = new THREE.Group();
    k.position.set(x, 0, z);
    const kick = new THREE.Mesh(new THREE.BoxGeometry(7.35, 0.14, 3.55), bronzeMat);
    kick.position.y = 0.07;
    k.add(kick);
    const base = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.86, 3.4), oakMat);
    base.position.y = 0.56;
    base.castShadow = true;
    k.add(base);
    // Warm LED toe-kick & counter accent glow
    const ledMat = new THREE.MeshBasicMaterial({ color: '#fef08a' });
    const led = new THREE.Mesh(new THREE.BoxGeometry(7.24, 0.05, 3.44), ledMat);
    led.position.y = 0.99;
    k.add(led);
    // Glass display vitrines with velvet jewelry/phone trays inside!
    const glassTop = new THREE.Mesh(new THREE.BoxGeometry(7.0, 0.56, 3.2), glassRailMat);
    glassTop.position.y = 1.29;
    k.add(glassTop);
    const trayMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.9 });
    for (let t = -2.4; t <= 2.4; t += 1.2) {
      const tray = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.05, 0.72), trayMat);
      tray.position.set(t, 1.05, 1.02);
      k.add(tray);
      const item = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.08, 0.22), new THREE.MeshStandardMaterial({ color: accent, roughness: 0.25, metalness: 0.7 }));
      item.position.set(t, 1.11, 1.02);
      k.add(item);
      const trayB = tray.clone();
      trayB.position.z = -1.02;
      k.add(trayB);
    }
    const posTerm = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.36, 0.32), metalMat);
    posTerm.position.set(2.4, 1.72, 0);
    k.add(posTerm);
    const signTex = createSignTexture(title, 'STARLIGHT KIOSK', '#0f172a', accent);
    const sign = new THREE.Mesh(
      new THREE.BoxGeometry(4.4, 0.95, 0.28),
      new THREE.MeshStandardMaterial({ map: signTex, emissiveMap: signTex, emissive: '#ffffff', emissiveIntensity: 0.52 })
    );
    sign.position.set(0, 2.75, 0);
    k.add(sign);
    // Curved chrome arch canopy over sign
    const canopy = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 4.9, 12), chromeMat);
    canopy.rotation.z = Math.PI / 2;
    canopy.position.set(0, 3.24, 0);
    k.add(canopy);
    [-1.95, 1.95].forEach((px) => {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.065, 1.9, 12), chromeMat);
      pole.position.set(px, 1.95, 0);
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

  // ── 7. UPGRADED 2008 FOOD COURT FURNITURE (Contoured Chairs, Pendant Globes & Detailed Trays!) ──
  const tableTopMat = new THREE.MeshStandardMaterial({ color: '#f3ede0', roughness: 0.22 });
  const woodSeatMat = new THREE.MeshStandardMaterial({ color: '#9c5a2d', roughness: 0.42 });
  const boothVinylMat = new THREE.MeshStandardMaterial({ color: '#7c2d12', roughness: 0.38 });
  const trayRedMat = new THREE.MeshStandardMaterial({ color: '#b91c1c', roughness: 0.45 });
  const globeMat = new THREE.MeshBasicMaterial({ color: '#fef3c7' });

  const buildDiningSet = (tx: number, tz: number, hasProps: boolean) => {
    const set = new THREE.Group();
    set.position.set(tx, 0, tz);
    // Cast-iron cross base with tapered pedestal
    const baseDisc = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.52, 0.05, 16), bronzeMat);
    baseDisc.position.y = 0.025;
    set.add(baseDisc);
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.072, 0.74, 16), chromeMat);
    col.position.y = 0.4;
    set.add(col);
    const edgeRim = new THREE.Mesh(new THREE.CylinderGeometry(1.14, 1.12, 0.068, 32), woodSeatMat);
    edgeRim.position.y = 0.76;
    set.add(edgeRim);
    const top = new THREE.Mesh(new THREE.CylinderGeometry(1.08, 1.08, 0.075, 32), tableTopMat);
    top.position.y = 0.766;
    top.receiveShadow = true;
    set.add(top);
    // Chrome napkin dispenser
    const napkin = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.16, 0.1), chromeMat);
    napkin.position.set(0, 0.88, 0);
    set.add(napkin);
    if (hasProps) {
      const tray = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.024, 0.34), trayRedMat);
      tray.position.set(0.35, 0.812, 0.25);
      tray.rotation.y = 0.4;
      set.add(tray);
      // Striped soda cup + lid + straw
      const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.034, 0.15, 14), creamPlasticMat);
      cup.position.set(0.46, 0.895, 0.18);
      set.add(cup);
      const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.054, 0.054, 0.015, 14), new THREE.MeshStandardMaterial({ color: '#ffffff' }));
      lid.position.set(0.46, 0.975, 0.18);
      set.add(lid);
      const straw = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, 0.09, 6), new THREE.MeshBasicMaterial({ color: '#ef4444' }));
      straw.position.set(0.46, 1.01, 0.18);
      straw.rotation.z = 0.16;
      set.add(straw);
      // Red fry carton + golden fries
      const fryBox = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.09, 0.05), trayRedMat);
      fryBox.position.set(0.26, 0.86, 0.24);
      set.add(fryBox);
      const fries = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.045, 0.04), new THREE.MeshStandardMaterial({ color: '#facc15', roughness: 0.7 }));
      fries.position.set(0.26, 0.915, 0.24);
      set.add(fries);
      // Wrapped burger box
      const burger = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.065, 0.12), new THREE.MeshStandardMaterial({ color: '#fde68a', roughness: 0.65 }));
      burger.position.set(0.32, 0.85, 0.36);
      set.add(burger);
    }
    for (let c = 0; c < 4; c++) {
      const ang = (c / 4) * Math.PI * 2 + 0.45;
      const chair = new THREE.Group();
      chair.position.set(Math.cos(ang) * 1.48, 0, Math.sin(ang) * 1.48);
      chair.lookAt(0, 0, 0);
      [[-0.19, -0.18], [0.19, -0.18], [-0.19, 0.18], [0.19, 0.18]].forEach(([lx, lz]) => {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.015, 0.45, 10), chromeMat);
        leg.position.set(lx, 0.225, lz);
        chair.add(leg);
      });
      const seat = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.24, 0.045, 20), woodSeatMat);
      seat.scale.set(1, 1, 0.94);
      seat.position.set(0, 0.46, 0);
      chair.add(seat);
      const cushion = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.21, 0.028, 18), boothVinylMat);
      cushion.scale.set(1, 1, 0.92);
      cushion.position.set(0, 0.492, 0);
      chair.add(cushion);
      [-0.16, 0.16].forEach((bx) => {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.44, 8), chromeMat);
        post.position.set(bx, 0.67, -0.19);
        post.rotation.x = -0.14;
        chair.add(post);
      });
      // Curved rounded backrest shell
      const back = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.24, 16, 1, true, Math.PI * 0.72, Math.PI * 0.56), woodSeatMat);
      back.position.set(0, 0.78, -0.02);
      back.rotation.x = -0.12;
      chair.add(back);
      set.add(chair);
    }
    group.add(set);
  };

  for (let row = 0; row < 4; row++) {
    for (let col = -4; col <= 4; col++) {
      if (Math.abs(col) <= 1) continue; // wide clear promenade straight to Cineplex!
      const tx = col * 7.8;
      const tz = -66 - row * 6.8;
      buildDiningSet(tx, tz, (row + col) % 2 === 0);
      if (row % 2 === 0 && Math.abs(col) === 3) {
        const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 6.2, 6), bronzeMat);
        cord.position.set(tx, 10.6, tz);
        group.add(cord);
        const globe = new THREE.Mesh(new THREE.SphereGeometry(0.38, 16, 14), globeMat);
        globe.position.set(tx, 7.4, tz);
        group.add(globe);
        const shade = new THREE.Mesh(new THREE.ConeGeometry(0.55, 0.26, 16, 1, true), brassMat);
        shade.position.set(tx, 7.62, tz);
        group.add(shade);
      }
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

  // ── 8B. HIGH-DETAIL 2008 MALL SCENERY (Textured ATMs, A-Frame Signs, Glowing EXIT Signs, Hanging Banners & Shoppers!) ──
  const atmScreenTex = createAtmScreenTexture();
  const buildAtm = (x: number, z: number, rotY: number) => {
    const atm = new THREE.Group();
    atm.position.set(x, 0, z);
    atm.rotation.y = rotY;
    const base = new THREE.Mesh(new THREE.BoxGeometry(1.06, 2.08, 0.78), new THREE.MeshStandardMaterial({ color: '#1e3a8a', roughness: 0.34, metalness: 0.32 }));
    base.position.y = 1.04;
    base.castShadow = true;
    atm.add(base);
    const trim = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.1, 0.84), chromeMat);
    trim.position.y = 2.08;
    atm.add(trim);
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.68, 0.56), new THREE.MeshBasicMaterial({ map: atmScreenTex }));
    scr.position.set(0, 1.42, 0.398);
    atm.add(scr);
    // Stainless keypad shelf
    const shelf = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.08, 0.22), chromeMat);
    shelf.position.set(0, 1.02, 0.44);
    atm.add(shelf);
    // Card reader + glowing green cash slot
    const cardSlot = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.08, 0.06), new THREE.MeshBasicMaterial({ color: '#4ade80' }));
    cardSlot.position.set(0.28, 1.14, 0.4);
    atm.add(cardSlot);
    const cashSlot = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.08, 0.05), new THREE.MeshBasicMaterial({ color: '#09090b' }));
    cashSlot.position.set(-0.08, 0.86, 0.4);
    atm.add(cashSlot);
    const atmHeader = createSignTexture('ATM', 'NO FEE CASH', '#052e16', '#16a34a', '#bbf7d0');
    const header = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.26, 0.16), new THREE.MeshBasicMaterial({ map: atmHeader }));
    header.position.set(0, 1.9, 0.37);
    atm.add(header);
    group.add(atm);
  };
  buildAtm(-26, -22, Math.PI / 2);
  buildAtm(26, -22, -Math.PI / 2);
  buildAtm(-12, 34, 0);

  // Realistic hinged yellow A-frame CAUTION WET FLOOR signs
  const wetTex = createWetFloorTexture();
  const wetMat = new THREE.MeshStandardMaterial({ map: wetTex, roughness: 0.42 });
  const wetSideMat = new THREE.MeshStandardMaterial({ color: '#facc15', roughness: 0.45 });
  [[6.8, 9.5], [-19, -71]].forEach(([cx, cz]) => {
    const aframe = new THREE.Group();
    aframe.position.set(cx, 0, cz);
    aframe.rotation.y = 0.55;
    [-1, 1].forEach((s) => {
      const panel = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.72, 0.03), [wetSideMat, wetSideMat, wetSideMat, wetSideMat, wetMat, wetMat]);
      panel.position.set(0, 0.34, s * 0.14);
      panel.rotation.x = s * -0.26;
      aframe.add(panel);
    });
    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.04, 0.06), wetSideMat);
    handle.position.y = 0.69;
    aframe.add(handle);
    group.add(aframe);
  });

  // Glowing atrium hanging seasonal banners
  const banDefs: [number, number, string, string, string, string][] = [
    [-12, -10, 'STARLIGHT', '2008 SEASON', '#1d4ed8', '#0ea5e9'],
    [12, -10, 'FOOD COURT', 'NORTH WING', '#991b1b', '#f97316'],
    [-12, 18, 'ARCADES', 'WEST WING', '#312e81', '#06b6d4'],
    [12, 18, 'GALLERIES', '9 FLOORS (1F–B8)', '#581c87', '#d946ef'],
  ];
  banDefs.forEach(([bx, bz, l1, l2, ca, cb]) => {
    const bTex = createBannerTexture(l1, l2, ca, cb);
    const banner = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 5.2), new THREE.MeshStandardMaterial({ map: bTex, side: THREE.DoubleSide }));
    banner.position.set(bx, 10.6, bz);
    group.add(banner);
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 3.0, 8), metalMat);
    rod.rotation.z = Math.PI / 2;
    rod.position.set(bx, 13.2, bz);
    group.add(rod);
    [-1.0, 1.0].forEach((ox) => {
      const wire = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 1.0, 6), chromeMat);
      wire.position.set(bx + ox, 13.5, bz);
      group.add(wire);
    });
  });

  // Glowing crisp EXIT signs with aluminum housings & ceiling hanger rods
  const exitTex = createExitSignTexture();
  const exitFaceMat = new THREE.MeshBasicMaterial({ map: exitTex });
  [[0, 7.6, -111], [0, 7.6, 94], [-80, 7.6, 0], [80, 7.6, 0]].forEach(([ex, ey, ez]) => {
    const box = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.56, 0.16), [metalMat, metalMat, metalMat, metalMat, exitFaceMat, exitFaceMat]);
    box.position.set(ex, ey, ez);
    group.add(box);
    [-0.52, 0.52].forEach((ox) => {
      const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.9, 6), chromeMat);
      rod.position.set(ex + ox, ey + 0.72, ez);
      group.add(rod);
    });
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

  // Illuminated illustrated Directory Map kiosk at south entrance
  const dirTex = createDirectoryMapTexture();
  const dirKiosk = new THREE.Group();
  dirKiosk.position.set(0, 0, 26);
  const dkBase = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.3, 1.2), bronzeMat);
  dkBase.position.y = 0.15;
  dirKiosk.add(dkBase);
  const dkPed = new THREE.Mesh(new THREE.BoxGeometry(6.2, 0.85, 0.65), oakMat);
  dkPed.position.y = 0.72;
  dirKiosk.add(dkPed);
  const dirSign = new THREE.Mesh(
    new THREE.BoxGeometry(6.6, 3.3, 0.32),
    new THREE.MeshStandardMaterial({ map: dirTex, emissiveMap: dirTex, emissive: '#ffffff', emissiveIntensity: 0.58 })
  );
  dirSign.position.set(0, 2.75, 0);
  dirKiosk.add(dirSign);
  const dkCap = new THREE.Mesh(new THREE.BoxGeometry(6.85, 0.16, 0.42), brassMat);
  dkCap.position.set(0, 4.46, 0);
  dirKiosk.add(dkCap);
  group.add(dirKiosk);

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

    // Header fascia & brand logo (lower clothing flagship signs below the 8.4m soffit deck!)
    const signY = store.kind === 'clothing' ? 6.8 : store.size[1] - 1.15;
    const fascia = new THREE.Mesh(
      new THREE.BoxGeometry(store.size[0] + 0.6, store.kind === 'clothing' ? 2.4 : 2.6, 1.0),
      new THREE.MeshStandardMaterial({ color: store.brandPrimary, roughness: 0.44, metalness: 0.16 })
    );
    fascia.position.set(0, signY, store.size[2] / 2 + 0.05);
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
      signBox.position.set(0, signY, store.size[2] / 2 + 0.56);
      storeGroup.add(signBox);
    }

    if (store.kind === 'lease') {
      buildLeaseBay(store, storeGroup, metalMat);
    } else if (store.kind === 'food') {
      buildMidwayFoodStall(store, storeGroup, clerks, interactables, metalMat, graniteMat, glassRailMat, chromeMat);
    } else if (!hasMedia) {
      buildShutteredStore(store, storeGroup, interactables, wallMat, metalMat);
    } else if (store.kind === 'theater') {
      buildFullSizeMultiplex(store, storeGroup, textures, config, clerks, interactables, metalMat, potLightMat, velvetMat, videosToDispose, seats);
    } else if (store.kind === 'gallery') {
      buildGrandGallery(store, storeGroup, textures, config, clerks, interactables, metalMat, oakMat, graniteMat, glassRailMat, maxAnisotropy, floorZones, galleryElevators);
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

  return { group, clerks, npcs, privacyDoors, interactables, floorZones, seats, galleryElevators, fountainWater, elevatorCab, fountainJet, videosToDispose };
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

/** Midway-style stone/tile fast-food stall with stocked glass drink cooler, acrylic beverage dispensers & POS terminals */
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

  // Tiled stone counter base + granite top + chrome rail + glass sneeze guard
  const counterBase = new THREE.Mesh(new THREE.BoxGeometry(w - 0.6, 1.05, 1.35), tileFrontMat);
  counterBase.position.set(0, 0.525, d / 2 - 0.8);
  g.add(counterBase);
  const kickStrip = new THREE.Mesh(new THREE.BoxGeometry(w - 0.55, 0.14, 1.4), new THREE.MeshStandardMaterial({ color: '#27272a', roughness: 0.55 }));
  kickStrip.position.set(0, 0.07, d / 2 - 0.8);
  g.add(kickStrip);
  const counterTop = new THREE.Mesh(new THREE.BoxGeometry(w - 0.4, 0.12, 1.56), graniteMat);
  counterTop.position.set(0, 1.08, d / 2 - 0.8);
  g.add(counterTop);
  const sneeze = new THREE.Mesh(new THREE.BoxGeometry(w * 0.46, 0.48, 0.06), glassMat);
  sneeze.position.set(0, 1.38, d / 2 - 0.35);
  g.add(sneeze);

  // Detailed acrylic juice dispensers with stainless base, colored liquid, lids & pull spigots
  const dispBase = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.22, 0.48), chromeMat);
  dispBase.position.set(-w / 2 + 1.75, 1.25, d / 2 - 0.78);
  g.add(dispBase);
  [[-w / 2 + 1.45, '#ef4444'], [-w / 2 + 2.05, '#facc15']].forEach(([dx, col]) => {
    const tank = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.5, 0.38), new THREE.MeshStandardMaterial({ color: col as string, emissive: col as string, emissiveIntensity: 0.28, transparent: true, opacity: 0.88 }));
    tank.position.set(dx as number, 1.6, d / 2 - 0.78);
    g.add(tank);
    const lid = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.05, 0.41), new THREE.MeshStandardMaterial({ color: '#18181b', roughness: 0.4 }));
    lid.position.set(dx as number, 1.87, d / 2 - 0.78);
    g.add(lid);
    const tap = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.02, 0.14, 8), chromeMat);
    tap.rotation.x = Math.PI / 2;
    tap.position.set(dx as number, 1.32, d / 2 - 0.52);
    g.add(tap);
  });

  // Realistic glass-door drink fridge loaded with colorful bottles & cans!
  const fridgeTex = createFridgeDoorTexture();
  const fridgeMat = new THREE.MeshBasicMaterial({ map: fridgeTex });
  const fridge = new THREE.Mesh(new THREE.BoxGeometry(1.22, 2.08, 0.85), [chromeMat, chromeMat, chromeMat, chromeMat, fridgeMat, chromeMat]);
  fridge.position.set(w / 2 - 1.35, 1.04, d / 2 - 1.4);
  g.add(fridge);

  // Dual POS touchscreen registers with angled screens
  [-1.8, 1.8].forEach((rx) => {
    const base = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.16, 0.42), metalMat);
    base.position.set(rx, 1.22, d / 2 - 0.78);
    g.add(base);
    const scr = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.28, 0.05), new THREE.MeshBasicMaterial({ color: '#38bdf8' }));
    scr.position.set(rx, 1.45, d / 2 - 0.76);
    scr.rotation.x = -0.3;
    g.add(scr);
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
 * 14m wide central carpeted hallway with 10 FULL-SIZE 21.5m × 21.5m × 10m AUDITORIUMS,
 * concession stand with popcorn machine, velvet stanchions, wall sconces, velvet screen curtains,
 * live VideoTexture screens, AND 480 REAL SITTABLE RECLINER SEATS!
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
  videosToDispose: HTMLVideoElement[],
  seats: TheaterSeat[]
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

  // Lobby Concession Stand (detailed popcorn warmer, glowing menu board, soda tower, velvet stanchions)
  const concession = new THREE.Mesh(new THREE.BoxGeometry(10.0, 1.15, 2.0), new THREE.MeshStandardMaterial({ color: store.brandPrimary, roughness: 0.32 }));
  concession.position.set(0, 0.575, d / 2 - 5.5);
  g.add(concession);
  const cTop = new THREE.Mesh(new THREE.BoxGeometry(10.2, 0.12, 2.2), new THREE.MeshStandardMaterial({ color: '#18181b', roughness: 0.25, metalness: 0.3 }));
  cTop.position.set(0, 1.18, d / 2 - 5.5);
  g.add(cTop);
  const concMenu = new THREE.Mesh(
    new THREE.PlaneGeometry(8.2, 2.05),
    new THREE.MeshBasicMaterial({ map: createConcessionMenuTexture() })
  );
  concMenu.position.set(0, 4.1, d / 2 - 5.5);
  g.add(concMenu);

  // Golden popcorn popper cabinet with mounded popcorn inside!
  const popFrame = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.45, 1.05), new THREE.MeshStandardMaterial({ color: '#fde047', emissive: '#d97706', emissiveIntensity: 0.4, transparent: true, opacity: 0.58 }));
  popFrame.position.set(-3.1, 1.95, d / 2 - 5.5);
  g.add(popFrame);
  const popRoof = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.24, 1.15), new THREE.MeshStandardMaterial({ color: '#b91c1c', roughness: 0.35 }));
  popRoof.position.set(-3.1, 2.75, d / 2 - 5.5);
  g.add(popRoof);
  const popMound = new THREE.Mesh(new THREE.SphereGeometry(0.55, 12, 8), new THREE.MeshStandardMaterial({ color: '#fef08a', roughness: 0.9 }));
  popMound.scale.set(1.2, 0.48, 0.8);
  popMound.position.set(-3.1, 1.4, d / 2 - 5.5);
  g.add(popMound);

  // Chrome soda fountain tower
  const soda = new THREE.Mesh(new THREE.BoxGeometry(1.9, 1.05, 0.82), metalMat);
  soda.position.set(3.0, 1.72, d / 2 - 5.5);
  g.add(soda);
  for (let t = 0; t < 4; t++) {
    const tap = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.22, 0.16), new THREE.MeshStandardMaterial({ color: ['#ef4444', '#0ea5e9', '#16a34a', '#eab308'][t] }));
    tap.position.set(2.4 + t * 0.4, 1.86, d / 2 - 5.02);
    g.add(tap);
  }
  // Brass queue stanchions with red velvet rope
  const brassS = new THREE.MeshStandardMaterial({ color: '#d4af37', roughness: 0.24, metalness: 0.88 });
  const ropeMat = new THREE.MeshStandardMaterial({ color: '#991b1b', roughness: 0.78 });
  [-4.2, -1.6, 1.6, 4.2].forEach((sx, si) => {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.95, 10), brassS);
    post.position.set(sx, 0.475, d / 2 - 2.6);
    g.add(post);
    const pBase = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.24, 0.06, 14), brassS);
    pBase.position.set(sx, 0.03, d / 2 - 2.6);
    g.add(pBase);
    if (si < 3) {
      const nextX = [-4.2, -1.6, 1.6, 4.2][si + 1];
      if (si !== 1) {
        const rope = new THREE.Mesh(new THREE.TorusGeometry((nextX - sx) / 2, 0.035, 8, 16, Math.PI), ropeMat);
        rope.rotation.z = Math.PI;
        rope.position.set((sx + nextX) / 2, 0.82, d / 2 - 2.6);
        rope.scale.y = 0.24;
        g.add(rope);
      }
    }
  });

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
  const armMat = new THREE.MeshStandardMaterial({ color: '#1b1c24', roughness: 0.45, metalness: 0.25 });
  const ledAmberMat = new THREE.MeshBasicMaterial({ color: '#fbbf24' });
  const bolsterMat = new THREE.MeshStandardMaterial({ color: '#991b1b', roughness: 0.72 });
  const curtainMat = new THREE.MeshStandardMaterial({ color: '#58111a', roughness: 0.88, side: THREE.DoubleSide });
  const rowLabels = ['A', 'B', 'C', 'D', 'E', 'F'];

  for (let i = 0; i < 10; i++) {
    const isLeft = i < 5;
    const row = isLeft ? i : i - 5;
    const zCenter = d / 2 - 21 - row * 22.8;
    const roomNum = i + 1;
    const assigned = playable.length > 0 ? playable[i % playable.length] : undefined;
    const audPos = new THREE.Vector3(isLeft ? -(hallHalfW + audD / 2) : hallHalfW + audD / 2, 0, zCenter);
    const audRotY = isLeft ? Math.PI / 2 : -Math.PI / 2;

    const aud = new THREE.Group();
    aud.position.copy(audPos);
    aud.rotation.y = audRotY;

    // Partition walls + warm recessed brass sconces!
    [-audW / 2, audW / 2].forEach((ox) => {
      const side = new THREE.Mesh(new THREE.BoxGeometry(0.45, h - 0.5, audD), audWallMat);
      side.position.set(ox, (h - 0.5) / 2, 0);
      aud.add(side);
      const sideSign = ox < 0 ? 1 : -1;
      [-5.5, 0, 5.5].forEach((sz) => {
        const sconce = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.55, 8, 1, true), new THREE.MeshBasicMaterial({ color: '#fde68a', transparent: true, opacity: 0.55, side: THREE.DoubleSide }));
        sconce.position.set(ox + sideSign * 0.34, 4.4, sz);
        sconce.rotation.x = Math.PI;
        aud.add(sconce);
      });
    });
    // Front wall facing hallway with wide OPEN DOUBLE-DOOR PORTAL
    [-audW / 2 + 4.0, audW / 2 - 4.0].forEach((ox) => {
      const fPanel = new THREE.Mesh(new THREE.BoxGeometry(8.0, h - 0.5, 0.5), velvetMat);
      fPanel.position.set(ox, (h - 0.5) / 2, audD / 2);
      aud.add(fPanel);
    });
    [-2.8, 2.8].forEach((dx) => {
      const door = new THREE.Mesh(new THREE.BoxGeometry(0.14, 3.8, 1.8), doorWoodMat);
      door.position.set(dx, 1.9, audD / 2 - 0.9);
      aud.add(door);
    });

    const marqueeTex = createTheaterMarqueeTexture(roomNum, assigned ? assigned.name.replace(/\.[^.]+$/, '') : `Auditorium ${roomNum}`, store.accentColor);
    const marquee = new THREE.Mesh(new THREE.BoxGeometry(8.0, 2.0, 0.3), new THREE.MeshBasicMaterial({ map: marqueeTex }));
    marquee.position.set(0, 5.2, audD / 2 + 0.35);
    aud.add(marquee);

    // Helper converting auditorium-local coords -> world coords for sittable seats!
    const localToWorld = (lx: number, ly: number, lz: number) =>
      new THREE.Vector3(lx, ly, lz)
        .applyAxisAngle(new THREE.Vector3(0, 1, 0), audRotY)
        .add(audPos)
        .applyAxisAngle(new THREE.Vector3(0, 1, 0), store.rotationY)
        .add(new THREE.Vector3(...store.position));

    // 6 STEEPLY TIERED STADIUM ROWS × 10 PLUSH CINEMA RECLINERS (+ SITTABLE ROW SEATS!)
    for (let sRow = 0; sRow < 6; sRow++) {
      const riserH = 0.26 + sRow * 0.44;
      const rz = -1.2 + sRow * 1.98;
      [-1.05, 1.05].forEach((lx) => {
        const led = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.06, 0.14), ledAmberMat);
        led.position.set(lx, riserH + 0.04, rz - 0.85);
        aud.add(led);
      });

      [-5.6, 5.6].forEach((sideX, sIdx) => {
        const riser = new THREE.Mesh(new THREE.BoxGeometry(8.6, riserH, 1.88), riserMat);
        riser.position.set(sideX, riserH / 2, rz);
        aud.add(riser);
        for (let sc = 0; sc < 5; sc++) {
          const sx = sideX - 3.2 + sc * 1.6;
          const ped = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.3, 0.38), armMat);
          ped.position.set(sx, riserH + 0.15, rz);
          aud.add(ped);
          const cushion = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.2, 0.74), seatMat);
          cushion.position.set(sx, riserH + 0.4, rz - 0.02);
          aud.add(cushion);
          const back = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.92, 0.22), seatMat);
          back.position.set(sx, riserH + 0.86, rz + 0.3);
          back.rotation.x = 0.14;
          aud.add(back);
          const head = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.78, 10), bolsterMat);
          head.rotation.z = Math.PI / 2;
          head.position.set(sx, riserH + 1.24, rz + 0.32);
          aud.add(head);
          [-0.48, 0.48].forEach((ax) => {
            const arm = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.14, 0.62), armMat);
            arm.position.set(sx + ax, riserH + 0.56, rz - 0.04);
            aud.add(arm);
          });
          const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.04, 10), new THREE.MeshBasicMaterial({ color: '#09090b' }));
          cup.position.set(sx + 0.48, riserH + 0.64, rz - 0.22);
          aud.add(cup);

          // Register every aisle-adjacent & middle seat as interactive & SITTABLE!
          if ((sIdx === 0 && sc === 4) || (sIdx === 1 && sc === 0)) {
            const seatId = `${store.id}_r${roomNum}_row${rowLabels[sRow]}_s${sIdx}`;
            const seatWorld = localToWorld(sx, riserH + 0.02, rz - 0.05);
            const standWorld = localToWorld(sIdx === 0 ? -0.8 : 0.8, 0, rz - 0.05);
            const facingYaw = store.rotationY + audRotY;
            seats.push({
              id: seatId,
              mediaKey: store.mediaKey!,
              storeName: store.name,
              roomIndex: i,
              rowLabel: `Row ${rowLabels[sRow]} • Seat ${sIdx === 0 ? 5 : 6}`,
              seatPos: seatWorld,
              facingYaw,
              standPos: standWorld,
            });
            interactables.push({
              position: localToWorld(sx, 0, rz - 0.05),
              radius: 2.35,
              target: {
                type: 'seat',
                seatId,
                mediaKey: store.mediaKey!,
                storeName: store.name,
                roomIndex: i,
                rowLabel: `Row ${rowLabels[sRow]}`,
                label: `Sit in ${store.name} Rm ${roomNum} (Row ${rowLabels[sRow]})`,
              },
            });
          }
        }
      });
    }

    // Soft atmospheric projector beam shining onto widescreen
    const beamGeo = new THREE.ConeGeometry(6.8, audD - 3.2, 20, 1, true);
    beamGeo.rotateX(Math.PI / 2);
    const beam = new THREE.Mesh(
      beamGeo,
      new THREE.MeshBasicMaterial({ color: '#e0f2fe', transparent: true, opacity: 0.055, side: THREE.DoubleSide, depthWrite: false })
    );
    beam.position.set(0, 6.2, -0.4);
    aud.add(beam);

    const audLight = new THREE.PointLight(store.accentColor, 1.8, 30, 1.3);
    audLight.position.set(0, h - 1.5, 0);
    aud.add(audLight);

    // GIANT 16m × 8.2m WIDESCREEN WITH PLUSH VELVET CURTAIN DRAPES!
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
    // Flanking velvet cinema curtains
    [-9.2, 9.2].forEach((cx) => {
      const drape = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.65, 9.4, 12), curtainMat);
      drape.position.set(cx, 4.9, -audD / 2 + 1.15);
      aud.add(drape);
    });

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
 * HUGE 56m × 56m 9-LEVEL UNDERGROUND ART MUSEUM (1F = 0m .. B8 = -43.2m!)
 * Includes Express Glass Elevator (press [E] on ANY floor!) + 8 sweeping flights of stairs + 216 artworks!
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
  floorZones: FloorZone[],
  galleryElevators: GalleryElevatorInfo[]
) {
  const [w, _unusedH, d] = store.size;
  const totalFloors = 9; // 1F + B1..B8 (4 MORE FLOORS ADDED!)
  const fH = GALLERY_FLOOR_H; // 5.4m per subterranean floor
  const bottomY = -(totalFloors - 1) * fH; // -43.2m (B8 floor!)
  const ceilY = 12.2; // Sits neatly below global Y=13.8m mall roof
  const totalH = ceilY - bottomY;
  const balcDepth = 9.5;
  const backInnerEdgeZ = -d / 2 + balcDepth; // -18.5
  const labels = ['1F', 'B1', 'B2', 'B3', 'B4', 'B5', 'B6', 'B7', 'B8'];

  const floorMat = new THREE.MeshStandardMaterial({ map: textures.terrazzo, roughness: 0.16, metalness: 0.12 });
  const wallMat = new THREE.MeshStandardMaterial({ map: textures.galleryWall, roughness: 0.85, side: THREE.DoubleSide });
  const goldMat = new THREE.MeshStandardMaterial({ color: '#d4af37', roughness: 0.28, metalness: 0.86 });
  const lampGlowMat = new THREE.MeshBasicMaterial({ color: '#fef9c3' });

  // Solid bottom floor slab at B8 (-43.2m)
  const bottomFloor = new THREE.Mesh(new THREE.PlaneGeometry(w, d), floorMat);
  bottomFloor.rotation.x = -Math.PI / 2;
  bottomFloor.position.y = bottomY;
  bottomFloor.receiveShadow = true;
  g.add(bottomFloor);

  // Full subterranean museum walls descending from ceiling (12.2m) down to B8 (-43.2m)
  const backWall = new THREE.Mesh(new THREE.BoxGeometry(w, totalH, 0.5), wallMat);
  backWall.position.set(0, bottomY + totalH / 2, -d / 2);
  g.add(backWall);
  [-w / 2, w / 2].forEach((sx) => {
    const side = new THREE.Mesh(new THREE.BoxGeometry(0.5, totalH, d), wallMat);
    side.position.set(sx, bottomY + totalH / 2, 0);
    g.add(side);
  });
  const subFrontH = -bottomY;
  const subFront = new THREE.Mesh(new THREE.BoxGeometry(w, subFrontH, 0.5), wallMat);
  subFront.position.set(0, bottomY + subFrontH / 2, d / 2);
  g.add(subFront);

  // Bright skylight coffer ceiling above 1F
  const roof = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshStandardMaterial({ color: '#f5f2ea', roughness: 0.8, side: THREE.DoubleSide }));
  roof.rotation.x = Math.PI / 2;
  roof.position.set(0, ceilY, 0);
  g.add(roof);
  const coffer = new THREE.Mesh(new THREE.BoxGeometry(28, 0.3, 28), new THREE.MeshBasicMaterial({ color: '#fefce8' }));
  coffer.position.set(0, ceilY - 0.25, 0);
  g.add(coffer);

  // Express Glass Gallery Elevator shaft running vertically from B8 to 1F!
  const elevX = -w / 2 + 4.4;
  const elevZ = d / 2 - 4.4;
  const elevShaft = new THREE.Mesh(new THREE.BoxGeometry(3.4, subFrontH + 3.8, 3.4), glassRailMat);
  elevShaft.position.set(elevX, bottomY + (subFrontH + 3.8) / 2, elevZ);
  g.add(elevShaft);
  const elevPanelTex = createElevatorPanelTexture(store.accentColor);
  const elevPanelMat = new THREE.MeshBasicMaterial({ map: elevPanelTex });

  const localToWorld = (lx: number, ly: number, lz: number) =>
    new THREE.Vector3(lx, ly, lz)
      .applyAxisAngle(new THREE.Vector3(0, 1, 0), store.rotationY)
      .add(new THREE.Vector3(...store.position));

  galleryElevators.push({
    id: store.id,
    storeName: store.name,
    facingYaw: store.rotationY,
    landPos: (floorIdx: number) => {
      const fy = -Math.max(0, Math.min(totalFloors - 1, floorIdx)) * fH;
      return localToWorld(elevX + 3.4, fy, elevZ);
    },
  });

  // Warm even gallery lighting on ALL 9 underground levels (1F, B1..B8)
  for (let f = 0; f < totalFloors; f++) {
    const fy = -f * fH;
    const flLight = new THREE.PointLight('#fffaf0', 3.4, 72, 1.0);
    flLight.position.set(0, fy + 4.2, 0);
    g.add(flLight);

    // Interactive Express Elevator call panel on EVERY floor!
    const callBox = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.35, 0.72), [elevPanelMat, elevPanelMat, metalMat, metalMat, metalMat, metalMat]);
    callBox.position.set(elevX + 1.9, fy + 1.45, elevZ);
    g.add(callBox);
    interactables.push({
      position: localToWorld(elevX + 3.0, fy, elevZ),
      radius: 3.4,
      target: {
        type: 'elevator',
        galleryId: store.id,
        storeName: store.name,
        currentFloor: f,
        label: `Express Lift: ${store.name} (${labels[f]} • Jump 1F–B8)`,
      },
    });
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

  const stairW = 5.4;
  const stairRunZ = 14.0;
  const stairStartZ = backInnerEdgeZ + stairRunZ; // -4.5
  const stairEndZ = backInnerEdgeZ;               // -18.5

  for (let f = 0; f < totalFloors; f++) {
    const y = -f * fH;
    const isBottom = f === totalFloors - 1;

    const fp = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 1.6), new THREE.MeshBasicMaterial({ map: createFloorPlaqueTexture(labels[f], store.accentColor) }));
    fp.position.set(0, y + 3.8, -d / 2 + 0.45);
    g.add(fp);

    if (!isBottom) {
      const backSlab = new THREE.Mesh(new THREE.BoxGeometry(w - 0.5, 0.55, balcDepth), floorMat);
      backSlab.position.set(0, y - 0.275, -d / 2 + balcDepth / 2);
      g.add(backSlab);

      const frontDepth = f === 0 ? 12.0 : 4.0;
      const frontSlab = new THREE.Mesh(new THREE.BoxGeometry(w - 0.5, 0.55, frontDepth), floorMat);
      frontSlab.position.set(0, y - 0.275, d / 2 - frontDepth / 2);
      g.add(frontSlab);
      addLocalZone(-w / 2, w / 2, d / 2 - frontDepth, d / 2 + 0.5, () => y);

      const frontRailW = w - balcDepth * 2;
      const frontEdgeZ = d / 2 - frontDepth + 0.14;
      const fRail = new THREE.Mesh(new THREE.BoxGeometry(frontRailW, 1.15, 0.1), glassRailMat);
      fRail.position.set(0, y + 0.58, frontEdgeZ);
      g.add(fRail);
      const fHand = new THREE.Mesh(new THREE.BoxGeometry(frontRailW, 0.1, 0.16), goldMat);
      fHand.position.set(0, y + 1.18, frontEdgeZ);
      g.add(fHand);

      const sideMinZ = backInnerEdgeZ;
      const sideMaxZ = d / 2 - frontDepth;
      const sideLen = sideMaxZ - sideMinZ;
      const sideCenterZ = (sideMinZ + sideMaxZ) / 2;
      const incomingSideIdx = f >= 1 ? ((f - 1) % 2 === 0 ? 1 : 0) : -1;
      const doorStartZ = -5.0;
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

      const nextY = -(f + 1) * fH;
      const useRightStair = f % 2 === 0;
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

      addLocalZone(-w / 2, w / 2, -d / 2, backInnerEdgeZ, () => y);
      addLocalZone(-w / 2, -w / 2 + balcDepth, -d / 2, d / 2, () => y);
      addLocalZone(w / 2 - balcDepth, w / 2, -d / 2, d / 2, () => y);

      const steps = 20;
      for (let s = 0; s < steps; s++) {
        const t = s / steps;
        const sy = y + (t + 0.5 / steps) * (nextY - y);
        const sz = backInnerEdgeZ + t * stairRunZ;
        const step = new THREE.Mesh(new THREE.BoxGeometry(stairW, 0.28, stairRunZ / steps + 0.16), oakMat);
        step.position.set(stairX, sy, sz);
        g.add(step);
      }
      const innerSideEdgeX = useRightStair ? w / 2 - balcDepth : -w / 2 + balcDepth;
      const stairOuterX = useRightStair ? stairX - stairW / 2 : stairX + stairW / 2;
      const landMinX = Math.min(innerSideEdgeX, stairOuterX);
      const landMaxX = Math.max(innerSideEdgeX, stairOuterX);
      const landing = new THREE.Mesh(new THREE.BoxGeometry(landMaxX - landMinX, 0.36, 4.8), floorMat);
      landing.position.set((landMinX + landMaxX) / 2, nextY - 0.18, stairStartZ + 2.0);
      g.add(landing);
      addLocalZone(landMinX - 0.5, landMaxX + 0.5, stairStartZ - 0.6, stairStartZ + 4.6, () => nextY);

      [-stairW / 2, stairW / 2].forEach((ox) => {
        const sGlass = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.1, Math.hypot(stairRunZ, y - nextY)), glassRailMat);
        sGlass.position.set(stairX + ox, (y + nextY) / 2 + 0.72, (backInnerEdgeZ + stairStartZ) / 2);
        sGlass.rotation.x = -Math.atan2(y - nextY, stairRunZ);
        g.add(sGlass);
      });

      addLocalZone(stairX - stairW / 2 - 0.3, stairX + stairW / 2 + 0.3, stairEndZ - 0.5, stairStartZ + 0.5, (_lx, lz) => {
        const t = Math.max(0, Math.min(1, (lz - backInnerEdgeZ) / stairRunZ));
        return y + t * (nextY - y);
      });
    } else {
      addLocalZone(-w / 2, w / 2, -d / 2, d / 2, () => bottomY);
    }
  }

  // Grand central marble sculpture soaring in the B8 subterranean atrium!
  const ped = new THREE.Mesh(new THREE.CylinderGeometry(3.4, 3.8, 1.5, 16), graniteMat);
  ped.position.set(0, bottomY + 0.75, 4);
  g.add(ped);
  const sculpt = new THREE.Mesh(new THREE.TorusKnotGeometry(2.2, 0.42, 84, 18), goldMat);
  sculpt.position.set(0, bottomY + 4.6, 4);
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

  // Up to 216 SHARP, ASPECT-RATIO-LOCKED artworks across 1F..B8 (24 per floor!) with brass picture lamps!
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
    // Brass museum picture lamp above frame
    const lampBar = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 1.1, 8), goldMat);
    lampBar.rotation.z = Math.PI / 2;
    lampBar.position.set(0, 1.48, 0.24);
    const lampGlow = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 0.08), lampGlowMat);
    lampGlow.rotation.x = Math.PI / 2;
    lampGlow.position.set(0, 1.44, 0.24);
    holder.add(frameMesh, matteMesh, artMesh, lampBar, lampGlow);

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
        lampBar.position.y = fh / 2 + 0.36;
        lampGlow.position.y = fh / 2 + 0.32;
      }
    });
  });

  const entWorld = localToWorld(0, 0, d / 2 + 2.0);
  interactables.push({
    position: entWorld,
    radius: 8.5,
    target: { type: 'gallery', mediaKey: store.mediaKey!, storeName: store.name, label: `View ${store.name} Underground Museum (1F–B8, ${files.length} works)` },
  });
}

/** HUGE 58m × 48m Arcade Arena with authentic sloped-side ExtrudeGeometry cabinets, custom marquees, coin doors & chrome barstools! */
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

  // Huge illuminated glass Prize Redemption Counter
  const counter = new THREE.Mesh(new THREE.BoxGeometry(8.5, 1.05, 1.5), metalMat);
  counter.position.set(0, 0.525, d / 2 - 5.2);
  g.add(counter);
  const prizeCase = new THREE.Mesh(new THREE.BoxGeometry(8.3, 0.75, 1.3), glassMat);
  prizeCase.position.set(0, 1.4, d / 2 - 5.2);
  g.add(prizeCase);
  // Colorful prizes inside display case
  ['#ef4444', '#38bdf8', '#facc15', '#c084fc', '#4ade80'].forEach((pc, pi) => {
    const prize = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.42, 0.42), new THREE.MeshStandardMaterial({ color: pc, roughness: 0.4 }));
    prize.position.set(-2.8 + pi * 1.4, 1.28, d / 2 - 5.2);
    g.add(prize);
  });
  if (store.clerkUniform) {
    const clerk = buildProceduralClerk(store.clerkUniform);
    clerk.group.position.set(0, 0, d / 2 - 6.7);
    g.add(clerk.group);
    clerks.push(clerk);
  }

  // Authentic sloped classic arcade side profile!
  const cabShape = new THREE.Shape();
  cabShape.moveTo(-0.52, 0);
  cabShape.lineTo(0.42, 0);
  cabShape.lineTo(0.42, 0.96);
  cabShape.lineTo(0.72, 1.04); // protruding joystick deck
  cabShape.lineTo(0.72, 1.2);
  cabShape.lineTo(0.32, 1.3);
  cabShape.lineTo(0.28, 2.02); // recessed CRT angle
  cabShape.lineTo(0.56, 2.18); // overhanging marquee hood
  cabShape.lineTo(0.56, 2.48);
  cabShape.lineTo(-0.28, 2.48);
  cabShape.lineTo(-0.52, 2.16);
  cabShape.closePath();
  const sideGeo = new THREE.ExtrudeGeometry(cabShape, { depth: 0.08, bevelEnabled: true, bevelThickness: 0.015, bevelSize: 0.015, bevelSegments: 2 });
  sideGeo.rotateY(Math.PI / 2);

  const cabBodyMat = new THREE.MeshStandardMaterial({ color: system === 'gba' ? '#1e293b' : '#27272a', roughness: 0.36, metalness: 0.35 });
  const trimMat = new THREE.MeshStandardMaterial({ color: store.accentColor, emissive: store.accentColor, emissiveIntensity: 0.75 });
  const stickMat = new THREE.MeshStandardMaterial({ color: '#ef4444', roughness: 0.22 });
  const coinTex = createArcadeCoinDoorTexture();
  const coinMat = new THREE.MeshBasicMaterial({ map: coinTex });
  const btnColors = ['#22c55e', '#3b82f6', '#eab308', '#ec4899'];

  const cols = 8;
  const count = Math.min(32, Math.max(16, roms.length));
  for (let i = 0; i < count; i++) {
    const row = Math.floor(i / cols);
    const col = i % cols;
    const x = -21 + col * 6.0;
    const z = 8 - row * 8.2;
    const rom = roms[i % Math.max(1, roms.length)];
    const cab = new THREE.Group();
    cab.position.set(x, 0, z);

    // Sculpted side panels + neon T-molding trim
    [-0.68, 0.6].forEach((sx) => {
      const panel = new THREE.Mesh(sideGeo, cabBodyMat);
      panel.position.set(sx, 0, 0);
      panel.castShadow = true;
      cab.add(panel);
    });
    const core = new THREE.Mesh(new THREE.BoxGeometry(1.24, 2.38, 0.88), cabBodyMat);
    core.position.set(0, 1.19, -0.06);
    cab.add(core);
    // Glowing neon top T-molding bar
    const neonTop = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.05, 0.06), trimMat);
    neonTop.position.set(0, 2.48, 0.56);
    cab.add(neonTop);
    // Custom retro glowing marquee artwork!
    const marqueeTex = createArcadeMarqueeTexture(rom ? rom.name : `${system.toUpperCase()} ${i + 1}`, system, i);
    const marquee = new THREE.Mesh(new THREE.PlaneGeometry(1.26, 0.3), new THREE.MeshBasicMaterial({ map: marqueeTex }));
    marquee.position.set(0, 2.32, 0.57);
    cab.add(marquee);
    // Textured coin door with glowing 25¢ slots!
    const coinDoor = new THREE.Mesh(new THREE.PlaneGeometry(0.68, 0.68), coinMat);
    coinDoor.position.set(0, 0.52, 0.43);
    cab.add(coinDoor);
    // Joystick & concave arcade buttons
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.16, 8), metalMat);
    shaft.position.set(-0.3, 1.28, 0.58);
    cab.add(shaft);
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.052, 12, 12), stickMat);
    ball.position.set(-0.3, 1.37, 0.58);
    cab.add(ball);
    for (let b = 0; b < 4; b++) {
      const btn = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.035, 12), new THREE.MeshStandardMaterial({ color: btnColors[b], emissive: btnColors[b], emissiveIntensity: 0.45 }));
      btn.position.set(0.08 + (b % 2) * 0.14, 1.22, 0.52 + Math.floor(b / 2) * 0.13);
      cab.add(btn);
    }

    const screenTex = createCabinetScreenTexture(rom ? rom.name : `${system.toUpperCase()} Slot ${i + 1}`, system, i);
    const screenMat = new THREE.MeshBasicMaterial({ map: screenTex });
    if (system === 'nds') {
      const topScr = new THREE.Mesh(new THREE.PlaneGeometry(1.06, 0.46), screenMat);
      topScr.position.set(0, 1.88, 0.39);
      cab.add(topScr);
      const botScr = new THREE.Mesh(new THREE.PlaneGeometry(1.06, 0.4), screenMat);
      botScr.position.set(0, 1.44, 0.41);
      botScr.rotation.x = -0.22;
      cab.add(botScr);
    } else {
      const scr = new THREE.Mesh(new THREE.PlaneGeometry(1.08, 0.72), screenMat);
      scr.position.set(0, 1.66, 0.39);
      scr.rotation.x = -0.06;
      cab.add(scr);
    }

    // Swivel vinyl & chrome arcade barstool with footrest ring
    const stoolTop = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.27, 0.1, 20), new THREE.MeshStandardMaterial({ color: '#18181b', roughness: 0.42 }));
    stoolTop.position.set(0, 0.62, 1.42);
    cab.add(stoolTop);
    const stoolTrim = new THREE.Mesh(new THREE.TorusGeometry(0.275, 0.018, 8, 20), trimMat);
    stoolTrim.rotation.x = Math.PI / 2;
    stoolTrim.position.set(0, 0.62, 1.42);
    cab.add(stoolTrim);
    const stoolLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.22, 0.6, 12), metalMat);
    stoolLeg.position.set(0, 0.3, 1.42);
    cab.add(stoolLeg);
    const footRing = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.016, 8, 18), metalMat);
    footRing.rotation.x = Math.PI / 2;
    footRing.position.set(0, 0.22, 1.42);
    cab.add(footRing);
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

/** HUGE 42m × 54m Clothing Flagships with real wire-hanger garments, folded denim tables, fitting room mirrors, mannequins & accent rugs! */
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

  // Soft velvet runner rug down the flagship aisle
  const rug = new THREE.Mesh(new THREE.PlaneGeometry(7.5, d - 14), new THREE.MeshStandardMaterial({ color: isGoth ? '#4c0519' : '#1e3a5f', roughness: 0.94 }));
  rug.rotation.x = -Math.PI / 2;
  rug.position.set(0, 0.032, 2);
  g.add(rug);

  // Shirt silhouette shape for realistic hanging garments (NOT capsules!)
  const shirtShape = new THREE.Shape();
  shirtShape.moveTo(-0.22, 0.42);
  shirtShape.lineTo(-0.42, 0.24);
  shirtShape.lineTo(-0.34, 0.14);
  shirtShape.lineTo(-0.22, 0.22);
  shirtShape.lineTo(-0.24, -0.34);
  shirtShape.lineTo(0.24, -0.34);
  shirtShape.lineTo(0.22, 0.22);
  shirtShape.lineTo(0.34, 0.14);
  shirtShape.lineTo(0.42, 0.24);
  shirtShape.lineTo(0.22, 0.42);
  shirtShape.quadraticCurveTo(0, 0.34, -0.22, 0.42);
  const shirtGeo = new THREE.ExtrudeGeometry(shirtShape, { depth: 0.06, bevelEnabled: true, bevelThickness: 0.015, bevelSize: 0.01, bevelSegments: 1 });

  const swatchColors = isGoth ? ['#1e1b22', '#8b1e2d', '#4c1d95', '#52525b'] : ['#1d4ed8', '#f8fafc', '#c9404b', '#2d6a4f'];
  for (let row = 0; row < 4; row++) {
    for (let col = -1; col <= 1; col++) {
      const rx = col * 11.5;
      const rz = -14 + row * 10;
      if (row % 2 === 1 && col === 0) {
        // Folded denim/tee wooden display table!
        const tbl = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.92, 1.8), isGoth ? new THREE.MeshStandardMaterial({ color: '#18181b', roughness: 0.4 }) : lightOakMat);
        tbl.position.set(rx, 0.46, rz);
        tbl.castShadow = true;
        g.add(tbl);
        for (let sx = -1.2; sx <= 1.2; sx += 0.8) {
          for (let st = 0; st < 4; st++) {
            const fold = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.09, 0.72), new THREE.MeshStandardMaterial({ color: swatchColors[(st + Math.round(sx + 2)) % swatchColors.length], roughness: 0.85 }));
            fold.position.set(rx + sx, 0.97 + st * 0.095, rz);
            g.add(fold);
          }
        }
      } else {
        const rack = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 4.4, 8), metalMat);
        rack.rotation.z = Math.PI / 2;
        rack.position.set(rx, 1.72, rz);
        g.add(rack);
        [-2.1, 2.1].forEach((ox) => {
          const leg = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.72, 0.72), metalMat);
          leg.position.set(rx + ox, 0.86, rz);
          g.add(leg);
        });
        for (let gIdx = 0; gIdx < 7; gIdx++) {
          const gx = rx - 1.55 + gIdx * 0.52;
          const hook = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.16, 6), metalMat);
          hook.position.set(gx, 1.64, rz);
          g.add(hook);
          const gar = new THREE.Mesh(shirtGeo, new THREE.MeshStandardMaterial({ color: swatchColors[(gIdx + row) % swatchColors.length], roughness: 0.82 }));
          gar.position.set(gx, 1.18, rz - 0.03);
          gar.rotation.y = Math.PI / 2;
          g.add(gar);
        }
        const plinth = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.08, 1.25), isGoth ? new THREE.MeshStandardMaterial({ color: '#18181b' }) : lightOakMat);
        plinth.position.set(rx, 0.05, rz);
        g.add(plinth);
      }
    }
  }

  // Illuminated full-length fitting room mirrors along back-side walls
  const mirrorMat = new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.06, metalness: 0.96 });
  [-15, 15].forEach((mx) => {
    const frame = new THREE.Mesh(new THREE.BoxGeometry(2.2, 3.2, 0.16), metalMat);
    frame.position.set(mx, 1.7, -d / 2 + 0.5);
    g.add(frame);
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 2.9), mirrorMat);
    glass.position.set(mx, 1.7, -d / 2 + 0.6);
    g.add(glass);
  });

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
