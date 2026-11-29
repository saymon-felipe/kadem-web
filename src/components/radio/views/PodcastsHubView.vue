<template>
  <section class="podcasts-hub">
    <header class="hub-header">
      <div class="hub-title-group">
        <div class="hub-icon-badge">
          <font-awesome-icon icon="podcast" />
        </div>
        <div>
          <h2 class="hub-title">Podcasts &amp; Criadores</h2>
          <p class="hub-subtitle">
            {{ podcasts.subscriptions.length }} {{ podcasts.subscriptions.length === 1 ? 'show seguido' : 'shows seguidos' }}
            <span v-if="podcasts.inbox_unplayed_count > 0">
              • {{ podcasts.inbox_unplayed_count }} {{ podcasts.inbox_unplayed_count === 1 ? 'novo episódio' : 'novos episódios' }}
            </span>
          </p>
        </div>
      </div>

      <div class="hub-actions">
        <button
          type="button"
          class="rf-btn rf-btn-primary"
          @click="$emit('open-add-podcast')"
        >
          <font-awesome-icon icon="plus" />
          <span>Adicionar Podcast</span>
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
          v-if="activeTab !== 'shows' && displayedEpisodes.length > 0"
          type="button"
          class="rf-btn rf-btn-ghost"
          :disabled="isBatchDownloading || pendingDownloadEpisodes.length === 0"
          :title="pendingDownloadEpisodes.length === 0 ? 'Todos os episódios desta lista já estão baixados' : 'Baixar todos os episódios desta lista para ouvir offline'"
          @click="handleDownloadAll"
        >
          <font-awesome-icon
            :icon="isBatchDownloading ? 'spinner' : (pendingDownloadEpisodes.length === 0 ? 'circle-check' : 'download')"
            :spin="isBatchDownloading"
          />
          <span v-if="isBatchDownloading">
            Baixando {{ batchProgress.done }}/{{ batchProgress.total }}...
          </span>
          <span v-else-if="pendingDownloadEpisodes.length === 0">Todos baixados</span>
          <span v-else>Baixar todos ({{ pendingDownloadEpisodes.length }})</span>
        </button>

        <button
          type="button"
          class="rf-btn rf-btn-ghost"
          :disabled="podcasts.is_syncing"
          title="Sincronizar feeds"
          @click="handleSyncFeeds"
        >
          <font-awesome-icon
            :icon="podcasts.is_syncing ? 'spinner' : 'arrows-rotate'"
            :spin="podcasts.is_syncing"
          />
          <span>{{ podcasts.is_syncing ? 'Sincronizando...' : 'Sincronizar' }}</span>
        </button>
      </div>
    </header>

    <KademTabs
      v-model="activeTab"
      :tabs="hubTabs"
      aria-label="Seções de podcasts"
    />

    <!-- Conteúdo por aba -->
    <div class="hub-content custom-scrollbar">
      <Transition name="fade-switch" mode="out-in">
        <!-- Abas de Episódios (Novos, Em andamento, Salvos & Baixados) -->
        <div v-if="activeTab !== 'shows'" :key="activeTab" class="hub-tab-panel">
          <div v-if="displayedEpisodes.length === 0" class="empty-state">
            <div class="empty-icon-circle">
              <font-awesome-icon :icon="emptyStateConfig.icon" />
            </div>
            <h3>{{ emptyStateConfig.title }}</h3>
            <p>{{ emptyStateConfig.description }}</p>
            <button
              v-if="podcasts.subscriptions.length === 0"
              type="button"
              class="rf-btn rf-btn-primary"
              @click="$emit('open-add-podcast')"
            >
              <font-awesome-icon icon="plus" />
              <span>Adicionar Podcast</span>
            </button>
          </div>

          <div v-else class="episodes-list">
            <article
              v-for="ep in displayedEpisodes"
              :key="ep.id"
              class="episode-row"
              :class="{
                'is-active': isEpisodeActive(ep),
                'is-playing': isEpisodePlaying(ep),
                'is-completed': isEpisodeCompleted(ep),
              }"
            >
              <button
                type="button"
                class="episode-cover-wrap"
                :aria-label="isEpisodePlaying(ep) ? `Pausar ${decode_html_entities(ep.title)}` : `Tocar ${decode_html_entities(ep.title)}`"
                @click="handlePlayEpisode(ep)"
              >
                <img
                  :src="episodeArtwork(ep)"
                  :alt="decode_html_entities(ep.title)"
                  class="episode-cover"
                  loading="lazy"
                />
                <span class="source-badge" :class="ep.source_type === 'youtube' ? 'is-yt' : 'is-rss'">
                  {{ ep.source_type === 'youtube' ? 'YT' : 'RSS' }}
                </span>
                <div v-if="isEpisodePlaying(ep)" class="cover-eq-overlay" aria-hidden="true">
                  <div class="equalizer-bars">
                    <span></span>
                    <span></span>
                    <span></span>
                  </div>
                </div>
                <div class="cover-play-overlay">
                  <font-awesome-icon :icon="isEpisodePlaying(ep) ? 'pause' : 'play'" />
                </div>
              </button>

              <div class="episode-body">
                <div class="episode-top-row">
                  <button
                    type="button"
                    class="episode-show-link"
                    @click="emitOpenShowFromEpisode(ep)"
                  >
                    {{ decode_html_entities(episodeShowTitle(ep)) }}
                  </button>
                  <span class="meta-dot">•</span>
                  <span class="episode-date">{{ formatEpisodeDate(ep.published_at) }}</span>
                  <span v-if="ep.duration_seconds > 0" class="meta-dot">•</span>
                  <span v-if="ep.duration_seconds > 0" class="episode-duration">
                    <font-awesome-icon icon="clock" />
                    {{ formatDuration(ep.duration_seconds) }}
                  </span>
                </div>

                <div class="episode-title-row">
                  <div
                    v-if="isEpisodePlaying(ep)"
                    class="inline-equalizer"
                    aria-label="Tocando agora"
                  >
                    <span></span>
                    <span></span>
                    <span></span>
                  </div>
                  <h3
                    class="episode-title"
                    :title="decode_html_entities(ep.title)"
                    @click="handlePlayEpisode(ep)"
                  >
                    {{ decode_html_entities(ep.title) }}
                  </h3>
                  <YoutubePlaybackBadge
                    v-if="ep.source_type === 'youtube' && !isEpisodeDownloaded(ep)"
                    compact
                    placement="bottom"
                  />
                </div>

                <!-- Progresso real inline -->
                <div v-if="hasEpisodeProgress(ep)" class="episode-progress-row">
                  <div class="progress-track">
                    <div
                      class="progress-fill"
                      :style="{ width: `${episodeProgressPercent(ep)}%` }"
                    ></div>
                  </div>
                  <span class="progress-label">
                    <template v-if="isEpisodeCompleted(ep)">Concluído</template>
                    <template v-else-if="remainingMinutesLabel(ep)">
                      {{ remainingMinutesLabel(ep) }}
                    </template>
                    <template v-else>{{ episodeProgressPercent(ep) }}%</template>
                  </span>
                </div>
              </div>

              <!-- Ações editoriais -->
              <div class="episode-actions">
                <button
                  type="button"
                  class="ep-btn ep-btn-play"
                  :class="{ playing: isEpisodePlaying(ep) }"
                  :title="isEpisodePlaying(ep) ? 'Pausar' : 'Tocar'"
                  @click="handlePlayEpisode(ep)"
                >
                  <font-awesome-icon :icon="isEpisodePlaying(ep) ? 'pause' : 'play'" />
                  <span>{{ isEpisodePlaying(ep) ? 'Pausar' : 'Tocar' }}</span>
                </button>

                <button
                  type="button"
                  class="ep-btn ep-icon-btn"
                  title="Adicionar à fila"
                  aria-label="Adicionar à fila"
                  @click="handleAddToQueue(ep)"
                >
                  <font-awesome-icon icon="list-ul" />
                </button>

                <button
                  type="button"
                  class="ep-btn ep-icon-btn"
                  :class="{ 'is-saved': isEpisodeSaved(ep) }"
                  :title="isEpisodeSaved(ep) ? 'Remover dos salvos' : 'Salvar episódio'"
                  :aria-label="isEpisodeSaved(ep) ? 'Remover dos salvos' : 'Salvar episódio'"
                  @click="podcasts.toggleSaveEpisode(ep)"
                >
                  <font-awesome-icon icon="bookmark" />
                </button>

                <button
                  type="button"
                  class="ep-btn ep-icon-btn"
                  :class="{ 'is-done': isEpisodeCompleted(ep) }"
                  :title="isEpisodeCompleted(ep) ? 'Marcar como não ouvido' : 'Marcar como concluído'"
                  :aria-label="isEpisodeCompleted(ep) ? 'Marcar como não ouvido' : 'Marcar como concluído'"
                  @click="podcasts.markEpisodeCompleted(ep, !isEpisodeCompleted(ep))"
                >
                  <font-awesome-icon :icon="isEpisodeCompleted(ep) ? 'check-double' : 'check'" />
                </button>

                <button
                  type="button"
                  class="ep-btn ep-icon-btn"
                  :class="{ 'is-offline': isEpisodeDownloaded(ep) }"
                  :disabled="isEpisodeDownloading(ep)"
                  :title="downloadButtonTitle(ep)"
                  :aria-label="downloadButtonTitle(ep)"
                  @click="handleToggleDownload(ep)"
                >
                  <DownloadProgressRing
                    v-if="isEpisodeDownloading(ep)"
                    :progress="downloadProgress(ep)"
                    :size="18"
                  />
                  <font-awesome-icon
                    v-else-if="isEpisodeDownloaded(ep)"
                    icon="circle-check"
                  />
                  <font-awesome-icon v-else icon="download" />
                </button>
              </div>
            </article>
          </div>
        </div>

        <!-- Aba Meus Shows -->
        <div v-else key="shows" class="hub-tab-panel">
          <!-- Chips de filtro por Coleção -->
          <div class="collection-chips-bar" role="group" aria-label="Filtrar por coleção">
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
              v-for="col in podcastCollections"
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

          <div v-if="filteredSubscriptions.length === 0" class="empty-state">
            <div class="empty-icon-circle">
              <font-awesome-icon icon="podcast" />
            </div>
            <h3>{{ selectedCollectionId === 'all' ? 'Nenhum show seguido ainda' : 'Nenhum show nesta coleção' }}</h3>
            <p>
              {{
                selectedCollectionId === 'all'
                  ? 'Adicione feeds RSS ou canais do YouTube para acompanhar novos episódios.'
                  : 'Altere o filtro acima ou mova algum show para esta pasta.'
              }}
            </p>
            <button
              v-if="selectedCollectionId === 'all'"
              type="button"
              class="rf-btn rf-btn-primary"
              @click="$emit('open-add-podcast')"
            >
              <font-awesome-icon icon="plus" />
              <span>Adicionar Podcast</span>
            </button>
            <button
              v-else
              type="button"
              class="rf-btn rf-btn-ghost"
              @click="selectedCollectionId = 'all'"
            >
              Ver todas as coleções
            </button>
          </div>

          <div v-else class="shows-grid">
            <article
              v-for="sub in filteredSubscriptions"
              :key="sub.show_id"
              class="show-card"
              @click="$emit('open-show', sub)"
            >
              <div class="show-cover-wrap">
                <img
                  :src="sub.artwork_url || defaultMusicCover"
                  :alt="decode_html_entities(sub.title)"
                  class="show-cover"
                  loading="lazy"
                />
                <span
                  class="show-source-badge"
                  :class="sub.source_type === 'rss' ? 'is-rss' : 'is-yt'"
                >
                  {{ sub.source_type === 'rss' ? 'RSS' : 'YouTube' }}
                </span>
                <span v-if="sub.unplayed_count > 0" class="unplayed-badge">
                  {{ sub.unplayed_count }}
                </span>
              </div>

              <div class="show-card-body">
                <h3 class="show-title" :title="decode_html_entities(sub.title)">
                  {{ decode_html_entities(sub.title) }}
                </h3>

                <button
                  v-if="sub.author"
                  type="button"
                  class="show-author-link"
                  @click.stop="emitOpenCreatorFromShow(sub)"
                >
                  {{ decode_html_entities(sub.author) }}
                </button>

                <div v-if="collectionForShow(sub)" class="show-collection-tag">
                  <span
                    class="chip-dot"
                    :style="{ backgroundColor: collectionForShow(sub).color || 'var(--blue)' }"
                  ></span>
                  <span>{{ collectionForShow(sub).name }}</span>
                </div>
              </div>
            </article>
          </div>

          <!-- Seção compacta de Criadores Seguidos -->
          <section v-if="filteredCreators.length > 0" class="creators-section">
            <div class="creators-section-header">
              <font-awesome-icon icon="users" />
              <h3>Criadores Seguidos</h3>
              <span class="creators-count">{{ filteredCreators.length }}</span>
            </div>

            <div class="creators-grid">
              <button
                v-for="creator in filteredCreators"
                :key="creator.id || `${creator.source_type}:${creator.external_id}`"
                type="button"
                class="creator-pill-card"
                @click="$emit('open-creator', creator)"
              >
                <img
                  :src="creator.avatar_url || defaultMusicCover"
                  :alt="decode_html_entities(creator.name)"
                  class="creator-avatar"
                  loading="lazy"
                />
                <div class="creator-info">
                  <strong>{{ decode_html_entities(creator.name) }}</strong>
                  <span>{{ creator.source_type === 'youtube_channel' ? 'YouTube' : 'RSS' }}</span>
                </div>
              </button>
            </div>
          </section>
        </div>
      </Transition>
    </div>
  </section>
