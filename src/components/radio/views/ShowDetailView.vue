<template>
  <section class="show-detail-view">
    <div class="detail-topbar">
      <button type="button" class="back-btn" @click="$emit('back')">
        <font-awesome-icon icon="arrow-left" />
        <span>Voltar</span>
      </button>
    </div>

    <div class="detail-scroll custom-scrollbar">
      <div v-if="isLoading && !showData" class="loading-box">
        <font-awesome-icon icon="spinner" spin class="loading-icon" />
        <p>Carregando detalhes do show...</p>
      </div>

      <template v-else-if="showData">
        <!-- Hero Flush (padrão PlaylistHeader) -->
        <header class="show-hero">
          <div class="hero-main">
            <div class="hero-cover-wrap">
              <img
                :src="showData.artwork_url || defaultMusicCover"
                :alt="decode_html_entities(showData.title)"
                class="hero-cover"
              />
              <span
                class="hero-source-badge"
                :class="isYoutubeShow ? 'is-yt' : 'is-rss'"
              >
                {{ isYoutubeShow ? 'YouTube' : 'RSS' }}
              </span>
            </div>

            <div class="hero-info">
              <div class="hero-eyebrow-row">
                <span v-if="!subscription" class="preview-pill">Prévia do Podcast</span>
                <span v-if="episodes.length > 0" class="hero-ep-count">
                  {{ episodes.length }} {{ episodes.length === 1 ? 'episódio' : 'episódios' }}
                </span>
              </div>

              <h1 class="hero-title">{{ decode_html_entities(showData.title) }}</h1>

              <button
                v-if="showData.author"
                type="button"
                class="hero-author-btn"
                @click="emitOpenCreator"
              >
                <font-awesome-icon icon="user" />
                <span>{{ decode_html_entities(showData.author) }}</span>
              </button>

              <div v-if="cleanShowDescription" class="hero-description-wrap">
                <p
                  class="hero-description"
                  :class="{ 'is-clamped': !showFullDescription && isLongShowDescription }"
                >
                  {{ cleanShowDescription }}
                </p>
                <button
                  v-if="isLongShowDescription"
                  type="button"
                  class="text-toggle-btn"
                  @click="showFullDescription = !showFullDescription"
                >
                  {{ showFullDescription ? 'Ver menos' : 'Ver mais' }}
                </button>
              </div>
            </div>
          </div>

          <!-- Controles agrupados sem bordas pesadas -->
          <div class="hero-controls">
            <div class="hero-action-buttons">
              <button
                v-if="!subscription && canSubscribe"
                type="button"
                class="rf-btn rf-btn-primary"
                :disabled="isSubscribing"
                @click="handleSubscribe"
              >
                <font-awesome-icon v-if="isSubscribing" icon="spinner" spin />
                <font-awesome-icon v-else icon="plus" />
                <span>{{ isSubscribing ? 'Seguindo...' : 'Seguir Podcast' }}</span>
              </button>

              <button
                v-if="primaryEpisode"
                type="button"
                class="rf-btn"
                :class="subscription ? 'rf-btn-primary' : 'rf-btn-soft'"
                @click="handlePlayPrimary"
              >
                <font-awesome-icon :icon="isEpisodePlaying(primaryEpisode) ? 'pause' : 'play'" />
                <span>{{ hasInProgressEpisode ? 'Continuar Episódio' : 'Último Episódio' }}</span>
              </button>

              <button
                type="button"
                class="rf-btn rf-btn-ghost"
                :disabled="podcasts.is_syncing || isRefreshing || isLoading"
                @click="handleRefreshFeed"
              >
                <font-awesome-icon
                  :icon="podcasts.is_syncing || isRefreshing ? 'spinner' : 'arrows-rotate'"
                  :spin="podcasts.is_syncing || isRefreshing"
                />
                <span>Atualizar Feed</span>
              </button>

              <button
                v-if="subscription"
                type="button"
                class="rf-btn rf-btn-danger-ghost"
                :disabled="isUnsubscribing"
                @click="showUnsubscribeConfirm = true"
              >
                <font-awesome-icon icon="trash-can" />
                <span>Deixar de seguir</span>
              </button>
            </div>

            <div v-if="subscription" class="sub-selectors">
              <div class="inline-meta-control" role="group" aria-label="Coleção do podcast">
                <font-awesome-icon icon="folder" />
                <span class="control-label">Pasta</span>
                <CustomDropdown
                  class="inline-dropdown"
                  :model-value="selectedCollectionOption"
                  :options="collectionOptions"
                  :menu-min-width="180"
                  @change="handleCollectionChange($event.id)"
                />
              </div>

              <span class="control-divider" aria-hidden="true"></span>

              <div class="inline-meta-control" role="group" aria-label="Velocidade padrão do show">
                <font-awesome-icon icon="gauge-high" />
                <span class="control-label">Velocidade</span>
                <CustomDropdown
                  class="inline-dropdown"
                  :model-value="selectedRateOption"
                  :options="rateOptions"
                  :menu-min-width="96"
                  @change="handleRateChange($event.id)"
                />
              </div>

              <button
                type="button"
                class="icon-text-btn"
                title="Gerenciar coleções"
                aria-label="Gerenciar coleções"
                @click="$emit('open-manage-collections')"
              >
                <font-awesome-icon icon="folder-plus" />
                <span>Coleções</span>
              </button>
            </div>
          </div>
        </header>

        <!-- Barra de filtros com KademTabs -->
        <div class="episodes-toolbar">
          <KademTabs
            v-model="episodeFilter"
            :tabs="filterTabs"
            variant="pills"
            aria-label="Filtrar episódios"
            class="episodes-filter-tabs"
          />

          <div class="local-search-box">
            <font-awesome-icon icon="magnifying-glass" class="search-icon" />
            <input
              v-model="episodeSearchQuery"
              type="search"
              class="local-search-input"
              placeholder="Buscar nos episódios..."
              aria-label="Buscar nos episódios deste show"
            />
            <button
              v-if="episodeSearchQuery"
              type="button"
              class="clear-search-btn"
              aria-label="Limpar busca"
              @click="episodeSearchQuery = ''"
            >
              <font-awesome-icon icon="xmark" />
            </button>
          </div>
        </div>

        <!-- Lista de Episódios com transição -->
        <div v-if="isLoading && episodes.length === 0" class="loading-box">
          <font-awesome-icon icon="spinner" spin class="loading-icon" />
          <p>Carregando episódios...</p>
        </div>

        <Transition v-else name="fade-switch" mode="out-in">
          <div v-if="filteredEpisodes.length === 0" :key="`empty-${episodeFilter}`" class="empty-episodes">
            <font-awesome-icon icon="podcast" class="empty-ep-icon" />
            <p>Nenhum episódio encontrado com os filtros atuais.</p>
          </div>

          <div v-else :key="episodeFilter" class="episodes-list">
            <article
              v-for="(ep, idx) in filteredEpisodes"
              :key="ep.id || ep.external_id || idx"
              class="episode-row"
              :class="{
                'is-active': isEpisodeActive(ep),
                'is-playing': isEpisodePlaying(ep),
                'is-completed': isEpisodeCompleted(ep),
              }"
            >
              <div class="ep-main">
                <div class="ep-meta-row">
                  <div
                    v-if="isEpisodePlaying(ep)"
                    class="inline-equalizer"
                    aria-label="Tocando agora"
                  >
                    <span></span>
                    <span></span>
                    <span></span>
                  </div>
                  <span class="ep-date">{{ formatEpisodeDate(ep.published_at) }}</span>
                  <span v-if="ep.duration_seconds > 0" class="meta-dot">•</span>
                  <span v-if="ep.duration_seconds > 0" class="ep-duration">
                    <font-awesome-icon icon="clock" />
                    {{ formatDuration(ep.duration_seconds) }}
                  </span>
                  <YoutubePlaybackBadge
                    v-if="ep.source_type === 'youtube' && !isEpisodeDownloaded(ep)"
                    compact
                    placement="bottom"
                  />
                  <button
                    v-if="chaptersCount(ep) > 0"
                    type="button"
                    class="chapters-badge"
                    title="Ver capítulos do episódio"
                    @click="toggleEpisodeDesc(epKey(ep, idx))"
                  >
                    <font-awesome-icon icon="list-ul" />
                    <span>{{ chaptersCount(ep) }} {{ chaptersCount(ep) === 1 ? 'capítulo' : 'capítulos' }}</span>
                  </button>
                </div>

                <h3
                  class="ep-title"
                  @click="handlePlayEpisode(ep, idx)"
                >
                  {{ decode_html_entities(ep.title) }}
                </h3>

                <div v-if="cleanEpisodeDescription(ep) || chaptersCount(ep) > 0" class="ep-desc-wrap">
                  <p
                    v-if="cleanEpisodeDescription(ep)"
                    class="ep-desc"
                    :class="{ 'is-clamped': !expandedDescriptions[epKey(ep, idx)] }"
                  >
                    {{ cleanEpisodeDescription(ep) }}
                  </p>

                  <!-- Capítulos expandidos -->
                  <div
                    v-if="expandedDescriptions[epKey(ep, idx)] && chaptersCount(ep) > 0"
                    class="ep-chapters-list"
                  >
                    <button
                      v-for="(ch, chIdx) in ep.chapters_json"
                      :key="`${epKey(ep, idx)}-ch-${chIdx}`"
                      type="button"
                      class="ep-chapter-item"
                      @click="handlePlayChapter(ep, idx, ch.start_seconds)"
                    >
                      <span class="chapter-time">{{ formatTimestamp(ch.start_seconds) }}</span>
                      <span class="chapter-name">{{ decode_html_entities(ch.title) }}</span>
                    </button>
                  </div>

                  <button
                    v-if="cleanEpisodeDescription(ep).length > 150 || chaptersCount(ep) > 0"
                    type="button"
                    class="text-toggle-btn"
                    @click="toggleEpisodeDesc(epKey(ep, idx))"
                  >
                    {{
                      expandedDescriptions[epKey(ep, idx)]
                        ? 'Recolher notas'
                        : chaptersCount(ep) > 0
                          ? 'Ver notas e capítulos'
                          : 'Ver mais'
                    }}
                  </button>
                </div>

                <div v-if="hasEpisodeProgress(ep)" class="ep-progress-row">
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

              <div class="ep-actions">
                <button
                  type="button"
                  class="ep-btn ep-btn-play"
                  :class="{ playing: isEpisodePlaying(ep) }"
                  @click="handlePlayEpisode(ep, idx)"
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

                <template v-if="!isPreviewEpisode(ep)">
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
                </template>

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
                  <font-awesome-icon v-else-if="isEpisodeDownloaded(ep)" icon="circle-check" />
                  <font-awesome-icon v-else icon="download" />
                </button>
              </div>
            </article>
          </div>
        </Transition>
      </template>

      <div v-else class="empty-episodes">
        <font-awesome-icon icon="podcast" class="empty-ep-icon" />
        <p>{{ loadError || 'Não foi possível carregar os dados deste show.' }}</p>
      </div>
    </div>

    <ConfirmationModal
      v-model="showUnsubscribeConfirm"
      :message="`Deixar de seguir ${decode_html_entities(showData?.title || 'este podcast')}?`"
      description="Os novos episódios deixarão de aparecer na sua caixa de entrada."
      confirm-text="Remover"
      cancel-text="Cancelar"
      @cancelled="showUnsubscribeConfirm = false"
      @confirmed="handleConfirmUnsubscribe"
    />
  </section>
