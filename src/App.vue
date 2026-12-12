<!-- Copyright (C) 2026 Kettle Ignition Power Studio (K. I. P. Studio) -->
<!-- SPDX-License-Identifier: GPL-3.0-only -->
<script setup lang="ts">
import { ref, computed, toRef, watch, onMounted, onUnmounted } from "vue";
import { invoke } from "@tauri-apps/api/core";
import { DEFAULT_BOOK_WORD_GOAL, THEME_META_COLORS } from "./constants/app";
import { useI18n } from "./i18n";
import { useProjects } from "./composables/useProjects";
import { useEnterpriseStory } from "./composables/useEnterpriseStory";
import { useSceneSave } from "./composables/useSceneSave";
import { forgetDraft } from "./composables/useDraftRecovery";
import { useSprint } from "./composables/useSprint";
import { useDevice } from "./composables/useDevice";
import { useAppUpdater } from "./composables/useAppUpdater";
import { useHaptics } from "./composables/useHaptics";
import { useLifecycle } from "./composables/useLifecycle";
import { useAppSettings } from "./composables/useAppSettings";
import { useStoryActions } from "./composables/useStoryActions";
import { useKeyboardShortcuts } from "./composables/useKeyboardShortcuts";
import { useConfirmDialog } from "./composables/useConfirmDialog";
import type {
  AppTab,
  EnterpriseStoryItem,
  ProjectItem,
  StudioViewMode,
} from "./types";

import SplashScreen from "./components/SplashScreen.vue";
import Navigation from "./components/Navigation.vue";
import ReaderView from "./components/ReaderView.vue";
import StudioView from "./components/StudioView.vue";
import BoardView from "./components/BoardView.vue";
import CodexView from "./components/CodexView.vue";
import GraphView from "./components/GraphView.vue";
import TimelineView from "./components/TimelineView.vue";
import SettingsView from "./components/SettingsView.vue";
import CommandPalette from "./components/CommandPalette.vue";
import ProjectModal from "./components/modals/ProjectModal.vue";
import ConfirmModal from "./components/modals/ConfirmModal.vue";

import WorkbenchSubtoolbar from "./components/layout/WorkbenchSubtoolbar.vue";
import SidebarToc from "./components/layout/SidebarToc.vue";
import SystemStatusbar from "./components/layout/SystemStatusbar.vue";
import AppNotifications from "./components/common/AppNotifications.vue";

import MobileHeader from "./components/mobile/MobileHeader.vue";
import MobileNavigation from "./components/mobile/MobileNavigation.vue";
import MobileTocSheet from "./components/mobile/MobileTocSheet.vue";
import MobileMenuSheet from "./components/mobile/MobileMenuSheet.vue";

const { t, locale } = useI18n();
const { requestConfirm } = useConfirmDialog();

const {
  projects,
  activeProjectId,
  loadSystemProjects,
  createProject,
  updateProject,
  deleteActiveProject,
  switchProject,
} = useProjects();

const {
  stories,
  editor,
  isSyncing,
  currentWords,
  totalSystemWords,
  registerExternalStory,
  loadSystemStories,
  selectEnterpriseStory,
  persistSpecificStory,
  deleteSystemStory,
  swapStoryPairNormalized,
  moveStoryToCategory,
  exportProjectWstory,
  importProjectWstory,
} = useEnterpriseStory();

const {
  activeId, currentTitle, currentCategory, currentContent, currentRevision,
  activeOperator, isDirty, syncError,
} = editor;
const { afterSave, saveNow, changing, suspend } = useSceneSave(editor, showToast);

const { settings } = useAppSettings();

const {
  sprintActive,
  sprintDelta,
  sprintFormattedTime,
  toggleSprint,
  cleanupSprint,
} = useSprint(
  () => currentWords.value,
  (wordsWritten) => {
    showToast(t("notifications.sprintFinished", { words: wordsWritten }), "success", 5000);
  }
);

const {
  isMobile,
  isKeyboardOpen,
  viewport,
  viewportStyle,
  shareOrExportFile,
  syncAndroidThemeColor,
} = useDevice();

