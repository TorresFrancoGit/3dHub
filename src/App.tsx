import { useEffect, useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { BarChart3, Calculator, Disc3, Printer } from 'lucide-react';
import { db, ensureSeeded, requestPersistentStorage } from './db/database';
import { useTheme } from './hooks/useTheme';
import { ToastProvider, useToast } from './hooks/useToast';
import { MobileNav } from './components/layout/MobileNav';
import { Sidebar, type NavSection } from './components/layout/Sidebar';
import { ToastContainer } from './components/layout/ToastContainer';
import { TopBar } from './components/layout/TopBar';
import { MultiPortalSearch } from './components/hub/MultiPortalSearch';
import { ShortcutsPanel } from './components/hub/ShortcutsPanel';
import { KanbanBoard } from './components/projects/KanbanBoard';
import type { ProjectEnriched } from './components/projects/ProjectCard';
import { ProjectDetailDrawer, type DrawerTab } from './components/projects/ProjectDetailDrawer';
import { ProjectFiltersBar, type ProjectFilters } from './components/projects/ProjectFiltersBar';
import { ProjectGallery } from './components/projects/ProjectGallery';
import { QuickCreateModal, type QuickCreateInitialData } from './components/projects/QuickCreateModal';
import { BackupModal } from './components/settings/BackupModal';
import { CostCalculator } from './components/workshop/CostCalculator';
import { FilamentInventory } from './components/workshop/FilamentInventory';
import { PrinterProfiles } from './components/workshop/PrinterProfiles';
import { WorkshopStats } from './components/workshop/WorkshopStats';
import { TutorialView } from './components/tutorial/TutorialView';
import { HomeView } from './components/home/HomeView';
import type { ProjectStatus } from './types/models';

type WorkshopTab = 'calculator' | 'filaments' | 'printers' | 'stats';

function AppShell() {
  const { theme, toggleTheme } = useTheme();
  const { showToast } = useToast();

  const [ready, setReady] = useState(false);
  const [activeSection, setActiveSection] = useState<NavSection>('home');
  const [viewMode, setViewMode] = useState<'kanban' | 'gallery'>('kanban');
  const [workshopTab, setWorkshopTab] = useState<WorkshopTab>('calculator');
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(null);
  const [drawerInitialTab, setDrawerInitialTab] = useState<DrawerTab>('overview');
  const [createModalInitial, setCreateModalInitial] = useState<QuickCreateInitialData | null>(null);
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [backupModalOpen, setBackupModalOpen] = useState(false);

  const [filters, setFilters] = useState<ProjectFilters>({
    query: '',
    status: 'all',
    material: 'all',
    priority: 'all',
    platform: 'all',
    tag: 'all',
    showPaused: false,
  });

  useEffect(() => {
    let active = true;
    ensureSeeded()
      .then(() => requestPersistentStorage())
      .finally(() => {
        if (active) setReady(true);
      });
    return () => {
      active = false;
    };
  }, []);

  // Support 1-click capture from the 3DHub Chrome Web Clipper extension via URL query params
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const captureUrl = params.get('captureUrl');
    const captureTitle = params.get('captureTitle');
    if (captureUrl || captureTitle) {
      setActiveSection('projects');
      setCreateModalInitial({
        url: captureUrl ?? undefined,
        title: captureTitle ?? undefined,
        designer: params.get('captureDesigner') ?? undefined,
        license: params.get('captureLicense') ?? undefined,
        notes: params.get('captureNotes') ?? undefined,
        status: 'idea',
      });
      setCreateModalOpen(true);
      window.history.replaceState({}, '', window.location.pathname);
    }
  }, []);

  const projects = useLiveQuery(() => db.projects.orderBy('updatedAt').reverse().toArray(), []) ?? [];
  const links = useLiveQuery(() => db.projectLinks.toArray(), []) ?? [];
  const checklist = useLiveQuery(() => db.checklistItems.toArray(), []) ?? [];
  const logs = useLiveQuery(() => db.printLogs.toArray(), []) ?? [];
  const files = useLiveQuery(() => db.modelFiles.toArray(), []) ?? [];
  const shortcuts = useLiveQuery(() => db.shortcuts.orderBy('order').toArray(), []) ?? [];
  const filaments = useLiveQuery(() => db.filaments.toArray(), []) ?? [];
  const printers = useLiveQuery(() => db.printers.toArray(), []) ?? [];

  const enrichedProjects = useMemo<ProjectEnriched[]>(() => {
    const linksByProj = new Map<string, typeof links>();
    for (const l of links) {
      const arr = linksByProj.get(l.projectId) ?? [];
      arr.push(l);
      linksByProj.set(l.projectId, arr);
    }
    const checkByProj = new Map<string, typeof checklist>();
    for (const c of checklist) {
      const arr = checkByProj.get(c.projectId) ?? [];
      arr.push(c);
      checkByProj.set(c.projectId, arr);
    }
    const logsByProj = new Map<string, typeof logs>();
    for (const lg of logs) {
      const arr = logsByProj.get(lg.projectId) ?? [];
      arr.push(lg);
      logsByProj.set(lg.projectId, arr);
    }
    const filesByProj = new Map<string, typeof files>();
    for (const f of files) {
      const arr = filesByProj.get(f.projectId) ?? [];
      arr.push(f);
      filesByProj.set(f.projectId, arr);
    }

    return projects.map((project) => ({
      project,
      links: linksByProj.get(project.id) ?? [],
      checklist: checkByProj.get(project.id) ?? [],
      logs: logsByProj.get(project.id) ?? [],
      files: filesByProj.get(project.id) ?? [],
    }));
  }, [projects, links, checklist, logs, files]);

  const allTags = useMemo(() => {
    const set = new Set<string>();
    for (const p of projects) {
      for (const t of p.tags) set.add(t);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [projects]);

  const filteredProjects = useMemo(() => {
    const q = filters.query.trim().toLowerCase();
    return enrichedProjects.filter((item) => {
      const p = item.project;
      if (!filters.showPaused && p.status === 'paused' && filters.status !== 'paused') {
        return false;
      }
      if (filters.status !== 'all' && p.status !== filters.status) return false;
      if (filters.material !== 'all' && !p.materials.includes(filters.material)) return false;
      if (filters.priority !== 'all' && p.priority !== filters.priority) return false;
      if (filters.tag !== 'all' && !p.tags.includes(filters.tag)) return false;
      if (filters.platform !== 'all' && !item.links.some((l) => l.platform === filters.platform)) {
        return false;
      }
      if (q) {
        const haystack = [
          p.title,
          p.description,
          p.designer ?? '',
          p.tags.join(' '),
          p.materials.join(' '),
          item.links.map((l) => `${l.title} ${l.url}`).join(' '),
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [enrichedProjects, filters]);

  const selectedProject = useMemo(
    () => enrichedProjects.find((it) => it.project.id === selectedProjectId) ?? null,
    [enrichedProjects, selectedProjectId]
  );

  const handleSelectProject = (projectId: string) => {
    setDrawerInitialTab('overview');
    setSelectedProjectId(projectId);
  };

  const openQuickCreate = (initial: QuickCreateInitialData | null = null) => {
    setCreateModalInitial(initial);
    setCreateModalOpen(true);
  };

  const handleStatusChange = async (projectId: string, nextStatus: ProjectStatus) => {
    await db.projects.update(projectId, {
      status: nextStatus,
      updatedAt: new Date().toISOString(),
    });
    showToast('Estado del proyecto actualizado.', 'info');
  };

  const counts = {
    projects: projects.length,
    printing: projects.filter((p) => p.status === 'printing').length,
    shortcuts: shortcuts.length,
    filaments: filaments.length,
  };

  const workshopTabs: {
    id: WorkshopTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }[] = [
    { id: 'calculator', label: 'Calculadora de costos', icon: Calculator },
    { id: 'filaments', label: 'Filamentos', icon: Disc3 },
    { id: 'printers', label: 'Impresoras', icon: Printer },
    { id: 'stats', label: 'Estadísticas', icon: BarChart3 },
  ];

  return (
    <div className="min-h-screen flex bg-surface-50 dark:bg-surface-950 text-ink-900 dark:text-ink-100">
      <Sidebar
        activeSection={activeSection}
        onChangeSection={setActiveSection}
        onNewProject={() => openQuickCreate(null)}
        onOpenBackup={() => setBackupModalOpen(true)}
        theme={theme}
        onToggleTheme={toggleTheme}
        counts={counts}
      />

      <div className="flex-1 flex flex-col min-w-0">
        <TopBar
          activeSection={activeSection}
          onChangeSection={setActiveSection}
          onNewProject={() => openQuickCreate(null)}
          onOpenBackup={() => setBackupModalOpen(true)}
          theme={theme}
          onToggleTheme={toggleTheme}
        />

        <main className="flex-1 px-4 sm:px-6 py-5 pb-24 lg:pb-8 max-w-[1600px] w-full mx-auto space-y-6">
          {!ready ? (
            <div className="py-20 text-center text-sm text-ink-400">
              Inicializando biblioteca local de 3DHub...
            </div>
          ) : activeSection === 'home' ? (
            <HomeView
              counts={counts}
              onNavigate={setActiveSection}
              onNewProject={() => openQuickCreate(null)}
            />
          ) : activeSection === 'hub' ? (
            <>
              <MultiPortalSearch
                shortcuts={shortcuts}
                onQuickCaptureUrl={(url) => openQuickCreate({ url, status: 'idea' })}
              />
              <ShortcutsPanel shortcuts={shortcuts} />
            </>
          ) : activeSection === 'projects' ? (
            <>
              <ProjectFiltersBar
                viewMode={viewMode}
                onViewModeChange={setViewMode}
                filters={filters}
                onFiltersChange={setFilters}
                allTags={allTags}
                totalCount={projects.length}
                visibleCount={filteredProjects.length}
              />

              {viewMode === 'kanban' ? (
                <KanbanBoard
                  items={filteredProjects}
                  showPaused={filters.showPaused}
                  onSelectProject={handleSelectProject}
                  onStatusChange={handleStatusChange}
                  onCreateInStatus={(status) => openQuickCreate({ status })}
                />
              ) : (
                <ProjectGallery
                  items={filteredProjects}
                  onSelectProject={handleSelectProject}
                  onStatusChange={handleStatusChange}
                  onNewProject={() => openQuickCreate(null)}
                />
              )}
            </>
          ) : activeSection === 'workshop' ? (
            <div className="space-y-5">
              <div className="flex flex-wrap gap-2">
                {workshopTabs.map((t) => {
                  const Icon = t.icon;
                  const active = workshopTab === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setWorkshopTab(t.id)}
                      className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-semibold transition cursor-pointer ${
                        active
                          ? 'bg-brand-500 text-white shadow-xs'
                          : 'bg-white dark:bg-surface-900 border border-surface-200 dark:border-surface-700 text-ink-600 dark:text-ink-300 hover:border-brand-500/40'
                      }`}
                    >
                      <Icon className="h-4 w-4" />
                      {t.label}
                    </button>
                  );
                })}
              </div>

              {workshopTab === 'calculator' && (
                <CostCalculator filaments={filaments} printers={printers} />
              )}
              {workshopTab === 'filaments' && <FilamentInventory filaments={filaments} />}
              {workshopTab === 'printers' && <PrinterProfiles printers={printers} />}
              {workshopTab === 'stats' && (
                <WorkshopStats projects={projects} logs={logs} filaments={filaments} />
              )}
            </div>
          ) : (
            <TutorialView
              onNavigate={setActiveSection}
              onNewProject={() => openQuickCreate(null)}
              onOpenBackup={() => setBackupModalOpen(true)}
            />
          )}
        </main>
      </div>

      <MobileNav
        activeSection={activeSection}
        onChangeSection={setActiveSection}
        onNewProject={() => openQuickCreate(null)}
      />

      {createModalOpen && (
        <QuickCreateModal
          initial={createModalInitial}
          printers={printers}
          onClose={() => setCreateModalOpen(false)}
          onCreated={(id, options) => {
            setActiveSection('projects');
            setDrawerInitialTab(options?.hasFiles ? 'files' : 'overview');
            setSelectedProjectId(id);
          }}
        />
      )}

      {selectedProject && (
        <ProjectDetailDrawer
          key={selectedProject.project.id}
          item={selectedProject}
          filaments={filaments}
          printers={printers}
          initialTab={drawerInitialTab}
          onClose={() => setSelectedProjectId(null)}
        />
      )}

      {backupModalOpen && <BackupModal onClose={() => setBackupModalOpen(false)} />}

      <ToastContainer />
    </div>
  );
}

export default function App() {
  return (
    <ToastProvider>
      <AppShell />
    </ToastProvider>
  );
}
