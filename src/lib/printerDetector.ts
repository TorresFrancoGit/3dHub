import { db } from '../db/database';
import { createId } from './format';
import { parseGcodeHeader } from './gcodeParser';
import { normalizeUrlInput } from './urlExtractor';
import type { GcodeMeta, PrinterProfile } from '../types/models';

export const SEED_PRINTER_ID = 'printer-default-256';

export type DetectedPrinterSource =
  | 'moonraker'
  | 'octoprint'
  | 'prusalink'
  | 'usb-serial'
  | 'gcode'
  | 'simulation';

export interface KnownPrinterSpec {
  id: string;
  name: string;
  brand: string;
  bedXMm: number;
  bedYMm: number;
  bedZMm: number;
  nozzleMm: number;
  wattsAvg: number;
  patterns: RegExp[];
}

export interface DetectedPrinterInfo {
  name: string;
  brand: string;
  bedXMm: number;
  bedYMm: number;
  bedZMm: number;
  nozzleMm: number;
  wattsAvg: number;
  webUrl?: string;
  source: DetectedPrinterSource;
  rawIdentifier?: string;
  confidence: 'exact' | 'matched' | 'fallback';
}

export const KNOWN_PRINTER_SPECS: KnownPrinterSpec[] = [
  {
    id: 'creality-k1-max',
    name: 'Creality K1 Max',
    brand: 'Creality',
    bedXMm: 300,
    bedYMm: 300,
    bedZMm: 300,
    nozzleMm: 0.4,
    wattsAvg: 220,
    patterns: [/k1\s*max/i],
  },
  {
    id: 'creality-k1c',
    name: 'Creality K1 / K1C',
    brand: 'Creality',
    bedXMm: 220,
    bedYMm: 220,
    bedZMm: 250,
    nozzleMm: 0.4,
    wattsAvg: 150,
    patterns: [/\bk1c?\b/i, /creality[\s_-]*k1/i],
  },
  {
    id: 'creality-ender3-v3',
    name: 'Creality Ender-3 V3',
    brand: 'Creality',
    bedXMm: 220,
    bedYMm: 220,
    bedZMm: 250,
    nozzleMm: 0.4,
    wattsAvg: 130,
    patterns: [/ender[\s_-]*3[\s_-]*v3/i, /ender[\s_-]*3/i],
  },
  {
    id: 'creality-hi',
    name: 'Creality Hi',
    brand: 'Creality',
    bedXMm: 260,
    bedYMm: 260,
    bedZMm: 300,
    nozzleMm: 0.4,
    wattsAvg: 180,
    patterns: [/creality[\s_-]*hi/i],
  },
  {
    id: 'bambu-a1-mini',
    name: 'Bambu Lab A1 Mini',
    brand: 'Bambu Lab',
    bedXMm: 180,
    bedYMm: 180,
    bedZMm: 180,
    nozzleMm: 0.4,
    wattsAvg: 95,
    patterns: [/a1[\s_-]*mini/i],
  },
  {
    id: 'bambu-a1',
    name: 'Bambu Lab A1',
    brand: 'Bambu Lab',
    bedXMm: 256,
    bedYMm: 256,
    bedZMm: 256,
    nozzleMm: 0.4,
    wattsAvg: 130,
    patterns: [/bambu[\s_-]*lab[\s_-]*a1\b/i, /\ba1\b/i],
  },
  {
    id: 'bambu-p1s',
    name: 'Bambu Lab P1S / P1P',
    brand: 'Bambu Lab',
    bedXMm: 256,
    bedYMm: 256,
    bedZMm: 256,
    nozzleMm: 0.4,
    wattsAvg: 140,
    patterns: [/\bp1[sp]\b/i],
  },
  {
    id: 'bambu-x1c',
    name: 'Bambu Lab X1 Carbon',
    brand: 'Bambu Lab',
    bedXMm: 256,
    bedYMm: 256,
    bedZMm: 256,
    nozzleMm: 0.4,
    wattsAvg: 150,
    patterns: [/\bx1[\s_-]*(c|carbon|e)\b/i],
  },
  {
    id: 'prusa-mk4',
    name: 'Prusa MK4 / MK4S',
    brand: 'Prusa',
    bedXMm: 250,
    bedYMm: 210,
    bedZMm: 220,
    nozzleMm: 0.4,
    wattsAvg: 120,
    patterns: [/mk4s?/i, /prusa[\s_-]*i3/i],
  },
  {
    id: 'prusa-mini',
    name: 'Prusa MINI+',
    brand: 'Prusa',
    bedXMm: 180,
    bedYMm: 180,
    bedZMm: 180,
    nozzleMm: 0.4,
    wattsAvg: 80,
    patterns: [/prusa[\s_-]*mini/i],
  },
  {
    id: 'elegoo-neptune4-max',
    name: 'Elegoo Neptune 4 Max',
    brand: 'Elegoo',
    bedXMm: 420,
    bedYMm: 420,
    bedZMm: 480,
    nozzleMm: 0.4,
    wattsAvg: 300,
    patterns: [/neptune[\s_-]*4[\s_-]*max/i],
  },
  {
    id: 'elegoo-neptune4-plus',
    name: 'Elegoo Neptune 4 Plus',
    brand: 'Elegoo',
    bedXMm: 320,
    bedYMm: 320,
    bedZMm: 385,
    nozzleMm: 0.4,
    wattsAvg: 240,
    patterns: [/neptune[\s_-]*4[\s_-]*plus/i],
  },
  {
    id: 'elegoo-neptune4',
    name: 'Elegoo Neptune 4 / Pro',
    brand: 'Elegoo',
    bedXMm: 225,
    bedYMm: 225,
    bedZMm: 265,
    nozzleMm: 0.4,
    wattsAvg: 150,
    patterns: [/neptune[\s_-]*4/i],
  },
  {
    id: 'anycubic-kobra-3',
    name: 'Anycubic Kobra 3',
    brand: 'Anycubic',
    bedXMm: 250,
    bedYMm: 250,
    bedZMm: 260,
    nozzleMm: 0.4,
    wattsAvg: 160,
    patterns: [/kobra[\s_-]*3/i, /kobra[\s_-]*2/i],
  },
];