const {
  isChecking: isCheckingUpdate,
  isInstalling: isInstallingUpdate,
  updateAvailable,
  updateInfo,
  checkForUpdates,
  installAndRestart,
  dismissUpdate,
} = useAppUpdater();

const { vibrateLight } = useHaptics();

const currentProjectTitle = () =>
  projects.value.find((p) => p.id === activeProjectId.value)?.title || t("projects.defaultTitle");

const {
  exportWstory,
  exportTxtBook,
  exportMarkdownBook,
  exportHtmlBook,
  importTxtFile,
  importWstoryFile,
} = useStoryActions(
  () => activeProjectId.value,
  currentProjectTitle,
  exportProjectWstory,
  importProjectWstory,
  shareOrExportFile
);

useLifecycle(suspend);

useKeyboardShortcuts({
  onSave: handleSave,
  onTogglePalette: () => (paletteOpen.value = !paletteOpen.value),
  onEscape: () => {
    paletteOpen.value = false;
    tocOpen.value = false;
    mobileMenuOpen.value = false;
    showProjectModal.value = false;
    writingFocus.value = false;
  },
});

const isBackendLoaded = ref(false);
const showSplash = ref(true);

const currentTab = ref<AppTab>("studio");
const currentTheme = toRef(() => settings.value.theme);
const studioMode = ref<StudioViewMode>("split");
const fontSize = toRef(() => settings.value.fontSize);
const writingFocus = ref(false);
const plotTwist = ref<string>("");
const tocOpen = ref<boolean>(false);
const paletteOpen = ref<boolean>(false);
const mobileMenuOpen = ref<boolean>(false);
const showProjectModal = ref<boolean>(false);
const editingProject = ref<ProjectItem | null>(null);
const exportNotification = ref<string | null>(null);
const notificationType = ref<"success" | "error">("success");
const wstoryFileInputRef = ref<HTMLInputElement | null>(null);
const txtFileInputRef = ref<HTMLInputElement | null>(null);

let toastTimer: number | null = null;

function showToast(msg: string, kind: "success" | "error" = "success", durationMs = 3000) {
  if (toastTimer) clearTimeout(toastTimer);
  exportNotification.value = msg;
  notificationType.value = kind;
  toastTimer = window.setTimeout(() => {
    exportNotification.value = null;
  }, durationMs);
}

const showMobileDock = computed(() => isMobile.value && !isKeyboardOpen.value && !writingFocus.value);
const lowKeyboard = computed(() => isMobile.value && isKeyboardOpen.value && viewport.value.height < 260);

watch([isMobile, currentTab], () => {
  writingFocus.value = false;
  mobileMenuOpen.value = false;
});

const targetBookGoal = computed(() => settings.value.bookWordGoal || DEFAULT_BOOK_WORD_GOAL);

const goalPercent = computed(() => {
  return Math.min(100, Math.round((totalSystemWords.value / targetBookGoal.value) * 100));
});

const actsList = computed(() => {
  const set = new Set<string>();
  for (const s of stories.value) {
    set.add(s.category);
  }
  return Array.from(set);
});

const activeStoryIndex = computed(() =>
  stories.value.findIndex((s) => s.id === activeId.value)
);

const hasPrevChapter = computed(() => activeStoryIndex.value > 0);
const hasNextChapter = computed(() =>
  activeStoryIndex.value >= 0 && activeStoryIndex.value < stories.value.length - 1
);

watch(currentTheme, (newTheme) => {
  syncAndroidThemeColor(THEME_META_COLORS[newTheme] || "#0e121c");
});

async function openBook(id: string) {
  const loaded = await loadSystemStories(id);
  if (!loaded) {
    showToast(t("common.loadError"), "error");
    return false;
  }
  switchProject(id);
  if (loaded.restored) {
    currentTab.value = "studio";
    showToast(t("common.draftRecovered"));
  }
  return true;
}

function selectProject(id: string) {
  if (id === editor.project.value) return;
  return afterSave(() => openBook(id));
}

