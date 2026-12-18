<template>
  <div
    class="fluent-torrent-card"
    :class="{ selected: isSelected }"
    @click="handleCardClick"
    @pointerdown="beginPress"
    @pointermove="movePress"
    @pointerup="cancelPress"
    @pointercancel="cancelPress"
    @pointerleave="cancelPress"
    @contextmenu="onContextMenu"
  >
    <!-- 卡片主体内容 -->
    <div class="card-inner">
      <!-- 1. 顶部：选择框 + 种子名称 (居左占满) + 状态小气泡 (统一度量置于最右侧) -->
      <div class="card-header">
        <label class="checkbox-wrapper" @click.stop>
          <input
            type="checkbox"
            class="fluent-checkbox" :aria-label="torrent.name"
            :checked="isSelected"
            @change="toggleSelect"
          />
        </label>

        <div class="torrent-name" :title="torrent.name" role="button" tabindex="0"
          @keydown.enter.prevent="handleCardClick" @keydown.space.prevent="handleCardClick">
          {{ torrent.name }}
        </div>

        <div class="header-pills">
          <!-- 优先级标签 (仅在非普通优先级时展示) -->
          <span
            class="prio-pill prio-high"
            v-if="torrent.bandwidthPriority === Priority.HIGH"
            :title="t('props.high')"
          >
            {{ t('props.high') }}
          </span>
          <span
            class="prio-pill prio-low"
            v-if="torrent.bandwidthPriority === Priority.LOW"
            :title="t('props.low')"
          >
            {{ t('props.low') }}
          </span>

          <!-- 坏块损耗胶囊 -->
          <span
            class="corrupt-pill"
            v-if="torrent.corruptEver > 0"
            :title="t('table.corruptTitle', { size: formatBytes(torrent.corruptEver) })"
          >
            <FluentIcon name="warning" class="pill-icon" />
            <span>{{ t('common.corrupt') }}: {{ formatBytes(torrent.corruptEver) }}</span>
          </span>

          <!-- 核心状态 (始终靠在最右侧) -->
          <span class="status-pill" :class="statusClass">
            <TorrentStatusIcon :torrent="torrent" />
            <span class="pill-text">{{ statusText }}</span>
          </span>
        </div>
      </div>

      <!-- 2. Fluent 进度条 -->
      <div class="progress-container">
        <div class="fluent-progress-track">
          <div
            class="fluent-progress-fill"
            :class="progressBarClass"
            :style="{ width: `${progressPercent}%` }"
          ></div>
        </div>
      </div>

      <!-- 3. 统计指标 (严格单行不换行紧凑排版，小屏超出截断或隐藏次要节点) -->
      <div class="metrics-block">
        <div class="metric-row single-metric-line">
          <div class="metric-group-left">
            <span class="metric-pct" :class="{ 'text-warning': isChecking }">
              {{ progressPercent.toFixed(1) }}%
            </span>
            <span v-if="torrent.totalSize > 0" class="metric-divider">·</span>
            <span class="metric-size" v-if="torrent.totalSize > 0">
              <span class="done-size">{{ formatBytes(torrent.totalSize * torrent.percentDone) }} / </span>{{ formatBytes(torrent.totalSize) }}
            </span>
            <div class="metric-speeds">
              <span class="speed-item speed-down" :class="{ inactive: torrent.rateDownload === 0 }">
                <span class="speed-arrow">↓</span> {{ formatSpeed(torrent.rateDownload) }}
              </span>
              <span class="speed-item speed-up" :class="{ inactive: torrent.rateUpload === 0 }">
                <span class="speed-arrow">↑</span> {{ formatSpeed(torrent.rateUpload) }}
              </span>
            </div>
          </div>

          <div class="metric-group-right">
            <span class="metric-eta" v-if="torrent.eta > 0 && !isPaused && torrent.percentDone < 1">
              <FluentIcon name="schedule" class="mini-icon" />
              {{ formatETA(torrent.eta) }}
            </span>
            <span class="metric-ratio" v-if="torrent.uploadRatio >= 0">
              {{ t('common.ratio') }}: {{ torrent.uploadRatio.toFixed(2) }}
            </span>
            <span class="metric-peers" :title="`${torrent.peersGettingFromUs} ↑ / ${torrent.peersSendingToUs} ↓`">
              {{ t('common.peers') }}: {{ torrent.peersConnected }}
            </span>
          </div>
        </div>
      </div>

      <!-- 异常报警条 (仅存在错误时显示) -->
      <div class="error-notice" v-if="torrent.error !== 0 || torrent.errorString" :title="torrent.errorString || ''">
        <FluentIcon name="error_outline" class="mini-icon" />
        <span class="error-text">{{ formattedErrorText || t('sidebar.errors') }}</span>
      </div>

      <!-- 4. 底部快捷操作栏 (Fluent 2 现代微质感按钮) -->
      <div class="card-action-bar" @click.stop>
        <!-- 开始 / 暂停 -->
        <button
          class="fluent-pill-btn action-play"
          :class="{ 'btn-start': isPaused, 'btn-pause': !isPaused }"
          @click="togglePlay"
          :title="isPaused ? t('common.start') : t('common.pause')"
        >
          <FluentIcon :name="isPaused ? 'play_arrow' : 'pause'" class="btn-icon" />
          <span>{{ isPaused ? t('common.start') : t('common.pause') }}</span>
        </button>

        <!-- 查看详情 (打开底栏 Bottom Sheet) -->
        <button
          class="fluent-pill-btn"
          @click="openDetail"
          :title="t('common.details')"
        >
          <FluentIcon name="info" class="btn-icon" />
          <span>{{ t('common.details') }}</span>
        </button>

        <!-- 任务属性 -->
        <button
          class="fluent-pill-btn"
          :class="{ 'btn-custom-props': hasCustomSettings(torrent) }"
          @click="openProps"
          :title="hasCustomSettings(torrent) ? `${t('ribbon.tabs.torrentProps')}\n${getCustomSettingsSummary(torrent)}` : t('ribbon.tabs.torrentProps')"
        >
          <FluentIcon name="tune" class="btn-icon" />
          <span>{{ t('common.properties') }}</span>
          <span class="custom-badge-dot" v-if="hasCustomSettings(torrent)"></span>
        </button>

        <!-- 删除按钮 -->
        <button
          class="fluent-pill-btn btn-danger"
          @click="removeTorrent"
          :title="t('common.delete')"
        >
          <FluentIcon name="delete_outline" class="btn-icon" />
        </button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import TorrentStatusIcon from './TorrentStatusIcon.vue';