const USB_VENDOR_HINTS: Record<number, { brand: string; defaultSpecId?: string }> = {
  0x2c99: { brand: 'Prusa', defaultSpecId: 'prusa-mk4' },
  0x1a86: { brand: 'Creality', defaultSpecId: 'creality-ender3-v3' }, // WCH CH340
  0x10c4: { brand: 'Creality', defaultSpecId: 'creality-ender3-v3' }, // Silicon Labs CP210x
  0x0483: { brand: 'STM32 / Marlin' },
  0x0403: { brand: 'FTDI / Impresora USB' },
  0x2341: { brand: 'Arduino / Marlin' },
};

export function matchKnownPrinterSpec(identifier: string): KnownPrinterSpec | null {
  const clean = identifier.trim();
  if (!clean) return null;
  for (const spec of KNOWN_PRINTER_SPECS) {
    if (spec.patterns.some((re) => re.test(clean))) {
      return spec;
    }
  }
  return null;
}

export function detectPrinterFromGcode(
  input: string | GcodeMeta
): DetectedPrinterInfo | null {
  const meta = typeof input === 'string' ? parseGcodeHeader(input) : input;
  const rawModel = meta.printerModel?.trim();
  if (!rawModel) return null;

  const matched = matchKnownPrinterSpec(rawModel);
  if (matched) {
    return {
      name: matched.name,
      brand: matched.brand,
      bedXMm: matched.bedXMm,
      bedYMm: matched.bedYMm,
      bedZMm: matched.bedZMm,
      nozzleMm: meta.nozzleDiameter ?? matched.nozzleMm,
      wattsAvg: matched.wattsAvg,
      source: 'gcode',
      rawIdentifier: rawModel,
      confidence: 'matched',
    };
  }

  return {
    name: rawModel,
    brand: rawModel.split(/\s+/)[0] || 'Detectada',
    bedXMm: 220,
    bedYMm: 220,
    bedZMm: 250,
    nozzleMm: meta.nozzleDiameter ?? 0.4,
    wattsAvg: 140,
    source: 'gcode',
    rawIdentifier: rawModel,
    confidence: 'fallback',
  };
}