</template>

<script>
import KademTabs from '@/components/ui/KademTabs.vue';
import YoutubePlaybackBadge from '../player/YoutubePlaybackBadge.vue';
import DownloadProgressRing from '../player/DownloadProgressRing.vue';
import { usePodcastsStore } from '@/stores/podcasts';
import { useRadioStore } from '@/stores/radio';
import { usePlayerStore } from '@/stores/player';
import { useAppStore } from '@/stores/app';
import { decode_html_entities } from '@/utils/string_helpers';
import defaultMusicCover from '@/assets/images/kadem-default-music.jpg';

export default {
  name: 'PodcastsHubView',
  components: { KademTabs, YoutubePlaybackBadge, DownloadProgressRing },
  emits: ['open-show', 'open-creator', 'open-add-podcast', 'open-manage-collections'],
  setup() {
    return {
      podcasts: usePodcastsStore(),
      radio: useRadioStore(),
      player: usePlayerStore(),
      app: useAppStore(),
    };
  },
  data() {
    return {
      defaultMusicCover,
      activeTab: 'inbox',
      selectedCollectionId: 'all',
      isBatchDownloading: false,
      batchProgress: { done: 0, total: 0 },
    };
  },
  computed: {
    hubTabs() {
      return [
        {
          id: 'inbox',
          label: 'Novos',
          icon: 'inbox',
          badge: this.podcasts.inbox_unplayed_count || undefined,
        },
        {
          id: 'in_progress',
          label: 'Em andamento',
          icon: 'headphones',
          badge: this.inProgressEpisodes.length || undefined,
        },
        {
          id: 'shows',
          label: 'Meus Shows',
          icon: 'podcast',
        },
        {
          id: 'saved',
          label: 'Salvos & Baixados',
          icon: 'bookmark',
        },
      ];
    },
    podcastCollections() {
      return (this.podcasts.collections || []).filter(
        (col) => !col.scope || col.scope === 'all' || col.scope === 'podcast',
      );
    },
    collectionsMap() {
      const map = new Map();
      for (const col of this.podcasts.collections || []) {
        if (col?.id != null) map.set(String(col.id), col);
      }
      return map;
    },
    subscriptionsByShowId() {
      const map = new Map();
      for (const sub of this.podcasts.subscriptions || []) {
        if (sub?.show_id != null) map.set(String(sub.show_id), sub);
      }
      return map;
    },
    inboxEpisodes() {
      return (this.podcasts.inbox || []).filter((ep) => {
        const prog = this.episodeProgress(ep);
        return prog.status !== 'archived';
      });
    },
    inProgressEpisodes() {
      const merged = new Map();
      for (const ep of [...(this.podcasts.in_progress || []), ...(this.podcasts.inbox || [])]) {
        if (!ep?.id) continue;
        const prog = this.episodeProgress(ep);
        if (prog.status !== 'completed' && prog.status !== 'archived' && (prog.position_seconds > 0 || prog.status === 'in_progress')) {
          merged.set(String(ep.id), ep);
        }
      }
      return [...merged.values()];
    },
    savedAndDownloadedEpisodes() {
      const merged = new Map();
      const pools = [
        ...(this.podcasts.saved || []),
        ...(this.podcasts.inbox || []),
        ...(this.podcasts.in_progress || []),
      ];
      for (const detail of Object.values(this.podcasts.shows_by_id || {})) {
        if (Array.isArray(detail?.episodes)) pools.push(...detail.episodes);
      }
      for (const ep of pools) {
        if (!ep?.id) continue;
        if (this.isEpisodeSaved(ep) || this.isEpisodeDownloaded(ep)) {
          merged.set(String(ep.id), ep);
        }
      }
      return [...merged.values()];
    },
    displayedEpisodes() {
      if (this.activeTab === 'in_progress') return this.inProgressEpisodes;
      if (this.activeTab === 'saved') return this.savedAndDownloadedEpisodes;
      return this.inboxEpisodes;
    },
    pendingDownloadEpisodes() {
      return this.displayedEpisodes.filter((ep) => ep?.id && !this.isEpisodeDownloaded(ep));
    },
    filteredSubscriptions() {
      return this.podcasts.subscriptionsByCollection(this.selectedCollectionId);
    },
    filteredCreators() {
      const creators = this.podcasts.followed_creators || [];
      if (this.selectedCollectionId === 'all') return creators;
      if (this.selectedCollectionId === 'uncategorized') {
        return creators.filter((c) => !c.collection_id);
      }
      return creators.filter((c) => String(c.collection_id) === String(this.selectedCollectionId));
    },
    emptyStateConfig() {
      if (this.activeTab === 'in_progress') {
        return {
          icon: 'headphones',
          title: 'Nenhum episódio em andamento',
          description: 'Episódios que você começar a ouvir aparecerão aqui para continuar de onde parou.',
        };
      }
      if (this.activeTab === 'saved') {
        return {
          icon: 'bookmark',
          title: 'Nenhum episódio salvo ou baixado',
          description: 'Favorite episódios ou baixe para ouvir offline quando estiver sem conexão.',
        };
      }
      return {
        icon: 'inbox',
        title: 'Sua caixa de entrada está vazia',
        description: 'Novos episódios dos seus podcasts e canais seguidos aparecerão aqui em ordem cronológica.',
      };
    },
  },
  methods: {
    decode_html_entities,
    async handleSyncFeeds() {
      try {
        await this.podcasts.syncFeeds({ force: true });
        this.app.showToast({ message: 'Feeds sincronizados!', type: 'success' });
      } catch (err) {
        this.app.showToast({
          message: err?.message || 'Erro ao sincronizar feeds.',
          type: 'error',
        });
      }
    },
    episodeProgress(ep) {
      const stored = this.podcasts.progressFor(ep.id);
      return {
        position_seconds: Number(stored?.position_seconds ?? ep.position_seconds ?? 0),
        duration_seconds: Number(ep.duration_seconds || stored?.duration_seconds || 0),
        status: stored?.status ?? ep.status ?? ep.progress_status ?? 'unplayed',
        is_saved: stored?.is_saved !== undefined ? Boolean(stored.is_saved) : Boolean(ep.is_saved),
      };
    },
    episodeArtwork(ep) {
      const sub = this.subscriptionsByShowId.get(String(ep.show_id));
      return ep.show_artwork_url || ep.thumbnail_url || sub?.artwork_url || this.defaultMusicCover;
    },
    episodeShowTitle(ep) {
      const sub = this.subscriptionsByShowId.get(String(ep.show_id));
      return ep.show_title || sub?.title || 'Podcast';
    },
    collectionForShow(sub) {
      if (!sub?.collection_id) return null;
      return this.collectionsMap.get(String(sub.collection_id)) || null;
    },
    isEpisodeActive(ep) {
      return this.player.active_context === 'podcast'
        && String(this.player.current_episode?.id) === String(ep.id);
    },
    isEpisodePlaying(ep) {
      return this.isEpisodeActive(ep) && this.player.is_playing;
    },
    isEpisodeSaved(ep) {
      return this.episodeProgress(ep).is_saved;
    },
    isEpisodeCompleted(ep) {
      return this.episodeProgress(ep).status === 'completed';
    },
    isEpisodeDownloaded(ep) {
      return this.podcasts.isDownloaded(ep.id);
    },
    isEpisodeDownloading(ep) {
      if (!ep?.id) return false;
      if (this.podcasts.downloading_episodes[ep.id]?.status === 'downloading') return true;
      const ytKey = ep.local_id || ep.id;
      return ep.source_type === 'youtube' && this.radio.active_downloads?.[ytKey] !== undefined;
    },
    downloadProgress(ep) {
      if (!ep?.id) return 0;
      if (this.podcasts.downloading_episodes[ep.id]?.status === 'downloading') {
        return this.podcasts.downloading_episodes[ep.id]?.progress ?? 0;
      }
      const ytKey = ep.local_id || ep.id;
      if (ep.source_type === 'youtube' && this.radio.active_downloads?.[ytKey] !== undefined) {
        return Number(this.radio.active_downloads[ytKey]) || 0;
      }
      return 0;
    },
    downloadButtonTitle(ep) {
      if (this.isEpisodeDownloading(ep)) {
        const pct = this.downloadProgress(ep);
        return pct > 0 ? `Baixando: ${pct}%` : 'Iniciando download...';
      }
      if (this.isEpisodeDownloaded(ep)) return 'Disponível offline (clique para remover)';
      return 'Baixar para ouvir offline';
    },
    hasEpisodeProgress(ep) {
      const prog = this.episodeProgress(ep);
      return prog.status === 'completed' || prog.status === 'in_progress' || prog.position_seconds > 0;
    },
    episodeProgressPercent(ep) {
      const prog = this.episodeProgress(ep);
      if (prog.status === 'completed') return 100;
      if (!prog.duration_seconds || prog.duration_seconds <= 0) return 0;
      return Math.min(100, Math.max(0, Math.round((prog.position_seconds / prog.duration_seconds) * 100)));
    },
    remainingMinutesLabel(ep) {
      const prog = this.episodeProgress(ep);
      if (!prog.duration_seconds || prog.duration_seconds <= prog.position_seconds) return '';
      const remainingMin = Math.max(1, Math.ceil((prog.duration_seconds - prog.position_seconds) / 60));
      return `faltam ${remainingMin} min`;
    },
    formatDuration(seconds) {
      const total = Math.max(0, Math.round(Number(seconds) || 0));
      if (!total) return '';
      const h = Math.floor(total / 3600);
      const m = Math.floor((total % 3600) / 60);
      if (h > 0) return `${h}h ${m}m`;
      return `${Math.max(1, m)} min`;
    },
    formatEpisodeDate(dateStr) {
      if (!dateStr) return '';
      const date = new Date(dateStr);
      if (Number.isNaN(date.getTime())) return '';
      return date.toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' });
    },
    handlePlayEpisode(ep) {
      const sub = this.subscriptionsByShowId.get(String(ep.show_id));
      this.player.play_episode(ep, {
        show_rate: sub?.default_playback_rate ?? null,
      });
    },
    handleAddToQueue(ep) {
      this.player.add_to_podcast_queue(ep);
      this.app.showToast({ message: 'Episódio adicionado à fila de podcasts.', type: 'info' });
    },
    async handleDownloadAll() {
      if (this.isBatchDownloading) return;
      const targets = this.pendingDownloadEpisodes;
      if (!targets.length) return;
      this.isBatchDownloading = true;
      this.batchProgress = { done: 0, total: targets.length };
      try {
        const result = await this.podcasts.downloadEpisodesBatch(targets, {
          onProgress: ({ done, total }) => {
            this.batchProgress = { done, total };
          },
        });
        if (result.failed === 0 && result.completed > 0) {
          this.app.showToast({
            message: `${result.completed} ${result.completed === 1 ? 'episódio baixado' : 'episódios baixados'} para ouvir offline!`,
            type: 'success',
          });
        } else if (result.completed > 0) {
          this.app.showToast({
            message: `${result.completed} baixado(s), ${result.failed} com erro.`,
            type: 'info',
          });
        } else if (result.failed > 0) {
          this.app.showToast({
            message: 'Não foi possível baixar os episódios selecionados.',
            type: 'error',
          });
        }
      } finally {
        this.isBatchDownloading = false;
      }
    },
    async handleToggleDownload(ep) {
      try {
        if (this.isEpisodeDownloaded(ep)) {
          await this.podcasts.removeEpisodeAudio(ep);
          this.app.showToast({ message: 'Áudio offline removido.', type: 'info' });
        } else {
          await this.podcasts.downloadEpisodeAudio(ep);
          this.app.showToast({ message: 'Episódio baixado para ouvir offline!', type: 'success' });
        }
      } catch (err) {
        this.app.showToast({
          message: err?.message || 'Erro ao baixar episódio.',
          type: 'error',
        });
      }
    },
    emitOpenShowFromEpisode(ep) {
      const sub = this.subscriptionsByShowId.get(String(ep.show_id));
      this.$emit('open-show', sub || {
        id: ep.show_id,
        show_id: ep.show_id,
        title: ep.show_title || 'Podcast',
        artwork_url: ep.show_artwork_url || ep.thumbnail_url || null,
        source_type: ep.source_type || 'rss',
      });
    },
    emitOpenCreatorFromShow(sub) {
      this.$emit('open-creator', {
        id: sub.creator_id || null,
        source_type: sub.source_type === 'rss' ? 'rss_author' : 'youtube_channel',
        external_id: sub.creator_external_id || sub.source_key || String(sub.show_id),
        name: sub.author || sub.title,
        avatar_url: sub.artwork_url || null,
      });
    },
  },
};
</script>

