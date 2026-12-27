import { useEffect, useState } from 'react';
import { Box, Clipboard, FileCode2, ImagePlus, Link2, Sparkles, Upload, X } from 'lucide-react';
import { db } from '../../db/database';
import { compressImageToDataUrl, createId, formatBytes } from '../../lib/format';
import {
  MODEL_FILE_ACCEPT,
  WARN_MODEL_FILE_BYTES,
  buildModelFileRecord,
  detectModelFileFormat,
  suggestTitleFromFilename,
} from '../../lib/modelFiles';
import { PLATFORM_META, normalizeLicense, parseModelUrl } from '../../lib/urlExtractor';
import { useToast } from '../../hooks/useToast';
import {
  MATERIALS,
  PRIORITIES,
  PROJECT_STATUSES,
  type MaterialType,
  type ModelFileFormat,
  type PrinterProfile,
  type ProjectPriority,
  type ProjectStatus,
} from '../../types/models';

export interface QuickCreateInitialData {
  url?: string;
  title?: string;
  designer?: string;
  license?: string;
  notes?: string;
  status?: ProjectStatus;
}

interface QueuedModelFile {
  id: string;
  file: File;
  format: ModelFileFormat;
}

interface QuickCreateModalProps {
  initial?: QuickCreateInitialData | null;
  printers: PrinterProfile[];
  onClose: () => void;
  onCreated: (projectId: string, options?: { hasFiles?: boolean }) => void;
}