export function simulatePrinterDetection(specId: string): DetectedPrinterInfo | null {
  const spec = KNOWN_PRINTER_SPECS.find((s) => s.id === specId);
  if (!spec) return null;
  return {
    name: spec.name,
    brand: spec.brand,
    bedXMm: spec.bedXMm,
    bedYMm: spec.bedYMm,
    bedZMm: spec.bedZMm,
    nozzleMm: spec.nozzleMm,
    wattsAvg: spec.wattsAvg,
    source: 'simulation',
    rawIdentifier: spec.id,
    confidence: 'exact',
  };
}

async function fetchJsonWithTimeout(url: string, timeoutMs: number): Promise<unknown> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      method: 'GET',
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } finally {
    window.clearTimeout(timer);
  }
}

function buildBaseUrl(hostOrUrl: string): string {
  const normalized = normalizeUrlInput(hostOrUrl.trim());
  const parsed = new URL(normalized);
  return `${parsed.protocol}//${parsed.host}`;
}

/**
 * Probes a local LAN printer running Moonraker/Klipper (Fluidd/Mainsail/Creality OS),
 * OctoPrint, or PrusaLink and extracts bed volume, nozzle diameter, and identity.
 */
export async function detectPrinterOverNetwork(
  hostOrUrl: string,
  timeoutMs = 3500
): Promise<DetectedPrinterInfo> {
  const baseUrl = buildBaseUrl(hostOrUrl);
  const parsed = new URL(baseUrl);

  // 1. Try Moonraker (Klipper / Fluidd / Mainsail / Creality K1 OS)
  const moonrakerBases = parsed.port
    ? [baseUrl]
    : [baseUrl, `${parsed.protocol}//${parsed.hostname}:7125`];

  for (const candidate of moonrakerBases) {
    try {
      const infoRes = (await fetchJsonWithTimeout(
        `${candidate}/printer/info`,
        timeoutMs
      )) as { result?: { hostname?: string; software_version?: string } };

      const hostname = infoRes?.result?.hostname || parsed.hostname;
      let bedX: number | undefined;
      let bedY: number | undefined;
      let bedZ: number | undefined;
      let nozzle: number | undefined;

      try {
        const objRes = (await fetchJsonWithTimeout(
          `${candidate}/printer/objects/query?configfile&toolhead`,
          timeoutMs
        )) as {
          result?: {
            status?: {
              configfile?: {
                settings?: {
                  stepper_x?: { position_max?: number };
                  stepper_y?: { position_max?: number };
                  stepper_z?: { position_max?: number };
                  extruder?: { nozzle_diameter?: number };
                };
              };
            };
          };
        };
        const settings = objRes?.result?.status?.configfile?.settings;
        bedX = settings?.stepper_x?.position_max;
        bedY = settings?.stepper_y?.position_max;
        bedZ = settings?.stepper_z?.position_max;
        nozzle = settings?.extruder?.nozzle_diameter;
      } catch {
        // Optional configfile query; fall back to known spec
      }

      const matched = matchKnownPrinterSpec(hostname);
      const hasExactDims = Boolean(bedX && bedY && bedZ);

      return {
        name: matched?.name ?? `Klipper (${hostname})`,
        brand: matched?.brand ?? 'Klipper / Moonraker',
        bedXMm: Math.round(bedX ?? matched?.bedXMm ?? 220),
        bedYMm: Math.round(bedY ?? matched?.bedYMm ?? 220),
        bedZMm: Math.round(bedZ ?? matched?.bedZMm ?? 250),
        nozzleMm: Number(nozzle ?? matched?.nozzleMm ?? 0.4),
        wattsAvg: matched?.wattsAvg ?? 150,
        webUrl: baseUrl,
        source: 'moonraker',
        rawIdentifier: hostname,
        confidence: hasExactDims ? 'exact' : matched ? 'matched' : 'fallback',
      };
    } catch {
      // Try next protocol
    }
  }

  // 2. Try OctoPrint
  try {
    const profilesRes = (await fetchJsonWithTimeout(
      `${baseUrl}/api/printerprofiles`,
      timeoutMs
    )) as {
      profiles?: Record<
        string,
        {
          name?: string;
          model?: string;
          default?: boolean;
          volume?: { width?: number; depth?: number; height?: number };
          extruder?: { nozzleDiameter?: number };
        }
      >;
    };
    const profiles = Object.values(profilesRes?.profiles ?? {});
    const primary = profiles.find((p) => p.default) ?? profiles[0];
    if (primary) {
      const label = primary.model || primary.name || 'OctoPrint Printer';
      const matched = matchKnownPrinterSpec(label);
      const hasExactDims = Boolean(
        primary.volume?.width && primary.volume?.depth && primary.volume?.height
      );
      return {
        name: primary.name || matched?.name || label,
        brand: matched?.brand ?? 'OctoPrint',
        bedXMm: Math.round(primary.volume?.width ?? matched?.bedXMm ?? 220),
        bedYMm: Math.round(primary.volume?.depth ?? matched?.bedYMm ?? 220),
        bedZMm: Math.round(primary.volume?.height ?? matched?.bedZMm ?? 250),
        nozzleMm: Number(primary.extruder?.nozzleDiameter ?? matched?.nozzleMm ?? 0.4),
        wattsAvg: matched?.wattsAvg ?? 140,
        webUrl: baseUrl,
        source: 'octoprint',
        rawIdentifier: label,
        confidence: hasExactDims ? 'exact' : matched ? 'matched' : 'fallback',
      };
    }
  } catch {
    // Try next protocol
  }

  // 3. Try PrusaLink
  try {
    const prusaInfo = (await fetchJsonWithTimeout(`${baseUrl}/api/v1/info`, timeoutMs)) as {
      name?: string;
      hostname?: string;
      nozzle_diameter?: number;
    };
    if (prusaInfo?.name || prusaInfo?.hostname) {
      const raw = prusaInfo.name || prusaInfo.hostname || 'Prusa';
      const matched = matchKnownPrinterSpec(raw);
      return {
        name: matched?.name ?? raw,
        brand: 'Prusa',
        bedXMm: matched?.bedXMm ?? 250,
        bedYMm: matched?.bedYMm ?? 210,
        bedZMm: matched?.bedZMm ?? 220,
        nozzleMm: Number(prusaInfo.nozzle_diameter ?? matched?.nozzleMm ?? 0.4),
        wattsAvg: matched?.wattsAvg ?? 120,
        webUrl: baseUrl,
        source: 'prusalink',
        rawIdentifier: raw,
        confidence: matched ? 'matched' : 'fallback',
      };
    }
  } catch {
    // All protocols failed
  }

  throw new Error(
    `No se pudo detectar una impresora en ${baseUrl}. Verifica que esté encendida en tu red local y que permita peticiones CORS (Moonraker/OctoPrint/PrusaLink).`
  );
}

