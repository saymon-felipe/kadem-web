<template>
  <section class="creator-profile-view">
    <div class="creator-topbar">
      <button type="button" class="back-btn" @click="$emit('back')">
        <font-awesome-icon icon="arrow-left" />
        <span>Voltar</span>
      </button>
    </div>

    <KademSkeletonGroup
      v-if="discovery.creator_loading && !profileData"
      class="creator-skeleton"
      label="Carregando perfil do criador…"
    >
      <div class="sk-hero">
        <KademSkeleton shape="circle" :width="104" />
        <div class="sk-hero-meta">
          <KademSkeleton width="44%" :height="24" />
          <KademSkeleton shape="pill" :width="120" :height="22" />
          <KademSkeleton width="76%" :height="12" />
          <div class="sk-hero-actions">
            <KademSkeleton shape="pill" :width="120" :height="36" />
            <KademSkeleton shape="pill" :width="160" :height="36" />
          </div>
        </div>
      </div>
      <div class="sk-tracks">
        <div v-for="n in 5" :key="n" class="sk-row">
          <KademSkeleton shape="block" :width="44" :height="44" />
          <div class="sk-row-meta">
            <KademSkeleton width="66%" :height="12" />
            <KademSkeleton width="36%" :height="10" />
          </div>
        </div>
      </div>
    </KademSkeletonGroup>

    <template v-else>
      <header class="creator-hero">
        <div class="hero-avatar-wrap">
          <img
            v-if="displayAvatar && !avatarLoadError"
            :src="displayAvatar"
            :alt="decodeTitle(displayName)"
            class="hero-avatar"
            @error="avatarLoadError = true"
          />
          <div v-else class="hero-avatar-fallback">
            {{ getCreatorInitial(displayName) }}
          </div>
        </div>

        <div class="hero-details">
          <div class="hero-badges">
            <span class="source-pill" :class="sourceBadgeClass">
              <font-awesome-icon :icon="sourceBadgeIcon" />
              <span>{{ creatorSourceLabel(resolvedCreator.source_type) }}</span>
            </span>
            <span v-if="subscriberLabel" class="subscribers-pill">
              <font-awesome-icon icon="users" />
              <span>{{ subscriberLabel }}</span>
            </span>
          </div>

          <h2 class="hero-name">{{ decodeTitle(displayName) }}</h2>

          <div v-if="cleanBio" class="hero-bio-wrap">
            <p class="hero-bio" :class="{ expanded: bioExpanded }">
              {{ cleanBio }}
            </p>
            <button
              v-if="isBioLong"
              type="button"
              class="bio-toggle-btn"
              @click="bioExpanded = !bioExpanded"
            >
              {{ bioExpanded ? "Ver menos" : "Ver mais" }}
            </button>
          </div>

          <div class="hero-actions">
            <button
              type="button"
              class="action-pill"
              :class="isFollowed ? 'subscribed' : 'primary'"
              :disabled="followLoading"
              @click="toggleFollow"
            >
              <font-awesome-icon v-if="followLoading" icon="spinner" spin />
              <font-awesome-icon v-else :icon="isFollowed ? 'user-check' : 'user-plus'" />
              <span>{{ isFollowed ? "Seguindo" : "Seguir" }}</span>
            </button>

            <button
              v-if="isYoutubeCreator"
              type="button"
              class="action-pill"
              :class="youtubeSubscribedShow ? 'subscribed' : 'secondary'"
              :disabled="subscribingAsShow"
              @click="handleSubscribeAsShow"
            >
              <font-awesome-icon v-if="subscribingAsShow" icon="spinner" spin />
              <font-awesome-icon v-else :icon="youtubeSubscribedShow ? 'circle-check' : 'podcast'" />
              <span>{{ youtubeSubscribedShow ? "Show Assinado" : "Assinar como Show" }}</span>
            </button>

            <a
              v-if="externalHttpUrl"
              :href="externalHttpUrl"
              target="_blank"
              rel="noopener noreferrer"
              class="action-pill ghost"
            >
              <font-awesome-icon icon="globe" />
              <span>Página externa</span>
            </a>
          </div>
        </div>
      </header>

      <div v-if="discovery.error && !profileData" class="state-card">
        <h3>Erro ao carregar criador</h3>
        <p>{{ discovery.error }}</p>
        <button type="button" class="action-pill primary" @click="reloadProfile">
          <font-awesome-icon icon="arrows-rotate" />
          <span>Tentar novamente</span>
        </button>
      </div>

      <template v-else>
        <KademTabs
          v-model="activeTab"
          :tabs="creatorTabs"
          aria-label="Seções do criador"
        />

        <Transition name="fade-switch" mode="out-in">
          <!-- Aba Populares -->
          <div v-if="activeTab === 'popular'" key="popular" class="tab-panel">
            <section v-if="releases.length > 0" class="panel-section">
              <h3 class="panel-heading">Faixas &amp; Lançamentos</h3>
              <div class="tracks-list">
                <div
                  v-for="(track, idx) in releases"
                  :key="track.youtube_id || track.deezer_id || idx"
                  class="track-row"
                  :class="{ playing: isTrackPlaying(track), resolving: isResolvingTrack(track) }"
                  @click="playTrack(track)"
                >
                  <span class="track-idx" :class="{ active: isTrackPlaying(track) }">{{ idx + 1 }}</span>
                  <div class="thumb-wrap">
                    <img
                      :src="track.thumbnail || displayAvatar || defaultMusicCover"
                      :alt="decodeTitle(track.title)"
                      class="track-thumb"
                      loading="lazy"
                      @error="onImageError"
                    />
                    <div class="thumb-play-overlay" :class="{ visible: isResolvingTrack(track) }">
                      <font-awesome-icon v-if="isResolvingTrack(track)" icon="spinner" spin />
                      <font-awesome-icon v-else :icon="isTrackPlaying(track) && player.is_playing ? 'pause' : 'play'" />
                    </div>
                  </div>
                  <div class="track-meta">
                    <div class="track-title-line">
                      <span
                        v-if="isTrackPlaying(track) && player.is_playing"
                        class="equalizer-bars"
                        aria-hidden="true"
                      >
                        <span></span><span></span><span></span>
                      </span>
                      <strong class="track-title" :title="decodeTitle(track.title)">
                        {{ decodeTitle(track.title) }}
                      </strong>
                    </div>
                    <span v-if="track.channel" class="track-sub">{{ decodeTitle(track.channel) }}</span>
                  </div>
                  <span class="track-duration">{{ formatDuration(track.duration_seconds) || "—" }}</span>
                  <div class="track-actions">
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
                        title="Rádio infinita"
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

            <section v-if="creatorShows.length > 0" class="panel-section">
              <h3 class="panel-heading">Podcasts &amp; Shows</h3>
              <div class="shows-grid">
                <article
                  v-for="show in creatorShows"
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
                  <strong class="card-title line-clamp-2">{{ decodeTitle(show.title) }}</strong>
                  <button
                    type="button"
                    class="subscribe-btn"
                    :class="{ subscribed: isShowSubscribed(show) }"
                    :disabled="isSubscribingShow(show) || (!isShowSubscribed(show) && !canSubscribe(show))"
                    @click.stop="handleSubscribeShow(show)"
                  >
                    <font-awesome-icon v-if="isSubscribingShow(show)" icon="spinner" spin />
                    <font-awesome-icon v-else :icon="isShowSubscribed(show) ? 'check' : 'plus'" />
                    <span>{{ isShowSubscribed(show) ? "Seguindo" : "Seguir" }}</span>
                  </button>
                </article>
              </div>
            </section>

            <div v-if="releases.length === 0 && creatorShows.length === 0" class="state-card">
              <font-awesome-icon icon="music" class="empty-icon" />
              <p>Nenhum lançamento público encontrado para este criador.</p>
            </div>
          </div>

          <!-- Aba Na sua biblioteca -->
          <div v-else-if="activeTab === 'library'" key="library" class="tab-panel">
            <section v-if="libraryShows.length > 0" class="panel-section">
              <h3 class="panel-heading">Shows assinados</h3>
              <div class="shows-grid">
                <article
                  v-for="show in libraryShows"
                  :key="show.show_id || show.id"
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
                  <strong class="card-title line-clamp-2">{{ decodeTitle(show.title) }}</strong>
                  <span class="library-badge">
                    <font-awesome-icon icon="circle-check" />
                    <span>Na biblioteca</span>
                  </span>
                </article>
              </div>
            </section>

            <section v-if="libraryTracks.length > 0" class="panel-section">
              <h3 class="panel-heading">Músicas nas suas playlists</h3>
              <div class="tracks-list">
                <div
                  v-for="(track, idx) in libraryTracks"
                  :key="track.local_id || track.id || track.youtube_id || idx"
                  class="track-row"
                  :class="{ playing: isTrackPlaying(track), resolving: isResolvingTrack(track) }"
                  @click="playTrack(track)"
                >
                  <span class="track-idx" :class="{ active: isTrackPlaying(track) }">{{ idx + 1 }}</span>
                  <div class="thumb-wrap">
                    <img
                      :src="track.thumbnail || displayAvatar || defaultMusicCover"
                      :alt="decodeTitle(track.title)"
                      class="track-thumb"
                      loading="lazy"
                      @error="onImageError"
                    />
                    <div class="thumb-play-overlay" :class="{ visible: isResolvingTrack(track) }">
                      <font-awesome-icon v-if="isResolvingTrack(track)" icon="spinner" spin />
                      <font-awesome-icon v-else :icon="isTrackPlaying(track) && player.is_playing ? 'pause' : 'play'" />
                    </div>
                  </div>
                  <div class="track-meta">
                    <div class="track-title-line">
                      <span
                        v-if="isTrackPlaying(track) && player.is_playing"
                        class="equalizer-bars"
                        aria-hidden="true"
                      >
                        <span></span><span></span><span></span>
                      </span>
                      <strong class="track-title" :title="decodeTitle(track.title)">{{ decodeTitle(track.title) }}</strong>
                    </div>
                    <span v-if="track.playlist_name" class="track-sub">
                      Playlist: {{ track.playlist_name }}
                    </span>
                  </div>
                  <span class="track-duration">{{ formatDuration(track.duration_seconds) || "—" }}</span>
                  <div class="track-actions">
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
                        title="Rádio infinita"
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

            <div v-if="libraryShows.length === 0 && libraryTracks.length === 0" class="state-card">
              <font-awesome-icon icon="bookmark" class="empty-icon" />
              <p>Você ainda não salvou faixas ou shows deste criador na sua biblioteca.</p>
            </div>
          </div>

          <!-- Aba Similares -->
          <div v-else key="similar" class="tab-panel">
            <div v-if="similarCreators.length > 0" class="creators-grid">
              <article
                v-for="similar in similarCreators"
                :key="`${similar.source_type}:${similar.external_id}`"
                class="creator-card"
                @click="$emit('open-creator', similar)"
              >
                <div class="creator-avatar-wrap">
                  <img
                    v-if="similar.avatar_url && !failedSimilarAvatars[creatorKey(similar)]"
                    :src="similar.avatar_url"
                    :alt="decodeTitle(similar.name)"
                    class="creator-avatar"
                    loading="lazy"
                    @error="markSimilarAvatarFailed(similar)"
                  />
                  <div v-else class="creator-avatar-fallback">
                    {{ getCreatorInitial(similar.name) }}
                  </div>
                </div>
                <strong class="card-title text-center line-clamp-2" :title="decodeTitle(similar.name)">
                  {{ decodeTitle(similar.name) }}
                </strong>
                <span class="creator-badge">{{ creatorSourceLabel(similar.source_type) }}</span>
                <button
                  type="button"
                  class="subscribe-btn"
                  :class="{ subscribed: isSimilarFollowed(similar) }"
                  :disabled="isFollowingSimilar(similar)"
                  @click.stop="toggleFollowSimilar(similar)"
                >
                  <font-awesome-icon v-if="isFollowingSimilar(similar)" icon="spinner" spin />
                  <font-awesome-icon v-else :icon="isSimilarFollowed(similar) ? 'user-check' : 'user-plus'" />
                  <span>{{ isSimilarFollowed(similar) ? "Seguindo" : "Seguir" }}</span>
                </button>
              </article>
            </div>

            <div v-else class="state-card">
              <font-awesome-icon icon="users" class="empty-icon" />
              <p>Ainda não há criadores similares disponíveis para este perfil.</p>
            </div>
          </div>
        </Transition>
      </template>
    </template>
  </section>
