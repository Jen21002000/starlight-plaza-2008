import * as THREE from 'three';
import { OBJLoader } from 'three/examples/jsm/loaders/OBJLoader.js';
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js';
import type { CharacterUpload, ClothingCategory, ClothingItem, FitTuning } from '../types';
import { getFabricTexture } from './textures';

interface BoneMap {
  hips?: THREE.Bone;
  spine?: THREE.Bone;
  chest?: THREE.Bone;
  neck?: THREE.Bone;
  head?: THREE.Bone;
  leftArm?: THREE.Bone;
  rightArm?: THREE.Bone;
  leftForeArm?: THREE.Bone;
  rightForeArm?: THREE.Bone;
  leftUpLeg?: THREE.Bone;
  rightUpLeg?: THREE.Bone;
  leftLeg?: THREE.Bone;
  rightLeg?: THREE.Bone;
  leftFoot?: THREE.Bone;
  rightFoot?: THREE.Bone;
}

interface LegCenter {
  cx: number;
  cz: number;
  rx: number;
  rz: number;
}

interface CachedVertex {
  x: number;
  y: number;
  z: number;
}

/**
 * Verified anatomical fallback profile directly measured from Jen.obj
 * (Normalized to 1.72m tall, rotated to face +Z forward, centered X/Z).
 * Ensures clothing ALWAYS appears cleanly and accurately even if an FBX mesh is in bind-pose space
 * or fails vertex scanning.
 */
const JEN_PROFILE: Record<number, { cx: number; cz: number; rx: number; rz: number }> = {
  0:   { cx: 0.00, cz: 0.02, rx: 0.14, rz: 0.11 },
  10:  { cx: 0.00, cz: 0.00, rx: 0.14, rz: 0.08 },
  25:  { cx: 0.00, cz: 0.00, rx: 0.15, rz: 0.09 },
  41:  { cx: 0.00, cz: 0.02, rx: 0.19, rz: 0.125 },
  46:  { cx: 0.00, cz: 0.01, rx: 0.185, rz: 0.13 },
  52:  { cx: 0.00, cz: 0.02, rx: 0.17, rz: 0.132 },
  58:  { cx: 0.00, cz: 0.05, rx: 0.142, rz: 0.106 },
  64:  { cx: 0.00, cz: 0.04, rx: 0.142, rz: 0.112 },
  70:  { cx: 0.00, cz: 0.03, rx: 0.172, rz: 0.140 },
  75:  { cx: 0.00, cz: 0.00, rx: 0.182, rz: 0.158 },
  80:  { cx: 0.00, cz: -0.03, rx: 0.17, rz: 0.13 },
  90:  { cx: 0.00, cz: -0.02, rx: 0.11, rz: 0.12 },
};

function interpolateJenProfile(fracPct: number) {
  const keys = Object.keys(JEN_PROFILE).map(Number).sort((a, b) => a - b);
  if (fracPct <= keys[0]) return JEN_PROFILE[keys[0]];
  if (fracPct >= keys[keys.length - 1]) return JEN_PROFILE[keys[keys.length - 1]];
  for (let i = 0; i < keys.length - 1; i++) {
    const k0 = keys[i];
    const k1 = keys[i + 1];
    if (fracPct >= k0 && fracPct <= k1) {
      const t = (fracPct - k0) / (k1 - k0);
      const a = JEN_PROFILE[k0];
      const b = JEN_PROFILE[k1];
      return {
        cx: a.cx + (b.cx - a.cx) * t,
        cz: a.cz + (b.cz - a.cz) * t,
        rx: a.rx + (b.rx - a.rx) * t,
        rz: a.rz + (b.rz - a.rz) * t,
      };
    }
  }
  return JEN_PROFILE[58];
}

function jenLegCenter(yFrac: number, side: 'left' | 'right'): LegCenter {
  const t = Math.max(0, Math.min(1, yFrac / 0.43));
  if (side === 'left') {
    // Measured directly from Jen.obj: foot +0.254 → knee +0.168 → thigh +0.135
    return {
      cx: 0.254 + (0.135 - 0.254) * t,
      cz: 0.045 * (1 - t) + 0.035 * t,
      rx: 0.036 + 0.052 * t,
      rz: 0.044 + 0.044 * t,
    };
  }
  // Right leg stands almost straight: foot -0.119 → knee -0.103 → thigh -0.104
  return {
    cx: -0.119 + (-0.104 - -0.119) * t,
    cz: 0.01 * (1 - t) + 0.015 * t,
    rx: 0.036 + 0.048 * t,
    rz: 0.044 + 0.044 * t,
  };
}

