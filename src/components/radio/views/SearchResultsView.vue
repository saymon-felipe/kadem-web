<template>
  <section class="search-results-view">
    <header class="search-header-bar">
      <div class="search-heading">
        <span class="search-eyebrow">
          <font-awesome-icon icon="magnifying-glass" />
          <span>Busca Unificada</span>
        </span>
        <h2 class="search-title">
          Resultados para
          <span class="search-query-highlight">"{{ discovery.search_query }}"</span>
        </h2>
      </div>

      <div class="search-header-actions">
        <div ref="filterMenuRef" class="filter-dropdown-wrap">
          <button
            type="button"
            class="filter-icon-btn"
            :class="{ active: showFilterMenu || discovery.search_include_videos }"
            :aria-expanded="showFilterMenu"
            aria-haspopup="menu"
            aria-label="Filtros de busca"
            title="Filtros de busca"
            @click.stop="showFilterMenu = !showFilterMenu"
          >
            <font-awesome-icon icon="sliders" />
            <span
              v-if="discovery.search_include_videos"
              class="filter-active-dot"
              aria-hidden="true"
            ></span>
          </button>

          <Transition name="popup-anim">
            <div
              v-if="showFilterMenu"
              class="search-filter-dropdown glass"
              role="menu"
              @click.stop
            >
              <div class="filter-dropdown-header">Filtros de busca</div>
              <label class="filter-toggle-row" :class="{ 'is-disabled': discovery.search_loading }">
                <div class="filter-toggle-copy">
                  <span class="filter-toggle-title">
                    <font-awesome-icon icon="film" class="filter-row-icon" />
                    <span>Incluir vídeos do YouTube</span>
                  </span>
                  <small>Mostra vídeos avulsos além do YouTube Music</small>
                </div>
                <input
                  type="checkbox"
                  role="switch"
                  class="kadem-toggle-input"
                  :checked="discovery.search_include_videos"
                  :disabled="discovery.search_loading"
                  @change="toggleIncludeYoutubeVideos"
                />
              </label>
            </div>
          </Transition>
        </div>

        <button
          type="button"
          class="clear-search-btn"
          @click="handleClearSearch"
        >
          <font-awesome-icon icon="xmark" />
          <span>Limpar busca</span>
        </button>
      </div>
    </header>

    <KademTabs
      v-model="activeType"
      :tabs="searchTabs"
      aria-label="Filtrar resultados"
    />

    <Transition name="fade-switch" mode="out-in">
      <KademSkeletonGroup
        v-if="discovery.search_loading"
        key="search-loading"
        class="search-skeleton"
        label="Buscando conteúdos…"
      >
        <div class="sk-block">
          <KademSkeleton :width="160" :height="18" />
          <div v-for="n in 4" :key="n" class="sk-track-row" :style="{ '--sk-delay': `${n * 65}ms` }">
            <KademSkeleton shape="block" :width="44" :height="44" />
            <div class="sk-meta">
              <KademSkeleton width="64%" :height="12" />
              <KademSkeleton width="38%" :height="10" />
            </div>
            <KademSkeleton shape="pill" :width="96" :height="28" />
          </div>
        </div>
        <div class="sk-block">
          <KademSkeleton :width="190" :height="18" />
          <div class="sk-cards-grid">
            <div v-for="n in 4" :key="n" class="sk-card">
              <KademSkeleton shape="block" width="100%" :height="140" />
              <KademSkeleton width="78%" :height="12" />
              <KademSkeleton width="52%" :height="10" />
            </div>
          </div>
        </div>
      </KademSkeletonGroup>

      <div v-else-if="discovery.error && !hasAnyResult" key="search-error" class="state-card">
        <div class="state-icon">
          <font-awesome-icon icon="magnifying-glass" />
        </div>
        <h3>Erro na pesquisa</h3>
        <p>{{ discovery.error }}</p>
        <button type="button" class="action-pill primary" @click="retrySearch">
          <font-awesome-icon icon="arrows-rotate" />
          <span>Tentar novamente</span>
        </button>
      </div>

      <div v-else-if="!hasAnyResult" key="search-empty" class="state-card">
        <div class="state-icon">
          <font-awesome-icon icon="magnifying-glass" />
        </div>
        <h3>Nenhum resultado encontrado</h3>
        <p>
          Não encontramos músicas, podcasts, episódios ou criadores para
          "<strong>{{ discovery.search_query }}</strong>".
        </p>
        <button type="button" class="action-pill secondary" @click="handleClearSearch">
          <font-awesome-icon icon="xmark" />
          <span>Voltar para descoberta</span>
        </button>
      </div>

      <div v-else :key="`results-${activeType}`" class="results-sections">
        <!-- Seção Músicas -->
        <section v-if="showMusicSection" class="result-section">
          <div class="section-head">
            <div class="section-title-group">
              <font-awesome-icon icon="music" class="section-fa" />
              <h3>Músicas</h3>
              <span class="section-count">{{ musicItems.length }}</span>
            </div>
          </div>

          <div class="music-rows-list">
            <div
              v-for="(track, idx) in musicItems"
              :key="track.youtube_id || track.deezer_id || idx"
              class="music-row"
              :class="{ playing: isTrackPlaying(track), resolving: isResolvingTrack(track) }"
              @click="playTrack(track)"
            >
              <div class="thumb-wrap">
                <img
                  :src="track.thumbnail || defaultMusicCover"
                  :alt="decodeTitle(track.title)"
                  class="music-thumb"
                  loading="lazy"
                  @error="onImageError"
                />
                <div class="thumb-play-overlay" :class="{ visible: isResolvingTrack(track) }">
                  <font-awesome-icon v-if="isResolvingTrack(track)" icon="spinner" spin />
                  <font-awesome-icon v-else :icon="isTrackPlaying(track) && player.is_playing ? 'pause' : 'play'" />
                </div>
              </div>
              <div class="music-info">
                <div class="track-title-line">
                  <span
                    v-if="isTrackPlaying(track) && player.is_playing"
                    class="equalizer-bars"
                    aria-hidden="true"
                  >
                    <span></span><span></span><span></span>
                  </span>
                  <strong class="music-title" :title="decodeTitle(track.title)">
                    {{ decodeTitle(track.title) }}
                  </strong>
                </div>
                <button
                  v-if="track.channel"
                  type="button"
                  class="author-link"
                  @click.stop="openTrackCreator(track)"
                >
                  {{ decodeTitle(track.channel) }}
                </button>
              </div>
              <span class="music-duration">
                {{ formatDuration(track.duration_seconds) || "—" }}
              </span>
              <div class="row-actions">
                <button
                  type="button"
                  class="icon-btn primary"
                  :disabled="!canPlayTrack(track) || isResolvingTrack(track)"
                  :title="isTrackPlaying(track) && player.is_playing ? 'Pausar' : 'Tocar'"
                  @click.stop="playTrack(track)"
                >
                  <font-awesome-icon v-if="isResolvingTrack(track)" icon="spinner" spin />
                  <font-awesome-icon v-else :icon="isTrackPlaying(track) && player.is_playing ? 'pause' : 'play'" />
                </button>
                <div class="secondary-actions">
                  <button
                    type="button"
                    class="icon-btn radio-btn"
                    :disabled="!canStartRadio(track) || startingRadioKey === trackKey(track)"
                    title="Iniciar rádio infinita"
                    @click.stop="startRadio(track)"
                  >
                    <font-awesome-icon v-if="startingRadioKey === trackKey(track)" icon="spinner" spin />
                    <font-awesome-icon v-else icon="infinity" />
                  </button>
                  <button
                    type="button"
                    class="icon-btn"
                    :disabled="!canPlayTrack(track)"
                    title="Adicionar à fila"
                    @click.stop="queueTrack(track)"
                  >
                    <font-awesome-icon icon="list-ul" />
                  </button>
                  <button
                    type="button"
                    class="icon-btn"
                    :disabled="!canPlayTrack(track)"
                    title="Adicionar à playlist"
                    @click.stop="$emit('add-track-to-playlist', track)"
                  >
                    <font-awesome-icon icon="plus" />
                  </button>
                </div>
              </div>
            </div>
          </div>
        </section>

        <!-- Seção Podcasts & Shows -->
        <section v-if="showPodcastsSection" class="result-section">
          <div class="section-head">
            <div class="section-title-group">
              <font-awesome-icon icon="podcast" class="section-fa" />
              <h3>Podcasts &amp; Shows</h3>
              <span class="section-count">{{ podcastItems.length }}</span>
            </div>
          </div>

          <div class="cards-grid">
            <article
              v-for="show in podcastItems"
              :key="getPodcastKey(show)"
              class="show-card"
              @click="openShowItem(show)"
            >
              <div class="show-cover-wrap">
                <img
                  :src="show.artwork_url || defaultMusicCover"
                  :alt="decodeTitle(show.title)"
                  class="show-cover"
                  loading="lazy"
                  @error="onImageError"
                />
                <span class="source-badge" :class="{ youtube: isYoutubeShow(show) }">
                  <font-awesome-icon :icon="isYoutubeShow(show) ? 'radio' : 'rss'" />
                  <span>{{ isYoutubeShow(show) ? "YouTube" : "RSS" }}</span>
                </span>
                <button
                  type="button"
                  class="cover-play-btn"
                  :class="{ 'is-visible': isPlayingPodcast(show) }"
                  :disabled="isPlayingPodcast(show)"
                  title="Tocar episódio mais recente"
                  @click.stop="playPodcastQuick(show)"
                >
                  <font-awesome-icon v-if="isPlayingPodcast(show)" icon="spinner" spin />
                  <font-awesome-icon v-else icon="play" />
                </button>
              </div>
              <div class="show-body">
                <strong class="card-title line-clamp-2" :title="decodeTitle(show.title)">
                  {{ decodeTitle(show.title) }}
                </strong>
                <button
                  v-if="show.author"
                  type="button"
                  class="author-link"
                  @click.stop="openShowCreator(show)"
                >
                  {{ decodeTitle(show.author) }}
                </button>
              </div>
              <div class="show-footer">
                <button
                  type="button"
                  class="subscribe-btn"
                  :class="{ subscribed: isShowSubscribed(show) }"
                  :disabled="isSubscribing(show) || (!isShowSubscribed(show) && !canSubscribe(show))"
                  @click.stop="handleSubscribePodcast(show)"
                >
                  <font-awesome-icon v-if="isSubscribing(show)" icon="spinner" spin />
                  <font-awesome-icon v-else :icon="isShowSubscribed(show) ? 'check' : 'plus'" />
                  <span>{{ isShowSubscribed(show) ? "Seguindo" : "Seguir" }}</span>
                </button>
              </div>
            </article>
          </div>
        </section>

        <!-- Seção Episódios -->
        <section v-if="showEpisodesSection" class="result-section">
          <div class="section-head">
            <div class="section-title-group">
              <font-awesome-icon icon="headphones" class="section-fa" />
              <h3>Episódios</h3>
              <span class="section-count">{{ episodeItems.length }}</span>
            </div>
          </div>

          <div class="episodes-grid">
            <article
              v-for="(ep, idx) in episodeItems"
              :key="ep.id || ep.external_id || idx"
              class="episode-card"
              :class="{ playing: isEpisodePlaying(ep), disabled: !canPlayEpisode(ep) }"
              @click="canPlayEpisode(ep) && playEpisode(ep)"
            >
              <div class="thumb-wrap lg">
                <img
                  :src="ep.thumbnail_url || ep.show_artwork_url || defaultMusicCover"
                  :alt="decodeTitle(ep.title)"
                  class="episode-cover"
                  loading="lazy"
                  @error="onImageError"
                />
                <div v-if="canPlayEpisode(ep)" class="thumb-play-overlay">
                  <font-awesome-icon :icon="isEpisodePlaying(ep) && player.is_playing ? 'pause' : 'play'" />
                </div>
              </div>
              <div class="episode-body">
                <span class="episode-show-name">{{ decodeTitle(ep.show_title || ep.author || "Podcast") }}</span>
                <div class="track-title-line">
                  <span
                    v-if="isEpisodePlaying(ep) && player.is_playing"
                    class="equalizer-bars"
                    aria-hidden="true"
                  >
                    <span></span><span></span><span></span>
                  </span>
                  <strong class="card-title line-clamp-2" :title="decodeTitle(ep.title)">
                    {{ decodeTitle(ep.title) }}
                  </strong>
                </div>
                <div class="episode-meta-line">
                  <span v-if="ep.published_at">{{ formatRelativeDate(ep.published_at) }}</span>
                  <span v-if="ep.published_at && ep.duration_seconds"> • </span>
                  <span v-if="ep.duration_seconds">{{ formatDuration(ep.duration_seconds) }}</span>
                </div>
              </div>
              <div class="episode-actions">
                <button
                  type="button"
                  class="icon-btn primary"
                  :disabled="!canPlayEpisode(ep)"
                  :title="isEpisodePlaying(ep) && player.is_playing ? 'Pausar' : 'Tocar'"
                  @click.stop="playEpisode(ep)"
                >
                  <font-awesome-icon :icon="isEpisodePlaying(ep) && player.is_playing ? 'pause' : 'play'" />
                </button>
                <button
                  type="button"
                  class="icon-btn secondary-row-btn"
                  :disabled="!canPlayEpisode(ep)"
                  title="Adicionar à fila"
                  @click.stop="queueEpisode(ep)"
                >
                  <font-awesome-icon icon="plus" />
                </button>
              </div>
            </article>
          </div>
        </section>

        <!-- Seção Criadores / Artistas -->
        <section v-if="showCreatorsSection" class="result-section">
          <div class="section-head">
            <div class="section-title-group">
              <font-awesome-icon icon="users" class="section-fa" />
              <h3>Criadores &amp; Artistas</h3>
              <span class="section-count">{{ creatorItems.length }}</span>
            </div>
          </div>

          <div class="creators-grid">
            <article
              v-for="creator in creatorItems"
              :key="`${creator.source_type}:${creator.external_id}`"
              class="creator-card"
              @click="$emit('open-creator', creator)"
            >
              <div class="creator-avatar-wrap">
                <img
                  v-if="creator.avatar_url && !failedAvatars[creatorKey(creator)]"
                  :src="creator.avatar_url"
                  :alt="decodeTitle(creator.name)"
                  class="creator-avatar"
                  loading="lazy"
                  @error="markAvatarFailed(creator)"
                />
                <div v-else class="creator-avatar-fallback">
                  {{ getCreatorInitial(creator.name) }}
                </div>
              </div>
              <strong class="card-title text-center line-clamp-2" :title="decodeTitle(creator.name)">
                {{ decodeTitle(creator.name) }}
              </strong>
              <span class="creator-badge">{{ creatorSourceLabel(creator.source_type) }}</span>
              <div class="creator-card-actions">
                <button
                  type="button"
                  class="subscribe-btn sm"
                  :class="{ subscribed: isCreatorFollowed(creator) }"
                  :disabled="isFollowingAction(creator)"
                  @click.stop="toggleFollowCreator(creator)"
                >
                  <font-awesome-icon v-if="isFollowingAction(creator)" icon="spinner" spin />
                  <font-awesome-icon v-else :icon="isCreatorFollowed(creator) ? 'user-check' : 'user-plus'" />
                  <span>{{ isCreatorFollowed(creator) ? "Seguindo" : "Seguir" }}</span>
                </button>
              </div>
            </article>
          </div>
        </section>
      </div>
    </Transition>
  </section>
