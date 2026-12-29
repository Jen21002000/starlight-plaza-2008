import * as THREE from 'three';
import { MALL_STORES } from '../data/mallLayout';
import { FOOD_MENUS } from '../data/catalog';
import type { FoodStoreId, InteractionTarget, MallConfig, StoreDefinition } from '../types';
import { type AnimatedClerk, buildProceduralClerk } from './clerkBuilder';
import {
  createBannerTexture,
  createCabinetScreenTexture,
  createMenuBoardTexture,
  createMoviePosterTexture,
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

export interface FloorZone {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  heightFn: (x: number, z: number) => number;
}

export interface BuiltMall {
  group: THREE.Group;
  clerks: AnimatedClerk[];
  interactables: InteractableZone[];
  floorZones: FloorZone[];
  fountainWater?: THREE.Mesh;
  elevatorCab?: THREE.Group;
  fountainJet?: THREE.Mesh;
  videosToDispose: HTMLVideoElement[];
}

const UPPER_Y = 6.8;
const GALLERY_UPPER_Y = 5.4;

const LOGO_PATHS: Record<string, string> = {
  taco_bell: '/logos/taco_bell.svg',
  mcdonalds: '/logos/mcdonalds.svg',
  arbys: '/logos/arbys.svg',
  subway: '/logos/subway.svg',
};

export function buildStarlightMall(textures: MallTextures, config: MallConfig, maxAnisotropy = 8): BuiltMall {
  const group = new THREE.Group();
  const clerks: AnimatedClerk[] = [];
  const interactables: InteractableZone[] = [];
  const floorZones: FloorZone[] = [];
  const videosToDispose: HTMLVideoElement[] = [];

  // ── SHARED HIGH-DEF ARCHITECTURAL MATERIALS ──
  const terrazzoMat = new THREE.MeshStandardMaterial({
    map: textures.terrazzo,
    roughness: 0.2,
    metalness: 0.08,
  });
  const fcTileMat = new THREE.MeshStandardMaterial({
    map: textures.foodcourtTile,
    roughness: 0.28,
    metalness: 0.05,
  });
  const wallMat = new THREE.MeshStandardMaterial({
    map: textures.wallPanel,
    roughness: 0.66,
    metalness: 0.06,
  });
  const travertineMat = new THREE.MeshStandardMaterial({
    map: textures.travertine,
    roughness: 0.6,
    metalness: 0.04,
  });
  const graniteMat = new THREE.MeshStandardMaterial({
    map: textures.graniteDark,
    roughness: 0.24,
    metalness: 0.16,
  });
  const ceilingMat = new THREE.MeshStandardMaterial({
    map: textures.ceilingGrid,
    roughness: 0.88,
    metalness: 0.02,
    side: THREE.DoubleSide,
  });
  const metalMat = new THREE.MeshStandardMaterial({
    map: textures.brushedMetal,
    roughness: 0.22,
    metalness: 0.86,
  });
  const chromeMat = new THREE.MeshStandardMaterial({
    color: '#e5e7eb',
    roughness: 0.14,
    metalness: 0.94,
  });
  const brassMat = new THREE.MeshStandardMaterial({
    color: '#cca34d',
    roughness: 0.26,
    metalness: 0.85,
  });
  const oakMat = new THREE.MeshStandardMaterial({
    map: textures.aeroWood,
    roughness: 0.55,
    metalness: 0.04,
  });
  const velvetMat = new THREE.MeshStandardMaterial({
    map: textures.cinemaVelvet,
    roughness: 0.92,
    metalness: 0.02,
  });
  const glassRailMat = new THREE.MeshStandardMaterial({
    color: '#d4f1ff',
    roughness: 0.08,
    metalness: 0.22,
    transparent: true,
    opacity: 0.34,
    side: THREE.DoubleSide,
  });
  const skylightGlassMat = new THREE.MeshStandardMaterial({
    color: '#e0f2fe',
    emissive: '#7dd3fc',
    emissiveIntensity: 0.52,
    roughness: 0.08,
    metalness: 0.15,
    transparent: true,
    opacity: 0.72,
    side: THREE.DoubleSide,
  });
  const lightStripMat = new THREE.MeshBasicMaterial({ color: '#fffbeb' });
  const warmGlowMat = new THREE.MeshBasicMaterial({ color: '#fef3c7' });

  // ── 1. MASSIVE MAIN TERRAZZO FLOOR (~228m × 258m) ──
  const mainFloor = new THREE.Mesh(new THREE.PlaneGeometry(236, 264), terrazzoMat);
  mainFloor.rotation.x = -Math.PI / 2;
  mainFloor.position.set(0, 0, -22);
  mainFloor.receiveShadow = true;
  group.add(mainFloor);

  // Decorative dark granite concourse runner strips & atrium compass border
  const inlays: [number, number, number, number][] = [
    // Atrium square border
    [0, -24, 58, 1.1],
    [0, 32, 58, 1.1],
    [-29, 4, 1.1, 56],
    [29, 4, 1.1, 56],
    // North-South grand runway
    [-9, -30, 0.7, 130],
    [9, -30, 0.7, 130],
    // East-West grand runway
    [0, -5, 136, 0.7],
    [0, 13, 136, 0.7],
  ];
  inlays.forEach(([x, z, w, d]) => {
    const strip = new THREE.Mesh(new THREE.PlaneGeometry(w, d), graniteMat);
    strip.rotation.x = -Math.PI / 2;
    strip.position.set(x, 0.012, z);
    group.add(strip);
  });

  // Food court terracotta diamond floor inlay
  const fcFloor = new THREE.Mesh(new THREE.PlaneGeometry(114, 44), fcTileMat);
  fcFloor.rotation.x = -Math.PI / 2;
  fcFloor.position.set(0, 0.016, -77);
  fcFloor.receiveShadow = true;
  group.add(fcFloor);

  // Grand Cineplex Lobby plush carpet
  const cineFloor = new THREE.Mesh(
    new THREE.PlaneGeometry(132, 34),
    new THREE.MeshStandardMaterial({ map: textures.theaterCarpet, roughness: 0.9 })
  );
  cineFloor.rotation.x = -Math.PI / 2;
  cineFloor.position.set(0, 0.018, -108);
  cineFloor.receiveShadow = true;
  group.add(cineFloor);

  // ── 2. EXTERIOR ENCLOSING WALLS ──
  const extWalls: [number, number, number, number, number, number][] = [
    [0, 9, -150, 236, 18, 2],
    [0, 9, 106, 236, 18, 2],
    [-114, 9, -22, 2, 18, 260],
    [114, 9, -22, 2, 18, 260],
  ];
  extWalls.forEach(([x, y, z, w, h, d]) => {
    const wMesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wallMat);
    wMesh.position.set(x, y, z);
    wMesh.receiveShadow = true;
    group.add(wMesh);
  });

  // ── 3. CENTRAL GRAND ATRIUM: 2-STORY BALCONY + BARREL-VAULT SKYLIGHT ──
  const buildBalcony = (x: number, z: number, w: number, d: number, railSide: 'east' | 'west' | 'north' | 'south') => {
    const slab = new THREE.Mesh(new THREE.BoxGeometry(w, 0.85, d), travertineMat);
    slab.position.set(x, UPPER_Y, z);
    slab.castShadow = true;
    slab.receiveShadow = true;
    group.add(slab);

    // Underside drop-tile ceiling
    const soffit = new THREE.Mesh(new THREE.PlaneGeometry(w, d), ceilingMat);
    soffit.rotation.x = Math.PI / 2;
    soffit.position.set(x, UPPER_Y - 0.44, z);
    group.add(soffit);

    // Upper floor walkway tile
    const upFloor = new THREE.Mesh(new THREE.PlaneGeometry(w, d), terrazzoMat);
    upFloor.rotation.x = -Math.PI / 2;
    upFloor.position.set(x, UPPER_Y + 0.44, z);
    group.add(upFloor);

    // Glass railing + stainless steel handrail + warm cove strip
    let rx = x, rz = z, rw = w, rd = 0.08, hrw = w, hrd = 0.14;
    if (railSide === 'east') { rx = x + w / 2 - 0.15; rw = 0.08; rd = d; hrw = 0.14; hrd = d; }
    if (railSide === 'west') { rx = x - w / 2 + 0.15; rw = 0.08; rd = d; hrw = 0.14; hrd = d; }
    if (railSide === 'north') { rz = z - d / 2 + 0.15; }
    if (railSide === 'south') { rz = z + d / 2 - 0.15; }

    const glass = new THREE.Mesh(new THREE.BoxGeometry(rw, 1.25, rd), glassRailMat);
    glass.position.set(rx, UPPER_Y + 1.05, rz);
    group.add(glass);

    const rail = new THREE.Mesh(new THREE.BoxGeometry(hrw, 0.11, hrd), metalMat);
    rail.position.set(rx, UPPER_Y + 1.72, rz);
    group.add(rail);

    const cove = new THREE.Mesh(new THREE.BoxGeometry(hrw, 0.14, hrd), warmGlowMat);
    cove.position.set(rx, UPPER_Y - 0.42, rz);
    group.add(cove);
  };

  // Wrap the grand 2-story atrium cleanly on all 4 quadrants leaving grand openings into the 4 concourses!
  buildBalcony(-34, 4, 18, 60, 'east');
  buildBalcony(34, 4, 18, 60, 'west');
  buildBalcony(-21, -30, 26, 14, 'south');
  buildBalcony(21, -30, 26, 14, 'south');
  buildBalcony(-21, 38, 26, 14, 'north');
  buildBalcony(21, 38, 26, 14, 'north');

  // Barrel-Vaulted Glass Skylight arching overhead from Y=14.2 up to Y=24.5!
  const vault = new THREE.Mesh(
    new THREE.CylinderGeometry(24, 24, 62, 24, 1, true, 0, Math.PI),
    skylightGlassMat
  );
  vault.rotation.z = Math.PI / 2;
  vault.rotation.y = Math.PI / 2;
  vault.position.set(0, 13.8, 4);
  vault.scale.set(1, 0.45, 1); // graceful elliptical arch
  group.add(vault);

  // Structural steel skylight arch ribs & hanging seasonal banners
  const bannerPalette: [string, string, string, string][] = [
    ['STARLIGHT', '2008 SEASON', '#1d4ed8', '#0ea5e9'],
    ['FASHION', 'SOUTH WING', '#881337', '#f43f5e'],
    ['CINEMA', '40 SCREENS', '#312e81', '#818cf8'],
    ['ARCADE', 'PLAY NOW', '#0c4a6e', '#38bdf8'],
  ];
  for (let i = -24; i <= 24; i += 12) {
    const rib = new THREE.Mesh(new THREE.TorusGeometry(24, 0.42, 10, 32, Math.PI), metalMat);
    rib.position.set(0, 13.8, 4 + i);
    rib.scale.set(1, 0.45, 1);
    group.add(rib);

    // Hanging decorative mall banners suspended under skylight
    if (Math.abs(i) === 12 || i === 0) {
      [-14, 14].forEach((bx, bi) => {
        const [l1, l2, ca, cb] = bannerPalette[(Math.abs(i) / 12 + bi) % bannerPalette.length];
        const bTex = createBannerTexture(l1, l2, ca, cb);
        const banner = new THREE.Mesh(
          new THREE.PlaneGeometry(2.1, 5.4),
          new THREE.MeshStandardMaterial({ map: bTex, side: THREE.DoubleSide, roughness: 0.7 })
        );
        banner.position.set(bx, 13.2, 4 + i);
        group.add(banner);
        // Thin hanging cables
        const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 5.5, 6), metalMat);
        cable.position.set(bx, 18.4, 4 + i);
        group.add(cable);
      });
    }
  }

  // Longitudinal skylight steel purlins
  [-18, -9, 0, 9, 18].forEach((px) => {
    const archY = 13.8 + Math.sqrt(Math.max(0, 24 * 24 - px * px)) * 0.45;
    const purlin = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.32, 62), metalMat);
    purlin.position.set(px, archY, 4);
    group.add(purlin);
  });

  // ── 4. GRAND ARCHITECTURAL TRAVERTINE & GRANITE COLUMNS ──
  const buildColumn = (x: number, z: number, height = 14) => {
    const base = new THREE.Mesh(new THREE.BoxGeometry(1.75, 1.3, 1.75), graniteMat);
    base.position.set(x, 0.65, z);
    base.castShadow = true;
    base.receiveShadow = true;
    group.add(base);

    const shaft = new THREE.Mesh(new THREE.BoxGeometry(1.36, height - 2.0, 1.36), travertineMat);
    shaft.position.set(x, 1.3 + (height - 2.0) / 2, z);
    shaft.castShadow = true;
    shaft.receiveShadow = true;
    group.add(shaft);

    const band = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.24, 1.52), brassMat);
    band.position.set(x, 6.8, z);
    group.add(band);

    const cap = new THREE.Mesh(new THREE.BoxGeometry(1.82, 0.55, 1.82), metalMat);
    cap.position.set(x, height - 0.3, z);
    group.add(cap);
  };

  [
    // Atrium corners & colonnade
    [-25, -23], [25, -23], [-25, -5], [25, -5], [-25, 13], [25, 13], [-25, 31], [25, 31],
    // North concourse
    [-16, -42], [16, -42], [-16, -56], [16, -56],
    // Food court rotunda colonnade
    [-36, -68], [36, -68], [-20, -68], [20, -68],
    // East / West concourses
    [-46, -12], [-46, 20], [46, -12], [46, 20],
    // South fashion court
    [-18, 50], [18, 50], [-42, 62], [42, 62],
  ].forEach(([x, z]) => buildColumn(x, z, Math.abs(x) <= 25 && z > -28 && z < 34 ? 14 : 12.2));

  // ── 5. TWO PAIRS OF REALISTIC ESCALATORS (Ground → 2nd Floor Balcony) ──
  const buildEscalator = (x: number, z: number, rotY: number) => {
    const esc = new THREE.Group();
    esc.position.set(x, 0, z);
    esc.rotation.y = rotY;
    const run = 12.2;
    const rise = UPPER_Y + 0.4;
    const len = Math.sqrt(run * run + rise * rise);
    const angle = Math.atan2(rise, run);

    // Steel truss carriage
    const body = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.72, len), metalMat);
    body.position.set(0, rise / 2 - 0.2, 0);
    body.rotation.x = -angle;
    body.castShadow = true;
    esc.add(body);

    // Stepped treads
    const steps = 22;
    for (let s = 0; s < steps; s++) {
      const t = s / steps;
      const tread = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.14, 0.44), graniteMat);
      tread.position.set(0, t * rise + 0.1, (0.5 - t) * run);
      esc.add(tread);
    }

    // Glass balustrades & black rubber handrails
    [-0.95, 0.95].forEach((ox) => {
      const glass = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.95, len), glassRailMat);
      glass.position.set(ox, rise / 2 + 0.55, 0);
      glass.rotation.x = -angle;
      esc.add(glass);

      const rail = new THREE.Mesh(
        new THREE.BoxGeometry(0.14, 0.1, len + 0.4),
        new THREE.MeshStandardMaterial({ color: '#111827', roughness: 0.45 })
      );
      rail.position.set(ox, rise / 2 + 1.05, 0);
      rail.rotation.x = -angle;
      esc.add(rail);
    });

    // Yellow safety comb plates top & bottom
    const combMat = new THREE.MeshStandardMaterial({ color: '#facc15', roughness: 0.4 });
    const botComb = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.06, 0.45), combMat);
    botComb.position.set(0, 0.04, run / 2 + 0.1);
    esc.add(botComb);
    const topComb = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.06, 0.45), combMat);
    topComb.position.set(0, rise + 0.04, -run / 2 - 0.1);
    esc.add(topComb);

    group.add(esc);
  };
  buildEscalator(-20.5, 19, 0);
  buildEscalator(20.5, -10, Math.PI);

  // ── 6. PANORAMIC GLASS ELEVATOR TOWER (Animated Cab!) ──
  const elevTower = new THREE.Group();
  elevTower.position.set(22.5, 0, 20);
  [[-1.6, -1.6], [1.6, -1.6], [-1.6, 1.6], [1.6, 1.6]].forEach(([px, pz]) => {
    const col = new THREE.Mesh(new THREE.BoxGeometry(0.28, 15, 0.28), metalMat);
    col.position.set(px, 7.5, pz);
    elevTower.add(col);
  });
  const shaftGlass = new THREE.Mesh(new THREE.BoxGeometry(3.0, 14.5, 3.0), glassRailMat);
  shaftGlass.position.set(0, 7.25, 0);
  elevTower.add(shaftGlass);

  const elevatorCab = new THREE.Group();
  elevatorCab.position.set(0, 1.6, 0);
  const cabFloor = new THREE.Mesh(new THREE.BoxGeometry(2.7, 0.24, 2.7), graniteMat);
  cabFloor.position.y = -1.35;
  elevatorCab.add(cabFloor);
  const cabCeil = new THREE.Mesh(new THREE.BoxGeometry(2.7, 0.28, 2.7), brassMat);
  cabCeil.position.y = 1.45;
  elevatorCab.add(cabCeil);
  const cabLight = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.08, 2.2), warmGlowMat);
  cabLight.position.y = 1.3;
  elevatorCab.add(cabLight);
  const cabGlass = new THREE.Mesh(
    new THREE.BoxGeometry(2.55, 2.6, 2.55),
    new THREE.MeshStandardMaterial({ color: '#fef9c3', transparent: true, opacity: 0.35, roughness: 0.1, side: THREE.DoubleSide })
  );
  elevatorCab.add(cabGlass);
  elevTower.add(elevatorCab);
  group.add(elevTower);

  // ── 7. WATERTIGHT FULL-MALL CEILING & SKYLIGHT END CAPS (ZERO ROOFLESS HOLES!) ──
  // Solid drop-tile ceilings overlapping cleanly everywhere around the two vaulted skylights
  const ceilings: [number, number, number, number, number][] = [
    // Continuous outer roof collar sealing West, East, North, South completely
    [0, 12.1, -124, 240, 62],   // Full North Cineplex wing
    [0, 12.1, -43, 240, 32],    // Full North Concourse strip
    [0, 12.1, 76, 240, 68],     // Full South Fashion wing
    [-70, 12.1, 4, 96, 130],    // Full West Arcade & concourse
    [70, 12.1, 4, 96, 130],     // Full East Gallery & concourse
    // Food court flanking decks left & right of rotunda vault
    [-46, 12.1, -78, 56, 48],
    [46, 12.1, -78, 56, 48],
    // Seamless upper skylight collar slabs so zero gap shows between atrium vault and walls
    [-25, 13.8, 4, 14, 68],
    [25, 13.8, 4, 14, 68],
    [0, 13.8, -28, 66, 14],
    [0, 13.8, 36, 66, 14],
    // High watertight canopy directly backing the Atrium & Food Court vaults (sunlit sky glow!)
    [0, 24.8, 4, 52, 66],
    [0, 22.8, -76, 46, 46],
  ];
  ceilings.forEach(([x, y, z, w, d]) => {
    const isSkyBack = y > 20;
    const c = new THREE.Mesh(
      new THREE.PlaneGeometry(w, d),
      isSkyBack
        ? new THREE.MeshBasicMaterial({ color: '#bae6fd', side: THREE.DoubleSide })
        : ceilingMat
    );
    c.rotation.x = Math.PI / 2;
    c.position.set(x, y, z);
    group.add(c);
  });

  // Recessed fluorescent ceiling light troffers down every concourse
  for (let z = -120; z <= 64; z += 14) {
    if (z > -24 && z < 32) continue;
    const t = new THREE.Mesh(new THREE.BoxGeometry(6.5, 0.12, 0.65), lightStripMat);
    t.position.set(0, 12.0, z);
    group.add(t);
  }
  for (let x = -64; x <= 64; x += 14) {
    if (Math.abs(x) < 28) continue;
    const t = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.12, 6.5), lightStripMat);
    t.position.set(x, 12.0, 4);
    group.add(t);
  }

  // Skylight end-cap half-disc lunettes closing both ends of the Atrium barrel vault cleanly
  [-27, 35].forEach((vz) => {
    const lunette = new THREE.Mesh(new THREE.CircleGeometry(24, 24, 0, Math.PI), skylightGlassMat);
    lunette.position.set(0, 13.8, vz);
    lunette.scale.set(1, 0.45, 1);
    group.add(lunette);
  });

  // Food court vaulted skylight panel + end caps
  const fcVault = new THREE.Mesh(new THREE.CylinderGeometry(20, 20, 44, 24, 1, true, 0, Math.PI), skylightGlassMat);
  fcVault.rotation.z = Math.PI / 2;
  fcVault.rotation.y = Math.PI / 2;
  fcVault.position.set(0, 12.2, -76);
  fcVault.scale.set(1, 0.46, 1);
  group.add(fcVault);
  [-98, -54].forEach((vz) => {
    const fcCap = new THREE.Mesh(new THREE.CircleGeometry(20, 20, 0, Math.PI), skylightGlassMat);
    fcCap.position.set(0, 12.2, vz);
    fcCap.scale.set(1, 0.46, 1);
    group.add(fcCap);
  });

  // ── 8. GRAND CENTRAL TIERED FOUNTAIN ──
  const fGroup = new THREE.Group();
  fGroup.position.set(0, 0, 6);
  const fBasin = new THREE.Mesh(new THREE.CylinderGeometry(6.2, 6.6, 0.85, 48), graniteMat);
  fBasin.position.y = 0.425;
  fBasin.receiveShadow = true;
  fBasin.castShadow = true;
  fGroup.add(fBasin);
  const fRim = new THREE.Mesh(new THREE.TorusGeometry(6.0, 0.24, 14, 48), brassMat);
  fRim.rotation.x = Math.PI / 2;
  fRim.position.y = 0.86;
  fGroup.add(fRim);
  const fountainWater = new THREE.Mesh(
    new THREE.CylinderGeometry(5.8, 5.8, 0.14, 48),
    new THREE.MeshStandardMaterial({
      color: '#38bdf8',
      emissive: '#0284c7',
      emissiveIntensity: 0.38,
      roughness: 0.05,
      metalness: 0.42,
      transparent: true,
      opacity: 0.88,
    })
  );
  fountainWater.position.y = 0.72;
  fGroup.add(fountainWater);

  const bowl1 = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 1.4, 1.25, 28), graniteMat);
  bowl1.position.y = 1.35;
  fGroup.add(bowl1);
  const bowl2 = new THREE.Mesh(new THREE.CylinderGeometry(1.3, 0.65, 1.4, 24), brassMat);
  bowl2.position.y = 2.6;
  fGroup.add(bowl2);
  const fountainJet = new THREE.Mesh(
    new THREE.ConeGeometry(0.36, 2.3, 18),
    new THREE.MeshBasicMaterial({ color: '#e0f2fe', transparent: true, opacity: 0.72 })
  );
  fountainJet.position.y = 4.1;
  fGroup.add(fountainJet);
  group.add(fGroup);

  // ── 9. 2008 CENTER-COURT KIOSK CART (Cellphone Cases & Sunglasses) ──
  const buildKiosk = (x: number, z: number, title: string, accent: string) => {
    const k = new THREE.Group();
    k.position.set(x, 0, z);
    const base = new THREE.Mesh(new THREE.BoxGeometry(5.6, 1.0, 2.8), oakMat);
    base.position.y = 0.5;
    base.castShadow = true;
    k.add(base);
    const glassTop = new THREE.Mesh(new THREE.BoxGeometry(5.4, 0.55, 2.6), glassRailMat);
    glassTop.position.y = 1.275;
    k.add(glassTop);
    [[-2.5, -1.2], [2.5, -1.2], [-2.5, 1.2], [2.5, 1.2]].forEach(([px, pz]) => {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.8, 10), metalMat);
      pole.position.set(px, 2.2, pz);
      k.add(pole);
    });
    const signTex = createSignTexture(title, '2008 KIOSK', '#0f172a', accent);
    const canopy = new THREE.Mesh(
      new THREE.BoxGeometry(5.8, 0.75, 3.0),
      new THREE.MeshStandardMaterial({ map: signTex, emissiveMap: signTex, emissive: '#ffffff', emissiveIntensity: 0.4 })
    );
    canopy.position.y = 3.65;
    k.add(canopy);
    group.add(k);
  };
  buildKiosk(-12, -13, 'WIRELESS ZONE', '#0284c7');
  buildKiosk(12, -13, 'SHADE SHACK', '#d97706');

  // ── 10. EMPTY RECESSED GLASS STOREFRONT BAYS (Ground + 2nd Floor!) ──
  const buildEmptyBay = (x: number, y: number, z: number, rotY: number, w = 11, h = 5.4, d = 1.6, label = 'FOR LEASE') => {
    const bay = new THREE.Group();
    bay.position.set(x, y, z);
    bay.rotation.y = rotY;

    // Dark recessed interior alcove
    const back = new THREE.Mesh(
      new THREE.BoxGeometry(w, h, d),
      new THREE.MeshStandardMaterial({ color: '#1b1f27', roughness: 0.85 })
    );
    back.position.set(0, h / 2, -d / 2);
    bay.add(back);

    // Corrugated steel shutter / coming soon graphic
    const tex = createOpeningSoonTexture(label, true);
    const shutter = new THREE.Mesh(
      new THREE.PlaneGeometry(w * 0.88, h * 0.72),
      new THREE.MeshStandardMaterial({ map: tex, roughness: 0.55, metalness: 0.45 })
    );
    shutter.position.set(0, h * 0.39, 0.05);
    bay.add(shutter);

    // Brushed aluminum storefront mullions & bulkhead header
    const header = new THREE.Mesh(new THREE.BoxGeometry(w, 1.0, 0.45), travertineMat);
    header.position.set(0, h - 0.5, 0.22);
    bay.add(header);
    [-w / 2 + 0.15, w / 2 - 0.15].forEach((mx) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.28, h, 0.35), metalMat);
      m.position.set(mx, h / 2, 0.2);
      bay.add(m);
    });
    group.add(bay);
  };

  // Ground-floor empty retail bays flanking North, West, East, and South concourses
  [-42, -52].forEach((z) => {
    buildEmptyBay(-17.5, 0, z, Math.PI / 2, 9.5, 5.8, 1.5);
    buildEmptyBay(17.5, 0, z, -Math.PI / 2, 9.5, 5.8, 1.5);
  });
  [-44, -56].forEach((x) => {
    buildEmptyBay(x, 0, -14, 0, 11, 5.8, 1.5);
    buildEmptyBay(x, 0, 22, Math.PI, 11, 5.8, 1.5);
  });
  [44, 56].forEach((x) => {
    buildEmptyBay(x, 0, -14, 0, 11, 5.8, 1.5);
    buildEmptyBay(x, 0, 22, Math.PI, 11, 5.8, 1.5);
  });
  [48, 59].forEach((z) => {
    buildEmptyBay(-22, 0, z, Math.PI / 2, 10, 5.8, 1.5);
    buildEmptyBay(22, 0, z, -Math.PI / 2, 10, 5.8, 1.5);
  });

  // 2ND-FLOOR EMPTY STOREFRONTS wrapping the atrium balcony (makes looking UP feel massive & real!)
  [-12, 4, 20].forEach((z) => {
    buildEmptyBay(-41, UPPER_Y + 0.42, z, Math.PI / 2, 13, 5.6, 1.2);
    buildEmptyBay(41, UPPER_Y + 0.42, z, -Math.PI / 2, 13, 5.6, 1.2);
  });
  [-21, 21].forEach((x) => {
    buildEmptyBay(x, UPPER_Y + 0.42, -36, 0, 14, 5.6, 1.2);
    buildEmptyBay(x, UPPER_Y + 0.42, 44, Math.PI, 14, 5.6, 1.2);
  });

  // ── 11. BENCHES, PLANTERS, PALMS & TRASH CANS ──
  const buildPalm = (x: number, z: number, height = 4.6) => {
    const planter = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 1.38, 0.9, 20), graniteMat);
    planter.position.set(x, 0.45, z);
    planter.castShadow = true;
    planter.receiveShadow = true;
    group.add(planter);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(1.56, 0.09, 10, 28), oakMat);
    rim.rotation.x = Math.PI / 2;
    rim.position.set(x, 0.9, z);
    group.add(rim);
    const soil = new THREE.Mesh(new THREE.CylinderGeometry(1.44, 1.44, 0.1, 18), new THREE.MeshStandardMaterial({ color: '#3b2b1e', roughness: 0.95 }));
    soil.position.set(x, 0.86, z);
    group.add(soil);
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.24, height, 10), new THREE.MeshStandardMaterial({ color: '#6b4c35', roughness: 0.92 }));
    trunk.position.set(x, 0.8 + height / 2, z);
    trunk.castShadow = true;
    group.add(trunk);
    const frondMat = new THREE.MeshStandardMaterial({ color: '#2b6d3c', roughness: 0.62, side: THREE.DoubleSide });
    for (let i = 0; i < 9; i++) {
      const ang = (i / 9) * Math.PI * 2;
      const frond = new THREE.Mesh(new THREE.ConeGeometry(0.55, 2.95, 5), frondMat);
      frond.position.set(x + Math.cos(ang) * 1.05, 0.8 + height, z + Math.sin(ang) * 1.05);
      frond.rotation.z = -Math.cos(ang) * 1.15;
      frond.rotation.x = Math.sin(ang) * 1.15;
      frond.scale.set(0.35, 1, 1);
      group.add(frond);
    }
  };
  [
    [-12, 2], [12, 2], [-12, 16], [12, 16],
    [-34, 4], [34, 4],
    [-14, -64], [14, -64], [-40, -64], [40, -64],
    [-12, 46], [12, 46],
  ].forEach(([x, z]) => buildPalm(x, z, 4.4 + ((Math.abs(x + z) % 3) * 0.45)));

  // Wooden benches
  [
    [-9.5, 6, Math.PI / 2], [9.5, 6, -Math.PI / 2],
    [0, 17, 0], [-14, 24, 0], [14, 24, 0],
    [-54, 4, Math.PI / 2], [54, 4, -Math.PI / 2],
  ].forEach(([x, z, ry]) => {
    const b = new THREE.Group();
    b.position.set(x, 0, z);
    b.rotation.y = ry;
    const seat = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.14, 0.72), oakMat);
    seat.position.y = 0.48;
    seat.castShadow = true;
    b.add(seat);
    [-1.1, 0, 1.1].forEach((ox) => {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.46, 0.62), metalMat);
      leg.position.set(ox, 0.23, 0);
      b.add(leg);
    });
    group.add(b);
  });

  // ── 12. UPGRADED 2008 FOOD COURT FURNITURE (Sculpted Chrome & Wood Tables/Chairs + Booths!) ──
  const tableTopMat = new THREE.MeshStandardMaterial({ color: '#f3ede0', roughness: 0.22, metalness: 0.04 });
  const woodSeatMat = new THREE.MeshStandardMaterial({ color: '#9c5a2d', roughness: 0.42, metalness: 0.05 });
  const boothVinylMat = new THREE.MeshStandardMaterial({ color: '#7c2d12', roughness: 0.38, metalness: 0.08 });
  const trayRedMat = new THREE.MeshStandardMaterial({ color: '#b91c1c', roughness: 0.45 });

  const buildDiningSet = (tx: number, tz: number, hasProps: boolean) => {
    const set = new THREE.Group();
    set.position.set(tx, 0, tz);

    // Sculpted table: cross pedestal foot + chrome column + wood-banded rounded top
    const footA = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.05, 0.14), graniteMat);
    footA.position.y = 0.025;
    set.add(footA);
    const footB = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.05, 0.95), graniteMat);
    footB.position.y = 0.025;
    set.add(footB);
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.065, 0.74, 14), chromeMat);
    col.position.y = 0.4;
    set.add(col);
    const edgeRim = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.1, 0.065, 28), woodSeatMat);
    edgeRim.position.y = 0.76;
    edgeRim.castShadow = true;
    set.add(edgeRim);
    const top = new THREE.Mesh(new THREE.CylinderGeometry(1.04, 1.04, 0.072, 28), tableTopMat);
    top.position.y = 0.765;
    top.receiveShadow = true;
    set.add(top);

    // Tabletop napkin dispenser & red food court tray
    const napkin = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.16, 0.1), chromeMat);
    napkin.position.set(0, 0.88, 0);
    set.add(napkin);
    if (hasProps) {
      const tray = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.025, 0.3), trayRedMat);
      tray.position.set(0.35, 0.81, 0.25);
      tray.rotation.y = 0.4;
      set.add(tray);
      const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.032, 0.14, 10), new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.4 }));
      cup.position.set(0.42, 0.88, 0.2);
      set.add(cup);
    }

    // 4 sculpted 2008 chrome-and-wood contoured chairs
    for (let c = 0; c < 4; c++) {
      const ang = (c / 4) * Math.PI * 2 + 0.45;
      const chair = new THREE.Group();
      chair.position.set(Math.cos(ang) * 1.46, 0, Math.sin(ang) * 1.46);
      chair.lookAt(0, 0, 0);

      // 4 tubular chrome legs
      [[-0.19, -0.18], [0.19, -0.18], [-0.19, 0.18], [0.19, 0.18]].forEach(([lx, lz]) => {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.015, 0.45, 8), chromeMat);
        leg.position.set(lx, 0.225, lz);
        chair.add(leg);
      });
      // Contoured wood seat pan with beveled front edge
      const seat = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.045, 0.44), woodSeatMat);
      seat.position.set(0, 0.46, 0);
      seat.castShadow = true;
      chair.add(seat);
      const cushion = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.03, 0.36), boothVinylMat);
      cushion.position.set(0, 0.49, 0);
      chair.add(cushion);

      // Twin chrome backrest uprights + curved wooden lumbar panel
      [-0.18, 0.18].forEach((bx) => {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.44, 8), chromeMat);
        post.position.set(bx, 0.67, -0.19);
        post.rotation.x = -0.14;
        chair.add(post);
      });
      const back = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.22, 0.04), woodSeatMat);
      back.position.set(0, 0.78, -0.22);
      back.rotation.x = -0.14;
      back.castShadow = true;
      chair.add(back);

      set.add(chair);
    }

    group.add(set);
  };

  for (let row = 0; row < 4; row++) {
    for (let col = -3; col <= 3; col++) {
      if (col === 0 && row % 2 === 0) continue; // wide clear promenade to Cineplex
      buildDiningSet(col * 7.6, -62 - row * 6.2, (row + col) % 2 === 0);
    }
  }

  // Padded vinyl diner booths flanking East & West edges of Food Court
  [-36, 36].forEach((bx) => {
    [-66, -74].forEach((bz) => {
      const booth = new THREE.Group();
      booth.position.set(bx, 0, bz);
      [-1.1, 1.1].forEach((oz) => {
        const seat = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.46, 0.65), boothVinylMat);
        seat.position.set(0, 0.23, oz);
        booth.add(seat);
        const back = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.96, 0.18), boothVinylMat);
        back.position.set(0, 0.72, oz + (oz > 0 ? 0.26 : -0.26));
        booth.add(back);
      });
      const tbl = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.07, 0.96), tableTopMat);
      tbl.position.set(0, 0.78, 0);
      booth.add(tbl);
      const tCol = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 0.78, 10), chromeMat);
      tCol.position.set(0, 0.39, 0);
      booth.add(tCol);
      group.add(booth);
    });
  });

  // Food court tray return / trash islands
  [[-24, -73], [24, -73]].forEach(([x, z]) => {
    const tr = new THREE.Mesh(new THREE.BoxGeometry(2.4, 1.15, 0.9), graniteMat);
    tr.position.set(x, 0.575, z);
    group.add(tr);
  });

  // ── 13. CINEPLEX GRAND ARCHWAY, MOVIE POSTERS & VELVET DRAPERY ──
  const cineSignTex = createSignTexture('STARLIGHT CINEPLEX', '40 SCREENS • 4 MULTIPLEX WINGS', '#1f0b18', '#9f1239', '#fde68a');
  const cineHeader = new THREE.Mesh(
    new THREE.BoxGeometry(18, 2.4, 0.6),
    new THREE.MeshStandardMaterial({ map: cineSignTex, emissiveMap: cineSignTex, emissive: '#ffffff', emissiveIntensity: 0.65 })
  );
  cineHeader.position.set(0, 7.6, -93);
  group.add(cineHeader);

  // Crimson velvet wall curtains flanking Cineplex promenade
  [-58, 58].forEach((x) => {
    const drape = new THREE.Mesh(new THREE.PlaneGeometry(34, 12), velvetMat);
    drape.position.set(x, 6, -110);
    drape.rotation.y = x < 0 ? Math.PI / 2 : -Math.PI / 2;
    group.add(drape);
  });

  // Glowing movie poster lightboxes in Cineplex Lobby
  const posters: [string, string, string, string][] = [
    ['NEON DRIVE', 'SUMMER 2008', '#0c4a6e', '#0284c7'],
    ['LAST SIGNAL', 'IN THEATERS NOW', '#450a0a', '#b91c1c'],
    ['STARLIGHT', '40-SCREEN EVENT', '#312e81', '#7c3aed'],
    ['DRIFT 08', 'FAST. LOUD. LIVE.', '#14532d', '#16a34a'],
  ];
  [-30, -10, 10, 30].forEach((px, i) => {
    const [t, tag, a, b] = posters[i % posters.length];
    const pTex = createMoviePosterTexture(t, tag, a, b);
    const frame = new THREE.Mesh(new THREE.BoxGeometry(2.6, 3.8, 0.22), metalMat);
    frame.position.set(px, 2.9, -101.5);
    group.add(frame);
    const face = new THREE.Mesh(
      new THREE.PlaneGeometry(2.3, 3.45),
      new THREE.MeshBasicMaterial({ map: pTex })
    );
    face.position.set(px, 2.9, -101.36);
    group.add(face);
  });

  // ── 14. GRAND WING DIRECTIONAL PYLONS ──
  const dirTex = createSignTexture(
    'STARLIGHT PLAZA • 2008',
    'NORTH: FOOD & CINEPLEX • EAST: GALLARIES • WEST: ARCADES • SOUTH: FASHION',
    '#0f172a',
    '#1e293b',
    '#fde047'
  );
  const dirSign = new THREE.Mesh(
    new THREE.BoxGeometry(9.6, 2.2, 0.34),
    new THREE.MeshStandardMaterial({ map: dirTex, emissiveMap: dirTex, emissive: '#ffffff', emissiveIntensity: 0.45 })
  );
  dirSign.position.set(0, 3.7, 23);
  group.add(dirSign);
  const dirPole = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.28, 3.7, 12), metalMat);
  dirPole.position.set(0, 1.85, 23);
  group.add(dirPole);

  // ── 15. BUILD ALL STORES, THEATERS, GALLERIES, ARCADES & RESTAURANTS ──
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
      new THREE.BoxGeometry(store.size[0] + 0.6, 2.5, 1.0),
      new THREE.MeshStandardMaterial({ color: store.brandPrimary, roughness: 0.44, metalness: 0.16 })
    );
    fascia.position.set(0, store.size[1] - 1.2, store.size[2] / 2 + 0.05);
    storeGroup.add(fascia);

    const logoUrl = store.kind === 'food' ? LOGO_PATHS[store.id] : undefined;
    if (logoUrl) {
      const logoLoader = new THREE.TextureLoader();
      const logoMat = new THREE.MeshBasicMaterial({ color: '#ffffff' });
      const signBox = new THREE.Mesh(new THREE.BoxGeometry(store.size[0] * 0.9, 2.35, 0.36), logoMat);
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
        new THREE.BoxGeometry(store.size[0] * 0.86, 1.85, 0.36),
        new THREE.MeshStandardMaterial({ map: signTex, emissiveMap: signTex, emissive: '#ffffff', emissiveIntensity: 0.62, roughness: 0.18 })
      );
      signBox.position.set(0, store.size[1] - 1.15, store.size[2] / 2 + 0.56);
      storeGroup.add(signBox);
    }

    if (store.kind === 'lease') {
      buildLeaseBay(store, storeGroup, metalMat);
    } else if (store.kind === 'food') {
      buildFoodStall(store, storeGroup, clerks, interactables, metalMat, graniteMat, glassRailMat);
    } else if (!hasMedia) {
      buildShutteredStore(store, storeGroup, interactables, wallMat, metalMat);
    } else if (store.kind === 'theater') {
      buildTheaterInterior(store, storeGroup, textures, config, clerks, interactables, metalMat, lightStripMat, velvetMat, videosToDispose);
    } else if (store.kind === 'gallery') {
      buildGalleryInterior(store, storeGroup, textures, config, clerks, interactables, metalMat, oakMat, graniteMat, glassRailMat, maxAnisotropy, floorZones);
    } else if (store.kind === 'arcade') {
      buildArcadeInterior(store, storeGroup, textures, config, clerks, interactables, metalMat, lightStripMat);
    } else if (store.kind === 'clothing') {
      buildClothingInterior(store, storeGroup, textures, clerks, interactables, metalMat, glassRailMat, oakMat);
    }

    const entranceLight = new THREE.PointLight(hasMedia ? store.accentColor : '#facc15', store.kind === 'food' ? 2.4 : 3.0, 34, 1.25);
    entranceLight.position.set(0, store.size[1] - 2.6, store.size[2] / 2 + 2.8);
    storeGroup.add(entranceLight);

    if (clerks.length > 0) clerks[clerks.length - 1].phase = idx * 1.1;
    group.add(storeGroup);
  });

  return { group, clerks, interactables, floorZones, fountainWater, elevatorCab, fountainJet, videosToDispose };
}