async function initApplicationData() {
  await loadSystemProjects();
  await openBook(activeProjectId.value);
  isBackendLoaded.value = true;
  syncAndroidThemeColor(THEME_META_COLORS[currentTheme.value] || "#0e121c");
  checkForUpdates(true);
}

async function handleSave() {
  if (editor.project.value && !changing.value && await saveNow()) {
    showToast(t("notifications.sceneSaved"), "success", 2400);
  }
}

async function handleDeleteActiveScene() {
  if (!activeId.value) return;
  const confirmed = await requestConfirm({
    title: t("studio.deleteSceneConfirmTitle"),
    message: t("studio.deleteSceneConfirmMessage"),
    confirmLabel: t("common.delete"),
    danger: true,
  });
  if (confirmed) {
    await afterSave(() => deleteSystemStory(activeId.value));
  }
}

async function handleSaveCodexEntity(entity: EnterpriseStoryItem) {
  const saved = await persistSpecificStory(entity, activeProjectId.value);
  if (saved) {
    showToast(t("codex.dossier.canonSavedToast"), "success", 2500);
  } else if (syncError.value) {
    showToast(t("notifications.exportError", { error: syncError.value }), "error", 4000);
  }
}

function openCreateProjectModal() {
  editingProject.value = null;
  showProjectModal.value = true;
}

function openEditProjectModal(project: ProjectItem) {
  editingProject.value = project;
  showProjectModal.value = true;
}

async function handleProjectModalSubmit(payload: {
  id?: string;
  title: string;
  description: string;
}) {
  if (payload.id) {
    const updated = await updateProject(payload.id, payload.title, payload.description);
    if (updated) {
      showProjectModal.value = false;
      editingProject.value = null;
      showToast(t("projects.updatedToast"), "success", 2500);
    }
    return;
  }

  await afterSave(async () => {
    const saved = await createProject(payload.title, payload.description);
    if (saved) {
      showProjectModal.value = false;
      if (await openBook(saved.id)) showToast(t("projects.createdToast"), "success", 2500);
    }
  });
}

async function handleDeleteProject(id: string) {
  const confirmed = await requestConfirm({
    title: t("projects.deleteConfirmTitle"),
    message: t("projects.deleteConfirmMessage"),
    confirmLabel: t("common.delete"),
    danger: true,
  });
  if (!confirmed) return;
  await afterSave(async () => {
    if (id === activeProjectId.value) {
      const next = projects.value.find((item) => item.id !== id);
      if (!next || !(await openBook(next.id))) return;
    }
    if (await deleteActiveProject(id)) {
      forgetDraft(id);
      showToast(t("projects.deletedToast"), "success", 2500);
    }
  });
}

function runExport(exportBook: () => Promise<string>) {
  return afterSave(async () => {
    try {
      const status = await exportBook();
      showToast(status, "success", 4000);
    } catch (err) {
      showToast(t("notifications.exportError", { error: String(err) }), "error", 4000);
    }
  });
}

async function handleWstoryFileChange(e: Event) {
  const input = e.target as HTMLInputElement;
  const file = input.files?.[0];
  if (!file) return;
  try {
    await afterSave(async () => {
      const imported = await importWstoryFile(file);
      await loadSystemProjects();
      if (await openBook(imported.id)) {
        showToast(t("projects.importedToast", { title: imported.title }), "success", 4000);
      }
    });
  } catch (err) {
    showToast(t("notifications.importError", { error: String(err) }), "error", 4000);
  } finally {
    input.value = "";
  }
}

async function handleTxtFileChange(e: Event) {
  const input = e.target as HTMLInputElement;
  const file = input.files?.[0];
  if (!file) return;
  try {
    await afterSave(async () => {
      const imported = await importTxtFile(file);
      for (const story of imported) registerExternalStory(story);
      if (imported.length && !activeId.value) selectEnterpriseStory(imported[0]);
      showToast(t("notifications.importedChapters", { count: imported.length }), "success", 4000);
    });
  } catch (err) {
    showToast(t("notifications.importError", { error: String(err) }), "error", 4000);
  } finally {
    input.value = "";
  }
}