</template>

<script>
import KademTabs from '@/components/ui/KademTabs.vue';
import CustomDropdown from '@/components/ui/CustomDropdown.vue';
import ConfirmationModal from '@/components/ConfirmationModal.vue';
import YoutubePlaybackBadge from '../player/YoutubePlaybackBadge.vue';
import DownloadProgressRing from '../player/DownloadProgressRing.vue';
import { usePodcastsStore } from '@/stores/podcasts';
import { useRadioStore } from '@/stores/radio';
import { useDiscoveryStore } from '@/stores/discovery';
import { usePlayerStore } from '@/stores/player';
import { useAppStore } from '@/stores/app';
import { decode_html_entities } from '@/utils/string_helpers';
import {
  findSubscribedShow,
  resolveSubscribePayload,
  toCreatorPayloadFromShow,
} from './discoveryHelpers';
import defaultMusicCover from '@/assets/images/kadem-default-music.jpg';

const SPEED_OPTIONS = [0.75, 1, 1.25, 1.5, 1.75, 2];

const FILTER_TABS = [
  { id: 'all', label: 'Todos' },
  { id: 'unplayed', label: 'Não ouvidos' },
  { id: 'in_progress', label: 'Em andamento' },
  { id: 'downloaded', label: 'Baixados' },
];