function buildGlassStorefront(w: number, h: number, d: number, g: THREE.Group, metalMat: THREE.Material, glassMat: THREE.Material) {
  [-w * 0.34, w * 0.34].forEach((x) => {
    const pane = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.3, h - 2.5), glassMat);
    pane.position.set(x, (h - 2.5) / 2, d / 2 + 0.04);
    g.add(pane);
    [-w * 0.15, w * 0.15].forEach((mo) => {
      const mullion = new THREE.Mesh(new THREE.BoxGeometry(0.16, h - 2.4, 0.22), metalMat);
      mullion.position.set(x + mo, (h - 2.4) / 2, d / 2 + 0.06);
      g.add(mullion);
    });
    const kick = new THREE.Mesh(new THREE.BoxGeometry(w * 0.32, 0.45, 0.28), metalMat);
    kick.position.set(x, 0.225, d / 2 + 0.05);
    g.add(kick);
  });
}

function buildShutteredStore(store: StoreDefinition, g: THREE.Group, interactables: InteractableZone[], wallMat: THREE.Material, metalMat: THREE.Material) {
  const [w, h, d] = store.size;
  const shell = new THREE.Mesh(new THREE.BoxGeometry(w, h - 2.3, d), wallMat);
  shell.position.set(0, (h - 2.3) / 2, 0);
  g.add(shell);

  const shutterTex = createOpeningSoonTexture(store.name);
  const shutter = new THREE.Mesh(
    new THREE.PlaneGeometry(w * 0.84, h * 0.66),
    new THREE.MeshStandardMaterial({ map: shutterTex, emissiveMap: shutterTex, emissive: '#ffffff', emissiveIntensity: 0.25, roughness: 0.52, metalness: 0.42 })
  );
  shutter.position.set(0, h * 0.35, d / 2 + 0.1);
  g.add(shutter);

  const trim = new THREE.Mesh(new THREE.BoxGeometry(w * 0.88, 0.35, 0.44), metalMat);
  trim.position.set(0, h * 0.69, d / 2 + 0.08);
  g.add(trim);

  const worldPos = new THREE.Vector3(0, 0, d / 2 + 2.8).applyAxisAngle(new THREE.Vector3(0, 1, 0), store.rotationY).add(new THREE.Vector3(...store.position));
  interactables.push({
    position: worldPos,
    radius: 6.2,
    target: { type: 'closed', storeName: store.name, label: `${store.name} — Opening Soon` },
  });
}