interface WebSerialPort {
  getInfo: () => { usbVendorId?: number; usbProductId?: number };
}

interface NavigatorWithSerial extends Navigator {
  serial?: {
    requestPort: () => Promise<WebSerialPort>;
  };
}

export function isWebSerialSupported(): boolean {
  return typeof navigator !== 'undefined' && Boolean((navigator as NavigatorWithSerial).serial);
}

/**
 * Prompts the user to select a USB-connected 3D printer via Web Serial API
 * and infers its profile from USB Vendor/Product IDs.
 */
export async function detectPrinterOverUsb(): Promise<DetectedPrinterInfo> {
  const nav = navigator as NavigatorWithSerial;
  if (!nav.serial) {
    throw new Error(
      'Tu navegador no soporta Web Serial API. Usa Chrome o Edge en escritorio para detectar impresoras por USB.'
    );
  }

  const port = await nav.serial.requestPort();
  const { usbVendorId, usbProductId } = port.getInfo();
  const vidHex = usbVendorId ? `0x${usbVendorId.toString(16).padStart(4, '0')}` : 'desconocido';
  const pidHex = usbProductId ? `0x${usbProductId.toString(16).padStart(4, '0')}` : 'desconocido';

  const hint = usbVendorId ? USB_VENDOR_HINTS[usbVendorId] : undefined;
  const spec = hint?.defaultSpecId
    ? KNOWN_PRINTER_SPECS.find((s) => s.id === hint.defaultSpecId)
    : undefined;

  return {
    name: spec?.name ?? `Impresora USB (${hint?.brand ?? vidHex})`,
    brand: spec?.brand ?? hint?.brand ?? 'USB Serial',
    bedXMm: spec?.bedXMm ?? 220,
    bedYMm: spec?.bedYMm ?? 220,
    bedZMm: spec?.bedZMm ?? 250,
    nozzleMm: spec?.nozzleMm ?? 0.4,
    wattsAvg: spec?.wattsAvg ?? 140,
    source: 'usb-serial',
    rawIdentifier: `VID:${vidHex} PID:${pidHex}`,
    confidence: spec ? 'matched' : 'fallback',
  };
}