function stripHtmlTags(raw) {
  if (!raw) return '';
  return decode_html_entities(String(raw))
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export default {
  name: 'ShowDetailView',
  components: { KademTabs, CustomDropdown, ConfirmationModal, YoutubePlaybackBadge, DownloadProgressRing },
  props: {
    showId: { type: String, default: '' },
    initialShow: { type: Object, default: null },
    previewShow: { type: Object, default: null },
  },
  emits: ['back', 'subscribed', 'open-creator', 'open-manage-collections'],
  setup() {
    return {
      podcasts: usePodcastsStore(),
      radio: useRadioStore(),
      discovery: useDiscoveryStore(),
      player: usePlayerStore(),
      app: useAppStore(),
    };
  },
  data() {
    return {
      defaultMusicCover,
      speedOptions: SPEED_OPTIONS,
      filterTabs: FILTER_TABS,
      isLoading: false,
      isRefreshing: false,
      isSubscribing: false,
      isUnsubscribing: false,
      loadError: '',
      previewResult: null,
      showFullDescription: false,
      episodeFilter: 'all',
      episodeSearchQuery: '',
      expandedDescriptions: {},
      showUnsubscribeConfirm: false,
    };
  },
  computed: {
    hasShowId() {
      return Boolean(this.showId && String(this.showId).trim() && !String(this.showId).startsWith('preview:'));
    },
    previewKey() {
      if (!this.previewShow) return '';
      return String(
        this.previewShow.feed_url
          || this.previewShow.channel_id
          || this.previewShow.itunes_id
          || this.previewShow.url_or_id
          || this.previewShow.source_key
          || this.previewShow.title
          || '',
      );
    },
    routeLoadKey() {
      if (this.hasShowId) return `id:${this.showId}`;
      if (this.previewKey) return `preview:${this.previewKey}`;
      return '';
    },
    cachedDetail() {
      return this.hasShowId ? (this.podcasts.shows_by_id?.[this.showId] || null) : null;
    },
    showData() {
      if (this.hasShowId) {
        return this.cachedDetail?.show || this.initialShow || null;
      }
      return this.previewResult?.show || this.initialShow || this.previewShow || null;
    },
    subscription() {
      if (this.hasShowId) {
        return (
          this.podcasts.subscriptions.find((sub) => String(sub.show_id) === String(this.showId))
          || this.cachedDetail?.subscription
          || null
        );
      }
      return (
        findSubscribedShow(this.podcasts, this.showData || this.previewShow)
        || this.previewResult?.subscription
        || null
      );
    },
    isYoutubeShow() {
      const st = this.showData?.source_type;
      return st === 'youtube_channel' || st === 'youtube_playlist' || st === 'youtube' || Boolean(this.showData?.channel_id);
    },
    subscribePayload() {
      const candidate = {
        ...this.previewShow,
        ...this.showData,
      };
      if (candidate.source_type === 'youtube_playlist' && (candidate.source_key || candidate.url_or_id)) {
        return {
          source_type: 'youtube_playlist',
          url_or_id: String(candidate.source_key || candidate.url_or_id).trim(),
        };
      }
      const resolved = resolveSubscribePayload(candidate);
      if (resolved) return resolved;
      const fallbackTarget = candidate.feed_url
        || candidate.source_key
        || candidate.url_or_id
        || candidate.channel_id
        || (candidate.itunes_id ? String(candidate.itunes_id) : null);
      if (!fallbackTarget) return null;
      return {
        source_type: candidate.source_type || (candidate.channel_id ? 'youtube_channel' : 'rss'),
        url_or_id: String(fallbackTarget).trim(),
      };
    },
    canSubscribe() {
      return Boolean(this.subscribePayload);
    },
    episodes() {
      if (this.hasShowId) {
        return this.cachedDetail?.episodes || [];
      }
      return this.previewResult?.episodes || [];
    },
    podcastCollections() {
      return (this.podcasts.collections || []).filter(
        (col) => !col.scope || col.scope === 'all' || col.scope === 'podcast',
      );
    },
    collectionOptions() {
      return [
        { id: '', name: 'Sem pasta' },
        ...this.podcastCollections.map((col) => ({ id: col.id, name: col.name })),
      ];
    },
    selectedCollectionOption() {
      const current = String(this.subscription?.collection_id || '');
      return this.collectionOptions.find((opt) => String(opt.id) === current) || this.collectionOptions[0];
    },
    rateOptions() {
      return this.speedOptions.map((rate) => ({ id: String(rate), name: `${rate}x` }));
    },
    selectedRateOption() {
      const current = String(this.subscription?.default_playback_rate || 1);
      return this.rateOptions.find((opt) => opt.id === current) || this.rateOptions[1];
    },
    cleanShowDescription() {
      return stripHtmlTags(this.showData?.description || '');
    },
    isLongShowDescription() {
      return this.cleanShowDescription.length > 200;
    },
    inProgressEpisode() {
      return this.episodes.find((ep) => {
        const prog = this.episodeProgress(ep);
        return prog.status === 'in_progress' || (prog.position_seconds > 0 && prog.status !== 'completed');
      }) || null;
    },
    hasInProgressEpisode() {
      return Boolean(this.inProgressEpisode);
    },
    primaryEpisode() {
      return this.inProgressEpisode || this.episodes[0] || null;
    },
    filteredEpisodes() {
      const q = this.episodeSearchQuery.trim().toLowerCase();
      return this.episodes.filter((ep) => {
        const prog = this.episodeProgress(ep);
        if (this.episodeFilter === 'unplayed') {
          if (prog.status === 'completed' || prog.status === 'archived') return false;
        } else if (this.episodeFilter === 'in_progress') {
          if (prog.status === 'completed' || !(prog.position_seconds > 0 || prog.status === 'in_progress')) {
            return false;
          }
        } else if (this.episodeFilter === 'downloaded') {
          if (!this.isEpisodeDownloaded(ep)) return false;
        }

        if (q) {
          const haystack = `${decode_html_entities(ep.title)} ${stripHtmlTags(ep.description)}`.toLowerCase();
          if (!haystack.includes(q)) return false;
        }
        return true;
      });
    },
  },
  watch: {
    routeLoadKey: {
      immediate: true,
      handler(newKey) {
        if (!newKey) return;
        this.showFullDescription = false;
        this.episodeSearchQuery = '';
        this.episodeFilter = 'all';
        this.expandedDescriptions = {};
        this.previewResult = null;
        this.loadError = '';
        if (this.hasShowId) {
          this.fetchDetail(this.showId);
        } else if (this.previewShow) {
          this.fetchPreview(this.previewShow);
        }
      },
    },
  },
  methods: {
    decode_html_entities,
    epKey(ep, idx = 0) {
      return String(ep?.id || ep?.external_id || ep?.audio_url || idx);
    },
    isPreviewEpisode(ep) {
      return !ep?.id || String(ep.id).startsWith('preview:');
    },
    async fetchDetail(id) {
      this.isLoading = true;
      this.loadError = '';
      try {
        await this.podcasts.loadShowDetail(id);
      } catch (err) {
        this.loadError = err?.message || 'Erro ao carregar podcast.';
      } finally {
        this.isLoading = false;
      }
    },
    async fetchPreview(show, { force = false } = {}) {
      if (!show) return;
      this.isLoading = true;
      this.loadError = '';
      try {
        const result = await this.discovery.previewPodcast(show, { force });
        this.previewResult = result || null;
        if (!result) {
          this.loadError = 'Não foi possível carregar a prévia deste podcast.';
        }
      } catch (err) {
        this.loadError = err?.response?.data?.message || err?.message || 'Erro ao carregar prévia do podcast.';
      } finally {
        this.isLoading = false;
      }
    },
    async handleRefreshFeed() {
      this.isRefreshing = true;
      try {
        if (this.hasShowId) {
          await this.podcasts.syncFeeds({ force: true, show_id: this.showId });
          await this.podcasts.loadShowDetail(this.showId);
        } else if (this.previewShow) {
          await this.fetchPreview(this.previewShow, { force: true });
        }
        this.app.showToast({ message: 'Feed atualizado!', type: 'success' });
      } catch (err) {
        this.app.showToast({ message: err?.message || 'Erro ao atualizar feed.', type: 'error' });
      } finally {
        this.isRefreshing = false;
      }
    },
    async handleCollectionChange(collectionId) {
      try {
        await this.podcasts.updateSubscription(this.showId, {
          collection_id: collectionId || null,
        });
        this.app.showToast({ message: 'Coleção atualizada.', type: 'success' });
      } catch (err) {
        this.app.showToast({ message: err?.message || 'Erro ao atualizar coleção.', type: 'error' });
      }
    },
    async handleRateChange(rateValue) {
      const rate = Number(rateValue);
      if (!Number.isFinite(rate)) return;
      try {
        await this.podcasts.updateSubscription(this.showId, {
          default_playback_rate: rate,
        });
        if (
          this.player.active_context === 'podcast'
          && String(this.player.current_episode?.show_id) === String(this.showId)
        ) {
          this.player.set_podcast_playback_rate?.(rate);
        }
        this.app.showToast({ message: `Velocidade padrão definida para ${rate}x.`, type: 'info' });
      } catch (err) {
        this.app.showToast({ message: err?.message || 'Erro ao alterar velocidade.', type: 'error' });
      }
    },
    async handleSubscribe() {
      if (!this.subscribePayload || this.isSubscribing) return;
      this.isSubscribing = true;
      try {
        const result = await this.podcasts.subscribe(this.subscribePayload);
        if (this.hasShowId) {
          await this.podcasts.loadShowDetail(this.showId);
        }
        this.app.showToast({ message: 'Podcast seguido!', type: 'success' });
        this.$emit('subscribed', result);
      } catch (err) {
        this.app.showToast({ message: err?.message || 'Erro ao seguir podcast.', type: 'error' });
      } finally {
        this.isSubscribing = false;
      }
    },
    async handleConfirmUnsubscribe() {
      this.showUnsubscribeConfirm = false;
      this.isUnsubscribing = true;
      try {
        await this.podcasts.unsubscribe(this.showId);
        this.app.showToast({ message: 'Você deixou de seguir este show.', type: 'info' });
        this.$emit('back');
      } catch (err) {
        this.app.showToast({ message: err?.message || 'Erro ao deixar de seguir.', type: 'error' });
      } finally {
        this.isUnsubscribing = false;
      }
    },
    emitOpenCreator() {
      if (!this.showData) return;
      const payload = toCreatorPayloadFromShow(this.showData);
      if (payload) {
        this.$emit('open-creator', {
          id: this.showData.creator_id || null,
          ...payload,
        });
        return;
      }
      this.$emit('open-creator', {
        id: this.showData.creator_id || null,
        source_type: this.isYoutubeShow ? 'youtube_channel' : 'rss_author',
        external_id: this.showData.creator_external_id || this.showData.source_key || String(this.showId || ''),
        name: this.showData.author || this.showData.title,
        avatar_url: this.showData.artwork_url || null,
      });
    },
    toggleEpisodeDesc(key) {
      this.expandedDescriptions = {
        ...this.expandedDescriptions,
        [key]: !this.expandedDescriptions[key],
      };
    },
    cleanEpisodeDescription(ep) {
      return stripHtmlTags(ep?.description || '');
    },
    chaptersCount(ep) {
      return Array.isArray(ep?.chapters_json) ? ep.chapters_json.length : 0;
    },
    formatTimestamp(seconds) {
      const total = Math.max(0, Math.floor(Number(seconds) || 0));
      const h = Math.floor(total / 3600);
      const m = Math.floor((total % 3600) / 60);
      const s = total % 60;
      if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
      return `${m}:${String(s).padStart(2, '0')}`;
    },
    episodeProgress(ep) {
      if (!ep?.id) {
        return { position_seconds: 0, duration_seconds: Number(ep?.duration_seconds || 0), status: 'unplayed', is_saved: false };
      }
      const stored = this.podcasts.progressFor(ep.id);
      return {
        position_seconds: Number(stored?.position_seconds ?? ep.position_seconds ?? 0),
        duration_seconds: Number(ep.duration_seconds || stored?.duration_seconds || 0),
        status: stored?.status ?? ep.status ?? ep.progress_status ?? 'unplayed',
        is_saved: stored?.is_saved !== undefined ? Boolean(stored.is_saved) : Boolean(ep.is_saved),
      };
    },
    isEpisodeActive(ep) {
      if (this.player.active_context !== 'podcast' || !this.player.current_episode || !ep) return false;
      const cur = this.player.current_episode;
      if (ep.id && cur.id && String(ep.id) === String(cur.id)) return true;
      if (ep.external_id && cur.external_id && String(ep.external_id) === String(cur.external_id)) return true;
      if (ep.audio_url && cur.audio_url && ep.audio_url === cur.audio_url) return true;
      return false;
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
      return Boolean(ep?.id && this.podcasts.isDownloaded(ep.id));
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
      if (this.isEpisodeDownloaded(ep)) return 'Remover download offline';
      return 'Baixar e salvar episódio';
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
      return date.toLocaleDateString('pt-BR', { day: '2-digit', month: 'short', year: 'numeric' });
    },
    handlePlayPrimary() {
      if (!this.primaryEpisode) return;
      const idx = this.episodes.findIndex((ep) => String(ep.id) === String(this.primaryEpisode.id));
      this.handlePlayEpisode(this.primaryEpisode, Math.max(0, idx));
    },
    handlePlayEpisode(ep, indexInList = 0) {
      const queue = this.filteredEpisodes.slice(indexInList + 1);
      this.player.play_episode(ep, {
        queue,
        show_rate: this.subscription?.default_playback_rate ?? null,
      });
    },
    handlePlayChapter(ep, indexInList, startSeconds) {
      const queue = this.filteredEpisodes.slice(indexInList + 1);
      this.player.play_episode(ep, {
        queue,
        start_seconds: Math.max(0, Number(startSeconds) || 0),
        force_restart: true,
        show_rate: this.subscription?.default_playback_rate ?? null,
      });
    },
    handleAddToQueue(ep) {
      this.player.add_to_podcast_queue(ep);
      this.app.showToast({ message: 'Episódio adicionado à fila.', type: 'info' });
    },
    async handleToggleDownload(ep) {
      if (!ep?.id) return;
      try {
        if (this.isEpisodeDownloaded(ep)) {
          await this.podcasts.removeEpisodeAudio(ep);
          this.app.showToast({ message: 'Áudio offline removido.', type: 'info' });
        } else {
          await this.podcasts.downloadEpisodeAudio(ep, { save: true, show: this.showData });
          this.app.showToast({ message: 'Episódio baixado e salvo em Podcasts!', type: 'success' });
        }
      } catch (err) {
        this.app.showToast({ message: err?.message || 'Erro ao baixar episódio.', type: 'error' });
      }
    },
  },
};
</script>

<style scoped>
.show-detail-view {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
  height: 100%;
  min-height: 0;
  color: var(--text-primary);
}

.detail-topbar {
  display: flex;
  align-items: center;
  flex-shrink: 0;
}

.back-btn {
  display: inline-flex;
  align-items: center;
  gap: var(--space-2);
  height: 34px;
  padding: 0 var(--space-3);
  border-radius: var(--radius-pill);
  border: 1px solid transparent;
  background: var(--surface-1);
  color: var(--text-primary);
  font-size: 0.84rem;
  font-weight: 600;
  cursor: pointer;
  transition: background var(--transition-fast), transform var(--transition-fast);
}

.back-btn:hover {
  background: var(--surface-2);
  transform: translateX(-2px);
}

.back-btn:active {
  transform: scale(0.97);
}

.detail-scroll {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
  padding-right: 2px;
}

/* Hero Flush (padrão PlaylistHeader) */
.show-hero {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
  padding: var(--space-5);
  border-radius: var(--radius-md);
  background: linear-gradient(
    135deg,
    rgba(53, 90, 253, 0.14) 0%,
    rgba(124, 58, 237, 0.08) 55%,
    transparent 100%
  );
  border-bottom: 1px solid var(--glass-border);
}

.hero-main {
  display: flex;
  gap: var(--space-5);
  align-items: flex-start;
}

.hero-cover-wrap {
  position: relative;
  width: 140px;
  height: 140px;
  border-radius: var(--radius-md);
  overflow: hidden;
  flex-shrink: 0;
  box-shadow: var(--shadow-elevated);
  background: var(--surface-2);
}

.hero-cover {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}

.hero-source-badge {
  position: absolute;
  bottom: 8px;
  left: 8px;
  padding: 3px 9px;
  border-radius: var(--radius-pill);
  font-size: 0.7rem;
  font-weight: 700;
  color: #ffffff;
}

.hero-source-badge.is-rss {
  background: var(--amber);
  color: #111827;
}

.hero-source-badge.is-yt {
  background: var(--red);
}

.hero-info {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
}

.hero-eyebrow-row {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  flex-wrap: wrap;
}

.preview-pill {
  padding: 2px 9px;
  border-radius: var(--radius-pill);
  background: rgba(53, 90, 253, 0.14);
  color: var(--blue);
  font-size: 0.72rem;
  font-weight: 700;
  letter-spacing: 0.02em;
}

.hero-ep-count {
  font-size: 0.78rem;
  font-weight: 600;
  color: var(--text-muted);
}

.hero-title {
  margin: 0;
  font-size: var(--fontsize-md);
  font-weight: 700;
  color: var(--text-primary);
  line-height: 1.2;
}

.hero-author-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  align-self: flex-start;
  border: none;
  background: transparent;
  padding: 0;
  color: var(--blue);
  font-size: 0.9rem;
  font-weight: 600;
  cursor: pointer;
  transition: color var(--transition-fast), transform var(--transition-fast);
}

