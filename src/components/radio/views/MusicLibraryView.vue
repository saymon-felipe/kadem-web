<template>
  <section class="music-library-view">
    <header class="library-header">
      <div class="library-title-group">
        <div class="library-icon-badge">
          <font-awesome-icon icon="music" />
        </div>
        <div>
          <h2 class="library-title">Músicas</h2>
          <p class="library-subtitle">
            {{ regularPlaylists.length }} {{ regularPlaylists.length === 1 ? 'playlist' : 'playlists' }}
          </p>
        </div>
      </div>

      <div class="library-actions">
        <button
          type="button"
          class="rf-btn rf-btn-primary"
          @click="$emit('create-playlist')"
        >
          <font-awesome-icon icon="plus" />
          <span>Nova Playlist</span>
        </button>

        <button
          type="button"
          class="rf-btn rf-btn-ghost"
          @click="$emit('open-manage-collections')"
        >
          <font-awesome-icon icon="folder" />
          <span>Coleções</span>
        </button>

        <button
          type="button"
          class="rf-btn rf-btn-ghost"
          @click="$emit('open-insights')"
        >
          <font-awesome-icon icon="gauge-high" />
          <span>Estatísticas</span>
        </button>
      </div>
    </header>

    <!-- Sub-barra: Chips de Coleção + Métrica compacta de Uploads -->
    <div class="library-subbar">
      <div class="collection-chips-bar" role="group" aria-label="Filtrar playlists por coleção">
        <button
          type="button"
          class="collection-chip"
          :class="{ active: selectedCollectionId === 'all' }"
          @click="selectedCollectionId = 'all'"
        >
          Todas
        </button>
        <button
          type="button"
          class="collection-chip"
          :class="{ active: selectedCollectionId === 'uncategorized' }"
          @click="selectedCollectionId = 'uncategorized'"
        >
          Sem pasta
        </button>
        <button
          v-for="col in musicCollections"
          :key="col.id"
          type="button"
          class="collection-chip"
          :class="{ active: String(selectedCollectionId) === String(col.id) }"
          @click="selectedCollectionId = col.id"
        >
          <span
            class="chip-dot"
            :style="{ backgroundColor: col.color || 'var(--blue)' }"
          ></span>
          <span>{{ col.name }}</span>
        </button>
      </div>

      <div class="storage-meter" :title="storageTooltip">
        <font-awesome-icon icon="cloud-arrow-up" class="storage-icon" />
        <span class="storage-label">Uploads</span>
        <div class="storage-bar-track" aria-hidden="true">
          <div
            class="storage-bar-fill"
            :class="storageStatusClass"
            :style="{ width: `${storagePercent}%` }"
          ></div>
        </div>
        <span class="storage-ratio">{{ storageSummaryText }}</span>
      </div>
    </div>

    <div class="library-scroll custom-scrollbar">
      <!-- Destaque: Músicas Curtidas -->
      <button
        type="button"
        class="liked-featured-card"
        @click="$emit('open-playlist', likedPlaylistPayload)"
      >
        <div class="liked-icon-circle">
          <font-awesome-icon icon="heart" />
        </div>
        <div class="liked-meta">
          <span class="liked-eyebrow">Coleção especial</span>
          <h3 class="liked-title">Músicas Curtidas</h3>
          <p class="liked-count">
            {{ likedCount === 1 ? '1 faixa curtida' : `${likedCount} faixas curtidas` }}
          </p>
        </div>
        <div class="liked-play-cue">
          <font-awesome-icon icon="play" />
        </div>
      </button>

      <!-- Grade de Playlists -->
      <div class="playlists-section-header">
        <h3>Suas Playlists</h3>
        <span class="playlists-count">{{ filteredPlaylists.length }}</span>
      </div>

      <div v-if="filteredPlaylists.length === 0" class="empty-state">
        <div class="empty-icon-circle">
          <font-awesome-icon icon="music" />
        </div>
        <h3>{{ selectedCollectionId === 'all' ? 'Nenhuma playlist criada' : 'Nenhuma playlist nesta coleção' }}</h3>
        <p>
          {{
            selectedCollectionId === 'all'
              ? 'Crie uma playlist para organizar suas músicas favoritas e uploads.'
              : 'Atribua playlists a esta pasta usando o menu em cada playlist.'
          }}
        </p>
        <button
          v-if="selectedCollectionId === 'all'"
          type="button"
          class="rf-btn rf-btn-primary"
          @click="$emit('create-playlist')"
        >
          <font-awesome-icon icon="plus" />
          <span>Nova Playlist</span>
        </button>
        <button
          v-else
          type="button"
          class="rf-btn rf-btn-ghost"
          @click="selectedCollectionId = 'all'"
        >
          Ver todas
        </button>
      </div>

      <div v-else class="playlists-grid">
        <article
          v-for="pl in filteredPlaylists"
          :key="pl.local_id || pl.id"
          class="playlist-card"
          :class="{ 'is-menu-open': openMenuId === playlistKey(pl) }"
          @click="$emit('open-playlist', pl)"
        >
          <div class="pl-cover-wrap">
            <img
              :src="pl.cover || defaultMusicCover"
              :alt="decode_html_entities(pl.name)"
              class="pl-cover"
              loading="lazy"
            />
            <span
              v-if="collectionForPlaylist(pl)"
              class="pl-collection-pill"
            >
              <span
                class="chip-dot"
                :style="{ backgroundColor: collectionForPlaylist(pl).color || 'var(--blue)' }"
              ></span>
              <span>{{ collectionForPlaylist(pl).name }}</span>
            </span>

            <!-- Menu discreto para atribuir coleção -->
            <div class="pl-menu-anchor" @click.stop>
              <button
                type="button"
                class="pl-menu-trigger"
                title="Atribuir coleção"
                aria-label="Opções da playlist"
                @click="togglePlaylistMenu(pl)"
              >
                <font-awesome-icon icon="ellipsis-vertical" />
              </button>

              <Transition name="dropdown">
                <div
                  v-if="openMenuId === playlistKey(pl)"
                  class="pl-menu-popover glass"
                >
                  <div class="popover-title">Mover para coleção</div>
                  <button
                    type="button"
                    class="popover-item"
                    :class="{ active: !pl.collection_id }"
                    @click="assignPlaylistCollection(pl, null)"
                  >
                    <font-awesome-icon icon="folder" />
                    <span>Sem pasta</span>
                    <font-awesome-icon v-if="!pl.collection_id" icon="check" class="item-check" />
                  </button>

                  <button
                    v-for="col in musicCollections"
                    :key="col.id"
                    type="button"
                    class="popover-item"
                    :class="{ active: String(pl.collection_id) === String(col.id) }"
                    @click="assignPlaylistCollection(pl, col.id)"
                  >
                    <span
                      class="chip-dot"
                      :style="{ backgroundColor: col.color || 'var(--blue)' }"
                    ></span>
                    <span class="popover-item-label">{{ col.name }}</span>
                    <font-awesome-icon
                      v-if="String(pl.collection_id) === String(col.id)"
                      icon="check"
                      class="item-check"
                    />
                  </button>

                  <div class="popover-divider"></div>
                  <button
                    type="button"
                    class="popover-item is-manage"
                    @click="openManageFromMenu"
                  >
                    <font-awesome-icon icon="folder-plus" />
                    <span>Gerenciar coleções</span>
                  </button>
                </div>
              </Transition>
            </div>
          </div>

          <div class="pl-card-body">
            <h4 class="pl-title" :title="decode_html_entities(pl.name)">
              {{ decode_html_entities(pl.name) }}
            </h4>
            <span class="pl-track-count">
              {{ trackCountLabel(pl) }}
            </span>
          </div>
        </article>
      </div>
    </div>
  </section>