import { computed, onUnmounted } from 'vue';
import { Torrent, TorrentStatus, Priority } from '../../api/types';
import {
  state,
  selectTorrent,
  formatBytes,
  formatSpeed,
  formatETA,
  openTorrentProps,
  openConfirmRemove,
  startTorrentsAction,
  stopTorrentsAction,
  isTorrentForced,
  hasCustomSettings,
  getCustomSettingsSummary,
} from '../../stores/transmission';
import { t } from '../../locales';
import { rpc } from '../../api/rpc';
import { formatTorrentError } from '../../core/errors';

const props = defineProps<{ torrent: Torrent }>();

const formattedErrorText = computed(() => {
  if (props.torrent.error === 0 && !props.torrent.errorString) return '';
  return formatTorrentError(props.torrent.error, props.torrent.errorString).message;
});

const isSelected = computed(() => {
  return state.selectedIds.includes(props.torrent.id) || state.selectedId === props.torrent.id;
});

const isPaused = computed(() => props.torrent.status === TorrentStatus.STOPPED);
const isChecking = computed(() => props.torrent.status === TorrentStatus.CHECK || props.torrent.status === TorrentStatus.CHECK_WAIT);

const progressPercent = computed(() => {
  if (isChecking.value) {
    return (props.torrent.recheckProgress || 0) * 100;
  }
  return (props.torrent.percentDone || 0) * 100;
});

