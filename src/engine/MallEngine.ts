import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { MALL_BOUNDS } from '../data/mallLayout';
import type { ClothingCategory, ClothingItem, FitTuning, InteractionTarget, MallConfig } from '../types';
import { CharacterRig } from './characterSystem';
import type { AnimatedClerk } from './clerkBuilder';
import { buildStarlightMall, type FloorZone, type GalleryElevatorInfo, type InteractableZone, type NpcShopper, type PrivacyDoor, type TheaterSeat } from './mallBuilder';
import { createPrivacyDoorTexture, loadMallTextures } from './textures';

export interface EngineCallbacks {
  onInteractChange?: (target: InteractionTarget | null) => void;
  onZoneChange?: (zoneName: string) => void;
  onPlayerCoords?: (x: number, z: number, yaw: number) => void;
  onSeatChange?: (seat: TheaterSeat | null) => void;
  onOutfitStatus?: (status: string) => void;
}

export class MallEngine {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private pmrem: THREE.PMREMGenerator;
  private envTex: THREE.Texture;
  private fog: THREE.FogExp2;
  private character: CharacterRig;
  private clerks: AnimatedClerk[] = [];
  private npcs: NpcShopper[] = [];
  private privacyDoors: PrivacyDoor[] = [];
  private interactables: InteractableZone[] = [];
  private floorZones: FloorZone[] = [];
  private seats: TheaterSeat[] = [];
  private galleryElevators: GalleryElevatorInfo[] = [];
  private activeSeat: TheaterSeat | null = null;
  private videosToDispose: HTMLVideoElement[] = [];
  private fountainWater?: THREE.Mesh;
  private fountainJet?: THREE.Mesh;
  private elevatorCab?: THREE.Group;
  private callbacks: EngineCallbacks;

  private keys = new Set<string>();
  private yaw = 0; // looking North (-Z) down the grand atrium & concourse
  private pitch = 0.16;
  private isDragging = false;
  private lastPointerX = 0;
  private lastPointerY = 0;
  private firstPerson = false;
  private clock = new THREE.Clock();
  private rafId = 0;
  private currentInteract: InteractionTarget | null = null;
  private lastZone = 'Grand Center Court Atrium';
  private pausedInput = false;