async function getTwist() {
  try {
    plotTwist.value = await invoke<string>("generate_twist", { locale: locale.value });
  } catch (err) {
    showToast(t("notifications.twistError", { error: String(err) }), "error", 3500);
  }
}

function insertTwistToActiveScene() {
  if (!plotTwist.value) return;
  currentContent.value += `\n\n> 💡 **${t("notifications.twistPrefix")}:** ${plotTwist.value}\n\n`;
  plotTwist.value = "";
  currentTab.value = "studio";
}

function openNewDraft(category?: string) {
  return afterSave(() => {
    editor.openDraft(category);
    currentTab.value = "studio";
    tocOpen.value = false;
  });
}

function handleSelectStory(story: EnterpriseStoryItem) {
  if (!story || story.projectId !== activeProjectId.value) return;
  return afterSave(() => {
    if (!story.id) {
      editor.openDraft(story.category, story.title, story.content);
    } else if (!selectEnterpriseStory(story)) {
      return;
    }
    tocOpen.value = false;
    paletteOpen.value = false;
    mobileMenuOpen.value = false;
    if (currentTab.value !== "reader") currentTab.value = "studio";
  });
}

function swapStories(a: string, b: string) {
  return afterSave(() => swapStoryPairNormalized(a, b));
}

function moveStory(id: string, category: string) {
  return afterSave(() => moveStoryToCategory(id, category));
}

function handleSelectStoryById(id: string) {
  const match = stories.value.find((s) => s.id === id);
  if (match) {
    handleSelectStory(match);
  }
}

function handleSelectEntityByTitle(title: string) {
  const match = stories.value.find(
    (s) => s.title.trim().toLowerCase() === title.trim().toLowerCase()
  );
  if (match) {
    handleSelectStory(match);
  } else {
    paletteOpen.value = true;
  }
}

onMounted(() => {
  initApplicationData();
});

onUnmounted(() => {
  cleanupSprint();
  if (toastTimer) clearTimeout(toastTimer);
});
</script>

