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
  graniteDark: THREE.Texture;
  ceilingGrid: THREE.Texture;
  travertine: THREE.Texture;
  cinemaVelvet: THREE.Texture;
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
    terrazzo: loadRepeating('/textures/terrazzo_floor.jpg', 32, 32, aniso),
    theaterCarpet: loadRepeating('/textures/theater_carpet.jpg', 8, 10, aniso),
    arcadeCarpet: loadRepeating('/textures/arcade_carpet.jpg', 9, 9, aniso),
    wallPanel: loadRepeating('/textures/mall_wall_panel.jpg', 6, 3, aniso),
    foodcourtTile: loadRepeating('/textures/foodcourt_tile.jpg', 18, 12, aniso),
    brushedMetal: loadRepeating('/textures/brushed_metal.jpg', 2, 2, aniso),
    galleryWall: loadRepeating('/textures/gallery_wall.jpg', 5, 2, aniso),
    gothFloor: loadRepeating('/textures/goth_floor.jpg', 9, 7, aniso),
    aeroWood: loadRepeating('/textures/aero_wood.jpg', 8, 6, aniso),
    graniteDark: loadRepeating('/textures/granite_dark.jpg', 6, 6, aniso),
    ceilingGrid: loadRepeating('/textures/mall_ceiling_grid.jpg', 10, 10, aniso),
    travertine: loadRepeating('/textures/travertine_stone.jpg', 4, 2, aniso),
    cinemaVelvet: loadRepeating('/textures/cinema_velvet.jpg', 4, 2, aniso),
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

  // Subtle glossy 2008 acrylic reflection bar
  const sheen = ctx.createLinearGradient(0, 0, 0, 110);
  sheen.addColorStop(0, 'rgba(255,255,255,0.18)');
  sheen.addColorStop(1, 'rgba(255,255,255,0.0)');
  ctx.fillStyle = sheen;
  ctx.fillRect(0, 0, canvas.width, 110);

  // Brushed aluminum frame border
  ctx.strokeStyle = 'rgba(255,255,255,0.55)';
  ctx.lineWidth = 10;
  ctx.strokeRect(8, 8, canvas.width - 16, canvas.height - 16);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.shadowColor = 'rgba(0,0,0,0.72)';
  ctx.shadowBlur = 18;
  ctx.shadowOffsetY = 5;
  ctx.fillStyle = textColor;
  ctx.font = 'bold 88px "Trebuchet MS", "Segoe UI", Arial, sans-serif';
  ctx.fillText(title, canvas.width / 2, subtitle ? 108 : 128);

  if (subtitle) {
    ctx.shadowBlur = 8;
    ctx.font = '600 30px "Segoe UI", Arial, sans-serif';
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    ctx.fillText(subtitle.toUpperCase(), canvas.width / 2, 186);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

export function createBannerTexture(line1: string, line2: string, colorA: string, colorB: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 640;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 0, 640);
  grad.addColorStop(0, colorA);
  grad.addColorStop(1, colorB);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 640);

  // Subtle decorative stripe
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  ctx.fillRect(0, 50, 256, 8);
  ctx.fillRect(0, 582, 256, 8);

  ctx.textAlign = 'center';
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 42px "Trebuchet MS", sans-serif';
  ctx.fillText(line1, 128, 290);
  ctx.font = '600 24px "Segoe UI", sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  ctx.fillText(line2, 128, 340);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export function createMoviePosterTexture(title: string, tagline: string, bgA: string, bgB: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 384;
  canvas.height = 576;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 384, 576);
  grad.addColorStop(0, bgA);
  grad.addColorStop(1, bgB);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 384, 576);

  ctx.fillStyle = 'rgba(255,255,255,0.1)';
  ctx.beginPath();
  ctx.arc(192, 220, 120, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = 'rgba(255,255,255,0.45)';
  ctx.lineWidth = 6;
  ctx.strokeRect(14, 14, 356, 548);

  ctx.textAlign = 'center';
  ctx.fillStyle = '#fde68a';
  ctx.font = '700 20px "Segoe UI", sans-serif';
  ctx.fillText('NOW SHOWING', 192, 72);

  ctx.fillStyle = '#fff';
  ctx.font = 'bold 44px "Trebuchet MS", sans-serif';
  ctx.fillText(title, 192, 420);

  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.font = '600 18px "Segoe UI", sans-serif';
  ctx.fillText(tagline, 192, 468);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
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
  ctx.fillRect(0, 0, canvas.width, 98);

  ctx.fillStyle = accent;
  ctx.fillRect(0, 98, canvas.width, 10);

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 54px "Trebuchet MS", Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(`${storeName} — 2008 MENU`, canvas.width / 2, 49);

  ctx.textAlign = 'left';
  ctx.font = '600 29px "Segoe UI", monospace';
  lines.slice(0, 7).forEach((line, i) => {
    const y = 162 + i * 48;
    ctx.fillStyle = i % 2 === 0 ? '#f8fafc' : '#fde68a';
    ctx.fillText(line, 48, y);
  });

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export function createOpeningSoonTexture(storeName: string, isGeneric = false): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  // Realistic rolling corrugated aluminum mall security gate
  ctx.fillStyle = '#252a33';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  for (let y = 0; y < canvas.height; y += 22) {
    ctx.fillStyle = y % 44 === 0 ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.28)';
    ctx.fillRect(0, y, canvas.width, 10);
  }

  ctx.fillStyle = 'rgba(15, 18, 24, 0.92)';
  ctx.strokeStyle = isGeneric ? '#94a3b8' : '#facc15';
  ctx.lineWidth = 8;
  ctx.fillRect(140, 120, canvas.width - 280, 260);
  ctx.strokeRect(140, 120, canvas.width - 280, 260);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = isGeneric ? '#e2e8f0' : '#facc15';
  ctx.font = 'bold 80px "Trebuchet MS", Arial, sans-serif';
  ctx.fillText(isGeneric ? 'SPACE AVAILABLE' : 'OPENING SOON', canvas.width / 2, 218);

  ctx.fillStyle = '#cbd5e1';
  ctx.font = '600 30px "Segoe UI", Arial, sans-serif';
  ctx.fillText(
    isGeneric ? 'LEASING INQUIRIES • STARLIGHT PLAZA' : `${storeName} • Supply folder in Setup`,
    canvas.width / 2,
    306
  );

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
    grad.addColorStop(1, '#090d16');
  } else {
    grad.addColorStop(0, index % 2 === 0 ? '#78350f' : '#1e293b');
    grad.addColorStop(1, '#09090b');
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 384);

  ctx.fillStyle = 'rgba(255,255,255,0.045)';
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