.hero-author-btn:hover {
  text-decoration: underline;
}

.hero-author-btn:active {
  transform: scale(0.97);
}

.hero-description-wrap {
  margin-top: var(--space-1);
}

.hero-description {
  margin: 0;
  font-size: 0.88rem;
  line-height: 1.5;
  color: var(--text-secondary);
}

.hero-description.is-clamped {
  display: -webkit-box;
  -webkit-line-clamp: 3;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.text-toggle-btn {
  margin-top: 4px;
  border: none;
  background: transparent;
  padding: 0;
  color: var(--blue);
  font-size: 0.8rem;
  font-weight: 600;
  cursor: pointer;
  transition: color var(--transition-fast), transform var(--transition-fast);
}

.text-toggle-btn:hover {
  text-decoration: underline;
}

.text-toggle-btn:active {
  transform: scale(0.97);
}

.hero-controls {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-3);
  flex-wrap: wrap;
  padding-top: var(--space-3);
  border-top: 1px solid var(--glass-border);
}

.hero-action-buttons {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  flex-wrap: wrap;
}

.sub-selectors {
  display: inline-flex;
  align-items: center;
  gap: var(--space-2);
  flex-wrap: wrap;
  padding: 2px var(--space-2);
  border-radius: var(--radius-pill);
  background: var(--surface-1);
}

