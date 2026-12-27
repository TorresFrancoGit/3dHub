import { useEffect, useState } from 'react';
import {
  Box,
  CheckSquare,
  Clipboard,
  ExternalLink,
  FileText,
  ImagePlus,
  Link2,
  Save,
  Trash2,
  X,
} from 'lucide-react';
import { db, deleteProjectCascade } from '../../db/database';
import { compressImageToDataUrl, formatShortDate } from '../../lib/format';
import { useToast } from '../../hooks/useToast';
import {
  MATERIALS,
  PRIORITIES,
  PROJECT_STATUSES,
  type FilamentSpool,
  type MaterialType,
  type PrinterProfile,
  type ProjectPriority,
  type ProjectStatus,
} from '../../types/models';
import type { ProjectEnriched } from './ProjectCard';
import { ProjectChecklistTab } from './ProjectChecklistTab';
import { ProjectFilesTab } from './ProjectFilesTab';
import { ProjectLinksTab } from './ProjectLinksTab';
import { ProjectPrintLogTab } from './ProjectPrintLogTab';

export type DrawerTab = 'overview' | 'bom' | 'files' | 'log';

interface ProjectDetailDrawerProps {
  item: ProjectEnriched;
  filaments: FilamentSpool[];
  printers: PrinterProfile[];
  initialTab?: DrawerTab;
  onClose: () => void;
}