</template>

<script setup>
import { computed, onBeforeUnmount, onMounted, ref } from "vue";
import defaultMusicCover from "@/assets/images/kadem-default-music.jpg";
import { decode_html_entities } from "@/utils/string_helpers";
import KademSkeleton from "@/components/ui/KademSkeleton.vue";
import KademSkeletonGroup from "@/components/ui/KademSkeletonGroup.vue";
import { useDiscoveryStore } from "@/stores/discovery";
import { usePodcastsStore } from "@/stores/podcasts";
import { usePlayerStore } from "@/stores/player";
import { useAppStore } from "@/stores/app";
import { radioFlowApi } from "@/services/radioFlowApi";
import {
  canPlayTrack,
  canStartRadio,
  creatorSourceLabel,
  findFollowedCreatorRecord,
  findSubscribedShow,
  formatDuration,
  formatRelativeDate,
  getCreatorInitial,
  getPodcastKey,
  isEpisodeCurrentlyPlaying,
  isTrackCurrentlyPlaying,
  normalizeDiscoveredEpisode,
  resolveSubscribePayload,
  toCreatorPayloadFromShow,
  toCreatorPayloadFromTrack,
  toSafeHttpUrl,
} from "./discoveryHelpers";

const emit = defineEmits([
  "open-show",
  "open-creator",
  "add-track-to-playlist",
  "clear-search",
]);

