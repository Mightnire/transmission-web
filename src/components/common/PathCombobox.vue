<template>
  <div class="path-combobox-container" ref="containerRef">
    <div class="path-combobox-input-wrapper">
      <input
        ref="inputRef"
        type="text"
        class="fluent-input path-combobox-input"
        :value="modelValue"
        :placeholder="placeholder"
        :disabled="disabled"
        @input="onInput"
        @focus="openDropdown"
        @click="openDropdown"
        @keydown.esc="closeDropdown"
        @keyup.enter="$emit('enter')"
      />
      <button
        type="button"
        class="path-combobox-toggle-btn"
        :class="{ active: isOpen }"
        :disabled="disabled"
        @click="toggleDropdown"
        :title="t('addDialog.selectPath')"
        tabindex="-1"
      >
        <FluentIcon name="expand_more" />
      </button>
    </div>

    <!-- 下拉推荐浮层（Teleport 至 body + fixed 定位，彻底规避弹窗/滚动容器 overflow 裁剪） -->
    <Teleport to="body">
      <div
        ref="dropdownRef"
        class="path-combobox-dropdown"
        :class="{ 'placement-up': placement === 'up' }"
        :style="dropdownStyle"
        v-if="isOpen && hasDropdownItems"
      >
        <!-- 1. 快捷路径（置顶展示） -->
        <div class="dropdown-group" v-if="filteredQuickPaths.length > 0">
          <div class="dropdown-group-header">
            <FluentIcon name="bolt" class="group-icon quick-group-icon" />
            <span>{{ t('addDialog.quickPaths') }}</span>
          </div>
          <div
            class="dropdown-item"
            v-for="(item, idx) in filteredQuickPaths"
            :key="`quick-${idx}-${item.path}`"
            :class="{ selected: normalizedModelValue === item.path }"
            @click="selectItem(item.path)"
          >
            <div class="item-left">
              <FluentIcon name="folder" class="item-icon quick-item-icon" />
              <div class="item-content">
                <span class="item-alias" v-if="item.primaryLabel">{{ item.primaryLabel }}</span>
                <span class="item-path" :class="{ muted: !!item.primaryLabel }">{{ item.path }}</span>
              </div>
            </div>
            <div class="item-right" v-if="item.freeBytes !== null || item.count">
              <span
                class="item-free-space"
                v-if="item.freeBytes !== null"
                :title="t('addDialog.freeSpace', { size: formatBytes(item.freeBytes) })"
              >
                <FluentIcon name="hard_drive" class="free-space-icon" />
                <span>{{ formatBytes(item.freeBytes) }}</span>
              </span>
              <span class="item-badge" v-if="item.count">{{ item.count }}</span>
            </div>
          </div>
        </div>

        <!-- 2. 最近使用 -->
        <div class="dropdown-group" v-if="filteredRecentDirs.length > 0">
          <div class="dropdown-group-header">
            <FluentIcon name="history" class="group-icon" />
            <span>{{ t('addDialog.recentDirs') }}</span>
          </div>
          <div
            class="dropdown-item"
            v-for="(item, idx) in filteredRecentDirs"
            :key="`recent-${idx}-${item.path}`"
            :class="{ selected: normalizedModelValue === item.path }"
            @click="selectItem(item.path)"
          >
            <div class="item-left">
              <FluentIcon name="folder" class="item-icon" />
              <div class="item-content">
                <span class="item-alias" v-if="item.alias">{{ item.alias }}</span>
                <span class="item-path" :class="{ muted: !!item.alias }">{{ item.path }}</span>
              </div>
            </div>
            <span class="item-badge" v-if="item.count">{{ item.count }}</span>
          </div>
        </div>

        <!-- 3. 现有任务保存路径 -->
        <div class="dropdown-group" v-if="filteredFolderGroups.length > 0">
          <div class="dropdown-group-header">
            <FluentIcon name="folder_open" class="group-icon" />
            <span>{{ t('addDialog.existingFolderGroups') }}</span>
          </div>
          <div
            class="dropdown-item"
            v-for="(item, idx) in filteredFolderGroups"
            :key="`group-${idx}-${item.path}`"
            :class="{ selected: normalizedModelValue === item.path }"
            @click="selectItem(item.path)"
          >
            <div class="item-left">
              <FluentIcon name="folder" class="item-icon" />
              <div class="item-content">
                <span class="item-alias" v-if="item.alias">{{ item.alias }}</span>
                <span class="item-path" :class="{ muted: !!item.alias }">{{ item.path }}</span>
              </div>
            </div>
            <span class="item-badge" v-if="item.count">{{ item.count }}</span>
          </div>
        </div>

        <!-- 4. 默认下载目录 -->
        <div class="dropdown-group" v-if="defaultOption">
          <div class="dropdown-group-header">
            <FluentIcon name="settings" class="group-icon" />
            <span>{{ t('addDialog.defaultDir') }}</span>
          </div>
          <div
            class="dropdown-item"
            :class="{ selected: normalizedModelValue === defaultOption.path }"
            @click="selectItem(defaultOption.path)"
          >
            <div class="item-left">
              <FluentIcon name="home" class="item-icon" />
              <div class="item-content">
                <span class="item-alias" v-if="defaultOption.alias">{{ defaultOption.alias }}</span>
                <span class="item-path" :class="{ muted: !!defaultOption.alias }">{{ defaultOption.path }}</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </Teleport>
  </div>
