import * as THREE from 'three';
import { OBJLoader } from 'three/examples/jsm/loaders/OBJLoader.js';
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js';
import type { CharacterUpload, ClothingCategory, ClothingItem, FitTuning } from '../types';
import { getFabricTexture } from './textures';

type BoneRole = 'head' | 'neck' | 'torso' | 'arm' | 'hand' | 'hips' | 'thigh' | 'shin' | 'foot' | 'other';

function classifyBoneRole(raw: string): BoneRole {
  const n = raw.toLowerCase().replace(/^mixamorig:?/, '').replace(/[^a-z0-9]/g, '');
  if (n.includes('head') || n.includes('jaw') || n.includes('eye') || n.includes('hair') || n.includes('ear')) return 'head';
  if (n.includes('neck')) return 'neck';
  if (n.includes('hand') || n.includes('wrist') || n.includes('thumb') || n.includes('index') || n.includes('middle') || n.includes('ring') || n.includes('pinky') || n.includes('finger')) return 'hand';
  if (n.includes('arm') || n.includes('elbow') || n.includes('forearm') || n.includes('clavicle')) {
    if (n.includes('shoulder') && !n.includes('arm')) return 'torso';
    return 'arm';
  }
  if (n.includes('shoulder')) return 'torso';
  if (n.includes('foot') || n.includes('toe') || n.includes('ankle') || n.includes('ball')) return 'foot';
  if (n.includes('upleg') || n.includes('thigh') || n.includes('upperleg')) return 'thigh';
  if (n.includes('leg') || n.includes('shin') || n.includes('calf') || n.includes('knee') || n.includes('lowerleg')) return 'shin';
  if (n.includes('hips') || n.includes('pelvis') || n.includes('butt') || n.includes('glute')) return 'hips';
  if (n.includes('spine') || n.includes('chest') || n.includes('waist') || n.includes('breast') || n.includes('bust') || n.includes('torso')) return 'torso';
  return 'other';
}

interface SourceBodyMesh {
  mesh: THREE.Mesh;
  isSkinned: boolean;
  /** Posed vertex positions in modelGroup-local space (height 0..1.72m) */
  posedPositions: Float32Array;
  /** Dominant bone role per vertex (only populated for SkinnedMesh) */
  vertexRoles: BoneRole[];
  /** Arm/hand total weight per vertex (used to STRICTLY exclude hanging arms from torso/hips/pants!) */
  armWeights: Float32Array;
  /** Base triangle index list (expanded if non-indexed) */
  indices: number[];
  /** True if this mesh looks like hair/eyelashes/horns/teeth (skip cloning clothes onto hair!) */
  isAccessoryOrHair: boolean;
}

/** Gently lifts near-black colors so goth garments show folds, seams & highlights instead of flat black voids */
function liftDarkHex(hex: string): string {
  const c = new THREE.Color(hex);
  const lum = c.r * 0.299 + c.g * 0.587 + c.b * 0.114;
  if (lum < 0.08) {
    c.offsetHSL(0, -0.05, 0.105 - lum * 0.4);
  }
  return `#${c.getHexString()}`;
}

/** Synthesizes a subtle woven fabric bump map so garments catch light across every fold */
let sharedBumpTex: THREE.CanvasTexture | null = null;
function getFabricBumpTexture(): THREE.CanvasTexture {
  if (sharedBumpTex) return sharedBumpTex;
  const cv = document.createElement('canvas');
  cv.width = 128;
  cv.height = 128;
  const ctx = cv.getContext('2d')!;
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 128; y += 2) {
    for (let x = 0; x < 128; x += 2) {
      const v = ((x + y) % 4 === 0) ? 152 : 108;
      ctx.fillStyle = `rgb(${v},${v},${v})`;
      ctx.fillRect(x, y, 2, 2);
    }
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(8, 8);
  sharedBumpTex = tex;
  return tex;
}

export class CharacterRig {
  public root = new THREE.Group();
  public modelGroup = new THREE.Group();
  public wardrobeGroup = new THREE.Group();
  private sourceMeshes: SourceBodyMesh[] = [];
  private attachedGarments: THREE.Object3D[] = [];
  private mixer: THREE.AnimationMixer | null = null;
  private idleAction: THREE.AnimationAction | null = null;
  private walkAction: THREE.AnimationAction | null = null;
  private currentState: 'idle' | 'walk' = 'idle';
  private fallbackWalkPhase = 0;
  private isLoaded = false;
  private fitTuning: FitTuning = { ease: 1.0, offsetY: 0, verticalScale: 1.0 };
  private lastEquipped: Partial<Record<ClothingCategory, ClothingItem>> = {};
  private height = 1.72;
  private primaryObj: THREE.Object3D | null = null;