.inline-meta-control {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 32px;
  padding: 0 var(--space-2);
  color: var(--text-secondary);
  font-size: 0.8rem;
}

.control-label {
  font-weight: 600;
  color: var(--text-muted);
}

.inline-dropdown {
  width: auto;
}

.inline-dropdown :deep(.dropdown-trigger) {
  min-height: 28px;
  padding: 0 var(--space-2);
  border: none;
  border-radius: var(--radius-pill);
  background: transparent;
  color: var(--text-primary);
  font-size: 0.82rem;
  font-weight: 600;
  gap: 6px;
  box-shadow: none;
}

.inline-dropdown :deep(.dropdown-trigger:hover),
.inline-dropdown :deep(.dropdown-trigger.is-open) {
  background: var(--surface-2);
  box-shadow: none;
}

.inline-dropdown :deep(.arrow-icon) {
  margin-left: 0;
  color: var(--text-muted);
}

.control-divider {
  width: 1px;
  height: 16px;
  background: var(--glass-border);
}

.icon-text-btn {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 28px;
  padding: 0 var(--space-2);
  border: none;
  border-radius: var(--radius-pill);
  background: transparent;
  color: var(--text-secondary);
  font-size: 0.8rem;
  font-weight: 600;
  cursor: pointer;
  transition: background var(--transition-fast), color var(--transition-fast), transform var(--transition-fast);
}