</template>

<script>
import { usePodcastsStore } from '@/stores/podcasts';
import { useRadioStore } from '@/stores/radio';
import { useAppStore } from '@/stores/app';
import { radioRepository, syncQueueRepository } from '@/services/localData';
import { syncService } from '@/services/syncService';
import { decode_html_entities } from '@/utils/string_helpers';
import defaultMusicCover from '@/assets/images/kadem-default-music.jpg';

function formatMegabytes(bytes) {
  const value = Math.max(0, Number(bytes) || 0);
  const mb = value / (1024 * 1024);
  if (mb < 10) return `${mb.toFixed(1)} MB`;
  return `${Math.round(mb)} MB`;
}

export default {
  name: 'MusicLibraryView',
  props: {
    playlists: { type: Array, default: () => [] },
    likedCount: { type: Number, default: 0 },
    uploadUsageBytes: { type: Number, default: 0 },
    uploadQuotaBytes: { type: Number, default: 0 },
  },
  emits: ['open-playlist', 'create-playlist', 'open-manage-collections', 'open-insights'],
  setup() {
    return {
      podcasts: usePodcastsStore(),
      radio: useRadioStore(),
      app: useAppStore(),
    };
  },
  data() {
    return {
      defaultMusicCover,
      selectedCollectionId: 'all',
      openMenuId: null,
    };
  },
  computed: {
    musicCollections() {
      return (this.podcasts.collections || []).filter(
        (col) => !col.scope || col.scope === 'all' || col.scope === 'music',
      );
    },
    collectionsMap() {
      const map = new Map();
      for (const col of this.podcasts.collections || []) {
        if (col?.id != null) map.set(String(col.id), col);
      }
      return map;
    },
    regularPlaylists() {
      return (this.playlists || []).filter(
        (pl) => pl && !pl.is_liked_playlist && pl.local_id !== 'liked',
      );
    },
    filteredPlaylists() {
      if (this.selectedCollectionId === 'all') return this.regularPlaylists;
      if (this.selectedCollectionId === 'uncategorized') {
        return this.regularPlaylists.filter((pl) => !pl.collection_id);
      }
      return this.regularPlaylists.filter(
        (pl) => String(pl.collection_id) === String(this.selectedCollectionId),
      );
    },
    likedPlaylistPayload() {
      return {
        local_id: 'liked',
        id: 'liked',
        is_liked_playlist: true,
        name: 'Músicas Curtidas',
      };
    },
    storagePercent() {
      if (!this.uploadQuotaBytes || this.uploadQuotaBytes <= 0) return 0;
      return Math.min(100, Math.round((this.uploadUsageBytes / this.uploadQuotaBytes) * 100));
    },
    storageStatusClass() {
      if (this.storagePercent >= 95) return 'is-danger';
      if (this.storagePercent >= 80) return 'is-warning';
      return '';
    },
    storageSummaryText() {
      const used = formatMegabytes(this.uploadUsageBytes);
      if (!this.uploadQuotaBytes || this.uploadQuotaBytes <= 0) return used;
      return `${used} / ${formatMegabytes(this.uploadQuotaBytes)}`;
    },
    storageTooltip() {
      if (this.uploadQuotaBytes > 0) {
        return `Armazenamento de uploads: ${this.storagePercent}% utilizado (${this.storageSummaryText})`;
      }
      return `Espaço utilizado por arquivos de áudio enviados (${this.storageSummaryText})`;
    },
  },
  mounted() {
    window.addEventListener('click', this.closeMenus);
  },
  beforeUnmount() {
    window.removeEventListener('click', this.closeMenus);
  },
  methods: {
    decode_html_entities,
    playlistKey(pl) {
      return String(pl?.local_id ?? pl?.id ?? '');
    },
    closeMenus() {
      this.openMenuId = null;
    },
    togglePlaylistMenu(pl) {
      const key = this.playlistKey(pl);
      this.openMenuId = this.openMenuId === key ? null : key;
    },
    collectionForPlaylist(pl) {
      if (!pl?.collection_id) return null;
      return this.collectionsMap.get(String(pl.collection_id)) || null;
    },
    trackCountLabel(pl) {
      const count = Array.isArray(pl?.tracks)
        ? pl.tracks.length
        : Number(pl?.track_count ?? 0);
      if (count === 0) return 'Nenhuma faixa';
      return count === 1 ? '1 faixa' : `${count} faixas`;
    },
    openManageFromMenu() {
      this.openMenuId = null;
      this.$emit('open-manage-collections');
    },
    async assignPlaylistCollection(pl, collectionId) {
      this.openMenuId = null;
      const normalized = collectionId || null;
      if ((pl.collection_id || null) === normalized) return;

      const previous = pl.collection_id ?? null;
      const timestamp = new Date().toISOString();

      const storeIdx = this.radio.playlists.findIndex(
        (item) => (pl.local_id && item.local_id === pl.local_id) || (pl.id && item.id === pl.id),
      );
      if (storeIdx !== -1) {
        this.radio.playlists[storeIdx] = {
          ...this.radio.playlists[storeIdx],
          collection_id: normalized,
          updated_at: timestamp,
        };
      }

      try {
        if (pl.local_id) {
          await radioRepository.updateLocalPlaylist(pl.local_id, {
            collection_id: normalized,
          });
        }
        await syncQueueRepository.addSyncQueueTask({
          type: 'SYNC_PLAYLIST_CHANGE',
          payload: {
            playlist_id: pl.id,
            localId: pl.local_id,
            field: 'collection_id',
            value: normalized,
            timestamp,
          },
          timestamp,
        });
        syncService.processSyncQueue();
        this.app.showToast({ message: 'Coleção da playlist atualizada.', type: 'success' });
      } catch (err) {
        if (storeIdx !== -1) {
          this.radio.playlists[storeIdx] = {
            ...this.radio.playlists[storeIdx],
            collection_id: previous,
          };
        }
        this.app.showToast({
          message: err?.message || 'Erro ao mover playlist.',
          type: 'error',
        });
      }
    },
  },
};
</script>