</template>

<script setup>
import { computed, ref, watch } from "vue";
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
  getCreatorInitial,
  getPodcastKey,
  isTrackCurrentlyPlaying,
  normalizeTextKey,
  resolveSubscribePayload,
  toSafeHttpUrl,
} from "./discoveryHelpers";

const props = defineProps({
  creator: {
    type: Object,
    required: true,
  },
});

const emit = defineEmits([
  "back",
  "open-creator",
  "open-show",
  "add-track-to-playlist",
]);

const discovery = useDiscoveryStore();
const podcasts = usePodcastsStore();
const player = usePlayerStore();
const app = useAppStore();

const activeTab = ref("popular");
const bioExpanded = ref(false);
const avatarLoadError = ref(false);
const followLoading = ref(false);
const subscribingAsShow = ref(false);
const subscribingShowKeys = ref({});
const followingSimilarKeys = ref({});
const startingRadioKey = ref(null);
const resolvingTrackKey = ref(null);
const playingPodcastKey = ref(null);
const failedSimilarAvatars = ref({});

const creatorTabs = [
  { id: "popular", label: "Populares", icon: "fire" },
  { id: "library", label: "Na sua biblioteca", icon: "folder" },
  { id: "similar", label: "Similares", icon: "users" },
];

const profileKey = computed(() => {
  if (!props.creator?.source_type || !props.creator?.external_id) return "";
  return `${props.creator.source_type}:${props.creator.external_id}`;
});

