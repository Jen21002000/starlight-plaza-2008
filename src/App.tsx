import { useEffect, useRef, useState } from 'react';
import { Smartphone, Map as MapIcon, Eye, Settings, Radio, ChevronLeft, ChevronRight, Play, Pause, X } from 'lucide-react';
import { SetupScreen } from './components/SetupScreen';
import { PhoneOverlay } from './components/PhoneOverlay';
import { StoreModal } from './components/StoreModal';
import { MediaOverlay } from './components/MediaOverlay';
import { MallEngine } from './engine/MallEngine';
import { MallRadioEngine } from './engine/mallAudio';
import { MALL_STORES } from './data/mallLayout';
import type {
  ClothingCategory,
  ClothingItem,
  FitTuning,
  FoodItem,
  InteractionTarget,
  MallConfig,
  Transaction,
} from './types';

const EMPTY_CONFIG: MallConfig = {
  playerName: '',
  character: {
    name: '',
    objFile: null,
    objUrl: null,
    idleFbxFile: null,
    idleFbxUrl: null,
    walkFbxFile: null,
    walkFbxUrl: null,
    textureFiles: [null, null, null, null],
    textureUrls: [null, null, null, null],
  },
  paths: {
    music: '',
    gallariX: '',
    theater3X: '',
    gallari: '',
    otakuBox: '',
    theaterPrime: '',
    showShrine: '',
    shorts: '',
    gameGuys: '',
    gameGold: '',
  },
  files: {
    music: [],
    gallariX: [],
    theater3X: [],
    gallari: [],
    otakuBox: [],
    theaterPrime: [],
    showShrine: [],
    shorts: [],
    gameGuys: [],
    gameGold: [],
  },
};