const discovery = useDiscoveryStore();
const podcasts = usePodcastsStore();
const player = usePlayerStore();
const app = useAppStore();

const subscribingKeys = ref({});
const followingKeys = ref({});
const startingRadioKey = ref(null);
const resolvingTrackKey = ref(null);
const playingPodcastKey = ref(null);
const failedAvatars = ref({});

const musicItems = computed(() => discovery.search_results?.music || []);
const podcastItems = computed(() => discovery.search_results?.podcasts || []);
const episodeItems = computed(() => discovery.search_results?.episodes || []);
const creatorItems = computed(() => discovery.search_results?.creators || []);

const activeType = computed({
  get: () => discovery.search_type || "all",
  set: (val) => {
    if (val && val !== (discovery.search_type || "all")) {
      void selectFilter(val);
    }
  },
});

const searchTabs = computed(() => [
  { id: "all", label: "Tudo", icon: "compass", badge: tabCount("all") || undefined },
  { id: "music", label: "Músicas", icon: "music", badge: tabCount("music") || undefined },
  { id: "podcasts", label: "Podcasts", icon: "podcast", badge: tabCount("podcasts") || undefined },
  { id: "episodes", label: "Episódios", icon: "headphones", badge: tabCount("episodes") || undefined },
  { id: "creators", label: "Criadores", icon: "users", badge: tabCount("creators") || undefined },
]);

