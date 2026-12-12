<!-- Copyright (C) 2026 Kettle Ignition Power Studio (K. I. P. Studio) -->
<!-- SPDX-License-Identifier: GPL-3.0-only -->
<script setup lang="ts">
import { ref, watch } from "vue";
import { useI18n } from "../../i18n";

const { t } = useI18n();

const { isOpen, title } = defineProps<{
  isOpen: boolean;
  title: string;
}>();

const emit = defineEmits<{
  (e: "close"): void;
}>();

const touchStartY = ref(0);
const touchCurrentY = ref(0);
const sheetTranslateY = ref(0);
const isDragging = ref(false);

function resetDrag() {
  isDragging.value = false;
  sheetTranslateY.value = 0;
}

watch(() => isOpen, resetDrag);

function handleTouchStart(e: TouchEvent) {
  if (e.touches.length !== 1) return resetDrag();
  touchStartY.value = e.touches[0].clientY;
  touchCurrentY.value = touchStartY.value;
  isDragging.value = true;
}

function handleTouchMove(e: TouchEvent) {
  if (!isDragging.value) return;
  touchCurrentY.value = e.touches[0].clientY;
  const delta = touchCurrentY.value - touchStartY.value;
  sheetTranslateY.value = Math.max(0, delta);
}

function handleTouchEnd() {
  if (!isDragging.value) return;
  isDragging.value = false;
  if (sheetTranslateY.value > 120) {
    emit("close");
  }
  sheetTranslateY.value = 0;
}
</script>

<template>
  <div v-if="isOpen" class="bottom-sheet-backdrop" @click="emit('close')">
    <div
      class="bottom-sheet-surface"
      role="dialog"
      aria-modal="true"
      :aria-label="title"
      @keydown.esc.stop="emit('close')"
      :style="{ transform: sheetTranslateY > 0 ? `translateY(${sheetTranslateY}px)` : undefined }"
      @click.stop
    >
      <div
        class="sheet-drag-handle-bar"
        @touchstart="handleTouchStart"
        @touchmove="handleTouchMove"
        @touchend="handleTouchEnd"
        @touchcancel="resetDrag"
      >
        <span class="sheet-pill"></span>
      </div>

      <header
        class="sheet-header"
        @touchstart="handleTouchStart"
        @touchmove="handleTouchMove"
        @touchend="handleTouchEnd"
        @touchcancel="resetDrag"
      >
        <h3 class="sheet-title">{{ title }}</h3>
        <button class="sheet-close-btn" :aria-label="t('common.close')" @click="emit('close')">✕</button>
      </header>

      <div class="sheet-content-scroll">
        <slot></slot>
      </div>
    </div>
  </div>
</template>

<style scoped>
.bottom-sheet-backdrop {
  position: fixed;
  inset: 0;
  background: rgba(0, 0, 0, 0.72);
  backdrop-filter: blur(14px);
  z-index: 500;
  display: flex;
  flex-direction: column;
  justify-content: flex-end;
}

.bottom-sheet-surface {
  background: var(--bg-surface-solid);
  border-top: 1px solid var(--border-strong);
  border-radius: 24px 24px 0 0;
  max-height: calc(100% - var(--safe-top) - 6px);
  width: min(100%, 720px);
  margin-inline: auto;
  display: flex;
  flex-direction: column;
  box-shadow: 0 -12px 48px rgba(0, 0, 0, 0.55);
  padding-bottom: max(6px, var(--safe-bottom));
  animation: sheet-slide-up 0.28s cubic-bezier(0.16, 1, 0.3, 1);
  transition: transform 0.15s ease-out;
  overscroll-behavior: contain;
}

.sheet-drag-handle-bar, .sheet-header {
  touch-action: none;
  flex-shrink: 0;
}

.sheet-drag-handle-bar {
  display: flex;
  justify-content: center;
  padding: 12px 0 6px 0;
  cursor: grab;
}

.sheet-pill {
  width: 42px;
  height: 5px;
  border-radius: 999px;
  background: var(--border-strong);
}

.sheet-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 2px max(14px, var(--safe-right)) 6px max(14px, var(--safe-left));
  border-bottom: 1px solid var(--border);
  user-select: none;
}

.sheet-title {
  font-size: 16px;
  font-weight: 800;
  color: var(--text-pure);
}

.sheet-close-btn {
  background: var(--bg-card);
  border: 1px solid var(--border);
  color: var(--text-muted);
  width: 44px;
  height: 44px;
  border-radius: 50%;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 13px;
}

.sheet-content-scroll {
  overflow-y: auto;
  overscroll-behavior-y: contain;
  padding: 16px max(18px, var(--safe-right)) 16px max(18px, var(--safe-left));
  min-height: 0;
  flex: 1 1 auto;
  -webkit-overflow-scrolling: touch;
}

.keyboard-active .sheet-drag-handle-bar {
  display: none;
}

.keyboard-active .sheet-content-scroll {
  padding-block: 8px;
}

@keyframes sheet-slide-up {
  from {
    transform: translateY(100%);
  }
  to {
    transform: translateY(0);
  }
}
</style>