function buildLeaseBay(store: StoreDefinition, g: THREE.Group, metalMat: THREE.Material) {
  const [w, h, d] = store.size;
  const bay = new THREE.Mesh(new THREE.BoxGeometry(w, h - 2.2, d), new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.82 }));
  bay.position.set(0, (h - 2.2) / 2, 0);
  g.add(bay);
  const tex = createOpeningSoonTexture(store.name, true);
  const panel = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.84, h * 0.56), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.5 }));
  panel.position.set(0, h * 0.38, d / 2 + 0.1);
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
  graniteMat: THREE.Material,
  glassMat: THREE.Material
) {
  const [w, h, d] = store.size;
  const menu = FOOD_MENUS[store.id as FoodStoreId];

  const back = new THREE.Mesh(new THREE.BoxGeometry(w, h - 2.2, 0.5), new THREE.MeshStandardMaterial({ color: store.brandPrimary, roughness: 0.55 }));
  back.position.set(0, (h - 2.2) / 2, -d / 2 + 0.25);
  g.add(back);

  [-w / 2 + 0.25, w / 2 - 0.25].forEach((x) => {
    const side = new THREE.Mesh(new THREE.BoxGeometry(0.5, h - 2.2, d), graniteMat);
    side.position.set(x, (h - 2.2) / 2, 0);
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
    new THREE.PlaneGeometry(w * 0.88, 2.35),
    new THREE.MeshStandardMaterial({ map: menuTex, emissiveMap: menuTex, emissive: '#ffffff', emissiveIntensity: 0.62 })
  );
  board.position.set(0, 2.85, -d / 2 + 0.62);
  g.add(board);

  // Ordering counter with granite top, accent stripe & glass sneeze guard
  const counterBase = new THREE.Mesh(new THREE.BoxGeometry(w - 0.6, 1.0, 1.25), new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.32 }));
  counterBase.position.set(0, 0.5, d / 2 - 0.75);
  g.add(counterBase);
  const counterTop = new THREE.Mesh(new THREE.BoxGeometry(w - 0.45, 0.12, 1.44), graniteMat);
  counterTop.position.set(0, 1.04, d / 2 - 0.75);
  g.add(counterTop);
  const sneeze = new THREE.Mesh(new THREE.BoxGeometry(w * 0.55, 0.48, 0.06), glassMat);
  sneeze.position.set(0, 1.35, d / 2 - 0.35);
  g.add(sneeze);
  const trim = new THREE.Mesh(new THREE.BoxGeometry(w - 0.52, 0.16, 1.3), new THREE.MeshStandardMaterial({ color: menu.accent, roughness: 0.3 }));
  trim.position.set(0, 0.86, d / 2 - 0.75);
  g.add(trim);

  // Cash registers
  [-2.2, 2.2].forEach((rx) => {
    const reg = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.44, 0.48), metalMat);
    reg.position.set(rx, 1.32, d / 2 - 0.75);
    g.add(reg);
  });

  if (store.clerkUniform) {
    const clerk = buildProceduralClerk(store.clerkUniform);
    clerk.group.position.set(0, 0, d / 2 - 2.1);
    g.add(clerk.group);
    clerks.push(clerk);
  }

  const worldPos = new THREE.Vector3(0, 0, d / 2 + 2.4).applyAxisAngle(new THREE.Vector3(0, 1, 0), store.rotationY).add(new THREE.Vector3(...store.position));
  interactables.push({
    position: worldPos,
    radius: 5.2,
    target: { type: 'food', storeId: store.id as FoodStoreId, label: `Order at ${store.name} (2008 Prices)` },
  });
}