export function createTheaterMarqueeTexture(roomNumber: number, label: string, accent: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 2048;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 2048, 512);
  grad.addColorStop(0, '#0a0a10');
  grad.addColorStop(0.5, '#181422');
  grad.addColorStop(1, '#0a0a10');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 2048, 512);

  // Outer glowing border
  ctx.strokeStyle = accent;
  ctx.lineWidth = 18;
  ctx.strokeRect(18, 18, 2012, 476);

  // Left numbered badge box
  ctx.fillStyle = accent;
  ctx.fillRect(48, 56, 360, 400);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#0a0a10';
  ctx.font = 'bold 54px "Trebuchet MS", Arial, sans-serif';
  ctx.fillText('THEATER', 228, 138);
  ctx.font = 'bold 210px "Trebuchet MS", Arial, sans-serif';
  ctx.fillText(`${roomNumber}`, 228, 310);

  // Right ultra-crisp movie title (2-line wrap if long so text is always sharp and HUGE!)
  const clean = label.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim();
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffffff';
  const words = clean.split(/\s+/);
  let line1 = '';
  let line2 = '';
  for (const w of words) {
    if ((line1 + ' ' + w).trim().length <= 24) line1 = (line1 + ' ' + w).trim();
    else line2 = (line2 + ' ' + w).trim();
  }
  if (line2.length > 26) line2 = line2.slice(0, 25) + '…';

  if (line2) {
    ctx.font = 'bold 92px "Trebuchet MS", "Segoe UI", Arial, sans-serif';
    ctx.fillText(line1, 464, 178);
    ctx.font = 'bold 80px "Trebuchet MS", "Segoe UI", Arial, sans-serif';
    ctx.fillStyle = '#e2e8f0';
    ctx.fillText(line2, 464, 290);
  } else {
    ctx.font = 'bold 108px "Trebuchet MS", "Segoe UI", Arial, sans-serif';
    ctx.fillText(line1, 464, 224);
  }

  ctx.font = '700 40px "Segoe UI", Arial, sans-serif';
  ctx.fillStyle = accent;
  ctx.fillText('NOW PLAYING  •  PRESS [E] FOR FULL SCREEN & AUDIO', 464, 404);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  return tex;
}