</template>

<script setup lang="ts">
import { ref, reactive, computed, watch, nextTick, onMounted, onUnmounted } from 'vue';
import {
  state,
  recentDirs,
  formatDisplayPath,
  normalizeDirectoryPath,
  formatBytes,
  getCachedFreeSpace,
  fetchFreeSpaceForPaths,
} from '../../stores/transmission';
import { t } from '../../locales';
import FluentIcon from './FluentIcon.vue';

const props = withDefaults(
  defineProps<{
    modelValue: string;
    placeholder?: string;
    disabled?: boolean;
    minDropdownWidth?: string;
    showQuickPaths?: boolean;
    showRecentDirs?: boolean;
    showDefaultDir?: boolean;
    fullWidthDropdown?: boolean;
  }>(),
  {
    placeholder: '',
    disabled: false,
    minDropdownWidth: '360px',
    showQuickPaths: true,
    showRecentDirs: false,
    showDefaultDir: false,
    fullWidthDropdown: false,
  }
);

const emit = defineEmits<{
  (e: 'update:modelValue', val: string): void;
  (e: 'select', val: string): void;
  (e: 'enter'): void;
}>();

const containerRef = ref<HTMLElement | null>(null);
const inputRef = ref<HTMLInputElement | null>(null);
const dropdownRef = ref<HTMLElement | null>(null);
const isOpen = ref(false);
const hasTypedFilter = ref(false);
const placement = ref<'down' | 'up'>('down');

const pos = reactive({
  left: 0,
  width: 360,
  top: 0,
  bottom: 0,
  maxHeight: 220,
});

const dropdownStyle = computed(() => {
  const style: Record<string, string> = {
    left: `${pos.left}px`,
    width: `${pos.width}px`,
    maxHeight: `${pos.maxHeight}px`,
  };
  if (placement.value === 'up') {
    style.bottom = `${pos.bottom}px`;
  } else {
    style.top = `${pos.top}px`;
  }
  return style;
});

async function updatePlacement() {
  await nextTick();
  if (!containerRef.value || !isOpen.value) return;
  const rect = containerRef.value.getBoundingClientRect();

  // 若输入框已随外层滚动容器滚出可视范围，自动收起浮动层
  const scrollAncestor = containerRef.value.closest(
    '.md-dialog-content, .backstage-body, .chrome-scroll-container'
  ) as HTMLElement | null;
  if (scrollAncestor) {
    const cRect = scrollAncestor.getBoundingClientRect();
    if (rect.bottom < cRect.top || rect.top > cRect.bottom) {
      closeDropdown();
      return;
    }
  }

  const minWidthNum = parseInt(props.minDropdownWidth || '360', 10) || 360;
  const targetWidth = props.fullWidthDropdown ? rect.width : Math.max(rect.width, minWidthNum);
  const maxWidth = props.fullWidthDropdown ? rect.width : Math.min(480, window.innerWidth - 16);
  const finalWidth = Math.min(targetWidth, Math.max(180, maxWidth), window.innerWidth - 16);

  pos.width = Math.round(finalWidth);
  pos.left = Math.round(Math.max(8, Math.min(rect.left, window.innerWidth - finalWidth - 8)));

  const spaceBelow = window.innerHeight - rect.bottom - 10;
  const spaceAbove = rect.top - 10;

  if (spaceBelow < 200 && spaceAbove > spaceBelow) {
    placement.value = 'up';
    pos.bottom = Math.round(window.innerHeight - rect.top + 4);
    pos.maxHeight = Math.min(240, Math.max(100, Math.floor(spaceAbove)));
  } else {
    placement.value = 'down';
    pos.top = Math.round(rect.bottom + 4);
    pos.maxHeight = Math.min(240, Math.max(100, Math.floor(spaceBelow)));
  }
}

