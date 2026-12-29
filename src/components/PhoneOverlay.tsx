import React, { useState } from 'react';
import { Globe, Camera, DollarSign, Play, X, ChevronLeft, ChevronRight, Radio, Download } from 'lucide-react';
import type { MediaFileEntry, Transaction } from '../types';

type PhoneApp = 'home' | 'shorts' | 'browser' | 'camera' | 'cashapp';

interface PhoneOverlayProps {
  playerName: string;
  balance: number;
  transactions: Transaction[];
  shorts: MediaFileEntry[];
  onCapturePhoto: () => string;
  onClose: () => void;
  radioState: { track: string; playing: boolean; index: number; total: number };
  onRadioToggle: () => void;
  onRadioNext: () => void;
  onRadioPrev: () => void;
  onReverbChange: (val: number) => void;
}

export const PhoneOverlay: React.FC<PhoneOverlayProps> = ({
  playerName,
  balance,
  transactions,
  shorts,
  onCapturePhoto,
  onClose,
  radioState,
  onRadioToggle,
  onRadioNext,
  onRadioPrev,
  onReverbChange,
}) => {
  const [app, setApp] = useState<PhoneApp>('home');
  const [browserInput, setBrowserInput] = useState('https://en.wikipedia.org/wiki/2008');
  const [browserUrl, setBrowserUrl] = useState('https://en.wikipedia.org/wiki/2008');
  const [shortIdx, setShortIdx] = useState(0);
  const [photos, setPhotos] = useState<string[]>([]);
  const [reverb, setReverb] = useState(0.58);

  const handleNav = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = browserInput.startsWith('http') ? browserInput : `https://${browserInput}`;
    setBrowserUrl(cleaned);
    setBrowserInput(cleaned);
  };

  const handleSnap = () => {
    const dataUrl = onCapturePhoto();
    setPhotos((prev) => [dataUrl, ...prev]);
  };

  return (
    <div className="phone-frame">
      <div className="phone-topbar">
        <span>3G • STARLIGHT</span>
        <span>{new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
        <button onClick={onClose} title="Close phone" style={{ display: 'flex', alignItems: 'center' }}>
          <X size={13} />
        </button>
      </div>

      <div className="phone-screen">
        {app === 'home' && (
          <div style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
            <div style={{ padding: '20px 18px 4px', textAlign: 'center' }}>
              <div style={{ fontSize: 12, color: '#94a3b8' }}>Welcome back,</div>
              <div style={{ fontSize: 20, fontWeight: 800, fontFamily: 'var(--font-display)' }}>{playerName || 'Shopper'}</div>
            </div>
            <div className="app-grid">
              <button className="app-tile" onClick={() => setApp('shorts')}>
                <Play size={28} color="#f43f5e" />
                <span>Shorts</span>
              </button>
              <button className="app-tile" onClick={() => setApp('browser')}>
                <Globe size={28} color="#38bdf8" />
                <span>Web Browser</span>
              </button>
              <button className="app-tile" onClick={() => setApp('camera')}>
                <Camera size={28} color="#f5b82e" />
                <span>Camera</span>
              </button>
              <button className="app-tile" onClick={() => setApp('cashapp')}>
                <DollarSign size={28} color="#4ade80" />
                <span>CashApp</span>
              </button>
            </div>
            <div style={{ margin: 14, padding: 12, background: 'rgba(255,255,255,0.05)', borderRadius: 12, border: '1px solid rgba(255,255,255,0.1)' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11, color: '#f5b82e', fontWeight: 700, marginBottom: 4 }}>
                <Radio size={13} /> MALL RADIO • CEILING EQ
              </div>
              <div style={{ fontSize: 12, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', marginBottom: 6 }}>
                {radioState.track}
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <button className="radio-btn" onClick={onRadioPrev}><ChevronLeft size={14} /></button>
                <button className="radio-btn" onClick={onRadioToggle} style={{ flex: 1, fontSize: 11, fontWeight: 700 }}>
                  {radioState.playing ? 'Pause' : 'Play'}
                </button>
                <button className="radio-btn" onClick={onRadioNext}><ChevronRight size={14} /></button>
              </div>
            </div>
          </div>
        )}

        {app === 'shorts' && (
          <div style={{ flex: 1, display: 'flex', flexDirection: 'column', padding: 10, gap: 8 }}>
            <div style={{ fontWeight: 700, fontSize: 13 }}>Shorts Feed ({shorts.length})</div>
            {shorts.length === 0 ? (
              <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', textAlign: 'center', color: '#94a3b8', fontSize: 12.5, padding: 16 }}>
                No Shorts supplied yet. Add videos under "Shorts" in Setup to swipe through them here!
              </div>
            ) : (
              <>
                <video
                  key={shorts[shortIdx].url}
                  src={shorts[shortIdx].url}
                  controls
                  autoPlay
                  loop
                  style={{ width: '100%', flex: 1, borderRadius: 12, background: '#000', objectFit: 'cover' }}
                />
                <div style={{ fontSize: 12, fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  {shorts[shortIdx].name}
                </div>
                <div style={{ display: 'flex', gap: 8 }}>
                  <button className="btn-secondary" style={{ flex: 1 }} onClick={() => setShortIdx((i) => (i - 1 + shorts.length) % shorts.length)}>
                    ← Prev
                  </button>
                  <button className="btn-primary" style={{ flex: 1 }} onClick={() => setShortIdx((i) => (i + 1) % shorts.length)}>
                    Next →
                  </button>
                </div>
              </>
            )}
          </div>
        )}

        {app === 'browser' && (
          <div style={{ flex: 1, display: 'flex', flexDirection: 'column' }}>
            <form onSubmit={handleNav} style={{ display: 'flex', gap: 6, padding: 8, background: '#0f172a' }}>
              <input
                className="setup-input"
                style={{ flex: 1, padding: '6px 8px', fontSize: 11.5 }}
                value={browserInput}
                onChange={(e) => setBrowserInput(e.target.value)}
                placeholder="https://..."
              />
              <button type="submit" className="btn-primary" style={{ padding: '6px 10px', fontSize: 11 }}>Go</button>
            </form>
            <iframe
              title="Mall Phone Browser"
              src={browserUrl}
              style={{ flex: 1, border: 'none', background: '#fff' }}
              sandbox="allow-scripts allow-same-origin allow-forms allow-popups"
            />
            <div style={{ fontSize: 10, color: '#94a3b8', padding: '4px 8px', background: '#0f172a' }}>
              Note: Some sites block embedded iframes via X-Frame-Options.
            </div>
          </div>
        )}

        {app === 'camera' && (
          <div style={{ flex: 1, display: 'flex', flexDirection: 'column', padding: 12, gap: 10 }}>
            <button className="enter-btn" style={{ padding: '10px', fontSize: 13 }} onClick={handleSnap}>
              <Camera size={15} style={{ verticalAlign: 'middle', marginRight: 6 }} /> Snap In-World Photo
            </button>
            <div style={{ fontSize: 11.5, color: '#94a3b8' }}>Camera Roll ({photos.length})</div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, overflowY: 'auto' }}>
              {photos.map((src, i) => (
                <div key={i} style={{ position: 'relative', borderRadius: 8, overflow: 'hidden', border: '1px solid rgba(255,255,255,0.16)' }}>
                  <img src={src} alt={`Mall snap ${i + 1}`} style={{ width: '100%', display: 'block' }} />
                  <a
                    href={src}
                    download={`starlight-plaza-2008-${i + 1}.png`}
                    style={{ position: 'absolute', right: 4, bottom: 4, background: 'rgba(0,0,0,0.75)', color: '#fff', padding: '3px 5px', borderRadius: 4, display: 'flex' }}
                    title="Download PNG"
                  >
                    <Download size={12} />
                  </a>
                </div>
              ))}
            </div>
          </div>
        )}

        {app === 'cashapp' && (
          <div style={{ flex: 1, display: 'flex', flexDirection: 'column', padding: 14, gap: 12 }}>
            <div style={{ background: 'linear-gradient(135deg, #14532d, #166534)', borderRadius: 14, padding: 18, textAlign: 'center' }}>
              <div style={{ fontSize: 11, textTransform: 'uppercase', letterSpacing: '0.08em', color: '#bbf7d0' }}>Cash Balance</div>
              <div style={{ fontSize: 34, fontWeight: 900, fontFamily: 'monospace', marginTop: 4 }}>${balance.toFixed(2)}</div>
              <div style={{ fontSize: 11, color: '#dcfce7', marginTop: 4 }}>{playerName} • 2008 Debit</div>
            </div>

            <div style={{ background: 'rgba(255,255,255,0.04)', padding: 10, borderRadius: 10 }}>
              <div style={{ fontSize: 11, color: '#94a3b8', marginBottom: 6 }}>Mall Radio Atrium Reverb: {Math.round(reverb * 100)}%</div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.02}
                value={reverb}
                onChange={(e) => {
                  const v = parseFloat(e.target.value);
                  setReverb(v);
                  onReverbChange(v);
                }}
                style={{ width: '100%' }}
              />
            </div>

            <div style={{ fontSize: 12, fontWeight: 700, color: '#cbd5e1' }}>Recent Transactions</div>
            <div style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 6 }}>
              {transactions.length === 0 ? (
                <div style={{ fontSize: 12, color: '#64748b' }}>No purchases yet. Visit the Food Court or Fashion Wing!</div>
              ) : (
                transactions.map((t) => (
                  <div key={t.id} style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 10px', background: 'rgba(255,255,255,0.04)', borderRadius: 8, fontSize: 11.5 }}>
                    <div>
                      <div style={{ fontWeight: 700 }}>{t.item}</div>
                      <div style={{ color: '#94a3b8', fontSize: 10.5 }}>{t.store} • {t.timestamp}</div>
                    </div>
                    <div style={{ color: '#fca5a5', fontWeight: 700, fontFamily: 'monospace' }}>-${t.amount.toFixed(2)}</div>
                  </div>
                ))
              )}
            </div>
          </div>
        )}
      </div>

      <div className="phone-dock">
        <button className={`dock-btn ${app === 'shorts' ? 'active' : ''}`} onClick={() => setApp('shorts')}>
          <Play size={16} /> Shorts
        </button>
        <button className={`dock-btn ${app === 'browser' ? 'active' : ''}`} onClick={() => setApp('browser')}>
          <Globe size={16} /> Web
        </button>
        <button className={`dock-btn ${app === 'camera' ? 'active' : ''}`} onClick={() => setApp('camera')}>
          <Camera size={16} /> Cam
        </button>
        <button className={`dock-btn ${app === 'cashapp' ? 'active' : ''}`} onClick={() => setApp('cashapp')}>
          <DollarSign size={16} /> Cash
        </button>
      </div>
    </div>
  );
};