const profileData = computed(() => (profileKey.value ? discovery.creator_profiles[profileKey.value] : null));
const resolvedCreator = computed(() => ({
  ...props.creator,
  ...profileData.value?.creator,
}));

const displayName = computed(() => resolvedCreator.value.name || props.creator?.external_id || "Criador");
const displayAvatar = computed(() => resolvedCreator.value.avatar_url || props.creator?.avatar_url || null);
const cleanBio = computed(() => decode_html_entities(resolvedCreator.value.bio || "").trim());
const isBioLong = computed(() => cleanBio.value.length > 180);
const externalHttpUrl = computed(() => toSafeHttpUrl(resolvedCreator.value.external_url));

const isYoutubeCreator = computed(() => resolvedCreator.value.source_type === "youtube_channel");

const sourceBadgeIcon = computed(() => {
  if (resolvedCreator.value.source_type === "youtube_channel") return "radio";
  if (resolvedCreator.value.source_type === "rss_author") return "podcast";
  return "music";
});

const sourceBadgeClass = computed(() => {
  if (resolvedCreator.value.source_type === "youtube_channel") return "youtube";
  if (resolvedCreator.value.source_type === "rss_author") return "podcast";
  return "music";
});

const subscriberLabel = computed(() => {
  const c = resolvedCreator.value;
  if (c.subscribers_label) return String(c.subscribers_label);
  const raw = c.subscriber_count ?? c.subscribers_count ?? c.fan_count ?? null;
  if (raw == null || raw === "") return "";
  const num = Number(raw);
  if (!Number.isFinite(num) || num <= 0) return String(raw);
  return `${new Intl.NumberFormat("pt-BR", { notation: "compact" }).format(num)} inscritos`;
});

