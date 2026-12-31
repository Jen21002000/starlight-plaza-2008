import React, { useEffect, useMemo, useState } from 'react';
import { X, ShoppingBag, Check } from 'lucide-react';
import {
  CATEGORY_LABELS,
  CLOTHING_CATALOG,
  CLOTHING_STORE_META,
  FOOD_MENUS,
} from '../data/catalog';
import type { ClothingCategory, ClothingItem, ClothingStoreId, FitTuning, FoodItem, FoodStoreId } from '../types';

interface GlbManifestEntry {
  id: string;
  label: string;
  file: string;
  region: string;
  category: ClothingCategory;
}

interface StoreModalProps {
  mode: 'clothing' | 'food';
  clothingStoreId?: ClothingStoreId;
  foodStoreId?: FoodStoreId;
  balance: number;
  ownedIds: Set<string>;
  equipped: Partial<Record<ClothingCategory, ClothingItem>>;
  fitTuning?: FitTuning;
  outfitStatus?: string;
  onFitTuningChange?: (tuning: FitTuning) => void;
  onBuyClothing: (item: ClothingItem) => void;
  onToggleEquip: (item: ClothingItem) => void;
  onBuyFood: (item: FoodItem, storeName: string) => void;
  onClose: () => void;
}

const CATEGORIES = Object.keys(CATEGORY_LABELS) as ClothingCategory[];

