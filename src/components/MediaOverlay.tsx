import React, { useEffect, useMemo, useState } from 'react';
import { X, Film, Image as ImageIcon, Gamepad2, Download, AlertTriangle, ChevronLeft, ChevronRight, Maximize2, RotateCcw } from 'lucide-react';
import type { MediaFileEntry } from '../types';

interface MediaOverlayProps {
  kind: 'theater' | 'gallery' | 'arcade';
  storeName: string;
  files: MediaFileEntry[];
  system?: 'gba' | 'nds';
  initialIndex?: number;
  enforceMin80s?: boolean;
  onClose: () => void;
}

function fmtDuration(sec?: number): string {
  if (sec === undefined || !isFinite(sec)) return 'unknown';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${s.toString().padStart(2, '0')}`;
}

function buildEmulatorSrcDoc(romUrl: string, gameTitle: string, system: 'gba' | 'nds'): string {
  const safeTitle = gameTitle.replace(/[<>"'&]/g, '');
  const core = system === 'nds' ? 'nds' : 'gba';
  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    html, body { width: 100%; height: 100%; background: #000; overflow: hidden; font-family: system-ui, sans-serif; color: #fff; }
    #game { width: 100%; height: 100%; }
  </style>
</head>
<body>
  <div id="game"></div>
  <script>
    window.EJS_player = '#game';
    window.EJS_core = '${core}';
    window.EJS_gameName = '${safeTitle}';
    window.EJS_gameUrl = '${romUrl}';
    window.EJS_pathtodata = 'https://cdn.emulatorjs.org/stable/data/';
    window.EJS_color = '${system === 'nds' ? '#f59e0b' : '#38bdf8'}';
    window.EJS_startOnLoaded = true;
    window.EJS_backgroundBlur = false;
  </script>
  <script src="https://cdn.emulatorjs.org/stable/data/loader.js"></script>
</body>
</html>`;
}