const statusText = computed(() => {
  if (props.torrent.error !== 0) return t('sidebar.errors');
  let base = '';
  switch (props.torrent.status) {
    case TorrentStatus.DOWNLOAD:
      base = t('sidebar.downloading');
      break;
    case TorrentStatus.SEED:
      base = t('sidebar.seeding');
      break;
    case TorrentStatus.CHECK:
      return t('status.checking');
    case TorrentStatus.CHECK_WAIT:
      return t('status.queued');
    case TorrentStatus.DOWNLOAD_WAIT:
    case TorrentStatus.SEED_WAIT:
      return t('sidebar.waiting');
    case TorrentStatus.STOPPED:
      return props.torrent.percentDone >= 1 ? t('sidebar.completed') : t('sidebar.paused');
    default:
      return t('sidebar.all');
  }
  return isTorrentForced(props.torrent.id) ? `${base} [${t('status.forcedTag')}]` : base;
});

const statusClass = computed(() => {
  if (props.torrent.error !== 0) return 'pill-error';
  if (isTorrentForced(props.torrent.id)) return 'pill-forced';
  switch (props.torrent.status) {
    case TorrentStatus.DOWNLOAD:
      return 'pill-download';
    case TorrentStatus.SEED:
      return 'pill-seed';
    case TorrentStatus.CHECK:
    case TorrentStatus.CHECK_WAIT:
      return 'pill-checking';
    case TorrentStatus.DOWNLOAD_WAIT:
    case TorrentStatus.SEED_WAIT:
      return 'pill-waiting';
    case TorrentStatus.STOPPED:
      return props.torrent.percentDone >= 1 ? 'pill-completed' : 'pill-stopped';
    default:
      return 'pill-default';
  }
});

const progressBarClass = computed(() => {
  if (props.torrent.error !== 0) return 'fill-error';
  if (isChecking.value) return 'fill-warning';
  if (props.torrent.status === TorrentStatus.SEED || props.torrent.percentDone >= 1) return 'fill-success';
  return 'fill-primary';
});

let pressTimer: number | undefined;
let startX = 0;
let startY = 0;
let longPressed = false;

function cancelPress() {
  window.clearTimeout(pressTimer);
  pressTimer = undefined;
}
onUnmounted(cancelPress);

function beginPress(event: PointerEvent) {
  cancelPress();
  longPressed = false;
  if (window.innerWidth >= 768 || !event.isPrimary || event.button !== 0 ||
      (event.target as Element).closest('label, button')) return;
  startX = event.clientX;
  startY = event.clientY;
  pressTimer = window.setTimeout(() => {
    longPressed = true;
    toggleSelect();
  }, 450);
}

function movePress(event: PointerEvent) {
  if (pressTimer !== undefined && Math.hypot(event.clientX - startX, event.clientY - startY) > 10) {
    cancelPress();
  }
}

function onContextMenu(event: MouseEvent) {
  if (pressTimer !== undefined || longPressed) event.preventDefault();
}

function handleCardClick(event: MouseEvent | KeyboardEvent) {
  if (longPressed && event instanceof MouseEvent && event.detail > 0) {
    longPressed = false;
    return;
  }
  if (window.innerWidth < 768 && !state.selectedIds.length) {
    openDetail();
    return;
  }
  if (state.selectedIds.length > 0) {
    selectTorrent(props.torrent.id, true);
  } else {
    selectTorrent(props.torrent.id, false);
  }
}

function toggleSelect() {
  selectTorrent(props.torrent.id, true);
}

