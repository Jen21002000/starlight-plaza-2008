import React, { useState } from 'react';
import { FolderOpen, Music, Film, Image as ImageIcon, Gamepad2, User, CheckCircle2, Smartphone, AlertCircle } from 'lucide-react';
import type { MallConfig, MediaFileEntry, StoreMediaKey } from '../types';

interface SetupScreenProps {
  initialConfig: MallConfig;
  onEnter: (config: MallConfig) => void;
}

const OPTIONAL_SLOTS: {
  key: StoreMediaKey;
  title: string;
  desc: string;
  accept: string;
  icon: React.ReactNode;
}[] = [
  { key: 'music', title: 'Mall Radio (MP3s)', desc: 'Multiple MP3 songs echoed via ceiling speakers', accept: 'audio/mpeg,.mp3', icon: <Music size={15} /> },
  { key: 'gallariX', title: 'Gallari X (X Pics)', desc: 'Huge single room with varied frame sizes', accept: 'image/*', icon: <ImageIcon size={15} /> },
  { key: 'theater3X', title: 'Theater 3X (X Videos)', desc: '10 movie rooms • Only files > 1:20 play here', accept: 'video/*', icon: <Film size={15} /> },
  { key: 'gallari', title: 'Gallari (Your Art)', desc: 'Grand art pavilion with varied frame sizes', accept: 'image/*', icon: <ImageIcon size={15} /> },
  { key: 'otakuBox', title: 'OtakuBox (Anime)', desc: '10-screen multiplex for anime episodes', accept: 'video/*', icon: <Film size={15} /> },
  { key: 'theaterPrime', title: 'Theater Prime (Movies)', desc: '10-screen multiplex for full movies', accept: 'video/*', icon: <Film size={15} /> },
  { key: 'showShrine', title: 'Show Shrine (Shows)', desc: '10-screen multiplex for TV series', accept: 'video/*', icon: <Film size={15} /> },
  { key: 'shorts', title: 'Shorts (Phone App)', desc: 'Vertical videos inside your in-world phone', accept: 'video/*', icon: <Smartphone size={15} /> },
  { key: 'gameGuys', title: "GameGuy's (GBA ROMs)", desc: 'Massive arcade packed with .gba cabinets', accept: '.gba,.zip', icon: <Gamepad2 size={15} /> },
  { key: 'gameGold', title: 'GameGold (DS ROMs)', desc: 'Dual-screen arcade packed with .nds cabinets', accept: '.nds,.zip', icon: <Gamepad2 size={15} /> },
];

function probeVideoDuration(url: string): Promise<number | undefined> {
  return new Promise((resolve) => {
    const v = document.createElement('video');
    v.preload = 'metadata';
    let settled = false;
    const timer = window.setTimeout(() => done(undefined), 1500);
    const done = (dur?: number) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      v.onloadedmetadata = null;
      v.onerror = null;
      v.src = '';
      resolve(dur);
    };
    v.onloadedmetadata = () => done(isFinite(v.duration) ? v.duration : undefined);
    v.onerror = () => done(undefined);
    v.src = url;
  });
}

function fileMatchesSlot(key: StoreMediaKey, file: File): boolean {
  const lower = file.name.toLowerCase();
  const type = file.type.toLowerCase();
  switch (key) {
    case 'music':
      return type.startsWith('audio/') || lower.endsWith('.mp3');
    case 'gallariX':
    case 'gallari':
      return type.startsWith('image/') || /\.(png|jpe?g|webp|gif|bmp|avif)$/.test(lower);
    case 'theater3X':
    case 'otakuBox':
    case 'theaterPrime':
    case 'showShrine':
    case 'shorts':
      return type.startsWith('video/') || /\.(mp4|webm|mov|mkv|m4v|avi|wmv|flv|ogv|mpg|mpeg|ts|3gp)$/.test(lower);
    case 'gameGuys':
      return /\.(gba|zip)$/.test(lower);
    case 'gameGold':
      return /\.(nds|zip)$/.test(lower);
  }
}