const hasAnyResult = computed(() => (
  musicItems.value.length > 0
  || podcastItems.value.length > 0
  || episodeItems.value.length > 0
  || creatorItems.value.length > 0
));

const showMusicSection = computed(() => (
  (activeType.value === "all" || activeType.value === "music") && musicItems.value.length > 0
));
const showPodcastsSection = computed(() => (
  (activeType.value === "all" || activeType.value === "podcasts") && podcastItems.value.length > 0
));
const showEpisodesSection = computed(() => (
  (activeType.value === "all" || activeType.value === "episodes") && episodeItems.value.length > 0
));
const showCreatorsSection = computed(() => (
  (activeType.value === "all" || activeType.value === "creators") && creatorItems.value.length > 0
));

const decodeTitle = (text) => decode_html_entities(text || "");

const onImageError = (event) => {
  if (event?.target && event.target.src !== defaultMusicCover) {
    event.target.src = defaultMusicCover;
  }
};

const creatorKey = (creator) => `${creator?.source_type || ""}:${creator?.external_id || ""}`;
const markAvatarFailed = (creator) => {
  const key = creatorKey(creator);
  if (key) failedAvatars.value = { ...failedAvatars.value, [key]: true };
};

function tabCount(id) {
  if (id === "music") return musicItems.value.length;
  if (id === "podcasts") return podcastItems.value.length;
  if (id === "episodes") return episodeItems.value.length;
  if (id === "creators") return creatorItems.value.length;
  return musicItems.value.length + podcastItems.value.length + episodeItems.value.length + creatorItems.value.length;
}

const showFilterMenu = ref(false);
const filterMenuRef = ref(null);

function handleOutsideFilterClick(event) {
  if (!showFilterMenu.value) return;
  if (filterMenuRef.value?.contains(event.target)) return;
  showFilterMenu.value = false;
}

function handleFilterKeydown(event) {
  if (event.key === "Escape" && showFilterMenu.value) {
    showFilterMenu.value = false;
  }
}

onMounted(() => {
  document.addEventListener("click", handleOutsideFilterClick);
  document.addEventListener("keydown", handleFilterKeydown);
});

onBeforeUnmount(() => {
  document.removeEventListener("click", handleOutsideFilterClick);
  document.removeEventListener("keydown", handleFilterKeydown);
});

function toggleIncludeYoutubeVideos() {
  if (!discovery.search_query || discovery.search_loading) return;
  discovery.search(discovery.search_query, {
    type: activeType.value,
    include_videos: !discovery.search_include_videos,
  });
}

async function selectFilter(type) {
  if (!discovery.search_query) return;
  try {
    await discovery.search(discovery.search_query, { type });
  } catch {
    app.showToast({ message: discovery.error || "Erro ao filtrar pesquisa.", type: "error" });
  }
}

async function retrySearch() {
  if (!discovery.search_query) return;
  try {
    await discovery.search(discovery.search_query, { type: activeType.value, force: true });
  } catch {
    app.showToast({ message: discovery.error || "Erro ao pesquisar.", type: "error" });
  }
}

function handleClearSearch() {
  discovery.clearSearch();
  emit("clear-search");
}

const trackKey = (track) => String(track?.youtube_id || track?.deezer_id || track?.id || track?.title || "");
const isResolvingTrack = (track) => Boolean(resolvingTrackKey.value && resolvingTrackKey.value === trackKey(track));
const isPlayingPodcast = (show) => Boolean(playingPodcastKey.value && playingPodcastKey.value === getPodcastKey(show));

const isTrackPlaying = (track) => (
  isTrackCurrentlyPlaying(player, track)
  || (
    player.active_context === "music"
    && Boolean(
      track?.deezer_id
      && player.current_music?.deezer_id
      && String(track.deezer_id) === String(player.current_music.deezer_id),
    )
  )
);
const isEpisodePlaying = (ep) => isEpisodeCurrentlyPlaying(player, ep);

function isYoutubeShow(show) {
  return show?.source_type === "youtube_channel" || show?.source_type === "youtube" || Boolean(show?.channel_id);
}

function canPlayEpisode(ep) {
  return Boolean(ep?.media_proxy_url || ep?.audio_url || (ep?.source_type === "youtube" && ep?.youtube_id));
}

function isShowSubscribed(show) {
  return Boolean(findSubscribedShow(podcasts, show));
}

function canSubscribe(show) {
  return Boolean(resolveSubscribePayload(show));
}

function isSubscribing(show) {
  return Boolean(subscribingKeys.value[getPodcastKey(show)]);
}