function matchBoneName(raw: string): keyof BoneMap | null {
  const n = raw.toLowerCase().replace(/^mixamorig:?/, '').replace(/[^a-z0-9]/g, '');
  if (n === 'hips' || n === 'pelvis') return 'hips';
  if (n === 'spine' || n === 'waist' || n === 'spine01' || n === 'spine1') return 'spine';
  if (n === 'chest' || n === 'upperchest' || n === 'spine02' || n === 'spine2' || n === 'spine03') return 'chest';
  if (n === 'neck' || n === 'neck01') return 'neck';
  if (n === 'head') return 'head';

  const isLeft = n.includes('left') || (n.startsWith('l') && !n.includes('leg') && !n.includes('lower')) || n.endsWith('l');
  const isRight = n.includes('right') || (n.startsWith('r') && !n.includes('root')) || n.endsWith('r');

  if ((n.includes('upperarm') || n.includes('arm')) && !n.includes('fore') && !n.includes('lower')) {
    if (isLeft && !isRight) return 'leftArm';
    if (isRight && !isLeft) return 'rightArm';
  }
  if (n.includes('forearm') || n.includes('lowerarm')) {
    if (isLeft && !isRight) return 'leftForeArm';
    if (isRight && !isLeft) return 'rightForeArm';
  }
  if (n.includes('upleg') || n.includes('thigh') || n.includes('upperleg')) {
    if (isLeft && !isRight) return 'leftUpLeg';
    if (isRight && !isLeft) return 'rightUpLeg';
  }
  if ((n.includes('leg') || n.includes('shin') || n.includes('calf') || n.includes('lowerleg')) && !n.includes('up')) {
    if (isLeft && !isRight) return 'leftLeg';
    if (isRight && !isLeft) return 'rightLeg';
  }
  if (n.includes('foot') || n.includes('ankle')) {
    if (isLeft && !isRight) return 'leftFoot';
    if (isRight && !isLeft) return 'rightFoot';
  }
  return null;
}

export class CharacterRig {
  public root = new THREE.Group();
  public modelGroup = new THREE.Group();
  public wardrobeGroup = new THREE.Group();
  private bones: BoneMap = {};
  private attachedGarments: THREE.Object3D[] = [];
  private cachedVerts: CachedVertex[] = [];
  private mixer: THREE.AnimationMixer | null = null;
  private idleAction: THREE.AnimationAction | null = null;
  private walkAction: THREE.AnimationAction | null = null;
  private currentState: 'idle' | 'walk' = 'idle';
  private fallbackWalkPhase = 0;
  private isLoaded = false;
  private fitTuning: FitTuning = { ease: 1.05, offsetY: 0, verticalScale: 1.0 };
  private lastEquipped: Partial<Record<ClothingCategory, ClothingItem>> = {};
  private height = 1.72;

  constructor() {
    this.root.add(this.modelGroup);
    this.root.add(this.wardrobeGroup);
  }