export function App() {
  const [config, setConfig] = useState<MallConfig>(EMPTY_CONFIG);
  const [inMall, setInMall] = useState(false);
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<MallEngine | null>(null);
  const radioRef = useRef<MallRadioEngine | null>(null);

  const [zone, setZone] = useState('Starlight Central Atrium');
  const [interact, setInteract] = useState<InteractionTarget | null>(null);
  const [firstPerson, setFirstPerson] = useState(false);
  const [phoneOpen, setPhoneOpen] = useState(false);
  const [mapOpen, setMapOpen] = useState(false);
  const [activeModal, setActiveModal] = useState<InteractionTarget | null>(null);
  const [seatedInfo, setSeatedInfo] = useState<{ storeName: string; mediaKey: import('./types').StoreMediaKey; roomIndex: number; rowLabel: string } | null>(null);
  const [elevatorModal, setElevatorModal] = useState<{ galleryId: string; storeName: string; currentFloor: number } | null>(null);

  const [balance, setBalance] = useState(1250.0);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [ownedIds, setOwnedIds] = useState<Set<string>>(new Set());
  const [equipped, setEquipped] = useState<Partial<Record<ClothingCategory, ClothingItem>>>({});
  const [fitTuning, setFitTuning] = useState<FitTuning>({ ease: 1.05, offsetY: 0, verticalScale: 1.0 });
  const [outfitStatus, setOutfitStatus] = useState('Ready — select a garment to try on');
  const [radioState, setRadioState] = useState({ track: 'No MP3s loaded', index: 0, total: 0, playing: false });

  // Initialize Mall Radio Engine once
  useEffect(() => {
    const radio = new MallRadioEngine((track, index, total, playing) => {
      setRadioState({ track, index, total, playing });
    });
    radioRef.current = radio;
    return () => {
      radio.dispose();
    };
  }, []);

  // Boot 3D Mall Engine when entering mall
  useEffect(() => {
    if (!inMall || !viewportRef.current) return;
    const engine = new MallEngine(viewportRef.current, config, {
      onInteractChange: setInteract,
      onZoneChange: setZone,
      onOutfitStatus: setOutfitStatus,
      onSeatChange: (seat) => {
        if (seat) {
          setSeatedInfo({
            storeName: seat.storeName,
            mediaKey: seat.mediaKey as import('./types').StoreMediaKey,
            roomIndex: seat.roomIndex,
            rowLabel: seat.rowLabel,
          });
        } else {
          setSeatedInfo(null);
        }
      },
    });
    engineRef.current = engine;
    engine.applyOutfit(equipped);

    if (config.files.music.length > 0) {
      radioRef.current?.setTracks(config.files.music);
      radioRef.current?.play();
    }

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, [inMall, config]);

  // Sync outfit changes live onto the 3D character
  useEffect(() => {
    engineRef.current?.applyOutfit(equipped);
  }, [equipped]);

  // Sync live Fit Tuning sliders onto the 3D character
  useEffect(() => {
    engineRef.current?.setFitTuning(fitTuning);
  }, [fitTuning]);

  // Pause WASD movement when modal/map/elevator is open
  useEffect(() => {
    engineRef.current?.setPausedInput(Boolean(activeModal || mapOpen || elevatorModal));
  }, [activeModal, mapOpen, elevatorModal]);

  // Global keyboard shortcuts
  useEffect(() => {
    if (!inMall) return;
    const onKey = (e: KeyboardEvent) => {
      if (seatedInfo && !activeModal && (e.code === 'KeyE' || e.code === 'Space')) {
        e.preventDefault();
        engineRef.current?.standUp();
        return;
      }
      if (seatedInfo && !activeModal && e.code === 'KeyF') {
        setActiveModal({
          type: 'theater',
          mediaKey: seatedInfo.mediaKey,
          storeName: seatedInfo.storeName,
          roomIndex: seatedInfo.roomIndex,
          label: `Watch ${seatedInfo.storeName} Fullscreen`,
        });
        return;
      }
      if (e.code === 'KeyE' && interact && !activeModal && !elevatorModal) {
        if (interact.type === 'door') {
          engineRef.current?.toggleDoor(interact.doorId);
        } else if (interact.type === 'seat') {
          engineRef.current?.sitOnSeat(interact.seatId);
        } else if (interact.type === 'elevator') {
          setElevatorModal({ galleryId: interact.galleryId, storeName: interact.storeName, currentFloor: interact.currentFloor });
        } else {
          setActiveModal(interact);
        }
      } else if (e.code === 'Tab') {
        e.preventDefault();
        setPhoneOpen((o) => !o);
      } else if (e.code === 'KeyC' && !activeModal) {
        setFirstPerson((fp) => {
          const next = !fp;
          engineRef.current?.setFirstPerson(next);
          return next;
        });
      } else if (e.code === 'KeyM' && !activeModal) {
        setMapOpen((m) => !m);
      } else if (e.code === 'Escape') {
        setActiveModal(null);
        setMapOpen(false);
        setElevatorModal(null);
        setPhoneOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [inMall, interact, activeModal, seatedInfo, elevatorModal]);

  const handleBuyClothing = (item: ClothingItem) => {
    if (balance < item.price) return;
    setBalance((b) => Number((b - item.price).toFixed(2)));
    setOwnedIds((prev) => new Set(prev).add(item.id));
    setEquipped((prev) => ({ ...prev, [item.category]: item }));
    setTransactions((prev) => [
      {
        id: `${Date.now()}_${item.id}`,
        store: item.storeId === 'raven_thorn' ? 'Raven & Thorn' : 'Harbor & Coast',
        item: item.name,
        amount: item.price,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      },
      ...prev,
    ]);
  };

  const handleToggleEquip = (item: ClothingItem) => {
    setEquipped((prev) => {
      const next = { ...prev };
      if (next[item.category]?.id === item.id) delete next[item.category];
      else next[item.category] = item;
      return next;
    });
  };

  const handleBuyFood = (item: FoodItem, storeName: string) => {
    if (balance < item.price) return;
    setBalance((b) => Number((b - item.price).toFixed(2)));
    setTransactions((prev) => [
      {
        id: `${Date.now()}_${item.id}`,
        store: storeName,
        item: item.name,
        amount: item.price,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      },
      ...prev,
    ]);
  };

  if (!inMall) {
    return (
      <SetupScreen
        initialConfig={config}
        onEnter={(newCfg) => {
          setConfig(newCfg);
          setInMall(true);
        }}
      />
    );
  }

  return (
    <>
      <div className="mall-viewport" ref={viewportRef} />

      {/* Top HUD */}
      <div className="hud-top">
        <div className="hud-pill">
          <span className="hud-zone">{zone}</span>
          <span style={{ color: 'rgba(255,255,255,0.25)' }}>|</span>
          <span className="hud-balance">${balance.toFixed(2)}</span>
        </div>

        <div className="hud-actions">
          <button
            className="hud-btn"
            onClick={() => {
              const next = !firstPerson;
              setFirstPerson(next);
              engineRef.current?.setFirstPerson(next);
            }}
          >
            <Eye size={14} /> {firstPerson ? '3rd Person' : '1st Person'}
          </button>
          <button className="hud-btn" onClick={() => setMapOpen(true)}>
            <MapIcon size={14} /> Directory
          </button>
          <button className="hud-btn" onClick={() => setPhoneOpen((p) => !p)}>
            <Smartphone size={14} /> Phone
          </button>
          <button className="hud-btn" onClick={() => setInMall(false)}>
            <Settings size={14} /> Setup
          </button>
        </div>
      </div>

      {/* Interaction Prompt / Seated Bar */}
      {seatedInfo && !activeModal && (
        <div className="hud-prompt" style={{ gap: 12, cursor: 'default' }}>
          <span>Seated: <strong>{seatedInfo.storeName}</strong> ({seatedInfo.rowLabel})</span>
          <button
            className="radio-btn"
            style={{ width: 'auto', padding: '4px 10px', fontSize: 12 }}
            onClick={() =>
              setActiveModal({
                type: 'theater',
                mediaKey: seatedInfo.mediaKey,
                storeName: seatedInfo.storeName,
                roomIndex: seatedInfo.roomIndex,
                label: `Watch ${seatedInfo.storeName} Fullscreen`,
              })
            }
          >
            <span className="key-cap">F</span> Full Screen
          </button>
          <button
            className="radio-btn"
            style={{ width: 'auto', padding: '4px 10px', fontSize: 12 }}
            onClick={() => engineRef.current?.standUp()}
          >
            <span className="key-cap">E</span> Stand Up
          </button>
        </div>
      )}

      {!seatedInfo && interact && !activeModal && !elevatorModal && (
        <button
          className="hud-prompt"
          onClick={() => {
            if (interact.type === 'door') engineRef.current?.toggleDoor(interact.doorId);
            else if (interact.type === 'seat') engineRef.current?.sitOnSeat(interact.seatId);
            else if (interact.type === 'elevator') {
              setElevatorModal({ galleryId: interact.galleryId, storeName: interact.storeName, currentFloor: interact.currentFloor });
            } else setActiveModal(interact);
          }}
        >
          <span className="key-cap">E</span> {interact.label}
        </button>
      )}

      {/* Express Glass Gallery Elevator Modal (1F–B8) */}
      {elevatorModal && (
        <div className="modal-backdrop" onClick={() => setElevatorModal(null)}>
          <div className="modal-panel" style={{ maxWidth: 420 }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2 style={{ fontFamily: 'var(--font-display)', fontSize: 20 }}>{elevatorModal.storeName} Express Lift</h2>
              <button className="radio-btn" onClick={() => setElevatorModal(null)}><X size={16} /></button>
            </div>
            <div className="modal-body">
              <p style={{ fontSize: 12.5, color: '#94a3b8', marginBottom: 14 }}>Select any underground gallery floor (1F–B8):</p>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 10 }}>
                {['1F', 'B1', 'B2', 'B3', 'B4', 'B5', 'B6', 'B7', 'B8'].map((lbl, idx) => {
                  const isCurrent = idx === elevatorModal.currentFloor;
                  return (
                    <button
                      key={lbl}
                      className="btn-primary"
                      style={{
                        background: isCurrent ? 'linear-gradient(135deg, #d4af37, #b45309)' : undefined,
                        padding: '12px 0',
                        fontWeight: 800,
                      }}
                      onClick={() => {
                        engineRef.current?.rideGalleryElevator(elevatorModal.galleryId, idx);
                        setElevatorModal(null);
                      }}
                    >
                      {lbl}{isCurrent ? ' •' : ''}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Bottom Controls & Mall Radio */}
      {Object.values(equipped).some(Boolean) && outfitStatus && (
        <div
          style={{
            position: 'fixed',
            bottom: 54,
            left: 16,
            zIndex: 20,
            maxWidth: 'calc(100vw - 32px)',
            padding: '5px 10px',
            borderRadius: 6,
            background: 'rgba(15,23,42,0.82)',
            border: '1px solid rgba(148,163,184,0.28)',
            fontFamily: 'monospace',
            fontSize: 10.5,
            color: outfitStatus.startsWith('Failed') ? '#fca5a5' : '#93c5fd',
            pointerEvents: 'none',
            whiteSpace: 'nowrap',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
          }}
        >
          <strong>3D Fit:</strong> {outfitStatus}
        </div>
      )}
      <div className="hud-bottom">
        <div className="hud-controls">
          <strong>WASD</strong> Move • <strong>Shift</strong> Sprint • <strong>Drag Mouse</strong> Orbit • <strong>C</strong> View • <strong>Tab</strong> Phone • <strong>M</strong> Map
        </div>

        <div className="radio-ticker">
          <Radio size={14} color="#f5b82e" />
          <span style={{ maxWidth: 190, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
            {radioState.track}
          </span>
          <button className="radio-btn" onClick={() => radioRef.current?.prev()}><ChevronLeft size={14} /></button>
          <button className="radio-btn" onClick={() => radioRef.current?.toggle()}>
            {radioState.playing ? <Pause size={13} /> : <Play size={13} />}
          </button>
          <button className="radio-btn" onClick={() => radioRef.current?.next()}><ChevronRight size={14} /></button>
        </div>
      </div>

      {/* In-World 2008 Smartphone */}
      {phoneOpen && (
        <PhoneOverlay
          playerName={config.playerName || 'Shopper'}
          balance={balance}
          transactions={transactions}
          shorts={config.files.shorts}
          onCapturePhoto={() => engineRef.current?.captureSnapshot() ?? ''}
          onClose={() => setPhoneOpen(false)}
          radioState={radioState}
          onRadioToggle={() => radioRef.current?.toggle()}
          onRadioNext={() => radioRef.current?.next()}
          onRadioPrev={() => radioRef.current?.prev()}
          onReverbChange={(v) => radioRef.current?.setReverbMix(v)}
        />
      )}

      {/* Quick Mall Directory Teleport Map */}
      {mapOpen && (
        <div className="modal-backdrop" onClick={() => setMapOpen(false)}>
          <div className="modal-panel" style={{ maxWidth: 740 }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2 style={{ fontFamily: 'var(--font-display)', fontSize: 22 }}>Starlight Plaza Directory (Fast Travel)</h2>
              <button className="radio-btn" onClick={() => setMapOpen(false)}><X size={16} /></button>
            </div>
            <div className="modal-body">
              <div className="item-grid">
                {MALL_STORES.filter((s) => s.kind !== 'lease').map((s) => {
                  const dist = s.size[2] / 2 + 5;
                  const frontX = s.position[0] + Math.sin(s.rotationY) * dist;
                  const frontZ = s.position[2] + Math.cos(s.rotationY) * dist;
                  return (
                    <button
                      key={s.id}
                      className="item-card"
                      style={{ textAlign: 'left', cursor: 'pointer' }}
                      onClick={() => {
                        engineRef.current?.teleportTo(frontX, frontZ, s.rotationY);
                        setMapOpen(false);
                      }}
                    >
                      <div style={{ fontWeight: 800, color: s.accentColor }}>{s.name}</div>
                      <div style={{ fontSize: 11.5, color: '#94a3b8' }}>{s.subtitle}</div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Store / Food / Theater / Gallery / Arcade Modals */}
      {activeModal && activeModal.type === 'clothing' && (
        <StoreModal
          mode="clothing"
          clothingStoreId={activeModal.storeId}
          balance={balance}
          ownedIds={ownedIds}
          equipped={equipped}
          fitTuning={fitTuning}
          outfitStatus={outfitStatus}
          onFitTuningChange={setFitTuning}
          onBuyClothing={handleBuyClothing}
          onToggleEquip={handleToggleEquip}
          onBuyFood={handleBuyFood}
          onClose={() => setActiveModal(null)}
        />
      )}

      {activeModal && activeModal.type === 'food' && (
        <StoreModal
          mode="food"
          foodStoreId={activeModal.storeId}
          balance={balance}
          ownedIds={ownedIds}
          equipped={equipped}
          onBuyClothing={handleBuyClothing}
          onToggleEquip={handleToggleEquip}
          onBuyFood={handleBuyFood}
          onClose={() => setActiveModal(null)}
        />
      )}

      {activeModal && activeModal.type === 'theater' && (
        <MediaOverlay
          kind="theater"
          storeName={activeModal.storeName}
          files={config.files[activeModal.mediaKey]}
          initialIndex={activeModal.roomIndex ?? 0}
          enforceMin80s={activeModal.mediaKey === 'theater3X'}
          onClose={() => setActiveModal(null)}
        />
      )}

      {activeModal && activeModal.type === 'gallery' && (
        <MediaOverlay
          kind="gallery"
          storeName={activeModal.storeName}
          files={config.files[activeModal.mediaKey]}
          onClose={() => setActiveModal(null)}
        />
      )}

      {activeModal && activeModal.type === 'arcade' && (
        <MediaOverlay
          kind="arcade"
          storeName={activeModal.storeName}
          files={config.files[activeModal.mediaKey]}
          system={activeModal.system}
          initialIndex={activeModal.gameIndex ?? 0}
          onClose={() => setActiveModal(null)}
        />
      )}

      {activeModal && activeModal.type === 'closed' && (
        <div className="modal-backdrop" onClick={() => setActiveModal(null)}>
          <div className="modal-panel" style={{ maxWidth: 460 }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2 style={{ fontFamily: 'var(--font-display)', fontSize: 20 }}>{activeModal.storeName}</h2>
              <button className="radio-btn" onClick={() => setActiveModal(null)}><X size={16} /></button>
            </div>
            <div className="modal-body" style={{ textAlign: 'center', padding: 26 }}>
              <div style={{ fontSize: 26, fontWeight: 900, color: '#facc15', marginBottom: 10 }}>OPENING SOON</div>
              <p style={{ fontSize: 13.5, color: '#cbd5e1', lineHeight: 1.5, marginBottom: 18 }}>
                No files were supplied for this location at startup. Return to Setup to attach your media or ROM folder.
              </p>
              <button className="btn-primary" onClick={() => { setActiveModal(null); setInMall(false); }}>
                Open Setup
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

export default App;
