import * as THREE from 'three';
import { OBJLoader } from 'three/examples/jsm/loaders/OBJLoader.js';
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import type { CharacterUpload, ClothingCategory, ClothingItem, FitTuning } from '../types';
import { getFabricRoughnessTexture, getFabricTexture } from './textures';

interface GlbGarmentEntry {
  id: string;
  label: string;
  file: string;
  region: string;
  category: ClothingCategory;
}

interface GlbBoneSync {
  garmentBone: THREE.Bone;
  liveBone: THREE.Bone;
  isHips: boolean;
  restGarmentPos: THREE.Vector3;
  restLivePos: THREE.Vector3;
  posScale: number;
  restGarmentQuat: THREE.Quaternion;
  restLiveQuatInv: THREE.Quaternion;
}

function normalizeBoneName(name: string): string {
  return name.toLowerCase().replace(/^mixamorig:?/, '').replace(/[^a-z0-9]/g, '');
}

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

interface AnatFrame {
  origin: THREE.Vector3;
  right: THREE.Vector3;
  forward: THREE.Vector3;
  bMinY: number;
  bScale: number;
  bindMatrixInv: THREE.Matrix4;
}

interface SourceBodyMesh {
  mesh: THREE.Mesh;
  isSkinned: boolean;
  /** Posed vertex positions in modelGroup-local space (height 0..1.72m) */
  posedPositions: Float32Array;
  /** Bind-pose anatomical positions (u=left-right from spine, y=0..1.72m, w=back-to-front) for razor-symmetrical garment cuts! */
  anatPositions: Float32Array;
  /** Exact bind-pose frame transform for mapping procedural skirts/dress hems back to SkinnedMesh local space */
  anatFrame?: AnatFrame;
  /** Dominant bone role per vertex (only populated for SkinnedMesh) */
  vertexRoles: BoneRole[];
  /** Arm/hand total weight per vertex (used to exclude hanging arms from torso/hips/pants!) */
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
  private gltfLoader = new GLTFLoader();
  private glbManifest: GlbGarmentEntry[] = [];
  private glbCache = new Map<string, THREE.Group>();
  private glbBoneSyncs: GlbBoneSync[] = [];
  private outfitGen = 0;
  private outfitStatus = 'Ready — select a garment to try on';
  private onOutfitStatus?: (msg: string) => void;

  constructor(onOutfitStatus?: (msg: string) => void) {
    this.onOutfitStatus = onOutfitStatus;
    this.root.add(this.modelGroup);
    this.root.add(this.wardrobeGroup);
    void this.loadGlbManifest();
  }

  public getOutfitStatus(): string {
    return this.outfitStatus;
  }

  private reportOutfitStatus(msg: string) {
    this.outfitStatus = msg;
    this.onOutfitStatus?.(msg);
  }

