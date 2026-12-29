import * as THREE from 'three';
import { OBJLoader } from 'three/examples/jsm/loaders/OBJLoader.js';
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js';
import type { CharacterUpload, ClothingCategory, ClothingItem } from '../types';

export interface BodyMetrics {
  height: number;
  width: number;
  depth: number;
  shoulderY: number;
  chestY: number;
  waistY: number;
  hipY: number;
  kneeY: number;
  ankleY: number;
  headY: number;
  chestRadiusX: number;
  chestRadiusZ: number;
  waistRadiusX: number;
  waistRadiusZ: number;
  hipRadiusX: number;
  hipRadiusZ: number;
}

export class CharacterRig {
  public root = new THREE.Group();
  public modelGroup = new THREE.Group();
  public wardrobeGroup = new THREE.Group();
  private mixer: THREE.AnimationMixer | null = null;
  private idleAction: THREE.AnimationAction | null = null;
  private walkAction: THREE.AnimationAction | null = null;
  private currentState: 'idle' | 'walk' = 'idle';
  private fallbackWalkPhase = 0;
  private isLoaded = false;
  public metrics: BodyMetrics = {
    height: 1.72,
    width: 0.48,
    depth: 0.28,
    shoulderY: 1.42,
    chestY: 1.26,
    waistY: 1.06,
    hipY: 0.90,
    kneeY: 0.48,
    ankleY: 0.12,
    headY: 1.59,
    chestRadiusX: 0.18,
    chestRadiusZ: 0.12,
    waistRadiusX: 0.14,
    waistRadiusZ: 0.10,
    hipRadiusX: 0.18,
    hipRadiusZ: 0.12,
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

    // Load optional 3 PNGs for OBJ
    const userTextures: (THREE.Texture | null)[] = await Promise.all(
      upload.textureUrls.map(
        (u) =>
          new Promise<THREE.Texture | null>((resolve) => {
            if (!u) return resolve(null);
            texLoader.load(
              u,
              (t) => {
                t.colorSpace = THREE.SRGBColorSpace;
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

    // Load FBX Idle (contains rig + mesh + textures ideally)
    if (upload.idleFbxUrl) {
      try {
        const fbx = await fbxLoader.loadAsync(upload.idleFbxUrl);
        if (fbx.animations && fbx.animations.length > 0) {
          idleClip = fbx.animations[0];
        }
        primaryObj = fbx;
      } catch (err) {
        console.warn('Could not parse idle FBX:', err);
      }
    }

    // Load FBX Walk (grab animation clip; if idle failed use this mesh)
    if (upload.walkFbxUrl) {
      try {
        const fbxWalk = await fbxLoader.loadAsync(upload.walkFbxUrl);
        if (fbxWalk.animations && fbxWalk.animations.length > 0) {
          walkClip = fbxWalk.animations[0];
        }
        if (!primaryObj) primaryObj = fbxWalk;
      } catch (err) {
        console.warn('Could not parse walk FBX:', err);
      }
    }

    // If user also supplied an OBJ, load it as mesh fallback or texture reference
    if (upload.objUrl && !primaryObj) {
      try {
        primaryObj = await objLoader.loadAsync(upload.objUrl);
      } catch (err) {
        console.warn('Could not parse OBJ:', err);
      }
    }

    if (!primaryObj) {
      // Smooth sculpted fallback mannequin so engine never crashes on bad files
      primaryObj = this.buildSmoothMannequin();
    }

    // Apply optional user PNG textures if provided
    const [diffuseTex, normalTex, roughTex] = userTextures;
    primaryObj.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        const mesh = child as THREE.Mesh;
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        if (diffuseTex || normalTex || roughTex) {
          const mat = new THREE.MeshStandardMaterial({
            map: diffuseTex ?? undefined,
            normalMap: normalTex ?? undefined,
            roughnessMap: roughTex ?? undefined,
            roughness: 0.6,
            metalness: 0.05,
            side: THREE.DoubleSide,
          });
          mesh.material = mat;
        }
      }
    });

    // Normalize character to ~1.72m tall standing on Y=0
    const rawBox = new THREE.Box3().setFromObject(primaryObj);
    const size = new THREE.Vector3();
    rawBox.getSize(size);
    const scale = size.y > 0.001 ? 1.72 / size.y : 1;
    primaryObj.scale.setScalar(scale);

    const scaledBox = new THREE.Box3().setFromObject(primaryObj);
    const center = new THREE.Vector3();
    scaledBox.getCenter(center);
    primaryObj.position.x -= center.x;
    primaryObj.position.z -= center.z;
    primaryObj.position.y -= scaledBox.min.y;

    this.modelGroup.add(primaryObj);
    this.measureBody(primaryObj);

    // Bind animations if available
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
  }

  private measureBody(obj: THREE.Object3D) {
    const box = new THREE.Box3().setFromObject(obj);
    const s = new THREE.Vector3();
    box.getSize(s);
    const h = Math.max(1.2, s.y);
    const w = Math.max(0.32, Math.min(0.8, s.x));
    const d = Math.max(0.20, Math.min(0.45, s.z));

    this.metrics = {
      height: h,
      width: w,
      depth: d,
      shoulderY: h * 0.825,
      chestY: h * 0.73,
      waistY: h * 0.615,
      hipY: h * 0.52,
      kneeY: h * 0.28,
      ankleY: h * 0.07,
      headY: h * 0.92,
      chestRadiusX: w * 0.34,
      chestRadiusZ: d * 0.44,
      waistRadiusX: w * 0.27,
      waistRadiusZ: d * 0.36,
      hipRadiusX: w * 0.34,
      hipRadiusZ: d * 0.44,
    };
  }

  private buildSmoothMannequin(): THREE.Group {
    const g = new THREE.Group();
    const skin = new THREE.MeshStandardMaterial({ color: '#e6c2a8', roughness: 0.55, metalness: 0.02 });
    const hair = new THREE.MeshStandardMaterial({ color: '#2b1d14', roughness: 0.7 });

    const lathePts = [
      new THREE.Vector2(0.01, 0.82),
      new THREE.Vector2(0.16, 0.86),
      new THREE.Vector2(0.17, 0.94),
      new THREE.Vector2(0.125, 1.08),
      new THREE.Vector2(0.155, 1.24),
      new THREE.Vector2(0.17, 1.38),
      new THREE.Vector2(0.06, 1.46),
      new THREE.Vector2(0.055, 1.52),
    ];
    const torso = new THREE.Mesh(new THREE.LatheGeometry(lathePts, 28), skin);
    torso.scale.set(1, 1, 0.72);
    g.add(torso);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.115, 24, 24), skin);
    head.scale.set(0.92, 1.08, 0.96);
    head.position.y = 1.60;
    g.add(head);

    const hairMesh = new THREE.Mesh(new THREE.SphereGeometry(0.122, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.6), hair);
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
    const props: THREE.MeshStandardMaterialParameters = {
      color: item.colorHex,
      side: THREE.DoubleSide,
      roughness: 0.75,
      metalness: 0.05,
    };
    switch (item.materialStyle) {
      case 'leather':
        props.roughness = 0.28;
        props.metalness = 0.18;
        break;
      case 'satin':
        props.roughness = 0.35;
        props.metalness = 0.22;
        break;
      case 'velvet':
        props.roughness = 0.95;
        props.metalness = 0.02;
        break;
      case 'denim':
        props.roughness = 0.88;
        props.metalness = 0.02;
        break;
      case 'lace':
        props.roughness = 0.7;
        props.transparent = true;
        props.opacity = 0.88;
        break;
      case 'metal':
        props.roughness = 0.18;
        props.metalness = 0.92;
        break;
      case 'knit':
        props.roughness = 0.92;
        props.metalness = 0.0;
        break;
    }
    return new THREE.MeshStandardMaterial(props);
  }

  /**
   * Builds smooth, sculpted, conformal 3D clothing & accessory meshes fitted
   * directly to the loaded character's measured silhouette (never blocky boxes).
   */
  public applyOutfit(equipped: Partial<Record<ClothingCategory, ClothingItem>>) {
    while (this.wardrobeGroup.children.length > 0) {
      const child = this.wardrobeGroup.children[0];
      this.wardrobeGroup.remove(child);
    }

    const m = this.metrics;
    const zScale = m.chestRadiusZ / Math.max(0.05, m.chestRadiusX);

    const addGarment = (cat: ClothingCategory, item: ClothingItem) => {
      const mat = this.createGarmentMaterial(item);
      const accentMat = new THREE.MeshStandardMaterial({
        color: item.accentHex,
        roughness: 0.35,
        metalness: cat === 'piercings' ? 0.9 : 0.25,
      });

      const layer = new THREE.Group();

      if (cat === 'underwear') {
        const pts = [
          new THREE.Vector2(m.hipRadiusX * 0.92, m.hipY - 0.11),
          new THREE.Vector2(m.hipRadiusX * 1.03, m.hipY - 0.02),
          new THREE.Vector2(m.waistRadiusX * 1.04, m.hipY + 0.08),
        ];
        const mesh = new THREE.Mesh(new THREE.LatheGeometry(pts, 32), mat);
        mesh.scale.set(1, 1, zScale * 1.03);
        layer.add(mesh);
      }

      if (cat === 'bras') {
        const band = new THREE.Mesh(
          new THREE.TorusGeometry(m.chestRadiusX * 0.96, 0.022, 12, 32),
          mat
        );
        band.rotation.x = Math.PI / 2;
        band.position.y = m.chestY - 0.06;
        band.scale.set(1, zScale * 1.06, 1);
        layer.add(band);

        [-0.065, 0.065].forEach((ox) => {
          const cup = new THREE.Mesh(new THREE.SphereGeometry(0.078, 20, 16), mat);
          cup.position.set(ox, m.chestY - 0.01, m.chestRadiusZ * 0.72);
          cup.scale.set(1.0, 0.92, 0.75);
          layer.add(cup);
        });
      }

      if (cat === 'pants_skirts') {
        const isSkirt = item.name.toLowerCase().includes('skirt') || item.name.toLowerCase().includes('kilt');
        if (isSkirt) {
          const length = item.name.toLowerCase().includes('maxi') ? 0.68 : item.name.toLowerCase().includes('midi') ? 0.46 : 0.30;
          const pts = [
            new THREE.Vector2(m.hipRadiusX * 1.32, m.hipY - length),
            new THREE.Vector2(m.hipRadiusX * 1.14, m.hipY - length * 0.45),
            new THREE.Vector2(m.waistRadiusX * 1.08, m.waistY - 0.02),
          ];
          const skirt = new THREE.Mesh(new THREE.LatheGeometry(pts, 36), mat);
          skirt.scale.set(1, 1, zScale * 1.1);
          skirt.castShadow = true;
          layer.add(skirt);
        } else {
          // Tailored fitted pants
          [-0.088, 0.088].forEach((x) => {
            const legPts = [
              new THREE.Vector2(0.068, m.ankleY),
              new THREE.Vector2(0.065, m.kneeY),
              new THREE.Vector2(0.088, m.hipY - 0.04),
            ];
            const leg = new THREE.Mesh(new THREE.LatheGeometry(legPts, 24), mat);
            leg.position.x = x;
            leg.castShadow = true;
            layer.add(leg);
          });
          const pelvis = new THREE.Mesh(
            new THREE.CylinderGeometry(m.waistRadiusX * 1.06, m.hipRadiusX * 1.06, 0.19, 28),
            mat
          );
          pelvis.position.y = m.hipY + 0.02;
          pelvis.scale.set(1, 1, zScale * 1.06);
          layer.add(pelvis);
        }
        // Accent belt
        const belt = new THREE.Mesh(new THREE.TorusGeometry(m.waistRadiusX * 1.08, 0.018, 10, 32), accentMat);
        belt.rotation.x = Math.PI / 2;
        belt.position.y = m.waistY - 0.03;
        belt.scale.set(1, zScale * 1.08, 1);
        layer.add(belt);
      }

      if (cat === 'shirts_blouses') {
        const pts = [
          new THREE.Vector2(m.waistRadiusX * 1.08, m.waistY - 0.06),
          new THREE.Vector2(m.waistRadiusX * 1.04, m.waistY + 0.05),
          new THREE.Vector2(m.chestRadiusX * 1.09, m.chestY),
          new THREE.Vector2(m.chestRadiusX * 1.02, m.shoulderY - 0.02),
          new THREE.Vector2(0.075, m.shoulderY + 0.02),
        ];
        const torso = new THREE.Mesh(new THREE.LatheGeometry(pts, 32), mat);
        torso.scale.set(1, 1, zScale * 1.09);
        torso.castShadow = true;
        layer.add(torso);

        // Smooth sleeves
        const longSleeve = item.name.toLowerCase().includes('long') || item.name.toLowerCase().includes('flannel') || item.name.toLowerCase().includes('sleeve');
        [-0.21, 0.21].forEach((x, idx) => {
          const sl = new THREE.Mesh(
            new THREE.CapsuleGeometry(0.054, longSleeve ? 0.42 : 0.14, 10, 16),
            mat
          );
          sl.position.set(x, longSleeve ? m.shoulderY - 0.24 : m.shoulderY - 0.10, 0);
          sl.rotation.z = idx === 0 ? 0.16 : -0.16;
          layer.add(sl);
        });
      }

      if (cat === 'dresses') {
        const pts = [
          new THREE.Vector2(m.hipRadiusX * 1.48, m.kneeY + 0.04),
          new THREE.Vector2(m.hipRadiusX * 1.15, m.hipY),
          new THREE.Vector2(m.waistRadiusX * 1.06, m.waistY),
          new THREE.Vector2(m.chestRadiusX * 1.10, m.chestY),
          new THREE.Vector2(m.chestRadiusX * 0.98, m.shoulderY - 0.02),
        ];
        const dress = new THREE.Mesh(new THREE.LatheGeometry(pts, 36), mat);
        dress.scale.set(1, 1, zScale * 1.10);
        dress.castShadow = true;
        layer.add(dress);
      }

      if (cat === 'hoodies_coats') {
        const isCoat = item.name.toLowerCase().includes('coat') || item.name.toLowerCase().includes('trench') || item.name.toLowerCase().includes('duster');
        const bottomY = isCoat ? m.kneeY + 0.08 : m.hipY - 0.02;
        const pts = [
          new THREE.Vector2(isCoat ? m.hipRadiusX * 1.32 : m.waistRadiusX * 1.22, bottomY),
          new THREE.Vector2(m.chestRadiusX * 1.22, m.chestY),
          new THREE.Vector2(m.chestRadiusX * 1.18, m.shoulderY),
          new THREE.Vector2(0.095, m.shoulderY + 0.03),
        ];
        const body = new THREE.Mesh(new THREE.LatheGeometry(pts, 32), mat);
        body.scale.set(1, 1, zScale * 1.18);
        body.castShadow = true;
        layer.add(body);

        // Hood / collar
        const collar = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.036, 12, 24), accentMat);
        collar.rotation.x = Math.PI / 2 - 0.2;
        collar.position.set(0, m.shoulderY + 0.03, -0.02);
        layer.add(collar);

        [-0.23, 0.23].forEach((x, idx) => {
          const sl = new THREE.Mesh(new THREE.CapsuleGeometry(0.064, 0.46, 10, 16), mat);
          sl.position.set(x, m.shoulderY - 0.26, 0);
          sl.rotation.z = idx === 0 ? 0.16 : -0.16;
          layer.add(sl);
        });
      }

      if (cat === 'shoes') {
        const isBoot = item.name.toLowerCase().includes('boot');
        [-0.088, 0.088].forEach((x) => {
          const sole = new THREE.Mesh(new THREE.BoxGeometry(0.105, isBoot ? 0.05 : 0.035, 0.22), accentMat);
          sole.position.set(x, isBoot ? 0.025 : 0.018, 0.045);
          layer.add(sole);

          const upper = new THREE.Mesh(
            new THREE.CapsuleGeometry(0.052, isBoot ? 0.18 : 0.05, 8, 14),
            mat
          );
          upper.position.set(x, isBoot ? 0.14 : 0.06, 0.02);
          layer.add(upper);
        });
      }

      if (cat === 'piercings') {
        // Subtle gleaming jewelry rings & studs around nose/ears
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.014, 0.003, 8, 16), accentMat);
        ring.position.set(0, m.headY - 0.03, 0.115);
        layer.add(ring);
        [-0.105, 0.105].forEach((x) => {
          const ear = new THREE.Mesh(new THREE.SphereGeometry(0.012, 10, 10), accentMat);
          ear.position.set(x, m.headY - 0.02, 0.01);
          layer.add(ear);
        });
      }

      if (cat === 'purses') {
        const bag = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.19, 0.085), mat);
        bag.position.set(m.hipRadiusX + 0.14, m.hipY - 0.02, 0.04);
        bag.castShadow = true;
        layer.add(bag);

        const clasp = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.03, 0.02), accentMat);
        clasp.position.set(m.hipRadiusX + 0.14, m.hipY + 0.02, 0.09);
        layer.add(clasp);

        const strap = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.012, 8, 28, Math.PI), accentMat);
        strap.position.set(m.hipRadiusX + 0.09, m.hipY + 0.22, 0.02);
        strap.rotation.z = -0.35;
        layer.add(strap);
      }

      this.wardrobeGroup.add(layer);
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
      // Smooth procedural walk bob if FBX had no baked animation clip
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
    this.mixer = null;
    this.idleAction = null;
    this.walkAction = null;
    while (this.modelGroup.children.length > 0) {
      this.modelGroup.remove(this.modelGroup.children[0]);
    }
  }
}