async function handleSubscribePodcast(show) {
  const existing = findSubscribedShow(podcasts, show);
  if (existing) {
    openShowItem(show);
    return;
  }
  let payload = resolveSubscribePayload(show);
  if (!payload) {
    app.showToast({ message: "Feed RSS ou canal indisponível para assinatura.", type: "warning" });
    return;
  }
  const key = getPodcastKey(show);
  subscribingKeys.value = { ...subscribingKeys.value, [key]: true };
  try {
    if (payload.itunes_id && !show.feed_url) {
      const preview = await discovery.previewPodcast(show);
      const resolvedFeedUrl = preview?.show?.feed_url || preview?.feed_url;
      if (resolvedFeedUrl) {
        payload = { source_type: "rss", url_or_id: resolvedFeedUrl };
      }
    }
    const subscribed = await podcasts.subscribe(payload);
    app.showToast({
      message: `Seguindo ${decodeTitle(subscribed?.title || show.title)}.`,
      type: "success",
    });
  } catch (error) {
    app.showToast({
      message: error?.response?.data?.message || error?.message || "Não foi possível seguir o show.",
      type: "error",
    });
  } finally {
    const next = { ...subscribingKeys.value };
    delete next[key];
    subscribingKeys.value = next;
  }
}

async function playPodcastQuick(show) {
  if (!show) return;
  const key = getPodcastKey(show);
  if (playingPodcastKey.value === key) return;
  playingPodcastKey.value = key;
  try {
    const existing = findSubscribedShow(podcasts, show);
    if (existing) {
      const started = await radioFlowApi.play_podcast(existing);
      if (!started) {
        app.showToast({ message: "Nenhum episódio disponível para este podcast.", type: "warning" });
      }
      return;
    }
    const preview = await discovery.previewPodcast(show);
    const episodes = preview?.episodes || [];
    if (!episodes.length) {
      app.showToast({ message: "Nenhum episódio encontrado para este podcast.", type: "warning" });
      return;
    }
    await player.play_episode(episodes[0], { queue: episodes.slice(1, 15) });
  } catch (error) {
    app.showToast({
      message: error?.response?.data?.message || error?.message || "Não foi possível reproduzir este podcast.",
      type: "error",
    });
  } finally {
    if (playingPodcastKey.value === key) {
      playingPodcastKey.value = null;
    }
  }
}

function openShowItem(show) {
  const existing = findSubscribedShow(podcasts, show);
  if (existing) {
    emit("open-show", { ...show, ...existing, show_id: existing.show_id ?? existing.id });
  } else {
    emit("open-show", show);
  }
}

function openShowCreator(show) {
  const creator = toCreatorPayloadFromShow(show);
  if (creator) emit("open-creator", creator);
}

function openTrackCreator(track) {
  const creator = toCreatorPayloadFromTrack(track);
  if (creator) emit("open-creator", creator);
}

async function playTrack(track) {
  if (!canPlayTrack(track)) return;
  const key = trackKey(track);
  const needsResolve = !track.youtube_id && track.source !== "upload" && !track.local_id;
  if (needsResolve) {
    resolvingTrackKey.value = key;
  }
  try {
    await player.play_track(track, null);
  } finally {
    if (resolvingTrackKey.value === key) {
      resolvingTrackKey.value = null;
    }
  }
}

async function startRadio(track) {
  if (!canStartRadio(track)) return;
  const key = trackKey(track);
  startingRadioKey.value = key;
  try {
    const queue = await player.start_music_radio(track);
    if (!queue?.length) {
      app.showToast({ message: "Não foi possível iniciar rádio para esta faixa.", type: "warning" });
    }
  } finally {
    if (startingRadioKey.value === key) startingRadioKey.value = null;
  }
}

function queueTrack(track) {
  if (!canPlayTrack(track)) return;
  player.add_to_queue(track);
  app.showToast({ message: `"${decodeTitle(track.title)}" adicionada à fila.`, type: "success" });
}

async function playEpisode(ep) {
  const normalized = normalizeDiscoveredEpisode(ep);
  if (!normalized) return;
  await player.play_episode(normalized);
}

function queueEpisode(ep) {
  const normalized = normalizeDiscoveredEpisode(ep);
  if (!normalized?.id) return;
  player.add_to_podcast_queue(normalized);
  app.showToast({ message: `"${decodeTitle(ep.title)}" adicionado à fila.`, type: "success" });
}

function isCreatorFollowed(creator) {
  return podcasts.isFollowingCreator(creator?.source_type, creator?.external_id);
}

function isFollowingAction(creator) {
  return Boolean(followingKeys.value[`${creator?.source_type}:${creator?.external_id}`]);
}

async function toggleFollowCreator(creator) {
  if (!creator?.source_type || !creator?.external_id) return;
  const key = `${creator.source_type}:${creator.external_id}`;
  followingKeys.value = { ...followingKeys.value, [key]: true };
  try {
    const existing = findFollowedCreatorRecord(podcasts, creator);
    if (existing?.id) {
      await podcasts.unfollowCreator(existing.id);
      app.showToast({ message: `Você deixou de seguir ${decodeTitle(creator.name)}.`, type: "info" });
    } else {
      await podcasts.followCreator({
        source_type: creator.source_type,
        external_id: String(creator.external_id),
        name: creator.name || String(creator.external_id),
        avatar_url: toSafeHttpUrl(creator.avatar_url),
        external_url: toSafeHttpUrl(creator.external_url),
      });
      app.showToast({ message: `Seguindo ${decodeTitle(creator.name)}.`, type: "success" });
    }
  } catch (error) {
    app.showToast({
      message: error?.response?.data?.message || error?.message || "Erro ao atualizar criador.",
      type: "error",
    });
  } finally {
    const next = { ...followingKeys.value };
    delete next[key];
    followingKeys.value = next;
  }
}
</script>