function buildShellRoom(w: number, h: number, d: number, floorMat: THREE.Material, wallMat: THREE.Material, g: THREE.Group) {
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(w, d), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = 0.025;
  floor.receiveShadow = true;
  g.add(floor);
  const back = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.45), wallMat);
  back.position.set(0, h / 2, -d / 2);
  g.add(back);
  [-w / 2, w / 2].forEach((x) => {
    const side = new THREE.Mesh(new THREE.BoxGeometry(0.45, h, d), wallMat);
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
  lightStripMat: THREE.Material,
  velvetMat: THREE.Material,
  videosToDispose: HTMLVideoElement[]
) {
  const [w, h, d] = store.size;
  const floorMat = new THREE.MeshStandardMaterial({ map: textures.theaterCarpet, roughness: 0.9 });
  buildShellRoom(w, h, d, floorMat, velvetMat, g);

  const mediaFiles = store.mediaKey ? config.files[store.mediaKey] : [];
  // Respect Theater 3X > 1:20 filter when selecting in-world live screens
  const playable = store.mediaKey === 'theater3X'
    ? mediaFiles.filter((f) => f.duration === undefined || f.duration >= 80)
    : mediaFiles;

  // Grand glowing aisle strip + warm starlight ceiling sconces
  const runner = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.1, d - 6), lightStripMat);
  runner.position.set(0, h - 2.6, -1);
  g.add(runner);

  // Lobby ticket podium & elaborate Concession Stand (popcorn warmer + soda fountain + clerk)
  const concession = new THREE.Mesh(new THREE.BoxGeometry(6.8, 1.15, 1.35), new THREE.MeshStandardMaterial({ color: store.brandPrimary, roughness: 0.32 }));
  concession.position.set(0, 0.575, d / 2 - 4.2);
  g.add(concession);
  // Illuminated glass popcorn warmer case
  const popCase = new THREE.Mesh(
    new THREE.BoxGeometry(1.1, 1.1, 0.85),
    new THREE.MeshStandardMaterial({ color: '#fef08a', emissive: '#f59e0b', emissiveIntensity: 0.45, transparent: true, opacity: 0.72 })
  );
  popCase.position.set(-2.0, 1.7, d / 2 - 4.2);
  g.add(popCase);
  // Soda fountain block
  const soda = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.95, 0.75), metalMat);
  soda.position.set(2.0, 1.62, d / 2 - 4.2);
  g.add(soda);

  if (store.clerkUniform) {
    const clerk = buildProceduralClerk(store.clerkUniform);
    clerk.group.position.set(0, 0, d / 2 - 5.5);
    g.add(clerk.group);
    clerks.push(clerk);
  }

  // Shared plush cinema seat materials
  const seatMat = new THREE.MeshStandardMaterial({ color: '#7f1d1d', roughness: 0.85 });
  const riserMat = new THREE.MeshStandardMaterial({ color: '#18181f', roughness: 0.92 });
  const roomDividerMat = new THREE.MeshStandardMaterial({ color: '#12101a', roughness: 0.9 });

  // 10 ACTUAL WALK-IN SCREENING ROOMS (5 bays left, 5 bays right) with live screens & tiered velvet seats!
  const bayWidth = 7.4;
  const bayDepth = 4.5;
  for (let i = 0; i < 10; i++) {
    const isLeft = i < 5;
    const row = isLeft ? i : i - 5;
    const zCenter = 5.5 - row * 5.0;
    const xWall = isLeft ? -w / 2 : w / 2;
    const roomNum = i + 1;
    const assigned = playable.length > 0 ? playable[i % playable.length] : undefined;

    const room = new THREE.Group();
    room.position.set(isLeft ? xWall + bayWidth / 2 : xWall - bayWidth / 2, 0, zCenter);
    room.rotation.y = isLeft ? Math.PI / 2 : -Math.PI / 2;

    // Partition walls separating each screening room
    [-bayDepth / 2, bayDepth / 2].forEach((ox) => {
      const part = new THREE.Mesh(new THREE.BoxGeometry(0.18, 5.4, bayWidth), roomDividerMat);
      part.position.set(ox, 2.7, 0);
      room.add(part);
    });

    // Room number marquee above open doorway
    const doorTex = createRoomDoorTexture(
      roomNum,
      assigned ? assigned.name.replace(/\.[^.]+$/, '') : `Room ${roomNum}`,
      store.accentColor
    );
    const marquee = new THREE.Mesh(
      new THREE.PlaneGeometry(2.6, 0.85),
      new THREE.MeshBasicMaterial({ map: doorTex })
    );
    marquee.position.set(0, 4.35, bayWidth / 2 - 0.1);
    room.add(marquee);

    // Tiered stadium seating rows (3 rows × 4 plush crimson velvet seats facing the screen!)
    for (let sRow = 0; sRow < 3; sRow++) {
      const riserH = 0.22 + sRow * 0.24;
      const rz = 0.9 + sRow * 0.95;
      const riser = new THREE.Mesh(new THREE.BoxGeometry(bayDepth - 0.5, riserH, 0.9), riserMat);
      riser.position.set(0, riserH / 2, rz);
      room.add(riser);
      for (let sc = 0; sc < 4; sc++) {
        const sx = -1.25 + sc * 0.84;
        const cushion = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.14, 0.48), seatMat);
        cushion.position.set(sx, riserH + 0.34, rz);
        room.add(cushion);
        const back = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.56, 0.14), seatMat);
        back.position.set(sx, riserH + 0.62, rz + 0.2);
        room.add(back);
      }
    }

    // GIANT CINEMA SCREEN PLAYING REAL LIVE VIDEO!
    let screenMat: THREE.Material;
    if (assigned) {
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
      screenMat = new THREE.MeshBasicMaterial({ map: doorTex });
    }

    const screenFrame = new THREE.Mesh(new THREE.BoxGeometry(bayDepth - 0.45, 2.35, 0.14), metalMat);
    screenFrame.position.set(0, 2.25, -bayWidth / 2 + 0.28);
    room.add(screenFrame);
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(bayDepth - 0.68, 2.12), screenMat);
    screen.position.set(0, 2.25, -bayWidth / 2 + 0.38);
    room.add(screen);

    g.add(room);

    // Direct press [E] interaction inside/in front of each screening room for FULL AUDIO & controls
    const doorWorld = new THREE.Vector3(isLeft ? xWall + bayWidth + 0.9 : xWall - bayWidth - 0.9, 0, zCenter)
      .applyAxisAngle(new THREE.Vector3(0, 1, 0), store.rotationY)
      .add(new THREE.Vector3(...store.position));
    interactables.push({
      position: doorWorld,
      radius: 3.4,
      target: {
        type: 'theater',
        mediaKey: store.mediaKey!,
        storeName: store.name,
        roomIndex: i,
        label: `Watch in ${store.name} — Room ${roomNum}${assigned ? ` (${assigned.name.slice(0, 24)})` : ''}`,
      },
    });
  }

  const entWorld = new THREE.Vector3(0, 0, d / 2 + 1.5).applyAxisAngle(new THREE.Vector3(0, 1, 0), store.rotationY).add(new THREE.Vector3(...store.position));
  interactables.push({
    position: entWorld,
    radius: 5.5,
    target: { type: 'theater', mediaKey: store.mediaKey!, storeName: store.name, label: `Browse ${store.name} (10 Live Rooms)` },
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
  graniteMat: THREE.Material,
  glassRailMat: THREE.Material,
  maxAnisotropy: number,
  floorZones: FloorZone[]
) {
  const [w, h, d] = store.size;
  const floorMat = new THREE.MeshStandardMaterial({ map: textures.terrazzo, roughness: 0.16, metalness: 0.12 });
  const wallMat = new THREE.MeshStandardMaterial({ map: textures.galleryWall, roughness: 0.85 });
  const goldMat = new THREE.MeshStandardMaterial({ color: '#d4af37', roughness: 0.28, metalness: 0.86 });
  buildShellRoom(w, h, d, floorMat, wallMat, g);

  const files = store.mediaKey ? config.files[store.mediaKey] : [];
  const texLoader = new THREE.TextureLoader();

  // Warm multi-tier museum lighting + ceiling track spotlights
  const lowerLight = new THREE.PointLight('#fffaf0', 3.6, 56, 1.0);
  lowerLight.position.set(0, h - 2.2, 0);
  g.add(lowerLight);

  // Coffered overhead skylight glow frame
  const coffer = new THREE.Mesh(
    new THREE.BoxGeometry(16, 0.35, 16),
    new THREE.MeshBasicMaterial({ color: '#fefce8' })
  );
  coffer.position.set(0, h - 0.3, 0);
  g.add(coffer);

  // ── 2ND-FLOOR MUSEUM MEZZANINE BALCONY (Walkable via grand sweeping staircase!) ──
  const mY = GALLERY_UPPER_Y;
  const balcDepth = 7.2;
  // Back balcony
  const backSlab = new THREE.Mesh(new THREE.BoxGeometry(w - 0.4, 0.55, balcDepth), floorMat);
  backSlab.position.set(0, mY, -d / 2 + balcDepth / 2);
  g.add(backSlab);
  const backRail = new THREE.Mesh(new THREE.BoxGeometry(w - 0.8, 1.15, 0.08), glassRailMat);
  backRail.position.set(0, mY + 0.85, -d / 2 + balcDepth - 0.12);
  g.add(backRail);
  const backHand = new THREE.Mesh(new THREE.BoxGeometry(w - 0.8, 0.1, 0.14), goldMat);
  backHand.position.set(0, mY + 1.45, -d / 2 + balcDepth - 0.12);
  g.add(backHand);

  // Left & Right upper galleries
  [-w / 2 + balcDepth / 2, w / 2 - balcDepth / 2].forEach((sx, sIdx) => {
    const sideSlab = new THREE.Mesh(new THREE.BoxGeometry(balcDepth, 0.55, d - balcDepth - 4), floorMat);
    sideSlab.position.set(sx, mY, balcDepth / 2 - 2);
    g.add(sideSlab);
    const railX = sIdx === 0 ? sx + balcDepth / 2 - 0.12 : sx - balcDepth / 2 + 0.12;
    const sRail = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.15, d - balcDepth - 4), glassRailMat);
    sRail.position.set(railX, mY + 0.85, balcDepth / 2 - 2);
    g.add(sRail);
    const sHand = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.1, d - balcDepth - 4), goldMat);
    sHand.position.set(railX, mY + 1.45, balcDepth / 2 - 2);
    g.add(sHand);
  });

  // Grand architectural staircase rising along the right-front edge to the 2nd floor!
  const stairW = 4.2;
  const stairLen = 10.4;
  const stairSteps = 18;
  const stairX = 9.5;
  const stairStartZ = 8.0;
  const stairEndZ = stairStartZ - stairLen;
  for (let s = 0; s < stairSteps; s++) {
    const t = s / stairSteps;
    const stepH = (t + 1 / stairSteps) * (mY + 0.25);
    const step = new THREE.Mesh(new THREE.BoxGeometry(stairW, 0.28, stairLen / stairSteps + 0.08), oakMat);
    step.position.set(stairX, stepH, stairStartZ - t * stairLen);
    g.add(step);
  }
  [-stairW / 2, stairW / 2].forEach((ox) => {
    const sGlass = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.0, Math.hypot(stairLen, mY)), glassRailMat);
    sGlass.position.set(stairX + ox, mY / 2 + 0.7, (stairStartZ + stairEndZ) / 2);
    sGlass.rotation.x = Math.atan2(mY, stairLen);
    g.add(sGlass);
  });

  // Helper to convert local gallery XZ bounds into world-space FloorZones
  const addLocalZone = (lx0: number, lx1: number, lz0: number, lz1: number, hFn: (lx: number, lz: number) => number) => {
    const rot = store.rotationY;
    const cos = Math.cos(rot);
    const sin = Math.sin(rot);
    const sx = store.position[0];
    const sz = store.position[2];
    const corners = [
      [lx0, lz0], [lx1, lz0], [lx0, lz1], [lx1, lz1],
    ].map(([lx, lz]) => [sx + lx * cos + lz * sin, sz - lx * sin + lz * cos]);
    const minX = Math.min(...corners.map((c) => c[0]));
    const maxX = Math.max(...corners.map((c) => c[0]));
    const minZ = Math.min(...corners.map((c) => c[1]));
    const maxZ = Math.max(...corners.map((c) => c[1]));
    floorZones.push({
      minX,
      maxX,
      minZ,
      maxZ,
      heightFn: (wx, wz) => {
        const dx = wx - sx;
        const dz = wz - sz;
        const lx = dx * cos - dz * sin;
        const lz = dx * sin + dz * cos;
        return hFn(lx, lz);
      },
    });
  };
  // Stair ramp height zone
  addLocalZone(stairX - stairW / 2 - 0.3, stairX + stairW / 2 + 0.3, stairEndZ - 0.6, stairStartZ + 0.6, (_lx, lz) => {
    const t = Math.max(0, Math.min(1, (stairStartZ - lz) / stairLen));
    return t * (mY + 0.28);
  });
  // Back 2nd-floor balcony zone
  addLocalZone(-w / 2, w / 2, -d / 2, -d / 2 + balcDepth, () => mY + 0.28);
  // Left & Right 2nd-floor balcony zones
  addLocalZone(-w / 2, -w / 2 + balcDepth, -d / 2, d / 2 - 2, () => mY + 0.28);
  addLocalZone(w / 2 - balcDepth, w / 2, -d / 2, d / 2 - 2, () => mY + 0.28);

  // Centerpiece octagonal sculpture pedestal + modern metallic torus sculpture + velvet stanchions
  const ped = new THREE.Mesh(new THREE.CylinderGeometry(2.1, 2.35, 1.1, 8), graniteMat);
  ped.position.set(0, 0.55, 1);
  g.add(ped);
  const sculpt = new THREE.Mesh(new THREE.TorusKnotGeometry(0.95, 0.24, 64, 14), goldMat);
  sculpt.position.set(0, 2.35, 1);
  g.add(sculpt);

  // Museum center partition monoliths & viewing benches
  const divider = new THREE.Mesh(new THREE.BoxGeometry(10, 4.4, 0.55), wallMat);
  divider.position.set(-4.5, 2.2, -5.5);
  g.add(divider);
  [-8.0, 8.0].forEach((bz) => {
    const bench = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.48, 1.25), new THREE.MeshStandardMaterial({ color: '#1f2937', roughness: 0.6 }));
    bench.position.set(-3, 0.24, bz);
    g.add(bench);
  });

  // Reception desk & clerk
  const desk = new THREE.Mesh(new THREE.BoxGeometry(4.4, 1.05, 1.2), oakMat);
  desk.position.set(-10, 0.525, d / 2 - 4.2);
  g.add(desk);
  if (store.clerkUniform) {
    const clerk = buildProceduralClerk(store.clerkUniform);
    clerk.group.position.set(-10, 0, d / 2 - 5.4);
    g.add(clerk.group);
    clerks.push(clerk);
  }

  // Hang up to 42 SHARP, ASPECT-RATIO-LOCKED artworks across Ground Floor AND 2nd-Floor Mezzanine!
  const spots: { pos: [number, number, number]; rotY: number; maxW: number; maxH: number }[] = [];
  // Ground floor walls
  for (let i = 0; i < 6; i++) spots.push({ pos: [-13 + i * 5.2, 2.8, -d / 2 + 0.34], rotY: 0, maxW: 4.3, maxH: 3.4 });
  for (let i = 0; i < 6; i++) spots.push({ pos: [-w / 2 + 0.34, 2.8, -12 + i * 4.8], rotY: Math.PI / 2, maxW: 3.9, maxH: 3.3 });
  for (let i = 0; i < 6; i++) spots.push({ pos: [w / 2 - 0.34, 2.8, -12 + i * 4.8], rotY: -Math.PI / 2, maxW: 3.9, maxH: 3.3 });
  // Monolith divider (both sides)
  for (let i = 0; i < 2; i++) spots.push({ pos: [-6.8 + i * 4.6, 2.4, -5.18], rotY: 0, maxW: 3.8, maxH: 3.0 });
  for (let i = 0; i < 2; i++) spots.push({ pos: [-6.8 + i * 4.6, 2.4, -5.82], rotY: Math.PI, maxW: 3.8, maxH: 3.0 });
  // 2ND FLOOR Mezzanine Gallery walls!
  for (let i = 0; i < 6; i++) spots.push({ pos: [-13 + i * 5.2, mY + 2.85, -d / 2 + 0.34], rotY: 0, maxW: 4.3, maxH: 3.4 });
  for (let i = 0; i < 6; i++) spots.push({ pos: [-w / 2 + 0.34, mY + 2.85, -12 + i * 4.8], rotY: Math.PI / 2, maxW: 3.9, maxH: 3.3 });
  for (let i = 0; i < 6; i++) spots.push({ pos: [w / 2 - 0.34, mY + 2.85, -12 + i * 4.8], rotY: -Math.PI / 2, maxW: 3.9, maxH: 3.3 });

  const frameMat = new THREE.MeshStandardMaterial({ color: '#18181b', roughness: 0.35, metalness: 0.45 });
  const matteMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.92 });

  spots.forEach((spot, idx) => {
    if (idx >= files.length) return;
    const entry = files[idx];
    const holder = new THREE.Group();
    holder.position.set(...spot.pos);
    holder.rotation.y = spot.rotY;
    g.add(holder);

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
        let fw = spot.maxW;
        let fh = fw / aspect;
        if (fh > spot.maxH) {
          fh = spot.maxH;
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

  const plaque = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.45, 0.08), metalMat);
  plaque.position.set(0, 1.25, d / 2 - 1.5);
  g.add(plaque);

  const entWorld = new THREE.Vector3(0, 0, d / 2 + 1.5).applyAxisAngle(new THREE.Vector3(0, 1, 0), store.rotationY).add(new THREE.Vector3(...store.position));
  interactables.push({
    position: entWorld,
    radius: 7.5,
    target: { type: 'gallery', mediaKey: store.mediaKey!, storeName: store.name, label: `View ${store.name} Exhibition (${files.length} works, 2 Floors)` },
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

  for (let i = -12; i <= 12; i += 8) {
    const strip = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.1, d - 6), lightStripMat);
    strip.position.set(i, h - 2.6, -1);
    g.add(strip);
  }

  // Redemption counter & clerk
  const counter = new THREE.Mesh(new THREE.BoxGeometry(4.6, 1.05, 1.2), metalMat);
  counter.position.set(0, 0.525, d / 2 - 4.5);
  g.add(counter);
  if (store.clerkUniform) {
    const clerk = buildProceduralClerk(store.clerkUniform);
    clerk.group.position.set(0, 0, d / 2 - 5.7);
    g.add(clerk.group);
    clerks.push(clerk);
  }

  const cabBodyMat = new THREE.MeshStandardMaterial({ color: system === 'gba' ? '#1e293b' : '#27272a', roughness: 0.4, metalness: 0.35 });
  const trimMat = new THREE.MeshStandardMaterial({ color: store.accentColor, emissive: store.accentColor, emissiveIntensity: 0.65 });
  const stickMat = new THREE.MeshStandardMaterial({ color: '#ef4444', roughness: 0.25, metalness: 0.2 });
  const btnColors = ['#22c55e', '#3b82f6', '#eab308', '#ec4899'];

  const count = Math.min(28, Math.max(14, roms.length));
  const cols = 7;
  for (let i = 0; i < count; i++) {
    const row = Math.floor(i / cols);
    const col = i % cols;
    const x = -12 + col * 4.0;
    const z = 6 - row * 5.2;
    const rom = roms[i % Math.max(1, roms.length)];
    const cab = new THREE.Group();
    cab.position.set(x, 0, z);

    const base = new THREE.Mesh(new THREE.BoxGeometry(1.22, 1.04, 0.94), cabBodyMat);
    base.position.y = 0.52;
    base.castShadow = true;
    cab.add(base);
    const upper = new THREE.Mesh(new THREE.BoxGeometry(1.22, 1.16, 0.8), cabBodyMat);
    upper.position.set(0, 1.6, -0.06);
    upper.castShadow = true;
    cab.add(upper);
    const marquee = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.28, 0.24), trimMat);
    marquee.position.set(0, 2.08, 0.39);
    cab.add(marquee);
    const coinDoor = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.42, 0.04), metalMat);
    coinDoor.position.set(0, 0.48, 0.48);
    cab.add(coinDoor);
    const deck = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.14, 0.46), cabBodyMat);
    deck.position.set(0, 1.04, 0.56);
    deck.rotation.x = 0.14;
    cab.add(deck);
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.14, 8), metalMat);
    shaft.position.set(-0.28, 1.16, 0.58);
    cab.add(shaft);
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.045, 10, 10), stickMat);
    ball.position.set(-0.28, 1.24, 0.58);
    cab.add(ball);
    for (let b = 0; b < 4; b++) {
      const btn = new THREE.Mesh(
        new THREE.CylinderGeometry(0.028, 0.028, 0.03, 10),
        new THREE.MeshStandardMaterial({ color: btnColors[b], emissive: btnColors[b], emissiveIntensity: 0.35 })
      );
      btn.position.set(0.05 + (b % 2) * 0.11, 1.11, 0.51 + Math.floor(b / 2) * 0.11);
      cab.add(btn);
    }

    const screenTex = createCabinetScreenTexture(rom ? rom.name : `${system.toUpperCase()} Slot ${i + 1}`, system, i);
    const screenMat = new THREE.MeshBasicMaterial({ map: screenTex });
    if (system === 'nds') {
      const topScr = new THREE.Mesh(new THREE.PlaneGeometry(0.92, 0.48), screenMat);
      topScr.position.set(0, 1.7, 0.35);
      cab.add(topScr);
      const botScr = new THREE.Mesh(new THREE.PlaneGeometry(0.92, 0.4), screenMat);
      botScr.position.set(0, 1.25, 0.37);
      botScr.rotation.x = -0.2;
      cab.add(botScr);
    } else {
      const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.94, 0.72), screenMat);
      scr.position.set(0, 1.52, 0.35);
      cab.add(scr);
    }

    const stoolTop = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.08, 14), new THREE.MeshStandardMaterial({ color: '#18181b', roughness: 0.55 }));
    stoolTop.position.set(0, 0.58, 1.25);
    cab.add(stoolTop);
    const stoolLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.16, 0.56, 10), metalMat);
    stoolLeg.position.set(0, 0.28, 1.25);
    cab.add(stoolLeg);

    g.add(cab);

    if (roms.length > 0 && i < roms.length) {
      const cabWorld = new THREE.Vector3(x, 0, z + 1.45)
        .applyAxisAngle(new THREE.Vector3(0, 1, 0), store.rotationY)
        .add(new THREE.Vector3(...store.position));
      interactables.push({
        position: cabWorld,
        radius: 2.1,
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
    radius: 6.5,
    target: { type: 'arcade', mediaKey: store.mediaKey!, storeName: store.name, system, label: `Play at ${store.name} (${roms.length} ROMs loaded)` },
  });
}