export const StoreModal: React.FC<StoreModalProps> = ({
  mode,
  clothingStoreId = 'raven_thorn',
  foodStoreId = 'taco_bell',
  balance,
  ownedIds,
  equipped,
  fitTuning = { ease: 1.05, offsetY: 0, verticalScale: 1.0 },
  outfitStatus,
  onFitTuningChange,
  onBuyClothing,
  onToggleEquip,
  onBuyFood,
  onClose,
}) => {
  const [cat, setCat] = useState<ClothingCategory>('shirts_blouses');
  const [search, setSearch] = useState('');
  const [toast, setToast] = useState<string | null>(null);
  const [glbItems, setGlbItems] = useState<ClothingItem[]>([]);
  const [viewMode, setViewMode] = useState<'glb' | 'stock'>('stock');

  useEffect(() => {
    if (mode !== 'clothing') return;
    let cancelled = false;
    fetch('/clothes/manifest.json')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (cancelled || !Array.isArray(data) || data.length === 0) return;
        const mapped: ClothingItem[] = (data as GlbManifestEntry[]).map((entry, idx) => {
          const isDress = entry.category === 'dresses';
          const isBoot = entry.label.toLowerCase().includes('boot');
          const price = isDress ? 28.5 : isBoot ? 34.0 : entry.category === 'hoodies_coats' ? 32.5 : entry.category === 'pants_skirts' ? 24.5 : 16.5;
          return {
            id: `glb_${entry.id}`,
            storeId: clothingStoreId,
            category: entry.category,
            name: entry.label,
            price,
            colorHex: isDress ? '#3f1d38' : entry.category === 'pants_skirts' ? '#1e3a5f' : '#27272a',
            accentHex: '#d4af37',
            materialStyle: entry.label.toLowerCase().includes('leather') ? 'leather' : entry.label.toLowerCase().includes('lace') ? 'lace' : 'matte',
            variant: idx,
            description: `Real 3D fitted mesh (${entry.file})`,
            eraTag: '3D GLB',
            glbFile: entry.file,
          };
        });
        setGlbItems(mapped);
        setViewMode('glb');
        // Pick first category that actually has fitted .glb items
        if (!mapped.some((m) => m.category === 'shirts_blouses')) {
          setCat(mapped[0].category);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [mode, clothingStoreId]);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 2200);
  };

  const activeCatalog = useMemo(() => {
    if (viewMode === 'glb' && glbItems.length > 0) return glbItems;
    return CLOTHING_CATALOG[clothingStoreId];
  }, [viewMode, glbItems, clothingStoreId]);

  if (mode === 'food') {
    const menu = FOOD_MENUS[foodStoreId];
    return (
      <div className="modal-backdrop" onClick={onClose}>
        <div className="modal-panel" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 820 }}>
          <div className="modal-header" style={{ background: menu.color }}>
            <div>
              <h2 style={{ fontFamily: 'var(--font-display)', fontSize: 24 }}>{menu.name}</h2>
              <div style={{ fontSize: 12.5, opacity: 0.9 }}>{menu.tagline}</div>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
              <span style={{ fontFamily: 'monospace', fontWeight: 800, fontSize: 15, color: '#bbf7d0' }}>
                ${balance.toFixed(2)}
              </span>
              <button onClick={onClose} className="radio-btn"><X size={16} /></button>
            </div>
          </div>

          <div className="modal-body">
            {toast && (
              <div style={{ marginBottom: 12, padding: '8px 12px', background: 'rgba(34,197,94,0.2)', borderRadius: 8, color: '#86efac', fontSize: 13 }}>
                {toast}
              </div>
            )}
            <div className="item-grid">
              {menu.items.map((item) => (
                <div key={item.id} className="item-card">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                    <div style={{ fontWeight: 700, fontSize: 14 }}>{item.name}</div>
                    <span style={{ fontFamily: 'monospace', color: '#4ade80', fontWeight: 800 }}>
                      ${item.price.toFixed(2)}
                    </span>
                  </div>
                  <div style={{ fontSize: 11.5, color: '#94a3b8', flex: 1 }}>{item.description}</div>
                  <button
                    className="btn-primary"
                    disabled={balance < item.price}
                    onClick={() => {
                      onBuyFood(item, menu.name);
                      showToast(`Ordered ${item.name} for $${item.price.toFixed(2)}!`);
                    }}
                  >
                    {balance < item.price ? 'Insufficient Funds' : `Order • $${item.price.toFixed(2)}`}
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    );
  }

  const meta = CLOTHING_STORE_META[clothingStoreId];
  const filtered = activeCatalog.filter(
    (it) => it.category === cat && (!search || it.name.toLowerCase().includes(search.toLowerCase()))
  );

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-panel" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header" style={{ background: `linear-gradient(120deg, ${meta.color}, #12161f)` }}>
          <div>
            <h2 style={{ fontFamily: 'var(--font-display)', fontSize: 24, display: 'flex', alignItems: 'center', gap: 8 }}>
              <ShoppingBag size={22} /> {meta.name}
            </h2>
            <div style={{ fontSize: 12.5, opacity: 0.9 }}>
              {meta.tagline} • {glbItems.length > 0 ? `${glbItems.length} Real 3D Garments Loaded` : '230 Total Pieces'}
            </div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <input
              className="setup-input"
              style={{ width: 180 }}
              placeholder="Search items..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <span style={{ fontFamily: 'monospace', fontWeight: 800, fontSize: 15, color: '#4ade80' }}>
              ${balance.toFixed(2)}
            </span>
            <button onClick={onClose} className="radio-btn"><X size={16} /></button>
          </div>
        </div>

        {glbItems.length > 0 && (
          <div style={{ display: 'flex', gap: 8, padding: '8px 20px', background: 'rgba(16,185,129,0.08)', borderBottom: '1px solid rgba(16,185,129,0.22)', alignItems: 'center', fontSize: 12 }}>
            <span style={{ color: '#6ee7b7', fontWeight: 700 }}>Wardrobe Source:</span>
            <button
              className={`tab-btn ${viewMode === 'glb' ? 'active' : ''}`}
              onClick={() => {
                setViewMode('glb');
                if (glbItems.length > 0 && !glbItems.some((m) => m.category === cat)) {
                  setCat(glbItems[0].category);
                }
              }}
            >
              Real 3D Wardrobe ({glbItems.length})
            </button>
            <button
              className={`tab-btn ${viewMode === 'stock' ? 'active' : ''}`}
              onClick={() => setViewMode('stock')}
            >
              2008 Stock Catalog (230)
            </button>
          </div>
        )}

        <div className="tab-row">
          {CATEGORIES.map((c) => {
            const count = activeCatalog.filter((i) => i.category === c).length;
            if (viewMode === 'glb' && count === 0) return null;
            return (
              <button
                key={c}
                className={`tab-btn ${cat === c ? 'active' : ''}`}
                onClick={() => setCat(c)}
              >
                {CATEGORY_LABELS[c]} ({count})
              </button>
            );
          })}
        </div>

        {onFitTuningChange && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 16, padding: '8px 20px', background: 'rgba(255,255,255,0.03)', borderBottom: '1px solid rgba(255,255,255,0.08)', fontSize: 12, flexWrap: 'wrap' }}>
            <span style={{ color: '#f5b82e', fontWeight: 700 }}>3D Fit Tuning:</span>
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: '#cbd5e1' }}>
              Tight/Loose ({Math.round(fitTuning.ease * 100)}%)
              <input
                type="range"
                min={0.85}
                max={1.35}
                step={0.01}
                value={fitTuning.ease}
                onChange={(e) => onFitTuningChange({ ...fitTuning, ease: parseFloat(e.target.value) })}
              />
            </label>
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: '#cbd5e1' }}>
              Height ({(fitTuning.offsetY * 100).toFixed(0)}cm)
              <input
                type="range"
                min={-0.4}
                max={0.8}
                step={0.01}
                value={fitTuning.offsetY}
                onChange={(e) => onFitTuningChange({ ...fitTuning, offsetY: parseFloat(e.target.value) })}
              />
            </label>
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: '#cbd5e1' }}>
              V-Scale ({fitTuning.verticalScale.toFixed(2)}×)
              <input
                type="range"
                min={0.7}
                max={1.35}
                step={0.01}
                value={fitTuning.verticalScale}
                onChange={(e) => onFitTuningChange({ ...fitTuning, verticalScale: parseFloat(e.target.value) })}
              />
            </label>
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: '#cbd5e1' }}>
              GLB Scale ({(fitTuning.glbScale ?? 1.0).toFixed(2)}×)
              <input
                type="range"
                min={0.2}
                max={2.2}
                step={0.05}
                value={fitTuning.glbScale ?? 1.0}
                onChange={(e) => onFitTuningChange({ ...fitTuning, glbScale: parseFloat(e.target.value) })}
              />
            </label>
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
              <span style={{ color: '#94a3b8' }}>RotY:</span>
              {[0, 90, 180, 270].map((deg) => (
                <button
                  key={deg}
                  className={(fitTuning.glbRotY ?? 0) === deg ? 'tab-btn active' : 'btn-secondary'}
                  style={{ padding: '2px 7px', fontSize: 10.5 }}
                  onClick={() => onFitTuningChange({ ...fitTuning, glbRotY: deg })}
                >
                  {deg}°
                </button>
              ))}
            </div>
            <button
              className={(fitTuning.useBoneSync ?? true) ? 'tab-btn active' : 'btn-secondary'}
              style={{ padding: '3px 9px', fontSize: 11 }}
              onClick={() => onFitTuningChange({ ...fitTuning, useBoneSync: !(fitTuning.useBoneSync ?? true) })}
            >
              {(fitTuning.useBoneSync ?? true) ? 'BoneSync: ON' : 'BoneSync: OFF'}
            </button>
            <button
              className="btn-secondary"
              style={{ padding: '4px 10px', fontSize: 11 }}
              onClick={() => onFitTuningChange({ ease: 1.05, offsetY: 0, verticalScale: 1.0, glbScale: 1.0, glbRotY: 0, useBoneSync: true })}
            >
              Reset Fit
            </button>
          </div>
        )}

        {outfitStatus && (
          <div
            style={{
              padding: '6px 20px',
              background: 'rgba(15,23,42,0.85)',
              borderBottom: '1px solid rgba(148,163,184,0.2)',
              fontFamily: 'monospace',
              fontSize: 11,
              color: outfitStatus.startsWith('Failed') ? '#fca5a5' : '#93c5fd',
              wordBreak: 'break-all',
            }}
          >
            <strong>3D Status:</strong> {outfitStatus}
          </div>
        )}

        <div className="modal-body">
          {toast && (
            <div style={{ marginBottom: 12, padding: '8px 12px', background: 'rgba(34,197,94,0.2)', borderRadius: 8, color: '#86efac', fontSize: 13 }}>
              {toast}
            </div>
          )}
          <div className="item-grid">
            {filtered.map((item) => {
              const owned = ownedIds.has(item.id);
              const isEquipped = equipped[item.category]?.id === item.id;
              return (
                <div key={item.id} className="item-card">
                  <div className="swatch-bar">
                    <div style={{ flex: 3, background: item.colorHex }} />
                    <div style={{ flex: 1, background: item.accentHex }} />
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                    <div style={{ fontWeight: 700, fontSize: 13 }}>{item.name}</div>
                    <span style={{ fontFamily: 'monospace', fontWeight: 800, color: '#4ade80', fontSize: 13 }}>
                      ${item.price.toFixed(2)}
                    </span>
                  </div>
                  <div style={{ fontSize: 11, color: '#94a3b8', display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    <span className="setup-badge">{item.materialStyle}</span>
                    {item.eraTag && <span className="setup-badge ok">{item.eraTag}</span>}
                  </div>
                  {owned ? (
                    <button
                      className={isEquipped ? 'btn-owned' : 'btn-secondary'}
                      onClick={() => {
                        onToggleEquip(item);
                        showToast(isEquipped ? `Removed ${item.name}` : `Equipped ${item.name} on your character!`);
                      }}
                    >
                      {isEquipped ? (
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                          <Check size={13} /> Wearing (Click to Remove)
                        </span>
                      ) : (
                        'Wear / Equip'
                      )}
                    </button>
                  ) : (
                    <button
                      className="btn-primary"
                      disabled={balance < item.price}
                      onClick={() => {
                        onBuyClothing(item);
                        showToast(`Bought & equipped ${item.name} for $${item.price.toFixed(2)}!`);
                      }}
                    >
                      {balance < item.price ? 'Too Expensive' : `Buy & Fit • $${item.price.toFixed(2)}`}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