<style scoped>
.search-results-view {
  display: flex;
  flex-direction: column;
  gap: var(--space-5);
  padding: 0;
  color: var(--text-primary);
  container-type: inline-size;
}

.search-header-bar {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: var(--space-4);
  flex-wrap: wrap;
}

.search-heading {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.search-eyebrow {
  display: inline-flex;
  align-items: center;
  gap: var(--space-2);
  font-size: 0.76rem;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  color: var(--blue);
}

.search-title {
  margin: 0;
  font-size: clamp(1.2rem, 1rem + 0.9vw, 1.65rem);
  color: var(--text-primary);
}

.search-query-highlight {
  color: var(--blue);
}

.clear-search-btn {
  display: inline-flex;
  align-items: center;
  gap: var(--space-2);
  padding: 8px var(--space-4);
  border-radius: var(--radius-pill);
  border: 1px solid var(--glass-border);
  background: var(--surface-2);
  color: var(--text-secondary);
  font-size: 0.84rem;
  font-weight: 600;
  cursor: pointer;
  transition: background var(--transition-fast), color var(--transition-fast), transform var(--transition-fast);
}

.clear-search-btn:hover {
  background: var(--surface-3);
  color: var(--text-primary);
}

.clear-search-btn:active {
  transform: scale(0.97);
}

.search-header-actions {
  display: inline-flex;
  align-items: center;
  gap: var(--space-2);
  flex-shrink: 0;
}

.filter-dropdown-wrap {
  position: relative;
}

.filter-icon-btn {
  position: relative;
  width: 36px;
  height: 36px;
  border-radius: var(--radius-pill);
  border: 1px solid var(--glass-border);
  background: var(--surface-2);
  color: var(--text-secondary);
  display: grid;
  place-items: center;
  font-size: 0.9rem;
  cursor: pointer;
  transition:
    background var(--transition-fast),
    color var(--transition-fast),
    border-color var(--transition-fast),
    transform var(--transition-fast);
}

.filter-icon-btn:hover {
  background: var(--surface-3);
  color: var(--text-primary);
}

.filter-icon-btn:active {
  transform: scale(0.95);
}

.filter-icon-btn.active {
  border-color: var(--blue);
  color: var(--blue);
  background: color-mix(in srgb, var(--blue) 14%, transparent);
}

.filter-active-dot {
  position: absolute;
  top: 6px;
  right: 6px;
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--blue);
}

.search-filter-dropdown {
  position: absolute;
  top: calc(100% + 8px);
  right: 0;
  width: 280px;
  padding: var(--space-3);
  border-radius: var(--radius-md);
  box-shadow: var(--shadow-elevated);
  z-index: 40;
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
}

.filter-dropdown-header {
  font-size: 0.72rem;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: var(--text-muted);
  padding-bottom: 4px;
  border-bottom: 1px solid var(--glass-border);
}

.filter-toggle-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-3);
  padding: 6px 4px;
  border-radius: var(--radius-sm);
  cursor: pointer;
}

.filter-toggle-row.is-disabled {
  opacity: 0.6;
  cursor: not-allowed;
}

.filter-toggle-copy {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}

.filter-toggle-title {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 0.84rem;
  font-weight: 600;
  color: var(--text-primary);
}

.filter-row-icon {
  color: var(--blue);
  font-size: 0.82rem;
}

.filter-toggle-copy small {
  font-size: 0.73rem;
  color: var(--text-muted);
  line-height: 1.3;
}

.kadem-toggle-input {
  appearance: none;
  width: 34px;
  height: 19px;
  border-radius: var(--radius-pill);
  background: var(--surface-3);
  position: relative;
  cursor: pointer;
  flex-shrink: 0;
  transition: background var(--transition-fast);
}

.kadem-toggle-input::after {
  content: '';
  position: absolute;
  top: 2px;
  left: 2px;
  width: 15px;
  height: 15px;
  border-radius: 50%;
  background: #ffffff;
  transition: transform var(--transition-fast);
}

.kadem-toggle-input:checked {
  background: var(--blue);
}

.kadem-toggle-input:checked::after {
  transform: translateX(15px);
}

.results-sections {
  display: flex;
  flex-direction: column;
  gap: var(--space-7);
}

.result-section {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
}

.section-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.section-title-group {
  display: inline-flex;
  align-items: center;
  gap: var(--space-3);
}

.section-title-group h3 {
  margin: 0;
  font-size: 1.08rem;
  color: var(--text-primary);
}

.section-fa {
  color: var(--blue);
}

.section-count {
  padding: 2px 9px;
  border-radius: var(--radius-pill);
  background: var(--surface-2);
  color: var(--text-muted);
  font-size: 0.76rem;
  font-weight: 700;
}

/* Flat Music Rows */
.music-rows-list {
  display: flex;
  flex-direction: column;
  padding: 0;
  gap: 2px;
  background: transparent;
}

.music-row {
  display: flex;
  align-items: center;
  gap: var(--space-4);
  padding: var(--space-3) var(--space-3);
  border-radius: var(--radius-sm);
  border-bottom: 1px solid var(--glass-border);
  background: transparent;
  cursor: pointer;
  transition: background var(--transition-fast), transform var(--transition-fast);
}

.music-row:hover {
  background: var(--surface-2);
}

.music-row:active {
  transform: scale(0.97);
}

.music-row.playing {
  background: var(--surface-3);
}

.music-row.playing .music-title {
  color: var(--color-info);
}

.thumb-wrap {
  position: relative;
  width: 48px;
  height: 48px;
  border-radius: var(--radius-xs);
  overflow: hidden;
  flex-shrink: 0;
  background: var(--surface-3);
  box-shadow: var(--shadow-xs);
}

