<!-- Copyright (C) 2026 Kettle Ignition Power Studio (K. I. P. Studio) -->
<!-- SPDX-License-Identifier: GPL-3.0-only -->
<script setup lang="ts">
import { useAppSettings } from "../../composables/useAppSettings";
import { useI18n } from "../../i18n";

const { settings } = useAppSettings();
const { t } = useI18n();
</script>

<template>
  <div class="size-controls" role="group" :aria-label="t('mobile.textSize')">
    <span>{{ t("mobile.textSize") }}</span>
    <button
      :aria-label="t('subtoolbar.fontSizeDecrease')"
      :disabled="settings.fontSize <= 16"
      @click="settings.fontSize--"
    >A−</button>
    <output>{{ settings.fontSize }}</output>
    <button
      :aria-label="t('subtoolbar.fontSizeIncrease')"
      :disabled="settings.fontSize >= 28"
      @click="settings.fontSize++"
    >A+</button>
  </div>
</template>

<style scoped>
.size-controls {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  font-size: 14px;
  font-weight: 600;
}

span {
  margin-right: auto;
}

button {
  min-height: 44px;
  min-width: 48px;
  border: 1px solid var(--border);
  border-radius: 12px;
  background: var(--bg-card);
  color: var(--text-pure);
  font-weight: 700;
  font-size: 16px;
}

button:disabled {
  opacity: 0.4;
}

output {
  font-variant-numeric: tabular-nums;
  min-width: 2em;
  text-align: center;
}
</style>
