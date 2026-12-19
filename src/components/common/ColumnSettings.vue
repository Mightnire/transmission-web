<template><div class="column-settings" :class="{ mobile }"><div class="column-row" v-for="(col, index) in state.columns" :key="col.id"><label class="column-label"><input type="checkbox" v-model="col.visible" @change="saveColumns" /><span>{{ t(col.labelKey) }}</span></label><div class="column-buttons"><button :disabled="index === 0" @click.stop="moveColumn(index, -1)" :aria-label="t('ribbon.moveColumnUp')" :title="t('ribbon.moveColumnUp')"><FluentIcon name="arrow_upward" /></button><button :disabled="index === state.columns.length - 1" @click.stop="moveColumn(index, 1)" :aria-label="t('ribbon.moveColumnDown')" :title="t('ribbon.moveColumnDown')"><FluentIcon name="arrow_downward" /></button></div></div></div></template>
<script setup lang="ts">
import { state, saveColumns } from '../../stores/transmission';
import { t } from '../../locales';
defineProps<{ mobile?: boolean }>();
function moveColumn(index: number, delta: number) {
 const target = index + delta;
 if (target < 0 || target >= state.columns.length) return;
 const next = [...state.columns];
 [next[index], next[target]] = [next[target], next[index]];
 state.columns = next;
 saveColumns();
}
</script>
<style scoped>
.column-settings { overflow-y: auto; overscroll-behavior: contain; padding: 4px 0; max-height: 240px; }
.column-row { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 4px 8px; font-size: 12px; }
.column-row:hover { background: var(--fluent-bg-hover); }
.column-label { display: flex; align-items: center; gap: 8px; flex: 1; min-width: 0; cursor: pointer; }
.column-buttons { display: inline-flex; gap: 1px; opacity: 0.45; }
.column-row:hover .column-buttons { opacity: 1; }
.column-buttons button { width: 20px; height: 20px; padding: 0; border: 1px solid var(--fluent-border-subtle); border-radius: 3px; background: var(--fluent-bg-canvas); color: var(--md-text-secondary); cursor: pointer; }
.column-buttons button:disabled { opacity: 0.25; cursor: default; }
.column-buttons .fluent-icon { font-size: 14px; }
.mobile.column-settings { flex: 1 1 auto; min-height: 0; max-height: none; border-top: 1px solid var(--fluent-border-subtle); }
.mobile .column-row { min-height: 44px; padding: 0 6px; font-size: 14px; }
.mobile .column-label { min-height: 44px; }
.mobile .column-buttons { opacity: 1; }
.mobile .column-buttons button { width: 40px; height: 40px; }
</style>