export const MediaOverlay: React.FC<MediaOverlayProps> = ({
  kind,
  storeName,
  files,
  system = 'gba',
  initialIndex = 0,
  enforceMin80s = false,
  onClose,
}) => {
  const validFiles = enforceMin80s
    ? files.filter((f) => f.duration === undefined || f.duration >= 80)
    : files;
  const skippedCount = files.length - validFiles.length;

  const [activeIdx, setActiveIdx] = useState(
    Math.min(Math.max(0, initialIndex), Math.max(0, validFiles.length - 1))
  );
  const [imgMeta, setImgMeta] = useState<{ w: number; h: number } | null>(null);
  const [emulatorKey, setEmulatorKey] = useState(0);
  const [playingRom, setPlayingRom] = useState(kind === 'arcade');

  const active = validFiles[activeIdx];

  useEffect(() => {
    setImgMeta(null);
    if (kind === 'arcade') setPlayingRom(true);
  }, [activeIdx, kind]);

  // Arrow keys to browse gallery / arcade / theater list
  useEffect(() => {
    if (kind !== 'gallery' || validFiles.length <= 1) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') setActiveIdx((i) => (i + 1) % validFiles.length);
      else if (e.key === 'ArrowLeft') setActiveIdx((i) => (i - 1 + validFiles.length) % validFiles.length);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [kind, validFiles.length]);

  const emuSrcDoc = useMemo(() => {
    if (kind !== 'arcade' || !active || !playingRom) return '';
    return buildEmulatorSrcDoc(active.url, active.name.replace(/\.(gba|nds|zip)$/i, ''), system);
  }, [kind, active, playingRom, system, emulatorKey]);

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal-panel"
        onClick={(e) => e.stopPropagation()}
        style={{ maxWidth: kind === 'arcade' ? 1180 : 1120, height: kind === 'arcade' ? '86vh' : undefined }}
      >
        <div className="modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            {kind === 'theater' && <Film size={20} color="#f5b82e" />}
            {kind === 'gallery' && <ImageIcon size={20} color="#e879f9" />}
            {kind === 'arcade' && <Gamepad2 size={20} color={system === 'nds' ? '#fbbf24' : '#38bdf8'} />}
            <div>
              <h2 style={{ fontFamily: 'var(--font-display)', fontSize: 22 }}>{storeName}</h2>
              <div style={{ fontSize: 12, color: '#94a3b8' }}>
                {kind === 'theater' && `10-Room Multiplex • ${validFiles.length} playable${enforceMin80s ? ' (> 1:20 only)' : ''}`}
                {kind === 'gallery' && `Grand Exhibition Room • ${validFiles.length} artworks (original aspect ratio)`}
                {kind === 'arcade' && `${system.toUpperCase()} Live Arcade • ${validFiles.length} playable ROM cabinets`}
              </div>
            </div>
          </div>
          <button onClick={onClose} className="radio-btn"><X size={16} /></button>
        </div>

        <div className="modal-body" style={{ display: 'grid', gridTemplateColumns: '260px 1fr', gap: 16, minHeight: 0 }}>
          {/* Sidebar list / 10 Rooms / ROM list */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxHeight: '68vh', overflowY: 'auto', paddingRight: 4 }}>
            {enforceMin80s && skippedCount > 0 && (
              <div style={{ padding: '8px 10px', background: 'rgba(245,158,11,0.14)', borderRadius: 8, fontSize: 11.5, color: '#fcd34d', display: 'flex', gap: 6, alignItems: 'center' }}>
                <AlertTriangle size={14} /> Filtered out {skippedCount} video(s) under 1:20 runtime.
              </div>
            )}
            {validFiles.length === 0 ? (
              <div style={{ color: '#94a3b8', fontSize: 13 }}>No playable files available here yet.</div>
            ) : (
              validFiles.slice(0, 200).map((f, idx) => (
                <button
                  key={f.id}
                  onClick={() => setActiveIdx(idx)}
                  style={{
                    textAlign: 'left',
                    padding: '9px 11px',
                    borderRadius: 8,
                    background: idx === activeIdx ? 'rgba(245,184,46,0.2)' : 'rgba(255,255,255,0.04)',
                    border: idx === activeIdx ? '1px solid #f5b82e' : '1px solid rgba(255,255,255,0.08)',
                    fontSize: 12,
                  }}
                >
                  <div style={{ fontWeight: 700, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {kind === 'theater' && idx < 10 ? `Room ${idx + 1}: ` : ''}
                    {kind === 'arcade' ? `Cab #${idx + 1}: ` : ''}
                    {f.name.replace(/\.(gba|nds|zip)$/i, '')}
                  </div>
                  {f.duration !== undefined && (
                    <div style={{ fontSize: 10.5, color: '#94a3b8', marginTop: 2 }}>
                      Runtime: {fmtDuration(f.duration)}
                    </div>
                  )}
                </button>
              ))
            )}
          </div>

          {/* Main stage */}
          <div style={{ background: '#07090d', borderRadius: 12, border: '1px solid rgba(255,255,255,0.12)', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: kind === 'arcade' ? 10 : 16, minHeight: 420, overflow: 'hidden' }}>
            {!active ? (
              <div style={{ color: '#94a3b8' }}>Select an item on the left.</div>
            ) : kind === 'theater' ? (
              <div style={{ width: '100%' }}>
                <video
                  key={active.url}
                  src={active.url}
                  controls
                  autoPlay
                  style={{ width: '100%', maxHeight: '60vh', borderRadius: 8, background: '#000' }}
                />
                <div style={{ marginTop: 10, fontSize: 13.5, fontWeight: 700 }}>{active.name}</div>
              </div>
            ) : kind === 'gallery' ? (
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', width: '100%', gap: 10 }}>
                <div style={{ position: 'relative', display: 'flex', alignItems: 'center', justifyContent: 'center', width: '100%', minHeight: 360, maxHeight: '58vh' }}>
                  {validFiles.length > 1 && (
                    <button
                      onClick={() => setActiveIdx((i) => (i - 1 + validFiles.length) % validFiles.length)}
                      className="radio-btn"
                      style={{ position: 'absolute', left: 6, width: 38, height: 38, background: 'rgba(0,0,0,0.65)', zIndex: 2 }}
                      title="Previous (←)"
                    >
                      <ChevronLeft size={20} />
                    </button>
                  )}
                  <img
                    key={active.url}
                    src={active.url}
                    alt={active.name}
                    onLoad={(e) => {
                      const el = e.currentTarget;
                      setImgMeta({ w: el.naturalWidth, h: el.naturalHeight });
                    }}
                    style={{
                      maxWidth: '100%',
                      maxHeight: '58vh',
                      width: 'auto',
                      height: 'auto',
                      objectFit: 'contain',
                      borderRadius: 4,
                      background: '#111',
                      boxShadow: '0 18px 46px rgba(0,0,0,0.75)',
                    }}
                  />
                  {validFiles.length > 1 && (
                    <button
                      onClick={() => setActiveIdx((i) => (i + 1) % validFiles.length)}
                      className="radio-btn"
                      style={{ position: 'absolute', right: 6, width: 38, height: 38, background: 'rgba(0,0,0,0.65)', zIndex: 2 }}
                      title="Next (→)"
                    >
                      <ChevronRight size={20} />
                    </button>
                  )}
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', width: '100%', alignItems: 'center', fontSize: 12.5, color: '#cbd5e1' }}>
                  <span style={{ fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{active.name}</span>
                  <span style={{ color: '#94a3b8', whiteSpace: 'nowrap', marginLeft: 12 }}>
                    {imgMeta ? `${imgMeta.w} × ${imgMeta.h}px • ` : ''}{activeIdx + 1} / {validFiles.length}
                  </span>
                </div>
              </div>
            ) : (
              <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', gap: 8 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '0 4px', gap: 8, flexWrap: 'wrap' }}>
                  <div style={{ fontSize: 13.5, fontWeight: 700, color: system === 'nds' ? '#fde047' : '#7dd3fc' }}>
                    {active.name.replace(/\.(gba|nds|zip)$/i, '')} ({system.toUpperCase()})
                  </div>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <button
                      className="btn-secondary"
                      style={{ padding: '5px 10px', fontSize: 11.5, display: 'inline-flex', alignItems: 'center', gap: 5 }}
                      onClick={() => {
                        setPlayingRom(true);
                        setEmulatorKey((k) => k + 1);
                      }}
                    >
                      <RotateCcw size={13} /> Restart Game
                    </button>
                    <a
                      href={active.url}
                      download={active.name}
                      className="btn-secondary"
                      style={{ padding: '5px 10px', fontSize: 11.5, textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: 5 }}
                    >
                      <Download size={13} /> Save ROM
                    </a>
                    <button
                      className="btn-secondary"
                      style={{ padding: '5px 10px', fontSize: 11.5, display: 'inline-flex', alignItems: 'center', gap: 5 }}
                      onClick={() => {
                        const el = document.getElementById('arcade-emu-iframe');
                        if (el?.requestFullscreen) void el.requestFullscreen();
                      }}
                    >
                      <Maximize2 size={13} /> Fullscreen
                    </button>
                  </div>
                </div>

                <iframe
                  id="arcade-emu-iframe"
                  key={`${active.id}_${emulatorKey}`}
                  title={`${active.name} (${system.toUpperCase()})`}
                  srcDoc={emuSrcDoc}
                  allow="autoplay; fullscreen; gamepad"
                  style={{
                    width: '100%',
                    flex: 1,
                    minHeight: 420,
                    border: `2px solid ${system === 'nds' ? '#f59e0b' : '#38bdf8'}`,
                    borderRadius: 10,
                    background: '#000',
                  }}
                />
                <div style={{ fontSize: 11, color: '#94a3b8', textAlign: 'center' }}>
                  Click inside the screen to play • Uses EmulatorJS ({system.toUpperCase()} core, requires internet on first load to fetch core) • Supports keyboard &amp; USB/Bluetooth controllers.
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