<template>
  <div :style="viewportStyle" :class="['studio-app-shell', `theme-${currentTheme}`, { 'mobile-platform': isMobile, 'keyboard-active': isKeyboardOpen, 'low-keyboard': lowKeyboard }]">
    <div v-if="!isMobile" class="cyber-grid-overlay"></div>

    <input ref="wstoryFileInputRef" type="file" accept=".wstory,.json" style="display: none" @change="handleWstoryFileChange" />
    <input ref="txtFileInputRef" type="file" accept=".txt,.md" style="display: none" @change="handleTxtFileChange" />

    <transition name="splash-dissolve">
      <SplashScreen v-if="showSplash" :is-ready="isBackendLoaded" @finish="showSplash = false" />
    </transition>

    <AppNotifications
      :export-notification="exportNotification"
      :notification-type="notificationType"
      :plot-twist="plotTwist"
      :update-available="updateAvailable"
      :update-info="updateInfo"
      :is-installing-update="isInstallingUpdate"
      @close-toast="exportNotification = null"
      @insert-twist="insertTwistToActiveScene"
      @dismiss-twist="plotTwist = ''"
      @install-update="afterSave(installAndRestart)"
      @dismiss-update="dismissUpdate"
    />

    <CommandPalette
      v-if="paletteOpen"
      :stories="stories"
      :project-id="activeProjectId"
      @select="handleSelectStory"
      @close="paletteOpen = false"
    />
    <ProjectModal
      :is-open="showProjectModal"
      :editing-project="editingProject"
      @close="showProjectModal = false; editingProject = null"
      @submit="handleProjectModalSubmit"
    />
    <ConfirmModal />

    <SidebarToc
      v-if="!isMobile"
      :is-open="tocOpen"
      :stories="stories"
      :active-id="activeId"
      :goal-percent="goalPercent"
      :total-system-words="totalSystemWords"
      :target-book-goal="targetBookGoal"
      @close="tocOpen = false"
      @select-story="handleSelectStory"
      @new-draft="openNewDraft()"
      @swap="swapStories"
      @export-wstory="runExport(exportWstory)"
      @import-wstory="wstoryFileInputRef?.click()"
      @export-txt="runExport(exportTxtBook)"
      @import-txt="txtFileInputRef?.click()"
      @export-html="runExport(exportHtmlBook)"
      @export-md="runExport(exportMarkdownBook)"
    />

    <MobileHeader
      v-if="isMobile"
      v-show="!lowKeyboard"
      :tab="currentTab"
      :project-title="currentProjectTitle()"
      :focused="writingFocus"
      @search="paletteOpen = true"
      @exit-focus="writingFocus = false"
      :current-title="currentTitle"
      :current-words="currentWords"
      :current-revision="currentRevision"
      :is-syncing="isSyncing"
      :compact="isKeyboardOpen"
      :dirty="isDirty"
      :save-error="!!syncError"
      @open-toc="vibrateLight(); tocOpen = true"
      @save="handleSave"
    />

    <Navigation
      v-else
      v-model:current-tab="currentTab"
      :sprint-active="sprintActive"
      :sprint-formatted-time="sprintFormattedTime"
      :sprint-delta="sprintDelta"
      :is-syncing="isSyncing"
      :projects="projects"
      :active-project-id="activeProjectId"
      :update-available="updateAvailable"
      @toggle-toc="tocOpen = !tocOpen"
      @open-palette="paletteOpen = true"
      @toggle-sprint="toggleSprint"
      @save="handleSave"
      @select-project="selectProject"
      @create-project="openCreateProjectModal"
      @edit-project="openEditProjectModal"
      @delete-project="handleDeleteProject"
      @export-wstory="runExport(exportWstory)"
      @import-wstory="wstoryFileInputRef?.click()"
      @check-update="checkForUpdates(false)"
    />

    <WorkbenchSubtoolbar
      v-if="!isMobile && currentTab !== 'settings'"
      v-model:studio-mode="studioMode"
      v-model:current-theme="settings.theme"
      v-model:font-size="settings.fontSize"
      :current-tab="currentTab"
      @export-wstory="runExport(exportWstory)"
      @export-txt="runExport(exportTxtBook)"
      @export-html="runExport(exportHtmlBook)"
      @export-md="runExport(exportMarkdownBook)"
      @get-twist="getTwist"
    />

    <main class="workbench-main-stage" :inert="changing || !editor.project.value">
      <ReaderView
        v-if="currentTab === 'reader'"
        v-model:atmosphere="settings.readerAtmosphere"
        :mobile="isMobile"
        :story-id="activeId"
        :project-id="activeProjectId"
        :title="currentTitle"
        :category="currentCategory"
        :content="currentContent"
        :font-size="fontSize"
        :has-prev="hasPrevChapter"
        :has-next="hasNextChapter"
        @prev="handleSelectStory(stories[activeStoryIndex - 1])"
        @next="handleSelectStory(stories[activeStoryIndex + 1])"
        @edit="currentTab = 'studio'"
        @select-entity-by-title="handleSelectEntityByTitle"
      />

      <StudioView
        v-else-if="currentTab === 'studio'"
        v-model:title="currentTitle"
        v-model:category="currentCategory"
        v-model:content="currentContent"
        v-model:revision="currentRevision"
        :project-id="activeProjectId"
        :studio-mode="studioMode"
        :font-size="fontSize"
        :has-active="!!activeId"
        v-model:writing-focus="writingFocus"
        :mobile="isMobile"
        :is-syncing="isSyncing"
        :compact-keyboard-mode="isMobile && isKeyboardOpen"
        :operator="activeOperator"
        :story-id="activeId"
        @save="handleSave"
        @delete="handleDeleteActiveScene"
        @select-story-by-id="handleSelectStoryById"
        @select-entity-by-title="handleSelectEntityByTitle"
        @entity-created="registerExternalStory"
        @notify="(msg, kind) => showToast(msg, kind, 3500)"
      />

      <BoardView
        v-else-if="currentTab === 'board'"
        :acts-list="actsList"
        :stories="stories"
        @select="handleSelectStory"
        @create="openNewDraft"
        @swap="swapStories"
        @move-category="moveStory"
      />

      <CodexView
        v-else-if="currentTab === 'codex'"
        :project-id="activeProjectId"
        :stories="stories"
        :operator="activeOperator"
        @select="handleSelectStory"
        @save-entity="(entity) => afterSave(() => handleSaveCodexEntity(entity))"
        @notify="(msg, kind) => showToast(msg, kind, 2500)"
      />

      <TimelineView
        v-else-if="currentTab === 'timeline'"
        :project-id="activeProjectId"
        :stories="stories"
        :operator="activeOperator"
        @select-story="handleSelectStory"
      />

      <GraphView
        v-else-if="currentTab === 'graph'"
        :project-id="activeProjectId"
        :stories="stories"
        :operator="activeOperator"
        @select="handleSelectStory"
        @notify="(msg, kind) => showToast(msg, kind, 2500)"
      />

      <SettingsView
        v-else-if="currentTab === 'settings'"
        @notification="(msg, kind) => showToast(msg, kind, 3000)"
      />
    </main>

    <MobileNavigation
      v-if="showMobileDock"
      v-model:current-tab="currentTab"
      :sprint-active="sprintActive"
      :sprint-formatted-time="sprintFormattedTime"
      @open-menu="mobileMenuOpen = true"
      @toggle-sprint="toggleSprint"
    />

    <SystemStatusbar
      v-if="!isMobile"
      :is-syncing="isSyncing"
      :current-words="currentWords"
      :total-system-words="totalSystemWords"
      :current-revision="currentRevision"
      :sync-error="syncError"
      :dirty="isDirty"
    />

    <MobileTocSheet
      :is-open="isMobile && tocOpen"
      :stories="stories"
      :active-id="activeId"
      :goal-percent="goalPercent"
      :total-system-words="totalSystemWords"
      :target-book-goal="targetBookGoal"
      @close="tocOpen = false"
      @select-story="handleSelectStory"
      @new-draft="openNewDraft()"
      @swap="swapStories"
    />

    <MobileMenuSheet
      :is-open="isMobile && mobileMenuOpen"
      :projects="projects"
      :active-project-id="activeProjectId"
      :current-theme="currentTheme"
      :is-checking-update="isCheckingUpdate"
      @close="mobileMenuOpen = false"
      @switch-project="(id) => { selectProject(id); mobileMenuOpen = false }"
      @new-project="openCreateProjectModal(); mobileMenuOpen = false"
      @edit-project="(book) => { openEditProjectModal(book); mobileMenuOpen = false }"
      @export-wstory="runExport(exportWstory)"
      @import-wstory="wstoryFileInputRef?.click()"
      @export-txt="runExport(exportTxtBook)"
      @import-txt="txtFileInputRef?.click()"
      @check-update="checkForUpdates(false)"
      @select-tab="(tab) => { currentTab = tab; mobileMenuOpen = false }"
      @open-search="paletteOpen = true; mobileMenuOpen = false"
      @get-twist="getTwist"
      @set-theme="(th) => (settings.theme = th)"
      @export-html="runExport(exportHtmlBook)"
      @export-md="runExport(exportMarkdownBook)"
    />
  </div>
</template>

<style scoped>
.studio-app-shell {
  display: flex;
  flex-direction: column;
  height: 100vh;
  height: 100dvh;
  width: 100vw;
  background: var(--bg-deep);
  color: var(--text-main);
  overflow: hidden;
  position: relative;
}

.studio-app-shell.mobile-platform {
  position: fixed;
  top: var(--viewport-top, 0px);
  height: var(--viewport-height, 100%);
  width: 100%;
  contain: paint;
  user-select: none;
}

.splash-dissolve-leave-active {
  transition: opacity 0.35s cubic-bezier(0.16, 1, 0.3, 1), transform 0.35s cubic-bezier(0.16, 1, 0.3, 1);
}

.splash-dissolve-leave-to {
  opacity: 0;
  transform: scale(1.04);
}

.workbench-main-stage {
  flex: 1;
  display: flex;
  overflow: hidden;
  position: relative;
  min-height: 0;
}
</style>