const releases = computed(() => profileData.value?.releases || []);
const creatorShows = computed(() => profileData.value?.shows || []);
const similarCreators = computed(() => profileData.value?.similar_creators || []);

const libraryShows = computed(() => {
  const fromApi = profileData.value?.in_library?.shows || [];
  if (fromApi.length > 0) return fromApi;
  const targetName = normalizeTextKey(displayName.value);
  const extId = String(resolvedCreator.value.external_id || "");
  return podcasts.subscriptions.filter((sub) => (
    (extId && sub.source_key && String(sub.source_key).includes(extId))
    || (targetName && normalizeTextKey(sub.author) === targetName)
  ));
});

const libraryTracks = computed(() => profileData.value?.in_library?.tracks || []);

const followedRecord = computed(() => findFollowedCreatorRecord(podcasts, resolvedCreator.value));
const isFollowed = computed(() => Boolean(followedRecord.value || profileData.value?.is_followed));

const youtubeSubscribedShow = computed(() => {
  if (!isYoutubeCreator.value) return null;
  return findSubscribedShow(podcasts, {
    source_type: "youtube_channel",
    channel_id: resolvedCreator.value.external_id,
    source_key: resolvedCreator.value.external_id,
    title: displayName.value,
  });
});

watch(
  () => [props.creator?.source_type, props.creator?.external_id],
  ([sourceType, externalId]) => {
    activeTab.value = "popular";
    bioExpanded.value = false;
    avatarLoadError.value = false;
    failedSimilarAvatars.value = {};
    if (sourceType && externalId) {
      void discovery.loadCreatorProfile({
        source_type: sourceType,
        external_id: externalId,
        name: props.creator?.name,
      }).catch(() => {});
    }
  },
  { immediate: true },
);