<style scoped>
.podcasts-hub {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
  height: 100%;
  min-height: 0;
  color: var(--text-primary);
}

.hub-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-4);
  flex-wrap: wrap;
}

.hub-title-group {
  display: flex;
  align-items: center;
  gap: var(--space-3);
}

.hub-icon-badge {
  width: 44px;
  height: 44px;
  border-radius: var(--radius-md);
  background: linear-gradient(135deg, var(--blue), var(--ai-accent));
  color: #ffffff;
  display: grid;
  place-items: center;
  font-size: 1.2rem;
  flex-shrink: 0;
  box-shadow: var(--shadow-xs);
}

.hub-title {
  margin: 0;
  font-size: var(--fontsize-md);
  font-weight: 700;
  color: var(--text-primary);
  line-height: 1.2;
}

.hub-subtitle {
  margin: 2px 0 0;
  font-size: var(--fontsize-xs);
  color: var(--text-muted);
}

.hub-actions {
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
    color var(--transition-fast),
    filter var(--transition-fast),
    transform var(--transition-fast);
}

.rf-btn:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}

.rf-btn:active:not(:disabled) {
  transform: scale(0.97);
}

.rf-btn-primary {
  background: var(--blue);
  color: #ffffff;
}

.rf-btn-primary:hover:not(:disabled) {
  filter: brightness(1.08);
  transform: translateY(-1px);
}