.thumb-wrap.lg {
  width: 60px;
  height: 60px;
  border-radius: var(--radius-sm);
}

.music-thumb,
.episode-cover {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
  transition: filter var(--transition-fast);
}

.thumb-play-overlay {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgba(15, 23, 42, 0.52);
  color: #ffffff;
  font-size: 0.9rem;
  opacity: 0;
  transition: opacity var(--transition-fast);
  pointer-events: none;
}

.thumb-play-overlay svg {
  transform: scale(0.8);
  transition: transform var(--transition-fast);
}

.music-row:hover .thumb-play-overlay,
.episode-card:hover .thumb-play-overlay,
.thumb-play-overlay.visible {
  opacity: 1;
}

.music-row:hover .thumb-play-overlay svg,
.episode-card:hover .thumb-play-overlay svg,
.thumb-play-overlay.visible svg {
  transform: scale(1);
}

.music-row:hover .music-thumb,
.episode-card:hover .episode-cover {
  filter: brightness(0.75);
}

.music-info {
  min-width: 0;
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.track-title-line {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}

.music-title {
  font-size: 0.9rem;
  color: var(--text-primary);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  min-width: 0;
}

.equalizer-bars {
  display: inline-flex;
  align-items: flex-end;
  gap: 2px;
  height: 12px;
  flex-shrink: 0;
}

.equalizer-bars span {
  width: 2.5px;
  height: 100%;
  background: var(--color-info);
  border-radius: 1px;
  animation: eqBounce 0.72s ease-in-out infinite alternate;
}

.equalizer-bars span:nth-child(2) {
  animation-delay: 0.2s;
}

.equalizer-bars span:nth-child(3) {
  animation-delay: 0.4s;
}

@keyframes eqBounce {
  0% { height: 25%; }
  100% { height: 100%; }
}

.author-link {
  border: none;
  background: transparent;
  padding: 0;
  text-align: left;
  color: var(--text-muted);
  font-size: 0.8rem;
  cursor: pointer;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  max-width: 100%;
  transition: color var(--transition-fast);
}

.author-link:hover {
  color: var(--blue);
  text-decoration: underline;
}

.music-duration {
  font-size: 0.82rem;
  color: var(--text-muted);
  font-variant-numeric: tabular-nums;
  flex-shrink: 0;
}

.row-actions,
.episode-actions {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-shrink: 0;
}

.secondary-actions {
  display: flex;
  align-items: center;
  gap: 6px;
  opacity: 0.45;
  transition: opacity var(--transition-fast);
}

.music-row:hover .secondary-actions,
.music-row:focus-within .secondary-actions {
  opacity: 1;
}

.secondary-row-btn {
  opacity: 0.45;
  transition: opacity var(--transition-fast), background var(--transition-fast), color var(--transition-fast), transform var(--transition-fast);
}

.episode-card:hover .secondary-row-btn,
.episode-card:focus-within .secondary-row-btn {
  opacity: 1;
}

/* Shared pills & buttons */
.action-pill {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  padding: 8px var(--space-5);
  border-radius: var(--radius-pill);
  border: 1px solid transparent;
  font-size: 0.84rem;
  font-weight: 600;
  cursor: pointer;
  transition: transform var(--transition-fast), filter var(--transition-fast), background var(--transition-fast);
}

.action-pill.sm {
  padding: 6px var(--space-4);
  font-size: 0.78rem;
}

.action-pill.primary {
  background: var(--blue);
  color: #ffffff;
}

.action-pill.secondary {
  background: var(--surface-2);
  color: var(--text-primary);
  border-color: var(--glass-border);
}

.action-pill:hover:not(:disabled) {
  filter: brightness(1.06);
}

.action-pill:active:not(:disabled) {
  transform: scale(0.97);
}

.action-pill:disabled {
  opacity: 0.48;
  cursor: not-allowed;
}

.icon-btn {
  width: 32px;
  height: 32px;
  border-radius: var(--radius-full);
  border: 1px solid var(--glass-border);
  background: var(--surface-2);
  color: var(--text-secondary);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-size: 0.8rem;
  cursor: pointer;
  transition: background var(--transition-fast), color var(--transition-fast), transform var(--transition-fast);
}

.icon-btn:hover:not(:disabled) {
  background: var(--surface-3);
  color: var(--text-primary);
  transform: scale(1.05);
}

.icon-btn:active:not(:disabled) {
  transform: scale(0.97);
}

.icon-btn.primary {
  background: var(--blue);
  color: #ffffff;
  border-color: transparent;
}

.icon-btn.radio-btn:hover:not(:disabled) {
  background: rgba(124, 58, 237, 0.16);
  color: var(--ai-accent);
  border-color: var(--ai-accent);
}

.icon-btn:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

/* Podcasts grid */
.cards-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(175px, 1fr));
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
  transition: transform var(--transition-fast), background var(--transition-fast);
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
  border-radius: var(--radius-sm);
  overflow: hidden;
  background: var(--surface-3);
  box-shadow: var(--shadow-xs);
}

.show-cover {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}

.source-badge {
  position: absolute;
  top: var(--space-3);
  right: var(--space-3);
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 3px 8px;
  border-radius: var(--radius-pill);
  background: rgba(15, 23, 42, 0.78);
  color: #ffffff;
  font-size: 0.7rem;
  font-weight: 700;
}

.source-badge.youtube {
  background: rgba(214, 74, 46, 0.9);
}

.cover-play-btn {
  position: absolute;
  right: var(--space-3);
  bottom: var(--space-3);
  width: 38px;
  height: 38px;
  border-radius: var(--radius-full);
  border: none;
  background: var(--blue);
  color: #ffffff;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  box-shadow: var(--shadow-elevated);
  opacity: 0;
  transform: translateY(6px);
  transition:
    opacity var(--transition-spring),
    transform var(--transition-spring),
    filter var(--transition-fast);
}