<style scoped>
.music-library-view {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
  height: 100%;
  min-height: 0;
  color: var(--text-primary);
}

.library-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-4);
  flex-wrap: wrap;
}

.library-title-group {
  display: flex;
  align-items: center;
  gap: var(--space-3);
}

.library-icon-badge {
  width: 44px;
  height: 44px;
  border-radius: var(--radius-md);
  background: linear-gradient(135deg, var(--blue), var(--ai-accent));
  color: #ffffff;
  display: grid;
  place-items: center;
  font-size: 1.15rem;
  flex-shrink: 0;
  box-shadow: var(--shadow-xs);
}

.library-title {
  margin: 0;
  font-size: var(--fontsize-md);
  font-weight: 700;
  color: var(--text-primary);
  line-height: 1.2;
}

.library-subtitle {
  margin: 2px 0 0;
  font-size: var(--fontsize-xs);
  color: var(--text-muted);
}

.library-actions {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  flex-wrap: wrap;
}

.rf-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: var(--space-2);
  height: 36px;
  padding: 0 var(--space-4);
  border-radius: var(--radius-sm);
  border: 1px solid transparent;
  font-size: 0.84rem;
  font-weight: 600;
  cursor: pointer;
  white-space: nowrap;
  transition:
    background var(--transition-fast),
    border-color var(--transition-fast),
    filter var(--transition-fast),
    transform var(--transition-fast);
}

