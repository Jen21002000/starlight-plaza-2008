import * as THREE from 'three';

export interface MallTextures {
  terrazzo: THREE.Texture;
  theaterCarpet: THREE.Texture;
  arcadeCarpet: THREE.Texture;
  wallPanel: THREE.Texture;
  foodcourtTile: THREE.Texture;
  brushedMetal: THREE.Texture;
  galleryWall: THREE.Texture;
  gothFloor: THREE.Texture;
  aeroWood: THREE.Texture;
}

const loader = new THREE.TextureLoader();

function loadRepeating(path: string, repeatX: number, repeatY: number, maxAnisotropy: number): THREE.Texture {
  const tex = loader.load(path);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, maxAnisotropy);
  tex.needsUpdate = true;
  return tex;
}

export function loadMallTextures(renderer: THREE.WebGLRenderer): MallTextures {
  const aniso = renderer.capabilities.getMaxAnisotropy();
  return {
    terrazzo: loadRepeating('/textures/terrazzo_floor.jpg', 20, 20, aniso),
    theaterCarpet: loadRepeating('/textures/theater_carpet.jpg', 6, 8, aniso),
    arcadeCarpet: loadRepeating('/textures/arcade_carpet.jpg', 7, 7, aniso),
    wallPanel: loadRepeating('/textures/mall_wall_panel.jpg', 4, 2, aniso),
    foodcourtTile: loadRepeating('/textures/foodcourt_tile.jpg', 12, 8, aniso),
    brushedMetal: loadRepeating('/textures/brushed_metal.jpg', 2, 2, aniso),
    galleryWall: loadRepeating('/textures/gallery_wall.jpg', 4, 2, aniso),
    gothFloor: loadRepeating('/textures/goth_floor.jpg', 7, 5, aniso),
    aeroWood: loadRepeating('/textures/aero_wood.jpg', 6, 5, aniso),
  };
}

