import * as THREE from 'three';
import { MALL_BOUNDS } from '../data/mallLayout';
import type { ClothingCategory, ClothingItem, InteractionTarget, MallConfig } from '../types';
import { CharacterRig } from './characterSystem';
import type { AnimatedClerk } from './clerkBuilder';
import { buildStarlightMall, type InteractableZone } from './mallBuilder';
import { loadMallTextures } from './textures';

export interface EngineCallbacks {
  onInteractChange?: (target: InteractionTarget | null) => void;
  onZoneChange?: (zoneName: string) => void;
  onPlayerCoords?: (x: number, z: number, yaw: number) => void;
}

export class MallEngine {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private character = new CharacterRig();
  private clerks: AnimatedClerk[] = [];
  private interactables: InteractableZone[] = [];
  private fountainWater?: THREE.Mesh;
  private callbacks: EngineCallbacks;

  private keys = new Set<string>();
  private yaw = 0; // looking North (-Z) by default
  private pitch = 0.22;
  private isDragging = false;
  private lastPointerX = 0;
  private lastPointerY = 0;
  private firstPerson = false;
  private clock = new THREE.Clock();
  private rafId = 0;
  private currentInteract: InteractionTarget | null = null;
  private lastZone = 'Central Atrium';
  private pausedInput = false;

