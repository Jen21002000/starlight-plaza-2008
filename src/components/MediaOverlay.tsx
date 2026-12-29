import React, { useState } from 'react';
import { X, Film, Image as ImageIcon, Gamepad2, Download, AlertTriangle } from 'lucide-react';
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

  const active = validFiles[activeIdx];

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-panel" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 1080 }}>
        <div className="modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            {kind === 'theater' && <Film size={20} color="#f5b82e" />}
            {kind === 'gallery' && <ImageIcon size={20} color="#e879f9" />}
            {kind === 'arcade' && <Gamepad2 size={20} color="#38bdf8" />}
            <div>
              <h2 style={{ fontFamily: 'var(--font-display)', fontSize: 22 }}>{storeName}</h2>
              <div style={{ fontSize: 12, color: '#94a3b8' }}>
                {kind === 'theater' && `10-Room Multiplex • ${validFiles.length} playable${enforceMin80s ? ' (> 1:20 only)' : ''}`}
                {kind === 'gallery' && `Grand Exhibition Room • ${validFiles.length} artworks`}
                {kind === 'arcade' && `${system.toUpperCase()} Arcade Hall • ${validFiles.length} ROM cabinets`}
              </div>
            </div>
          </div>
          <button onClick={onClose} className="radio-btn"><X size={16} /></button>
        </div>

        <div className="modal-body" style={{ display: 'grid', gridTemplateColumns: '280px 1fr', gap: 16 }}>
          {/* Sidebar list / 10 Rooms */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxHeight: '62vh', overflowY: 'auto' }}>
            {enforceMin80s && skippedCount > 0 && (
              <div style={{ padding: '8px 10px', background: 'rgba(245,158,11,0.14)', borderRadius: 8, fontSize: 11.5, color: '#fcd34d', display: 'flex', gap: 6, alignItems: 'center' }}>
                <AlertTriangle size={14} /> Filtered out {skippedCount} video(s) under 1:20 runtime.
              </div>
            )}
            {validFiles.length === 0 ? (
              <div style={{ color: '#94a3b8', fontSize: 13 }}>No playable files available in this room.</div>
            ) : (
              validFiles.slice(0, kind === 'theater' ? 40 : 120).map((f, idx) => (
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
                    {f.name}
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
          <div style={{ background: '#07090d', borderRadius: 12, border: '1px solid rgba(255,255,255,0.1)', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: 16, minHeight: 380 }}>
            {!active ? (
              <div style={{ color: '#94a3b8' }}>Select an item on the left.</div>
            ) : kind === 'theater' ? (
              <div style={{ width: '100%' }}>
                <video
                  key={active.url}
                  src={active.url}
                  controls
                  autoPlay
                  style={{ width: '100%', maxHeight: '56vh', borderRadius: 8, background: '#000' }}
                />
                <div style={{ marginTop: 10, fontSize: 13.5, fontWeight: 700 }}>{active.name}</div>
              </div>
            ) : kind === 'gallery' ? (
              <div style={{ textAlign: 'center', width: '100%' }}>
                <img
                  src={active.url}
                  alt={active.name}
                  style={{ maxWidth: '100%', maxHeight: '56vh', borderRadius: 6, boxShadow: '0 18px 40px rgba(0,0,0,0.6)' }}
                />
                <div style={{ marginTop: 10, fontSize: 13.5, fontWeight: 700 }}>{active.name}</div>
              </div>
            ) : (
              <div style={{ textAlign: 'center', maxWidth: 520, padding: 20 }}>
                <Gamepad2 size={56} color={system === 'gba' ? '#38bdf8' : '#fbbf24'} style={{ marginBottom: 12 }} />
                <h3 style={{ fontFamily: 'var(--font-display)', fontSize: 22, marginBottom: 8 }}>
                  {active.name.replace(/\.(gba|nds|zip)$/i, '')}
                </h3>
                <p style={{ fontSize: 13, color: '#94a3b8', lineHeight: 1.5, marginBottom: 16 }}>
                  Loaded in {storeName} ({system.toUpperCase()} Cabinet #{activeIdx + 1}, {(active.size / (1024 * 1024)).toFixed(2)} MB).
                  Launch directly in EmulatorJS web core or download your ROM copy to play in your local emulator (mGBA / melonDS).
                </p>
                <div style={{ display: 'flex', gap: 10, justifyContent: 'center', flexWrap: 'wrap' }}>
                  <a href={active.url} download={active.name} className="btn-primary" style={{ textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                    <Download size={14} /> Open / Save ROM
                  </a>
                  <button
                    className="btn-secondary"
                    onClick={() => window.open(`https://demo.emulatorjs.org/`, '_blank', 'noopener,noreferrer')}
                  >
                    Open Web Emulator Core ↗
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