.show-card:hover .cover-play-btn,
.show-card:focus-within .cover-play-btn,
.cover-play-btn.is-visible {
  opacity: 1;
  transform: translateY(0);
}

.cover-play-btn:hover:not(:disabled) {
  transform: scale(1.08);
  filter: brightness(1.08);
}

.cover-play-btn:active:not(:disabled) {
  transform: scale(0.97);
}

.cover-play-btn:disabled {
  opacity: 0.7;
  cursor: not-allowed;
}

.show-body {
  display: flex;
  flex-direction: column;
  gap: 3px;
  flex: 1;
  min-width: 0;
}

.card-title {
  font-size: 0.9rem;
  font-weight: 700;
  color: var(--text-primary);
  line-height: 1.3;
}

.line-clamp-2 {
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.show-footer {
  margin-top: auto;
}

.subscribe-btn {
  width: 100%;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  padding: 7px var(--space-4);
  border-radius: var(--radius-pill);
  border: 1px solid var(--glass-border);
  background: var(--surface-2);
  color: var(--text-primary);
  font-size: 0.8rem;
  font-weight: 600;
  cursor: pointer;
  transition: background var(--transition-fast), color var(--transition-fast), border-color var(--transition-fast), transform var(--transition-fast);
}

.subscribe-btn.sm {
  padding: 6px var(--space-4);
  font-size: 0.78rem;
}

.subscribe-btn:hover:not(:disabled) {
  background: var(--blue);
  color: #ffffff;
  border-color: var(--blue);
}

.subscribe-btn:active:not(:disabled) {
  transform: scale(0.97);
}

.subscribe-btn.subscribed {
  background: var(--green-high);
  color: var(--green);
  border-color: rgba(134, 205, 130, 0.35);
}

.subscribe-btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

/* Flat Episodes List */
.episodes-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 2px var(--space-4);
}

.episode-card {
  display: flex;
  align-items: center;
  gap: var(--space-3);
  padding: var(--space-3) var(--space-3);
  border-radius: var(--radius-sm);
  border-bottom: 1px solid var(--glass-border);
  background: transparent;
  cursor: pointer;
  min-width: 0;
  transition: background var(--transition-fast), transform var(--transition-fast);
}

.episode-card:hover:not(.disabled) {
  background: var(--surface-2);
}

.episode-card:active:not(.disabled) {
  transform: scale(0.97);
}

.episode-card.disabled {
  opacity: 0.6;
  cursor: default;
}

.episode-card.playing {
  background: var(--surface-3);
}

.episode-card.playing .card-title {
  color: var(--color-info);
}

.episode-body {
  min-width: 0;
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.episode-show-name {
  font-size: 0.75rem;
  font-weight: 600;
  color: var(--blue);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.episode-meta-line {
  font-size: 0.76rem;
  color: var(--text-muted);
}

/* Creators grid */
.creators-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(180px, 1fr));
  gap: var(--space-3);
}

.creator-card {
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  gap: var(--space-3);
  padding: var(--space-4) var(--space-3);
  border-radius: var(--radius-md);
  background: transparent;
  cursor: pointer;
  transition: background var(--transition-fast), transform var(--transition-fast);
}

.creator-card:hover {
  background: var(--surface-2);
}

.creator-card:active {
  transform: scale(0.97);
}

.creator-avatar-wrap {
  width: 92px;
  height: 92px;
  border-radius: var(--radius-full);
  overflow: hidden;
  background: var(--surface-3);
  box-shadow: var(--shadow-xs);
}

.creator-avatar {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.creator-avatar-fallback {
  width: 100%;
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 1.7rem;
  font-weight: 700;
  color: #ffffff;
  background: var(--deep-blue-gradient);
}

.creator-badge {
  padding: 2px 10px;
  border-radius: var(--radius-pill);
  background: var(--surface-2);
  color: var(--text-muted);
  font-size: 0.74rem;
  font-weight: 600;
}

.creator-card-actions {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
  width: 100%;
  margin-top: auto;
}

.text-center {
  text-align: center;
}

/* States & Skeletons */
.state-card {
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  gap: var(--space-4);
  padding: var(--space-9) var(--space-6);
  border-radius: var(--radius-md);
  background: var(--surface-1);
}

.state-card h3,
.state-card p {
  margin: 0;
}

.state-card p {
  color: var(--text-muted);
  max-width: 440px;
}

.state-icon {
  width: 56px;
  height: 56px;
  border-radius: var(--radius-full);
  background: var(--surface-2);
  color: var(--blue);
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 1.4rem;
}

.search-skeleton,
.sk-block {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
}

.sk-track-row {
  display: flex;
  align-items: center;
  gap: var(--space-3);
  padding: var(--space-3);
  border-radius: var(--radius-sm);
  background: var(--surface-1);
}

.sk-meta {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.sk-cards-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(170px, 1fr));
  gap: var(--space-4);
}

.sk-card {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
  padding: var(--space-3);
  border-radius: var(--radius-md);
  background: var(--surface-1);
}

@media (hover: none) {
  .secondary-actions,
  .secondary-row-btn {
    opacity: 1;
  }

  .cover-play-btn {
    opacity: 1;
    transform: translateY(0);
  }
}

@container (max-width: 760px) {
  .episodes-grid {
    grid-template-columns: 1fr;
  }
}

@container (max-width: 640px) {
  .music-duration {
    display: none;
  }
}

@media (max-width: 760px) {
  .episodes-grid {
    grid-template-columns: 1fr;
  }
}

@media (max-width: 640px) {
  .music-duration {
    display: none;
  }
}
</style>