.rf-btn-ghost {
  background: var(--surface-1);
  color: var(--text-primary);
  border-color: var(--glass-border);
}

.rf-btn-ghost:hover:not(:disabled) {
  background: var(--surface-2);
}

.hub-content {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding-right: 2px;
}

.hub-tab-panel {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
}

/* Linhas Editoriais de Episódio (padrão TrackList + Pocket Casts) */
.episodes-list {
  display: flex;
  flex-direction: column;
}

.episode-row {
  display: flex;
  align-items: center;
  gap: var(--space-4);
  padding: var(--space-4) var(--space-3);
  border-radius: var(--radius-sm);
  border-bottom: 1px solid var(--glass-border);
  background: transparent;
  transition:
    background var(--transition-fast),
    opacity var(--transition-fast),
    transform var(--transition-fast);
}

.episode-row:hover {
  background: var(--surface-2);
}

.episode-row.is-active {
  background: var(--surface-3);
}

.episode-row.is-completed {
  opacity: 0.78;
}

.episode-cover-wrap {
  position: relative;
  width: 64px;
  height: 64px;
  padding: 0;
  border: none;
  border-radius: var(--radius-sm);
  overflow: hidden;
  flex-shrink: 0;
  cursor: pointer;
  background: var(--surface-2);
  box-shadow: var(--shadow-xs);
  transition: transform var(--transition-spring);
}