function openDetail() {
  state.selectedId = props.torrent.id;
  if (window.innerWidth >= 768 && !state.selectedIds.includes(props.torrent.id)) {
    state.selectedIds = [props.torrent.id];
  }
  state.detailOpen = true;
  rpc.getTorrentDetail(props.torrent.id).then((detail) => {
    if (detail && state.detailOpen && state.selectedId === props.torrent.id) {
      state.activeTorrentDetail = { ...props.torrent, ...detail };
    }
  });
}

function openProps() {
  openTorrentProps(props.torrent.id);
}

async function togglePlay() {
  if (isPaused.value) {
    await startTorrentsAction([props.torrent.id]);
  } else {
    await stopTorrentsAction([props.torrent.id]);
  }
}

function removeTorrent() {
  state.selectedId = props.torrent.id;
  state.selectedIds = [props.torrent.id];
  openConfirmRemove(false);
}
</script>

<style scoped>
.fluent-torrent-card {
  background-color: var(--fluent-bg-canvas);
  border: 1px solid var(--fluent-border-subtle);
  border-radius: 8px;
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.04), 0 2px 6px rgba(0, 0, 0, 0.02);
  transition: all 0.15s cubic-bezier(0.1, 0.9, 0.2, 1);
  user-select: none;
  overflow: hidden;
}

.fluent-torrent-card:active {
  transform: scale(0.995);
}

.fluent-torrent-card.selected {
  border-color: var(--fluent-accent);
  background-color: rgba(0, 120, 212, 0.04);
  box-shadow: 0 0 0 1px var(--fluent-accent), 0 2px 10px rgba(0, 120, 212, 0.15);
}

.card-inner {
  padding: 10px 12px;
}

/* 头部 */
.card-header {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}

.checkbox-wrapper {
  display: flex;
  align-items: center;
  padding-top: 0;
  cursor: pointer;
  flex-shrink: 0;
}

.fluent-checkbox {
  cursor: pointer;
}

.header-pills {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-shrink: 0;
  margin-left: auto;
}

.status-pill,
.corrupt-pill {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  height: 20px;
  padding: 0 8px;
  border-radius: 10px;
  font-size: 11px;
  font-weight: 600;
  line-height: 20px;
  box-sizing: border-box;
  flex-shrink: 0;
  white-space: nowrap;
}

.pill-icon {
  font-size: 13px;
}

.pill-download {
  background-color: rgba(16, 124, 65, 0.12);
  color: #107c41;
}

.pill-seed {
  background-color: rgba(0, 120, 212, 0.12);
  color: #0078d4;
}

.pill-forced {
  background-color: rgba(255, 152, 0, 0.18);
  color: #e65100;
  font-weight: 600;
}

.pill-waiting {
  background-color: rgba(216, 59, 1, 0.12);
  color: #d83b01;
}

.pill-checking {
  background-color: rgba(255, 185, 0, 0.18);
  color: #b26b00;
}

.pill-completed {
  background-color: rgba(100, 100, 100, 0.12);
  color: var(--md-text-secondary);
}

.pill-stopped {
  background-color: rgba(120, 120, 120, 0.1);
  color: var(--md-text-secondary);
}

.pill-error {
  background-color: rgba(209, 52, 56, 0.14);
  color: #d13438;
}

.pill-default {
  background-color: var(--fluent-bg-subtle);
  color: var(--md-text-secondary);
}

.corrupt-pill {
  background-color: rgba(255, 185, 0, 0.18);
  color: #b26b00;
  border: 1px solid rgba(255, 185, 0, 0.3);
}

.torrent-name {
  font-size: 13px;
  font-weight: 600;
  color: var(--md-text-primary);
  line-height: 1.3;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  flex: 1;
  min-width: 0;
}

/* 进度条 */
.progress-container {
  margin: 6px 0;
}

.fluent-progress-track {
  width: 100%;
  height: 4px;
  background-color: var(--fluent-bg-subtle);
  border: 1px solid var(--fluent-border-subtle);
  border-radius: 2px;
  overflow: hidden;
}