.rf-btn:active:not(:disabled) {
  transform: scale(0.97);
}

.rf-btn-primary {
  background: var(--blue);
  color: #ffffff;
}

.rf-btn-primary:hover {
  filter: brightness(1.08);
  transform: translateY(-1px);
}

.rf-btn-ghost {
  background: var(--surface-1);
  color: var(--text-primary);
  border-color: var(--glass-border);
}

.rf-btn-ghost:hover {
  background: var(--surface-2);
}

/* Sub-barra: Chips de Coleção + Métrica de Armazenamento */
.library-subbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-3);
  flex-wrap: wrap;
  padding-bottom: var(--space-3);
  border-bottom: 1px solid var(--glass-border);
}

.collection-chips-bar {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  flex-wrap: wrap;
}

.collection-chip {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 32px;
  padding: 0 var(--space-4);
  border-radius: var(--radius-pill);
  border: 1px solid var(--glass-border);
  background: transparent;
  color: var(--text-secondary);
  font-size: 0.82rem;
  font-weight: 600;
  cursor: pointer;
  transition:
    background var(--transition-fast),
    color var(--transition-fast),
    border-color var(--transition-fast),
    transform var(--transition-fast);
}

.collection-chip:hover {
  background: var(--surface-2);
  color: var(--text-primary);
}

.collection-chip:active {
  transform: scale(0.97);
}

.collection-chip.active {
  background: var(--blue);
  border-color: var(--blue);
  color: #ffffff;
}