export function QuickCreateModal({ initial, printers, onClose, onCreated }: QuickCreateModalProps) {
  const initialParsed = initial?.url ? parseModelUrl(initial.url) : null;

  const [url, setUrl] = useState(initial?.url ?? '');
  const [title, setTitle] = useState(initial?.title || initialParsed?.suggestedTitle || '');
  const [description, setDescription] = useState(initial?.notes ?? '');
  const [status, setStatus] = useState<ProjectStatus>(initial?.status ?? 'idea');
  const [priority, setPriority] = useState<ProjectPriority>('medium');
  const [materials, setMaterials] = useState<MaterialType[]>(['PLA']);
  const [tagsText, setTagsText] = useState('');
  const [designer, setDesigner] = useState(initial?.designer ?? '');
  const [license, setLicense] = useState(normalizeLicense(initial?.license) ?? '');
  const [targetPrinterId, setTargetPrinterId] = useState<string>(
    printers.find((p) => p.isDefault)?.id ?? ''
  );
  const [coverDataUrl, setCoverDataUrl] = useState<string>('');
  const [coverUrlInput, setCoverUrlInput] = useState('');
  const [coverUrlError, setCoverUrlError] = useState(false);
  const [attachedFiles, setAttachedFiles] = useState<QueuedModelFile[]>([]);
  const [fileDragActive, setFileDragActive] = useState(false);
  const [saving, setSaving] = useState(false);

  const { showToast } = useToast();

  const parsedUrl = url.trim() ? parseModelUrl(url) : null;

  // Auto-suggest title when pasting URL if title is still empty
  const handleUrlChange = (nextUrl: string) => {
    setUrl(nextUrl);
    const info = parseModelUrl(nextUrl);
    if (info.valid && info.suggestedTitle && !title.trim()) {
      setTitle(info.suggestedTitle);
    }
  };

  // Global paste listener for Ctrl+V image capture + Escape to close
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    const onPaste = async (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      for (const item of Array.from(items)) {
        if (item.type.startsWith('image/')) {
          const blob = item.getAsFile();
          if (!blob) continue;
          try {
            const compressed = await compressImageToDataUrl(blob);
            setCoverDataUrl(compressed);
            setCoverUrlError(false);
            showToast('Portada pegada desde el portapapeles.', 'success');
          } catch {
            showToast('No se pudo leer la imagen pegada.', 'error');
          }
          break;
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('paste', onPaste);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('paste', onPaste);
    };
  }, [onClose, showToast]);

  const handleImageUpload = async (file: File | undefined) => {
    if (!file) return;
    try {
      const compressed = await compressImageToDataUrl(file);
      setCoverDataUrl(compressed);
      setCoverUrlError(false);
      showToast('Portada cargada y optimizada.', 'success');
    } catch {
      showToast('No se pudo procesar la imagen.', 'error');
    }
  };

  const handleAddModelFiles = (fileList: FileList | File[]) => {
    const incoming = Array.from(fileList);
    if (incoming.length === 0) return;

    const validEntries: QueuedModelFile[] = [];
    for (const file of incoming) {
      const format = detectModelFileFormat(file.name);
      if (!format) {
        showToast(
          `Formato no soportado (${file.name}). Usa .stl, .3mf, .cxprj o .gcode.`,
          'warning'
        );
        continue;
      }
      if (file.size > WARN_MODEL_FILE_BYTES) {
        showToast(
          `${file.name} pesa ${formatBytes(file.size)}. Archivos muy grandes pueden ir lentos en móvil.`,
          'warning'
        );
      }
      const alreadyAdded = attachedFiles.some(
        (existing) => existing.file.name === file.name && existing.file.size === file.size
      );
      if (alreadyAdded) continue;

      validEntries.push({ id: createId(), file, format });
    }

    if (validEntries.length === 0) return;

    setAttachedFiles((prev) => [...prev, ...validEntries]);

    if (!title.trim()) {
      const suggested = suggestTitleFromFilename(validEntries[0].file.name);
      if (suggested) setTitle(suggested);
    }
  };

  const handleRemoveModelFile = (id: string) => {
    setAttachedFiles((prev) => prev.filter((item) => item.id !== id));
  };

  const toggleMaterial = (mat: MaterialType) => {
    setMaterials((prev) =>
      prev.includes(mat) ? prev.filter((m) => m !== mat) : [...prev, mat]
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const firstFileTitle =
      attachedFiles.length > 0 ? suggestTitleFromFilename(attachedFiles[0].file.name) : '';
    const cleanTitle = title.trim() || parsedUrl?.suggestedTitle || firstFileTitle;
    if (!cleanTitle) {
      showToast('Ponle un título al proyecto, pega una URL o adjunta un archivo 3D.', 'warning');
      return;
    }

    setSaving(true);
    try {
      const now = new Date().toISOString();
      const projectId = createId();
      const tags = tagsText
        .split(',')
        .map((t) => t.trim().replace(/^#/, ''))
        .filter(Boolean);

      const finalCover =
        coverDataUrl || (!coverUrlError && coverUrlInput.trim() ? coverUrlInput.trim() : undefined);

      // Build ModelFile records before the IndexedDB transaction (G-code parsing is async)
      const modelFileRecords = await Promise.all(
        attachedFiles.map((item) => buildModelFileRecord(projectId, item.file, item.format, now))
      );

      const firstGcodeMeta = modelFileRecords.find((f) => f.gcodeMeta)?.gcodeMeta;
      const estimatedMinutes = firstGcodeMeta?.estimatedTimeSec
        ? Math.max(1, Math.round(firstGcodeMeta.estimatedTimeSec / 60))
        : undefined;
      const estimatedGrams = firstGcodeMeta?.filamentGrams ?? undefined;

      await db.transaction('rw', [db.projects, db.projectLinks, db.modelFiles], async () => {
        await db.projects.add({
          id: projectId,
          title: cleanTitle,
          description: description.trim(),
          status,
          priority,
          coverDataUrl: finalCover,
          tags,
          materials,
          targetPrinterId: targetPrinterId || undefined,
          estimatedMinutes,
          estimatedGrams,
          designer: designer.trim() || undefined,
          license: license.trim() || undefined,
          createdAt: now,
          updatedAt: now,
        });

        if (parsedUrl && parsedUrl.valid) {
          await db.projectLinks.add({
            id: createId(),
            projectId,
            url: parsedUrl.canonicalHref || parsedUrl.href,
            platform: parsedUrl.platform,
            title: parsedUrl.suggestedTitle || cleanTitle,
            createdAt: now,
          });
        }

        if (modelFileRecords.length > 0) {
          await db.modelFiles.bulkAdd(modelFileRecords);
        }
      });

      showToast(
        modelFileRecords.length > 0
          ? `Proyecto "${cleanTitle}" creado con ${modelFileRecords.length} ${modelFileRecords.length === 1 ? 'archivo 3D' : 'archivos 3D'}.`
          : `Proyecto "${cleanTitle}" creado.`,
        'success'
      );
      onCreated(projectId, { hasFiles: modelFileRecords.length > 0 });
      onClose();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Error al guardar el proyecto', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-xs p-3 sm:p-4 overflow-y-auto"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="card-surface w-full max-w-xl my-auto overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-surface-200 dark:border-surface-700/70">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-brand-500" />
            <h3 className="text-base font-bold text-ink-900 dark:text-ink-50">
              Nuevo proyecto 3D
            </h3>
          </div>
          <button type="button" onClick={onClose} className="btn-ghost p-1">
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4 max-h-[82vh] overflow-y-auto">
          {/* Smart URL */}
          <div>
            <label className="flex items-center justify-between text-xs font-semibold text-ink-500 dark:text-ink-300 mb-1">
              <span className="inline-flex items-center gap-1.5">
                <Link2 className="h-3.5 w-3.5 text-brand-500" />
                Enlace inicial (opcional — detección automática)
              </span>
              {parsedUrl?.valid && (
                <span
                  className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold ${
                    PLATFORM_META[parsedUrl.platform].badgeBg
                  }`}
                >
                  {PLATFORM_META[parsedUrl.platform].label}
                </span>
              )}
            </label>
            <input
              type="text"
              value={url}
              onChange={(e) => handleUrlChange(e.target.value)}
              placeholder="https://printables.com/model/..., makerworld.com/..., crealitycloud.com/..."
              className="input-field"
              autoFocus
            />
          </div>

          {/* Local 3D files dropzone */}
          <div>
            <label className="flex items-center justify-between text-xs font-semibold text-ink-500 dark:text-ink-300 mb-1.5">
              <span className="inline-flex items-center gap-1.5">
                <Box className="h-3.5 w-3.5 text-brand-500" />
                Archivos 3D locales (opcional)
              </span>
              <span className="text-[11px] font-normal text-ink-400">
                .stl, .3mf, .cxprj, .gcode
              </span>
            </label>

            <label
              onDragOver={(e) => {
                e.preventDefault();
                setFileDragActive(true);
              }}
              onDragLeave={() => setFileDragActive(false)}
              onDrop={(e) => {
                e.preventDefault();
                setFileDragActive(false);
                if (e.dataTransfer.files?.length) {
                  handleAddModelFiles(e.dataTransfer.files);
                }
              }}
              className={`flex items-center justify-center gap-2.5 rounded-xl border border-dashed px-3.5 py-3 text-center transition cursor-pointer ${
                fileDragActive
                  ? 'border-brand-500 bg-brand-500/10'
                  : 'border-surface-200 dark:border-surface-700 hover:border-brand-500/60 bg-surface-50/70 dark:bg-surface-950/60'
              }`}
            >
              <Upload className="h-4 w-4 text-brand-500 shrink-0" />
              <span className="text-xs text-ink-500 dark:text-ink-300">
                Arrastra tus archivos locales o <span className="font-semibold text-brand-500">haz clic para elegir</span>
              </span>
              <input
                type="file"
                multiple
                accept={MODEL_FILE_ACCEPT}
                className="hidden"
                onChange={(e) => {
                  if (e.target.files) handleAddModelFiles(e.target.files);
                  e.target.value = '';
                }}
              />
            </label>

            {attachedFiles.length > 0 && (
              <ul className="mt-2 space-y-1.5">
                {attachedFiles.map((item) => (
                  <li
                    key={item.id}
                    className="flex items-center justify-between gap-2 rounded-lg border border-surface-200 dark:border-surface-700/80 bg-white dark:bg-surface-900 px-2.5 py-1.5 text-xs"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      {item.format === 'gcode' ? (
                        <FileCode2 className="h-3.5 w-3.5 text-amber-500 shrink-0" />
                      ) : (
                        <Box className="h-3.5 w-3.5 text-brand-500 shrink-0" />
                      )}
                      <span className="truncate font-medium text-ink-800 dark:text-ink-100">
                        {item.file.name}
                      </span>
                      <span className="rounded bg-surface-100 dark:bg-surface-800 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-ink-500 dark:text-ink-400 shrink-0">
                        {item.format}
                      </span>
                      <span className="text-[11px] text-ink-400 shrink-0">
                        {formatBytes(item.file.size)}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRemoveModelFile(item.id)}
                      className="rounded p-0.5 text-ink-400 hover:text-rose-500 transition cursor-pointer shrink-0"
                      title="Quitar archivo"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* Title */}
          <div>
            <label className="block text-xs font-semibold text-ink-500 dark:text-ink-300 mb-1">
              Título del proyecto *
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Ej: Soporte de auriculares con pinza M3"
              className="input-field"
              required
            />
          </div>

          {/* Cover image (Ctrl+V or upload) */}
          <div>
            <label className="flex items-center justify-between text-xs font-semibold text-ink-500 dark:text-ink-300 mb-1.5">
              <span className="inline-flex items-center gap-1.5">
                <ImagePlus className="h-3.5 w-3.5 text-brand-500" />
                Portada rápida
              </span>
              <span className="inline-flex items-center gap-1 text-[11px] font-normal text-ink-400">
                <Clipboard className="h-3 w-3" /> Pega una captura con Ctrl+V
              </span>
            </label>

            <div className="flex flex-col sm:flex-row gap-3 items-stretch">
              <div className="relative h-28 sm:w-40 shrink-0 rounded-xl border border-dashed border-surface-200 dark:border-surface-700 bg-surface-50 dark:bg-surface-950 overflow-hidden flex items-center justify-center">
                {coverDataUrl || (coverUrlInput.trim() && !coverUrlError) ? (
                  <>
                    <img
                      src={coverDataUrl || coverUrlInput.trim()}
                      alt="Vista previa"
                      className="h-full w-full object-cover"
                      onLoad={() => setCoverUrlError(false)}
                      onError={() => {
                        if (!coverDataUrl && coverUrlInput.trim()) {
                          setCoverUrlError(true);
                        }
                      }}
                    />
                    <button
                      type="button"
                      onClick={() => {
                        setCoverDataUrl('');
                        setCoverUrlInput('');
                        setCoverUrlError(false);
                      }}
                      className="absolute top-1.5 right-1.5 rounded-full bg-black/70 text-white p-1 hover:bg-rose-500 cursor-pointer"
                      title="Quitar portada"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </>
                ) : coverUrlError ? (
                  <div className="flex flex-col items-center justify-center gap-1 p-2 text-center text-[11px] text-rose-500">
                    <span className="font-semibold">URL no válida</span>
                    <span className="text-[10px] text-ink-400 leading-tight">
                      No es una imagen directa
                    </span>
                  </div>
                ) : (
                  <label className="flex flex-col items-center justify-center gap-1 text-xs text-ink-400 cursor-pointer p-2 text-center hover:text-brand-500 transition">
                    <Upload className="h-4 w-4" />
                    <span>Subir o Ctrl+V</span>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => handleImageUpload(e.target.files?.[0])}
                    />
                  </label>
                )}
              </div>

              <div className="flex-1 flex flex-col justify-center gap-2">
                <input
                  type="url"
                  value={coverUrlInput}
                  onChange={(e) => {
                    setCoverUrlInput(e.target.value);
                    setCoverUrlError(false);
                  }}
                  placeholder="O pega la URL directa de una imagen (.jpg, .png, .webp)..."
                  className={`input-field text-xs ${
                    coverUrlError ? 'border-rose-500 focus:border-rose-500' : ''
                  }`}
                />
                {coverUrlError ? (
                  <p className="text-[11px] text-rose-500 leading-snug">
                    Esta URL no devolvió una imagen válida (parece una página web o bloquea carga externa). Haz clic derecho en la foto → “Copiar dirección de imagen” o “Copiar imagen” y presiona <kbd className="rounded bg-surface-200 dark:bg-surface-800 px-1 py-0.5 text-[10px] text-ink-700 dark:text-ink-200">Ctrl+V</kbd>.
                  </p>
                ) : (
                  <p className="text-[11px] text-ink-400">
                    Consejo: haz clic derecho → “Copiar imagen” en Printables o MakerWorld y presiona <kbd className="rounded bg-surface-200 dark:bg-surface-800 px-1 py-0.5 text-[10px]">Ctrl+V</kbd> aquí.
                  </p>
                )}
              </div>
            </div>
          </div>

          {/* Status & Priority */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-ink-500 dark:text-ink-300 mb-1">
                Estado
              </label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as ProjectStatus)}
                className="input-field text-xs"
              >
                {PROJECT_STATUSES.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-ink-500 dark:text-ink-300 mb-1">
                Prioridad
              </label>
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value as ProjectPriority)}
                className="input-field text-xs"
              >
                {PRIORITIES.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-ink-500 dark:text-ink-300 mb-1">
                Impresora destino
              </label>
              <select
                value={targetPrinterId}
                onChange={(e) => setTargetPrinterId(e.target.value)}
                className="input-field text-xs"
              >
                <option value="">Sin asignar</option>
                {printers.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Materials */}
          <div>
            <label className="block text-xs font-semibold text-ink-500 dark:text-ink-300 mb-1.5">
              Materiales previstos
            </label>
            <div className="flex flex-wrap gap-1.5">
              {MATERIALS.map((mat) => {
                const active = materials.includes(mat);
                return (
                  <button
                    key={mat}
                    type="button"
                    onClick={() => toggleMaterial(mat)}
                    className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition cursor-pointer ${
                      active
                        ? 'border-brand-500 bg-brand-500/15 text-brand-600 dark:text-brand-300'
                        : 'border-surface-200 dark:border-surface-700 text-ink-500 dark:text-ink-400 hover:border-brand-500/40'
                    }`}
                  >
                    {mat}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Tags, Designer, License */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-1">
              <label className="block text-xs font-semibold text-ink-500 dark:text-ink-300 mb-1">
                Etiquetas (comas)
              </label>
              <input
                type="text"
                value={tagsText}
                onChange={(e) => setTagsText(e.target.value)}
                placeholder="funcional, taller, regalo"
                className="input-field text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-ink-500 dark:text-ink-300 mb-1">
                Diseñador
              </label>
              <input
                type="text"
                value={designer}
                onChange={(e) => setDesigner(e.target.value)}
                placeholder="Opcional"
                className="input-field text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-ink-500 dark:text-ink-300 mb-1">
                Licencia
              </label>
              <input
                type="text"
                value={license}
                onChange={(e) => setLicense(e.target.value)}
                placeholder="CC-BY, Uso personal..."
                className="input-field text-xs"
              />
            </div>
          </div>

          {/* Notes */}
          <div>
            <label className="block text-xs font-semibold text-ink-500 dark:text-ink-300 mb-1">
              Descripción / notas rápidas
            </label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Ideas de escala, colores, orientaciones recomendadas..."
              className="input-field text-xs resize-y"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-surface-200 dark:border-surface-700/70">
            <button type="button" onClick={onClose} className="btn-secondary">
              Cancelar
            </button>
            <button type="submit" disabled={saving} className="btn-primary">
              {saving ? 'Guardando...' : 'Crear proyecto'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
