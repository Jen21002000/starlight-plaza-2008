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

interface SliceMetrics {
  cx: number;
  cz: number;
  rx: number;
  rz: number;
}

export interface BodyMetrics {
  height: number;
  hipY: number;
  waistY: number;
  chestY: number;
  shoulderY: number;
  neckY: number;
  headY: number;
  kneeY: number;
  ankleY: number;
  chest: SliceMetrics;
  waist: SliceMetrics;
  hip: SliceMetrics;
  leftLegX: number;
  rightLegX: number;
  thighRadius: number;
  calfRadius: number;
  armRadius: number;
  headRadius: number;
}

function matchBoneName(raw: string): keyof BoneMap | null {
  const n = raw.toLowerCase().replace(/^mixamorig:?/, '').replace(/[^a-z0-9]/g, '');
  if (n === 'hips' || n === 'pelvis' || n === 'root' && false) return 'hips';
  if (n === 'spine' || n === 'waist' || n === 'spine01' || n === 'spine1') return 'spine';
  if (n === 'chest' || n === 'upperchest' || n === 'spine02' || n === 'spine2' || n === 'spine03') return 'chest';
  if (n === 'neck' || n === 'neck01') return 'neck';
  if (n === 'head') return 'head';

  const isLeft = n.includes('left') || n.startsWith('l') && !n.includes('leg') && !n.includes('lower') || n.endsWith('l');
  const isRight = n.includes('right') || n.startsWith('r') && !n.includes('root') || n.endsWith('r');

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
  private mixer: THREE.AnimationMixer | null = null;
  private idleAction: THREE.AnimationAction | null = null;
  private walkAction: THREE.AnimationAction | null = null;
  private currentState: 'idle' | 'walk' = 'idle';
  private fallbackWalkPhase = 0;
  private isLoaded = false;
  private fitTuning: FitTuning = { ease: 1.04, offsetY: 0 };
  private lastEquipped: Partial<Record<ClothingCategory, ClothingItem>> = {};

  public metrics: BodyMetrics = {
    height: 1.72,
    hipY: 0.90,
    waistY: 1.05,
    chestY: 1.27,
    shoulderY: 1.41,
    neckY: 1.48,
    headY: 1.59,
    kneeY: 0.49,
    ankleY: 0.09,
    chest: { cx: 0, cz: 0, rx: 0.16, rz: 0.11 },
    waist: { cx: 0, cz: 0, rx: 0.13, rz: 0.095 },
    hip: { cx: 0, cz: 0, rx: 0.17, rz: 0.115 },
    leftLegX: 0.09,
    rightLegX: -0.09,
    thighRadius: 0.082,
    calfRadius: 0.058,
    armRadius: 0.048,
    headRadius: 0.11,
  };

  constructor() {
    this.root.add(this.modelGroup);
    this.root.add(this.wardrobeGroup);
  }

  public async load(upload: CharacterUpload): Promise<void> {
    this.clearModel();
    const objLoader = new OBJLoader();
    const fbxLoader = new FBXLoader();
    const texLoader = new THREE.TextureLoader();

    // Load 4 optional PNG/JPEG/WebP textures: [0]=BaseColor, [1]=Normal, [2]=Metallic, [3]=Roughness
    const userTextures: (THREE.Texture | null)[] = await Promise.all(
      [0, 1, 2, 3].map(
        (idx) =>
          new Promise<THREE.Texture | null>((resolve) => {
            const u = upload.textureUrls[idx];
            if (!u) return resolve(null);
            texLoader.load(
              u,
              (t) => {
                // Only BaseColor (index 0) is sRGB; Normal, Metallic, Roughness MUST be linear!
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

    // Apply optional user PNG/JPEG textures properly (BaseColor, Normal, Metallic, Roughness)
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

    // Normalize character to ~1.72m tall grounded on Y=0
    primaryObj.updateMatrixWorld(true);
    const rawBox = new THREE.Box3().setFromObject(primaryObj);
    const size = new THREE.Vector3();
    rawBox.getSize(size);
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

    // Detect skeleton bones
    this.bones = {};
    primaryObj.traverse((obj) => {
      if ((obj as THREE.Bone).isBone) {
        const slot = matchBoneName(obj.name);
        if (slot && !this.bones[slot]) {
          this.bones[slot] = obj as THREE.Bone;
        }
      }
    });

    // Measure accurate anatomical joints & vertex cross-sections BEFORE animation drifts
    this.measureAnatomicalMetrics(primaryObj);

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
    // Re-apply outfit cleanly if user had anything equipped
    this.applyOutfit(this.lastEquipped, this.fitTuning);
  }

  private getBoneWorldPos(bone?: THREE.Bone): THREE.Vector3 | null {
    if (!bone) return null;
    const v = new THREE.Vector3();
    bone.getWorldPosition(v);
    this.root.worldToLocal(v);
    return v;
  }

  /**
   * Measures exact horizontal slice bounds directly from mesh vertices (not T-pose box guesses!)
   * so shirts stay on torso, pants wrap actual legs, and shoes hug feet.
   */
  private measureSlice(obj: THREE.Object3D, yTarget: number, halfBand: number, maxAbsX = 0.25): SliceMetrics {
    const v = new THREE.Vector3();
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    let count = 0;

    obj.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        const mesh = child as THREE.Mesh;
        const pos = mesh.geometry?.attributes?.position;
        if (!pos) return;
        const step = Math.max(1, Math.floor(pos.count / 1800));
        for (let i = 0; i < pos.count; i += step) {
          v.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld);
          this.root.worldToLocal(v);
          if (Math.abs(v.y - yTarget) <= halfBand && Math.abs(v.x) <= maxAbsX) {
            if (v.x < minX) minX = v.x;
            if (v.x > maxX) maxX = v.x;
            if (v.z < minZ) minZ = v.z;
            if (v.z > maxZ) maxZ = v.z;
            count++;
          }
        }
      }
    });

    if (count < 4) {
      return { cx: 0, cz: 0, rx: 0.15, rz: 0.11 };
    }
    return {
      cx: (minX + maxX) * 0.5,
      cz: (minZ + maxZ) * 0.5,
      rx: Math.max(0.08, Math.min(0.28, (maxX - minX) * 0.5)),
      rz: Math.max(0.06, Math.min(0.22, (maxZ - minZ) * 0.5)),
    };
  }

  private measureAnatomicalMetrics(obj: THREE.Object3D) {
    obj.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(obj);
    const h = Math.max(1.2, box.max.y - box.min.y);

    const hipP = this.getBoneWorldPos(this.bones.hips);
    const spineP = this.getBoneWorldPos(this.bones.spine);
    const chestP = this.getBoneWorldPos(this.bones.chest);
    const neckP = this.getBoneWorldPos(this.bones.neck);
    const headP = this.getBoneWorldPos(this.bones.head);
    const lLegP = this.getBoneWorldPos(this.bones.leftLeg);
    const rLegP = this.getBoneWorldPos(this.bones.rightLeg);
    const lUpLegP = this.getBoneWorldPos(this.bones.leftUpLeg);
    const rUpLegP = this.getBoneWorldPos(this.bones.rightUpLeg);
    const lFootP = this.getBoneWorldPos(this.bones.leftFoot);

    const hipY = hipP ? hipP.y : h * 0.52;
    const waistY = spineP ? spineP.y : h * 0.61;
    const chestY = chestP ? chestP.y : h * 0.72;
    const neckY = neckP ? neckP.y : h * 0.855;
    const headY = headP ? headP.y + 0.08 : h * 0.92;
    const shoulderY = neckY - 0.05;
    const kneeY = lLegP ? lLegP.y : h * 0.285;
    const ankleY = lFootP ? lFootP.y : h * 0.06;

    // Limit maxAbsX to avoid catching wide T-posed arms when measuring waist/chest/hips
    const chestSlice = this.measureSlice(obj, chestY, 0.065, 0.22);
    const waistSlice = this.measureSlice(obj, waistY, 0.055, 0.19);
    const hipSlice = this.measureSlice(obj, hipY, 0.065, 0.23);

    this.metrics = {
      height: h,
      hipY,
      waistY,
      chestY,
      shoulderY,
      neckY,
      headY,
      kneeY,
      ankleY,
      chest: chestSlice,
      waist: waistSlice,
      hip: hipSlice,
      leftLegX: lUpLegP ? lUpLegP.x : lLegP ? lLegP.x : 0.09,
      rightLegX: rUpLegP ? rUpLegP.x : rLegP ? rLegP.x : -0.09,
      thighRadius: Math.max(0.065, Math.min(0.11, hipSlice.rx * 0.49)),
      calfRadius: Math.max(0.048, Math.min(0.085, hipSlice.rx * 0.36)),
      armRadius: Math.max(0.038, Math.min(0.068, chestSlice.rx * 0.28)),
      headRadius: 0.105,
    };
  }

  private buildSmoothMannequin(): THREE.Group {
    const g = new THREE.Group();
    const skin = new THREE.MeshStandardMaterial({ color: '#e6c2a8', roughness: 0.55, metalness: 0.02 });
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
    head.scale.set(0.92, 1.08, 0.96);
    head.position.y = 1.60;
    g.add(head);

    const hairMesh = new THREE.Mesh(new THREE.SphereGeometry(0.116, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.6), hair);
    hairMesh.position.set(0, 1.62, -0.01);
    g.add(hairMesh);

    [-0.088, 0.088].forEach((x) => {
      const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.062, 0.72, 10, 16), skin);
      leg.position.set(x, 0.44, 0);
      g.add(leg);
    });

    [-0.21, 0.21].forEach((x, idx) => {
      const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.042, 0.56, 8, 12), skin);
      arm.position.set(x, 1.12, 0);
      arm.rotation.z = idx === 0 ? 0.14 : -0.14;
      g.add(arm);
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
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    };
    switch (item.materialStyle) {
      case 'leather':
        props.roughness = 0.28;
        props.metalness = 0.18;
        break;
      case 'satin':
        props.roughness = 0.34;
        props.metalness = 0.22;
        break;
      case 'velvet':
        props.roughness = 0.96;
        props.metalness = 0.02;
        break;
      case 'denim':
        props.roughness = 0.9;
        props.metalness = 0.02;
        break;
      case 'lace':
        props.roughness = 0.7;
        props.transparent = true;
        props.opacity = 0.9;
        break;
      case 'metal':
        props.roughness = 0.16;
        props.metalness = 0.94;
        props.color = item.accentHex;
        break;
      case 'knit':
        props.roughness = 0.92;
        props.metalness = 0.0;
        break;
    }
    return new THREE.MeshStandardMaterial(props);
  }

  /**
   * Attaches a garment created in character-root space directly onto a real skeleton bone,
   * converting position/rotation/scale cleanly so garments follow animations seamlessly!
   */
  private attachToBoneOrRoot(garment: THREE.Object3D, bone?: THREE.Bone) {
    if (bone && this.primaryObj) {
      this.root.updateMatrixWorld(true);
      this.wardrobeGroup.add(garment);
      // Use Three.js attach() to preserve exact world transform while reparenting onto the bone!
      bone.attach(garment);
    } else {
      this.wardrobeGroup.add(garment);
    }
    this.attachedGarments.push(garment);
  }

  private clearWardrobe() {
    for (const g of this.attachedGarments) {
      g.parent?.remove(g);
    }
    this.attachedGarments = [];
    while (this.wardrobeGroup.children.length > 0) {
      this.wardrobeGroup.remove(this.wardrobeGroup.children[0]);
    }
  }

  public setFitTuning(tuning: FitTuning) {
    this.fitTuning = tuning;
    this.applyOutfit(this.lastEquipped, tuning);
  }

  /**
   * Builds bone-bound, cross-section-measured clothing layers with real fabric textures.
   * Shirts bind to Chest/Spine + Arm bones; Pants bind to Hips + Thigh + Calf bones;
   * Shoes bind to Feet; Piercings bind to Head.
   */
  public applyOutfit(equipped: Partial<Record<ClothingCategory, ClothingItem>>, tuning?: FitTuning) {
    this.lastEquipped = equipped;
    if (tuning) this.fitTuning = tuning;
    this.clearWardrobe();

    if (!this.isLoaded) return;

    // Temporarily snapshot bone rest pose if mixer exists so garments align squarely in rest orientation
    this.root.updateMatrixWorld(true);
    const m = this.metrics;
    const ease = this.fitTuning.ease;
    const dy = this.fitTuning.offsetY;

    const addGarment = (cat: ClothingCategory, item: ClothingItem) => {
      const mat = this.createGarmentMaterial(item);
      const accentMat = new THREE.MeshStandardMaterial({
        color: item.accentHex,
        roughness: 0.32,
        metalness: cat === 'piercings' ? 0.92 : 0.28,
      });

      const cx = m.waist.cx;
      const cz = m.waist.cz;

      if (cat === 'underwear') {
        const g = new THREE.Group();
        const pts = [
          new THREE.Vector2(m.hip.rx * 0.85 * ease, m.hipY - 0.11 + dy),
          new THREE.Vector2(m.hip.rx * 1.03 * ease, m.hipY - 0.01 + dy),
          new THREE.Vector2(m.waist.rx * 1.04 * ease, m.hipY + 0.08 + dy),
        ];
        const mesh = new THREE.Mesh(new THREE.LatheGeometry(pts, 32), mat);
        mesh.position.set(m.hip.cx, 0, m.hip.cz);
        mesh.scale.set(1, 1, (m.hip.rz / m.hip.rx) * 1.04);
        g.add(mesh);
        this.attachToBoneOrRoot(g, this.bones.hips);
      }

      if (cat === 'bras') {
        const g = new THREE.Group();
        const zR = m.chest.rz / m.chest.rx;
        const band = new THREE.Mesh(new THREE.TorusGeometry(m.chest.rx * 0.98 * ease, 0.018, 10, 32), mat);
        band.rotation.x = Math.PI / 2;
        band.position.set(m.chest.cx, m.chestY - 0.055 + dy, m.chest.cz);
        band.scale.set(1, zR * 1.05, 1);
        g.add(band);

        [-0.058, 0.058].forEach((ox) => {
          const cup = new THREE.Mesh(new THREE.SphereGeometry(0.068 * ease, 18, 14), mat);
          cup.position.set(m.chest.cx + ox, m.chestY - 0.005 + dy, m.chest.cz + m.chest.rz * 0.7);
          cup.scale.set(1.0, 0.9, 0.72);
          g.add(cup);
        });
        this.attachToBoneOrRoot(g, this.bones.chest ?? this.bones.spine);
      }

      if (cat === 'pants_skirts') {
        const isSkirt = item.name.toLowerCase().includes('skirt') || item.name.toLowerCase().includes('kilt');
        if (isSkirt) {
          const g = new THREE.Group();
          const len = item.name.toLowerCase().includes('maxi') ? 0.62 : item.name.toLowerCase().includes('midi') ? 0.44 : 0.28;
          const pts = [
            new THREE.Vector2(m.hip.rx * 1.28 * ease, m.hipY - len + dy),
            new THREE.Vector2(m.hip.rx * 1.12 * ease, m.hipY - len * 0.4 + dy),
            new THREE.Vector2(m.waist.rx * 1.06 * ease, m.waistY - 0.01 + dy),
          ];
          const skirt = new THREE.Mesh(new THREE.LatheGeometry(pts, 36), mat);
          skirt.position.set(m.hip.cx, 0, m.hip.cz);
          skirt.scale.set(1, 1, (m.hip.rz / m.hip.rx) * 1.08);
          skirt.castShadow = true;
          g.add(skirt);

          const belt = new THREE.Mesh(new THREE.TorusGeometry(m.waist.rx * 1.08 * ease, 0.016, 10, 32), accentMat);
          belt.rotation.x = Math.PI / 2;
          belt.position.set(cx, m.waistY - 0.01 + dy, cz);
          belt.scale.set(1, (m.waist.rz / m.waist.rx) * 1.08, 1);
          g.add(belt);
          this.attachToBoneOrRoot(g, this.bones.hips);
        } else {
          // Pelvis + belt attached to Hips
          const pelvisG = new THREE.Group();
          const pelvPts = [
            new THREE.Vector2(m.hip.rx * 1.05 * ease, m.hipY - 0.08 + dy),
            new THREE.Vector2(m.hip.rx * 1.07 * ease, m.hipY + 0.02 + dy),
            new THREE.Vector2(m.waist.rx * 1.07 * ease, m.waistY - 0.01 + dy),
          ];
          const pelvis = new THREE.Mesh(new THREE.LatheGeometry(pelvPts, 32), mat);
          pelvis.position.set(m.hip.cx, 0, m.hip.cz);
          pelvis.scale.set(1, 1, (m.hip.rz / m.hip.rx) * 1.07);
          pelvisG.add(pelvis);

          const belt = new THREE.Mesh(new THREE.TorusGeometry(m.waist.rx * 1.08 * ease, 0.017, 10, 32), accentMat);
          belt.rotation.x = Math.PI / 2;
          belt.position.set(cx, m.waistY - 0.01 + dy, cz);
          belt.scale.set(1, (m.waist.rz / m.waist.rx) * 1.08, 1);
          pelvisG.add(belt);
          this.attachToBoneOrRoot(pelvisG, this.bones.hips);

          // Left & Right upper pant legs bound to UpLeg bones
          const legPairs: [number, THREE.Bone | undefined, THREE.Bone | undefined][] = [
            [m.leftLegX, this.bones.leftUpLeg, this.bones.leftLeg],
            [m.rightLegX, this.bones.rightUpLeg, this.bones.rightLeg],
          ];
          legPairs.forEach(([lx, upBone, lowBone]) => {
            const thighG = new THREE.Group();
            const thighPts = [
              new THREE.Vector2(m.calfRadius * 1.12 * ease, m.kneeY + dy),
              new THREE.Vector2(m.thighRadius * 1.08 * ease, m.hipY - 0.04 + dy),
            ];
            const thigh = new THREE.Mesh(new THREE.LatheGeometry(thighPts, 24), mat);
            thigh.position.set(lx, 0, m.hip.cz);
            thigh.castShadow = true;
            thighG.add(thigh);
            this.attachToBoneOrRoot(thighG, upBone ?? this.bones.hips);

            const shinG = new THREE.Group();
            const shinPts = [
              new THREE.Vector2(m.calfRadius * 1.02 * ease, m.ankleY + 0.02 + dy),
              new THREE.Vector2(m.calfRadius * 1.12 * ease, m.kneeY + dy),
            ];
            const shin = new THREE.Mesh(new THREE.LatheGeometry(shinPts, 24), mat);
            shin.position.set(lx, 0, m.hip.cz);
            shin.castShadow = true;
            shinG.add(shin);
            this.attachToBoneOrRoot(shinG, lowBone ?? upBone ?? this.bones.hips);
          });
        }
      }

      if (cat === 'shirts_blouses') {
        const torsoG = new THREE.Group();
        const zR = m.chest.rz / m.chest.rx;
        // Strictly span Waist → Neck (NEVER drops below waist into legs!)
        const pts = [
          new THREE.Vector2(m.waist.rx * 1.08 * ease, m.waistY + 0.01 + dy),
          new THREE.Vector2(m.waist.rx * 1.06 * ease, m.waistY + 0.09 + dy),
          new THREE.Vector2(m.chest.rx * 1.10 * ease, m.chestY + dy),
          new THREE.Vector2(m.chest.rx * 1.05 * ease, m.shoulderY + dy),
          new THREE.Vector2(0.072, m.neckY - 0.01 + dy),
        ];
        const torso = new THREE.Mesh(new THREE.LatheGeometry(pts, 32), mat);
        torso.position.set(m.chest.cx, 0, m.chest.cz);
        torso.scale.set(1, 1, zR * 1.1);
        torso.castShadow = true;
        torsoG.add(torso);

        // Clean collar trim
        const collar = new THREE.Mesh(new THREE.TorusGeometry(0.082, 0.012, 8, 24), accentMat);
        collar.rotation.x = Math.PI / 2;
        collar.position.set(m.chest.cx, m.neckY - 0.02 + dy, m.chest.cz);
        torsoG.add(collar);
        this.attachToBoneOrRoot(torsoG, this.bones.chest ?? this.bones.spine);

        // Sleeves bound individually to LeftArm / RightArm bones so they follow animations!
        const longSleeve = /long|flannel|raglan|sleeve/.test(item.name.toLowerCase());
        const armPairs: [number, THREE.Bone | undefined][] = [
          [m.chest.rx + m.armRadius * 0.9, this.bones.leftArm],
          [-(m.chest.rx + m.armRadius * 0.9), this.bones.rightArm],
        ];
        armPairs.forEach(([ax, armBone], idx) => {
          const slG = new THREE.Group();
          const armPos = this.getBoneWorldPos(armBone);
          const sl = new THREE.Mesh(
            new THREE.CapsuleGeometry(m.armRadius * 1.2 * ease, longSleeve ? 0.34 : 0.12, 8, 14),
            mat
          );
          if (armPos) {
            sl.position.set(armPos.x + (idx === 0 ? 0.06 : -0.06), armPos.y - (longSleeve ? 0.14 : 0.04) + dy, armPos.z);
          } else {
            sl.position.set(ax, m.shoulderY - (longSleeve ? 0.18 : 0.08) + dy, m.chest.cz);
          }
          slG.add(sl);
          this.attachToBoneOrRoot(slG, armBone ?? this.bones.chest ?? this.bones.spine);
        });
      }

      if (cat === 'dresses') {
        const zR = m.chest.rz / m.chest.rx;
        // Upper bodice → Chest bone
        const bodiceG = new THREE.Group();
        const bPts = [
          new THREE.Vector2(m.waist.rx * 1.06 * ease, m.waistY + dy),
          new THREE.Vector2(m.chest.rx * 1.11 * ease, m.chestY + dy),
          new THREE.Vector2(m.chest.rx * 0.98 * ease, m.shoulderY + dy),
        ];
        const bodice = new THREE.Mesh(new THREE.LatheGeometry(bPts, 32), mat);
        bodice.position.set(m.chest.cx, 0, m.chest.cz);
        bodice.scale.set(1, 1, zR * 1.1);
        bodice.castShadow = true;
        bodiceG.add(bodice);
        this.attachToBoneOrRoot(bodiceG, this.bones.chest ?? this.bones.spine);

        // Flared skirt → Hips bone
        const skirtG = new THREE.Group();
        const sPts = [
          new THREE.Vector2(m.hip.rx * 1.45 * ease, m.kneeY + 0.05 + dy),
          new THREE.Vector2(m.hip.rx * 1.14 * ease, m.hipY + dy),
          new THREE.Vector2(m.waist.rx * 1.06 * ease, m.waistY + 0.01 + dy),
        ];
        const skirt = new THREE.Mesh(new THREE.LatheGeometry(sPts, 36), mat);
        skirt.position.set(m.hip.cx, 0, m.hip.cz);
        skirt.scale.set(1, 1, (m.hip.rz / m.hip.rx) * 1.1);
        skirt.castShadow = true;
        skirtG.add(skirt);
        this.attachToBoneOrRoot(skirtG, this.bones.hips);
      }

      if (cat === 'hoodies_coats') {
        const zR = m.chest.rz / m.chest.rx;
        const g = new THREE.Group();
        const isCoat = /coat|trench|duster|parka/.test(item.name.toLowerCase());
        const bottomY = isCoat ? m.hipY - 0.16 : m.waistY - 0.04;
        const pts = [
          new THREE.Vector2((isCoat ? m.hip.rx * 1.2 : m.waist.rx * 1.18) * ease, bottomY + dy),
          new THREE.Vector2(m.chest.rx * 1.22 * ease, m.chestY + dy),
          new THREE.Vector2(m.chest.rx * 1.16 * ease, m.shoulderY + 0.01 + dy),
          new THREE.Vector2(0.09, m.neckY + dy),
        ];
        const body = new THREE.Mesh(new THREE.LatheGeometry(pts, 32), mat);
        body.position.set(m.chest.cx, 0, m.chest.cz);
        body.scale.set(1, 1, zR * 1.18);
        body.castShadow = true;
        g.add(body);

        const hood = new THREE.Mesh(new THREE.TorusGeometry(0.105, 0.032, 10, 24), accentMat);
        hood.rotation.x = Math.PI / 2 - 0.25;
        hood.position.set(m.chest.cx, m.neckY + 0.01 + dy, m.chest.cz - 0.03);
        g.add(hood);
        this.attachToBoneOrRoot(g, this.bones.chest ?? this.bones.spine);

        // Thick sleeves bound to LeftArm / RightArm
        [this.bones.leftArm, this.bones.rightArm].forEach((armBone, idx) => {
          const slG = new THREE.Group();
          const armPos = this.getBoneWorldPos(armBone);
          const sl = new THREE.Mesh(new THREE.CapsuleGeometry(m.armRadius * 1.38 * ease, 0.36, 8, 14), mat);
          if (armPos) sl.position.set(armPos.x + (idx === 0 ? 0.07 : -0.07), armPos.y - 0.14 + dy, armPos.z);
          else sl.position.set((idx === 0 ? 1 : -1) * (m.chest.rx + 0.06), m.shoulderY - 0.22 + dy, m.chest.cz);
          slG.add(sl);
          this.attachToBoneOrRoot(slG, armBone ?? this.bones.chest ?? this.bones.spine);
        });
      }

      if (cat === 'shoes') {
        const isBoot = item.name.toLowerCase().includes('boot');
        const footPairs: [number, THREE.Bone | undefined][] = [
          [m.leftLegX, this.bones.leftFoot],
          [m.rightLegX, this.bones.rightFoot],
        ];
        footPairs.forEach(([fx, footBone]) => {
          const fg = new THREE.Group();
          const fp = this.getBoneWorldPos(footBone);
          const x = fp ? fp.x : fx;
          const z = fp ? fp.z : m.hip.cz;
          const y = fp ? Math.max(0.02, fp.y - 0.04) : 0.025;

          const sole = new THREE.Mesh(new THREE.BoxGeometry(0.10 * ease, isBoot ? 0.045 : 0.032, 0.22), accentMat);
          sole.position.set(x, y + dy, z + 0.04);
          fg.add(sole);

          const upper = new THREE.Mesh(new THREE.CapsuleGeometry(0.05 * ease, isBoot ? 0.17 : 0.05, 8, 14), mat);
          upper.position.set(x, y + (isBoot ? 0.12 : 0.05) + dy, z + 0.02);
          fg.add(upper);
          this.attachToBoneOrRoot(fg, footBone);
        });
      }

      if (cat === 'piercings') {
        const pg = new THREE.Group();
        const hp = this.getBoneWorldPos(this.bones.head);
        const hx = hp ? hp.x : 0;
        const hy = hp ? hp.y + 0.05 : m.headY;
        const hz = hp ? hp.z : 0;

        const septum = new THREE.Mesh(new THREE.TorusGeometry(0.014, 0.003, 8, 16), accentMat);
        septum.position.set(hx, hy - 0.03 + dy, hz + m.headRadius * 1.02);
        pg.add(septum);
        [-m.headRadius * 0.96, m.headRadius * 0.96].forEach((ox) => {
          const stud = new THREE.Mesh(new THREE.SphereGeometry(0.012, 10, 10), accentMat);
          stud.position.set(hx + ox, hy - 0.02 + dy, hz);
          pg.add(stud);
        });
        this.attachToBoneOrRoot(pg, this.bones.head);
      }

      if (cat === 'purses') {
        const bg = new THREE.Group();
        const bx = m.hip.cx + m.hip.rx * 1.42 + 0.05;
        const by = m.hipY - 0.03 + dy;
        const bag = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.18, 0.08), mat);
        bag.position.set(bx, by, m.hip.cz + 0.03);
        bag.castShadow = true;
        bg.add(bag);

        const clasp = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.028, 0.02), accentMat);
        clasp.position.set(bx, by + 0.02, m.hip.cz + 0.075);
        bg.add(clasp);

        const strap = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.011, 8, 28, Math.PI), accentMat);
        strap.position.set(bx - 0.04, by + 0.19, m.hip.cz + 0.02);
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
    while (this.modelGroup.children.length > 0) {
      this.modelGroup.remove(this.modelGroup.children[0]);
    }
  }
}