  constructor(container: HTMLElement, config: MallConfig, callbacks: EngineCallbacks = {}) {
    this.container = container;
    this.callbacks = callbacks;
    this.character = new CharacterRig(callbacks.onOutfitStatus);

    this.renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(container.clientWidth, container.clientHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.02;
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#c7e2ff');
    this.fog = new THREE.FogExp2('#e4e0d8', 0.0022);
    this.scene.fog = this.fog;

    // Realistic IBL reflections for glass rails, brushed metal, terrazzo, leather & goth hardware
    this.pmrem = new THREE.PMREMGenerator(this.renderer);
    this.envTex = this.pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environment = this.envTex;
    this.scene.environmentIntensity = 0.38;

    this.camera = new THREE.PerspectiveCamera(64, container.clientWidth / Math.max(1, container.clientHeight), 0.1, 520);

    // Warm sunlit 2008 atrium hemisphere + skylight sun
    const hemi = new THREE.HemisphereLight('#f0f9ff', '#bfb098', 1.35);
    this.scene.add(hemi);

    const sun = new THREE.DirectionalLight('#fff6e0', 1.8);
    sun.position.set(30, 72, 36);
    sun.castShadow = true;
    sun.shadow.mapSize.width = 2048;
    sun.shadow.mapSize.height = 2048;
    sun.shadow.camera.near = 5;
    sun.shadow.camera.far = 280;
    const d = 140;
    sun.shadow.camera.left = -d;
    sun.shadow.camera.right = d;
    sun.shadow.camera.top = d;
    sun.shadow.camera.bottom = -d;
    sun.shadow.bias = -0.0005;
    this.scene.add(sun);

    const atriumFill = new THREE.PointLight('#fffbeb', 2.8, 110, 1.0);
    atriumFill.position.set(0, 13, 6);
    this.scene.add(atriumFill);

    const fcFill = new THREE.PointLight('#fff7ed', 2.8, 100, 1.0);
    fcFill.position.set(0, 12.5, -80);
    this.scene.add(fcFill);

    // Build massive Midway-style Starlight Plaza
    const textures = loadMallTextures(this.renderer);
    const built = buildStarlightMall(textures, config, this.renderer.capabilities.getMaxAnisotropy());
    this.scene.add(built.group);
    this.clerks = built.clerks;
    this.npcs = built.npcs;
    this.privacyDoors = built.privacyDoors;
    this.interactables = built.interactables;
    this.floorZones = built.floorZones;
    this.seats = built.seats;
    this.galleryElevators = built.galleryElevators;
    this.videosToDispose = built.videosToDispose;
    this.fountainWater = built.fountainWater;
    this.fountainJet = built.fountainJet;
    this.elevatorCab = built.elevatorCab;

    // Spawn at South Grand Atrium looking straight North across fountain, kiosks, food court & 40-screen Cineplex!
    this.character.root.position.set(0, 0, 32);
    this.scene.add(this.character.root);
    this.character.load(config.character);

    this.bindEvents();
    this.animate();
  }

  public sitOnSeat(seatId: string) {
    const seat = this.seats.find((s) => s.id === seatId);
    if (!seat) return;
    this.activeSeat = seat;
    this.character.root.position.copy(seat.seatPos);
    this.character.root.rotation.y = seat.facingYaw + Math.PI;
    this.yaw = seat.facingYaw;
    this.pitch = -0.08; // gently tilt up toward the giant widescreen movie screen!
    this.callbacks.onSeatChange?.(seat);
  }

  public standUp() {
    if (!this.activeSeat) return;
    const sp = this.activeSeat.standPos;
    this.character.root.position.set(sp.x, 0, sp.z);
    this.activeSeat = null;
    this.pitch = 0.14;
    this.callbacks.onSeatChange?.(null);
  }

  public rideGalleryElevator(galleryId: string, floorIdx: number) {
    const elev = this.galleryElevators.find((e) => e.id === galleryId);
    if (!elev) return;
    if (this.activeSeat) this.standUp();
    const target = elev.landPos(floorIdx);
    this.character.root.position.copy(target);
    this.yaw = elev.facingYaw;
    this.character.root.rotation.y = elev.facingYaw + Math.PI;
  }

  public toggleDoor(doorId: string) {
    const door = this.privacyDoors.find((d) => d.id === doorId);
    if (!door) return;
    door.isOpen = !door.isOpen;
    const mat = door.doorMesh.material as THREE.MeshStandardMaterial;
    const oldMap = mat.map;
    mat.map = createPrivacyDoorTexture(door.storeName, door.accent, door.isOpen);
    mat.needsUpdate = true;
    oldMap?.dispose();

    const nextTarget: InteractionTarget = {
      type: 'door',
      doorId: door.id,
      storeName: door.storeName,
      isOpen: door.isOpen,
      label: door.isOpen ? `Close ${door.storeName} Privacy Door` : `Open ${door.storeName} Privacy Door`,
    };
    door.interactZone.target = nextTarget;
    if (this.currentInteract?.type === 'door' && this.currentInteract.doorId === door.id) {
      this.currentInteract = nextTarget;
      this.callbacks.onInteractChange?.(nextTarget);
    }
  }

  public applyOutfit(equipped: Partial<Record<ClothingCategory, ClothingItem>>) {
    this.character.applyOutfit(equipped);
  }

  public setFitTuning(tuning: FitTuning) {
    this.character.setFitTuning(tuning);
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
    if (this.activeSeat) this.standUp();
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

  private getZoneName(x: number, y: number, z: number): string {
    if (this.activeSeat) {
      return `${this.activeSeat.storeName} — Screen ${this.activeSeat.roomIndex + 1} (${this.activeSeat.rowLabel})`;
    }
    if (z < -148) return 'Multiplex Auditorium Wing (40 Rooms)';
    if (z < -112) return 'Starlight Cineplex Grand Lobby';
    if (z < -58) return 'Food Court Pavilion';
    if (z < -28 && x <= 82) return 'North Storefront Concourse';
    if (x > 82 && Math.abs(z) > 10 && Math.abs(z) < 66) {
      const museum = z < 0 ? 'Gallari X' : 'Gallari';
      const levelIdx = Math.max(0, Math.min(8, Math.round(-y / 5.4)));
      const levelLabel = levelIdx === 0 ? '1F' : `B${levelIdx}`;
      return `${museum} Underground Museum — ${levelLabel}`;
    }
    if (x > 82) return 'East Underground Gallery Lobby';
    if (x > 28) return 'East Storefront Concourse';
    if (x < -82) return 'West Mega Arcade District';
    if (x < -28) return 'West Storefront Concourse';
    if (z > 36 && x < -11) return 'Raven & Thorn Flagship';
    if (z > 36 && x > 11) return 'Harbor & Coast Flagship';
    if (z > 36) return 'South Fashion Concourse';
    return 'Grand Center Court Atrium';
  }

  private animate = () => {
    this.rafId = requestAnimationFrame(this.animate);
    const delta = Math.min(0.05, this.clock.getDelta());
    const elapsed = this.clock.elapsedTime;

    const forward = new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    const right = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    const move = new THREE.Vector3();

    if (!this.pausedInput && !this.activeSeat) {
      if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) move.add(forward);
      if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) move.sub(forward);
      if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) move.add(right);
      if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) move.sub(right);
      if (this.keys.has('KeyQ')) this.yaw += delta * 1.8;
      if (this.keys.has('KeyR')) this.yaw -= delta * 1.8;
    }

    const isMoving = !this.activeSeat && move.lengthSq() > 0.001;
    if (isMoving) {
      move.normalize();
      const speed = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') ? 26.0 : 12.5;
      const nextX = Math.max(MALL_BOUNDS.minX, Math.min(MALL_BOUNDS.maxX, this.character.root.position.x + move.x * speed * delta));
      const nextZ = Math.max(MALL_BOUNDS.minZ, Math.min(MALL_BOUNDS.maxZ, this.character.root.position.z + move.z * speed * delta));

      // Prevent walking through CLOSED privacy doors on Theater 3X / Gallari X
      let blocked = false;
      for (const door of this.privacyDoors) {
        if (door.isOpen) continue;
        const b = door.barrier;
        if (nextX >= b.minX && nextX <= b.maxX && nextZ >= b.minZ && nextZ <= b.maxZ) {
          blocked = true;
          break;
        }
      }
      if (!blocked) {
        this.character.root.position.x = nextX;
        this.character.root.position.z = nextZ;
      }
      this.character.root.rotation.y = Math.atan2(move.x, move.z);
    }

    // Smoothly track elevation across 1F and all 9 underground gallery levels (1F=0 .. B8=-43.2)
    const px = this.character.root.position.x;
    const pz = this.character.root.position.z;
    const curY = this.character.root.position.y;
    const inUndergroundGallery = px > 82 && px < 138 && Math.abs(pz) > 10 && Math.abs(pz) < 66;

    if (!this.activeSeat) {
      let bestGroundY: number | null = null;
      let bestDist = Infinity;
      for (const fz of this.floorZones) {
        if (px >= fz.minX && px <= fz.maxX && pz >= fz.minZ && pz <= fz.maxZ) {
          const hy = fz.heightFn(px, pz);
          const dist = Math.abs(hy - curY);
          if (dist < 2.8 && dist < bestDist) {
            bestDist = dist;
            bestGroundY = hy;
          }
        }
      }
      const targetGroundY = bestGroundY !== null ? bestGroundY : (inUndergroundGallery ? curY : 0);
      this.character.root.position.y += (targetGroundY - curY) * Math.min(1, delta * 14);
    }

    // Keep underground gallery air crisp and fog-free so distant artworks stay sharp
    const targetFogDensity = inUndergroundGallery && this.character.root.position.y < -1.5 ? 0.0004 : 0.0022;
    this.fog.density += (targetFogDensity - this.fog.density) * Math.min(1, delta * 5);

    // Smoothly swing privacy doors open / closed
    for (const door of this.privacyDoors) {
      const targetRot = door.isOpen ? Math.PI * 0.52 : 0;
      door.pivot.rotation.y += (targetRot - door.pivot.rotation.y) * Math.min(1, delta * 7.5);
    }

    // Animate living strolling NPC shoppers!
    for (const npc of this.npcs) {
      npc.t += npc.speed * npc.dir * delta;
      if (npc.t >= 1) { npc.t = 1; npc.dir = -1; }
      else if (npc.t <= 0) { npc.t = 0; npc.dir = 1; }
      npc.group.position.lerpVectors(npc.start, npc.end, npc.t);
      npc.group.position.y = Math.abs(Math.sin(elapsed * 5.2 + npc.phase)) * 0.03;
      const targetPt = npc.dir === 1 ? npc.end : npc.start;
      npc.group.lookAt(targetPt.x, npc.group.position.y, targetPt.z);
    }

    this.character.update(delta, isMoving);

    // Subtle fountain ripple shimmer & jet pulse
    if (this.fountainWater) {
      this.fountainWater.position.y = 0.72 + Math.sin(elapsed * 2.5) * 0.025;
    }
    if (this.fountainJet) {
      const s = 1 + Math.sin(elapsed * 5.2) * 0.08;
      this.fountainJet.scale.set(1, s, 1);
    }
    // Smoothly glide panoramic glass elevator between Floor 1 & Floor 2
    if (this.elevatorCab) {
      this.elevatorCab.position.y = 4.9 + Math.sin(elapsed * 0.35) * 3.2;
    }

    // Animate procedural clerks (idle breathing + gentle look toward player)
    const pPos = this.character.root.position;
    for (const c of this.clerks) {
      c.torso.position.y = 0.82 + Math.sin(elapsed * 1.8 + c.phase) * 0.012;
      c.head.rotation.y = Math.sin(elapsed * 0.7 + c.phase) * 0.16;
    }

    // Camera positioning (cinematic theater screen view when seated!)
    if (this.activeSeat) {
      const eyeHeight = pPos.y + 1.28;
      const eyePos = new THREE.Vector3(
        pPos.x + Math.sin(this.yaw) * 0.12,
        eyeHeight,
        pPos.z + Math.cos(this.yaw) * 0.12
      );
      const lookAt = new THREE.Vector3(
        pPos.x - Math.sin(this.yaw) * Math.cos(this.pitch) * 14,
        eyeHeight - Math.sin(this.pitch) * 14,
        pPos.z - Math.cos(this.yaw) * Math.cos(this.pitch) * 14
      );
      this.camera.position.lerp(eyePos, 0.18);
      this.camera.lookAt(lookAt);
    } else if (this.firstPerson) {
      const eyePos = new THREE.Vector3(pPos.x, pPos.y + 1.56, pPos.z);
      const lookAt = new THREE.Vector3(
        pPos.x - Math.sin(this.yaw) * Math.cos(this.pitch),
        pPos.y + 1.56 - Math.sin(this.pitch),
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
      if (inUndergroundGallery && pPos.y < -1.0) {
        targetCamPos.y = Math.min(targetCamPos.y, pPos.y + 4.35);
      }
      this.camera.position.lerp(targetCamPos, 0.16);
      this.camera.lookAt(pPos.x, pPos.y + 1.38, pPos.z);
    }

    // Check zone name
    const zone = this.getZoneName(pPos.x, pPos.y, pPos.z);
    if (zone !== this.lastZone) {
      this.lastZone = zone;
      this.callbacks.onZoneChange?.(zone);
    }
    this.callbacks.onPlayerCoords?.(pPos.x, pPos.z, this.yaw);

    // Nearest interaction prompt
    let closest: InteractionTarget | null = null;
    let bestInteractDist = Infinity;
    for (const iz of this.interactables) {
      const d = pPos.distanceTo(iz.position);
      if (d < iz.radius && d < bestInteractDist) {
        bestInteractDist = d;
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
    for (const v of this.videosToDispose) {
      v.pause();
      v.src = '';
    }
    this.videosToDispose = [];
    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    this.renderer.domElement.removeEventListener('mousedown', this.onMouseDown);
    window.removeEventListener('mousemove', this.onMouseMove);
    window.removeEventListener('mouseup', this.onMouseUp);
    this.envTex?.dispose();
    this.pmrem?.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