  constructor(container: HTMLElement, config: MallConfig, callbacks: EngineCallbacks = {}) {
    this.container = container;
    this.callbacks = callbacks;

    this.renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(container.clientWidth, container.clientHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#dbeafe');
    this.scene.fog = new THREE.FogExp2('#e8e4da', 0.0028);

    this.camera = new THREE.PerspectiveCamera(62, container.clientWidth / Math.max(1, container.clientHeight), 0.1, 260);

    // ── HALO 3-ERA LIGHTING: Warm sunlit skylight + soft cool hemisphere fill ──
    const hemi = new THREE.HemisphereLight('#f0f9ff', '#c2b39c', 1.2);
    this.scene.add(hemi);

    const sun = new THREE.DirectionalLight('#fff6e0', 1.75);
    sun.position.set(18, 42, 22);
    sun.castShadow = true;
    sun.shadow.mapSize.width = 2048;
    sun.shadow.mapSize.height = 2048;
    sun.shadow.camera.near = 5;
    sun.shadow.camera.far = 140;
    const d = 58;
    sun.shadow.camera.left = -d;
    sun.shadow.camera.right = d;
    sun.shadow.camera.top = d;
    sun.shadow.camera.bottom = -d;
    sun.shadow.bias = -0.0006;
    this.scene.add(sun);

    const atriumFill = new THREE.PointLight('#fffbeb', 2.0, 65, 1.1);
    atriumFill.position.set(0, 12, 14);
    this.scene.add(atriumFill);

    // Build entire mall
    const textures = loadMallTextures(this.renderer);
    const built = buildStarlightMall(textures, config, this.renderer.capabilities.getMaxAnisotropy());
    this.scene.add(built.group);
    this.clerks = built.clerks;
    this.interactables = built.interactables;
    this.fountainWater = built.fountainWater;

    // Place character at atrium entrance facing North toward food court & theaters
    this.character.root.position.set(0, 0, 24);
    this.scene.add(this.character.root);
    this.character.load(config.character);

    this.bindEvents();
    this.animate();
  }

  public applyOutfit(equipped: Partial<Record<ClothingCategory, ClothingItem>>) {
    this.character.applyOutfit(equipped);
  }

  public setFirstPerson(fp: boolean) {
    this.firstPerson = fp;
    this.character.root.visible = !fp;
  }

  public setPausedInput(paused: boolean) {
    this.pausedInput = paused;
    if (paused) this.keys.clear();
  }

  public teleportTo(x: number, z: number, facingYaw = 0) {
    this.character.root.position.set(x, 0, z);
    this.yaw = facingYaw;
    this.character.root.rotation.y = facingYaw + Math.PI;
  }

  public captureSnapshot(): string {
    this.renderer.render(this.scene, this.camera);
    return this.renderer.domElement.toDataURL('image/png');
  }

  private bindEvents() {
    window.addEventListener('resize', this.onResize);
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    this.renderer.domElement.addEventListener('mousedown', this.onMouseDown);
    window.addEventListener('mousemove', this.onMouseMove);
    window.addEventListener('mouseup', this.onMouseUp);
  }

  private onResize = () => {
    const w = this.container.clientWidth;
    const h = Math.max(1, this.container.clientHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  private onKeyDown = (e: KeyboardEvent) => {
    if (this.pausedInput) return;
    this.keys.add(e.code);
  };

  private onKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
  };

  private onMouseDown = (e: MouseEvent) => {
    if (this.pausedInput) return;
    this.isDragging = true;
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;
  };

  private onMouseMove = (e: MouseEvent) => {
    if (!this.isDragging || this.pausedInput) return;
    const dx = e.clientX - this.lastPointerX;
    const dy = e.clientY - this.lastPointerY;
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;
    this.yaw -= dx * 0.0055;
    this.pitch = Math.max(-0.25, Math.min(0.85, this.pitch + dy * 0.0045));
  };

  private onMouseUp = () => {
    this.isDragging = false;
  };

  private getZoneName(x: number, z: number): string {
    if (z < -38) return 'Theater Row (North Wing)';
    if (x > 40) return 'Gallery Pavilion (East Wing)';
    if (x < -40) return 'Arcade District (West Wing)';
    if (z > 36) return 'Fashion Wing (South)';
    if (z < -6 && Math.abs(x) < 38) return '2008 Food Court';
    return 'Starlight Central Atrium';
  }

  private animate = () => {
    this.rafId = requestAnimationFrame(this.animate);
    const delta = Math.min(0.05, this.clock.getDelta());
    const elapsed = this.clock.elapsedTime;

    // Movement vector relative to camera yaw
    const forward = new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    const right = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    const move = new THREE.Vector3();

    if (!this.pausedInput) {
      if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) move.add(forward);
      if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) move.sub(forward);
      if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) move.add(right);
      if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) move.sub(right);
      if (this.keys.has('KeyQ')) this.yaw += delta * 1.8;
      if (this.keys.has('KeyR')) this.yaw -= delta * 1.8;
    }

    const isMoving = move.lengthSq() > 0.001;
    if (isMoving) {
      move.normalize();
      const speed = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') ? 14.5 : 8.5;
      this.character.root.position.x = Math.max(MALL_BOUNDS.minX, Math.min(MALL_BOUNDS.maxX, this.character.root.position.x + move.x * speed * delta));
      this.character.root.position.z = Math.max(MALL_BOUNDS.minZ, Math.min(MALL_BOUNDS.maxZ, this.character.root.position.z + move.z * speed * delta));
      const targetAngle = Math.atan2(move.x, move.z);
      this.character.root.rotation.y = targetAngle;
    }

    this.character.update(delta, isMoving);

    // Subtle fountain ripple shimmer
    if (this.fountainWater) {
      this.fountainWater.position.y = 0.68 + Math.sin(elapsed * 2.4) * 0.025;
    }

    // Animate procedural clerks (idle breathing + gentle look toward player)
    const pPos = this.character.root.position;
    for (const c of this.clerks) {
      c.torso.position.y = 0.82 + Math.sin(elapsed * 1.8 + c.phase) * 0.012;
      c.head.rotation.y = Math.sin(elapsed * 0.7 + c.phase) * 0.16;
    }

    // Camera positioning
    if (this.firstPerson) {
      const eyePos = new THREE.Vector3(pPos.x, 1.56, pPos.z);
      const lookAt = new THREE.Vector3(
        pPos.x - Math.sin(this.yaw) * Math.cos(this.pitch),
        1.56 - Math.sin(this.pitch),
        pPos.z - Math.cos(this.yaw) * Math.cos(this.pitch)
      );
      this.camera.position.lerp(eyePos, 0.35);
      this.camera.lookAt(lookAt);
    } else {
      const dist = 5.4;
      const camOffset = new THREE.Vector3(
        Math.sin(this.yaw) * Math.cos(this.pitch) * dist,
        1.85 + Math.sin(this.pitch) * dist * 0.68,
        Math.cos(this.yaw) * Math.cos(this.pitch) * dist
      );
      const targetCamPos = pPos.clone().add(camOffset);
      this.camera.position.lerp(targetCamPos, 0.16);
      this.camera.lookAt(pPos.x, 1.38, pPos.z);
    }

    // Check zone name
    const zone = this.getZoneName(pPos.x, pPos.z);
    if (zone !== this.lastZone) {
      this.lastZone = zone;
      this.callbacks.onZoneChange?.(zone);
    }
    this.callbacks.onPlayerCoords?.(pPos.x, pPos.z, this.yaw);

    // Nearest interaction prompt
    let closest: InteractionTarget | null = null;
    let bestDist = Infinity;
    for (const iz of this.interactables) {
      const d = pPos.distanceTo(iz.position);
      if (d < iz.radius && d < bestDist) {
        bestDist = d;
        closest = iz.target;
      }
    }
    const prevLabel = this.currentInteract?.label ?? '';
    const nextLabel = closest?.label ?? '';
    if (prevLabel !== nextLabel) {
      this.currentInteract = closest;
      this.callbacks.onInteractChange?.(closest);
    }

    this.renderer.render(this.scene, this.camera);
  };

  public dispose() {
    cancelAnimationFrame(this.rafId);
    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    this.renderer.domElement.removeEventListener('mousedown', this.onMouseDown);
    window.removeEventListener('mousemove', this.onMouseMove);
    window.removeEventListener('mouseup', this.onMouseUp);
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
