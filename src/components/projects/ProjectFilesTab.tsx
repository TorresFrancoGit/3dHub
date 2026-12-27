import { lazy, Suspense, useState } from 'react';
import {
  Box,
  ChevronDown,
  Download,
  ExternalLink,
  Eye,
  FileCode2,
  FolderArchive,
  Info,
  Trash2,
  Upload,
} from 'lucide-react';
import { db } from '../../db/database';
import { triggerFileDownload } from '../../lib/backup';
import { formatBytes, formatDuration } from '../../lib/format';
import {
  MODEL_FILE_ACCEPT,
  WARN_MODEL_FILE_BYTES,
  buildModelFileRecord,
  detectModelFileFormat,
} from '../../lib/modelFiles';
import { useToast } from '../../hooks/useToast';
import type { ModelDimensions, ModelFile, PrinterProfile } from '../../types/models';

const ModelViewer3D = lazy(() =>
  import('../viewer/ModelViewer3D').then((m) => ({ default: m.ModelViewer3D }))
);

interface ProjectFilesTabProps {
  projectId: string;
  files: ModelFile[];
  printer?: PrinterProfile;
}

export function ProjectFilesTab({ projectId, files, printer }: ProjectFilesTabProps) {
  const [selectedFileId, setSelectedFileId] = useState<string | null>(
    files.find((f) => f.format === 'stl' || f.format === '3mf')?.id ?? null
  );
  const [dragActive, setDragActive] = useState(false);
  const [showCrealityTip, setShowCrealityTip] = useState(false);
  const { showToast } = useToast();

  const selectedFile = files.find((f) => f.id === selectedFileId) ?? null;

  const processFiles = async (fileList: FileList | File[]) => {
    const incoming = Array.from(fileList);
    if (incoming.length === 0) return;

    let addedCount = 0;
    let firstPreviewableId: string | null = null;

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

      const now = new Date().toISOString();
      const record = await buildModelFileRecord(projectId, file, format, now);
      await db.modelFiles.add(record);
      await db.projects.update(projectId, { updatedAt: now });

      if ((format === 'stl' || format === '3mf') && !firstPreviewableId) {
        firstPreviewableId = record.id;
      }
      addedCount++;
    }

    if (addedCount > 0) {
      showToast(
        `${addedCount} ${addedCount === 1 ? 'archivo guardado' : 'archivos guardados'} localmente.`,
        'success'
      );
      if (firstPreviewableId) {
        setSelectedFileId(firstPreviewableId);
      }
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragActive(false);
    if (e.dataTransfer.files?.length) {
      processFiles(e.dataTransfer.files);
    }
  };

  const handleDimensionsComputed = async (fileId: string, dims: ModelDimensions) => {
    await db.modelFiles.update(fileId, { dimensions: dims });
  };

  const handleCaptureCover = async (dataUrl: string) => {
    await db.projects.update(projectId, {
      coverDataUrl: dataUrl,
      updatedAt: new Date().toISOString(),
    });
    showToast('Portada del proyecto actualizada desde el visor 3D.', 'success');
  };

  const handleOpenInCrealityPrint = (file: ModelFile) => {
    triggerFileDownload(file.blob, file.name);
    showToast(
      `Descargando "${file.name}". Si activaste "Abrir siempre" con Creality Print, se abrirá al instante.`,
      'info'
    );
  };

  const handleDelete = async (file: ModelFile) => {
    await db.modelFiles.delete(file.id);
    if (selectedFileId === file.id) setSelectedFileId(null);
    showToast(`Archivo "${file.name}" eliminado.`, 'info');
  };

  return (
    <div className="space-y-4">
      {/* Dropzone */}
      <label
        onDragOver={(e) => {
          e.preventDefault();
          setDragActive(true);
        }}
        onDragLeave={() => setDragActive(false)}
        onDrop={handleDrop}
        className={`flex flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed p-5 text-center transition cursor-pointer ${
          dragActive
            ? 'border-brand-500 bg-brand-500/10'
            : 'border-surface-200 dark:border-surface-700 hover:border-brand-500/60 bg-surface-50/60 dark:bg-surface-950/60'
        }`}
      >
        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-500/15 text-brand-500">
          <Upload className="h-5 w-5" />
        </div>
        <div>
          <p className="text-sm font-semibold text-ink-900 dark:text-ink-100">
            Arrastra tus archivos <span className="text-brand-500">.stl</span>,{' '}
            <span className="text-brand-500">.3mf</span>,{' '}
            <span className="text-brand-500">.cxprj</span> o{' '}
            <span className="text-brand-500">.gcode</span>
          </p>
          <p className="text-xs text-ink-400 mt-0.5">
            Se guardan localmente en tu navegador (IndexedDB), con vista previa 3D para .stl / .3mf y enlace directo a Creality Print.
          </p>
        </div>
        <input
          type="file"
          multiple
          accept={MODEL_FILE_ACCEPT}
          className="hidden"
          onChange={(e) => {
            if (e.target.files) processFiles(e.target.files);
            e.target.value = '';
          }}
        />
      </label>

      {/* Collapsible Creality Print 2-step tip */}
      <div className="rounded-xl border border-sky-500/25 bg-sky-500/[0.06] overflow-hidden">
        <button
          type="button"
          onClick={() => setShowCrealityTip((v) => !v)}
          className="w-full flex items-center justify-between gap-2 px-3.5 py-2.5 text-left text-xs font-semibold text-sky-600 dark:text-sky-300 cursor-pointer"
        >
          <span className="inline-flex items-center gap-2">
            <Info className="h-3.5 w-3.5 shrink-0" />
            ¿Cómo abrir archivos directo en Creality Print en 1 clic?
          </span>
          <ChevronDown
            className={`h-3.5 w-3.5 shrink-0 transition-transform ${showCrealityTip ? 'rotate-180' : ''}`}
          />
        </button>
        {showCrealityTip && (
          <div className="px-3.5 pb-3 pt-1 text-xs text-ink-600 dark:text-ink-300 space-y-1.5 border-t border-sky-500/15">
            <p>
              <strong>1. En Windows:</strong> haz clic derecho en cualquier archivo <code>.stl</code>, <code>.3mf</code> o <code>.cxprj</code> → <em>Abrir con → Elegir otra aplicación → Creality Print → Siempre</em>.
            </p>
            <p>
              <strong>2. En Chrome / Edge:</strong> pulsa <em>“Abrir en Creality Print”</em> aquí abajo; en el menú de la descarga (arriba a la derecha) haz clic derecho sobre el archivo y activa <strong>“Abrir siempre archivos de este tipo”</strong>.
            </p>
            <p className="text-[11px] text-ink-400">
              A partir de ese momento, cada vez que pulses el botón, el archivo se abrirá automáticamente en Creality Print.
            </p>
          </div>
        )}
      </div>

      {/* Lazy 3D Viewer */}
      {selectedFile && (selectedFile.format === 'stl' || selectedFile.format === '3mf') && (
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-ink-700 dark:text-ink-200 truncate">
              Visor 3D: {selectedFile.name}
            </span>
            <button
              type="button"
              onClick={() => setSelectedFileId(null)}
              className="text-ink-400 hover:text-ink-200 cursor-pointer"
            >
              Ocultar visor
            </button>
          </div>
          <Suspense
            fallback={
              <div className="h-72 rounded-2xl border border-surface-700 bg-[#121621] flex items-center justify-center text-xs text-ink-300">
                Inicializando motor 3D...
              </div>
            }
          >
            <ModelViewer3D
              file={selectedFile}
              printer={printer}
              onDimensionsComputed={(dims) => handleDimensionsComputed(selectedFile.id, dims)}
              onCaptureCover={handleCaptureCover}
            />
          </Suspense>
        </div>
      )}

      {/* Attached files list */}
      {files.length === 0 ? (
        <p className="text-center text-xs text-ink-400 py-4">
          No hay archivos adjuntos todavía en este proyecto.
        </p>
      ) : (
        <div className="space-y-2">
          {files.map((file) => {
            const isSelected = selectedFile?.id === file.id;
            const is3d = file.format === 'stl' || file.format === '3mf';
            const isCxprj = file.format === 'cxprj';
            return (
              <div
                key={file.id}
                className={`rounded-xl border p-3 flex flex-col gap-2.5 transition ${
                  isSelected
                    ? 'border-brand-500 bg-brand-500/[0.06]'
                    : 'border-surface-200 dark:border-surface-700/70 bg-white dark:bg-surface-900'
                }`}
              >
                <div className="flex items-start gap-2.5 min-w-0">
                  <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-surface-100 dark:bg-surface-800 text-brand-500 shrink-0">
                    {is3d ? (
                      <Box className="h-4 w-4" />
                    ) : isCxprj ? (
                      <FolderArchive className="h-4 w-4 text-sky-500" />
                    ) : (
                      <FileCode2 className="h-4 w-4" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-semibold text-ink-900 dark:text-ink-50 truncate">
                      {file.name}
                    </div>
                    <div className="flex flex-wrap items-center gap-2 text-[11px] text-ink-400">
                      <span
                        className={`uppercase font-semibold ${
                          isCxprj ? 'text-sky-500' : 'text-brand-500'
                        }`}
                      >
                        {isCxprj ? 'Creality Print (.cxprj)' : file.format}
                      </span>
                      <span>{formatBytes(file.sizeBytes)}</span>
                      {file.dimensions && (
                        <span>
                          · {file.dimensions.x}×{file.dimensions.y}×{file.dimensions.z} mm
                        </span>
                      )}
                      {file.gcodeMeta?.slicer && <span>· {file.gcodeMeta.slicer}</span>}
                      {file.gcodeMeta?.estimatedTimeSec && (
                        <span>· {formatDuration(file.gcodeMeta.estimatedTimeSec / 60)}</span>
                      )}
                      {file.gcodeMeta?.filamentGrams && (
                        <span>· {file.gcodeMeta.filamentGrams} g</span>
                      )}
                      {file.gcodeMeta?.layerHeight && (
                        <span>· Capa {file.gcodeMeta.layerHeight}mm</span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-end gap-1.5 pt-2 border-t border-surface-100 dark:border-surface-800">
                  {is3d && (
                    <button
                      type="button"
                      onClick={() => setSelectedFileId(isSelected ? null : file.id)}
                      className="btn-secondary text-xs py-1 px-2.5"
                    >
                      <Eye className="h-3.5 w-3.5" />
                      {isSelected ? 'Ocultar 3D' : 'Ver 3D'}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => handleOpenInCrealityPrint(file)}
                    className="btn-primary text-xs py-1 px-2.5"
                    title="Descarga el archivo para abrirlo automáticamente en Creality Print"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    Abrir en Creality Print
                  </button>
                  <button
                    type="button"
                    onClick={() => triggerFileDownload(file.blob, file.name)}
                    className="btn-ghost p-1.5"
                    title="Descargar copia"
                  >
                    <Download className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(file)}
                    className="btn-ghost p-1.5 hover:text-rose-400"
                    title="Eliminar archivo"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
