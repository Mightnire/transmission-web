<template>
  <div class="app-root" :class="{ 'compact-density': state.compactDensity }">
    <!-- 顶部导航与工具栏 (BiglyBT 风格) -->
    <AppBar />

    <!-- 主体区域：左侧常驻分类树 + 右侧工作区 -->
    <div class="app-body">
      <!-- 侧边栏 (桌面端常驻，移动端抽屉) -->
      <Drawer />

      <!-- 主工作区 (上方表格 + 下方详情面板) -->
      <main class="main-workspace">
        <!-- 仅在轮询或会话请求失败时显示的连接异常条，恢复后自动消失 -->
        <div class="connection-error-banner" v-if="state.connectionError" role="alert">
          <div class="connection-error-main">
            <FluentIcon name="warning" class="connection-error-icon" />
            <span class="connection-error-title">{{ t('common.connectionErrorTitle') }}:</span>
            <span class="connection-error-msg">{{ state.connectionError }}</span>
          </div>
          <button class="connection-retry-btn" @click="retryConnection" :disabled="retryingConnection">
            <FluentIcon name="refresh" />
            <span>{{ t('common.retry') }}</span>
          </button>
        </div>
        <TorrentList />
        <TorrentDetail />
      </main>
    </div>

    <!-- Office 2016 纯平状态栏 (桌面端专享) -->
    <StatusBar />

    <!-- Office 2016 全屏文件菜单 (Backstage) -->
    <FileBackstage />

    <!-- 添加任务弹窗 (支持磁链、HTTP、文件拖拽、设置保存目录) -->
    <AddDialog />

    <!-- 全局首选项弹窗 (RPC session-get/set 端口测试与黑名单更新) -->
    <SessionDialog />

    <!-- 批量修改标签弹窗 (特色功能) -->
    <BatchTagsDialog />

    <!-- Fluent 动作弹窗与 Toast (彻底消除任何原生 prompt/alert/confirm) -->
    <FluentActionDialogs />

    <!-- 任务属性配置弹窗（支持单任务与多选批量） -->
    <TorrentPropsDialog :torrentId="state.propsTorrentId" :torrentIds="state.propsTorrentIds"
      v-model="state.propsDialogOpen" />

    <!-- 全局拖入种子文件/链接提示浮层（不拦截鼠标/拖放事件） -->
    <Teleport to="body">
      <div class="global-drop-overlay" v-if="isGlobalDragging" aria-hidden="true">
        <div class="global-drop-card">
          <FluentIcon name="cloud_upload" class="global-drop-icon" />
          <strong class="global-drop-title">{{ t('addDialog.globalDropTitle') }}</strong>
        </div>
      </div>
    </Teleport>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted, onUnmounted, watchEffect } from 'vue';
import {
  state,
  startPolling,
  stopPolling,
  fetchTorrents,
  fetchSession,
  showToast,
  extractTorrentUrlsFromText,
  enqueueDroppedTorrents,
} from './stores/transmission';
import { formatSpeed } from './core/format';
import { t } from './locales';
import FluentIcon from './components/common/FluentIcon.vue';
import AppBar from './components/layout/AppBar.vue';
import Drawer from './components/layout/Drawer.vue';
import TorrentList from './components/layout/TorrentList.vue';
import TorrentDetail from './components/torrent/TorrentDetail.vue';
import AddDialog from './components/dialogs/AddDialog.vue';
import SessionDialog from './components/dialogs/SessionDialog.vue';
import TorrentPropsDialog from './components/dialogs/TorrentPropsDialog.vue';
import BatchTagsDialog from './components/dialogs/BatchTagsDialog.vue';
import FluentActionDialogs from './components/dialogs/FluentActionDialogs.vue';
import FileBackstage from './components/backstage/FileBackstage.vue';
import StatusBar from './components/layout/StatusBar.vue';

const isGlobalDragging = ref(false);
let dragDepth = 0;
let isInternalPageDrag = false;

function isExternalCandidateDrag(e: DragEvent): boolean {
  if (isInternalPageDrag) return false;
  const dt = e.dataTransfer;
  if (!dt) return false;
  const types = Array.from(dt.types || []);
  if (types.includes('application/x-transmission-col')) return false;
  return types.includes('Files') || types.includes('text/uri-list') || types.includes('text/plain');
}

function resetGlobalDrag() {
  isInternalPageDrag = false;
  dragDepth = 0;
  isGlobalDragging.value = false;
}

function onWindowDragStart() {
  isInternalPageDrag = true;
}

function onWindowDragEnter(e: DragEvent) {
  if (!isExternalCandidateDrag(e)) return;
  e.preventDefault();
  dragDepth++;
  isGlobalDragging.value = true;
}

function onWindowDragOver(e: DragEvent) {
  if (!isExternalCandidateDrag(e)) return;
  e.preventDefault();
  if (e.dataTransfer) {
    e.dataTransfer.dropEffect = 'copy';
  }
}

function onWindowDragLeave(e: DragEvent) {
  if (!isExternalCandidateDrag(e)) return;
  dragDepth = Math.max(0, dragDepth - 1);
  if (dragDepth === 0) {
    isGlobalDragging.value = false;
  }
}