function openDropdown() {
  if (props.disabled) return;
  if (!isOpen.value) {
    hasTypedFilter.value = false;
    isOpen.value = true;
  }
  updatePlacement();
}

function closeDropdown() {
  isOpen.value = false;
  hasTypedFilter.value = false;
}

function toggleDropdown() {
  if (props.disabled) return;
  if (isOpen.value) {
    closeDropdown();
  } else {
    hasTypedFilter.value = false;
    isOpen.value = true;
    updatePlacement();
  }
}

function onInput(e: Event) {
  const target = e.target as HTMLInputElement;
  hasTypedFilter.value = true;
  if (!isOpen.value && !props.disabled) {
    isOpen.value = true;
    updatePlacement();
  }
  emit('update:modelValue', target.value);
}

function selectItem(path: string) {
  emit('update:modelValue', path);
  emit('select', path);
  closeDropdown();
}

const normalizedModelValue = computed(() => normalizeDirectoryPath(props.modelValue));

const searchQuery = computed(() => {
  if (!hasTypedFilter.value) return '';
  return (props.modelValue || '').trim().toLowerCase();
});

const folderCountMap = computed(() => {
  const map = new Map<string, number>();
  for (const tor of state.torrents) {
    const dir = normalizeDirectoryPath(tor.downloadDir);
    if (dir) {
      map.set(dir, (map.get(dir) || 0) + 1);
    }
  }
  return map;
});

function matchesSearch(path: string, label?: string): boolean {
  const q = searchQuery.value;
  if (!q) return true;
  return path.toLowerCase().includes(q) || (!!label && label.toLowerCase().includes(q));
}

// 1. 快捷路径列表（受总开关与 showQuickPaths 控制，末尾斜杠统一归一化去重）
const showQuickFreeSpace = computed(() => {
  return props.showQuickPaths && state.uiPreferences.quickPathsEnabled && state.uiPreferences.quickPathsShowFreeSpace;
});

const activeQuickPaths = computed(() => {
  if (!props.showQuickPaths || !state.uiPreferences.quickPathsEnabled) return [];
  const seen = new Set<string>();
  const result: Array<{ path: string; primaryLabel?: string; count: number; freeBytes: number | null }> = [];

  for (const rule of state.uiPreferences.quickPaths || []) {
    const path = normalizeDirectoryPath(rule.path);
    if (!path || seen.has(path)) continue;
    seen.add(path);
    const remark = (rule.remark || '').trim();
    const alias = formatDisplayPath(path);
    const primaryLabel = remark || (alias !== path ? alias : undefined);
    result.push({
      path,
      primaryLabel,
      count: folderCountMap.value.get(path) || 0,
      freeBytes: showQuickFreeSpace.value ? getCachedFreeSpace(path) : null,
    });
  }
  return result;
});

const quickPathSet = computed(() => new Set(activeQuickPaths.value.map((item) => item.path)));

const filteredQuickPaths = computed(() => {
  return activeQuickPaths.value.filter((item) => matchesSearch(item.path, item.primaryLabel));
});

// 2. 最近使用目录（按快捷路径归一化去重）
const normalizedRecentDirs = computed(() => {
  if (!props.showRecentDirs) return [];
  const seen = new Set<string>();
  const list: string[] = [];
  for (const raw of recentDirs.value) {
    const path = normalizeDirectoryPath(raw);
    if (!path || quickPathSet.value.has(path) || seen.has(path)) continue;
    seen.add(path);
    list.push(path);
  }
  return list;
});

