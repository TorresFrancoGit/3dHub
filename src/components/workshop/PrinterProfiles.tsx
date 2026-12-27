import { useState } from 'react';
import {
  Check,
  ExternalLink,
  FlaskConical,
  Globe,
  Loader2,
  Pencil,
  Plus,
  Printer,
  Radar,
  Trash2,
  Usb,
  Wifi,
  X,
} from 'lucide-react';
import { db } from '../../db/database';
import { createId } from '../../lib/format';
import {
  KNOWN_PRINTER_SPECS,
  applyDetectedPrinterToProfile,
  detectPrinterOverNetwork,
  detectPrinterOverUsb,
  isWebSerialSupported,
  simulatePrinterDetection,
} from '../../lib/printerDetector';
import { normalizeUrlInput } from '../../lib/urlExtractor';
import { useToast } from '../../hooks/useToast';
import type { PrinterProfile } from '../../types/models';

interface PrinterProfilesProps {
  printers: PrinterProfile[];
}

const CREALITY_PRESETS = [
  { label: 'Creality K1 / K1C', brand: 'Creality', x: 220, y: 220, z: 250, watts: 150 },
  { label: 'Creality K1 Max', brand: 'Creality', x: 300, y: 300, z: 300, watts: 220 },
  { label: 'Creality Ender-3 V3', brand: 'Creality', x: 220, y: 220, z: 250, watts: 130 },
  { label: 'Creality Hi / 256', brand: 'Creality', x: 260, y: 260, z: 300, watts: 180 },
];