.chip-dot {
  width: 8px;
  height: 8px;
  border-radius: var(--radius-full);
  flex-shrink: 0;
}

/* Barra de métrica compacta de Uploads */
.storage-meter {
  display: inline-flex;
  align-items: center;
  gap: var(--space-2);
  height: 30px;
  padding: 0 var(--space-3);
  border-radius: var(--radius-pill);
  background: var(--surface-1);
  color: var(--text-secondary);
  font-size: 0.76rem;
  flex-shrink: 0;
}

.storage-icon {
  color: var(--blue);
  font-size: 0.82rem;
}

.storage-label {
  font-weight: 600;
  color: var(--text-muted);
}

.storage-bar-track {
  width: 72px;
  height: 5px;
  border-radius: var(--radius-pill);
  background: var(--surface-3);
  overflow: hidden;
}

.storage-bar-fill {
  height: 100%;
  border-radius: var(--radius-pill);
  background: linear-gradient(90deg, var(--blue), var(--ai-accent));
  transition: width var(--transition-base);
}

.storage-bar-fill.is-warning {
  background: var(--amber);
}

.storage-bar-fill.is-danger {
  background: var(--red);
}

.storage-ratio {
  font-weight: 700;
  color: var(--text-primary);
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

.library-scroll {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
  padding-right: 2px;
}

/* Card de Destaque: Músicas Curtidas */
.liked-featured-card {
  display: flex;
  align-items: center;
  gap: var(--space-4);
  padding: var(--space-4) var(--space-5);
  border-radius: var(--radius-md);
  border: none;
  background: linear-gradient(135deg, var(--blue), var(--ai-accent));
  color: #ffffff;
  text-align: left;
  cursor: pointer;
  box-shadow: var(--shadow-card);
  transition:
    transform var(--transition-spring),
    filter var(--transition-fast),
    box-shadow var(--transition-fast);
}

.liked-featured-card:hover {
  transform: translateY(-2px);
  filter: brightness(1.05);
  box-shadow: var(--shadow-elevated);
}

.liked-featured-card:active {
  transform: scale(0.97);
}

.liked-icon-circle {
  width: 48px;
  height: 48px;
  border-radius: var(--radius-md);
  background: rgba(255, 255, 255, 0.2);
  display: grid;
  place-items: center;
  font-size: 1.25rem;
  flex-shrink: 0;
}

.liked-meta {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.liked-eyebrow {
  font-size: 0.7rem;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  opacity: 0.85;
}

.liked-title {
  margin: 0;
  font-size: 1.1rem;
  font-weight: 700;
  color: #ffffff;
}

.liked-count {
  margin: 0;
  font-size: 0.84rem;
  opacity: 0.92;
}

.liked-play-cue {
  width: 38px;
  height: 38px;
  border-radius: var(--radius-full);
  background: rgba(255, 255, 255, 0.22);
  display: grid;
  place-items: center;
  font-size: 0.92rem;
  flex-shrink: 0;
}

/* Grade de Playlists (tiles limpos sem borda 1px dura) */
.playlists-section-header {
  display: flex;
  align-items: center;
  gap: var(--space-2);
}

.playlists-section-header h3 {
  margin: 0;
  font-size: 0.98rem;
  font-weight: 700;
  color: var(--text-primary);
}

.playlists-count {
  padding: 1px 8px;
  border-radius: var(--radius-pill);
  background: var(--surface-2);
  color: var(--text-muted);
  font-size: 0.75rem;
  font-weight: 700;
}

.playlists-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(170px, 1fr));
  gap: var(--space-3);
}

.playlist-card {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
  padding: var(--space-3);
  border-radius: var(--radius-md);
  background: transparent;
  cursor: pointer;
  transition:
    background var(--transition-fast),
    transform var(--transition-spring);
}

.playlist-card:hover {
  background: var(--surface-2);
}

.playlist-card:active {
  transform: scale(0.97);
}

.pl-cover-wrap {
  position: relative;
  width: 100%;
  aspect-ratio: 1 / 1;
  border-radius: var(--radius-md);
  overflow: visible;
  background: var(--surface-2);
  box-shadow: var(--shadow-xs);
  transition:
    transform var(--transition-spring),
    box-shadow var(--transition-spring);
}