.icon-text-btn:hover {
  background: var(--surface-2);
  color: var(--blue);
}

.icon-text-btn:active {
  transform: scale(0.97);
}

.rf-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: var(--space-2);
  height: 36px;
  padding: 0 var(--space-4);
  border-radius: var(--radius-pill);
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
  box-shadow: var(--shadow-xs);
}

.rf-btn-primary:hover:not(:disabled) {
  filter: brightness(1.08);
  transform: translateY(-1px);
}

.rf-btn-soft {
  background: var(--surface-2);
  color: var(--text-primary);
}

.rf-btn-soft:hover:not(:disabled) {
  background: var(--surface-3);
}

.rf-btn-ghost {
  background: transparent;
  color: var(--text-secondary);
}

.rf-btn-ghost:hover:not(:disabled) {
  background: var(--surface-2);
  color: var(--text-primary);
}

.rf-btn-danger-ghost {
  background: transparent;
  color: var(--red);
}

.rf-btn-danger-ghost:hover:not(:disabled) {
  background: var(--red-high);
}

/* Barra de filtros com KademTabs */
.episodes-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-3);
  flex-wrap: wrap;
}

.episodes-filter-tabs {
  flex: 1 1 auto;
  min-width: 0;
}

.local-search-box {
  position: relative;
  width: 240px;
  max-width: 100%;
  flex-shrink: 0;
}