function onWindowDrop(e: DragEvent) {
  const wasInternal = isInternalPageDrag;
  resetGlobalDrag();
  const dt = e.dataTransfer;
  if (!dt || wasInternal) return;
  const types = Array.from(dt.types || []);
  if (types.includes('application/x-transmission-col')) return;

  const target = e.target as HTMLElement | null;
  // 若直接拖放到添加页自己的 DropZone，交由 AddDialog 自身处理，避免重复导入
  if (target?.closest('.file-drop-zone')) return;

  const files = Array.from(dt.files || []);
  // 若拖拽纯文本到输入框/文本域，保留原生文本粘贴体验
  if (files.length === 0 && target?.closest('input, textarea')) return;

  e.preventDefault();
  const torrentFiles = files.filter((f) => f.name.toLowerCase().endsWith('.torrent'));
  const rawText = dt.getData('text/uri-list') || dt.getData('text/plain') || '';
  const urls = extractTorrentUrlsFromText(rawText);

  if (torrentFiles.length > 0 || urls.length > 0) {
    enqueueDroppedTorrents(torrentFiles, urls);
  } else if (files.length > 0) {
    showToast(t('addDialog.noValidTorrentDropped'), 'info');
  }
}

onMounted(() => {
  // 恢复保存的主题
  const savedTheme = localStorage.getItem('theme');
  if (savedTheme === 'dark') {
    document.documentElement.setAttribute('data-theme', 'dark');
  }

  window.addEventListener('dragstart', onWindowDragStart, true);
  window.addEventListener('dragend', resetGlobalDrag, true);
  window.addEventListener('dragenter', onWindowDragEnter);
  window.addEventListener('dragover', onWindowDragOver);
  window.addEventListener('dragleave', onWindowDragLeave);
  window.addEventListener('drop', onWindowDrop);
  window.addEventListener('blur', resetGlobalDrag);

  // 启动 3 秒高频平滑轮询
  startPolling(3000);
});

// 动态同步页面标题传输速度：有速度时 [↓ 12.5 MB/s, ↑ 1.2 MB/s] Transmission Web，均为 0 或关闭时恢复纯净标题
watchEffect(() => {
  const show = state.uiPreferences.showSpeedInTitle !== false;
  const down = state.stats?.downloadSpeed || 0;
  const up = state.stats?.uploadSpeed || 0;

  if (show && (down > 0 || up > 0)) {
    document.title = `[↓ ${formatSpeed(down)}, ↑ ${formatSpeed(up)}] Transmission Web`;
  } else {
    document.title = 'Transmission Web';
  }
});

const retryingConnection = ref(false);

async function retryConnection() {
  retryingConnection.value = true;
  try {
    await Promise.all([fetchTorrents(), fetchSession()]);
  } finally {
    retryingConnection.value = false;
  }
}

onUnmounted(() => {
  stopPolling();
  window.removeEventListener('dragstart', onWindowDragStart, true);
  window.removeEventListener('dragend', resetGlobalDrag, true);
  window.removeEventListener('dragenter', onWindowDragEnter);
  window.removeEventListener('dragover', onWindowDragOver);
  window.removeEventListener('dragleave', onWindowDragLeave);
  window.removeEventListener('drop', onWindowDrop);
  window.removeEventListener('blur', resetGlobalDrag);
});
</script>

<style scoped>
.app-root {
  height: 100vh;
  width: 100vw;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  background-color: var(--fluent-bg-subtle);
}

.app-body {
  flex: 1;
  display: flex;
  overflow: hidden;
  position: relative;
}

.main-workspace {
  flex: 1;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  position: relative;
}

.connection-error-banner {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 7px 14px;
  background-color: rgba(209, 52, 56, 0.1);
  border-bottom: 1px solid var(--fluent-border-divider);
  color: var(--md-error);
  font-size: 12px;
  flex-shrink: 0;
}

.connection-error-main {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
  flex: 1;
}

.connection-error-icon {
  font-size: 16px;
  flex-shrink: 0;
}

.connection-error-title {
  font-weight: 600;
  flex-shrink: 0;
}

.connection-error-msg {
  color: var(--md-text-primary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.connection-retry-btn {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 3px 10px;
  border-radius: var(--fluent-radius);
  border: 1px solid var(--fluent-border-divider);
  background-color: var(--fluent-bg-canvas);
  color: var(--md-text-primary);
  font-size: 11px;
  font-weight: 500;
  cursor: pointer;
  flex-shrink: 0;
}

.connection-retry-btn:hover:not(:disabled) {
  background-color: var(--fluent-bg-hover);
}

.connection-retry-btn:disabled {
  opacity: 0.6;
  cursor: default;
}

.global-drop-overlay {
  position: fixed;
  inset: 0;
  z-index: 22000;
  background-color: rgba(0, 0, 0, 0.45);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 24px;
  pointer-events: none;
}

.global-drop-card {
  width: min(440px, 90vw);
  padding: 28px 24px;
  border-radius: 6px;
  background-color: var(--fluent-bg-canvas);
  border: 2px dashed var(--fluent-accent);
  box-shadow: 0 16px 36px rgba(0, 0, 0, 0.28);
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  gap: 8px;
}

.global-drop-icon {
  font-size: 38px;
  color: var(--fluent-accent);
}

.global-drop-title {
  font-size: 15px;
  font-weight: 600;
  color: var(--md-text-primary);
}
</style>