.fluent-progress-fill {
  height: 100%;
  border-radius: 2px;
  transition: width 0.3s ease;
}

.fill-primary {
  background-color: var(--fluent-accent);
}

.fill-success {
  background-color: #107c41;
}

.fill-warning {
  background-color: #ffb900;
}

.fill-error {
  background-color: #d13438;
}

/* 指标块 */
.metrics-block {
  display: flex;
  flex-direction: column;
  gap: 2px;
  font-size: 11.5px;
}

.metric-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  min-width: 0;
}

.single-metric-line {
  white-space: nowrap;
  overflow: hidden;
}

.metric-group-left {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}


.metric-pct {
  font-size: 12.5px;
  font-weight: 700;
  color: var(--md-text-primary);
}

.metric-divider {
  color: var(--fluent-border-divider);
  font-weight: 600;
}

.metric-size {
  color: var(--md-text-secondary);
  font-size: 11.5px;
}

.metric-group-right {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 11px;
  color: var(--md-text-secondary);
  flex-shrink: 0;
  margin-left: auto;
  white-space: nowrap;
}

.metric-eta {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  color: var(--fluent-accent);
  font-weight: 600;
}

.metric-ratio {
  font-weight: 500;
}

.mini-icon {
  font-size: 13px;
  opacity: 0.85;
}

/* 第二行指标：速度与节点 */
.secondary-row {
  font-size: 11.5px;
}

.metric-speeds {
  display: flex;
  align-items: center;
  gap: 10px;
}

.speed-item {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  font-weight: 600;
}

.speed-arrow {
  font-weight: 700;
}

.speed-down {
  color: #107c41;
}

.speed-up {
  color: #0078d4;
}

.speed-item.inactive {
  color: var(--md-text-secondary);
  font-weight: normal;
  opacity: 0.75;
}

.metric-peers {
  display: inline-flex;
  align-items: center;
  font-size: 11px;
  color: var(--md-text-secondary);
}

.peers-badge {
  display: inline-flex;
  align-items: center;
  gap: 2px;
}

.metric-ratio-downloading {
  color: var(--md-text-secondary);
}

/* 错误通知条 */
.error-notice {
  margin-top: 6px;
  padding: 4px 8px;
  background-color: rgba(209, 52, 56, 0.1);
  border: 1px solid rgba(209, 52, 56, 0.25);
  border-radius: 4px;
  color: #d13438;
  font-size: 11px;
  display: flex;
  align-items: center;
  gap: 4px;
}

