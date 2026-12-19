<template>
  <FluentIcon :name="getStatusIcon(torrent)" class="status-ico" :class="getStatusIconClass(torrent)" />
</template>

<script setup lang="ts">
import { TorrentStatus, type Torrent } from '../../api/types';

defineProps<{ torrent: Torrent }>();

function getStatusIcon(t: Torrent): string {
  if (t.error !== 0) return 'error';
  switch (t.status) {
    case TorrentStatus.DOWNLOAD: return 'arrow_downward';
    case TorrentStatus.SEED: return 'arrow_upward';
    case TorrentStatus.STOPPED: return 'pause';
    case TorrentStatus.CHECK:
    case TorrentStatus.CHECK_WAIT: return 'sync';
    case TorrentStatus.DOWNLOAD_WAIT:
    case TorrentStatus.SEED_WAIT: return 'hourglass_top';
    default: return 'hourglass_empty';
  }
}

function getStatusIconClass(t: Torrent): string {
  if (t.error !== 0) return 'error-color';
  switch (t.status) {
    case TorrentStatus.DOWNLOAD: return 'down-color';
    case TorrentStatus.SEED: return 'up-color';
    case TorrentStatus.STOPPED: return 'pause-color';
    case TorrentStatus.CHECK: return 'check-color';
    case TorrentStatus.DOWNLOAD_WAIT:
    case TorrentStatus.SEED_WAIT: return 'wait-color';
    default: return 'wait-color';
  }
}
</script>

<style scoped>
.status-ico {
  font-size: 17px;
  vertical-align: middle;
}

.down-color {
  color: var(--md-info);
}

.up-color {
  color: var(--md-success);
}

.pause-color {
  color: var(--md-text-secondary);
}

.check-color {
  color: var(--md-warning);
  animation: spin 2s infinite linear;
}

.wait-color {
  color: #ff9800;
}

.error-color {
  color: var(--md-error);
}

@keyframes spin {
  from {
    transform: rotate(0deg);
  }

  to {
    transform: rotate(360deg);
  }
}
</style>