const recentPathSet = computed(() => new Set(normalizedRecentDirs.value));

const filteredRecentDirs = computed(() => {
  return normalizedRecentDirs.value
    .map((path) => {
      const alias = formatDisplayPath(path);
      return {
        path,
        alias: alias !== path ? alias : undefined,
        count: folderCountMap.value.get(path) || 0,
      };
    })
    .filter((item) => matchesSearch(item.path, item.alias));
});

// 3. 现有任务保存路径（按快捷路径 + 最近使用归一化去重）
const allFolderGroups = computed(() => {
  const map = new Map<string, number>();
  const def = normalizeDirectoryPath(state.session?.['download-dir']);
  if (!props.showDefaultDir && def) {
    map.set(def, 0);
  }
  for (const [dir, count] of folderCountMap.value.entries()) {
    map.set(dir, count);
  }

  return Array.from(map.entries())
    .filter(([path]) => !quickPathSet.value.has(path) && !recentPathSet.value.has(path))
    .map(([path, count]) => {
      const alias = formatDisplayPath(path);
      return {
        path,
        count,
        alias: alias !== path ? alias : undefined,
      };
    });
});

const filteredFolderGroups = computed(() => {
  return allFolderGroups.value.filter((item) => matchesSearch(item.path, item.alias));
});

// 4. 默认下载目录（仅当未出现在上述三组中时显示）
const defaultOption = computed(() => {
  if (!props.showDefaultDir) return null;
  const def = normalizeDirectoryPath(state.session?.['download-dir']);
  if (!def) return null;
  if (quickPathSet.value.has(def) || recentPathSet.value.has(def) || folderCountMap.value.has(def)) {
    return null;
  }
  const alias = formatDisplayPath(def);
  const label = alias !== def ? alias : undefined;
  if (!matchesSearch(def, label)) return null;
  return {
    path: def,
    alias: label,
  };
});

const hasDropdownItems = computed(() => {
  return (
    filteredQuickPaths.value.length > 0 ||
    filteredRecentDirs.value.length > 0 ||
    filteredFolderGroups.value.length > 0 ||
    !!defaultOption.value
  );
});

function refreshQuickPathsFreeSpace() {
  if (!showQuickFreeSpace.value || activeQuickPaths.value.length === 0) return;
  fetchFreeSpaceForPaths(activeQuickPaths.value.map((item) => item.path));
}

watch(isOpen, (open) => {
  if (open) {
    updatePlacement();
    refreshQuickPathsFreeSpace();
    window.addEventListener('resize', updatePlacement, { passive: true });
    window.addEventListener('scroll', updatePlacement, { passive: true, capture: true });
  } else {
    window.removeEventListener('resize', updatePlacement);
    window.removeEventListener('scroll', updatePlacement, true);
  }
});

function onDocumentMouseDown(e: MouseEvent) {
  if (!isOpen.value) return;
  const target = e.target as Node | null;
  if (!target) return;
  if (containerRef.value?.contains(target) || dropdownRef.value?.contains(target)) {
    return;
  }
  closeDropdown();
}

onMounted(() => {
  document.addEventListener('mousedown', onDocumentMouseDown);
});

onUnmounted(() => {
  document.removeEventListener('mousedown', onDocumentMouseDown);
  window.removeEventListener('resize', updatePlacement);
  window.removeEventListener('scroll', updatePlacement, true);
});

defineExpose({
  focus: () => inputRef.value?.focus(),
});
</script>

<style scoped>
.path-combobox-container {
  position: relative;
  width: 100%;
}

.path-combobox-input-wrapper {
  position: relative;
  display: flex;
  align-items: center;
  width: 100%;
}

.path-combobox-input {
  width: 100%;
  box-sizing: border-box;
  height: 28px;
  padding: 0 30px 0 8px !important;
  border: 1px solid var(--fluent-border-subtle);
  border-radius: var(--fluent-radius);
  font-size: 12px;
  font-family: inherit;
  color: var(--fluent-text-primary);
  background-color: var(--fluent-bg-canvas);
  outline: none;
  transition: border-color 0.15s ease;
}

