export type ProjectStatus = 'idea' | 'preparing' | 'queued' | 'printing' | 'done' | 'paused';

export type ProjectPriority = 'low' | 'medium' | 'high';

export type MaterialType = 'PLA' | 'PETG' | 'TPU' | 'ABS' | 'ASA' | 'Resina' | 'Otro';

export type FilamentFinish =
  | 'simple'
  | 'mate'
  | 'silk'
  | 'metalizado'
  | 'bicolor'
  | 'fluo'
  | 'translucido';

export type PlatformId =
  | 'printables'
  | 'makerworld'
  | 'crealitycloud'
  | 'thingiverse'
  | 'thangs'
  | 'cults3d'
  | 'myminifactory'
  | 'yeggi'
  | 'github'
  | 'custom';

export type ChecklistItemType = 'pieza_3d' | 'hardware' | 'tarea';

export type PrintOutcome = 'exito' | 'fallo' | 'parcial';

export type ShortcutCategory = 'repositorio' | 'herramienta' | 'referencia';

export type ModelFileFormat = 'stl' | '3mf' | 'gcode' | 'cxprj';

export interface Project {
  id: string;
  title: string;
  description: string;
  status: ProjectStatus;
  priority: ProjectPriority;
  coverDataUrl?: string; // Compressed JPEG/WebP DataURL or external image URL
  tags: string[];
  materials: MaterialType[];
  targetPrinterId?: string;
  estimatedMinutes?: number;
  estimatedGrams?: number;
  designer?: string;
  license?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ProjectLink {
  id: string;
  projectId: string;
  url: string;
  platform: PlatformId;
  title: string;
  note?: string;
  createdAt: string;
}

export interface ChecklistItem {
  id: string;
  projectId: string;
  text: string;
  type: ChecklistItemType;
  quantity: number;
  completed: boolean;
  createdAt: string;
}

export interface PrintLogEntry {
  id: string;
  projectId: string;
  date: string;
  outcome: PrintOutcome;
  material: MaterialType;
  filamentId?: string;
  filamentColor?: string;
  printerId?: string;
  nozzleMm?: number;
  layerHeightMm?: number;
  infillPct?: number;
  supports: boolean;
  estimatedMinutes?: number;
  actualMinutes?: number;
  gramsUsed?: number;
  notes: string;
  createdAt: string;
}

export interface ModelDimensions {
  x: number;
  y: number;
  z: number;
  volumeCm3?: number;
  triangleCount?: number;
}

export interface GcodeMeta {
  slicer?: string | null;
  estimatedTimeSec?: number | null;
  filamentGrams?: number | null;
  layerHeight?: number | null;
  nozzleTemp?: number | null;
  printerModel?: string | null;
  nozzleDiameter?: number | null;
}

export interface ModelFile {
  id: string;
  projectId: string;
  name: string;
  format: ModelFileFormat;
  sizeBytes: number;
  blob: Blob;
  dimensions?: ModelDimensions;
  gcodeMeta?: GcodeMeta;
  createdAt: string;
}

export interface Shortcut {
  id: string;
  name: string;
  baseUrl: string;
  searchUrlTemplate?: string; // Uses {query}
  category: ShortcutCategory;
  platform: PlatformId;
  color: string;
  isFreeFriendly?: boolean;
  isFavorite: boolean;
  activeInSearch: boolean;
  order: number;
}

export interface FilamentSpool {
  id: string;
  name: string;
  brand: string;
  material: MaterialType;
  finish?: FilamentFinish;
  colorHex: string;
  secondaryColorHex?: string;
  diameterMm: number;
  pricePerKg: number;
  spoolCount?: number;
  initialWeightG: number;
  remainingWeightG: number;
  lowStockThresholdG: number;
  catalogPresetId?: string;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface PrinterProfile {
  id: string;
  name: string;
  brand: string;
  bedXMm: number;
  bedYMm: number;
  bedZMm: number;
  nozzleMm: number;
  wattsAvg: number;
  webUrl?: string;
  isDefault: boolean;
  notes?: string;
  createdAt: string;
}

export interface StatusColumnConfig {
  id: ProjectStatus;
  label: string;
  shortLabel: string;
  dotColor: string;
  badgeClass: string;
}

export const PROJECT_STATUSES: StatusColumnConfig[] = [
  {
    id: 'idea',
    label: 'Idea',
    shortLabel: 'Idea',
    dotColor: 'bg-sky-400',
    badgeClass: 'bg-sky-500/15 text-sky-600 dark:text-sky-300 border-sky-500/25',
  },
  {
    id: 'preparing',
    label: 'Por preparar',
    shortLabel: 'Preparar',
    dotColor: 'bg-violet-400',
    badgeClass: 'bg-violet-500/15 text-violet-600 dark:text-violet-300 border-violet-500/25',
  },
  {
    id: 'queued',
    label: 'En cola',
    shortLabel: 'En cola',
    dotColor: 'bg-amber-400',
    badgeClass: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/25',
  },
  {
    id: 'printing',
    label: 'Imprimiendo',
    shortLabel: 'Imprimiendo',
    dotColor: 'bg-brand-500',
    badgeClass: 'bg-brand-500/15 text-brand-700 dark:text-brand-300 border-brand-500/30',
  },
  {
    id: 'done',
    label: 'Terminado',
    shortLabel: 'Terminado',
    dotColor: 'bg-emerald-400',
    badgeClass: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/25',
  },
  {
    id: 'paused',
    label: 'Pausado / Archivado',
    shortLabel: 'Pausado',
    dotColor: 'bg-slate-400',
    badgeClass: 'bg-slate-500/15 text-slate-600 dark:text-slate-300 border-slate-500/25',
  },
];

export const MATERIALS: MaterialType[] = ['PLA', 'PETG', 'TPU', 'ABS', 'ASA', 'Resina', 'Otro'];

export const FILAMENT_FINISHES: { id: FilamentFinish; label: string }[] = [
  { id: 'simple', label: 'Simple' },
  { id: 'mate', label: 'Mate' },
  { id: 'silk', label: 'Silk' },
  { id: 'metalizado', label: 'Metalizado' },
  { id: 'bicolor', label: 'Bicolor / Dual' },
  { id: 'fluo', label: 'Fluorescente' },
  { id: 'translucido', label: 'Translúcido' },
];

export const PRIORITIES: { id: ProjectPriority; label: string; className: string }[] = [
  { id: 'high', label: 'Alta', className: 'bg-rose-500/15 text-rose-600 dark:text-rose-300 border-rose-500/25' },
  { id: 'medium', label: 'Media', className: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/25' },
  { id: 'low', label: 'Baja', className: 'bg-slate-500/15 text-slate-600 dark:text-slate-300 border-slate-500/25' },
];