const decodeTitle = (text) => decode_html_entities(text || "");

const onImageError = (event) => {
  if (event?.target && event.target.src !== defaultMusicCover) {
    event.target.src = defaultMusicCover;
  }
};

const creatorKey = (creator) => `${creator?.source_type || ""}:${creator?.external_id || ""}`;
const markSimilarAvatarFailed = (creator) => {
  const key = creatorKey(creator);
  if (key) failedSimilarAvatars.value = { ...failedSimilarAvatars.value, [key]: true };
};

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

async function reloadProfile() {
  if (!props.creator?.source_type || !props.creator?.external_id) return;
  try {
    await discovery.loadCreatorProfile({
      source_type: props.creator.source_type,
      external_id: props.creator.external_id,
      name: props.creator.name,
      force: true,
    });
  } catch {
    app.showToast({ message: discovery.error || "Erro ao recarregar perfil.", type: "error" });
  }
}

async function toggleFollow() {
  const c = resolvedCreator.value;
  if (!c.source_type || !c.external_id) return;
  followLoading.value = true;
  try {
    const targetId = followedRecord.value?.id || c.id;
    if (isFollowed.value && targetId) {
      await podcasts.unfollowCreator(targetId);
      if (profileData.value) {
        profileData.value.is_followed = false;
      }
      app.showToast({ message: `Você deixou de seguir ${decodeTitle(displayName.value)}.`, type: "info" });
    } else {
      await podcasts.followCreator({
        source_type: c.source_type,
        external_id: String(c.external_id),
        name: displayName.value,
        avatar_url: toSafeHttpUrl(displayAvatar.value),
        bio: cleanBio.value || null,
        external_url: externalHttpUrl.value,
      });
      if (profileData.value) {
        profileData.value.is_followed = true;
      }
      app.showToast({ message: `Seguindo ${decodeTitle(displayName.value)}.`, type: "success" });
    }
  } catch (error) {
    app.showToast({
      message: error?.response?.data?.message || error?.message || "Erro ao atualizar criador.",
      type: "error",
    });
  } finally {
    followLoading.value = false;
  }
}

async function handleSubscribeAsShow() {
  if (youtubeSubscribedShow.value) {
    emit("open-show", youtubeSubscribedShow.value);
    return;
  }
  const externalId = resolvedCreator.value.external_id;
  if (!externalId) return;
  subscribingAsShow.value = true;
  try {
    const show = await podcasts.subscribe({
      source_type: "youtube_channel",
      url_or_id: String(externalId),
    });
    app.showToast({
      message: `Canal "${decodeTitle(show?.title || displayName.value)}" assinado como Show.`,
      type: "success",
    });
  } catch (error) {
    app.showToast({
      message: error?.response?.data?.message || error?.message || "Não foi possível assinar o canal.",
      type: "error",
    });
  } finally {
    subscribingAsShow.value = false;
  }
}

