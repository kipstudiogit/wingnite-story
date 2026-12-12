<!-- Copyright (C) 2026 Kettle Ignition Power Studio (K. I. P. Studio) -->
<!-- SPDX-License-Identifier: GPL-3.0-only -->
<script setup lang="ts">
import { ref } from "vue";
import { useI18n } from "../../i18n";
import type { StudioDrawerType } from "../../types";
import MobileDrawerSheet from "./MobileDrawerSheet.vue";
import MobileTextSize from "./MobileTextSize.vue";

const section = ref<HTMLInputElement | null>(null);
const title = defineModel<string>("title", { required: true });
const category = defineModel<string>("category", { required: true });
const { locked, hasActive, anomalies } = defineProps<{
  locked: boolean;
  hasActive: boolean;
  anomalies: number;
}>();
const emit = defineEmits<{
  close: [];
  inspect: [drawer: NonNullable<StudioDrawerType>];
  delete: [];
}>();
const { t } = useI18n();
</script>

<template>
  <MobileDrawerSheet :is-open="true" :title="t('mobile.scene')" @close="emit('close')">
    <div class="scene-fields">
      <label for="scene-title">{{ t("mobile.sceneTitle") }}</label>
      <input
        id="scene-title"
        v-model="title"
        :readonly="locked"
        :placeholder="t('studio.titlePlaceholder')"
        enterkeyhint="next"
        @keydown.enter.prevent="!$event.isComposing && section?.focus()"
      />
      <label for="scene-section">{{ t("studio.categoryPlaceholder") }}</label>
      <input
        id="scene-section"
        ref="section"
        v-model="category"
        :readonly="locked"
        :placeholder="t('studio.categoryPlaceholder')"
        enterkeyhint="done"
        @keydown.enter.prevent="!$event.isComposing && emit('close')"
      />
      <button class="done" @click="emit('close')">{{ t("mobile.done") }}</button>
      <MobileTextSize />
      <button @click="emit('inspect', 'analytics')">{{ t("studio.analyticsTooltip") }}</button>
      <button @click="emit('inspect', 'vault')">{{ t("studio.vaultTooltipBtn") }}</button>
      <button @click="emit('inspect', 'lore')">
        {{ t("studio.loreTooltip") }}
        <span v-if="anomalies"> · {{ anomalies }}</span>
      </button>
      <button v-if="hasActive && !locked" class="delete" @click="emit('delete')">
        {{ t("studio.deleteSceneTooltip") }}
      </button>
    </div>
  </MobileDrawerSheet>
</template>

<style scoped>
.scene-fields {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 10px;
}

label {
  color: var(--text-muted);
  font-size: 13px;
  font-weight: 600;
  margin-bottom: -4px;
}

input, button {
  min-width: 0;
  min-height: 46px;
  border-radius: 12px;
  padding: 10px 12px;
  border: 1px solid var(--border);
  background: var(--bg-card);
  color: var(--text-main);
  font-size: 14px;
  font-weight: 600;
}

input {
  font-size: 16px;
  background: var(--bg-input);
}

.done {
  background: var(--accent-indigo);
  color: white;
}

.delete {
  margin-top: 8px;
  color: var(--accent-rose);
}
</style>