.episode-cover-wrap:active {
  transform: scale(0.97);
}

.episode-cover {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}

.source-badge {
  position: absolute;
  top: 4px;
  left: 4px;
  padding: 1px 5px;
  border-radius: var(--radius-pill);
  font-size: 0.6rem;
  font-weight: 700;
  letter-spacing: 0.04em;
  color: #ffffff;
  background: rgba(15, 23, 42, 0.78);
}

.source-badge.is-yt {
  background: var(--red);
}

.source-badge.is-rss {
  background: var(--amber);
  color: #111827;
}

.cover-eq-overlay {
  position: absolute;
  inset: 0;
  display: grid;
  place-items: center;
  background: rgba(15, 23, 42, 0.52);
}

.cover-play-overlay {
  position: absolute;
  inset: 0;
  display: grid;
  place-items: center;
  background: rgba(15, 23, 42, 0.5);
  color: #ffffff;
  font-size: 1rem;
  opacity: 0;
  transition: opacity var(--transition-fast);
}

.episode-cover-wrap:hover .cover-play-overlay,
.episode-row:hover .cover-play-overlay {
  opacity: 1;
}

.episode-cover-wrap:hover .cover-eq-overlay,
.episode-row:hover .cover-eq-overlay {
  opacity: 0;
}

/* Equalizador animado */
.equalizer-bars,
.inline-equalizer {
  display: inline-flex;
  align-items: flex-end;
  justify-content: center;
  gap: 2px;
  height: 12px;
  flex-shrink: 0;
}