.search-icon {
  position: absolute;
  left: 12px;
  top: 50%;
  transform: translateY(-50%);
  color: var(--text-muted);
  font-size: 0.82rem;
  pointer-events: none;
}

.local-search-input {
  width: 100%;
  height: 36px;
  padding: 0 32px 0 34px;
  border-radius: var(--radius-pill);
  border: 1px solid var(--glass-border);
  background: var(--surface-1);
  color: var(--text-primary);
  font-size: 0.84rem;
  box-shadow: none;
  outline: none;
  transition: border-color var(--transition-fast), background var(--transition-fast);
}

.local-search-input:focus {
  border-color: var(--blue);
  background: var(--surface-0);
  outline: none;
}

.clear-search-btn {
  position: absolute;
  right: 8px;
  top: 50%;
  transform: translateY(-50%);
  width: 22px;
  height: 22px;
  border: none;
  border-radius: var(--radius-full);
  background: transparent;
  color: var(--text-muted);
  display: grid;
  place-items: center;
  cursor: pointer;
  transition: background var(--transition-fast), color var(--transition-fast), transform var(--transition-fast);
}

.clear-search-btn:hover {
  background: var(--surface-2);
  color: var(--text-primary);
}

.clear-search-btn:active {
  transform: translateY(-50%) scale(0.97);
}