.error-text {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

/* 底部操作栏 */
.card-action-bar {
  margin-top: 8px;
  padding-top: 6px;
  border-top: 1px solid var(--fluent-border-subtle);
  display: flex;
  align-items: center;
  gap: 6px;
}

.fluent-pill-btn {
  height: 30px;
  padding: 0 10px;
  border: 1px solid var(--fluent-border-subtle);
  background-color: var(--fluent-bg-subtle);
  color: var(--md-text-primary);
  border-radius: 6px;
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 11.5px;
  font-weight: 500;
  cursor: pointer;
  transition: all 0.15s ease;
}

.fluent-pill-btn:active {
  background-color: var(--fluent-bg-hover);
  transform: scale(0.96);
}

.fluent-pill-btn .btn-icon {
  font-size: 15px;
}

.action-play.btn-start {
  color: #107c41;
  border-color: rgba(16, 124, 65, 0.25);
  background-color: rgba(16, 124, 65, 0.08);
}

.action-play.btn-pause {
  color: #d83b01;
  border-color: rgba(216, 59, 1, 0.25);
  background-color: rgba(216, 59, 1, 0.08);
}

.fluent-pill-btn.btn-custom-props {
  background-color: rgba(3, 169, 244, 0.12);
  color: #0288d1;
  border-color: rgba(3, 169, 244, 0.35);
  position: relative;
}

.fluent-pill-btn.btn-custom-props .btn-icon {
  color: #0288d1;
}

.custom-badge-dot {
  position: absolute;
  top: 3px;
  right: 4px;
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background-color: #0288d1;
  box-shadow: 0 0 0 1.5px var(--fluent-bg-canvas);
}

.fluent-pill-btn.btn-danger {
  margin-left: auto;
  color: #d13438;
  border-color: rgba(209, 52, 56, 0.2);
  background-color: rgba(209, 52, 56, 0.04);
  padding: 0 8px;
}

.fluent-pill-btn.btn-danger:active {
  background-color: rgba(209, 52, 56, 0.12);
}

.prio-pill {
  display: inline-flex;
  align-items: center;
  height: 20px;
  padding: 0 7px;
  border-radius: 10px;
  font-size: 10.5px;
  font-weight: 600;
  line-height: 20px;
  box-sizing: border-box;
  flex-shrink: 0;
  white-space: nowrap;
}

.prio-pill.prio-high {
  color: #c62828;
  background: rgba(198, 40, 40, 0.12);
  border: 1px solid rgba(198, 40, 40, 0.25);
}

.prio-pill.prio-low {
  color: #0288d1;
  background: rgba(3, 169, 244, 0.12);
  border: 1px solid rgba(3, 169, 244, 0.25);
}

@media (max-width: 480px) {
  .metric-peers {
    display: none;
  }
}

@media (max-width: 767px) {
  .fluent-torrent-card {
    border: 0;
    border-bottom: 1px solid var(--fluent-border-subtle);
    border-radius: 0;
    box-shadow: none;
    -webkit-touch-callout: none;
  }
  .fluent-torrent-card.selected {
    background: rgba(0, 120, 212, 0.10);
    box-shadow: inset 3px 0 var(--fluent-accent);
  }
  .card-inner {
    padding: 8px 14px 10px;
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto auto;
    align-items: center;
    gap: 4px 8px;
  }
  .card-header, .metrics-block, .metric-row, .metric-group-left { display: contents; }
  .checkbox-wrapper {
    grid-area: 1 / 1;
    width: 42px;
    height: 44px;
    margin-left: -12px;
    justify-content: center;
  }
  .torrent-name {
    grid-area: 1 / 1 / 2 / -1;
    margin-left: 32px;
    font-size: 14px;
    line-height: 1.4;
    white-space: normal;
    overflow-wrap: anywhere;
    display: -webkit-box;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 2;
  }
  .progress-container { grid-area: 2 / 1 / 3 / -1; margin: 0 0 2px; }
  .fluent-progress-track { border: 0; height: 3px; }
  .fill-success { background: var(--md-success); }
  [data-theme="dark"] .fill-success { background: #6acb92; }
  .header-pills {
    grid-area: 3 / 1;
    margin-left: 0;
    flex-wrap: wrap;
    justify-content: flex-start;
    gap: 2px 6px;
  }
  .status-pill { order: -1; padding: 0; background: transparent; }
  .status-pill:not(.pill-error), .speed-item { color: var(--md-text-secondary); }
  .card-action-bar, .metric-divider, .done-size { display: none; }
  .metric-pct { grid-area: 3 / 3; text-align: right; }
  .metric-size { grid-area: 3 / 2; text-align: right; }
  .metric-speeds { grid-area: 4 / 1; flex-wrap: wrap; gap: 2px 10px; font-size: 12px; }
  .metric-group-right {
    grid-area: 4 / 2 / 5 / -1;
    flex-wrap: wrap;
    justify-content: flex-end;
    max-width: 42vw;
    gap: 2px 8px;
    font-size: 12px;
  }
  .error-notice { grid-column: 1 / -1; margin: 0; }
  .error-text { white-space: normal; overflow-wrap: anywhere; }
}
</style>
