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
  private primaryObj: THREE.Object3D | null = null;
  private bones: BoneMap = {};
  private attachedGarments: THREE.Object3D[] = [];
  private cachedVerts: CachedVertex[] = [];
  private mixer: THREE.AnimationMixer | null = null;
  private idleAction: THREE.AnimationAction | null = null;
  private walkAction: THREE.AnimationAction | null = null;
  private currentState: 'idle' | 'walk' = 'idle';
  private fallbackWalkPhase = 0;
  private isLoaded = false;
  private fitTuning: FitTuning = { ease: 1.04, offsetY: 0 };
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

    // AUTO-DETECT SIDEWAYS EXPORT (like Jen.obj which is wider along Z than X and faces +X!)
    primaryObj.updateMatrixWorld(true);
    const rawBox = new THREE.Box3().setFromObject(primaryObj);
    const rawSize = new THREE.Vector3();
    rawBox.getSize(rawSize);
    if (rawSize.z > rawSize.x * 1.15) {
      // Rotate -90° around Y so +X front becomes +Z front and Z width becomes X width!
      primaryObj.rotation.y = -Math.PI / 2;
      primaryObj.updateMatrixWorld(true);
    }

    // Normalize character to 1.72m tall grounded on Y=0 centered at X=0, Z=0
    const orientBox = new THREE.Box3().setFromObject(primaryObj);
    const size = new THREE.Vector3();
    orientBox.getSize(size);
    const scale = size.y > 0.001 ? 1.72 / size.y : 1;
    primaryObj.scale.setScalar(scale);
    primaryObj.updateMatrixWorld(true);

    const scaledBox = new THREE.Box3().setFromObject(primaryObj);
    const center = new THREE.Vector3();
    scaledBox.getCenter(center);
    primaryObj.position.x -= center.x;
    primaryObj.position.z -= center.z;
    primaryObj.position.y -= scaledBox.min.y;
    primaryObj.updateMatrixWorld(true);

    this.primaryObj = primaryObj;
    this.modelGroup.add(primaryObj);
    this.height = 1.72;

    // Cache root-space vertices once for ultra-fast polar-lofted garment generation!
    this.cacheBodyVertices(primaryObj);

    // Detect skeleton bones
    this.bones = {};
    primaryObj.traverse((obj) => {
      if ((obj as THREE.Bone).isBone) {
        const slot = matchBoneName(obj.name);
        if (slot && !this.bones[slot]) this.bones[slot] = obj as THREE.Bone;
      }
    });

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
    }

    this.isLoaded = true;
    this.applyOutfit(this.lastEquipped, this.fitTuning);
  }

  private cacheBodyVertices(obj: THREE.Object3D) {
    this.cachedVerts = [];
    const v = new THREE.Vector3();
    const invRoot = new THREE.Matrix4().copy(this.root.matrixWorld).invert();
    obj.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        const mesh = child as THREE.Mesh;
        const pos = mesh.geometry?.attributes?.position;
        if (!pos) return;
        const step = Math.max(1, Math.floor(pos.count / 14000));
        for (let i = 0; i < pos.count; i += step) {
          v.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld).applyMatrix4(invRoot);
          this.cachedVerts.push({ x: v.x, y: v.y, z: v.z });
        }
      }
    });
  }

  private getLegBounds(y: number, side: 'left' | 'right'): LegCenter {
    const band = 0.04;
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
    if (cnt < 3) {
      return { cx: side === 'left' ? 0.14 : -0.10, cz: 0, rx: 0.06, rz: 0.065 };
    }
    return {
      cx: (minX + maxX) * 0.5,
      cz: (minZ + maxZ) * 0.5,
      rx: Math.max(0.032, (maxX - minX) * 0.5),
      rz: Math.max(0.038, (maxZ - minZ) * 0.5),
    };
  }

  /**
   * Builds a REAL polar-lofted garment BufferGeometry by scanning the character's exact
   * cross-sectional silhouette r(y, θ) at every height ring and angle!
   * Conforms accurately to Jen.obj's real bust, waist, hips, glutes, AND asymmetric stance.
   */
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
    const minRadius = opts.minRadius ?? 0.04;
    const halfBand = Math.max(0.035, (yTop - yBottom) / Math.max(2, rings) * 0.9);

    const ringPts: THREE.Vector3[][] = [];

    for (let r = 0; r <= rings; r++) {
      const t = r / rings;
      const y = yBottom + (yTop - yBottom) * t;

      // Determine slice center (cx, cz)
      let cx = 0;
      let cz = 0;
      if (opts.centerOverride) {
        const c = opts.centerOverride(y);
        cx = c.cx;
        cz = c.cz;
      } else {
        let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity, n = 0;
        for (const v of this.cachedVerts) {
          if (Math.abs(v.y - y) > halfBand) continue;
          if (Math.abs(v.x) > maxAbsX) continue;
          if (sideFilter === 'left' && v.x <= 0.01) continue;
          if (sideFilter === 'right' && v.x >= -0.01) continue;
          if (v.x < minX) minX = v.x;
          if (v.x > maxX) maxX = v.x;
          if (v.z < minZ) minZ = v.z;
          if (v.z > maxZ) maxZ = v.z;
          n++;
        }
        if (n >= 4) {
          cx = (minX + maxX) * 0.5;
          cz = (minZ + maxZ) * 0.5;
        }
      }

      // Measure max radius per angular sector
      const radii = new Array<number>(sectors).fill(0);
      for (const v of this.cachedVerts) {
        if (Math.abs(v.y - y) > halfBand) continue;
        if (Math.abs(v.x) > maxAbsX) continue;
        if (sideFilter === 'left' && v.x <= 0.008) continue;
        if (sideFilter === 'right' && v.x >= -0.008) continue;
        const dx = v.x - cx;
        const dz = v.z - cz;
        const dist = Math.hypot(dx, dz);
        if (dist > 0.26 && sideFilter !== 'all') continue;
        if (dist > 0.24 && sideFilter === 'all') continue;
        let ang = Math.atan2(dz, dx);
        if (ang < 0) ang += Math.PI * 2;
        const bin = Math.min(sectors - 1, Math.floor((ang / (Math.PI * 2)) * sectors));
        if (dist > radii[bin]) radii[bin] = dist;
      }

      // Fill empty bins via circular nearest-neighbor linear interpolation
      const validMean = radii.filter((a) => a > 0);
      const fallback = validMean.length > 0 ? validMean.reduce((s, a) => s + a, 0) / validMean.length : 0.08;
      for (let s = 0; s < sectors; s++) {
        if (radii[s] <= 0.001) {
          let leftVal = fallback, rightVal = fallback;
          for (let d = 1; d < sectors; d++) {
            const idxL = (s - d + sectors) % sectors;
            if (radii[idxL] > 0.001) { leftVal = radii[idxL]; break; }
          }
          for (let d = 1; d < sectors; d++) {
            const idxR = (s + d) % sectors;
            if (radii[idxR] > 0.001) { rightVal = radii[idxR]; break; }
          }
          radii[s] = (leftVal + rightVal) * 0.5;
        }
      }

      // 2 passes of circular smoothing so garments drape like tailored fabric instead of lumpy shrinkwrap
      for (let pass = 0; pass < 2; pass++) {
        const prev = [...radii];
        for (let s = 0; s < sectors; s++) {
          const a = prev[(s - 1 + sectors) % sectors];
          const b = prev[s];
          const c = prev[(s + 1) % sectors];
          radii[s] = a * 0.25 + b * 0.5 + c * 0.25;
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

    // Build smooth indexed BufferGeometry with UVs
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
      side: THREE.DoubleSide,
      roughness: 0.78,
      metalness: 0.04,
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

  private attachToBoneOrRoot(garment: THREE.Object3D, bone?: THREE.Bone) {
    if (bone && this.primaryObj) {
      this.root.updateMatrixWorld(true);
      this.wardrobeGroup.add(garment);
      bone.attach(garment);
    } else {
      this.wardrobeGroup.add(garment);
    }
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
    if (!this.isLoaded || this.cachedVerts.length === 0) return;

    this.root.updateMatrixWorld(true);
    const h = this.height;
    const dy = this.fitTuning.offsetY;

    const addGarment = (cat: ClothingCategory, item: ClothingItem) => {
      const mat = this.createGarmentMaterial(item);
      const accentMat = new THREE.MeshStandardMaterial({
        color: item.accentHex,
        roughness: 0.3,
        metalness: cat === 'piercings' ? 0.92 : 0.28,
      });

      if (cat === 'underwear') {
        const mesh = new THREE.Mesh(
          this.buildPolarLoft(h * 0.43, h * 0.56, 8, 36, 0.012, { maxAbsX: 0.19 }),
          mat
        );
        this.attachToBoneOrRoot(mesh, this.bones.hips);
      }

      if (cat === 'bras') {
        const mesh = new THREE.Mesh(
          this.buildPolarLoft(h * 0.64, h * 0.74, 8, 36, 0.014, { maxAbsX: 0.17 }),
          mat
        );
        this.attachToBoneOrRoot(mesh, this.bones.chest ?? this.bones.spine);
      }

      if (cat === 'pants_skirts') {
        const isSkirt = /skirt|kilt/.test(item.name.toLowerCase());
        if (isSkirt) {
          const lowerFrac = item.name.toLowerCase().includes('maxi') ? 0.14 : item.name.toLowerCase().includes('midi') ? 0.28 : 0.36;
          const mesh = new THREE.Mesh(
            this.buildPolarLoft(h * lowerFrac, h * 0.585, 12, 40, 0.02, {
              maxAbsX: 0.19,
              flareBottom: item.name.toLowerCase().includes('maxi') ? 0.12 : 0.08,
            }),
            mat
          );
          mesh.castShadow = true;
          this.attachToBoneOrRoot(mesh, this.bones.hips);
        } else {
          // Pelvis shell tightly hugging Jen's hips → waist
          const pelvis = new THREE.Mesh(
            this.buildPolarLoft(h * 0.41, h * 0.59, 9, 36, 0.018, { maxAbsX: 0.2 }),
            mat
          );
          pelvis.castShadow = true;
          this.attachToBoneOrRoot(pelvis, this.bones.hips);

          // TWO separate tilted pant legs following Jen's EXACT leaning Left & straight Right leg centers!
          (['left', 'right'] as const).forEach((side) => {
            const legMesh = new THREE.Mesh(
              this.buildPolarLoft(h * 0.075, h * 0.43, 14, 24, 0.015, {
                maxAbsX: 0.34,
                sideFilter: side,
                minRadius: 0.048,
                centerOverride: (y) => {
                  const b = this.getLegBounds(y, side);
                  return { cx: b.cx, cz: b.cz };
                },
              }),
              mat
            );
            legMesh.castShadow = true;
            this.attachToBoneOrRoot(
              legMesh,
              side === 'left' ? this.bones.leftUpLeg ?? this.bones.hips : this.bones.rightUpLeg ?? this.bones.hips
            );
          });
        }
      }

      if (cat === 'shirts_blouses') {
        // Strictly span Waist (57%) → Collarbone/Shoulder (78.5%), narrow maxAbsX excludes hanging arms!
        const mesh = new THREE.Mesh(
          this.buildPolarLoft(h * 0.57, h * 0.785, 14, 40, 0.018, { maxAbsX: 0.17 }),
          mat
        );
        mesh.castShadow = true;
        this.attachToBoneOrRoot(mesh, this.bones.chest ?? this.bones.spine);
      }

      if (cat === 'dresses') {
        // Bodice (57% → 78%) + Flared Skirt (26% → 58.5%)
        const bodice = new THREE.Mesh(
          this.buildPolarLoft(h * 0.57, h * 0.78, 12, 36, 0.018, { maxAbsX: 0.17 }),
          mat
        );
        bodice.castShadow = true;
        this.attachToBoneOrRoot(bodice, this.bones.chest ?? this.bones.spine);

        const skirt = new THREE.Mesh(
          this.buildPolarLoft(h * 0.25, h * 0.585, 12, 40, 0.022, { maxAbsX: 0.2, flareBottom: 0.13 }),
          mat
        );
        skirt.castShadow = true;
        this.attachToBoneOrRoot(skirt, this.bones.hips);
      }

      if (cat === 'hoodies_coats') {
        const isCoat = /coat|trench|duster|parka/.test(item.name.toLowerCase());
        const botFrac = isCoat ? 0.36 : 0.53;
        const body = new THREE.Mesh(
          this.buildPolarLoft(h * botFrac, h * 0.80, 16, 40, 0.032, { maxAbsX: 0.21, flareBottom: isCoat ? 0.04 : 0 }),
          mat
        );
        body.castShadow = true;
        this.attachToBoneOrRoot(body, this.bones.chest ?? this.bones.spine);

        // Collar / hood ring
        const hood = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.028, 10, 24), accentMat);
        hood.rotation.x = Math.PI / 2 - 0.22;
        hood.position.set(0, h * 0.805 + dy, -0.04);
        this.attachToBoneOrRoot(hood, this.bones.neck ?? this.bones.chest);
      }

      if (cat === 'shoes') {
        const isBoot = item.name.toLowerCase().includes('boot');
        (['left', 'right'] as const).forEach((side) => {
          const fb = this.getLegBounds(0.03, side);
          const fg = new THREE.Group();
          const sole = new THREE.Mesh(
            new THREE.BoxGeometry(fb.rx * 2.15, isBoot ? 0.042 : 0.03, fb.rz * 2.15),
            accentMat
          );
          sole.position.set(fb.cx, 0.018 + dy, fb.cz);
          fg.add(sole);

          const upper = new THREE.Mesh(
            new THREE.BoxGeometry(fb.rx * 2.05, isBoot ? 0.16 : 0.068, fb.rz * 1.95),
            mat
          );
          upper.position.set(fb.cx, (isBoot ? 0.105 : 0.058) + dy, fb.cz - 0.01);
          fg.add(upper);

          this.attachToBoneOrRoot(fg, side === 'left' ? this.bones.leftFoot : this.bones.rightFoot);
        });
      }

      if (cat === 'piercings') {
        const hb = this.getLegBounds(h * 0.90, 'left');
        const pg = new THREE.Group();
        const septum = new THREE.Mesh(new THREE.TorusGeometry(0.013, 0.003, 8, 16), accentMat);
        septum.position.set(0, h * 0.895 + dy, hb.cz + 0.11);
        pg.add(septum);
        [-0.095, 0.095].forEach((ox) => {
          const stud = new THREE.Mesh(new THREE.SphereGeometry(0.011, 10, 10), accentMat);
          stud.position.set(ox, h * 0.905 + dy, hb.cz - 0.01);
          pg.add(stud);
        });
        this.attachToBoneOrRoot(pg, this.bones.head);
      }

      if (cat === 'purses') {
        const bg = new THREE.Group();
        const bx = 0.24;
        const by = h * 0.49 + dy;
        const bag = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.18, 0.08), mat);
        bag.position.set(bx, by, 0.03);
        bag.castShadow = true;
        bg.add(bag);
        const clasp = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.028, 0.02), accentMat);
        clasp.position.set(bx, by + 0.02, 0.075);
        bg.add(clasp);
        const strap = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.01, 8, 28, Math.PI), accentMat);
        strap.position.set(bx - 0.05, by + 0.18, 0.02);
        strap.rotation.z = -0.35;
        bg.add(strap);
        this.attachToBoneOrRoot(bg, this.bones.hips);
      }
    };

    (Object.keys(equipped) as ClothingCategory[]).forEach((cat) => {
      const item = equipped[cat];
      if (item) addGarment(cat, item);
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
    } else {
      if (isMoving) {
        this.fallbackWalkPhase += delta * 8.5;
        this.modelGroup.position.y = Math.abs(Math.sin(this.fallbackWalkPhase)) * 0.04;
        this.wardrobeGroup.position.y = this.modelGroup.position.y;
        this.modelGroup.rotation.z = Math.sin(this.fallbackWalkPhase * 0.5) * 0.025;
      } else {
        this.modelGroup.position.y *= 0.85;
        this.wardrobeGroup.position.y = this.modelGroup.position.y;
        this.modelGroup.rotation.z *= 0.85;
      }
    }
  }

  private clearModel() {
    this.clearWardrobe();
    this.mixer = null;
    this.idleAction = null;
    this.walkAction = null;
    this.primaryObj = null;
    this.bones = {};
    this.cachedVerts = [];
    while (this.modelGroup.children.length > 0) this.modelGroup.remove(this.modelGroup.children[0]);
  }
}