export function createSignTexture(
  title: string,
  subtitle: string,
  bgPrimary: string,
  bgSecondary: string,
  textColor = '#ffffff'
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, canvas.width, canvas.height);
  grad.addColorStop(0, bgPrimary);
  grad.addColorStop(1, bgSecondary);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Subtle 2008 brushed sheen lines
  ctx.fillStyle = 'rgba(255,255,255,0.06)';
  ctx.fillRect(0, 0, canvas.width, 96);

  // Metallic frame border
  ctx.strokeStyle = 'rgba(255,255,255,0.45)';
  ctx.lineWidth = 10;
  ctx.strokeRect(10, 10, canvas.width - 20, canvas.height - 20);

  // Main title
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.shadowColor = 'rgba(0,0,0,0.65)';
  ctx.shadowBlur = 16;
  ctx.shadowOffsetY = 5;
  ctx.fillStyle = textColor;
  ctx.font = 'bold 92px "Trebuchet MS", "Segoe UI", Arial, sans-serif';
  ctx.fillText(title, canvas.width / 2, subtitle ? 108 : 128);

  if (subtitle) {
    ctx.shadowBlur = 8;
    ctx.font = '600 32px "Segoe UI", Arial, sans-serif';
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.fillText(subtitle.toUpperCase(), canvas.width / 2, 188);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export function createMenuBoardTexture(
  storeName: string,
  color: string,
  accent: string,
  lines: string[]
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#141418';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.fillStyle = color;
  ctx.fillRect(0, 0, canvas.width, 96);

  ctx.fillStyle = accent;
  ctx.fillRect(0, 96, canvas.width, 8);

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 54px "Trebuchet MS", Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(`${storeName} — 2008 MENU`, canvas.width / 2, 48);

  ctx.textAlign = 'left';
  ctx.font = '600 30px "Segoe UI", monospace';
  lines.slice(0, 7).forEach((line, i) => {
    const y = 158 + i * 48;
    ctx.fillStyle = i % 2 === 0 ? '#f8fafc' : '#fde68a';
    ctx.fillText(line, 48, y);
  });

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createOpeningSoonTexture(storeName: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  // Corrugated metal shutter look
  ctx.fillStyle = '#252930';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  for (let y = 0; y < canvas.height; y += 24) {
    ctx.fillStyle = y % 48 === 0 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.22)';
    ctx.fillRect(0, y, canvas.width, 12);
  }

  // Diagonal caution stripes along bottom
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, canvas.height - 46, canvas.width, 46);
  ctx.clip();
  ctx.fillStyle = '#eab308';
  ctx.fillRect(0, canvas.height - 46, canvas.width, 46);
  ctx.fillStyle = '#18181b';
  for (let x = -60; x < canvas.width + 60; x += 64) {
    ctx.beginPath();
    ctx.moveTo(x, canvas.height);
    ctx.lineTo(x + 28, canvas.height);
    ctx.lineTo(x + 56, canvas.height - 46);
    ctx.lineTo(x + 28, canvas.height - 46);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  // Banner plaque
  ctx.fillStyle = 'rgba(15, 18, 24, 0.9)';
  ctx.strokeStyle = '#facc15';
  ctx.lineWidth = 8;
  ctx.fillRect(140, 110, canvas.width - 280, 260);
  ctx.strokeRect(140, 110, canvas.width - 280, 260);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#facc15';
  ctx.font = 'bold 88px "Trebuchet MS", Arial, sans-serif';
  ctx.fillText('OPENING SOON', canvas.width / 2, 212);

  ctx.fillStyle = '#e2e8f0';
  ctx.font = '600 32px "Segoe UI", Arial, sans-serif';
  ctx.fillText(`${storeName} • Supply files in Setup to unlock`, canvas.width / 2, 304);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createCabinetScreenTexture(title: string, system: 'gba' | 'nds', index: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 384;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 512, 384);
  if (system === 'gba') {
    grad.addColorStop(0, index % 2 === 0 ? '#0c4a6e' : '#312e81');
    grad.addColorStop(1, '#0f172a');
  } else {
    grad.addColorStop(0, index % 2 === 0 ? '#78350f' : '#1e293b');
    grad.addColorStop(1, '#09090b');
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 384);

  // Scanlines
  ctx.fillStyle = 'rgba(255,255,255,0.04)';
  for (let y = 0; y < 384; y += 6) ctx.fillRect(0, y, 512, 2);

  ctx.strokeStyle = system === 'gba' ? '#38bdf8' : '#fbbf24';
  ctx.lineWidth = 8;
  ctx.strokeRect(16, 16, 480, 352);

  ctx.fillStyle = system === 'gba' ? '#7dd3fc' : '#fde047';
  ctx.textAlign = 'center';
  ctx.font = 'bold 28px monospace';
  ctx.fillText(system === 'gba' ? 'GAMEGUY GBA ARCADE' : 'GAMEGOLD DS ARCADE', 256, 78);

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 34px "Trebuchet MS", sans-serif';
  const short = title.replace(/\.(gba|nds|zip)$/i, '').slice(0, 22);
  ctx.fillText(short, 256, 192);

  ctx.fillStyle = '#4ade80';
  ctx.font = 'bold 24px monospace';
  ctx.fillText('PRESS [E] TO PLAY', 256, 300);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createRoomDoorTexture(roomNumber: number, label: string, accent: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 768;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#18181f';
  ctx.fillRect(0, 0, 512, 768);

  // Padded door panels
  ctx.fillStyle = '#23232e';
  ctx.fillRect(36, 36, 440, 696);
  ctx.strokeStyle = accent;
  ctx.lineWidth = 6;
  ctx.strokeRect(36, 36, 440, 696);

  // Glowing room number plaque
  ctx.fillStyle = '#09090b';
  ctx.fillRect(96, 100, 320, 150);
  ctx.strokeStyle = accent;
  ctx.lineWidth = 5;
  ctx.strokeRect(96, 100, 320, 150);

  ctx.fillStyle = accent;
  ctx.textAlign = 'center';
  ctx.font = 'bold 88px "Trebuchet MS", sans-serif';
  ctx.fillText(`${roomNumber}`, 256, 200);

  ctx.fillStyle = '#e2e8f0';
  ctx.font = '600 26px "Segoe UI", sans-serif';
  const short = label.slice(0, 20);
  ctx.fillText(short, 256, 320);

  ctx.fillStyle = '#94a3b8';
  ctx.font = '500 22px monospace';
  ctx.fillText('[E] WATCH IN ROOM', 256, 370);

  // Brass push bar
  ctx.fillStyle = '#d4af37';
  ctx.fillRect(88, 520, 336, 26);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