export function createPrivacyDoorTexture(storeName: string, accent: string, isOpen: boolean): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 1024;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#0c0d12';
  ctx.fillRect(0, 0, 1024, 1024);

  // Subtle brushed tinted-glass diagonal sheen
  const sheen = ctx.createLinearGradient(0, 0, 1024, 1024);
  sheen.addColorStop(0, 'rgba(255,255,255,0.06)');
  sheen.addColorStop(0.45, 'rgba(255,255,255,0.01)');
  sheen.addColorStop(0.55, 'rgba(255,255,255,0.05)');
  sheen.addColorStop(1, 'rgba(0,0,0,0.2)');
  ctx.fillStyle = sheen;
  ctx.fillRect(0, 0, 1024, 1024);

  ctx.strokeStyle = accent;
  ctx.lineWidth = 22;
  ctx.strokeRect(32, 32, 960, 960);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  // Badge
  ctx.fillStyle = accent;
  ctx.fillRect(280, 160, 464, 96);
  ctx.fillStyle = '#09090b';
  ctx.font = 'bold 46px "Trebuchet MS", Arial, sans-serif';
  ctx.fillText('18+  •  PRIVATE ROOM', 512, 208);

  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 104px "Trebuchet MS", Arial, sans-serif';
  ctx.fillText(storeName.toUpperCase(), 512, 420);

  ctx.fillStyle = '#94a3b8';
  ctx.font = '600 42px "Segoe UI", Arial, sans-serif';
  ctx.fillText('MEMBERS & PERSONAL COLLECTION', 512, 520);

  ctx.fillStyle = isOpen ? '#4ade80' : '#facc15';
  ctx.font = 'bold 54px monospace';
  ctx.fillText(isOpen ? '[E] CLOSE DOOR' : '[E] OPEN DOOR', 512, 700);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

export function createFloorPlaqueTexture(floorLabel: number | string, accent: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#111827';
  ctx.fillRect(0, 0, 512, 256);
  ctx.strokeStyle = accent;
  ctx.lineWidth = 12;
  ctx.strokeRect(10, 10, 492, 236);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const lbl = typeof floorLabel === 'number' ? `${floorLabel}F` : floorLabel;
  ctx.fillStyle = accent;
  ctx.font = 'bold 118px "Trebuchet MS", sans-serif';
  ctx.fillText(lbl, 256, 114);
  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 34px "Segoe UI", sans-serif';
  ctx.fillText(`GALLERY LEVEL ${lbl}`, 256, 198);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export function createRoomDoorTexture(roomNumber: number, label: string, accent: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 768;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#18181f';
  ctx.fillRect(0, 0, 512, 768);

  ctx.fillStyle = '#242430';
  ctx.fillRect(36, 36, 440, 696);
  ctx.strokeStyle = accent;
  ctx.lineWidth = 6;
  ctx.strokeRect(36, 36, 440, 696);

  ctx.fillStyle = '#09090b';
  ctx.fillRect(96, 100, 320, 150);
  ctx.strokeStyle = accent;
  ctx.lineWidth = 5;
  ctx.strokeRect(96, 100, 320, 150);

  ctx.fillStyle = accent;
  ctx.textAlign = 'center';
  ctx.font = 'bold 90px "Trebuchet MS", sans-serif';
  ctx.fillText(`${roomNumber}`, 256, 200);

  ctx.fillStyle = '#e2e8f0';
  ctx.font = '600 26px "Segoe UI", sans-serif';
  ctx.fillText(label.slice(0, 20), 256, 320);

  ctx.fillStyle = '#94a3b8';
  ctx.font = '500 22px monospace';
  ctx.fillText('[E] WATCH IN ROOM', 256, 370);

  ctx.fillStyle = '#d4af37';
  ctx.fillRect(88, 520, 336, 26);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Synthesizes woven/grained PBR fabric textures so garments never look like flat plastic! */
const fabricCache = new Map<string, THREE.CanvasTexture>();
export function getFabricTexture(style: string, baseHex: string, accentHex: string): THREE.CanvasTexture {
  const key = `${style}_${baseHex}_${accentHex}`;
  const cached = fabricCache.get(key);
  if (cached) return cached;

  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 256, 256);

  if (style === 'denim') {
    // Diagonal twill weave
    ctx.strokeStyle = 'rgba(255,255,255,0.09)';
    ctx.lineWidth = 1;
    for (let i = -256; i < 512; i += 4) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i + 256, 256);
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(0,0,0,0.12)';
    for (let i = -256; i < 512; i += 6) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i + 256, 256);
      ctx.stroke();
    }
  } else if (style === 'knit') {
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    for (let y = 0; y < 256; y += 8) {
      for (let x = 0; x < 256; x += 6) {
        ctx.fillRect(x, y, 2, 5);
      }
    }
  } else if (style === 'lace') {
    ctx.strokeStyle = accentHex;
    ctx.globalAlpha = 0.25;
    ctx.lineWidth = 2;
    for (let y = 12; y < 256; y += 24) {
      for (let x = 12; x < 256; x += 24) {
        ctx.beginPath();
        ctx.arc(x, y, 8, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;
  } else if (style === 'leather') {
    for (let i = 0; i < 1600; i++) {
      const x = Math.random() * 256;
      const y = Math.random() * 256;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.12)';
      ctx.fillRect(x, y, 3, 2);
    }
  } else {
    // Subtle woven cotton grain
    for (let y = 0; y < 256; y += 4) {
      ctx.fillStyle = y % 8 === 0 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.035)';
      ctx.fillRect(0, y, 256, 2);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  tex.colorSpace = THREE.SRGBColorSpace;
  fabricCache.set(key, tex);
  return tex;
}