function isShowSubscribed(show) {
  return Boolean(findSubscribedShow(podcasts, show));
}

function canSubscribe(show) {
  return Boolean(resolveSubscribePayload(show));
}

function isSubscribingShow(show) {
  return Boolean(subscribingShowKeys.value[getPodcastKey(show)]);
}

async function handleSubscribeShow(show) {
  const existing = findSubscribedShow(podcasts, show);
  if (existing) {
    openShowItem(show);
    return;
  }
  let payload = resolveSubscribePayload(show);
  if (!payload) {
    app.showToast({ message: "Feed RSS indisponível para este show.", type: "warning" });
    return;
  }
  const key = getPodcastKey(show);
  subscribingShowKeys.value = { ...subscribingShowKeys.value, [key]: true };
  try {
    if (payload.itunes_id && !show.feed_url) {
      const preview = await discovery.previewPodcast(show);
      const resolvedFeedUrl = preview?.show?.feed_url || preview?.feed_url;
      if (resolvedFeedUrl) {
        payload = { source_type: "rss", url_or_id: resolvedFeedUrl };
      }
    }
    const subscribed = await podcasts.subscribe(payload);
    app.showToast({ message: `Seguindo ${decodeTitle(subscribed?.title || show.title)}.`, type: "success" });
  } catch (error) {
    app.showToast({
      message: error?.response?.data?.message || error?.message || "Não foi possível seguir o show.",
      type: "error",
    });
  } finally {
    const next = { ...subscribingShowKeys.value };
    delete next[key];
    subscribingShowKeys.value = next;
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

function isSimilarFollowed(similar) {
  return podcasts.isFollowingCreator(similar?.source_type, similar?.external_id);
}

function isFollowingSimilar(similar) {
  return Boolean(followingSimilarKeys.value[`${similar?.source_type}:${similar?.external_id}`]);
}

async function toggleFollowSimilar(similar) {
  if (!similar?.source_type || !similar?.external_id) return;
  const key = `${similar.source_type}:${similar.external_id}`;
  followingSimilarKeys.value = { ...followingSimilarKeys.value, [key]: true };
  try {
    const existing = findFollowedCreatorRecord(podcasts, similar);
    if (existing?.id) {
      await podcasts.unfollowCreator(existing.id);
      app.showToast({ message: `Você deixou de seguir ${decodeTitle(similar.name)}.`, type: "info" });
    } else {
      await podcasts.followCreator({
        source_type: similar.source_type,
        external_id: String(similar.external_id),
        name: similar.name || String(similar.external_id),
        avatar_url: toSafeHttpUrl(similar.avatar_url),
        external_url: toSafeHttpUrl(similar.external_url),
      });
      app.showToast({ message: `Seguindo ${decodeTitle(similar.name)}.`, type: "success" });
    }
  } catch (error) {
    app.showToast({
      message: error?.response?.data?.message || error?.message || "Erro ao atualizar criador.",
      type: "error",
    });
  } finally {
    const next = { ...followingSimilarKeys.value };
    delete next[key];
    followingSimilarKeys.value = next;
  }
}
</script>

<style scoped>
.creator-profile-view {
  display: flex;
  flex-direction: column;
  gap: var(--space-5);
  padding: 0;
  color: var(--text-primary);
  container-type: inline-size;
}

.creator-topbar {
  display: flex;
  align-items: center;
}

.back-btn {
  display: inline-flex;
  align-items: center;
  gap: var(--space-2);
  padding: 7px var(--space-4);
  border-radius: var(--radius-pill);
  border: 1px solid var(--glass-border);
  background: var(--surface-1);
  color: var(--text-secondary);
  font-size: 0.84rem;
  font-weight: 600;
  cursor: pointer;
  transition: background var(--transition-fast), color var(--transition-fast), transform var(--transition-fast);
}

.back-btn:hover {
  background: var(--surface-2);
  color: var(--text-primary);
}

.back-btn:active {
  transform: scale(0.97);
}

.creator-hero {
  display: flex;
  align-items: center;
  gap: var(--space-6);
  padding: var(--space-5);
  border-radius: var(--radius-md);
  background: var(--surface-1);
}

.hero-avatar-wrap {
  width: 112px;
  height: 112px;
  border-radius: var(--radius-full);
  overflow: hidden;
  flex-shrink: 0;
  background: var(--surface-3);
  box-shadow: var(--shadow-xs);
}

.hero-avatar {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.hero-avatar-fallback {
  width: 100%;
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 2.4rem;
  font-weight: 700;
  color: #ffffff;
  background: var(--deep-blue-gradient);
}

.hero-details {
  min-width: 0;
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
}

.hero-badges {
  display: flex;
  align-items: center;
  gap: var(--space-3);
  flex-wrap: wrap;
}

.source-pill,
.subscribers-pill {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 4px 10px;
  border-radius: var(--radius-pill);
  font-size: 0.76rem;
  font-weight: 700;
  background: var(--surface-2);
  color: var(--text-secondary);
}

.source-pill.youtube {
  background: var(--red-high);
  color: var(--red);
}

.source-pill.podcast {
  background: var(--amber-high);
  color: var(--amber);
}

.source-pill.music {
  background: rgba(53, 90, 253, 0.14);
  color: var(--blue);
}

.hero-name {
  margin: 0;
  font-size: clamp(1.35rem, 1.1rem + 1vw, 1.95rem);
  font-weight: 700;
  color: var(--text-primary);
}

.hero-bio-wrap {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 4px;
}

.hero-bio {
  margin: 0;
  font-size: 0.9rem;
  line-height: 1.5;
  color: var(--text-secondary);
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.hero-bio.expanded {
  display: block;
  -webkit-line-clamp: unset;
}

.bio-toggle-btn {
  border: none;
  background: transparent;
  padding: 0;
  color: var(--blue);
  font-size: 0.82rem;
  font-weight: 600;
  cursor: pointer;
  transition: transform var(--transition-fast), color var(--transition-fast);
}

.bio-toggle-btn:hover {
  text-decoration: underline;
}

.bio-toggle-btn:active {
  transform: scale(0.97);
}

.hero-actions {
  display: flex;
  align-items: center;
  gap: var(--space-3);
  flex-wrap: wrap;
  margin-top: var(--space-2);
}

.action-pill {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  padding: 8px var(--space-5);
  border-radius: var(--radius-pill);
  border: 1px solid transparent;
  font-size: 0.85rem;
  font-weight: 600;
  text-decoration: none;
  cursor: pointer;
  transition: transform var(--transition-fast), filter var(--transition-fast), background var(--transition-fast);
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

.action-pill.ghost {
  background: var(--surface-0);
  color: var(--text-secondary);
  border-color: var(--glass-border);
}

.action-pill.subscribed {
  background: var(--green-high);
  color: var(--green);
  border-color: rgba(134, 205, 130, 0.35);
}

.action-pill:hover:not(:disabled) {
  filter: brightness(1.06);
  transform: translateY(-1px);
}

.action-pill:active:not(:disabled) {
  transform: scale(0.97);
}

.action-pill:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.tab-panel,
.panel-section {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
}

.panel-heading {
  margin: 0;
  font-size: 1.05rem;
  font-weight: 700;
  color: var(--text-primary);
}

/* Flat Tracks List */
.tracks-list {
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: 0;
  background: transparent;
}

.track-row {
  display: flex;
  align-items: center;
  gap: var(--space-3);
  padding: var(--space-3) var(--space-3);
  border-radius: var(--radius-sm);
  border-bottom: 1px solid var(--glass-border);
  background: transparent;
  cursor: pointer;
  transition: background var(--transition-fast), transform var(--transition-fast);
}

.track-row:hover {
  background: var(--surface-2);
}

.track-row:active {
  transform: scale(0.97);
}

.track-row.playing {
  background: var(--surface-3);
}

.track-row.playing .track-title {
  color: var(--color-info);
}

.track-idx {
  width: 24px;
  text-align: center;
  font-size: 0.82rem;
  font-weight: 700;
  color: var(--text-muted);
  flex-shrink: 0;
}

.track-idx.active {
  color: var(--color-info);
}

.thumb-wrap {
  position: relative;
  width: 46px;
  height: 46px;
  border-radius: var(--radius-xs);
  overflow: hidden;
  flex-shrink: 0;
  background: var(--surface-3);
  box-shadow: var(--shadow-xs);
}

.track-thumb {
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
  font-size: 0.85rem;
  opacity: 0;
  transition: opacity var(--transition-fast);
  pointer-events: none;
}

.thumb-play-overlay svg {
  transform: scale(0.8);
  transition: transform var(--transition-fast);
}

.track-row:hover .thumb-play-overlay,
.thumb-play-overlay.visible {
  opacity: 1;
}

.track-row:hover .thumb-play-overlay svg,
.thumb-play-overlay.visible svg {
  transform: scale(1);
}

.track-row:hover .track-thumb {
  filter: brightness(0.75);
}

.track-meta {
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

.track-title {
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

.track-sub {
  font-size: 0.78rem;
  color: var(--text-muted);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.track-duration {
  font-size: 0.8rem;
  color: var(--text-muted);
  font-variant-numeric: tabular-nums;
  flex-shrink: 0;
}

.track-actions {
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

.track-row:hover .secondary-actions,
.track-row:focus-within .secondary-actions {
  opacity: 1;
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

/* Shows & Similar Creators */
.shows-grid,
.creators-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(175px, 1fr));
  gap: var(--space-3);
}

.show-card,
.creator-card {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
  padding: var(--space-3);
  border-radius: var(--radius-md);
  background: transparent;
  cursor: pointer;
  transition: transform var(--transition-fast), background var(--transition-fast);
}

.creator-card {
  align-items: center;
  text-align: center;
}

.show-card:hover,
.creator-card:hover {
  background: var(--surface-2);
}

.show-card:active,
.creator-card:active {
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

.card-title {
  font-size: 0.88rem;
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

.library-badge {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: 0.76rem;
  font-weight: 600;
  color: var(--green);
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
  font-size: 1.6rem;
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

.subscribe-btn {
  width: 100%;
  margin-top: auto;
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

.state-card {
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  gap: var(--space-3);
  padding: var(--space-8) var(--space-5);
  border-radius: var(--radius-md);
  background: var(--surface-1);
}

.state-card h3,
.state-card p {
  margin: 0;
}

.state-card p {
  color: var(--text-muted);
}

.empty-icon {
  font-size: 1.5rem;
  color: var(--text-muted);
}

.text-center {
  text-align: center;
}

/* Skeleton */
.creator-skeleton,
.sk-tracks {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
}

.sk-hero {
  display: flex;
  align-items: center;
  gap: var(--space-6);
  padding: var(--space-5);
  border-radius: var(--radius-md);
  background: var(--surface-1);
}

.sk-hero-meta {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
}

.sk-hero-actions {
  display: flex;
  gap: var(--space-3);
}

.sk-row {
  display: flex;
  align-items: center;
  gap: var(--space-3);
  padding: var(--space-3);
  border-radius: var(--radius-sm);
  background: var(--surface-1);
}

.sk-row-meta {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

@media (hover: none) {
  .secondary-actions {
    opacity: 1;
  }

  .cover-play-btn {
    opacity: 1;
    transform: translateY(0);
  }
}

@container (max-width: 680px) {
  .creator-hero,
  .sk-hero {
    flex-direction: column;
    text-align: center;
  }

  .hero-badges,
  .hero-actions,
  .hero-bio-wrap {
    justify-content: center;
    align-items: center;
  }

  .track-duration {
    display: none;
  }
}

@media (max-width: 680px) {
  .creator-hero {
    flex-direction: column;
    text-align: center;
  }

  .hero-badges,
  .hero-actions,
  .hero-bio-wrap {
    justify-content: center;
    align-items: center;
  }

  .track-duration {
    display: none;
  }
}
</style>