/**
 * Pure resolution helper: decides whether to replace the pre-placed default printer
 * (or an existing matching profile) or create a new default profile.
 */
export function resolvePrinterProfileUpdate(
  existingPrinters: PrinterProfile[],
  detected: DetectedPrinterInfo
): { targetId: string | null; action: 'updated' | 'created' } {
  const bySeed = existingPrinters.find((p) => p.id === SEED_PRINTER_ID);
  if (bySeed) {
    return { targetId: bySeed.id, action: 'updated' };
  }

  const byWebUrl = detected.webUrl
    ? existingPrinters.find((p) => p.webUrl && p.webUrl === detected.webUrl)
    : undefined;
  if (byWebUrl) {
    return { targetId: byWebUrl.id, action: 'updated' };
  }

  const byName = existingPrinters.find(
    (p) => p.name.toLowerCase() === detected.name.toLowerCase()
  );
  if (byName) {
    return { targetId: byName.id, action: 'updated' };
  }

  const currentDefault = existingPrinters.find((p) => p.isDefault);
  if (currentDefault && existingPrinters.length === 1) {
    return { targetId: currentDefault.id, action: 'updated' };
  }

  return { targetId: null, action: 'created' };
}

const SOURCE_LABELS: Record<DetectedPrinterSource, string> = {
  moonraker: 'red local (Klipper/Moonraker)',
  octoprint: 'red local (OctoPrint)',
  prusalink: 'red local (PrusaLink)',
  'usb-serial': 'USB (Web Serial)',
  gcode: 'archivo .gcode',
  simulation: 'simulación de catálogo',
};

/**
 * Automatically replaces the pre-placed default printer profile (or creates a new default one)
 * in IndexedDB so bed dimensions, nozzle, watts, and default target printer update app-wide.
 */
export async function applyDetectedPrinterToProfile(
  detected: DetectedPrinterInfo
): Promise<{ action: 'updated' | 'created'; printer: PrinterProfile }> {
  const now = new Date().toISOString();
  const note = `Detectada automáticamente vía ${SOURCE_LABELS[detected.source]}${
    detected.rawIdentifier ? ` (${detected.rawIdentifier})` : ''
  }.`;

  let resultPrinter: PrinterProfile | null = null;
  let resultAction: 'updated' | 'created' = 'updated';

  await db.transaction('rw', db.printers, async () => {
    const existing = await db.printers.toArray();
    const { targetId, action } = resolvePrinterProfileUpdate(existing, detected);
    resultAction = action;

    // Clear previous default flag across all profiles
    for (const p of existing) {
      if (p.isDefault && p.id !== targetId) {
        await db.printers.update(p.id, { isDefault: false });
      }
    }

    if (targetId) {
      const current = existing.find((p) => p.id === targetId)!;
      const updated: PrinterProfile = {
        ...current,
        name: detected.name,
        brand: detected.brand,
        bedXMm: detected.bedXMm,
        bedYMm: detected.bedYMm,
        bedZMm: detected.bedZMm,
        nozzleMm: detected.nozzleMm,
        wattsAvg: detected.wattsAvg,
        webUrl: detected.webUrl ?? current.webUrl,
        isDefault: true,
        notes: note,
      };
      await db.printers.put(updated);
      resultPrinter = updated;
    } else {
      const created: PrinterProfile = {
        id: createId(),
        name: detected.name,
        brand: detected.brand,
        bedXMm: detected.bedXMm,
        bedYMm: detected.bedYMm,
        bedZMm: detected.bedZMm,
        nozzleMm: detected.nozzleMm,
        wattsAvg: detected.wattsAvg,
        webUrl: detected.webUrl,
        isDefault: true,
        notes: note,
        createdAt: now,
      };
      await db.printers.add(created);
      resultPrinter = created;
    }
  });

  return { action: resultAction, printer: resultPrinter! };
}