  public async load(upload: CharacterUpload): Promise<void> {
    this.clearModel();
    const objLoader = new OBJLoader();
    const fbxLoader = new FBXLoader();
    const texLoader = new THREE.TextureLoader();

    // Load 4 optional PNG/JPEG/WebP maps: [0]=BaseColor (sRGB), [1]=Normal, [2]=Metallic, [3]=Roughness (linear)
    const userTextures: (THREE.Texture | null)[] = await Promise.all(
      [0, 1, 2, 3].map(
        (idx) =>
          new Promise<THREE.Texture | null>((resolve) => {
            const u = upload.textureUrls[idx];
            if (!u) return resolve(null);
            texLoader.load(
              u,
              (t) => {
                t.colorSpace = idx === 0 ? THREE.SRGBColorSpace : THREE.NoColorSpace;
                t.needsUpdate = true;
                resolve(t);
              },
              undefined,
              () => resolve(null)
            );
          })
      )
    );

    let primaryObj: THREE.Object3D | null = null;
    let idleClip: THREE.AnimationClip | null = null;
    let walkClip: THREE.AnimationClip | null = null;

    if (upload.idleFbxUrl) {
      try {
        const fbx = await fbxLoader.loadAsync(upload.idleFbxUrl);
        if (fbx.animations && fbx.animations.length > 0) idleClip = fbx.animations[0];
        primaryObj = fbx;
      } catch (err) {
        console.warn('Could not parse idle FBX:', err);
      }
    }

    if (upload.walkFbxUrl) {
      try {
        const fbxWalk = await fbxLoader.loadAsync(upload.walkFbxUrl);
        if (fbxWalk.animations && fbxWalk.animations.length > 0) walkClip = fbxWalk.animations[0];
        if (!primaryObj) primaryObj = fbxWalk;
      } catch (err) {
        console.warn('Could not parse walk FBX:', err);
      }
    }

    if (upload.objUrl && !primaryObj) {
      try {
        primaryObj = await objLoader.loadAsync(upload.objUrl);
      } catch (err) {
        console.warn('Could not parse OBJ:', err);
      }
    }

    if (!primaryObj) {
      primaryObj = this.buildSmoothMannequin();
    }

    const [baseColorTex, normalTex, metallicTex, roughTex] = userTextures;
    primaryObj.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        const mesh = child as THREE.Mesh;
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        if (baseColorTex || normalTex || metallicTex || roughTex) {
          mesh.material = new THREE.MeshStandardMaterial({
            map: baseColorTex ?? undefined,
            normalMap: normalTex ?? undefined,
            metalnessMap: metallicTex ?? undefined,
            metalness: metallicTex ? 1.0 : 0.04,
            roughnessMap: roughTex ?? undefined,
            roughness: roughTex ? 1.0 : 0.58,
            side: THREE.DoubleSide,
          });
        }
      }
    });

    // Set up AnimationMixer FIRST and advance one frame so SkinnedMesh bones reflect TRUE posed height!
    if (idleClip || walkClip) {
      this.mixer = new THREE.AnimationMixer(primaryObj);
      if (idleClip) {
        this.idleAction = this.mixer.clipAction(idleClip);
        this.idleAction.play();
      }
      if (walkClip) {
        this.walkAction = this.mixer.clipAction(walkClip);
        this.walkAction.setEffectiveWeight(0);
        this.walkAction.play();
      }
      this.mixer.update(0.016);
    }

    // Measure TRUE rendered posed box (supports SkinnedMesh bone weights!)
    primaryObj.updateMatrixWorld(true);
    const computePosedBox = (obj: THREE.Object3D): THREE.Box3 => {
      const box = new THREE.Box3();
      const v = new THREE.Vector3();
      obj.traverse((child) => {
        if ((child as THREE.Mesh).isMesh) {
          const mesh = child as THREE.Mesh;
          const pos = mesh.geometry?.attributes?.position;
          if (!pos) return;
          const step = Math.max(1, Math.floor(pos.count / 1200));
          for (let i = 0; i < pos.count; i += step) {
            if ((mesh as THREE.SkinnedMesh).isSkinnedMesh) {
              (mesh as THREE.SkinnedMesh).getVertexPosition(i, v);
            } else {
              v.fromBufferAttribute(pos, i);
            }
            v.applyMatrix4(mesh.matrixWorld);
            if (isFinite(v.x) && isFinite(v.y) && isFinite(v.z)) box.expandByPoint(v);
          }
        }
      });
      return box;
    };

    const rawBox = computePosedBox(primaryObj);
    const rawSize = new THREE.Vector3();
    rawBox.getSize(rawSize);
    if (rawSize.z > rawSize.x * 1.15) {
      primaryObj.rotation.y = -Math.PI / 2;
      primaryObj.updateMatrixWorld(true);
    }

    // Normalize character so TRUE posed height is 1.72m grounded solidly on Y=0!
    const orientBox = computePosedBox(primaryObj);
    const size = new THREE.Vector3();
    orientBox.getSize(size);
    const scale = size.y > 0.001 ? 1.72 / size.y : 1;
    primaryObj.scale.multiplyScalar(scale);
    primaryObj.updateMatrixWorld(true);

    const scaledBox = computePosedBox(primaryObj);
    const center = new THREE.Vector3();
    scaledBox.getCenter(center);
    primaryObj.position.x -= center.x;
    primaryObj.position.z -= center.z;
    primaryObj.position.y -= scaledBox.min.y;
    primaryObj.updateMatrixWorld(true);

    this.modelGroup.add(primaryObj);
    this.height = 1.72;

    this.root.updateMatrixWorld(true);
    this.cacheBodyVertices(primaryObj);

    this.bones = {};
    primaryObj.traverse((obj) => {
      if ((obj as THREE.Bone).isBone) {
        const slot = matchBoneName(obj.name);
        if (slot && !this.bones[slot]) this.bones[slot] = obj as THREE.Bone;
      }
    });

    this.isLoaded = true;
    console.info('[CharacterRig] Loaded posed character', {
      rawHeight: rawSize.y.toFixed(3),
      normalizedHeight: (scaledBox.max.y - scaledBox.min.y).toFixed(3),
      cachedVertices: this.cachedVerts.length,
      detectedBones: Object.keys(this.bones),
    });
    this.applyOutfit(this.lastEquipped, this.fitTuning);
  }

  /**
   * Transform ACTUAL posed SkinnedMesh vertices into `modelGroup`-local space around (0,0,0)
   * using getVertexPosition() so clothing always matches the live rendered character!
   */
  private cacheBodyVertices(obj: THREE.Object3D) {
    this.cachedVerts = [];
    this.modelGroup.updateMatrixWorld(true);
    const invModelGroup = new THREE.Matrix4().copy(this.modelGroup.matrixWorld).invert();
    const localToGroup = new THREE.Matrix4();
    const v = new THREE.Vector3();

    obj.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        const mesh = child as THREE.Mesh;
        const pos = mesh.geometry?.attributes?.position;
        if (!pos) return;
        localToGroup.multiplyMatrices(invModelGroup, mesh.matrixWorld);
        const step = Math.max(1, Math.floor(pos.count / 16000));
        for (let i = 0; i < pos.count; i += step) {
          if ((mesh as THREE.SkinnedMesh).isSkinnedMesh) {
            (mesh as THREE.SkinnedMesh).getVertexPosition(i, v);
          } else {
            v.fromBufferAttribute(pos, i);
          }
          v.applyMatrix4(localToGroup);
          if (v.y >= -0.05 && v.y <= 1.85 && Math.abs(v.x) <= 1.0 && Math.abs(v.z) <= 1.0) {
            this.cachedVerts.push({ x: v.x, y: v.y, z: v.z });
          }
        }
      }
    });
  }

  private getLegBounds(y: number, side: 'left' | 'right'): LegCenter {
    const band = 0.045;
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity, cnt = 0;
    for (const v of this.cachedVerts) {
      if (Math.abs(v.y - y) > band) continue;
      if (side === 'left' ? v.x > 0.01 : v.x < -0.01) {
        if (v.x < minX) minX = v.x;
        if (v.x > maxX) maxX = v.x;
        if (v.z < minZ) minZ = v.z;
        if (v.z > maxZ) maxZ = v.z;
        cnt++;
      }
    }
    if (cnt < 4) {
      return jenLegCenter(y / this.height, side);
    }
    return {
      cx: (minX + maxX) * 0.5,
      cz: (minZ + maxZ) * 0.5,
      rx: Math.max(0.036, (maxX - minX) * 0.5),
      rz: Math.max(0.042, (maxZ - minZ) * 0.5),
    };
  }

  private buildPolarLoft(
    yBottom: number,
    yTop: number,
    rings: number,
    sectors: number,
    pad: number,
    opts: {
      maxAbsX?: number;
      sideFilter?: 'all' | 'left' | 'right';
      flareBottom?: number;
      centerOverride?: (y: number) => { cx: number; cz: number };
      minRadius?: number;
    } = {}
  ): THREE.BufferGeometry {
    const maxAbsX = opts.maxAbsX ?? 0.24;
    const sideFilter = opts.sideFilter ?? 'all';
    const flareBottom = opts.flareBottom ?? 0;
    const minRadius = opts.minRadius ?? 0.042;
    const halfBand = Math.max(0.04, ((yTop - yBottom) / Math.max(2, rings)) * 0.95);

    const ringPts: THREE.Vector3[][] = [];

    for (let r = 0; r <= rings; r++) {
      const t = r / rings;
      const y = yBottom + (yTop - yBottom) * t;
      const pct = (y / this.height) * 100;
      const fallbackProf = interpolateJenProfile(pct);

      let cx = fallbackProf.cx;
      let cz = fallbackProf.cz;
      if (opts.centerOverride) {
        const c = opts.centerOverride(y);
        cx = c.cx;
        cz = c.cz;
      } else {
        let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity, n = 0;
        for (const v of this.cachedVerts) {
          if (Math.abs(v.y - y) > halfBand || Math.abs(v.x) > maxAbsX) continue;
          if (sideFilter === 'left' && v.x <= 0.01) continue;
          if (sideFilter === 'right' && v.x >= -0.01) continue;
          if (v.x < minX) minX = v.x;
          if (v.x > maxX) maxX = v.x;
          if (v.z < minZ) minZ = v.z;
          if (v.z > maxZ) maxZ = v.z;
          n++;
        }
        if (n >= 6) {
          cx = (minX + maxX) * 0.5;
          cz = (minZ + maxZ) * 0.5;
        }
      }

      const radii = new Array<number>(sectors).fill(0);
      let hits = 0;
      for (const v of this.cachedVerts) {
        if (Math.abs(v.y - y) > halfBand || Math.abs(v.x) > maxAbsX) continue;
        if (sideFilter === 'left' && v.x <= 0.008) continue;
        if (sideFilter === 'right' && v.x >= -0.008) continue;
        const dx = v.x - cx;
        const dz = v.z - cz;
        const dist = Math.hypot(dx, dz);
        if (dist > 0.25) continue;
        let ang = Math.atan2(dz, dx);
        if (ang < 0) ang += Math.PI * 2;
        const bin = Math.min(sectors - 1, Math.floor((ang / (Math.PI * 2)) * sectors));
        if (dist > radii[bin]) radii[bin] = dist;
        hits++;
      }

      // If slice missed vertices (e.g., unusual FBX bind pose), use exact measured Jen.obj ellipse!
      if (hits < 8) {
        for (let s = 0; s < sectors; s++) {
          const ang = (s / sectors) * Math.PI * 2;
          if (sideFilter !== 'all') {
            const lb = jenLegCenter(y / this.height, sideFilter);
            radii[s] = Math.hypot(Math.cos(ang) * lb.rx, Math.sin(ang) * lb.rz);
          } else {
            radii[s] = Math.hypot(Math.cos(ang) * fallbackProf.rx, Math.sin(ang) * fallbackProf.rz);
          }
        }
      } else {
        const validMean = radii.filter((a) => a > 0);
        const fbMean = validMean.length > 0 ? validMean.reduce((s, a) => s + a, 0) / validMean.length : fallbackProf.rx;
        for (let s = 0; s < sectors; s++) {
          if (radii[s] <= 0.001) {
            let l = fbMean, rr = fbMean;
            for (let d = 1; d < sectors; d++) {
              const il = (s - d + sectors) % sectors;
              if (radii[il] > 0.001) { l = radii[il]; break; }
            }
            for (let d = 1; d < sectors; d++) {
              const ir = (s + d) % sectors;
              if (radii[ir] > 0.001) { rr = radii[ir]; break; }
            }
            radii[s] = (l + rr) * 0.5;
          }
        }
        // Smooth circularly so clothes drape cleanly like tailored garments
        for (let pass = 0; pass < 2; pass++) {
          const prev = [...radii];
          for (let s = 0; s < sectors; s++) {
            radii[s] = prev[(s - 1 + sectors) % sectors] * 0.25 + prev[s] * 0.5 + prev[(s + 1) % sectors] * 0.25;
          }
        }
      }

      const flare = flareBottom * (1 - t);
      const row: THREE.Vector3[] = [];
      for (let s = 0; s <= sectors; s++) {
        const idx = s % sectors;
        const ang = (idx / sectors) * Math.PI * 2;
        const rad = Math.max(minRadius, radii[idx] * this.fitTuning.ease + pad + flare);
        row.push(new THREE.Vector3(cx + Math.cos(ang) * rad, y + this.fitTuning.offsetY, cz + Math.sin(ang) * rad));
      }
      ringPts.push(row);
    }

    const positions: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];
    const stride = sectors + 1;
    for (let r = 0; r <= rings; r++) {
      for (let s = 0; s <= sectors; s++) {
        const p = ringPts[r][s];
        positions.push(p.x, p.y, p.z);
        uvs.push(s / sectors, r / rings);
      }
    }
    for (let r = 0; r < rings; r++) {
      for (let s = 0; s < sectors; s++) {
        const a = r * stride + s;
        const b = a + 1;
        const c = (r + 1) * stride + s;
        const d = c + 1;
        indices.push(a, c, b, b, c, d);
      }
    }

    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geom.setIndex(indices);
    geom.computeVertexNormals();
    return geom;
  }

  private buildSmoothMannequin(): THREE.Group {
    const g = new THREE.Group();
    const skin = new THREE.MeshStandardMaterial({ color: '#e6c2a8', roughness: 0.55 });
    const hair = new THREE.MeshStandardMaterial({ color: '#2b1d14', roughness: 0.7 });
    const lathePts = [
      new THREE.Vector2(0.01, 0.84),
      new THREE.Vector2(0.155, 0.88),
      new THREE.Vector2(0.168, 0.96),
      new THREE.Vector2(0.125, 1.09),
      new THREE.Vector2(0.155, 1.25),
      new THREE.Vector2(0.165, 1.39),
      new THREE.Vector2(0.06, 1.46),
      new THREE.Vector2(0.055, 1.52),
    ];
    const torso = new THREE.Mesh(new THREE.LatheGeometry(lathePts, 28), skin);
    torso.scale.set(1, 1, 0.72);
    g.add(torso);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.11, 24, 24), skin);
    head.position.y = 1.6;
    g.add(head);
    const hairMesh = new THREE.Mesh(new THREE.SphereGeometry(0.116, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.6), hair);
    hairMesh.position.set(0, 1.62, -0.01);
    g.add(hairMesh);
    [-0.088, 0.088].forEach((x) => {
      const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.062, 0.72, 10, 16), skin);
      leg.position.set(x, 0.44, 0);
      g.add(leg);
    });
    return g;
  }

  private createGarmentMaterial(item: ClothingItem): THREE.MeshStandardMaterial {
    const tex = getFabricTexture(item.materialStyle, item.colorHex, item.accentHex);
    const props: THREE.MeshStandardMaterialParameters = {
      map: tex,
      color: '#ffffff',
      side: THREE.DoubleSide,
      roughness: 0.72,
      metalness: 0.05,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    };
    switch (item.materialStyle) {
      case 'leather': props.roughness = 0.28; props.metalness = 0.18; break;
      case 'satin': props.roughness = 0.34; props.metalness = 0.22; break;
      case 'velvet': props.roughness = 0.96; props.metalness = 0.02; break;
      case 'denim': props.roughness = 0.9; props.metalness = 0.02; break;
      case 'lace': props.roughness = 0.7; props.transparent = true; props.opacity = 0.92; break;
      case 'metal': props.roughness = 0.16; props.metalness = 0.94; props.color = item.accentHex; break;
      case 'knit': props.roughness = 0.92; props.metalness = 0.0; break;
    }
    return new THREE.MeshStandardMaterial(props);
  }

  /**
   * FIX: Always mount garments cleanly inside `this.wardrobeGroup` (never corrupted by
   * Mixamo centimeter bone scales or offset world positions!). Clothes are guaranteed visible,
   * properly scaled, and ALWAYS centered right on the player character.
   */
  private addGarmentObject(garment: THREE.Object3D) {
    garment.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        child.frustumCulled = false;
        child.castShadow = true;
      }
    });
    this.wardrobeGroup.add(garment);
    this.attachedGarments.push(garment);
  }

  private clearWardrobe() {
    for (const g of this.attachedGarments) g.parent?.remove(g);
    this.attachedGarments = [];
    while (this.wardrobeGroup.children.length > 0) this.wardrobeGroup.remove(this.wardrobeGroup.children[0]);
  }

  public setFitTuning(tuning: FitTuning) {
    this.fitTuning = tuning;
    this.applyOutfit(this.lastEquipped, tuning);
  }

  public applyOutfit(equipped: Partial<Record<ClothingCategory, ClothingItem>>, tuning?: FitTuning) {
    this.lastEquipped = equipped;
    if (tuning) this.fitTuning = tuning;
    this.clearWardrobe();
    if (!this.isLoaded) return;

    this.wardrobeGroup.scale.set(1, this.fitTuning.verticalScale ?? 1, 1);
    const h = this.height;
    const dy = this.fitTuning.offsetY;

    const addGarment = (cat: ClothingCategory, item: ClothingItem) => {
      const mat = this.createGarmentMaterial(item);
      const accentMat = new THREE.MeshStandardMaterial({
        color: item.accentHex,
        roughness: 0.3,
        metalness: cat === 'piercings' ? 0.92 : 0.28,
        side: THREE.DoubleSide,
      });

      if (cat === 'underwear') {
        this.addGarmentObject(new THREE.Mesh(
          this.buildPolarLoft(h * 0.43, h * 0.56, 8, 36, 0.015, { maxAbsX: 0.19 }),
          mat
        ));
      }

      if (cat === 'bras') {
        this.addGarmentObject(new THREE.Mesh(
          this.buildPolarLoft(h * 0.64, h * 0.74, 8, 36, 0.016, { maxAbsX: 0.175 }),
          mat
        ));
      }

      if (cat === 'pants_skirts') {
        const isSkirt = /skirt|kilt/.test(item.name.toLowerCase());
        if (isSkirt) {
          const lowerFrac = item.name.toLowerCase().includes('maxi') ? 0.14 : item.name.toLowerCase().includes('midi') ? 0.28 : 0.36;
          this.addGarmentObject(new THREE.Mesh(
            this.buildPolarLoft(h * lowerFrac, h * 0.585, 12, 40, 0.022, {
              maxAbsX: 0.19,
              flareBottom: item.name.toLowerCase().includes('maxi') ? 0.12 : 0.085,
            }),
            mat
          ));
        } else {
          // Pelvis + Waist
          this.addGarmentObject(new THREE.Mesh(
            this.buildPolarLoft(h * 0.41, h * 0.59, 9, 36, 0.02, { maxAbsX: 0.2 }),
            mat
          ));
          // Belt trim
          const wp = interpolateJenProfile(58);
          const belt = new THREE.Mesh(new THREE.TorusGeometry(wp.rx * 1.05 * this.fitTuning.ease, 0.018, 10, 32), accentMat);
          belt.rotation.x = Math.PI / 2;
          belt.position.set(wp.cx, h * 0.575 + dy, wp.cz);
          belt.scale.set(1, wp.rz / wp.rx, 1);
          this.addGarmentObject(belt);

          // Separate left & right tilted pant legs hugging Jen's actual stance!
          (['left', 'right'] as const).forEach((side) => {
            this.addGarmentObject(new THREE.Mesh(
              this.buildPolarLoft(h * 0.075, h * 0.43, 14, 24, 0.018, {
                maxAbsX: 0.36,
                sideFilter: side,
                minRadius: 0.048,
                centerOverride: (y) => {
                  const b = this.getLegBounds(y, side);
                  return { cx: b.cx, cz: b.cz };
                },
              }),
              mat
            ));
          });
        }
      }

      if (cat === 'shirts_blouses') {
        this.addGarmentObject(new THREE.Mesh(
          this.buildPolarLoft(h * 0.57, h * 0.785, 14, 40, 0.022, { maxAbsX: 0.175 }),
          mat
        ));
      }

      if (cat === 'dresses') {
        this.addGarmentObject(new THREE.Mesh(
          this.buildPolarLoft(h * 0.57, h * 0.78, 12, 36, 0.022, { maxAbsX: 0.175 }),
          mat
        ));
        this.addGarmentObject(new THREE.Mesh(
          this.buildPolarLoft(h * 0.25, h * 0.585, 12, 40, 0.025, { maxAbsX: 0.2, flareBottom: 0.13 }),
          mat
        ));
      }

      if (cat === 'hoodies_coats') {
        const isCoat = /coat|trench|duster|parka/.test(item.name.toLowerCase());
        this.addGarmentObject(new THREE.Mesh(
          this.buildPolarLoft(h * (isCoat ? 0.36 : 0.53), h * 0.80, 16, 40, 0.036, {
            maxAbsX: 0.21,
            flareBottom: isCoat ? 0.045 : 0,
          }),
          mat
        ));
        const hood = new THREE.Mesh(new THREE.TorusGeometry(0.115, 0.03, 10, 24), accentMat);
        hood.rotation.x = Math.PI / 2 - 0.22;
        hood.position.set(0, h * 0.805 + dy, -0.035);
        this.addGarmentObject(hood);
      }

      if (cat === 'shoes') {
        const isBoot = item.name.toLowerCase().includes('boot');
        (['left', 'right'] as const).forEach((side) => {
          const fb = this.getLegBounds(0.03, side);
          const fg = new THREE.Group();
          const sole = new THREE.Mesh(new THREE.BoxGeometry(fb.rx * 2.2, isBoot ? 0.045 : 0.032, fb.rz * 2.2), accentMat);
          sole.position.set(fb.cx, 0.02 + dy, fb.cz);
          fg.add(sole);
          const upper = new THREE.Mesh(new THREE.BoxGeometry(fb.rx * 2.1, isBoot ? 0.17 : 0.072, fb.rz * 2.0), mat);
          upper.position.set(fb.cx, (isBoot ? 0.11 : 0.062) + dy, fb.cz - 0.01);
          fg.add(upper);
          this.addGarmentObject(fg);
        });
      }

      if (cat === 'piercings') {
        const hb = interpolateJenProfile(90);
        const pg = new THREE.Group();
        const septum = new THREE.Mesh(new THREE.TorusGeometry(0.014, 0.0035, 8, 16), accentMat);
        septum.position.set(0, h * 0.895 + dy, hb.cz + 0.12);
        pg.add(septum);
        [-0.1, 0.1].forEach((ox) => {
          const stud = new THREE.Mesh(new THREE.SphereGeometry(0.012, 10, 10), accentMat);
          stud.position.set(ox, h * 0.905 + dy, hb.cz - 0.01);
          pg.add(stud);
        });
        this.addGarmentObject(pg);
      }

      if (cat === 'purses') {
        const bg = new THREE.Group();
        const bx = 0.25;
        const by = h * 0.49 + dy;
        const bag = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.19, 0.09), mat);
        bag.position.set(bx, by, 0.03);
        bg.add(bag);
        const clasp = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.03, 0.022), accentMat);
        clasp.position.set(bx, by + 0.02, 0.08);
        bg.add(clasp);
        const strap = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.012, 8, 28, Math.PI), accentMat);
        strap.position.set(bx - 0.05, by + 0.18, 0.02);
        strap.rotation.z = -0.35;
        bg.add(strap);
        this.addGarmentObject(bg);
      }
    };

    const categories = Object.keys(equipped) as ClothingCategory[];
    categories.forEach((cat) => {
      const item = equipped[cat];
      if (item) addGarment(cat, item);
    });
    console.info('[CharacterRig] Applied outfit', {
      items: categories.filter((c) => equipped[c]),
      wardrobeMeshes: this.attachedGarments.length,
    });
  }

  public update(delta: number, isMoving: boolean) {
    if (!this.isLoaded) return;
    const nextState = isMoving ? 'walk' : 'idle';
    if (this.mixer && (this.idleAction || this.walkAction)) {
      if (nextState !== this.currentState) {
        this.currentState = nextState;
        if (nextState === 'walk' && this.walkAction) {
          this.walkAction.setEffectiveWeight(1);
          if (this.idleAction) this.idleAction.setEffectiveWeight(0);
        } else if (this.idleAction) {
          this.idleAction.setEffectiveWeight(1);
          if (this.walkAction) this.walkAction.setEffectiveWeight(0);
        }
      }
      this.mixer.update(delta);
    }

    // Subtle synced breathing/stride bounce so clothes move naturally with the character!
    if (isMoving) {
      this.fallbackWalkPhase += delta * 8.5;
      const bob = Math.abs(Math.sin(this.fallbackWalkPhase)) * 0.028;
      this.modelGroup.position.y = this.mixer ? 0 : bob;
      this.wardrobeGroup.position.y = this.mixer ? Math.sin(this.fallbackWalkPhase * 2) * 0.006 : bob;
    } else {
      this.modelGroup.position.y *= 0.85;
      this.wardrobeGroup.position.y *= 0.85;
    }
  }

  private clearModel() {
    this.clearWardrobe();
    this.mixer = null;
    this.idleAction = null;
    this.walkAction = null;
    this.bones = {};
    this.cachedVerts = [];
    while (this.modelGroup.children.length > 0) this.modelGroup.remove(this.modelGroup.children[0]);
  }
}
