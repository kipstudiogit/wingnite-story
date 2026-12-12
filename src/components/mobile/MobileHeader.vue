<!-- Copyright (C) 2026 Kettle Ignition Power Studio (K. I. P. Studio) -->
<!-- SPDX-License-Identifier: GPL-3.0-only -->
<script setup lang="ts">
import type { AppTab } from "../../types";
import { useI18n } from "../../i18n";

const {
  tab,
  projectTitle,
  currentTitle,
  currentWords,
  currentRevision,
  isSyncing,
  compact = false,
  focused,
  dirty,
  saveError,
} = defineProps<{
  tab: AppTab;
  projectTitle: string;
  currentTitle: string;
  currentWords: number;
  currentRevision: number;
  isSyncing: boolean;
  compact?: boolean;
  focused: boolean;
  dirty: boolean;
  saveError: boolean;
}>();

const emit = defineEmits<{
  (e: "openToc"): void;
  (e: "search"): void;
  (e: "exitFocus"): void;
  (e: "save"): void;
}>();

const { t } = useI18n();
</script>

<template>
  <header :class="['mobile-master-header', { compact }]">
    <button v-if="focused" class="mobile-action-icon-btn" :aria-label="t('mobile.exitFocus')" @click="emit('exitFocus')">
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M5 12h14M5 12l7-7M5 12l7 7"/></svg>
    </button>
    <button v-else class="mobile-action-icon-btn" :aria-label="t('nav.toc')" @click="emit('openToc')">
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
        <line x1="3" y1="6" x2="21" y2="6"/>
        <line x1="3" y1="12" x2="15" y2="12"/>
        <line x1="3" y1="18" x2="18" y2="18"/>
      </svg>
    </button>

    <div class="mobile-header-meta">
      <h2 class="mobile-title-text">
        {{ tab === "studio" || tab === "reader" ? currentTitle || t("common.untitled") : t(`nav.${tab}`) }}
      </h2>
      <span v-if="dirty || isSyncing || saveError" class="mobile-words-badge" role="status" :class="{ failed: saveError }">
        {{ saveError ? t("common.saveError") : isSyncing ? t("common.saving") : t("common.unsaved") }}
      </span>
      <span v-else-if="tab === 'studio'" class="mobile-words-badge">{{ currentWords }} {{ t("board.wordsShort") }} • r{{ currentRevision }}</span>
      <span v-else class="mobile-words-badge">{{ projectTitle }}</span>
    </div>

    <button
      v-if="compact || (tab !== 'studio' && !dirty && !saveError)"
      class="mobile-search-btn"
      :aria-label="t('common.search')"
      @click="emit('search')"
    >
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">
        <circle cx="10" cy="10" r="7"/><path d="m15 15 6 6"/>
      </svg>
    </button>
    <button
      v-else
      class="mobile-save-pill"
      :class="{ saving: isSyncing }"
      :aria-label="t('common.save')"
      :disabled="isSyncing"
      @mousedown.prevent
      @click="emit('save')"
    >
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
        <path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/>
        <polyline points="17 21 17 13 7 13 7 21"/>
        <polyline points="7 3 7 8 15 8"/>
      </svg>
    </button>
  </header>
</template>

<style scoped>
.mobile-master-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: max(8px, var(--safe-top)) max(14px, var(--safe-right)) 8px max(14px, var(--safe-left));
  background: var(--bg-surface);
  backdrop-filter: blur(28px);
  border-bottom: 1px solid var(--border);
  gap: 10px;
  flex-shrink: 0;
  z-index: 50;
}

.mobile-master-header.compact {
  padding-top: max(4px, var(--safe-top));
  padding-bottom: 4px;
}

.mobile-search-btn,
.mobile-action-icon-btn {
  background: var(--bg-card);
  border: 1px solid var(--border);
  color: var(--text-pure);
  width: 44px;
  height: 44px;
  border-radius: 12px;
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  flex-shrink: 0;
}

.mobile-header-meta {
  flex: 1;
  min-width: 0;
  text-align: center;
}

.mobile-title-text {
  font-size: 14px;
  font-weight: 800;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  color: var(--text-pure);
}

.mobile-words-badge {
  display: block;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  margin-top: 2px;
  font-size: 11px;
  font-family: var(--font-mono);
  color: var(--accent-cyan);
}

.mobile-words-badge.failed {
  color: var(--accent-red, #dc5353);
}

.mobile-save-pill {
  background: var(--accent-indigo);
  border: none;
  color: #fff;
  width: 44px;
  height: 44px;
  border-radius: 12px;
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  flex-shrink: 0;
}

.mobile-save-pill.saving {
  opacity: 0.6;
}
</style>