.equalizer-bars span,
.inline-equalizer span {
  width: 2.5px;
  height: 100%;
  border-radius: 1px;
  background: #ffffff;
  animation: eqBounce 0.72s ease-in-out infinite alternate;
}

.inline-equalizer span {
  background: var(--blue);
}

.equalizer-bars span:nth-child(2),
.inline-equalizer span:nth-child(2) {
  animation-delay: 0.2s;
}

.equalizer-bars span:nth-child(3),
.inline-equalizer span:nth-child(3) {
  animation-delay: 0.4s;
}

@keyframes eqBounce {
  0% { height: 28%; }
  100% { height: 100%; }
}

.episode-body {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 5px;
}

.episode-top-row {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
  font-size: 0.76rem;
  color: var(--text-muted);
}

.episode-show-link {
  border: none;
  background: transparent;
  padding: 0;
  color: var(--blue);
  font-size: 0.78rem;
  font-weight: 600;
  cursor: pointer;
  max-width: 240px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  transition: color var(--transition-fast), transform var(--transition-fast);
}

.episode-show-link:hover {
  text-decoration: underline;
}

.episode-show-link:active {
  transform: scale(0.97);
}

.episode-duration {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}

.episode-title-row {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  min-width: 0;
}

.episode-title {
  margin: 0;
  font-size: 0.96rem;
  font-weight: 600;
  color: var(--text-primary);
  line-height: 1.35;
  cursor: pointer;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.episode-row.is-active .episode-title {
  color: var(--blue);
  font-weight: 700;
}

.episode-progress-row {
  display: flex;
  align-items: center;
  gap: var(--space-3);
  margin-top: 2px;
}

.progress-track {
  flex: 1;
  max-width: 220px;
  height: 3px;
  border-radius: var(--radius-pill);
  background: var(--surface-3);
  overflow: hidden;
}

.progress-fill {
  height: 100%;
  border-radius: var(--radius-pill);
  background: linear-gradient(90deg, var(--blue), var(--ai-accent));
  transition: width var(--transition-base);
}

.progress-label {
  font-size: 0.72rem;
  font-weight: 600;
  color: var(--text-muted);
  white-space: nowrap;
}

.episode-actions {
  display: flex;
  align-items: center;
  flex-shrink: 0;
  gap: var(--space-2);
  opacity: 0.55;
  transition: opacity var(--transition-fast);
}

.episode-row:hover .episode-actions,
.episode-row:focus-within .episode-actions,
.episode-row.is-active .episode-actions {
  opacity: 1;
}

.ep-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  height: 32px;
  padding: 0 10px;
  border-radius: var(--radius-pill);
  border: none;
  background: transparent;
  color: var(--text-secondary);
  font-size: 0.78rem;
  font-weight: 600;
  cursor: pointer;
  transition:
    background var(--transition-fast),
    color var(--transition-fast),
    filter var(--transition-fast),
    transform var(--transition-fast);
}

