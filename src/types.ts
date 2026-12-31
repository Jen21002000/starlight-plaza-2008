export type StoreMediaKey =
  | 'music'
  | 'gallariX'
  | 'theater3X'
  | 'gallari'
  | 'otakuBox'
  | 'theaterPrime'
  | 'showShrine'
  | 'shorts'
  | 'gameGuys'
  | 'gameGold';

export interface MediaFileEntry {
  id: string;
  name: string;
  url: string;
  size: number;
  mimeType: string;
  /** Video runtime in seconds (populated asynchronously for video files) */
  duration?: number;
  width?: number;
  height?: number;
  file?: File;
}

export interface CharacterUpload {
  name: string;
  objFile: File | null;
  objUrl: string | null;
  idleFbxFile: File | null;
  idleFbxUrl: string | null;
  walkFbxFile: File | null;
  walkFbxUrl: string | null;
  /** 4 optional texture maps (PNG/JPEG/WebP): [0]=BaseColor, [1]=Normal, [2]=Metallic, [3]=Roughness */
  textureFiles: (File | null)[];
  textureUrls: (string | null)[];
}

export interface MallConfig {
  playerName: string;
  character: CharacterUpload;
  /** Raw typed local paths (for display or optional companion local server) */
  paths: Record<StoreMediaKey, string>;
  /** Browser-loaded files from folder/file pickers */
  files: Record<StoreMediaKey, MediaFileEntry[]>;
}

export type ClothingCategory =
  | 'pants_skirts'
  | 'shirts_blouses'
  | 'underwear'
  | 'bras'
  | 'shoes'
  | 'hoodies_coats'
  | 'piercings'
  | 'purses'
  | 'dresses';

export type ClothingStoreId = 'raven_thorn' | 'harbor_coast';

export interface ClothingItem {
  id: string;
  storeId: ClothingStoreId;
  category: ClothingCategory;
  name: string;
  price: number; // 2008 USD
  colorHex: string;
  accentHex: string;
  materialStyle: 'matte' | 'denim' | 'leather' | 'lace' | 'satin' | 'metal' | 'velvet' | 'knit';
  variant: number; // silhouette variation index
  description: string;
  eraTag?: string; // e.g. "2008 Classic"
  /** Exact fitted .glb filename inside /clothes/ when loaded from manifest.json */
  glbFile?: string;
}

export interface FoodItem {
  id: string;
  restaurantId: FoodStoreId;
  name: string;
  price: number; // 2008 USD
  category: 'Entree' | 'Combo' | 'Side' | 'Drink' | 'Dessert';
  description: string;
}

export type FoodStoreId = 'taco_bell' | 'mcdonalds' | 'arbys' | 'subway';

export interface Transaction {
  id: string;
  store: string;
  item: string;
  amount: number;
  timestamp: string;
}

export interface StoreDefinition {
  id: string;
  name: string;
  subtitle: string;
  kind: 'theater' | 'gallery' | 'arcade' | 'clothing' | 'food' | 'lease';
  mediaKey?: StoreMediaKey;
  wing: 'center' | 'north' | 'south' | 'east' | 'west' | 'foodcourt';
  position: [number, number, number];
  size: [number, number, number]; // width (x), height (y), depth (z)
  rotationY: number;
  brandPrimary: string;
  brandSecondary: string;
  accentColor: string;
  clerkUniform?: {
    shirt: string;
    pants: string;
    accent: string;
    hair: string;
    skin: string;
    hat?: boolean;
    apron?: boolean;
  };
}

export interface FitTuning {
  /** Radial garment padding multiplier (0.85 = tighter, 1.35 = looser) */
  ease: number;
  /** Vertical offset in meters for fine-tuning custom imported meshes */
  offsetY: number;
  /** Vertical garment stretch/position multiplier (0.75..1.35) */
  verticalScale: number;
  /** Extra scale multiplier for real fitted .glb garments (default 1.0) */
  glbScale?: number;
  /** Extra yaw rotation in degrees (0, 90, 180, 270) for real fitted .glb garments */
  glbRotY?: number;
  /** Whether to drive garment skeleton bones from character idle/walk animation (default true) */
  useBoneSync?: boolean;
}

export type InteractionTarget =
  | { type: 'clothing'; storeId: ClothingStoreId; label: string }
  | { type: 'food'; storeId: FoodStoreId; label: string }
  | { type: 'theater'; mediaKey: StoreMediaKey; storeName: string; label: string; roomIndex?: number }
  | { type: 'seat'; seatId: string; mediaKey: StoreMediaKey; storeName: string; roomIndex: number; rowLabel: string; label: string }
  | { type: 'gallery'; mediaKey: StoreMediaKey; storeName: string; label: string }
  | { type: 'elevator'; galleryId: string; storeName: string; currentFloor: number; label: string }
  | { type: 'arcade'; mediaKey: StoreMediaKey; storeName: string; system: 'gba' | 'nds'; label: string; gameIndex?: number }
  | { type: 'door'; doorId: string; storeName: string; isOpen: boolean; label: string }
  | { type: 'closed'; storeName: string; label: string };