.playlist-card:hover .pl-cover-wrap {
  transform: translateY(-3px);
  box-shadow: var(--shadow-card);
}

.pl-cover {
  width: 100%;
  height: 100%;
  object-fit: cover;
  border-radius: var(--radius-md);
  display: block;
}

.pl-collection-pill {
  position: absolute;
  bottom: 8px;
  left: 8px;
  max-width: calc(100% - 16px);
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 3px 8px;
  border-radius: var(--radius-pill);
  background: var(--glass-bg);
  backdrop-filter: var(--glass-blur);
  border: 1px solid var(--glass-border);
  font-size: 0.7rem;
  font-weight: 600;
  color: var(--text-primary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.pl-menu-anchor {
  position: absolute;
  top: 8px;
  right: 8px;
}

.pl-menu-trigger {
  width: 30px;
  height: 30px;
  border-radius: var(--radius-full);
  border: 1px solid var(--glass-border);
  background: var(--glass-bg);
  backdrop-filter: var(--glass-blur);
  color: var(--text-primary);
  display: grid;
  place-items: center;
  cursor: pointer;
  opacity: 0.72;
  transition:
    opacity var(--transition-fast),
    background var(--transition-fast),
    transform var(--transition-fast);
}

.playlist-card:hover .pl-menu-trigger,
.playlist-card.is-menu-open .pl-menu-trigger,
.pl-menu-trigger:focus-visible {
  opacity: 1;
}

.pl-menu-trigger:hover {
  background: var(--surface-0);
  transform: scale(1.05);
}

.pl-menu-trigger:active {
  transform: scale(0.97);
}

.pl-menu-popover {
  position: absolute;
  top: 36px;
  right: 0;
  width: 210px;
  padding: var(--space-2);
  border-radius: var(--radius-md);
  box-shadow: var(--shadow-float);
  z-index: 30;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.popover-title {
  padding: 6px 8px;
  font-size: 0.72rem;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  color: var(--text-muted);
}

.popover-item {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  width: 100%;
  padding: 7px 10px;
  border: none;
  border-radius: var(--radius-sm);
  background: transparent;
  color: var(--text-primary);
  font-size: 0.82rem;
  font-weight: 500;
  text-align: left;
  cursor: pointer;
  transition: background var(--transition-fast), transform var(--transition-fast);
}

.popover-item:hover {
  background: var(--surface-2);
}

.popover-item:active {
  transform: scale(0.97);
}

.popover-item.active {
  background: var(--surface-2);
  color: var(--blue);
  font-weight: 600;
}

.popover-item.is-manage {
  color: var(--blue);
  font-weight: 600;
}

.popover-item-label {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.item-check {
  margin-left: auto;
  font-size: 0.75rem;
}

.popover-divider {
  height: 1px;
  background: var(--glass-border);
  margin: 4px 0;
}

.pl-card-body {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}

.pl-title {
  margin: 0;
  font-size: 0.92rem;
  font-weight: 700;
  color: var(--text-primary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.pl-track-count {
  font-size: 0.78rem;
  color: var(--text-muted);
}

/* Empty State limpo sem .glass */
.empty-state {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  text-align: center;
  gap: var(--space-3);
  padding: var(--space-10) var(--space-5);
  border-radius: var(--radius-lg);
}

.empty-icon-circle {
  width: 58px;
  height: 58px;
  border-radius: var(--radius-full);
  background: var(--surface-2);
  color: var(--blue);
  font-size: 1.5rem;
  display: grid;
  place-items: center;
}

.empty-state h3 {
  margin: 0;
  font-size: 1.05rem;
  color: var(--text-primary);
}

.empty-state p {
  margin: 0;
  max-width: 420px;
  font-size: 0.88rem;
  color: var(--text-muted);
  line-height: 1.5;
}

@media (hover: none) {
  .pl-menu-trigger {
    opacity: 1;
  }
}

@media (max-width: 540px) {
  .playlists-grid {
    grid-template-columns: repeat(auto-fill, minmax(145px, 1fr));
    gap: var(--space-2);
  }
}
</style>