.ep-btn:hover:not(:disabled) {
  background: var(--surface-3);
  color: var(--text-primary);
}

.ep-btn:active:not(:disabled) {
  transform: scale(0.97);
}

.ep-btn:disabled {
  opacity: 0.6;
  cursor: wait;
}

.ep-icon-btn {
  width: 32px;
  padding: 0;
}

.ep-progress-pct {
  font-size: 0.7rem;
  margin-left: 2px;
}

.ep-btn-play {
  background: var(--surface-2);
  color: var(--text-primary);
  padding: 0 12px;
}

.ep-btn-play:hover:not(:disabled) {
  background: var(--blue);
  color: #ffffff;
}

.ep-btn-play.playing {
  background: var(--blue);
  color: #ffffff;
}

.ep-btn.is-saved {
  background: var(--amber-high);
  color: var(--amber);
}

.ep-btn.is-done,
.ep-btn.is-offline {
  background: var(--green-high);
  color: var(--color-income);
}

/* Chips de Coleção */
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

/* Grade de Shows (tiles limpos sem borda 1px dura) */
.shows-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(170px, 1fr));
  gap: var(--space-3);
}

.show-card {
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

.show-card:hover {
  background: var(--surface-2);
}

.show-card:active {
  transform: scale(0.97);
}

.show-cover-wrap {
  position: relative;
  width: 100%;
  aspect-ratio: 1 / 1;
  border-radius: var(--radius-md);
  overflow: hidden;
  background: var(--surface-2);
  box-shadow: var(--shadow-xs);
  transition:
    transform var(--transition-spring),
    box-shadow var(--transition-spring);
}

.show-card:hover .show-cover-wrap {
  transform: translateY(-3px);
  box-shadow: var(--shadow-card);
}

.show-cover {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}

.show-source-badge {
  position: absolute;
  bottom: 8px;
  left: 8px;
  padding: 2px 8px;
  border-radius: var(--radius-pill);
  font-size: 0.68rem;
  font-weight: 700;
  color: #ffffff;
}

.show-source-badge.is-rss {
  background: var(--amber);
  color: #111827;
}

.show-source-badge.is-yt {
  background: var(--red);
}

.unplayed-badge {
  position: absolute;
  top: 8px;
  right: 8px;
  min-width: 22px;
  height: 22px;
  padding: 0 6px;
  border-radius: var(--radius-pill);
  background: var(--blue);
  color: #ffffff;
  font-size: 0.72rem;
  font-weight: 700;
  display: grid;
  place-items: center;
  box-shadow: var(--shadow-xs);
}

.show-card-body {
  display: flex;
  flex-direction: column;
  gap: 3px;
  min-width: 0;
}

.show-title {
  margin: 0;
  font-size: 0.92rem;
  font-weight: 700;
  color: var(--text-primary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.show-author-link {
  border: none;
  background: transparent;
  padding: 0;
  text-align: left;
  font-size: 0.8rem;
  color: var(--text-muted);
  cursor: pointer;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  transition: color var(--transition-fast), transform var(--transition-fast);
}

.show-author-link:hover {
  color: var(--blue);
  text-decoration: underline;
}

.show-author-link:active {
  transform: scale(0.97);
}

.show-collection-tag {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  margin-top: 2px;
  font-size: 0.73rem;
  font-weight: 600;
  color: var(--text-secondary);
}

/* Criadores Seguidos */
.creators-section {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
  margin-top: var(--space-2);
  padding-top: var(--space-4);
  border-top: 1px solid var(--glass-border);
}

.creators-section-header {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  color: var(--text-secondary);
}

.creators-section-header h3 {
  margin: 0;
  font-size: 0.95rem;
  font-weight: 700;
}

.creators-count {
  padding: 1px 8px;
  border-radius: var(--radius-pill);
  background: var(--surface-2);
  color: var(--text-muted);
  font-size: 0.75rem;
  font-weight: 700;
}

.creators-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(210px, 1fr));
  gap: var(--space-2);
}

.creator-pill-card {
  display: flex;
  align-items: center;
  gap: var(--space-3);
  padding: var(--space-3);
  border: none;
  border-radius: var(--radius-md);
  background: transparent;
  text-align: left;
  cursor: pointer;
  transition:
    background var(--transition-fast),
    transform var(--transition-spring);
}

.creator-pill-card:hover {
  background: var(--surface-2);
  transform: translateY(-1px);
}

.creator-pill-card:active {
  transform: scale(0.97);
}

.creator-avatar {
  width: 40px;
  height: 40px;
  border-radius: var(--radius-full);
  object-fit: cover;
  flex-shrink: 0;
  background: var(--surface-2);
  box-shadow: var(--shadow-xs);
}

.creator-info {
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.creator-info strong {
  font-size: 0.86rem;
  font-weight: 600;
  color: var(--text-primary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.creator-info span {
  font-size: 0.74rem;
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
  .episode-actions {
    opacity: 1;
  }
}

@media (max-width: 768px) {
  .episode-row {
    flex-wrap: wrap;
    align-items: flex-start;
    gap: var(--space-3);
    padding: var(--space-3) var(--space-2);
  }

  .episode-cover-wrap {
    width: 56px;
    height: 56px;
  }

  .episode-actions {
    width: 100%;
    opacity: 1;
    justify-content: flex-start;
    padding-left: calc(56px + var(--space-3));
  }

  .shows-grid {
    grid-template-columns: repeat(auto-fill, minmax(145px, 1fr));
    gap: var(--space-2);
  }
}
</style>