export function PrinterProfiles({ printers }: PrinterProfilesProps) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [brand, setBrand] = useState('');
  const [bedXMm, setBedXMm] = useState('220');
  const [bedYMm, setBedYMm] = useState('220');
  const [bedZMm, setBedZMm] = useState('250');
  const [nozzleMm, setNozzleMm] = useState('0.4');
  const [wattsAvg, setWattsAvg] = useState('140');
  const [webUrl, setWebUrl] = useState('');
  const [detectHost, setDetectHost] = useState('');
  const [simSpecId, setSimSpecId] = useState(KNOWN_PRINTER_SPECS[0]?.id ?? 'creality-k1-max');
  const [detecting, setDetecting] = useState<'network' | 'usb' | 'sim' | null>(null);
  const [detectError, setDetectError] = useState<string | null>(null);
  const { showToast } = useToast();

  const webSerialAvailable = isWebSerialSupported();

  const handleApplyDetected = async (
    detector: () => Promise<import('../../lib/printerDetector').DetectedPrinterInfo | null>,
    mode: 'network' | 'usb' | 'sim'
  ) => {
    setDetecting(mode);
    setDetectError(null);
    try {
      const detected = await detector();
      if (!detected) return;
      const { action, printer } = await applyDetectedPrinterToProfile(detected);
      showToast(
        action === 'updated'
          ? `Impresora detectada: "${printer.name}" (${printer.bedXMm}×${printer.bedYMm}×${printer.bedZMm} mm). Perfil principal actualizado automáticamente.`
          : `Impresora detectada: "${printer.name}" añadida como principal.`,
        'success'
      );
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'No se pudo completar la detección de impresora.';
      setDetectError(message);
      showToast(message, 'warning');
    } finally {
      setDetecting(null);
    }
  };

  const resetForm = () => {
    setEditingId(null);
    setName('');
    setBrand('');
    setBedXMm('220');
    setBedYMm('220');
    setBedZMm('250');
    setNozzleMm('0.4');
    setWattsAvg('140');
    setWebUrl('');
  };

  const applyPreset = (preset: (typeof CREALITY_PRESETS)[number]) => {
    setName(preset.label);
    setBrand(preset.brand);
    setBedXMm(String(preset.x));
    setBedYMm(String(preset.y));
    setBedZMm(String(preset.z));
    setWattsAvg(String(preset.watts));
  };

  const startEdit = (printer: PrinterProfile) => {
    setEditingId(printer.id);
    setName(printer.name);
    setBrand(printer.brand);
    setBedXMm(String(printer.bedXMm));
    setBedYMm(String(printer.bedYMm));
    setBedZMm(String(printer.bedZMm));
    setNozzleMm(String(printer.nozzleMm));
    setWattsAvg(String(printer.wattsAvg));
    setWebUrl(printer.webUrl ?? '');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = name.trim();
    if (!cleanName) return;

    const cleanWebUrl = webUrl.trim() ? normalizeUrlInput(webUrl) : undefined;

    if (editingId) {
      await db.printers.update(editingId, {
        name: cleanName,
        brand: brand.trim() || 'Personalizada',
        bedXMm: Math.max(50, Number(bedXMm) || 220),
        bedYMm: Math.max(50, Number(bedYMm) || 220),
        bedZMm: Math.max(50, Number(bedZMm) || 250),
        nozzleMm: Number(nozzleMm) || 0.4,
        wattsAvg: Number(wattsAvg) || 120,
        webUrl: cleanWebUrl,
      });
      showToast(`Impresora "${cleanName}" actualizada.`, 'success');
    } else {
      await db.printers.add({
        id: createId(),
        name: cleanName,
        brand: brand.trim() || 'Personalizada',
        bedXMm: Math.max(50, Number(bedXMm) || 220),
        bedYMm: Math.max(50, Number(bedYMm) || 220),
        bedZMm: Math.max(50, Number(bedZMm) || 250),
        nozzleMm: Number(nozzleMm) || 0.4,
        wattsAvg: Number(wattsAvg) || 120,
        webUrl: cleanWebUrl,
        isDefault: printers.length === 0,
        createdAt: new Date().toISOString(),
      });
      showToast(`Impresora "${cleanName}" guardada.`, 'success');
    }

    resetForm();
  };

  const setDefault = async (printerId: string) => {
    await db.transaction('rw', db.printers, async () => {
      for (const p of printers) {
        await db.printers.update(p.id, { isDefault: p.id === printerId });
      }
    });
    showToast('Impresora principal actualizada.', 'success');
  };

  const handleDelete = async (printer: PrinterProfile) => {
    if (!window.confirm(`¿Eliminar el perfil "${printer.name}"?`)) return;
    await db.printers.delete(printer.id);
    if (editingId === printer.id) resetForm();
    showToast('Perfil de impresora eliminado.', 'info');
  };

  return (
    <div className="space-y-5">
      {/* Auto-Detection Panel */}
      <section className="card-surface p-4 space-y-3.5 bg-gradient-to-br from-white via-white to-brand-50/40 dark:from-surface-900 dark:via-surface-900 dark:to-brand-500/[0.06]">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm font-bold text-ink-900 dark:text-ink-50">
            <Radar className="h-4 w-4 text-brand-500" />
            Detección automática de impresora
          </div>
          <span className="text-[11px] text-ink-400">
            Reemplaza automáticamente los datos precargados (cama, boquilla y consumo)
          </span>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-2.5 items-end">
          {/* Network LAN detection */}
          <div className="lg:col-span-5 flex gap-2">
            <input
              type="text"
              value={detectHost}
              onChange={(e) => setDetectHost(e.target.value)}
              placeholder="IP local: 192.168.1.50 (Moonraker / OctoPrint / PrusaLink)"
              className="input-field text-xs flex-1"
            />
            <button
              type="button"
              disabled={detecting !== null || !detectHost.trim()}
              onClick={() =>
                handleApplyDetected(() => detectPrinterOverNetwork(detectHost), 'network')
              }
              className="btn-primary text-xs py-1.5 px-3 shrink-0"
            >
              {detecting === 'network' ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Wifi className="h-3.5 w-3.5" />
              )}
              Detectar LAN
            </button>
          </div>

          {/* USB Web Serial detection */}
          <div className="lg:col-span-2">
            <button
              type="button"
              disabled={detecting !== null || !webSerialAvailable}
              onClick={() => handleApplyDetected(() => detectPrinterOverUsb(), 'usb')}
              title={
                webSerialAvailable
                  ? 'Detectar impresora conectada por USB (Web Serial API)'
                  : 'Disponible en Chrome o Edge de escritorio'
              }
              className="btn-secondary text-xs py-1.5 px-3 w-full justify-center disabled:opacity-50"
            >
              {detecting === 'usb' ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Usb className="h-3.5 w-3.5 text-brand-500" />
              )}
              Detectar USB
            </button>
          </div>

          {/* Simulation mode (for testing without physical printer) */}
          <div className="lg:col-span-5 flex gap-2">
            <select
              value={simSpecId}
              onChange={(e) => setSimSpecId(e.target.value)}
              className="input-field text-xs flex-1"
              aria-label="Modelo para simular detección"
            >
              {KNOWN_PRINTER_SPECS.map((spec) => (
                <option key={spec.id} value={spec.id}>
                  {spec.name} ({spec.bedXMm}×{spec.bedYMm}×{spec.bedZMm} mm)
                </option>
              ))}
            </select>
            <button
              type="button"
              disabled={detecting !== null}
              onClick={() =>
                handleApplyDetected(
                  async () => simulatePrinterDetection(simSpecId),
                  'sim'
                )
              }
              className="btn-secondary text-xs py-1.5 px-3 shrink-0"
              title="Simula la detección de una impresora para probar el reemplazo automático del perfil"
            >
              <FlaskConical className="h-3.5 w-3.5 text-violet-500" />
              Simular
            </button>
          </div>
        </div>

        {detectError && (
          <p className="text-[11px] text-rose-500 bg-rose-500/10 border border-rose-500/20 rounded-lg px-3 py-2">
            {detectError}
          </p>
        )}
      </section>

      <form onSubmit={handleSubmit} className="card-surface p-4 space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm font-bold text-ink-900 dark:text-ink-50">
            <Printer className="h-4 w-4 text-brand-500" />
            {editingId ? 'Editando impresora 3D' : 'Añadir perfil de impresora 3D'}
          </div>
          <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
            <span className="text-ink-400">Presets rápidos:</span>
            {CREALITY_PRESETS.map((preset) => (
              <button
                key={preset.label}
                type="button"
                onClick={() => applyPreset(preset)}
                className="rounded-md border border-surface-200 dark:border-surface-700 px-2 py-0.5 text-ink-600 dark:text-ink-300 hover:border-brand-500/50 hover:text-brand-500 transition cursor-pointer"
              >
                {preset.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-7 gap-2.5 items-end">
          <div className="lg:col-span-2">
            <label className="block text-[11px] text-ink-400 mb-0.5">Nombre *</label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ej: Creality K1C / Ender-3 V3"
              className="input-field text-xs"
              required
            />
          </div>
          <div>
            <label className="block text-[11px] text-ink-400 mb-0.5">Marca</label>
            <input
              type="text"
              value={brand}
              onChange={(e) => setBrand(e.target.value)}
              placeholder="Creality / Bambu"
              className="input-field text-xs"
            />
          </div>
          <div>
            <label className="block text-[11px] text-ink-400 mb-0.5">Cama X (mm)</label>
            <input
              type="number"
              value={bedXMm}
              onChange={(e) => setBedXMm(e.target.value)}
              className="input-field text-xs"
            />
          </div>
          <div>
            <label className="block text-[11px] text-ink-400 mb-0.5">Cama Y (mm)</label>
            <input
              type="number"
              value={bedYMm}
              onChange={(e) => setBedYMm(e.target.value)}
              className="input-field text-xs"
            />
          </div>
          <div>
            <label className="block text-[11px] text-ink-400 mb-0.5">Alto Z (mm)</label>
            <input
              type="number"
              value={bedZMm}
              onChange={(e) => setBedZMm(e.target.value)}
              className="input-field text-xs"
            />
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            <div>
              <label className="block text-[11px] text-ink-400 mb-0.5">Nozzle</label>
              <input
                type="number"
                step="0.05"
                value={nozzleMm}
                onChange={(e) => setNozzleMm(e.target.value)}
                className="input-field text-xs px-2"
              />
            </div>
            <div>
              <label className="block text-[11px] text-ink-400 mb-0.5">Watts</label>
              <input
                type="number"
                value={wattsAvg}
                onChange={(e) => setWattsAvg(e.target.value)}
                className="input-field text-xs px-2"
              />
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
          <div className="sm:col-span-8">
            <label className="flex items-center gap-1 text-[11px] text-ink-400 mb-0.5">
              <Globe className="h-3 w-3 text-brand-500" />
              IP local o panel web de la impresora (opcional — Wi-Fi / Fluidd / Mainsail / Creality OS)
            </label>
            <input
              type="text"
              value={webUrl}
              onChange={(e) => setWebUrl(e.target.value)}
              placeholder="Ej: http://192.168.1.50 o http://192.168.1.50:4408"
              className="input-field text-xs"
            />
          </div>

          <div className="sm:col-span-4 flex justify-end gap-2">
            {editingId && (
              <button type="button" onClick={resetForm} className="btn-secondary text-xs py-1.5">
                <X className="h-3.5 w-3.5" />
                Cancelar
              </button>
            )}
            <button type="submit" className="btn-primary text-xs py-1.5">
              {editingId ? <Check className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
              {editingId ? 'Guardar cambios' : 'Añadir impresora'}
            </button>
          </div>
        </div>
      </form>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
        {printers.map((printer) => (
          <div
            key={printer.id}
            className={`card-surface p-4 flex flex-col justify-between gap-3 ${
              printer.isDefault ? 'border-brand-500/60' : ''
            }`}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <h4 className="text-sm font-bold text-ink-900 dark:text-ink-50 truncate">
                    {printer.name}
                  </h4>
                  {printer.isDefault && (
                    <span className="rounded-md bg-brand-500/15 text-brand-500 px-2 py-0.5 text-[10px] font-semibold">
                      Principal
                    </span>
                  )}
                </div>
                <p className="text-xs text-ink-400">{printer.brand}</p>
                <div className="flex flex-wrap gap-1.5 pt-1 text-[11px] text-ink-600 dark:text-ink-300">
                  <span className="rounded bg-surface-100 dark:bg-surface-800 px-2 py-0.5 font-medium">
                    Volumen: {printer.bedXMm} × {printer.bedYMm} × {printer.bedZMm} mm
                  </span>
                  <span className="rounded bg-surface-100 dark:bg-surface-800 px-2 py-0.5">
                    Boquilla {printer.nozzleMm} mm
                  </span>
                  <span className="rounded bg-surface-100 dark:bg-surface-800 px-2 py-0.5">
                    ~{printer.wattsAvg} W
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => startEdit(printer)}
                  className="p-1.5 text-ink-400 hover:text-brand-500 cursor-pointer"
                  title="Editar impresora"
                >
                  <Pencil className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => handleDelete(printer)}
                  className="p-1.5 text-ink-400 hover:text-rose-400 cursor-pointer"
                  title="Eliminar impresora"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-surface-100 dark:border-surface-800">
              {printer.webUrl ? (
                <a
                  href={printer.webUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-brand-500 hover:underline truncate max-w-[230px]"
                >
                  <ExternalLink className="h-3.5 w-3.5 shrink-0" />
                  Abrir panel web
                </a>
              ) : (
                <span className="text-[11px] text-ink-400">Sin IP web configurada</span>
              )}

              {!printer.isDefault && (
                <button
                  type="button"
                  onClick={() => setDefault(printer.id)}
                  className="btn-secondary text-[11px] py-1 px-2"
                  title="Marcar como impresora principal"
                >
                  <Check className="h-3 w-3" /> Marcar principal
                </button>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
