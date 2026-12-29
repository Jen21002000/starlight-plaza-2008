import * as THREE from 'three';

export interface ClerkUniform {
  shirt: string;
  pants: string;
  accent: string;
  hair: string;
  skin: string;
  hat?: boolean;
  apron?: boolean;
}

export interface AnimatedClerk {
  group: THREE.Group;
  head: THREE.Object3D;
  torso: THREE.Object3D;
  phase: number;
}

/**
 * Smooth articulated procedural clerk (replaceable placeholder until custom clerk models are imported).
 */
export function buildProceduralClerk(uniform: ClerkUniform, phase = 0): AnimatedClerk {
  const group = new THREE.Group();

  const skinMat = new THREE.MeshStandardMaterial({ color: uniform.skin, roughness: 0.62, metalness: 0.02 });
  const shirtMat = new THREE.MeshStandardMaterial({ color: uniform.shirt, roughness: 0.72, metalness: 0.05 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: uniform.pants, roughness: 0.82, metalness: 0.02 });
  const accentMat = new THREE.MeshStandardMaterial({ color: uniform.accent, roughness: 0.5, metalness: 0.12 });
  const hairMat = new THREE.MeshStandardMaterial({ color: uniform.hair, roughness: 0.68, metalness: 0.08 });
  const shoeMat = new THREE.MeshStandardMaterial({ color: '#1b1b20', roughness: 0.55, metalness: 0.1 });

  // Legs
  [-0.1, 0.1].forEach((x) => {
    const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.072, 0.58, 6, 12), pantsMat);
    leg.position.set(x, 0.44, 0);
    leg.castShadow = true;
    group.add(leg);

    const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.08, 0.22), shoeMat);
    shoe.position.set(x, 0.04, 0.04);
    shoe.castShadow = true;
    group.add(shoe);
  });

  // Torso pivot for idle breathing
  const torso = new THREE.Group();
  torso.position.set(0, 0.82, 0);

  const bodyMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.15, 0.58, 16), shirtMat);
  bodyMesh.position.y = 0.28;
  bodyMesh.castShadow = true;
  torso.add(bodyMesh);

  // Shoulders
  const shoulders = new THREE.Mesh(new THREE.CapsuleGeometry(0.08, 0.34, 6, 12), shirtMat);
  shoulders.rotation.z = Math.PI / 2;
  shoulders.position.y = 0.52;
  torso.add(shoulders);

  // Arms resting naturally forward/down
  [-0.24, 0.24].forEach((x, idx) => {
    const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.055, 0.44, 6, 10), shirtMat);
    arm.position.set(x, 0.28, 0.04);
    arm.rotation.x = -0.18;
    arm.rotation.z = idx === 0 ? 0.1 : -0.1;
    torso.add(arm);

    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.052, 10, 10), skinMat);
    hand.position.set(x * 1.05, 0.04, 0.11);
    torso.add(hand);
  });

  // Optional apron (food court)
  if (uniform.apron) {
    const apron = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.52, 0.03), accentMat);
    apron.position.set(0, 0.16, 0.155);
    torso.add(apron);
  }

  // Name badge
  const badge = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.035, 0.015), new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.3 }));
  badge.position.set(0.09, 0.41, 0.175);
  torso.add(badge);

  // Neck & Head
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.065, 0.12, 12), skinMat);
  neck.position.y = 0.62;
  torso.add(neck);

  const head = new THREE.Group();
  head.position.set(0, 0.78, 0);

  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.135, 16, 16), skinMat);
  skull.scale.set(0.95, 1.08, 0.98);
  skull.castShadow = true;
  head.add(skull);

  // Hair cap
  const hair = new THREE.Mesh(new THREE.SphereGeometry(0.142, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.58), hairMat);
  hair.position.set(0, 0.02, -0.012);
  head.add(hair);

  // Subtle eyes
  const eyeMat = new THREE.MeshStandardMaterial({ color: '#111827', roughness: 0.2 });
  [-0.048, 0.048].forEach((x) => {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.014, 8, 8), eyeMat);
    eye.position.set(x, 0.015, 0.122);
    head.add(eye);
  });

  if (uniform.hat) {
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.15, 0.08, 16), accentMat);
    cap.position.set(0, 0.1, 0);
    head.add(cap);
    const brim = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.02, 0.14), accentMat);
    brim.position.set(0, 0.075, 0.14);
    head.add(brim);
  }

  torso.add(head);
  group.add(torso);

  return { group, head, torso, phase };
}