.path-combobox-input:focus {
  border-color: var(--fluent-accent);
}

.path-combobox-input:disabled {
  opacity: 0.5;
  background-color: var(--fluent-bg-subtle);
  cursor: not-allowed;
}

.path-combobox-toggle-btn {
  position: absolute;
  right: 1px;
  top: 50%;
  transform: translateY(-50%);
  width: 28px;
  height: calc(100% - 2px);
  border: none;
  background: transparent;
  color: var(--fluent-text-muted);
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  border-radius: 0 var(--fluent-radius) var(--fluent-radius) 0;
  transition: all 0.15s ease;
}

.path-combobox-toggle-btn:hover:not(:disabled) {
  background: var(--fluent-bg-hover);
  color: var(--fluent-text-primary);
}

.path-combobox-toggle-btn.active {
  color: var(--fluent-accent);
  transform: translateY(-50%) rotate(180deg);
}

.path-combobox-toggle-btn:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}

.path-combobox-dropdown {
  position: fixed;
  overflow-y: auto;
  background-color: var(--fluent-bg-canvas);
  border: 1px solid var(--fluent-border-subtle);
  border-radius: var(--fluent-radius);
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.18);
  z-index: 21000;
  padding: 4px 0;
  overscroll-behavior: contain;
  scrollbar-width: thin;
  scrollbar-color: var(--fluent-border-strong) transparent;
}

.path-combobox-dropdown.placement-up {
  box-shadow: 0 -8px 24px rgba(0, 0, 0, 0.18);
}

.path-combobox-dropdown::-webkit-scrollbar {
  width: 6px;
}

.path-combobox-dropdown::-webkit-scrollbar-track {
  background: transparent;
}

.path-combobox-dropdown::-webkit-scrollbar-thumb {
  background-color: var(--fluent-border-strong);
  border-radius: 3px;
}

.dropdown-group {
  padding-bottom: 4px;
}

.dropdown-group:not(:last-child) {
  border-bottom: 1px solid var(--fluent-border-subtle);
  margin-bottom: 4px;
}

.dropdown-group-header {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 6px 12px 4px;
  font-size: 11px;
  font-weight: 600;
  color: var(--fluent-text-secondary);
}

.group-icon {
  font-size: 13px;
  color: var(--fluent-accent);
  margin-right: 6px;
}

@supports (gap: 6px) {
  .group-icon {
    margin-right: 0;
  }
}

.dropdown-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 6px 12px;
  cursor: pointer;
  transition: background-color 0.12s ease;
}

.dropdown-item:hover {
  background-color: var(--fluent-bg-hover);
}

.dropdown-item.selected {
  background-color: var(--fluent-bg-subtle);
}

.item-left {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
  flex: 1;
}

.item-icon {
  font-size: 15px;
  color: var(--fluent-accent);
  flex-shrink: 0;
  margin-right: 8px;
}

.quick-group-icon,
.quick-item-icon {
  color: var(--fluent-status-warning);
}

@supports (gap: 8px) {
  .item-icon {
    margin-right: 0;
  }
}

.item-content {
  display: flex;
  flex-direction: column;
  min-width: 0;
  overflow: hidden;
}

.item-alias {
  font-size: 12px;
  font-weight: 600;
  color: var(--fluent-text-primary);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.item-path {
  font-size: 11px;
  color: var(--fluent-text-primary);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.item-path.muted {
  font-size: 10px;
  color: var(--fluent-text-secondary);
}

.item-right {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  flex-shrink: 0;
}

.item-free-space {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  font-size: 10.5px;
  font-family: var(--font-mono);
  color: var(--fluent-text-secondary);
  background: var(--fluent-bg-subtle);
  border: 1px solid var(--fluent-border-subtle);
  border-radius: 3px;
  padding: 1px 5px;
  white-space: nowrap;
}

.free-space-icon {
  font-size: 11px;
  color: var(--fluent-text-muted);
}

.item-badge {
  font-size: 10px;
  padding: 1px 6px;
  border-radius: 10px;
  background: var(--fluent-border-subtle);
  color: var(--fluent-text-secondary);
  flex-shrink: 0;
}
</style>