export const SetupScreen: React.FC<SetupScreenProps> = ({ initialConfig, onEnter }) => {
  const [config, setConfig] = useState<MallConfig>(initialConfig);
  const [charFolderNote, setCharFolderNote] = useState<string>('');

  const hasRequiredChar = Boolean(
    config.character.objFile &&
    config.character.idleFbxFile &&
    config.character.walkFbxFile
  );

  const handleCharacterFolderPick = (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const files = Array.from(fileList);
    const firstRel = (files[0] as File & { webkitRelativePath?: string }).webkitRelativePath || '';
    const folderName = firstRel.includes('/') ? firstRel.split('/')[0] : 'Folder';

    const objs = files.filter((f) => f.name.toLowerCase().endsWith('.obj'));
    const fbxs = files.filter((f) => f.name.toLowerCase().endsWith('.fbx'));
    const imgs = files.filter((f) => /\.(png|jpe?g|webp)$/i.test(f.name) && !/thumb|preview|icon/i.test(f.name));

    // Pick largest .obj (avoids tiny accessories/helpers)
    const objFile = objs.length > 0 ? objs.reduce((a, b) => (b.size > a.size ? b : a)) : null;

    // Match Idle & Walk .fbx by filename, falling back to distinct remaining files
    let idleFile = fbxs.find((f) => /idle|stand|breath|t[-_ ]?pose|bind|rest/i.test(f.name)) ?? null;
    let walkFile = fbxs.find((f) => /walk|stride|locomotion|run|jog|move/i.test(f.name) && f !== idleFile) ?? null;
    const remainingFbxs = fbxs.filter((f) => f !== idleFile && f !== walkFile);
    if (!idleFile && remainingFbxs.length > 0) idleFile = remainingFbxs.shift() ?? null;
    if (!walkFile && remainingFbxs.length > 0) walkFile = remainingFbxs.shift() ?? null;

    // Match PBR texture maps (preferring explicit suffixes, then clean diffuse fallback)
    const isNormal = (n: string) => /(?:^|[_\-\s.])(normal|norm|nrm|nrml|nor)(?:[_\-\s.]|$)|_n\./i.test(n);
    const isMetal = (n: string) => /(?:^|[_\-\s.])(metallic|metalness|metal|met)(?:[_\-\s.]|$)|_m\./i.test(n);
    const isRough = (n: string) => /(?:^|[_\-\s.])(roughness|rough|rgh)(?:[_\-\s.]|$)|_r\./i.test(n);
    const isBase = (n: string) => /(?:^|[_\-\s.])(basecolor|base[_\- ]?colou?r|albedo|diffuse|diff|color|col|bc)(?:[_\-\s.]|$)/i.test(n);
    const isSkipTex = (n: string) => /(?:^|[_\-\s.])(ao|ambient|occlusion|height|disp|displacement|bump|mask|alpha|emissive|glow|spec|specular|orm)(?:[_\-\s.]|$)/i.test(n);

    const normalFile = imgs.find((f) => isNormal(f.name)) ?? null;
    const metalFile = imgs.find((f) => isMetal(f.name)) ?? null;
    const roughFile = imgs.find((f) => isRough(f.name)) ?? null;
    let baseFile = imgs.find((f) => isBase(f.name) && f !== normalFile && f !== metalFile && f !== roughFile) ?? null;
    if (!baseFile) {
      baseFile = imgs.find((f) => !isNormal(f.name) && !isMetal(f.name) && !isRough(f.name) && !isSkipTex(f.name)) ?? null;
    }

    const matched: string[] = [];
    if (objFile) matched.push('OBJ');
    if (idleFile) matched.push('Idle FBX');
    if (walkFile) matched.push('Walk FBX');
    if (baseFile) matched.push('BaseColor');
    if (normalFile) matched.push('Normal');
    if (metalFile) matched.push('Metallic');
    if (roughFile) matched.push('Roughness');

    setConfig((prev) => {
      const textureFiles = [...prev.character.textureFiles];
      const textureUrls = [...prev.character.textureUrls];
      const setTex = (idx: number, f: File | null) => {
        if (!f) return;
        textureFiles[idx] = f;
        textureUrls[idx] = URL.createObjectURL(f);
      };
      setTex(0, baseFile);
      setTex(1, normalFile);
      setTex(2, metalFile);
      setTex(3, roughFile);
      return {
        ...prev,
        character: {
          ...prev.character,
          objFile: objFile ?? prev.character.objFile,
          objUrl: objFile ? URL.createObjectURL(objFile) : prev.character.objUrl,
          idleFbxFile: idleFile ?? prev.character.idleFbxFile,
          idleFbxUrl: idleFile ? URL.createObjectURL(idleFile) : prev.character.idleFbxUrl,
          walkFbxFile: walkFile ?? prev.character.walkFbxFile,
          walkFbxUrl: walkFile ? URL.createObjectURL(walkFile) : prev.character.walkFbxUrl,
          textureFiles,
          textureUrls,
        },
      };
    });

    setCharFolderNote(
      matched.length > 0
        ? `From "${folderName}/": loaded ${matched.join(', ')}`
        : `No .obj, .fbx, or PNG/JPG textures found inside "${folderName}/"`
    );
  };

  const handleCharFile = (kind: 'obj' | 'idle' | 'walk', file: File | null) => {
    if (!file) return;
    const url = URL.createObjectURL(file);
    setConfig((prev) => ({
      ...prev,
      character: {
        ...prev.character,
        objFile: kind === 'obj' ? file : prev.character.objFile,
        objUrl: kind === 'obj' ? url : prev.character.objUrl,
        idleFbxFile: kind === 'idle' ? file : prev.character.idleFbxFile,
        idleFbxUrl: kind === 'idle' ? url : prev.character.idleFbxUrl,
        walkFbxFile: kind === 'walk' ? file : prev.character.walkFbxFile,
        walkFbxUrl: kind === 'walk' ? url : prev.character.walkFbxUrl,
      },
    }));
  };

  const handleCharTex = (slotIdx: number, file: File | null) => {
    if (!file) return;
    const url = URL.createObjectURL(file);
    setConfig((prev) => {
      const textureFiles = [...prev.character.textureFiles];
      const textureUrls = [...prev.character.textureUrls];
      textureFiles[slotIdx] = file;
      textureUrls[slotIdx] = url;
      return {
        ...prev,
        character: { ...prev.character, textureFiles, textureUrls },
      };
    });
  };

  const handleFolderPick = (key: StoreMediaKey, fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const list = Array.from(fileList).filter((f) => fileMatchesSlot(key, f));

    // Extract selected folder name if provided by webkitdirectory
    const firstRelPath = (fileList[0] as File & { webkitRelativePath?: string }).webkitRelativePath || '';
    const folderName = firstRelPath.includes('/') ? firstRelPath.split('/')[0] : '';

    const entries: MediaFileEntry[] = list.map((f, i) => ({
      id: `${key}_${i}_${f.name}`,
      name: f.name,
      url: URL.createObjectURL(f),
      size: f.size,
      mimeType: f.type,
      file: f,
    }));

    // Update UI immediately so large Theater 3X folders never look frozen/ignored
    setConfig((prev) => ({
      ...prev,
      files: { ...prev.files, [key]: entries },
      paths: {
        ...prev.paths,
        [key]: folderName ? `${folderName}/ (${entries.length} matching)` : `${entries.length} file(s) loaded`,
      },
    }));

    // Probe Theater 3X video runtimes asynchronously in small batches
    if (key === 'theater3X' && entries.length > 0) {
      let cursor = 0;
      const concurrency = 4;
      const runWorker = async () => {
        while (cursor < entries.length) {
          const entry = entries[cursor++];
          const dur = await probeVideoDuration(entry.url);
          if (dur !== undefined) {
            setConfig((prev) => {
              const current = prev.files.theater3X;
              if (!current.some((item) => item.id === entry.id)) return prev;
              return {
                ...prev,
                files: {
                  ...prev.files,
                  theater3X: current.map((item) =>
                    item.id === entry.id ? { ...item, duration: dur } : item
                  ),
                },
              };
            });
          }
        }
      };
      for (let w = 0; w < Math.min(concurrency, entries.length); w++) {
        void runWorker();
      }
    }
  };

  return (
    <div className="setup-backdrop">
      <div className="setup-shell">
        <div className="setup-header">
          <div>
            <h1 className="setup-title">Starlight Plaza</h1>
            <p className="setup-subtitle">
              Configure your character model and media directories. Any store without files displays <strong>OPENING SOON</strong>.
            </p>
          </div>
          <span className="setup-era-badge">2008 Edition</span>
        </div>

        {/* IDENTITY */}
        <div className="setup-section">
          <h2><User size={16} /> Shopper Profile</h2>
          <div className="setup-card" style={{ maxWidth: 420 }}>
            <div className="setup-card-title">Your Name</div>
            <input
              id="player-name-input"
              className="setup-input"
              value={config.playerName}
              placeholder="e.g. Jordan"
              onChange={(e) => setConfig((prev) => ({ ...prev, playerName: e.target.value }))}
            />
          </div>
        </div>

        {/* REQUIRED CHARACTER UPLOAD */}
        <div className="setup-section">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 10 }}>
            <h2 style={{ margin: 0 }}><User size={16} /> Character Model (Required)</h2>
            <label className="file-btn" style={{ background: 'rgba(16,185,129,0.18)', borderColor: 'rgba(16,185,129,0.5)', color: '#a7f3d0', fontWeight: 700, cursor: 'pointer' }}>
              <FolderOpen size={14} /> Choose Character Folder (Auto-Fill All)
              <input
                type="file"
                multiple
                {...({ webkitdirectory: '', directory: '' } as React.InputHTMLAttributes<HTMLInputElement>)}
                onChange={(e) => {
                  handleCharacterFolderPick(e.target.files);
                  e.target.value = '';
                }}
              />
            </label>
          </div>
          {charFolderNote && (
            <div style={{ fontSize: 12, color: charFolderNote.startsWith('No ') ? '#fda4af' : '#86efac', marginBottom: 10, padding: '6px 10px', borderRadius: 6, background: 'rgba(15,23,42,0.55)', border: '1px solid rgba(148,163,184,0.2)' }}>
              {charFolderNote}
            </div>
          )}
          <div className="setup-grid-3">
            <div className={`setup-card ${config.character.objFile ? 'ready' : 'missing-req'}`}>
              <div className="setup-card-top">
                <span className="setup-card-title">Character .OBJ</span>
                <span className={`setup-badge ${config.character.objFile ? 'ok' : 'req'}`}>
                  {config.character.objFile ? 'Loaded' : 'Required'}
                </span>
              </div>
              <span className="setup-card-desc">
                {config.character.objFile ? config.character.objFile.name : 'Base un-clothed character mesh'}
              </span>
              <label className="file-btn">
                <FolderOpen size={14} /> Choose .OBJ
                <input type="file" accept=".obj" onChange={(e) => handleCharFile('obj', e.target.files?.[0] ?? null)} />
              </label>
            </div>

            <div className={`setup-card ${config.character.idleFbxFile ? 'ready' : 'missing-req'}`}>
              <div className="setup-card-top">
                <span className="setup-card-title">Idle Animation .FBX</span>
                <span className={`setup-badge ${config.character.idleFbxFile ? 'ok' : 'req'}`}>
                  {config.character.idleFbxFile ? 'Loaded' : 'Required'}
                </span>
              </div>
              <span className="setup-card-desc">
                {config.character.idleFbxFile ? config.character.idleFbxFile.name : 'Rigged idle pose (with textures ideally)'}
              </span>
              <label className="file-btn">
                <FolderOpen size={14} /> Choose Idle .FBX
                <input type="file" accept=".fbx" onChange={(e) => handleCharFile('idle', e.target.files?.[0] ?? null)} />
              </label>
            </div>

            <div className={`setup-card ${config.character.walkFbxFile ? 'ready' : 'missing-req'}`}>
              <div className="setup-card-top">
                <span className="setup-card-title">Walk Animation .FBX</span>
                <span className={`setup-badge ${config.character.walkFbxFile ? 'ok' : 'req'}`}>
                  {config.character.walkFbxFile ? 'Loaded' : 'Required'}
                </span>
              </div>
              <span className="setup-card-desc">
                {config.character.walkFbxFile ? config.character.walkFbxFile.name : 'Rigged walk cycle'}
              </span>
              <label className="file-btn">
                <FolderOpen size={14} /> Choose Walk .FBX
                <input type="file" accept=".fbx" onChange={(e) => handleCharFile('walk', e.target.files?.[0] ?? null)} />
              </label>
            </div>
          </div>

          <div className="setup-grid-2" style={{ marginTop: 10 }}>
            {[
              'BaseColor / Diffuse (PNG/JPG)',
              'Normal Map (PNG/JPG)',
              'Metallic Map (PNG/JPG)',
              'Roughness Map (PNG/JPG)',
            ].map((label, idx) => (
              <div key={label} className={`setup-card ${config.character.textureFiles[idx] ? 'ready' : ''}`}>
                <div className="setup-card-top">
                  <span className="setup-card-title">{label}</span>
                  <span className="setup-badge">{config.character.textureFiles[idx] ? 'Set' : 'Optional'}</span>
                </div>
                <label className="file-btn">
                  <ImageIcon size={13} /> {config.character.textureFiles[idx]?.name ?? 'Attach PNG / JPG / WebP'}
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp,.png,.jpg,.jpeg,.webp"
                    onChange={(e) => handleCharTex(idx, e.target.files?.[0] ?? null)}
                  />
                </label>
              </div>
            ))}
          </div>
        </div>

        {/* OPTIONAL MEDIA & ROM PATHS */}
        <div className="setup-section">
          <h2><FolderOpen size={16} /> Store Directories & Media Paths (Optional)</h2>
          <div className="setup-grid-2">
            {OPTIONAL_SLOTS.map((slot) => {
              const count = config.files[slot.key].length;
              return (
                <div key={slot.key} className={`setup-card ${count > 0 ? 'ready' : ''}`}>
                  <div className="setup-card-top">
                    <span className="setup-card-title" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      {slot.icon} {slot.title}
                    </span>
                    <span className={`setup-badge ${count > 0 ? 'ok' : ''}`}>
                      {count > 0 ? `${count} loaded` : 'Opening Soon'}
                    </span>
                  </div>
                  <span className="setup-card-desc">{slot.desc}</span>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <input
                      className="setup-input"
                      placeholder="Local path note (e.g. C:\Media\...)"
                      value={config.paths[slot.key]}
                      onChange={(e) =>
                        setConfig((prev) => ({
                          ...prev,
                          paths: { ...prev.paths, [slot.key]: e.target.value },
                        }))
                      }
                    />
                    <label className="file-btn" style={{ whiteSpace: 'nowrap' }}>
                      <FolderOpen size={13} /> Choose Folder
                      <input
                        type="file"
                        multiple
                        {...({ webkitdirectory: '', directory: '' } as React.InputHTMLAttributes<HTMLInputElement>)}
                        onChange={(e) => {
                          handleFolderPick(slot.key, e.target.files);
                          e.target.value = '';
                        }}
                      />
                    </label>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="setup-footer">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, color: hasRequiredChar ? '#86efac' : '#fda4af' }}>
            {hasRequiredChar ? <CheckCircle2 size={16} /> : <AlertCircle size={16} />}
            {hasRequiredChar
              ? 'Character ready! You can enter Starlight Plaza.'
              : 'Supply your .OBJ, Idle .FBX, and Walk .FBX files to enter the mall.'}
          </div>
          <button
            id="enter-mall-btn"
            className="enter-btn"
            disabled={!hasRequiredChar}
            onClick={() => onEnter(config)}
          >
            Enter Starlight Plaza →
          </button>
        </div>
      </div>
    </div>
  );
};