function buildClothingInterior(
  store: StoreDefinition,
  g: THREE.Group,
  textures: MallTextures,
  clerks: AnimatedClerk[],
  interactables: InteractableZone[],
  metalMat: THREE.Material,
  glassMat: THREE.Material,
  oakMat: THREE.Material
) {
  const [w, h, d] = store.size;
  const isGoth = store.id === 'raven_thorn';
  const floorMat = new THREE.MeshStandardMaterial({
    map: isGoth ? textures.gothFloor : textures.aeroWood,
    roughness: isGoth ? 0.24 : 0.42,
    metalness: isGoth ? 0.16 : 0.04,
  });
  const wallMat = new THREE.MeshStandardMaterial({ color: isGoth ? '#15131a' : '#f1ece2', roughness: 0.68 });
  buildShellRoom(w, h, d, floorMat, wallMat, g);
  buildGlassStorefront(w, h, d, g, metalMat, glassMat);

  const shopLight = new THREE.PointLight(isGoth ? '#fda4af' : '#fff7ed', 3.0, 44, 1.15);
  shopLight.position.set(0, h - 2.6, 0);
  g.add(shopLight);

  // Coastal pergola beams for Harbor & Coast, iron rafters for Raven & Thorn
  for (let z = -d / 2 + 4; z <= d / 2 - 4; z += 5) {
    const beam = new THREE.Mesh(
      new THREE.BoxGeometry(w - 2, 0.28, 0.28),
      isGoth ? new THREE.MeshStandardMaterial({ color: '#18181b', metalness: 0.6, roughness: 0.4 }) : oakMat
    );
    beam.position.set(0, h - 2.6, z);
    g.add(beam);
  }

  const rackColor = isGoth ? '#27272a' : '#1b365d';
  const swatchColors = isGoth
    ? ['#111114', '#8b1e2d', '#4c1d95', '#3f3f46']
    : ['#1d4ed8', '#f8fafc', '#c9404b', '#2d6a4f'];

  for (let row = 0; row < 2; row++) {
    for (let col = -1; col <= 1; col++) {
      const rx = col * 8.2;
      const rz = -4 + row * 8;
      const rack = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.08, 0.08), metalMat);
      rack.position.set(rx, 1.55, rz);
      g.add(rack);
      [-1.7, 1.7].forEach((ox) => {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.55, 0.72), metalMat);
        leg.position.set(rx + ox, 0.775, rz);
        g.add(leg);
      });
      for (let gIdx = 0; gIdx < 5; gIdx++) {
        const garment = new THREE.Mesh(
          new THREE.CapsuleGeometry(0.17, 0.58, 6, 10),
          new THREE.MeshStandardMaterial({ color: swatchColors[(gIdx + row) % swatchColors.length], roughness: 0.75 })
        );
        garment.scale.set(1.0, 1.0, 0.45);
        garment.position.set(rx - 1.1 + gIdx * 0.55, 1.05, rz);
        g.add(garment);
      }
      const base = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.08, 1.1), new THREE.MeshStandardMaterial({ color: rackColor, roughness: 0.6 }));
      base.position.set(rx, 0.06, rz);
      g.add(base);
    }
  }

  const desk = new THREE.Mesh(new THREE.BoxGeometry(5.2, 1.05, 1.3), new THREE.MeshStandardMaterial({ color: isGoth ? '#09090b' : '#f1ebe0', roughness: 0.3 }));
  desk.position.set(0, 0.525, -d / 2 + 3.2);
  g.add(desk);
  if (store.clerkUniform) {
    const clerk = buildProceduralClerk(store.clerkUniform);
    clerk.group.position.set(0, 0, -d / 2 + 2.0);
    g.add(clerk.group);
    clerks.push(clerk);
  }

  const entWorld = new THREE.Vector3(0, 0, d / 2 + 1.5).applyAxisAngle(new THREE.Vector3(0, 1, 0), store.rotationY).add(new THREE.Vector3(...store.position));
  interactables.push({
    position: entWorld,
    radius: 9.0,
    target: { type: 'clothing', storeId: store.id as 'raven_thorn' | 'harbor_coast', label: `Shop at ${store.name} (230 Pieces)` },
  });
}