export function ProjectDetailDrawer({
  item,
  filaments,
  printers,
  initialTab = 'overview',
  onClose,
}: ProjectDetailDrawerProps) {
  const { project, links, checklist, logs, files } = item;
  const [activeTab, setActiveTab] = useState<DrawerTab>(initialTab);

  const [title, setTitle] = useState(project.title);
  const [description, setDescription] = useState(project.description);
  const [status, setStatus] = useState<ProjectStatus>(project.status);
  const [priority, setPriority] = useState<ProjectPriority>(project.priority);
  const [materials, setMaterials] = useState<MaterialType[]>(project.materials);
  const [tagsText, setTagsText] = useState(project.tags.join(', '));
  const [designer, setDesigner] = useState(project.designer ?? '');
  const [license, setLicense] = useState(project.license ?? '');
  const [targetPrinterId, setTargetPrinterId] = useState(project.targetPrinterId ?? '');
  const [estimatedMinutes, setEstimatedMinutes] = useState(
    project.estimatedMinutes ? String(project.estimatedMinutes) : ''
  );
  const [estimatedGrams, setEstimatedGrams] = useState(
    project.estimatedGrams ? String(project.estimatedGrams) : ''
  );

  const { showToast } = useToast();

  // Sync local state if another project is selected
  useEffect(() => {
    setTitle(project.title);
    setDescription(project.description);
    setStatus(project.status);
    setPriority(project.priority);
    setMaterials(project.materials);
    setTagsText(project.tags.join(', '));
    setDesigner(project.designer ?? '');
    setLicense(project.license ?? '');
    setTargetPrinterId(project.targetPrinterId ?? '');
    setEstimatedMinutes(project.estimatedMinutes ? String(project.estimatedMinutes) : '');
    setEstimatedGrams(project.estimatedGrams ? String(project.estimatedGrams) : '');
  }, [project]);

  // Escape key closes drawer
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const isDirty =
    title !== project.title ||
    description !== project.description ||
    status !== project.status ||
    priority !== project.priority ||
    tagsText !== project.tags.join(', ') ||
    designer !== (project.designer ?? '') ||
    license !== (project.license ?? '') ||
    targetPrinterId !== (project.targetPrinterId ?? '') ||
    estimatedMinutes !== (project.estimatedMinutes ? String(project.estimatedMinutes) : '') ||
    estimatedGrams !== (project.estimatedGrams ? String(project.estimatedGrams) : '') ||
    materials.join(',') !== project.materials.join(',');

  // Ctrl+V paste cover image directly into open project drawer
  useEffect(() => {
    const onPaste = async (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      for (const clipItem of Array.from(items)) {
        if (clipItem.type.startsWith('image/')) {
          const blob = clipItem.getAsFile();
          if (!blob) continue;
          try {
            const dataUrl = await compressImageToDataUrl(blob);
            await db.projects.update(project.id, {
              coverDataUrl: dataUrl,
              updatedAt: new Date().toISOString(),
            });
            showToast('Portada actualizada con Ctrl+V.', 'success');
          } catch {
            showToast('No se pudo procesar la imagen pegada.', 'error');
          }
          break;
        }
      }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [project.id, showToast]);

  const handleSaveMetadata = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = title.trim();
    if (!cleanTitle) {
      showToast('El título no puede estar vacío.', 'warning');
      return;
    }
    const tags = tagsText
      .split(',')
      .map((t) => t.trim().replace(/^#/, ''))
      .filter(Boolean);

    await db.projects.update(project.id, {
      title: cleanTitle,
      description: description.trim(),
      status,
      priority,
      materials,
      tags,
      designer: designer.trim() || undefined,
      license: license.trim() || undefined,
      targetPrinterId: targetPrinterId || undefined,
      estimatedMinutes: estimatedMinutes ? Number(estimatedMinutes) : undefined,
      estimatedGrams: estimatedGrams ? Number(estimatedGrams) : undefined,
      updatedAt: new Date().toISOString(),
    });
    showToast('Cambios del proyecto guardados.', 'success');
  };

  const handleCoverUpload = async (file: File | undefined) => {
    if (!file) return;
    try {
      const dataUrl = await compressImageToDataUrl(file);
      await db.projects.update(project.id, {
        coverDataUrl: dataUrl,
        updatedAt: new Date().toISOString(),
      });
      showToast('Portada actualizada.', 'success');
    } catch {
      showToast('No se pudo subir la imagen.', 'error');
    }
  };

  const handleDeleteProject = async () => {
    if (!window.confirm(`¿Eliminar "${project.title}" junto con sus enlaces, BOM, archivos y bitácora?`)) {
      return;
    }
    await deleteProjectCascade(project.id);
    showToast('Proyecto eliminado.', 'info');
    onClose();
  };

  const toggleMaterial = (mat: MaterialType) => {
    setMaterials((prev) =>
      prev.includes(mat) ? prev.filter((m) => m !== mat) : [...prev, mat]
    );
  };

  const targetPrinter =
    printers.find((p) => p.id === (targetPrinterId || project.targetPrinterId)) ??
    printers.find((p) => p.isDefault);

  const tabs: {
    id: DrawerTab;
    label: string;
    count?: number;
    icon: React.ComponentType<{ className?: string }>;
  }[] = [
    { id: 'overview', label: 'Resumen y Enlaces', count: links.length, icon: Link2 },
    { id: 'bom', label: 'Piezas / BOM', count: checklist.length, icon: CheckSquare },
    { id: 'files', label: 'Archivos y 3D', count: files.length, icon: Box },
    { id: 'log', label: 'Bitácora', count: logs.length, icon: FileText },
  ];

  return (
    <div className="fixed inset-0 z-40 flex justify-end bg-black/60 backdrop-blur-xs">
      <div className="absolute inset-0" onClick={onClose} />

      <aside className="relative z-10 w-full max-w-2xl bg-white dark:bg-surface-900 border-l border-surface-200 dark:border-surface-700/80 h-full flex flex-col shadow-2xl">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 px-5 py-4 border-b border-surface-200 dark:border-surface-700/70">
          <div className="min-w-0">
            <h2 className="text-lg font-bold text-ink-900 dark:text-ink-50 truncate">
              {project.title}
            </h2>
            <p className="text-xs text-ink-400">
              Actualizado el {formatShortDate(project.updatedAt)}
              {project.designer ? ` · por ${project.designer}` : ''}
            </p>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            {targetPrinter?.webUrl && (
              <a
                href={targetPrinter.webUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="btn-secondary text-xs py-1 px-2.5 mr-1"
                title={`Abrir interfaz web de ${targetPrinter.name}`}
              >
                <ExternalLink className="h-3.5 w-3.5 text-brand-500" />
                <span className="hidden sm:inline">Panel impresora</span>
              </a>
            )}
            <button
              type="button"
              onClick={handleDeleteProject}
              className="btn-ghost p-2 hover:text-rose-400"
              title="Eliminar proyecto"
            >
              <Trash2 className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={onClose}
              className="btn-ghost p-2"
              aria-label="Cerrar ficha"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Tabs */}
        <div className="flex overflow-x-auto border-b border-surface-200 dark:border-surface-700/70 px-4 gap-1 shrink-0">
          {tabs.map((t) => {
            const Icon = t.icon;
            const active = activeTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTab(t.id)}
                className={`inline-flex items-center gap-1.5 border-b-2 px-3 py-2.5 text-xs font-semibold whitespace-nowrap transition cursor-pointer ${
                  active
                    ? 'border-brand-500 text-brand-500'
                    : 'border-transparent text-ink-500 dark:text-ink-400 hover:text-ink-900 dark:hover:text-ink-100'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {t.label}
                {t.count !== undefined && (
                  <span className="rounded-full bg-surface-100 dark:bg-surface-800 px-1.5 py-0.5 text-[10px]">
                    {t.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {activeTab === 'overview' && (
            <>
              {/* Cover + Ctrl+V */}
              <div className="flex flex-col sm:flex-row gap-4 items-start">
                <div className="relative h-36 w-full sm:w-52 shrink-0 rounded-xl overflow-hidden border border-surface-200 dark:border-surface-700 bg-surface-100 dark:bg-surface-950 flex items-center justify-center">
                  {project.coverDataUrl ? (
                    <img
                      src={project.coverDataUrl}
                      alt={project.title}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="text-center text-xs text-ink-400 p-3">
                      <ImagePlus className="h-6 w-6 mx-auto mb-1 opacity-60" />
                      Sin portada
                    </div>
                  )}
                </div>

                <div className="flex-1 space-y-2 text-xs">
                  <div className="flex flex-wrap gap-2">
                    <label className="btn-secondary text-xs py-1.5 cursor-pointer">
                      <ImagePlus className="h-3.5 w-3.5" />
                      Cambiar portada
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => handleCoverUpload(e.target.files?.[0])}
                      />
                    </label>
                    {project.coverDataUrl && (
                      <button
                        type="button"
                        onClick={() => db.projects.update(project.id, { coverDataUrl: undefined })}
                        className="btn-ghost text-xs py-1.5 text-rose-400"
                      >
                        Quitar
                      </button>
                    )}
                  </div>
                  <p className="text-[11px] text-ink-400 inline-flex items-center gap-1">
                    <Clipboard className="h-3 w-3 shrink-0" />
                    También puedes pegar una imagen con Ctrl+V o capturar una vista desde el Visor 3D.
                  </p>
                </div>
              </div>

              {/* Metadata Form */}
              <form onSubmit={handleSaveMetadata} className="space-y-3.5">
                <div>
                  <label className="block text-xs font-semibold text-ink-500 dark:text-ink-300 mb-1">
                    Título
                  </label>
                  <input
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    className="input-field text-sm"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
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

                <div>
                  <label className="block text-xs font-semibold text-ink-500 dark:text-ink-300 mb-1.5">
                    Materiales
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {MATERIALS.map((mat) => {
                      const active = materials.includes(mat);
                      return (
                        <button
                          key={mat}
                          type="button"
                          onClick={() => toggleMaterial(mat)}
                          className={`rounded-lg border px-2.5 py-1 text-xs font-medium cursor-pointer transition ${
                            active
                              ? 'border-brand-500 bg-brand-500/15 text-brand-600 dark:text-brand-300'
                              : 'border-surface-200 dark:border-surface-700 text-ink-500 dark:text-ink-400'
                          }`}
                        >
                          {mat}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  <div>
                    <label className="block text-xs font-semibold text-ink-500 dark:text-ink-300 mb-1">
                      Tiempo est. (min)
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={estimatedMinutes}
                      onChange={(e) => setEstimatedMinutes(e.target.value)}
                      placeholder="120"
                      className="input-field text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-ink-500 dark:text-ink-300 mb-1">
                      Gramos est. (g)
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={estimatedGrams}
                      onChange={(e) => setEstimatedGrams(e.target.value)}
                      placeholder="55"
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
                      className="input-field text-xs"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-ink-500 dark:text-ink-300 mb-1">
                    Etiquetas (separadas por comas)
                  </label>
                  <input
                    type="text"
                    value={tagsText}
                    onChange={(e) => setTagsText(e.target.value)}
                    className="input-field text-xs"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-ink-500 dark:text-ink-300 mb-1">
                    Notas del proyecto
                  </label>
                  <textarea
                    rows={3}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    className="input-field text-xs resize-y"
                  />
                </div>

                <div className="flex items-center justify-end gap-2">
                  {isDirty && (
                    <span className="text-[11px] font-medium text-amber-500">
                      Cambios sin guardar
                    </span>
                  )}
                  <button type="submit" className="btn-primary text-xs py-1.5">
                    <Save className="h-3.5 w-3.5" />
                    Guardar cambios
                  </button>
                </div>
              </form>

              <hr className="border-surface-200 dark:border-surface-700/70" />

              <ProjectLinksTab projectId={project.id} links={links} />
            </>
          )}

          {activeTab === 'bom' && (
            <ProjectChecklistTab projectId={project.id} items={checklist} />
          )}

          {activeTab === 'files' && (
            <ProjectFilesTab projectId={project.id} files={files} printer={targetPrinter} />
          )}

          {activeTab === 'log' && (
            <ProjectPrintLogTab
              projectId={project.id}
              logs={logs}
              filaments={filaments}
              printers={printers}
            />
          )}
        </div>
      </aside>
    </div>
  );
}