  private async loadGlbManifest(): Promise<void> {
    try {
      const res = await fetch('/clothes/manifest.json');
      if (!res.ok) return;
      const data = await res.json();
      if (Array.isArray(data)) {
        this.glbManifest = data as GlbGarmentEntry[];
        console.info(`[CharacterRig] Loaded ${this.glbManifest.length} real fitted .glb garments from /clothes/manifest.json`);
        if (this.isLoaded && Object.keys(this.lastEquipped).length > 0) {
          this.applyOutfit(this.lastEquipped, this.fitTuning);
        }
      }
    } catch {
      // No fitted .glb manifest yet — silently fall back
    }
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
    let missingColorCount = 0;
    primaryObj.traverse((child) => {
      if (!(child as THREE.Mesh).isMesh) return;
      const mesh = child as THREE.Mesh;
      mesh.castShadow = true;
      mesh.receiveShadow = true;

      const upgradeMat = (m: THREE.Material): THREE.Material => {
        const std = m as THREE.MeshStandardMaterial & THREE.MeshPhongMaterial;
        const embeddedMap = std?.map ?? null;
        if (!baseColorTex && !embeddedMap) missingColorCount += 1;
        if (baseColorTex || normalTex || metallicTex || roughTex) {
          const finalMap = baseColorTex ?? embeddedMap ?? undefined;
          return new THREE.MeshStandardMaterial({
            color: finalMap ? '#ffffff' : (std?.color ? std.color.clone() : new THREE.Color('#e4bfa3')),
            map: finalMap,
            normalMap: normalTex ?? std?.normalMap ?? undefined,
            metalnessMap: metallicTex ?? undefined,
            metalness: metallicTex ? 1.0 : 0.04,
            roughnessMap: roughTex ?? undefined,
            roughness: roughTex ? 1.0 : 0.62,
            side: THREE.DoubleSide,
          });
        }
        if (std && std.color) {
          // Ensure dark/untextured materials still receive balanced lighting without blowing out pure white
          if (!embeddedMap && std.color.getHex() === 0xffffff) {
            const clone = std.clone();
            clone.color.set('#e4bfa3');
            clone.side = THREE.DoubleSide;
            return clone;
          }
          std.side = THREE.DoubleSide;
          return std;
        }
        return new THREE.MeshStandardMaterial({ color: '#e4bfa3', roughness: 0.62, metalness: 0.02, side: THREE.DoubleSide });
      };

      mesh.material = Array.isArray(mesh.material)
        ? mesh.material.map(upgradeMat)
        : upgradeMat(mesh.material);
    });
    if (missingColorCount > 0 && !baseColorTex) {
      console.warn(`[CharacterRig] ${missingColorCount} mesh(es) have no BaseColor map — attach your BaseColor PNG in Setup if your character looks plain.`);
    }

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
      const anatPositions = new Float32Array(count * 3);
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

      // Build exact symmetrical BIND-POSE anatomical frame from skeleton boneInverses
      let builtAnat = false;
      let anatFrame: AnatFrame | undefined;
      if (isSkinned) {
        const sm = mesh as THREE.SkinnedMesh;
        const bones = sm.skeleton.bones;
        const invs = sm.skeleton.boneInverses;
        const findBone = (re: RegExp) => bones.findIndex((b) => re.test(b.name.toLowerCase()));
        const getBindPos = (idx: number) =>
          idx >= 0 && invs[idx] ? new THREE.Vector3().setFromMatrixPosition(invs[idx].clone().invert()) : null;

        const pHips = getBindPos(findBone(/hips|pelvis/));
        const pLArm = getBindPos(findBone(/leftarm|leftupperarm/)) ?? getBindPos(findBone(/leftshoulder/));
        const pRArm = getBindPos(findBone(/rightarm|rightupperarm/)) ?? getBindPos(findBone(/rightshoulder/));
        const pLFoot = getBindPos(findBone(/leftfoot/));
        const pLToe = getBindPos(findBone(/lefttoebase|lefttoe/));

        if (pHips && pLArm && pRArm) {
          const right = pRArm.clone().sub(pLArm).setY(0);
          if (right.lengthSq() > 1e-6) {
            right.normalize();
            const up = new THREE.Vector3(0, 1, 0);
            const forward = new THREE.Vector3().crossVectors(up, right).normalize();
            // Double-check forward sign using toes when available
            if (pLFoot && pLToe && pLToe.clone().sub(pLFoot).dot(forward) < 0) {
              forward.negate();
            }
            let bMinY = Infinity;
            let bMaxY = -Infinity;
            for (let i = 0; i < count; i++) {
              v.fromBufferAttribute(pos, i).applyMatrix4(sm.bindMatrix);
              if (v.y < bMinY) bMinY = v.y;
              if (v.y > bMaxY) bMaxY = v.y;
            }
            const bScale = bMaxY - bMinY > 1e-4 ? this.height / (bMaxY - bMinY) : 1;
            const d = new THREE.Vector3();
            for (let i = 0; i < count; i++) {
              v.fromBufferAttribute(pos, i).applyMatrix4(sm.bindMatrix);
              d.copy(v).sub(pHips);
              anatPositions[i * 3] = d.dot(right) * bScale;
              anatPositions[i * 3 + 1] = (v.y - bMinY) * bScale;
              anatPositions[i * 3 + 2] = d.dot(forward) * bScale;
            }
            anatFrame = {
              origin: pHips.clone(),
              right: right.clone(),
              forward: forward.clone(),
              bMinY,
              bScale,
              bindMatrixInv: sm.bindMatrix.clone().invert(),
            };
            builtAnat = true;
          }
        }
      }
      if (!builtAnat) {
        anatPositions.set(posedPositions);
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
        anatPositions,
        anatFrame,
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
    const roughMap = getFabricRoughnessTexture(item.materialStyle);

    const props: THREE.MeshStandardMaterialParameters = {
      map: tex,
      bumpMap: bump,
      bumpScale: 0.009,
      roughnessMap: roughMap,
      color: '#ffffff',
      side: THREE.DoubleSide,
      roughness: 1.0,
      metalness: 0.03,
      transparent: false,
      opacity: 1.0,
      depthWrite: true,
      polygonOffset: true,
      polygonOffsetFactor: -4,
      polygonOffsetUnits: -4,
    };
    switch (item.materialStyle) {
      case 'leather': props.roughness = 0.82; props.metalness = 0.16; props.bumpScale = 0.015; break;
      case 'satin': props.roughness = 0.80; props.metalness = 0.18; props.bumpScale = 0.004; break;
      case 'velvet': props.roughness = 1.0; props.metalness = 0.04; props.bumpScale = 0.014; break;
      case 'denim': props.roughness = 0.96; props.metalness = 0.02; props.bumpScale = 0.018; break;
      case 'lace': props.roughness = 0.92; props.bumpScale = 0.016; break;
      case 'metal': props.roughness = 0.50; props.metalness = 0.92; props.color = item.accentHex; break;
      case 'knit': props.roughness = 1.0; props.metalness = 0.02; props.bumpScale = 0.020; break;
    }
    return new THREE.MeshStandardMaterial(props);
  }

  /**
   * Builds a PERFECT skin-hugging, 100%-animation-synced garment by cloning the character's own
   * geometry & bone weights, filtering strictly to anatomical vertices, slicing straddling triangles
   * cleanly along exact horizontal/curved hemline planes (ZERO sawtooth edges!), and dropping stray
   * disconnected floating triangle islands!
   */
  private buildConformalGarment(
    cat: ClothingCategory,
    item: ClothingItem,
    mat: THREE.Material,
    predicate: (yFrac: number, x: number, z: number, role: BoneRole, armW: number) => boolean,
    extrudeDist: number,
    clipBounds?: {
      minYFn?: (x: number, z: number) => number;
      maxYFn?: (x: number, z: number) => number;
      maxAbsXFn?: (yFrac: number, z: number) => number;
      flareFn?: (yFrac: number, x: number, z: number) => number;
      uvScale?: number;
    }
  ): THREE.Object3D[] {
    const out: THREE.Object3D[] = [];
    const easeOffset = Math.max(0.004, extrudeDist + (this.fitTuning.ease - 1.0) * 0.042);
    const dy = this.fitTuning.offsetY;
    const uvScale = clipBounds?.uvScale ?? 2.2;

    for (const src of this.sourceMeshes) {
      if (src.isAccessoryOrHair) continue;
      const srcGeom = src.mesh.geometry;
      const posAttr = srcGeom.attributes.position;
      const normAttr = srcGeom.attributes.normal;
      const sIdxAttr = srcGeom.attributes.skinIndex;
      const sWAttr = srcGeom.attributes.skinWeight;
      if (!posAttr) continue;

      const count = posAttr.count;
      const hasRoles = src.isSkinned && src.vertexRoles.some((r) => r !== 'other');

      const sVec = new THREE.Vector3();
      src.mesh.getWorldScale(sVec);
      const avgWorldScale = Math.max(0.0001, (Math.abs(sVec.x) + Math.abs(sVec.y) + Math.abs(sVec.z)) / 3);
      const localExtrude = easeOffset / avgWorldScale;

      // Average normals across coincident UV-seam vertices so extrusion never splits open seams!
      const cutPos = src.anatPositions;
      const smoothN = new Float32Array(count * 3);
      if (normAttr) {
        const accum = new Map<string, [number, number, number]>();
        for (let i = 0; i < count; i++) {
          const k = `${Math.round(cutPos[i * 3] * 400)},${Math.round(cutPos[i * 3 + 1] * 400)},${Math.round(cutPos[i * 3 + 2] * 400)}`;
          let a = accum.get(k);
          if (!a) {
            a = [0, 0, 0];
            accum.set(k, a);
          }
          a[0] += normAttr.getX(i);
          a[1] += normAttr.getY(i);
          a[2] += normAttr.getZ(i);
        }
        for (let i = 0; i < count; i++) {
          const k = `${Math.round(cutPos[i * 3] * 400)},${Math.round(cutPos[i * 3 + 1] * 400)},${Math.round(cutPos[i * 3 + 2] * 400)}`;
          const a = accum.get(k)!;
          const len = Math.hypot(a[0], a[1], a[2]) || 1;
          smoothN[i * 3] = a[0] / len;
          smoothN[i * 3 + 1] = a[1] / len;
          smoothN[i * 3 + 2] = a[2] / len;
        }
      }

      // Determine vertices strictly eligible by bone-role / bind-pose anatomical coordinates!
      const keepVert = new Uint8Array(count);
      for (let i = 0; i < count; i++) {
        const px = cutPos[i * 3];
        const py = cutPos[i * 3 + 1] + dy;
        const pz = cutPos[i * 3 + 2];
        const yFrac = py / this.height;
        const role: BoneRole = hasRoles ? src.vertexRoles[i] : 'other';
        const armW = hasRoles ? src.armWeights[i] : 0;
        if (predicate(yFrac, px, pz, role, armW)) {
          keepVert[i] = 1;
        }
      }

      // Dynamic output buffers supporting exact edge-split seam vertices!
      const outPos: number[] = [];
      const outNorm: number[] = [];
      const outUv: number[] = [];
      const outSkinIdx: number[] = [];
      const outSkinW: number[] = [];

      interface ClippedVert {
        px: number; py: number; pz: number; // local space (extruded)
        wx: number; wy: number; wz: number; // bind-pose anatomical space (u, y, w)
        nx: number; ny: number; nz: number;
        u: number; v: number;
        si: [number, number, number, number];
        sw: [number, number, number, number];
      }

      const makeVert = (idx: number): ClippedVert => {
        let nx = 0, ny = 1, nz = 0;
        if (normAttr) {
          nx = smoothN[idx * 3];
          ny = smoothN[idx * 3 + 1];
          nz = smoothN[idx * 3 + 2];
        }
        const wx = cutPos[idx * 3];
        const wy = cutPos[idx * 3 + 1] + dy;
        const wz = cutPos[idx * 3 + 2];
        const yFrac = wy / this.height;
        const extraFlare = clipBounds?.flareFn ? clipBounds.flareFn(yFrac, wx, wz) / avgWorldScale : 0;
        const totalOff = localExtrude + extraFlare;

        const px = posAttr.getX(idx) + nx * totalOff;
        const py = posAttr.getY(idx) + ny * totalOff;
        const pz = posAttr.getZ(idx) + nz * totalOff;

        // Clean cylindrical garment UVs centered on bind-pose spine!
        const u = (Math.atan2(wx, wz) / (Math.PI * 2) + 0.5) * uvScale;
        const v = wy * uvScale;
        const si: [number, number, number, number] = sIdxAttr
          ? [sIdxAttr.getX(idx), sIdxAttr.getY(idx), sIdxAttr.getZ(idx), sIdxAttr.getW(idx)]
          : [0, 0, 0, 0];
        const sw: [number, number, number, number] = sWAttr
          ? [sWAttr.getX(idx), sWAttr.getY(idx), sWAttr.getZ(idx), sWAttr.getW(idx)]
          : [1, 0, 0, 0];
        return { px, py, pz, wx, wy, wz, nx, ny, nz, u, v, si, sw };
      };

      const lerpVert = (a: ClippedVert, b: ClippedVert, t: number): ClippedVert => {
        const nx = a.nx + (b.nx - a.nx) * t;
        const ny = a.ny + (b.ny - a.ny) * t;
        const nz = a.nz + (b.nz - a.nz) * t;
        const len = Math.hypot(nx, ny, nz) || 1;
        // Blend dominant skin influences cleanly from closer endpoint
        const dom = t < 0.5 ? a : b;
        // Guard UV seam wraparound across atan2 -pi/+pi
        let uB = b.u;
        if (Math.abs(uB - a.u) > uvScale * 0.5) uB += uB < a.u ? uvScale : -uvScale;
        return {
          px: a.px + (b.px - a.px) * t,
          py: a.py + (b.py - a.py) * t,
          pz: a.pz + (b.pz - a.pz) * t,
          wx: a.wx + (b.wx - a.wx) * t,
          wy: a.wy + (b.wy - a.wy) * t,
          wz: a.wz + (b.wz - a.wz) * t,
          nx: nx / len,
          ny: ny / len,
          nz: nz / len,
          u: a.u + (uB - a.u) * t,
          v: a.v + (b.v - a.v) * t,
          si: dom.si,
          sw: dom.sw,
        };
      };

      // Sutherland-Hodgman polygon clipper against signed distance fn d(v) >= 0
      const clipPoly = (poly: ClippedVert[], distFn: (v: ClippedVert) => number): ClippedVert[] => {
        if (poly.length < 3) return [];
        const res: ClippedVert[] = [];
        for (let i = 0; i < poly.length; i++) {
          const cur = poly[i];
          const prev = poly[(i + poly.length - 1) % poly.length];
          const dc = distFn(cur);
          const dp = distFn(prev);
          const cIn = dc >= 0;
          const pIn = dp >= 0;
          if (cIn) {
            if (!pIn) {
              const t = dp / (dp - dc);
              res.push(lerpVert(prev, cur, Math.max(0, Math.min(1, t))));
            }
            res.push(cur);
          } else if (pIn) {
            const t = dp / (dp - dc);
            res.push(lerpVert(prev, cur, Math.max(0, Math.min(1, t))));
          }
        }
        return res;
      };

      const pushVert = (v: ClippedVert) => {
        outPos.push(v.px, v.py, v.pz);
        outNorm.push(v.nx, v.ny, v.nz);
        outUv.push(v.u, v.v);
        if (src.isSkinned) {
          outSkinIdx.push(v.si[0], v.si[1], v.si[2], v.si[3]);
          outSkinW.push(v.sw[0], v.sw[1], v.sw[2], v.sw[3]);
        }
      };

      for (let t = 0; t < src.indices.length; t += 3) {
        const ia = src.indices[t];
        const ib = src.indices[t + 1];
        const ic = src.indices[t + 2];
        const inCount = keepVert[ia] + keepVert[ib] + keepVert[ic];
        // Allow straddling triangles when we have exact clipping bounds so borders stay razor-smooth!
        if (clipBounds?.maxAbsXFn ? inCount < 2 : inCount < 3) continue;

        let poly: ClippedVert[] = [makeVert(ia), makeVert(ib), makeVert(ic)];
        if (clipBounds?.minYFn) {
          const fn = clipBounds.minYFn;
          poly = clipPoly(poly, (v) => v.wy / this.height - fn(v.wx, v.wz));
        }
        if (clipBounds?.maxYFn && poly.length >= 3) {
          const fn = clipBounds.maxYFn;
          poly = clipPoly(poly, (v) => fn(v.wx, v.wz) - v.wy / this.height);
        }
        if (clipBounds?.maxAbsXFn && poly.length >= 3) {
          const fn = clipBounds.maxAbsXFn;
          poly = clipPoly(poly, (v) => fn(v.wy / this.height, v.wz) - Math.abs(v.wx));
        }
        if (poly.length < 3) continue;

        for (let k = 1; k < poly.length - 1; k++) {
          pushVert(poly[0]);
          pushVert(poly[k]);
          pushVert(poly[k + 1]);
        }
      }

      const triCount = Math.floor(outPos.length / 9);
      if (triCount < 6) continue;

      // Connected-component pruning by quantized vertex key to remove stray floating triangle slivers!
      const parent = new Int32Array(triCount);
      for (let i = 0; i < triCount; i++) parent[i] = i;
      const find = (x: number): number => {
        while (parent[x] !== x) { parent[x] = parent[parent[x]]; x = parent[x]; }
        return x;
      };
      const union = (a: number, b: number) => {
        const ra = find(a), rb = find(b);
        if (ra !== rb) parent[ra] = rb;
      };
      const vertToTri = new Map<string, number>();
      for (let ti = 0; ti < triCount; ti++) {
        for (let c = 0; c < 3; c++) {
          const o = (ti * 3 + c) * 3;
          const key = `${Math.round(outPos[o] * 500)},${Math.round(outPos[o + 1] * 500)},${Math.round(outPos[o + 2] * 500)}`;
          const prev = vertToTri.get(key);
          if (prev !== undefined) union(ti, prev);
          else vertToTri.set(key, ti);
        }
      }
      const compSizes = new Map<number, number>();
      let maxComp = 0;
      for (let ti = 0; ti < triCount; ti++) {
        const r = find(ti);
        const s = (compSizes.get(r) ?? 0) + 1;
        compSizes.set(r, s);
        if (s > maxComp) maxComp = s;
      }
      const minKeepComp = Math.max(8, Math.floor(maxComp * 0.08));

      const fPos: number[] = [];
      const fNorm: number[] = [];
      const fUv: number[] = [];
      const fSI: number[] = [];
      const fSW: number[] = [];
      for (let ti = 0; ti < triCount; ti++) {
        if ((compSizes.get(find(ti)) ?? 0) < minKeepComp) continue;
        for (let c = 0; c < 3; c++) {
          const vi = ti * 3 + c;
          fPos.push(outPos[vi * 3], outPos[vi * 3 + 1], outPos[vi * 3 + 2]);
          fNorm.push(outNorm[vi * 3], outNorm[vi * 3 + 1], outNorm[vi * 3 + 2]);
          fUv.push(outUv[vi * 2], outUv[vi * 2 + 1]);
          if (src.isSkinned) {
            fSI.push(outSkinIdx[vi * 4], outSkinIdx[vi * 4 + 1], outSkinIdx[vi * 4 + 2], outSkinIdx[vi * 4 + 3]);
            fSW.push(outSkinW[vi * 4], outSkinW[vi * 4 + 1], outSkinW[vi * 4 + 2], outSkinW[vi * 4 + 3]);
          }
        }
      }
      if (fPos.length < 18) continue;

      const gClean = new THREE.BufferGeometry();
      gClean.setAttribute('position', new THREE.Float32BufferAttribute(fPos, 3));
      gClean.setAttribute('normal', new THREE.Float32BufferAttribute(fNorm, 3));
      gClean.setAttribute('uv', new THREE.Float32BufferAttribute(fUv, 2));
      if (src.isSkinned && sIdxAttr && sWAttr) {
        gClean.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(fSI, 4));
        gClean.setAttribute('skinWeight', new THREE.Float32BufferAttribute(fSW, 4));
      }

      let garmentMesh: THREE.Mesh;
      if (src.isSkinned) {
        const origSkin = src.mesh as THREE.SkinnedMesh;
        const gSkin = new THREE.SkinnedMesh(gClean, mat);
        gSkin.bindMode = origSkin.bindMode;
        gSkin.bind(origSkin.skeleton, origSkin.bindMatrix);
        origSkin.parent?.add(gSkin);
        garmentMesh = gSkin;
      } else {
        garmentMesh = new THREE.Mesh(gClean, mat);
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

  /** Builds real rounded sculpted sneakers / boots (NOT shrink-wrapped bare toes!) */
  private buildSculptedShoes(item: ClothingItem, mat: THREE.Material, isBoot: boolean): THREE.Object3D[] {
    const out: THREE.Object3D[] = [];
    const soleMat = new THREE.MeshStandardMaterial({ color: item.storeId === 'raven_thorn' ? '#18181b' : '#f1f5f9', roughness: 0.78 });
    const trimMat = new THREE.MeshStandardMaterial({ color: item.accentHex, roughness: 0.5 });

    // Measure left & right foot footprints in posed modelGroup-local space
    const leftPts: THREE.Vector3[] = [];
    const rightPts: THREE.Vector3[] = [];
    for (const src of this.sourceMeshes) {
      if (src.isAccessoryOrHair) continue;
      const n = src.posedPositions.length / 3;
      for (let i = 0; i < n; i++) {
        const x = src.posedPositions[i * 3];
        const y = src.posedPositions[i * 3 + 1];
        const z = src.posedPositions[i * 3 + 2];
        if (y <= this.height * 0.068) {
          if (x >= 0) leftPts.push(new THREE.Vector3(x, y, z));
          else rightPts.push(new THREE.Vector3(x, y, z));
        }
      }
    }

    const createOneShoe = (pts: THREE.Vector3[], sideLabel: string) => {
      if (pts.length < 4) return;
      const box = new THREE.Box3().setFromPoints(pts);
      const center = new THREE.Vector3();
      const size = new THREE.Vector3();
      box.getCenter(center);
      box.getSize(size);

      const shoeW = Math.max(0.088, size.x * 1.16);
      const shoeL = Math.max(0.225, size.z * 1.15);
      const soleH = isBoot ? 0.036 : 0.028;

      const shape = new THREE.Shape();
      const hw = shoeW / 2;
      const hl = shoeL / 2;
      shape.moveTo(0, -hl);
      shape.bezierCurveTo(hw * 0.9, -hl, hw, -hl * 0.35, hw * 0.98, hl * 0.45);
      shape.bezierCurveTo(hw * 0.95, hl * 1.02, hw * 0.45, hl, 0, hl);
      shape.bezierCurveTo(-hw * 0.45, hl, -hw * 0.95, hl * 1.02, -hw * 0.98, hl * 0.45);
      shape.bezierCurveTo(-hw, -hl * 0.35, -hw * 0.9, -hl, 0, -hl);

      const sg = new THREE.Group();
      sg.name = `shoe_${sideLabel}_${item.id}`;
      sg.position.set(center.x, Math.max(0, box.min.y) + this.fitTuning.offsetY, center.z);

      // Thick rubber sole
      const soleGeo = new THREE.ExtrudeGeometry(shape, { depth: soleH, bevelEnabled: true, bevelThickness: 0.005, bevelSize: 0.004, bevelSegments: 2 });
      soleGeo.rotateX(-Math.PI / 2);
      const sole = new THREE.Mesh(soleGeo, soleMat);
      sole.castShadow = true;
      sg.add(sole);

      // Rounded shoe upper (contoured vamp & toe box covering toes cleanly!)
      const upperGeo = new THREE.ExtrudeGeometry(shape, { depth: isBoot ? 0.145 : 0.072, bevelEnabled: true, bevelThickness: 0.014, bevelSize: -0.005, bevelSegments: 3 });
      upperGeo.rotateX(-Math.PI / 2);
      const upper = new THREE.Mesh(upperGeo, mat);
      upper.position.y = soleH;
      upper.castShadow = true;
      sg.add(upper);

      // Rounded front toe bumper dome
      const toeDome = new THREE.Mesh(new THREE.SphereGeometry(hw * 0.92, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.55), mat);
      toeDome.scale.set(1.0, 0.72, 1.35);
      toeDome.position.set(0, soleH + 0.02, hl * 0.36);
      sg.add(toeDome);

      // Accent stripe / lacing panel across top of foot
      for (let l = 0; l < 3; l++) {
        const lace = new THREE.Mesh(new THREE.BoxGeometry(shoeW * 0.52, 0.008, 0.014), trimMat);
        lace.position.set(0, soleH + 0.088, hl * 0.16 - l * 0.032);
        lace.rotation.x = 0.25;
        sg.add(lace);
      }

      // Boot shaft or sneaker ankle collar
      const shaftH = isBoot ? 0.18 : 0.045;
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(hw * 0.64, hw * 0.72, shaftH, 18), mat);
      shaft.position.set(0, soleH + 0.075 + shaftH / 2, -hl * 0.22);
      shaft.castShadow = true;
      sg.add(shaft);
      const collar = new THREE.Mesh(new THREE.TorusGeometry(hw * 0.66, 0.011, 8, 18), trimMat);
      collar.rotation.x = Math.PI / 2;
      collar.position.set(0, soleH + 0.075 + shaftH, -hl * 0.22);
      sg.add(collar);

      this.wardrobeGroup.add(sg);
      out.push(sg);
    };

    createOneShoe(leftPts, 'L');
    createOneShoe(rightPts, 'R');
    return out;
  }

  /**
   * Builds a REAL continuous, solid, opaque skirt SkinnedMesh (A-line, mini, midi, maxi, pleated kilt, or pencil)
   * fitted directly to the character's bind-pose waist & hip rings — ZERO butt crack, ZERO crotch split, ZERO see-through!
   */
  private buildRealSkirt(
    cat: ClothingCategory,
    item: ClothingItem,
    mat: THREE.Material,
    opts: { minYFrac: number; maxYFrac: number; flare: number; pleated: boolean; pencil: boolean }
  ): THREE.Object3D[] {
    const out: THREE.Object3D[] = [];
    const src = this.sourceMeshes.find((m) => m.isSkinned && !m.isAccessoryOrHair && m.anatFrame);
    if (!src || !src.anatFrame) return out;

    const frame = src.anatFrame;
    const origSkin = src.mesh as THREE.SkinnedMesh;
    const bones = origSkin.skeleton.bones;
    const findBoneIdx = (re: RegExp) => bones.findIndex((b) => re.test(b.name.toLowerCase()));
    const iHips = Math.max(0, findBoneIdx(/hips|pelvis/));
    const iLUp = findBoneIdx(/leftupleg|leftthigh|leftupperleg/);
    const iRUp = findBoneIdx(/rightupleg|rightthigh|rightupperleg/);

    const dy = this.fitTuning.offsetY;
    const easeExtra = (this.fitTuning.ease - 1.0) * 0.06;
    const ap = src.anatPositions;
    const count = ap.length / 3;

    // Measure exact non-arm horizontal cross-section envelope across the waist..hip band
    const measureRing = (yFracTarget: number) => {
      let mnU = Infinity, mxU = -Infinity, mnW = Infinity, mxW = -Infinity;
      for (let i = 0; i < count; i++) {
        if (src.armWeights[i] > 0.5) continue;
        const yf = (ap[i * 3 + 1] + dy) / this.height;
        if (Math.abs(yf - yFracTarget) > 0.022) continue;
        const u = ap[i * 3];
        const w = ap[i * 3 + 2];
        if (u < mnU) mnU = u;
        if (u > mxU) mxU = u;
        if (w < mnW) mnW = w;
        if (w > mxW) mxW = w;
      }
      if (!isFinite(mnU)) return { cu: 0, cw: 0, ru: 0.19, rw: 0.135 };
      return {
        cu: (mnU + mxU) * 0.5,
        cw: (mnW + mxW) * 0.5,
        ru: Math.max(0.14, (mxU - mnU) * 0.5),
        rw: Math.max(0.11, (mxW - mnW) * 0.5),
      };
    };

    const rWaist = measureRing(opts.maxYFrac);
    const rHighHip = measureRing(Math.max(opts.minYFrac, opts.maxYFrac - 0.045));
    const rFullHip = measureRing(Math.min(opts.maxYFrac - 0.06, 0.475));

    const segs = 56;
    const rings = 14;
    const positions: number[] = [];
    const uvs: number[] = [];
    const skinIdx: number[] = [];
    const skinW: number[] = [];
    const indices: number[] = [];

    const pBind = new THREE.Vector3();
    const pleatCount = 16;

    for (let ry = 0; ry <= rings; ry++) {
      const t = ry / rings; // 0 = waist, 1 = hem
      const yFrac = opts.maxYFrac + (opts.minYFrac - opts.maxYFrac) * t;
      const y = yFrac * this.height - dy;

      // Smoothly interpolate elliptical cross-section from waist -> hip -> flared hem
      let cu: number;
      let cw: number;
      let ru: number;
      let rw: number;
      if (t < 0.28) {
        const s = t / 0.28;
        cu = THREE.MathUtils.lerp(rWaist.cu, rHighHip.cu, s);
        cw = THREE.MathUtils.lerp(rWaist.cw, rHighHip.cw, s);
        ru = THREE.MathUtils.lerp(rWaist.ru, rHighHip.ru, s);
        rw = THREE.MathUtils.lerp(rWaist.rw, rHighHip.rw, s);
      } else {
        const s = (t - 0.28) / 0.72;
        const baseRu = Math.max(rHighHip.ru, rFullHip.ru);
        const baseRw = Math.max(rHighHip.rw, rFullHip.rw);
        cu = THREE.MathUtils.lerp(rHighHip.cu, rFullHip.cu, Math.min(1, s));
        cw = THREE.MathUtils.lerp(rHighHip.cw, rFullHip.cw, Math.min(1, s));
        const hipToHemFlare = opts.pencil ? -0.015 * s : opts.flare * Math.pow(s, 1.1);
        ru = baseRu + hipToHemFlare;
        rw = baseRw + hipToHemFlare * 0.92;
      }

      // Guarantee generous body clearance so zero skin or glute crease ever pokes through!
      const clearance = 0.018 + easeExtra;
      ru += clearance;
      rw += clearance;

      for (let s = 0; s <= segs; s++) {
        const frac = s / segs;
        const ang = frac * Math.PI * 2;
        const ca = Math.cos(ang);
        const sa = Math.sin(ang);

        const pleatAmp = opts.pleated ? 0.014 * Math.pow(t, 0.85) * Math.sin(ang * pleatCount) : 0;
        const u = cu + (ru + pleatAmp) * ca;
        const w = cw + (rw + pleatAmp) * sa;

        pBind.copy(frame.origin)
          .addScaledVector(frame.right, u / frame.bScale)
          .addScaledVector(frame.forward, w / frame.bScale);
        pBind.y = frame.bMinY + y / frame.bScale;
        pBind.applyMatrix4(frame.bindMatrixInv);

        positions.push(pBind.x, pBind.y, pBind.z);
        uvs.push(frac * 2.8, t * (opts.maxYFrac - opts.minYFrac) * 4.2);

        // Smooth Hips -> LeftUpLeg / RightUpLeg weighting so skirt sways naturally while walking!
        const legBlend = THREE.MathUtils.clamp((t - 0.16) * 0.85, 0, 0.58);
        if (iLUp >= 0 && iRUp >= 0 && legBlend > 0.01) {
          const rightMix = THREE.MathUtils.clamp(ca * 0.5 + 0.5, 0, 1);
          const wL = legBlend * (1 - rightMix);
          const wR = legBlend * rightMix;
          const wH = 1 - legBlend;
          skinIdx.push(iHips, iLUp, iRUp, 0);
          skinW.push(wH, wL, wR, 0);
        } else {
          skinIdx.push(iHips, 0, 0, 0);
          skinW.push(1, 0, 0, 0);
        }
      }
    }

    const rowStride = segs + 1;
    for (let ry = 0; ry < rings; ry++) {
      for (let s = 0; s < segs; s++) {
        const a = ry * rowStride + s;
        const b = a + 1;
        const c = (ry + 1) * rowStride + s;
        const d = c + 1;
        indices.push(a, c, b, b, c, d);
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIdx, 4));
    geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinW, 4));
    geo.setIndex(indices);
    geo.computeVertexNormals();

    const skirtSkin = new THREE.SkinnedMesh(geo, mat);
    skirtSkin.bindMode = origSkin.bindMode;
    skirtSkin.bind(origSkin.skeleton, origSkin.bindMatrix);
    skirtSkin.castShadow = true;
    skirtSkin.receiveShadow = true;
    skirtSkin.frustumCulled = false;
    skirtSkin.name = `real_skirt_${cat}_${item.id}`;
    origSkin.parent?.add(skirtSkin);
    out.push(skirtSkin);

    // Slim structured waistband ring for real garment polish!
    const beltMat = new THREE.MeshStandardMaterial({
      color: liftDarkHex(item.accentHex),
      roughness: 0.55,
      metalness: 0.18,
      side: THREE.DoubleSide,
    });
    const wbPos: number[] = [];
    const wbSI: number[] = [];
    const wbSW: number[] = [];
    const wbIdx: number[] = [];
    const wbH = 0.022;
    for (let r = 0; r <= 1; r++) {
      const y = (opts.maxYFrac + wbH * (0.5 - r)) * this.height - dy;
      for (let s = 0; s <= segs; s++) {
        const ang = (s / segs) * Math.PI * 2;
        const u = rWaist.cu + (rWaist.ru + 0.024 + easeExtra) * Math.cos(ang);
        const w = rWaist.cw + (rWaist.rw + 0.024 + easeExtra) * Math.sin(ang);
        pBind.copy(frame.origin)
          .addScaledVector(frame.right, u / frame.bScale)
          .addScaledVector(frame.forward, w / frame.bScale);
        pBind.y = frame.bMinY + y / frame.bScale;
        pBind.applyMatrix4(frame.bindMatrixInv);
        wbPos.push(pBind.x, pBind.y, pBind.z);
        wbSI.push(iHips, 0, 0, 0);
        wbSW.push(1, 0, 0, 0);
      }
    }
    for (let s = 0; s < segs; s++) {
      const a = s;
      const b = s + 1;
      const c = rowStride + s;
      const d = c + 1;
      wbIdx.push(a, c, b, b, c, d);
    }
    const wbGeo = new THREE.BufferGeometry();
    wbGeo.setAttribute('position', new THREE.Float32BufferAttribute(wbPos, 3));
    wbGeo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(wbSI, 4));
    wbGeo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(wbSW, 4));
    wbGeo.setIndex(wbIdx);
    wbGeo.computeVertexNormals();
    const wbSkin = new THREE.SkinnedMesh(wbGeo, beltMat);
    wbSkin.bindMode = origSkin.bindMode;
    wbSkin.bind(origSkin.skeleton, origSkin.bindMatrix);
    wbSkin.castShadow = true;
    wbSkin.frustumCulled = false;
    origSkin.parent?.add(wbSkin);
    out.push(wbSkin);

    return out;
  }

  private clearWardrobe() {
    const disposedMats = new Set<THREE.Material>();
    const disposeObjectResources = (obj: THREE.Object3D) => {
      const keepGeo = Boolean(obj.userData.sharedGlbGeometry);
      obj.traverse((child) => {
        const m = child as THREE.Mesh;
        if (m.geometry && !keepGeo) m.geometry.dispose();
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
    this.glbBoneSyncs = [];
    while (this.wardrobeGroup.children.length > 0) this.wardrobeGroup.remove(this.wardrobeGroup.children[0]);
  }

  public setFitTuning(tuning: FitTuning) {
    this.fitTuning = tuning;
    this.applyOutfit(this.lastEquipped, tuning);
  }

  private pickGlbEntry(cat: ClothingCategory, item: ClothingItem): GlbGarmentEntry | null {
    if (item.glbFile) {
      const exact = this.glbManifest.find((e) => e.file === item.glbFile);
      if (exact) return exact;
      return {
        id: item.id,
        label: item.name,
        file: item.glbFile,
        region: cat === 'dresses' ? 'dress' : cat === 'shoes' ? 'shoes' : cat,
        category: cat,
      };
    }
    const matches = this.glbManifest.filter((e) => e.category === cat);
    if (matches.length === 0) return null;
    const low = item.name.toLowerCase();
    // Smart sub-region pick (skirt vs shorts vs full pants)
    if (cat === 'pants_skirts') {
      if (/skirt|kilt/.test(low)) {
        const skirts = matches.filter((m) => m.region === 'skirt');
        if (skirts.length > 0) return skirts[item.variant % skirts.length];
      } else if (/short/.test(low)) {
        const shorts = matches.filter((m) => m.region === 'shorts');
        if (shorts.length > 0) return shorts[item.variant % shorts.length];
      } else {
        const pants = matches.filter((m) => m.region === 'bottom');
        if (pants.length > 0) return pants[item.variant % pants.length];
      }
    }
    return matches[item.variant % matches.length];
  }

  private isTextureMostlyTransparent(tex: THREE.Texture | null | undefined): boolean {
    if (!tex || !tex.image) return false;
    try {
      const img = tex.image as HTMLImageElement | HTMLCanvasElement | ImageBitmap;
      const w = Math.min(16, (img as HTMLImageElement).width || 0);
      const h = Math.min(16, (img as HTMLImageElement).height || 0);
      if (w <= 0 || h <= 0) return false;
      const cv = document.createElement('canvas');
      cv.width = w;
      cv.height = h;
      const ctx = cv.getContext('2d');
      if (!ctx) return false;
      ctx.drawImage(img as CanvasImageSource, 0, 0, w, h);
      const data = ctx.getImageData(0, 0, w, h).data;
      let transparentPx = 0;
      const total = w * h;
      for (let i = 3; i < data.length; i += 4) {
        if (data[i] < 25) transparentPx += 1;
      }
      return transparentPx / total > 0.85;
    } catch {
      return false;
    }
  }

  private async attachGlbGarment(entry: GlbGarmentEntry, cat: ClothingCategory, item: ClothingItem, gen: number): Promise<void> {
    const url = `/clothes/${encodeURIComponent(entry.file)}`;
    this.reportOutfitStatus(`Loading ${entry.file}...`);
    let template = this.glbCache.get(url);
    if (!template) {
      try {
        const gltf = await this.gltfLoader.loadAsync(url);
        template = gltf.scene;
        this.glbCache.set(url, template);
      } catch (err) {
        const msg = `Failed to load ${entry.file}: ${err instanceof Error ? err.message : String(err)}`;
        console.warn(`[CharacterRig] ${msg}`);
        this.reportOutfitStatus(msg);
        return;
      }
    }
    if (gen !== this.outfitGen || !this.primaryObj) return;

    const liveSkin = this.sourceMeshes.find((m) => m.isSkinned)?.mesh as THREE.SkinnedMesh | undefined;
    const liveBoneMap = new Map<string, THREE.Bone>();
    if (liveSkin) {
      for (const b of liveSkin.skeleton.bones) {
        liveBoneMap.set(normalizeBoneName(b.name), b);
      }
    }

    // Use SkeletonUtils.clone so SkinnedMesh keeps a valid independent Skeleton!
    const clone = SkeletonUtils.clone(template) as THREE.Group;
    const holder = new THREE.Group();
    holder.name = `glb_${cat}_${entry.id}`;
    holder.userData.sharedGlbGeometry = true;

    let meshCount = 0;
    let skinnedCount = 0;
    let totalVerts = 0;
    let weightedVerts = 0;
    let repairedZeroWeight = 0;
    let alphaFixedCount = 0;
    let hasAnyMap = false;
    const garmentBones = new Map<string, THREE.Bone>();
    const rigidReplacements: Array<{ old: THREE.SkinnedMesh; replacement: THREE.Mesh }> = [];

    clone.traverse((child) => {
      if ((child as THREE.Bone).isBone) {
        garmentBones.set(normalizeBoneName(child.name), child as THREE.Bone);
      }
      if (!(child as THREE.Mesh).isMesh) return;
      const mesh = child as THREE.Mesh;
      meshCount += 1;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.frustumCulled = false;

      const posAttr = mesh.geometry?.attributes?.position;
      if (posAttr) totalVerts += posAttr.count;

      if ((mesh as THREE.SkinnedMesh).isSkinnedMesh) {
        skinnedCount += 1;
        const sm = mesh as THREE.SkinnedMesh;
        const sW = sm.geometry?.attributes?.skinWeight;
        let meshWeighted = 0;
        const vCount = posAttr?.count ?? 0;
        if (sW && vCount > 0) {
          for (let i = 0; i < vCount; i++) {
            const sum = sW.getX(i) + sW.getY(i) + sW.getZ(i) + sW.getW(i);
            if (sum > 0.01) meshWeighted += 1;
          }
          weightedVerts += meshWeighted;
        }
        // If DATA_TRANSFER produced all-zero weights, WebGL collapses EVERY vertex to (0,0,0)!
        // Auto-convert to a rigid Mesh so it renders at full size in place.
        if (vCount > 0 && meshWeighted / vCount < 0.05) {
          repairedZeroWeight += 1;
          const rigid = new THREE.Mesh(sm.geometry, sm.material);
          rigid.name = `${sm.name}_rigidFallback`;
          rigid.position.copy(sm.position);
          rigid.quaternion.copy(sm.quaternion);
          rigid.scale.copy(sm.scale);
          rigid.castShadow = true;
          rigid.receiveShadow = true;
          rigid.frustumCulled = false;
          rigidReplacements.push({ old: sm, replacement: rigid });
        }
      }

      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      const newMats = mats.map((m) => {
        const std = (m as THREE.MeshStandardMaterial).clone();
        std.side = THREE.DoubleSide;
        std.visible = true;
        if (std.map) hasAnyMap = true;
        if (std.opacity < 0.15) {
          std.opacity = 1.0;
          std.transparent = false;
        }
        // Guard against MakeHuman/Blender PNGs exporting empty/inverted alpha channels that discard 100% of pixels
        if ((std.transparent || std.alphaTest > 0) && this.isTextureMostlyTransparent(std.map)) {
          std.alphaTest = 0;
          std.transparent = false;
          std.opacity = 1.0;
          alphaFixedCount += 1;
        } else if (std.alphaTest === 0 && std.transparent) {
          std.alphaTest = 0.25;
          std.transparent = false;
        }
        if (!std.map && item.colorHex) {
          std.color.set(liftDarkHex(item.colorHex));
        }
        std.polygonOffset = true;
        std.polygonOffsetFactor = -2;
        std.polygonOffsetUnits = -2;
        return std;
      });
      mesh.material = Array.isArray(mesh.material) ? newMats : newMats[0];
    });

    for (const pair of rigidReplacements) {
      pair.replacement.material = pair.old.material;
      pair.old.parent?.add(pair.replacement);
      pair.old.parent?.remove(pair.old);
    }

    // Parent holder to modelGroup FIRST so world/local bone coordinates share the exact same store frame!
    holder.add(clone);
    this.modelGroup.add(holder);
    this.attachedGarments.push(holder);
    this.root.updateMatrixWorld(true);

    const invModelGroup = new THREE.Matrix4().copy(this.modelGroup.matrixWorld).invert();
    const toModelLocal = (bone: THREE.Bone) => {
      const wp = new THREE.Vector3();
      bone.getWorldPosition(wp);
      return wp.applyMatrix4(invModelGroup);
    };

    const computeLocalVertexBox = (obj: THREE.Object3D): THREE.Box3 => {
      const box = new THREE.Box3();
      const v = new THREE.Vector3();
      obj.traverse((child) => {
        if (!(child as THREE.Mesh).isMesh) return;
        const m = child as THREE.Mesh;
        const pos = m.geometry?.attributes?.position;
        if (!pos) return;
        const step = Math.max(1, Math.floor(pos.count / 1000));
        for (let i = 0; i < pos.count; i += step) {
          if ((m as THREE.SkinnedMesh).isSkinnedMesh && (m as THREE.SkinnedMesh).skeleton) {
            (m as THREE.SkinnedMesh).getVertexPosition(i, v);
          } else {
            v.fromBufferAttribute(pos, i);
          }
          v.applyMatrix4(m.matrixWorld).applyMatrix4(invModelGroup);
          if (isFinite(v.x) && isFinite(v.y) && isFinite(v.z)) box.expandByPoint(v);
        }
      });
      return box;
    };

    const gHips = garmentBones.get('hips') ?? garmentBones.get('pelvis');
    const lHips = liveBoneMap.get('hips') ?? liveBoneMap.get('pelvis');
    const gHead = garmentBones.get('head');
    const lHead = liveBoneMap.get('head');
    const gLSh = garmentBones.get('leftshoulder') ?? garmentBones.get('leftarm');
    const gRSh = garmentBones.get('rightshoulder') ?? garmentBones.get('rightarm');
    const lLSh = liveBoneMap.get('leftshoulder') ?? liveBoneMap.get('leftarm');
    const lRSh = liveBoneMap.get('rightshoulder') ?? liveBoneMap.get('rightarm');

    let scaleFactor = 1.0;
    let alignMode = 'bbox';
    if (gHips && lHips && gHead && lHead) {
      const gSpan = toModelLocal(gHead).y - toModelLocal(gHips).y;
      const lSpan = toModelLocal(lHead).y - toModelLocal(lHips).y;
      if (gSpan > 0.05 && lSpan > 0.05) {
        scaleFactor = lSpan / gSpan;
        alignMode = 'bones';
      }
    }
    if (alignMode === 'bbox') {
      const gBox = computeLocalVertexBox(clone);
      const gSize = new THREE.Vector3();
      gBox.getSize(gSize);
      const targetFrac =
        cat === 'dresses' ? 0.58 :
        cat === 'shoes' ? 0.14 :
        cat === 'underwear' || cat === 'bras' ? 0.17 :
        cat === 'hoodies_coats' ? 0.39 :
        cat === 'shirts_blouses' ? 0.32 :
        0.52;
      if (gSize.y > 0.005) {
        scaleFactor = (this.height * targetFrac) / gSize.y;
      }
    }
    if (!isFinite(scaleFactor) || scaleFactor < 0.0005 || scaleFactor > 200) {
      scaleFactor = 1.0;
    }
    scaleFactor *= this.fitTuning.glbScale ?? 1.0;

    // Match facing yaw between garment shoulders and live character shoulders in modelGroup-local space
    if (gLSh && gRSh && lLSh && lRSh) {
      const gDir = toModelLocal(gRSh).sub(toModelLocal(gLSh));
      const lDir = toModelLocal(lRSh).sub(toModelLocal(lLSh));
      const gYaw = Math.atan2(gDir.z, gDir.x);
      const lYaw = Math.atan2(lDir.z, lDir.x);
      holder.rotation.y = -(lYaw - gYaw);
    }
    holder.rotation.y += ((this.fitTuning.glbRotY ?? 0) * Math.PI) / 180;

    holder.scale.setScalar(scaleFactor);
    this.root.updateMatrixWorld(true);

    // Align hips (or category vertical band when unrigged) in modelGroup-LOCAL space!
    if (gHips && lHips) {
      const gLocal = toModelLocal(gHips);
      const lLocal = toModelLocal(lHips);
      holder.position.add(lLocal.sub(gLocal));
    } else {
      const gBox = computeLocalVertexBox(clone);
      if (!gBox.isEmpty()) {
        const gCenter = new THREE.Vector3();
        gBox.getCenter(gCenter);
        holder.position.x -= gCenter.x;
        holder.position.z -= gCenter.z;
        const targetMinY =
          cat === 'shoes' ? 0.0 :
          cat === 'dresses' ? this.height * 0.22 :
          cat === 'underwear' ? this.height * 0.39 :
          cat === 'bras' ? this.height * 0.62 :
          cat === 'shirts_blouses' ? this.height * 0.50 :
          cat === 'hoodies_coats' ? this.height * 0.47 :
          this.height * 0.06;
        holder.position.y += targetMinY - gBox.min.y;
      }
    }
    holder.position.y += this.fitTuning.offsetY;
    this.root.updateMatrixWorld(true);

    // Measure final true posed bounding box in modelGroup-local space for instant diagnostics
    const finalBox = computeLocalVertexBox(clone);
    const finalSize = new THREE.Vector3();
    const finalCenter = new THREE.Vector3();
    finalBox.getSize(finalSize);
    finalBox.getCenter(finalCenter);

    // Sync local bone rotation deltas from live character -> garment skeleton
    let syncedCount = 0;
    const boneSyncEnabled = this.fitTuning.useBoneSync !== false;
    if (boneSyncEnabled && liveBoneMap.size > 0 && garmentBones.size > 0 && repairedZeroWeight < skinnedCount) {
      for (const [key, gBone] of garmentBones.entries()) {
        const lBone = liveBoneMap.get(key);
        if (!lBone) continue;
        const isHips = key === 'hips' || key === 'pelvis';
        let safePosScale = 0;
        if (isHips) {
          const gLen = gBone.position.length();
          const lLen = lBone.position.length();
          // Convert cm <-> m cleanly instead of applying raw Mixamo cm deltas onto meter bones!
          safePosScale = gLen > 0.0001 && lLen > 0.0001 ? (gLen / lLen) * 0.5 : 0;
        }
        this.glbBoneSyncs.push({
          garmentBone: gBone,
          liveBone: lBone,
          isHips,
          restGarmentPos: gBone.position.clone(),
          restLivePos: lBone.position.clone(),
          posScale: safePosScale,
          restGarmentQuat: gBone.quaternion.clone(),
          restLiveQuatInv: lBone.quaternion.clone().invert(),
        });
        syncedCount += 1;
      }
    }

    const weightPct = totalVerts > 0 && skinnedCount > 0 ? Math.round((weightedVerts / totalVerts) * 100) : 0;
    const notes: string[] = [];
    if (repairedZeroWeight > 0) notes.push(`zeroWeightFixed:${repairedZeroWeight}`);
    if (alphaFixedCount > 0) notes.push(`alphaFixed:${alphaFixedCount}`);
    if (!hasAnyMap) notes.push('noTex');

    const summary =
      `${entry.file} | ${meshCount}m(${skinnedCount}sk) ${totalVerts}v ${weightPct}%w | ` +
      `align:${alignMode} s=${scaleFactor.toFixed(2)} | ` +
      `sz=${finalSize.x.toFixed(2)}×${finalSize.y.toFixed(2)}×${finalSize.z.toFixed(2)}m ` +
      `ctr=(${finalCenter.x.toFixed(2)},${finalCenter.y.toFixed(2)},${finalCenter.z.toFixed(2)}) | ` +
      `bones=${syncedCount}/${liveBoneMap.size}` +
      (notes.length ? ` | ${notes.join(',')}` : '');

    console.info(`[CharacterRig] Equipped .glb: ${summary}`);
    this.reportOutfitStatus(summary);
  }

  public applyOutfit(equipped: Partial<Record<ClothingCategory, ClothingItem>>, tuning?: FitTuning) {
    this.lastEquipped = equipped;
    if (tuning) this.fitTuning = tuning;
    this.outfitGen += 1;
    const gen = this.outfitGen;
    this.clearWardrobe();
    if (!this.isLoaded) {
      this.reportOutfitStatus('Waiting for character model to finish loading...');
      return;
    }
    if (Object.values(equipped).every((v) => !v)) {
      this.reportOutfitStatus(`No garments equipped (manifest: ${this.glbManifest.length} .glb)`);
      return;
    }

    const dy = this.fitTuning.offsetY;
    const h = this.height;

    const pushAll = (objs: THREE.Object3D[]) => {
      for (const o of objs) this.attachedGarments.push(o);
    };

    const categories = Object.keys(equipped) as ClothingCategory[];
    categories.forEach((cat) => {
      const item = equipped[cat];
      if (!item) return;

      // Only load an external .glb when the user explicitly chose one from the Custom .GLB tab!
      if (item.glbFile) {
        const glbEntry = this.pickGlbEntry(cat, item);
        if (glbEntry) {
          void this.attachGlbGarment(glbEntry, cat, item, gen);
          return;
        }
      }

      const mat = this.createGarmentMaterial(item);
      const lowName = item.name.toLowerCase();

      if (cat === 'underwear') {
        pushAll(
          this.buildConformalGarment(cat, item, mat, (y, x, _z, role, armW) => {
            if (armW > 0.85 || role === 'head' || role === 'foot') return false;
            return y >= 0.39 && y <= 0.565 && Math.abs(x) < 0.285;
          }, 0.011, {
            minYFn: () => 0.422,
            maxYFn: () => 0.542,
            maxAbsXFn: () => 0.27,
            uvScale: 3.0,
          })
        );
      }

      if (cat === 'bras') {
        pushAll(
          this.buildConformalGarment(cat, item, mat, (y, x, _z, role, armW) => {
            const onChestCore = Math.abs(x) < 0.215 && y >= 0.625;
            if (!onChestCore && (armW > 0.82 || role === 'hand')) return false;
            return y >= 0.615 && y <= 0.785 && Math.abs(x) < 0.26;
          }, 0.012, {
            minYFn: () => 0.648,
            maxYFn: (x, z) => (z > 0.03 ? 0.752 - Math.max(0, 0.025 - Math.abs(x) * 0.22) : 0.758),
            maxAbsXFn: () => 0.24,
            uvScale: 3.2,
          })
        );
      }

      if (cat === 'shirts_blouses') {
        const isSleeveless = /tank|cami|camisole|halter|strap|tube|corset|bustier|sleeveless|cold-shoulder/.test(lowName);
        const longSleeve = !isSleeveless && /long|flannel|raglan|bell-sleeve|mesh|turtleneck|peasant|button-up|button-down|jabot|boatneck|waffle|henley/.test(lowName);
        const isCropped = /crop/.test(lowName);
        const torsoMinY = isCropped ? 0.61 : 0.558;
        pushAll(
          this.buildConformalGarment(cat, item, mat, (y, x, _z, role, armW) => {
            if (role === 'head' || role === 'shin' || role === 'foot' || role === 'hand') return false;
            if (y < (longSleeve ? 0.49 : torsoMinY - 0.04) || y > 0.84) return false;
            const onCoreTorso = Math.abs(x) < 0.195 && y >= torsoMinY - 0.03 && y <= 0.83;
            if (!onCoreTorso) {
              if (isSleeveless) return false;
              if (!longSleeve && armW > 0.85 && y < 0.67) return false;
              if (Math.abs(x) > (longSleeve ? 0.345 : 0.255)) return false;
            }
            return true;
          }, 0.020, {
            // Wrist-aware hem: torso stops cleanly at waist, long sleeves reach all the way to the wrists (0.514)!
            minYFn: (x) => (longSleeve && Math.abs(x) >= 0.195 ? 0.516 : (isSleeveless ? torsoMinY : (Math.abs(x) >= 0.20 ? 0.680 : torsoMinY))),
            // Real covered shoulders (up to 0.816 outside neck opening) with smooth centered scoop neckline!
            maxYFn: (x, z) => {
              const ax = Math.abs(x);
              if (ax < 0.085) {
                return z > 0.02 ? 0.745 + (ax / 0.085) * 0.062 : 0.790 + (ax / 0.085) * 0.022;
              }
              return 0.814;
            },
            maxAbsXFn: (yFrac) =>
              isSleeveless ? (yFrac > 0.74 ? 0.175 : 0.188)
                : longSleeve ? 0.34
                  : (yFrac > 0.68 ? 0.245 : 0.195),
            flareFn: (yFrac) => Math.max(0, (0.64 - yFrac) * 0.028),
            uvScale: 2.3,
          })
        );
      }

      if (cat === 'hoodies_coats') {
        const isCoat = /coat|trench|duster|parka|cloak/.test(lowName);
        const torsoMinY = isCoat ? 0.38 : 0.535;
        pushAll(
          this.buildConformalGarment(cat, item, mat, (y, x, _z, role) => {
            if (role === 'head' || role === 'hand' || role === 'shin' || role === 'foot') return false;
            if (y < Math.min(torsoMinY, 0.51) - 0.04 || y > 0.84) return false;
            if (Math.abs(x) > 0.355) return false;
            return true;
          }, 0.025, {
            minYFn: (x) => (Math.abs(x) >= 0.20 ? 0.514 : torsoMinY),
            maxYFn: (x, z) => {
              const ax = Math.abs(x);
              if (ax < 0.09) return z > 0.02 ? 0.758 + (ax / 0.09) * 0.056 : 0.816;
              return 0.818;
            },
            maxAbsXFn: () => 0.35,
            flareFn: (yFrac) => (isCoat ? Math.max(0, (0.58 - yFrac) * 0.10) : Math.max(0, (0.64 - yFrac) * 0.04)),
            uvScale: 2.0,
          })
        );
      }

      if (cat === 'pants_skirts') {
        const isSkirt = /skirt|kilt/.test(lowName);
        const isShorts = /short/.test(lowName);
        if (isSkirt) {
          const isMaxi = /maxi/.test(lowName);
          const isMidi = /midi/.test(lowName);
          const isPleated = /pleat|kilt|tulle|tiered|ruffle/.test(lowName);
          const isPencil = /pencil/.test(lowName);
          pushAll(
            this.buildRealSkirt(cat, item, mat, {
              minYFrac: isMaxi ? 0.09 : isMidi ? 0.24 : 0.365,
              maxYFrac: 0.566,
              flare: isMaxi ? 0.17 : isMidi ? 0.12 : 0.085,
              pleated: isPleated,
              pencil: isPencil,
            })
          );
        } else {
          const minY = isShorts ? 0.365 : 0.078;
          pushAll(
            this.buildConformalGarment(cat, item, mat, (y, x, _z, role, armW) => {
              if (armW > 0.85 || role === 'head' || role === 'foot') return false;
              if (y < minY - 0.04 || y > 0.60) return false;
              if (Math.abs(x) > 0.305) return false;
              return true;
            }, 0.0175, {
              minYFn: () => minY,
              maxYFn: () => 0.556,
              maxAbsXFn: (yFrac) => (yFrac > 0.38 ? 0.275 : 0.285),
              flareFn: (yFrac) => (isShorts ? Math.max(0, (0.50 - yFrac) * 0.04) : Math.max(0, (0.28 - yFrac) * 0.05)),
              uvScale: 2.2,
            })
          );
        }
      }

      if (cat === 'dresses') {
        const isMaxi = /maxi|gown|long/.test(lowName);
        const isMini = /mini|cocktail|party|baby/.test(lowName);
        // Fitted opaque bodice down to the waist
        pushAll(
          this.buildConformalGarment(cat, item, mat, (y, x, _z, role, armW) => {
            if (role === 'head' || role === 'shin' || role === 'foot' || role === 'hand') return false;
            if (y < 0.52 || y > 0.83) return false;
            const onCoreTorso = Math.abs(x) < 0.195;
            if (!onCoreTorso && armW > 0.82) return false;
            return Math.abs(x) < 0.21;
          }, 0.019, {
            minYFn: () => 0.554,
            maxYFn: (x, z) => {
              const ax = Math.abs(x);
              if (ax < 0.09) return z > 0.02 ? 0.742 + (ax / 0.09) * 0.060 : 0.788 + (ax / 0.09) * 0.022;
              return 0.805;
            },
            maxAbsXFn: () => 0.198,
            uvScale: 2.4,
          })
        );
        // Seamless flowing real skirt from waist down to hem!
        pushAll(
          this.buildRealSkirt(cat, item, mat, {
            minYFrac: isMaxi ? 0.095 : isMini ? 0.355 : 0.245,
            maxYFrac: 0.562,
            flare: isMaxi ? 0.18 : isMini ? 0.095 : 0.135,
            pleated: /pleat|tier|ruffle|frill/.test(lowName),
            pencil: /bodycon|tube|pencil/.test(lowName),
          })
        );
      }

      if (cat === 'shoes') {
        const isBoot = lowName.includes('boot');
        pushAll(this.buildSculptedShoes(item, mat, isBoot));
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

    const builtInCount = categories.filter((c) => equipped[c] && !equipped[c]?.glbFile).length;
    if (builtInCount > 0) {
      this.reportOutfitStatus(
        `Built-in Three.js Auto-Fit • ${builtInCount} item(s) • ${this.attachedGarments.length} mesh(es) • cylindrical UVs + smooth seam clipping`
      );
    }
    console.info('[CharacterRig] Applied tailored clipped garments', {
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

    // Sync fitted .glb garment skeletons to the live animated character (zero bindMatrix clash!)
    if (this.glbBoneSyncs.length > 0) {
      const qDelta = new THREE.Quaternion();
      for (const s of this.glbBoneSyncs) {
        qDelta.copy(s.restLiveQuatInv).multiply(s.liveBone.quaternion);
        s.garmentBone.quaternion.copy(s.restGarmentQuat).multiply(qDelta);
        if (s.isHips) {
          s.garmentBone.position.set(
            s.restGarmentPos.x + (s.liveBone.position.x - s.restLivePos.x) * s.posScale,
            s.restGarmentPos.y + (s.liveBone.position.y - s.restLivePos.y) * s.posScale,
            s.restGarmentPos.z + (s.liveBone.position.z - s.restLivePos.z) * s.posScale
          );
        }
      }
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