  constructor() {
    this.root.add(this.modelGroup);
    this.root.add(this.wardrobeGroup);
  }

  public async load(upload: CharacterUpload): Promise<void> {
    this.clearModel();
    const objLoader = new OBJLoader();
    const fbxLoader = new FBXLoader();
    const texLoader = new THREE.TextureLoader();

    // Load optional PNG/JPEG/WebP maps: [0]=BaseColor (sRGB), [1]=Normal, [2]=Metallic, [3]=Roughness (linear)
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

    // Initialize mixer & advance 1 tick so SkinnedMesh bones reflect TRUE posed bounds!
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

    const computePosedBox = (obj: THREE.Object3D): THREE.Box3 => {
      obj.updateMatrixWorld(true);
      const box = new THREE.Box3();
      const v = new THREE.Vector3();
      obj.traverse((child) => {
        if ((child as THREE.Mesh).isMesh) {
          const mesh = child as THREE.Mesh;
          const pos = mesh.geometry?.attributes?.position;
          if (!pos) return;
          const step = Math.max(1, Math.floor(pos.count / 1200));
          for (let i = 0; i < pos.count; i += step) {
            if ((mesh as THREE.SkinnedMesh).isSkinnedMesh) (mesh as THREE.SkinnedMesh).getVertexPosition(i, v);
            else v.fromBufferAttribute(pos, i);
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
    }

    // Scale to 1.72m tall grounded on Y=0 centered X/Z
    const orientBox = computePosedBox(primaryObj);
    const size = new THREE.Vector3();
    orientBox.getSize(size);
    const scale = size.y > 0.001 ? 1.72 / size.y : 1;
    primaryObj.scale.multiplyScalar(scale);

    const scaledBox = computePosedBox(primaryObj);
    const center = new THREE.Vector3();
    scaledBox.getCenter(center);
    primaryObj.position.x -= center.x;
    primaryObj.position.z -= center.z;
    primaryObj.position.y -= scaledBox.min.y;
    primaryObj.updateMatrixWorld(true);

    this.primaryObj = primaryObj;
    this.modelGroup.add(primaryObj);
    this.height = 1.72;

    this.root.updateMatrixWorld(true);
    this.analyzeSourceMeshes(primaryObj);

    this.isLoaded = true;
    console.info('[CharacterRig] Skinned garment source ready', {
      meshes: this.sourceMeshes.length,
      bodyMeshes: this.sourceMeshes.filter((m) => !m.isAccessoryOrHair).length,
      skinned: this.sourceMeshes.some((m) => m.isSkinned),
    });
    this.applyOutfit(this.lastEquipped, this.fitTuning);
  }

  /**
   * Snapshots EVERY mesh's posed vertex coordinates AND exact bone-role weights so we can
   * clone skin-hugging, 100%-rigged THREE.SkinnedMesh garments directly from the character!
   */
  private analyzeSourceMeshes(obj: THREE.Object3D) {
    this.sourceMeshes = [];
    this.modelGroup.updateMatrixWorld(true);
    const invModelGroup = new THREE.Matrix4().copy(this.modelGroup.matrixWorld).invert();
    const localToGroup = new THREE.Matrix4();
    const v = new THREE.Vector3();

    obj.traverse((child) => {
      if (!(child as THREE.Mesh).isMesh) return;
      const mesh = child as THREE.Mesh;
      const geom = mesh.geometry;
      const pos = geom?.attributes?.position;
      if (!pos) return;

      const nameLow = (mesh.name || '').toLowerCase();
      const matNameLow = Array.isArray(mesh.material)
        ? mesh.material.map((m) => m.name?.toLowerCase() ?? '').join(' ')
        : (mesh.material?.name?.toLowerCase() ?? '');
      const combined = `${nameLow} ${matNameLow}`;
      const isAccessoryOrHair = /hair|lash|brow|eye|cornea|teeth|tooth|tongue|horn|nail|tear/.test(combined);

      const isSkinned = Boolean((mesh as THREE.SkinnedMesh).isSkinnedMesh && (mesh as THREE.SkinnedMesh).skeleton);
      const count = pos.count;
      const posedPositions = new Float32Array(count * 3);
      localToGroup.multiplyMatrices(invModelGroup, mesh.matrixWorld);

      let minY = Infinity, maxY = -Infinity;
      for (let i = 0; i < count; i++) {
        if (isSkinned) (mesh as THREE.SkinnedMesh).getVertexPosition(i, v);
        else v.fromBufferAttribute(pos, i);
        v.applyMatrix4(localToGroup);
        posedPositions[i * 3] = v.x;
        posedPositions[i * 3 + 1] = v.y;
        posedPositions[i * 3 + 2] = v.z;
        if (v.y < minY) minY = v.y;
        if (v.y > maxY) maxY = v.y;
      }

      // Skip tiny sub-meshes or head-only meshes (eyes/horns/hair caps)
      const isLikelyHeadOrHair = isAccessoryOrHair || (minY > this.height * 0.78 && maxY - minY < 0.45);

      const vertexRoles = new Array<BoneRole>(count).fill('other');
      const armWeights = new Float32Array(count);

      if (isSkinned) {
        const skinMesh = mesh as THREE.SkinnedMesh;
        const boneRoles = skinMesh.skeleton.bones.map((b) => classifyBoneRole(b.name));
        const sIdx = geom.attributes.skinIndex;
        const sW = geom.attributes.skinWeight;
        if (sIdx && sW) {
          for (let i = 0; i < count; i++) {
            const w0 = sW.getX(i), w1 = sW.getY(i), w2 = sW.getZ(i), w3 = sW.getW(i);
            const i0 = sIdx.getX(i), i1 = sIdx.getY(i), i2 = sIdx.getZ(i), i3 = sIdx.getW(i);
            const ws = [w0, w1, w2, w3];
            const is = [i0, i1, i2, i3];
            let bestW = -1;
            let bestRole: BoneRole = 'other';
            let aSum = 0;
            for (let k = 0; k < 4; k++) {
              const role = boneRoles[is[k]] ?? 'other';
              if (role === 'arm' || role === 'hand') aSum += ws[k];
              if (ws[k] > bestW) {
                bestW = ws[k];
                bestRole = role;
              }
            }
            vertexRoles[i] = bestRole;
            armWeights[i] = aSum;
          }
        }
      }

      let indices: number[];
      if (geom.index) {
        indices = Array.from(geom.index.array);
      } else {
        indices = new Array<number>(count);
        for (let i = 0; i < count; i++) indices[i] = i;
      }

      this.sourceMeshes.push({
        mesh,
        isSkinned,
        posedPositions,
        vertexRoles,
        armWeights,
        indices,
        isAccessoryOrHair: isLikelyHeadOrHair,
      });
    });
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
    const liftedBase = liftDarkHex(item.colorHex);
    const tex = getFabricTexture(item.materialStyle, liftedBase, item.accentHex);
    const bump = getFabricBumpTexture();

    const props: THREE.MeshStandardMaterialParameters = {
      map: tex,
      bumpMap: bump,
      bumpScale: 0.008,
      color: '#ffffff',
      side: THREE.DoubleSide,
      roughness: 0.72,
      metalness: 0.06,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
    };
    switch (item.materialStyle) {
      case 'leather': props.roughness = 0.28; props.metalness = 0.2; break;
      case 'satin': props.roughness = 0.34; props.metalness = 0.24; break;
      case 'velvet': props.roughness = 0.88; props.metalness = 0.06; break;
      case 'denim': props.roughness = 0.86; props.metalness = 0.04; props.bumpScale = 0.014; break;
      case 'lace': props.roughness = 0.65; props.transparent = true; props.opacity = 0.92; break;
      case 'metal': props.roughness = 0.16; props.metalness = 0.94; props.color = item.accentHex; break;
      case 'knit': props.roughness = 0.88; props.metalness = 0.02; props.bumpScale = 0.016; break;
    }
    return new THREE.MeshStandardMaterial(props);
  }

  /**
   * Builds a PERFECT skin-hugging, 100%-animation-synced garment by cloning the character's own
   * geometry & bone weights, filtering strictly to the garment's anatomical vertices, and
   * extruding slightly outward along each vertex's own normal!
   */
  private buildConformalGarment(
    cat: ClothingCategory,
    item: ClothingItem,
    mat: THREE.Material,
    predicate: (yFrac: number, x: number, z: number, role: BoneRole, armW: number) => boolean,
    extrudeDist: number
  ): THREE.Object3D[] {
    const out: THREE.Object3D[] = [];
    const easeOffset = Math.max(0.0025, extrudeDist + (this.fitTuning.ease - 1.0) * 0.045);
    const dy = this.fitTuning.offsetY;

    for (const src of this.sourceMeshes) {
      if (src.isAccessoryOrHair) continue;
      const srcGeom = src.mesh.geometry;
      const posAttr = srcGeom.attributes.position;
      const normAttr = srcGeom.attributes.normal;
      if (!posAttr) continue;

      const count = posAttr.count;
      const keepVert = new Uint8Array(count);
      const hasRoles = src.isSkinned && src.vertexRoles.some((r) => r !== 'other');

      for (let i = 0; i < count; i++) {
        const px = src.posedPositions[i * 3];
        const py = src.posedPositions[i * 3 + 1] + dy;
        const pz = src.posedPositions[i * 3 + 2];
        const yFrac = py / this.height;
        const role: BoneRole = hasRoles ? src.vertexRoles[i] : 'other';
        const armW = hasRoles ? src.armWeights[i] : 0;
        if (predicate(yFrac, px, pz, role, armW)) {
          keepVert[i] = 1;
        }
      }

      // Keep triangles where ALL 3 vertices belong to this garment region (crisp clean seams!)
      const newIndices: number[] = [];
      for (let t = 0; t < src.indices.length; t += 3) {
        const a = src.indices[t];
        const b = src.indices[t + 1];
        const c = src.indices[t + 2];
        if (keepVert[a] && keepVert[b] && keepVert[c]) {
          newIndices.push(a, b, c);
        }
      }
      if (newIndices.length < 18) continue;

      // Clone geometry so original character mesh & materials stay 100% untouched
      const gClone = srcGeom.clone();
      // Clear any inherited multi-material groups so our filtered index buffer renders 100% intact
      gClone.clearGroups();
      const cPos = gClone.attributes.position as THREE.BufferAttribute;
      const cNorm = normAttr ? (gClone.attributes.normal as THREE.BufferAttribute) : null;

      // Compute uniform scale of source mesh so local-space normal extrusion equals true world meters!
      const sVec = new THREE.Vector3();
      src.mesh.getWorldScale(sVec);
      const avgWorldScale = Math.max(0.0001, (Math.abs(sVec.x) + Math.abs(sVec.y) + Math.abs(sVec.z)) / 3);
      const localExtrude = easeOffset / avgWorldScale;

      if (cNorm) {
        for (let i = 0; i < count; i++) {
          if (!keepVert[i]) continue;
          const nx = cNorm.getX(i), ny = cNorm.getY(i), nz = cNorm.getZ(i);
          const nLen = Math.hypot(nx, ny, nz);
          if (!isFinite(nLen) || nLen < 1e-5) continue;
          const px = cPos.getX(i) + (nx / nLen) * localExtrude;
          const py = cPos.getY(i) + (ny / nLen) * localExtrude;
          const pz = cPos.getZ(i) + (nz / nLen) * localExtrude;
          if (isFinite(px) && isFinite(py) && isFinite(pz)) {
            cPos.setXYZ(i, px, py, pz);
          }
        }
        cPos.needsUpdate = true;
      }

      // Auto-tile UVs nicely if missing
      if (!gClone.attributes.uv) {
        const uvs = new Float32Array(count * 2);
        for (let i = 0; i < count; i++) {
          uvs[i * 2] = src.posedPositions[i * 3] * 3.5;
          uvs[i * 2 + 1] = src.posedPositions[i * 3 + 1] * 3.5;
        }
        gClone.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
      }

      gClone.setIndex(newIndices);

      let garmentMesh: THREE.Mesh;
      if (src.isSkinned) {
        const origSkin = src.mesh as THREE.SkinnedMesh;
        const gSkin = new THREE.SkinnedMesh(gClone, mat);
        // Preserve bindMode & bind to the EXACT SAME LIVE SKELETON & bindMatrix!
        gSkin.bindMode = origSkin.bindMode;
        gSkin.bind(origSkin.skeleton, origSkin.bindMatrix);
        // Parent alongside the original SkinnedMesh so world transforms match identically!
        origSkin.parent?.add(gSkin);
        garmentMesh = gSkin;
      } else {
        garmentMesh = new THREE.Mesh(gClone, mat);
        src.mesh.parent?.add(garmentMesh);
        garmentMesh.position.copy(src.mesh.position);
        garmentMesh.rotation.copy(src.mesh.rotation);
        garmentMesh.scale.copy(src.mesh.scale);
      }

      garmentMesh.castShadow = true;
      garmentMesh.receiveShadow = true;
      garmentMesh.frustumCulled = false;
      garmentMesh.name = `garment_${cat}_${item.id}`;
      out.push(garmentMesh);
    }
    return out;
  }

  private clearWardrobe() {
    const disposedMats = new Set<THREE.Material>();
    const disposeObjectResources = (obj: THREE.Object3D) => {
      obj.traverse((child) => {
        const m = child as THREE.Mesh;
        if (m.geometry) m.geometry.dispose();
        if (m.material) {
          const mats = Array.isArray(m.material) ? m.material : [m.material];
          for (const mt of mats) {
            if (!disposedMats.has(mt)) {
              disposedMats.add(mt);
              mt.dispose();
            }
          }
        }
      });
    };
    for (const g of this.attachedGarments) {
      g.parent?.remove(g);
      disposeObjectResources(g);
    }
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

    const dy = this.fitTuning.offsetY;
    const h = this.height;

    const pushAll = (objs: THREE.Object3D[]) => {
      for (const o of objs) this.attachedGarments.push(o);
    };

    const categories = Object.keys(equipped) as ClothingCategory[];
    categories.forEach((cat) => {
      const item = equipped[cat];
      if (!item) return;
      const mat = this.createGarmentMaterial(item);
      const lowName = item.name.toLowerCase();

      if (cat === 'underwear') {
        pushAll(
          this.buildConformalGarment(cat, item, mat, (y, x, _z, role, armW) => {
            if (armW > 0.25) return false;
            if (role !== 'other' && role !== 'hips' && role !== 'thigh') return false;
            return y >= 0.415 && y <= 0.545 && Math.abs(x) < 0.205;
          }, 0.004)
        );
      }

      if (cat === 'bras') {
        pushAll(
          this.buildConformalGarment(cat, item, mat, (y, x, _z, role, armW) => {
            if (armW > 0.28) return false;
            if (role !== 'other' && role !== 'torso') return false;
            return y >= 0.645 && y <= 0.745 && Math.abs(x) < 0.19;
          }, 0.005)
        );
      }

      if (cat === 'shirts_blouses') {
        const longSleeve = /long|flannel|raglan|bell-sleeve|mesh/.test(lowName);
        pushAll(
          this.buildConformalGarment(cat, item, mat, (y, x, z, role, armW) => {
            if (role === 'head' || role === 'neck' || role === 'hips' || role === 'thigh' || role === 'shin' || role === 'foot' || role === 'hand') return false;
            // Clean curved neckline scoop in front!
            const neckCut = z > 0.04 ? 0.775 - (0.04 - Math.min(0.04, Math.abs(x) * 0.3)) : 0.79;
            if (y < 0.56 || y > neckCut) return false;
            if (!longSleeve && armW > 0.48) return false;
            if (role === 'arm' && !longSleeve && y < 0.66) return false;
            if (role === 'other' && Math.abs(x) > (longSleeve ? 0.28 : 0.195)) return false;
            return true;
          }, 0.0085)
        );
      }

      if (cat === 'hoodies_coats') {
        const isCoat = /coat|trench|duster|parka|cloak/.test(lowName);
        pushAll(
          this.buildConformalGarment(cat, item, mat, (y, x, _z, role) => {
            if (role === 'head' || role === 'hand' || role === 'shin' || role === 'foot') return false;
            const minY = isCoat ? 0.36 : 0.51;
            if (y < minY || y > 0.805) return false;
            if (role === 'other' && Math.abs(x) > 0.30) return false;
            return true;
          }, 0.0145)
        );
      }

      if (cat === 'pants_skirts') {
        const isSkirt = /skirt|kilt/.test(lowName);
        if (isSkirt) {
          const minY = lowName.includes('maxi') ? 0.14 : lowName.includes('midi') ? 0.26 : 0.35;
          pushAll(
            this.buildConformalGarment(cat, item, mat, (y, x, _z, role, armW) => {
              if (armW > 0.22 || role === 'hand' || role === 'arm' || role === 'head' || role === 'foot') return false;
              return y >= minY && y <= 0.585 && Math.abs(x) < 0.24;
            }, 0.012)
          );
        } else {
          // Pants: STRICTLY hips + thighs + shins — ZERO arms/hands so hand NEVER rips holes in hip!
          pushAll(
            this.buildConformalGarment(cat, item, mat, (y, x, _z, role, armW) => {
              if (armW > 0.25 || role === 'hand' || role === 'arm' || role === 'torso' || role === 'head' || role === 'foot') return false;
              if (y < 0.068 || y > 0.58) return false;
              if (role === 'other' && Math.abs(x) > 0.215 && y > 0.38) return false;
              return true;
            }, 0.0085)
          );
        }
      }

      if (cat === 'dresses') {
        pushAll(
          this.buildConformalGarment(cat, item, mat, (y, x, z, role, armW) => {
            if (armW > 0.3 || role === 'hand' || role === 'arm' || role === 'head' || role === 'foot') return false;
            const neckCut = z > 0.04 ? 0.77 : 0.785;
            if (y < 0.24 || y > neckCut) return false;
            if (role === 'other' && Math.abs(x) > 0.22) return false;
            return true;
          }, 0.0105)
        );
      }

      if (cat === 'shoes') {
        const isBoot = lowName.includes('boot');
        pushAll(
          this.buildConformalGarment(cat, item, mat, (y, _x, _z, role, armW) => {
            if (armW > 0.1 || role === 'hand' || role === 'arm' || role === 'torso' || role === 'head') return false;
            return y >= -0.02 && y <= (isBoot ? 0.22 : 0.092);
          }, 0.009)
        );
      }

      if (cat === 'piercings') {
        const accentMat = new THREE.MeshStandardMaterial({ color: item.accentHex, roughness: 0.16, metalness: 0.94 });
        const pg = new THREE.Group();
        const septum = new THREE.Mesh(new THREE.TorusGeometry(0.012, 0.003, 8, 16), accentMat);
        septum.position.set(0, h * 0.895 + dy, 0.115);
        pg.add(septum);
        [-0.088, 0.088].forEach((ox) => {
          const stud = new THREE.Mesh(new THREE.SphereGeometry(0.01, 10, 10), accentMat);
          stud.position.set(ox, h * 0.905 + dy, 0.0);
          pg.add(stud);
        });
        this.wardrobeGroup.add(pg);
        this.attachedGarments.push(pg);
      }

      if (cat === 'purses') {
        const accentMat = new THREE.MeshStandardMaterial({ color: item.accentHex, roughness: 0.25, metalness: 0.8 });
        const bg = new THREE.Group();
        const bx = 0.25;
        const by = h * 0.49 + dy;
        const bag = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.18, 0.08), mat);
        bag.position.set(bx, by, 0.03);
        bg.add(bag);
        const clasp = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.028, 0.02), accentMat);
        clasp.position.set(bx, by + 0.02, 0.075);
        bg.add(clasp);
        const strap = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.01, 8, 24, Math.PI), accentMat);
        strap.position.set(bx - 0.04, by + 0.17, 0.02);
        strap.rotation.z = -0.35;
        bg.add(strap);
        this.wardrobeGroup.add(bg);
        this.attachedGarments.push(bg);
      }
    });

    console.info('[CharacterRig] Applied SkinnedMesh garments', {
      items: categories.filter((c) => equipped[c]),
      meshesCreated: this.attachedGarments.length,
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
    } else if (isMoving) {
      this.fallbackWalkPhase += delta * 8.5;
      const bob = Math.abs(Math.sin(this.fallbackWalkPhase)) * 0.028;
      this.modelGroup.position.y = bob;
      this.wardrobeGroup.position.y = bob;
    } else {
      this.modelGroup.position.y *= 0.85;
      this.wardrobeGroup.position.y *= 0.85;
    }

    // Also keep any static non-skinned accessory mesh aligned with primaryObj
    if (this.primaryObj && this.wardrobeGroup.scale.y !== this.fitTuning.verticalScale) {
      this.wardrobeGroup.scale.y = this.fitTuning.verticalScale;
    }
  }

  private clearModel() {
    this.clearWardrobe();
    this.mixer = null;
    this.idleAction = null;
    this.walkAction = null;
    this.primaryObj = null;
    this.sourceMeshes = [];
    while (this.modelGroup.children.length > 0) this.modelGroup.remove(this.modelGroup.children[0]);
  }
}