/* Linhas Editoriais de Episódios */
.episodes-list {
  display: flex;
  flex-direction: column;
}

.episode-row {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: var(--space-4);
  padding: var(--space-4) var(--space-3);
  border-radius: var(--radius-sm);
  border-bottom: 1px solid var(--glass-border);
  background: transparent;
  transition: background var(--transition-fast), opacity var(--transition-fast);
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

.ep-main {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 5px;
}

.ep-meta-row {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  font-size: 0.76rem;
  color: var(--text-muted);
}

.inline-equalizer {
  display: inline-flex;
  align-items: flex-end;
  justify-content: center;
  gap: 2px;
  height: 11px;
  flex-shrink: 0;
}

.inline-equalizer span {
  width: 2.5px;
  height: 100%;
  border-radius: 1px;
  background: var(--blue);
  animation: eqBounce 0.72s ease-in-out infinite alternate;
}

.inline-equalizer span:nth-child(2) {
  animation-delay: 0.2s;
}

.inline-equalizer span:nth-child(3) {
  animation-delay: 0.4s;
}

@keyframes eqBounce {
  0% { height: 28%; }
  100% { height: 100%; }
}

.ep-duration,
.chapters-badge {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}

.chapters-badge {
  padding: 2px 8px;
  border: none;
  border-radius: var(--radius-pill);
  background: var(--surface-2);
  color: var(--ai-accent);
  font-size: 0.72rem;
  font-weight: 600;
  cursor: pointer;
  transition: background var(--transition-fast), transform var(--transition-fast);
}

.chapters-badge:hover {
  background: var(--surface-3);
}

.chapters-badge:active {
  transform: scale(0.97);
}

.ep-title {
  margin: 0;
  font-size: 0.96rem;
  font-weight: 600;
  color: var(--text-primary);
  line-height: 1.35;
  cursor: pointer;
}

.episode-row.is-active .ep-title {
  color: var(--blue);
  font-weight: 700;
}

.ep-desc {
  margin: 0;
  font-size: 0.84rem;
  line-height: 1.48;
  color: var(--text-secondary);
}

.ep-desc.is-clamped {
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.ep-chapters-list {
  display: flex;
  flex-direction: column;
  gap: 2px;
  margin-top: var(--space-2);
  padding-left: var(--space-3);
  border-left: 2px solid var(--glass-border);
}

.ep-chapter-item {
  display: flex;
  align-items: center;
  gap: var(--space-3);
  padding: 5px var(--space-2);
  border: none;
  border-radius: var(--radius-xs);
  background: transparent;
  color: var(--text-secondary);
  font-size: 0.8rem;
  text-align: left;
  cursor: pointer;
  transition: background var(--transition-fast), color var(--transition-fast), transform var(--transition-fast);
}

.ep-chapter-item:hover {
  background: var(--surface-3);
  color: var(--text-primary);
}

.ep-chapter-item:active {
  transform: scale(0.97);
}

.chapter-time {
  font-variant-numeric: tabular-nums;
  font-weight: 700;
  color: var(--blue);
  min-width: 44px;
}

.chapter-name {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.ep-progress-row {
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
}

.ep-actions {
  display: flex;
  align-items: center;
  flex-shrink: 0;
  gap: var(--space-2);
  opacity: 0.55;
  transition: opacity var(--transition-fast);
}

.episode-row:hover .ep-actions,
.episode-row:focus-within .ep-actions,
.episode-row.is-active .ep-actions {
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
    transform var(--transition-fast);
}

.ep-btn:hover:not(:disabled) {
  background: var(--surface-3);
  color: var(--text-primary);
}

.ep-btn:active:not(:disabled) {
  transform: scale(0.97);
}

.ep-icon-btn {
  width: 32px;
  padding: 0;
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

.loading-box,
.empty-episodes {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  text-align: center;
  gap: var(--space-3);
  padding: var(--space-10) var(--space-4);
  border-radius: var(--radius-lg);
  color: var(--text-muted);
}

.loading-icon,
.empty-ep-icon {
  font-size: 1.7rem;
  color: var(--blue);
}

@media (hover: none) {
  .ep-actions {
    opacity: 1;
  }
}

@media (max-width: 768px) {
  .show-hero {
    padding: var(--space-4);
  }

  .hero-main {
    flex-direction: column;
    gap: var(--space-3);
  }

  .hero-cover-wrap {
    width: 96px;
    height: 96px;
  }

  .local-search-box {
    width: 100%;
  }

  .episode-row {
    flex-direction: column;
    gap: var(--space-3);
    padding: var(--space-3) var(--space-2);
  }

  .ep-actions {
    width: 100%;
    opacity: 1;
  }
}
</style>
