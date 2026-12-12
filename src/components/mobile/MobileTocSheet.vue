<!-- Copyright (C) 2026 Kettle Ignition Power Studio (K. I. P. Studio) -->
<!-- SPDX-License-Identifier: GPL-3.0-only -->
<script setup lang="ts">
import { computed, ref, watch } from "vue";
import MobileDrawerSheet from "./MobileDrawerSheet.vue";
import type { EnterpriseStoryItem } from "../../types";
import { useI18n } from "../../i18n";

const {
  isOpen,
  stories,
  activeId,
  goalPercent,
  totalSystemWords,
  targetBookGoal,
} = defineProps<{
  isOpen: boolean;
  stories: EnterpriseStoryItem[];
  activeId: string;
  goalPercent: number;
  totalSystemWords: number;
  targetBookGoal: number;
}>();

const emit = defineEmits<{
  (e: "close"): void;
  (e: "selectStory", story: EnterpriseStoryItem): void;
  (e: "newDraft"): void;
  (e: "swap", idA: string, idB: string): void;
}>();

const { t, formatNumber } = useI18n();

const search = ref("");
const query = computed(() => search.value.trim().toLowerCase());
const chapters = computed(() => stories
  .map((item, idx) => ({ item, idx }))
  .filter(({ item }) => !query.value || item.title.toLowerCase().includes(query.value)
    || item.category.toLowerCase().includes(query.value)));

watch(() => isOpen, () => { search.value = ""; });

function moveUp(index: number) {
  if (index <= 0) return;
  emit("swap", stories[index].id, stories[index - 1].id);
}

function moveDown(index: number) {
  if (index >= stories.length - 1) return;
  emit("swap", stories[index].id, stories[index + 1].id);
}
</script>

<template>
  <MobileDrawerSheet
    :is-open="isOpen"
    :title="t('mobile.chaptersTitle')"
    @close="emit('close')"
  >
    <div class="mobile-toc-container">
      <input
        v-if="stories.length"
        v-model="search"
        type="search"
        class="chapter-search"
        :placeholder="t('mobile.searchScenes')"
        :aria-label="t('mobile.searchScenes')"
        enterkeyhint="search"
        @keydown.enter.prevent="($event.target as HTMLInputElement).blur()"
      />
      <div v-if="!query" class="mobile-toc-progress-card">
        <div class="meter-info">
          <span>{{ t("mobile.bookProgress") }}</span>
          <span>{{ goalPercent }}%</span>
        </div>
        <div class="meter-track">
          <div class="meter-fill" :style="{ width: `${goalPercent}%` }"></div>
        </div>
        <div class="meter-sub">
          {{ t("mobile.wordsOfGoal", { current: formatNumber(totalSystemWords), goal: formatNumber(targetBookGoal) }) }}
        </div>
      </div>

      <button v-if="!query" class="mobile-btn-create-draft" @click="emit('newDraft')">
        {{ t("mobile.createSceneBtn") }}
      </button>

      <p v-if="!chapters.length">{{ query ? t("palette.empty") : t("toc.empty") }}</p>
      <div class="mobile-chapters-list">
        <div
          v-for="{ item, idx } in chapters"
          :key="item.id"
          :class="['mobile-chapter-card', { active: item.id === activeId }]"
        >
          <button class="select-scene" :aria-current="item.id === activeId" @click="emit('selectStory', item)">
            <span class="mobile-idx">{{ String(idx + 1).padStart(2, "0") }}</span>
            <span class="mobile-chap-details">
              <strong>{{ item.title || t("common.untitled") }}</strong>
              <span>{{ item.category }} • r{{ item.revision }}</span>
            </span>
          </button>
          <div v-if="!query" class="reorder-controls-mobile">
            <button class="btn-reorder-touch" :aria-label="t('toc.moveUp')" :disabled="idx === 0" @click="moveUp(idx)">▲</button>
            <button class="btn-reorder-touch" :aria-label="t('toc.moveDown')" :disabled="idx === stories.length - 1" @click="moveDown(idx)">▼</button>
          </div>
        </div>
      </div>
    </div>
  </MobileDrawerSheet>
</template>

<style scoped>
.chapter-search {
  position: sticky;
  top: 0;
  min-width: 0;
  width: 100%;
  min-height: 46px;
  background: var(--bg-input);
  border: 1px solid var(--border);
  border-radius: 12px;
  padding-inline: 12px;
  color: var(--text-pure);
  font-size: 16px;
}

.select-scene {
  background: none;
  border: none;
  text-align: start;
  flex: 1;
  align-self: stretch;
  min-width: 0;
  min-height: 48px;
  display: flex;
  align-items: center;
  gap: 8px;
}

.keyboard-active .mobile-toc-progress-card,
.keyboard-active .mobile-btn-create-draft {
  display: none;
}

.mobile-toc-container {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.mobile-toc-progress-card {
  background: var(--bg-card);
  border: 1px solid var(--border);
  border-radius: 14px;
  padding: 14px;
}

.meter-info {
  display: flex;
  justify-content: space-between;
  font-size: 11px;
  font-weight: 600;
  color: var(--text-muted);
}

.meter-track {
  height: 5px;
  background: var(--border-subtle);
  border-radius: 999px;
  margin: 6px 0;
  overflow: hidden;
}

.meter-fill {
  height: 100%;
  background: var(--accent-indigo);
  border-radius: 999px;
}

.meter-sub {
  font-size: 10px;
  color: var(--text-dim);
}

.mobile-btn-create-draft {
  background: var(--accent-indigo);
  border: none;
  color: #fff;
  border-radius: 12px;
  min-height: 44px;
  padding: 12px;
  font-weight: 800;
  font-size: 13px;
  cursor: pointer;
}

.mobile-chapters-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.mobile-chapter-card {
  display: flex;
  align-items: center;
  gap: 10px;
  background: var(--bg-card);
  border: 1px solid var(--border);
  border-radius: 12px;
  padding: 6px 8px;
  cursor: pointer;
}

.mobile-chapter-card.active {
  border-color: var(--accent-indigo);
  background: var(--bg-card-hover);
}

.mobile-idx {
  font-family: var(--font-mono);
  font-size: 12px;
  color: var(--accent-cyan);
}

.mobile-chap-details {
  flex: 1;
  min-width: 0;
}

.mobile-chap-details strong {
  display: block;
  font-size: 13px;
  font-weight: 700;
  color: var(--text-pure);
  overflow-wrap: anywhere;
}

.mobile-chap-details span {
  overflow-wrap: anywhere;
  font-size: 12px;
  color: var(--text-muted);
}

.reorder-controls-mobile {
  display: flex;
  gap: 4px;
}

.btn-reorder-touch {
  background: var(--bg-input);
  border: 1px solid var(--border);
  color: var(--text-muted);
  width: 44px;
  height: 44px;
  border-radius: 6px;
  font-size: 10px;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
}

.btn-reorder-touch:disabled {
  opacity: 0.25;
}
</style>