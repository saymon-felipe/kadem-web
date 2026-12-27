<template>
  <div
    ref="containerRef"
    class="radio-shell"
    :class="{
      'is-compact': is_compact,
      'is-phone': is_phone,
      'is-rail-collapsed': is_rail_collapsed && !is_phone,
      'is-drawer-open': drawer_open && is_desktop,
    }"
  >
    <div class="radio-workspace">
      <RadioLeftRail
        v-if="!is_phone"
        class="workspace-rail"
        :active-section="active_rail_section"
        :collapsed="is_rail_collapsed"
        :playlists="playlists"
        :selected-playlist-local-id="current_route.type === 'playlist' ? selected_playlist?.local_id : null"
        :selected-show-id="current_route.type === 'show' ? current_route.showId : null"
        @navigate="handle_rail_navigate"
        @toggle-collapse="toggle_sidebar"
        @select-playlist="handle_select_playlist"
        @select-liked="handle_select_liked_playlist"
        @select-show="handle_open_show"
        @create-playlist="handle_create_playlist"
        @open-add-podcast="show_add_podcast_modal = true"
        @open-manage-collections="show_collections_modal = true"
      />

      <section class="workspace-main glass">
        <RadioTopBar
          :can-go-back="can_go_back"
          :can-go-forward="can_go_forward"
          :search-query="unified_search_query"
          :is-syncing="podcastsStore.is_syncing"
          :compact="!is_desktop"
          @back="go_back"
          @forward="go_forward"
          @search="handle_unified_search"
          @clear-search="handle_clear_unified_search"
          @open-add-podcast="show_add_podcast_modal = true"
          @sync-podcasts="handle_sync_podcasts"
          @toggle-drawer="toggle_drawer()"
        />

        <div class="stage-scroll custom-scrollbar">
          <Transition name="fade-switch" mode="out-in">
            <div :key="route_transition_key" class="stage-view-host">
              <DiscoverView
                v-if="current_route.type === 'discover'"
                @open-show="handle_open_show"
                @open-creator="handle_open_creator"
                @open-playlist="handle_select_playlist"
                @open-add-podcast="show_add_podcast_modal = true"
                @add-track-to-playlist="open_playlist_selector"
                @open-insights="push_route({ type: 'insights' })"
              />

              <SearchResultsView
                v-else-if="current_route.type === 'search'"
                @open-show="handle_open_show"
                @open-creator="handle_open_creator"
                @add-track-to-playlist="open_playlist_selector"
                @clear-search="handle_clear_unified_search"
              />

              <MusicLibraryView
                v-else-if="current_route.type === 'music'"
                :playlists="playlists"
                :liked-count="liked_tracks_count"
                :upload-usage-bytes="upload_usage_bytes"
                :upload-quota-bytes="upload_quota_bytes"
                @open-playlist="handle_select_playlist"
                @create-playlist="handle_create_playlist"
                @open-manage-collections="show_collections_modal = true"
                @open-insights="push_route({ type: 'insights' })"
              />

              <div v-else-if="current_route.type === 'playlist'" class="playlist-detail-stage">
                <template v-if="selected_playlist">
                  <PlaylistHeader
                    :playlist="selected_playlist"
                    :track_count="tracks.length"
                    :tracks="tracks"
                    :total_duration_seconds="playlist_total_duration"
                    :default_cover="isDark ? default_cover_dark : default_cover"
                    :default_avatar="default_avatar"
                    :is_mobile="is_phone"
                    @change-cover="handle_change_cover"
                    @rename-playlist="handle_rename_playlist"
                    @delete-playlist="handle_delete_playlist"
                    @show-insights="push_route({ type: 'insights' })"
                  />

                  <div class="playlist-controls" :class="{ 'is-filter-open': show_playlist_filter }">
                    <div class="play-actions">
                      <button type="button" class="btn-circle play" @click="handle_play_playlist_btn" title="Tocar / Pausar">
                        <font-awesome-icon :icon="play_button_icon" />
                      </button>
                      <button
                        type="button"
                        class="btn-icon"
                        :class="{ active: is_shuffle }"
                        @click="toggle_shuffle"
                        title="Ordem Aleatória"
                      >
                        <font-awesome-icon icon="shuffle" />
                      </button>
                      <button
                        v-if="tracks.length > 0"
                        type="button"
                        class="btn-pill-action"
                        :class="{ active: similar_tracks_enabled }"
                        :aria-pressed="similar_tracks_enabled"
                        :disabled="similar_tracks_loading"
                        @click="toggle_playlist_similar"
                        :title="similar_tracks_enabled ? 'Ocultar músicas semelhantes sugeridas' : 'Intercalar músicas semelhantes sugeridas nesta playlist'"
                      >
                        <font-awesome-icon
                          :icon="similar_toggle_loading ? 'spinner' : 'wand-magic-sparkles'"
                          :spin="similar_toggle_loading"
                        />
                        <span>Semelhantes</span>
                      </button>
                      <div ref="playlistFilterRoot" class="playlist-filter">
                        <button
                          type="button"
                          class="btn-icon playlist-filter-toggle"
                          :class="{ active: show_playlist_filter || playlist_filter_query.trim() }"
                          title="Filtrar músicas da playlist"
                          aria-label="Filtrar músicas da playlist"
                          :aria-expanded="show_playlist_filter"
                          @click="toggle_playlist_filter"
                        >
                          <font-awesome-icon icon="magnifying-glass" />
                        </button>
                        <Transition name="fade">
                          <div v-if="show_playlist_filter" class="playlist-filter-input">
                            <input
                              ref="playlistFilterInput"
                              v-model="playlist_filter_query"
                              type="search"
                              aria-label="Filtrar músicas da playlist por título ou artista/canal"
                              placeholder="Filtrar músicas"
                              @keydown.esc.stop="close_playlist_filter"
                            />
                            <Transition name="scale-btn">
                              <button
                                v-if="playlist_filter_query"
                                type="button"
                                class="btn-icon clear-playlist-filter"
                                title="Limpar filtro"
                                aria-label="Limpar filtro"
                                @click="playlist_filter_query = ''; $refs.playlistFilterInput?.focus()"
                              >
                                <font-awesome-icon icon="xmark" />
                              </button>
                            </Transition>
                          </div>
                        </Transition>
                      </div>
                    </div>

                    <div
                      v-if="!selected_playlist?.is_liked_playlist && selected_playlist?.local_id !== 'liked'"
                      class="upload-actions"
                    >
                      <div v-if="active_upload_list.length > 0" class="upload-progress-indicator">
                        <button
                          type="button"
                          class="btn-icon"
                          @click="show_uploads_dropdown = !show_uploads_dropdown"
                          title="Uploads em andamento"
                        >
                          <font-awesome-icon icon="spinner" spin />
                          <span class="upload-count-badge">{{ average_upload_progress }}%</span>
                        </button>

                        <Transition name="dropdown">
                          <div v-if="show_uploads_dropdown" class="uploads-dropdown glass">
                            <div class="uploads-dropdown-header">Enviando</div>
                            <div v-for="upload in active_upload_list" :key="upload.id" class="uploads-dropdown-item">
                              <span class="uploads-dropdown-title" :title="upload.title">{{ upload.title }}</span>
                              <span class="uploads-dropdown-percent">{{ upload.progress }}%</span>
                            </div>
                          </div>
                        </Transition>
                      </div>

                      <button type="button" class="btn-icon" @click="show_upload_modal = true" title="Enviar música MP3">
                        <font-awesome-icon icon="cloud-arrow-up" />
                      </button>
                    </div>
                  </div>

                  <TrackList
                    mode="playlist"
                    :playlist_id="selected_playlist.local_id"
                    :tracks="displayed_playlist_tracks"
                    :filter_query="playlist_filter_query"
                    :replacing_suggestion_id="replacing_suggestion_id"
                    :current_music_id="current_music?.youtube_id"
                    :is_mobile="is_phone"
                    @play-track="play_specific_track"
                    @delete-track="handle_delete_track"
                    @add-to-queue="handle_manual_add_queue"
                    @add-to-playlist="handle_add_to_another_playlist"
                    @accept-suggestion="handle_accept_suggested_track"
                    @replace-suggestion="handle_replace_suggested_track"
                    @download-suggestion="handle_download_suggested_track"
                    @clear-filter="playlist_filter_query = ''"
                  />
                </template>

                <div v-else-if="is_loading_data" class="center-loading">
                  <KademLoader size="lg" title="Carregando playlist…" />
                </div>
              </div>

              <PodcastsHubView
                v-else-if="current_route.type === 'podcasts'"
                @open-show="handle_open_show"
                @open-creator="handle_open_creator"
                @open-add-podcast="show_add_podcast_modal = true"
                @open-manage-collections="show_collections_modal = true"
              />

              <ShowDetailView
                v-else-if="current_route.type === 'show'"
                :show-id="current_route.showId || ''"
                :initial-show="current_route.show || current_route.previewShow"
                :preview-show="current_route.previewShow || null"
                @back="go_back"
                @subscribed="handle_podcast_subscribed"
                @open-creator="handle_open_creator"
                @open-manage-collections="show_collections_modal = true"
              />

              <CreatorProfileView
                v-else-if="current_route.type === 'creator'"
                :creator="current_route.creator"
                @back="go_back"
                @open-creator="handle_open_creator"
                @open-show="handle_open_show"
                @add-track-to-playlist="open_playlist_selector"
              />

              <RadioInsightsPanel v-else-if="current_route.type === 'insights'" />
            </div>
          </Transition>
        </div>
      </section>

      <Transition name="fade">
        <div
          v-if="drawer_open && !is_desktop"
          class="drawer-backdrop"
          @click="drawer_open = false"
        />
      </Transition>
      <Transition name="drawer-slide">
        <RadioRightDrawer
          v-if="drawer_open"
          class="workspace-drawer"
          :class="{ 'is-overlay': !is_desktop, 'is-phone-drawer': is_phone }"
          :open="drawer_open"
          :initial-tab="drawer_tab"
          @close="drawer_open = false"
          @open-creator="handle_open_creator"
          @open-show="handle_open_show"
          @open-video="open_video_modal"
          @open-lyrics="open_lyrics_modal"
        />
      </Transition>

      <LyricsModal
        v-model="show_lyrics_modal"
        :track="current_music"
        :lyrics="current_lyrics"
        :current_time="modal_current_time"
        :default_cover="kadem_default_music"
        :z_index="40"
      />
    </div>

    <RadioPlayerDock
      class="shell-dock"
      :is-phone="is_phone"
      :drawer-open="drawer_open"
      @open-now-playing="show_now_playing_sheet = true"
      @toggle-drawer="toggle_drawer"
      @open-creator="handle_open_creator"
      @open-show="handle_open_show"
      @open-video="open_video_modal"
      @open-lyrics="open_lyrics_modal"
    />

    <RadioMobileNav
      v-if="is_phone"
      class="shell-mobile-nav"
      :active-section="active_mobile_section"
      :unplayed-count="podcastsStore.inbox_unplayed_count"
      @navigate="handle_mobile_navigate"
    />

    <NowPlayingSheet
      :show="show_now_playing_sheet"
      @close="show_now_playing_sheet = false"
      @open-creator="(c) => { show_now_playing_sheet = false; handle_open_creator(c); }"
      @open-show="(s) => { show_now_playing_sheet = false; handle_open_show(s); }"
      @open-video="() => { show_now_playing_sheet = false; open_video_modal(); }"
      @open-lyrics="() => { show_now_playing_sheet = false; open_lyrics_modal(); }"
      @open-queue="() => { show_now_playing_sheet = false; open_drawer('queue'); }"
    />

    <UploadTrackModal
      v-model="show_upload_modal"
      :is-submitting="is_modal_submitting"
      :progress="current_upload_progress"
      @submit="handle_upload_submit"
    />

    <AddPodcastModal
      :show="show_add_podcast_modal"
      @close="show_add_podcast_modal = false"
      @subscribed="handle_podcast_subscribed"
    />

    <ManageCollectionsModal
      :show="show_collections_modal"
      @close="show_collections_modal = false"
    />

    <Teleport to="body">
      <PlaylistSelector
        v-model="show_playlist_selector"
        :playlists="playlists"
        :existing_in_playlists="target_track_playlist_ids"
        :position="selector_position"
        :default_avatar="default_avatar"
        @close="show_playlist_selector = false"
        @select="verify_and_add_track"
      />
      <ConfirmationModal
        v-model="confirmationState.show"
        :message="confirmationState.message"
        :confirmText="confirmationState.confirmText"
        :description="confirmationState.description"
        @cancelled="confirmationState.show = false"
        @confirmed="execute_confirmation_action"
      />
      <VideoModal
        v-model="show_video_modal"
        :track="active_video_media"
        :current_time="modal_current_time"
        :is_playing="is_playing"
        :default_cover="kadem_default_music"
        :z_index="2650"
      />
    </Teleport>
  </div>
</template>

<script>
import { mapState, mapActions } from "pinia";
import { usePlayerStore } from "@/stores/player";
import { useRadioStore } from "@/stores/radio";
import { usePodcastsStore } from "@/stores/podcasts";
import { useDiscoveryStore } from "@/stores/discovery";
import { useUtilsStore } from "@/stores/utils";
import { useWindowStore } from "@/stores/windows";
import { useAppStore } from "@/stores/app";
import { useRadioInsightsStore } from "@/stores/radioInsights";
import { radioRepository } from "@/services/localData/radioRepository";
import { captureSyncSession } from "@/utils/syncState";
import { db } from "@/db";

import RadioLeftRail from "./layout/RadioLeftRail.vue";
import RadioTopBar from "./layout/RadioTopBar.vue";
import RadioRightDrawer from "./layout/RadioRightDrawer.vue";
import RadioMobileNav from "./layout/RadioMobileNav.vue";
import RadioPlayerDock from "./player/RadioPlayerDock.vue";
import NowPlayingSheet from "./player/NowPlayingSheet.vue";

import DiscoverView from "./views/DiscoverView.vue";
import SearchResultsView from "./views/SearchResultsView.vue";
import MusicLibraryView from "./views/MusicLibraryView.vue";
import PodcastsHubView from "./views/PodcastsHubView.vue";
import ShowDetailView from "./views/ShowDetailView.vue";
import CreatorProfileView from "./views/CreatorProfileView.vue";

import PlaylistHeader from "./PlaylistHeader.vue";
import TrackList from "./TrackList.vue";
import RadioInsightsPanel from "./RadioInsightsPanel.vue";
import PlaylistSelector from "./PlaylistSelector.vue";
import UploadTrackModal from "./UploadTrackModal.vue";
import AddPodcastModal from "./modals/AddPodcastModal.vue";
import ManageCollectionsModal from "./modals/ManageCollectionsModal.vue";
import LyricsModal from "./LyricsModal.vue";
import VideoModal from "./VideoModal.vue";
import KademLoader from "@/components/ui/KademLoader.vue";
import ConfirmationModal from "@/components/ConfirmationModal.vue";
import { createWindowNavigation, mobileNavigationMixin, windowNavigationKey } from "@/utils/mobileNavigation";

import defaultCover from "@/assets/images/fundo-auth.webp";
import defaultCoverDark from "@/assets/images/system-background-black.webp";
import defaultAvatar from "@/assets/images/kadem-default-playlist.jpg";
import kademDefaultMusic from "@/assets/images/kadem-default-music.jpg";

const RADIO_FLOW_TAB_STORAGE_KEY = "radio_flow";
const RADIO_FLOW_TABS = ["discover", "music", "podcasts", "insights"];

// Reabre na seção do rail em que o usuário estava antes do F5 (mesmo padrão do Nexo).
function restoreRadioFlowTab() {
  const savedTab = usePlayerStore().active_app_tabs?.[RADIO_FLOW_TAB_STORAGE_KEY];
  return RADIO_FLOW_TABS.includes(savedTab) ? savedTab : "discover";
}

export default {
  mixins: [mobileNavigationMixin],
  mobileBackPriority: 20,
  name: "RadioFlow",
  provide() {
    return {
      [windowNavigationKey]: createWindowNavigation(
        () => (this.windowNavigation?.active ?? true) && this.active_app === "radio_flow",
        () => (this.windowNavigation?.visible ?? true) && this.active_app === "radio_flow",
      ),
    };
  },
  components: {
    RadioLeftRail,
    RadioTopBar,
    RadioRightDrawer,
    RadioMobileNav,
    RadioPlayerDock,
    NowPlayingSheet,
    DiscoverView,
    SearchResultsView,
    MusicLibraryView,
    PodcastsHubView,
    ShowDetailView,
    CreatorProfileView,
    PlaylistHeader,
    TrackList,
    RadioInsightsPanel,
    PlaylistSelector,
    UploadTrackModal,
    AddPodcastModal,
    ManageCollectionsModal,
    LyricsModal,
    VideoModal,
    KademLoader,
    ConfirmationModal,
  },
  setup() {
    const podcastsStore = usePodcastsStore();
    const discoveryStore = useDiscoveryStore();
    const radioStore = useRadioStore();
    return { podcastsStore, discoveryStore, radioStore };
  },
  data() {
    return {
      nav_stack: [{ type: restoreRadioFlowTab() }],
      nav_index: 0,
      unified_search_query: "",

      selected_playlist: null,
      tracks: [],
      playlist_tracks_request_id: 0,
      default_cover: defaultCover,
      default_cover_dark: defaultCoverDark,
      default_avatar: defaultAvatar,
      kadem_default_music: kademDefaultMusic,

      container_width: 1200,
      resize_observer: null,
      is_sidebar_collapsed: false,
      drawer_open: true,
      drawer_tab: "queue",
      show_now_playing_sheet: false,

      playlist_filter_query: "",
      show_playlist_filter: false,

      show_playlist_selector: false,
      selector_position: { x: 0, y: 0 },
      track_being_added: null,
      target_playlist_for_add: null,
      target_track_playlist_ids: [],

      show_add_podcast_modal: false,
      show_collections_modal: false,
      show_lyrics_modal: false,
      show_video_modal: false,
      modal_current_time: 0,
      modal_timer: null,

      confirmationState: {
        show: false,
        message: "",
        confirmText: "Confirmar",
        description: "",
        action: null,
      },
      is_loading_data: true,
      show_upload_modal: false,
      show_uploads_dropdown: false,
      current_upload_id: null,
      loading_similar_playlists: {},
      saving_suggestions: {},
    };
  },
  computed: {
    ...mapState(usePlayerStore, [
      "active_app",
      "active_context",
      "active_media",
      "current_music",
      "current_episode",
      "current_lyrics",
      "is_playing",
      "current_playlist",
      "viewed_playlist_id",
      "is_shuffle",
      "autoplay_music_radio",
      "queue",
      "mobile_tab",
    ]),
    ...mapState(useRadioStore, [
      "playlists",
      "upload_usage_bytes",
      "upload_quota_bytes",
      "active_uploads",
    ]),
    ...mapState(useUtilsStore, ["connection"]),
    ...mapState(useWindowStore, ["_getOrCreateCurrentUserState"]),
    ...mapState(useAppStore, ["isDark"]),
    ...mapState(useRadioInsightsStore, ["reactions"]),

    current_route() {
      return this.nav_stack[this.nav_index] || { type: "discover" };
    },
    route_transition_key() {
      const r = this.current_route;
      if (r.type === "playlist") return `playlist:${r.playlistLocalId}`;
      if (r.type === "show") return `show:${r.showId || r.previewKey || "preview"}`;
      if (r.type === "creator") return `creator:${r.creator?.source_type}:${r.creator?.external_id}`;
      return r.type;
    },
    can_go_back() {
      return this.nav_index > 0;
    },
    can_go_forward() {
      return this.nav_index < this.nav_stack.length - 1;
    },
    similar_tracks_enabled() {
      return this.radioStore.playlistSimilar(this.selected_playlist?.local_id)?.enabled ?? false;
    },
    similar_tracks_loading() {
      return !!this.loading_similar_playlists[this.selected_playlist?.local_id];
    },
    similar_toggle_loading() {
      return this.loading_similar_playlists[this.selected_playlist?.local_id] === true;
    },
    replacing_suggestion_id() {
      const loading = this.loading_similar_playlists[this.selected_playlist?.local_id];
      return typeof loading === "string" ? loading : null;
    },
    displayed_playlist_tracks() {
      return this.radioStore.playlistWithSimilar(this.selected_playlist?.local_id, this.tracks);
    },
    effective_width() {
      const userState = this._getOrCreateCurrentUserState?.();
      const winWidth = userState?.openWindows?.productivity?.size?.width || 0;
      return this.container_width || winWidth || (typeof window !== "undefined" ? window.innerWidth : 1200);
    },
    is_desktop() {
      return this.effective_width > 1080;
    },
    is_compact() {
      return this.effective_width > 720 && this.effective_width <= 1080;
    },
    is_phone() {
      return this.effective_width <= 720;
    },
    is_rail_collapsed() {
      return this.is_compact ? !this.is_sidebar_collapsed : this.is_sidebar_collapsed;
    },
    active_rail_section() {
      const type = this.current_route.type;
      if (type === "insights") return "insights";
      if (type === "music" || type === "playlist") return "music";
      if (type === "podcasts" || type === "show" || type === "creator") return "podcasts";
      return "discover";
    },
    active_mobile_section() {
      if (this.drawer_open) return "queue";
      const type = this.current_route.type;
      if (type === "music" || type === "playlist") return "music";
      if (type === "podcasts" || type === "show" || type === "creator") return "podcasts";
      return "discover";
    },
    mobile_back_active() {
      return this.active_app === "radio_flow" && (
        this.show_now_playing_sheet ||
        (this.is_phone && this.drawer_open) ||
        this.show_playlist_filter ||
        this.can_go_back
      );
    },
    liked_tracks_count() {
      return Object.values(this.reactions || {}).filter((row) => row?.reaction === 1).length;
    },
    active_video_media() {
      return this.active_context === "podcast" ? this.current_episode : this.current_music;
    },
    play_button_icon() {
      if (this.is_current_playlist_active && this.is_playing && this.active_context === "music") {
        return "circle-pause";
      }
      return "circle-play";
    },
    is_current_playlist_active() {
      return (
        this.selected_playlist &&
        this.current_playlist &&
        this.selected_playlist.local_id === this.current_playlist.local_id
      );
    },
    playlist_total_duration() {
      return this.tracks.reduce((total, track) => total + (track.duration_seconds || 0), 0);
    },
    active_upload_list() {
      return Object.entries(this.active_uploads || {}).map(([id, info]) => ({ id, ...info }));
    },
    average_upload_progress() {
      const list = this.active_upload_list;
      if (list.length === 0) return 0;
      return Math.round(list.reduce((total, upload) => total + upload.progress, 0) / list.length);
    },
    is_modal_submitting() {
      return !!this.current_upload_id && !!this.active_uploads?.[this.current_upload_id];
    },
    current_upload_progress() {
      if (!this.current_upload_id) return 0;
      return this.active_uploads?.[this.current_upload_id]?.progress || 0;
    },
  },
  watch: {
    is_desktop(desktop) {
      if (!desktop && this.drawer_open) {
        this.drawer_open = false;
      }
    },
    active_rail_section(section) {
      usePlayerStore().setActiveAppTab(RADIO_FLOW_TAB_STORAGE_KEY, section);
    },
    reactions: {
      deep: true,
      async handler() {
        const playlist = this.selected_playlist;
        if (playlist?.is_liked_playlist || playlist?.local_id === "liked") {
          await this.load_playlist_tracks(playlist, { load_reactions: false });
        }
      },
    },
    show_lyrics_modal(open) {
      if (open) {
        this.load_current_lyrics();
        this.start_modal_ticker();
      } else if (!this.show_video_modal) {
        this.stop_modal_ticker();
      }
    },
    show_video_modal(open) {
      if (open) {
        this.start_modal_ticker();
      } else if (!this.show_lyrics_modal) {
        this.stop_modal_ticker();
      }
    },
  },
  methods: {
    ...mapActions(usePlayerStore, [
      "play_track",
      "toggle_play",
      "play_playlist_context",
      "toggle_shuffle",
      "add_to_queue",
      "update_playlist_suggestions",
      "set_mobile_tab",
      "setCurrentPlaylist",
      "setViewedPlaylistId",
      "start_music_radio",
      "toggle_music_radio",
      "load_current_lyrics",
      "get_current_time",
    ]),
    ...mapActions(useRadioStore, [
      "pullPlaylists",
      "_loadFromDB",
      "createPlaylist",
      "deletePlaylist",
      "renamePlaylist",
      "addTrackToPlaylist",
      "removeTrackFromPlaylist",
      "checkOfflineAvailability",
      "update_playlist_cover",
      "uploadTrackFile",
      "fetchStorageUsage",
      "copyUploadToPlaylist",
      "downloadTrack",
    ]),
    ...mapActions(useRadioInsightsStore, ["loadLocal", "setReaction"]),

    mobile_back() {
      if (this.show_now_playing_sheet) {
        this.show_now_playing_sheet = false;
        return;
      }
      if (this.is_phone && this.drawer_open) {
        this.drawer_open = false;
        return;
      }
      if (this.show_playlist_filter) {
        this.close_playlist_filter();
        return;
      }
      if (this.can_go_back) {
        this.go_back();
      }
    },

    push_route(route) {
      const current = this.current_route;
      if (
        current.type === route.type &&
        current.showId === route.showId &&
        current.previewKey === route.previewKey &&
        current.playlistLocalId === route.playlistLocalId &&
        current.creator?.external_id === route.creator?.external_id
      ) {
        return;
      }
      this.nav_stack = [...this.nav_stack.slice(0, this.nav_index + 1), route];
      this.nav_index = this.nav_stack.length - 1;
      if (route.type !== "playlist") this.setViewedPlaylistId(null);
    },

    go_back() {
      if (!this.can_go_back) return;
      this.nav_index -= 1;
      this.sync_route_selection();
    },

    go_forward() {
      if (!this.can_go_forward) return;
      this.nav_index += 1;
      this.sync_route_selection();
    },

    sync_route_selection() {
      const route = this.current_route;
      if (route.type === "playlist" && route.playlist) {
        void this.select_playlist(route.playlist);
      } else {
        this.setViewedPlaylistId(null);
      }
    },

    handle_rail_navigate(section) {
      this.push_route({ type: section });
    },

    handle_mobile_navigate(section) {
      if (section === "queue") {
        this.open_drawer("queue");
        return;
      }
      this.drawer_open = false;
      this.push_route({ type: section });
    },

    toggle_sidebar() {
      this.is_sidebar_collapsed = !this.is_sidebar_collapsed;
    },

    toggle_drawer(tab = null) {
      if (tab && this.drawer_open && this.drawer_tab !== tab) {
        this.drawer_tab = tab;
        return;
      }
      if (tab) this.drawer_tab = tab;
      this.drawer_open = !this.drawer_open;
    },

    open_drawer(tab = "queue") {
      this.drawer_tab = tab;
      this.drawer_open = true;
    },

    async handle_unified_search(query) {
      const trimmed = String(query || "").trim();
      this.unified_search_query = trimmed;
      if (!trimmed) {
        this.handle_clear_unified_search();
        return;
      }
      this.push_route({ type: "search" });
      await this.discoveryStore.search(trimmed, { type: this.discoveryStore.search_type || "all" });
    },

    handle_clear_unified_search() {
      this.unified_search_query = "";
      this.discoveryStore.clearSearch();
      if (this.current_route.type === "search") {
        if (this.can_go_back) this.go_back();
        else this.push_route({ type: "discover" });
      }
    },

    close_search() {
      this.unified_search_query = "";
    },

    handle_open_show(showOrId) {
      if (!showOrId) return;
      const showId = typeof showOrId === "string" ? showOrId : (showOrId?.show_id || showOrId?.id || null);
      const show = typeof showOrId === "object" ? showOrId : null;
      if (showId && !String(showId).startsWith("preview:")) {
        this.push_route({ type: "show", showId: String(showId), show, previewShow: null, previewKey: null });
        return;
      }
      if (show && (show.feed_url || show.channel_id || show.url_or_id || show.itunes_id || show.source_key)) {
        const previewKey = String(show.feed_url || show.channel_id || show.itunes_id || show.url_or_id || show.source_key);
        this.push_route({ type: "show", showId: "", show, previewShow: show, previewKey });
      }
    },

    handle_open_creator(creator) {
      if (!creator?.external_id && !creator?.name) return;
      this.push_route({
        type: "creator",
        creator: {
          source_type: creator.source_type || "youtube_channel",
          external_id: creator.external_id || creator.channel_id || creator.name,
          name: creator.name || creator.channel || creator.author || "Criador",
          avatar_url: creator.avatar_url || null,
        },
      });
    },

    async handle_sync_podcasts() {
      await this.podcastsStore.syncFeeds({ force: true });
    },

    handle_podcast_subscribed(result) {
      this.show_add_podcast_modal = false;
      const show = result?.show || result;
      if (show?.id) {
        this.handle_open_show(show);
      } else {
        this.push_route({ type: "podcasts" });
      }
    },

    async load_data() {
      this.is_loading_data = true;
      const initial_route = this.current_route;
      const initial_playlist_id = this.viewed_playlist_id;
      try {
        await Promise.allSettled([
          this._loadFromDB(),
          this.loadLocal(),
          this.podcastsStore.loadLocal(),
        ]);

        if (this.connection.connected) {
          await Promise.allSettled([
            this.pullPlaylists(),
            this.podcastsStore.pullState(),
            this.fetchStorageUsage?.(),
            this.discoveryStore.loadHome(),
          ]);
          void this.podcastsStore.syncFeeds({ force: false }).catch(() => {});
        }
        if (this.current_route === initial_route && initial_route.type === "music" && initial_playlist_id != null) {
          if (initial_playlist_id === "liked") this.handle_select_liked_playlist();
          else {
            const playlist = this.playlists.find((item) => item.local_id === initial_playlist_id);
            if (playlist) this.handle_select_playlist(playlist);
          }
        }
      } finally {
        this.is_loading_data = false;
      }
    },

    handle_select_playlist(playlist) {
      if (!playlist) return;
      this.push_route({
        type: "playlist",
        playlistLocalId: playlist.local_id,
        playlist,
      });
      void this.select_playlist(playlist);
    },

    handle_select_liked_playlist() {
      const liked_pl = {
        local_id: "liked",
        name: "Músicas Curtidas",
        is_liked_playlist: true,
        cover: null,
      };
      this.handle_select_playlist(liked_pl);
    },

    async get_liked_tracks({ load_reactions = true } = {}) {
      if (load_reactions) await this.loadLocal();
      const likedRows = Object.values(this.reactions || {})
        .filter((row) => row.reaction === 1)
        .sort((a, b) => (b.updated_at || "").localeCompare(a.updated_at || ""));

      const tracks = await Promise.all(
        likedRows.map(async (row) => {
          const local = await radioRepository.getLocalTrackByYoutubeId(row.youtube_id);
          return {
            local_id: local?.local_id || `liked_${row.youtube_id}`,
            youtube_id: row.youtube_id,
            title: local?.title || row.title,
            channel: local?.channel || row.channel,
            channel_id: local?.channel_id || row.channel_id || null,
            duration_seconds: local?.duration_seconds || row.duration_seconds || 0,
            thumbnail:
              local?.thumbnail ||
              row.thumbnail ||
              (row.source === "youtube" || !row.source
                ? `https://img.youtube.com/vi/${row.youtube_id}/hqdefault.jpg`
                : null),
            source: row.source || local?.source || "youtube",
            created_at: row.updated_at || local?.created_at || new Date().toISOString(),
            playlist_local_id: "liked",
          };
        })
      );
      return tracks;
    },

    async select_playlist(playlist) {
      if (!playlist) return;
      if (this.selected_playlist?.local_id !== playlist.local_id) {
        this.close_playlist_filter();
        this.tracks = [];
      }
      this.close_search();
      this.selected_playlist = playlist;
      this.setViewedPlaylistId(playlist.local_id);
      await this.load_playlist_tracks(playlist);
      await this.radioStore.refreshPlaylistSimilar(playlist, this.selected_playlist?.local_id === playlist.local_id ? this.tracks : null)
        .catch(() => {});
    },

    async load_playlist_tracks(playlist, options = {}) {
      const request_id = ++this.playlist_tracks_request_id;
      const tracks =
        playlist.is_liked_playlist || playlist.local_id === "liked"
          ? await this.get_liked_tracks(options)
          : await radioRepository.getLocalTracks(playlist.local_id);

      if (
        request_id !== this.playlist_tracks_request_id ||
        this.selected_playlist?.local_id !== playlist.local_id
      ) {
        return;
      }
      this.tracks = tracks;
      if (tracks.length > 0) await this.checkOfflineAvailability(tracks);
    },

    toggle_playlist_filter() {
      if (this.show_playlist_filter) {
        this.close_playlist_filter();
        return;
      }
      this.show_playlist_filter = true;
      this.$nextTick(() => this.$refs.playlistFilterInput?.focus());
    },

    close_playlist_filter() {
      this.show_playlist_filter = false;
      this.playlist_filter_query = "";
    },

    close_playlist_filter_on_outside_click(event) {
      if (this.show_playlist_filter && !this.$refs.playlistFilterRoot?.contains(event.target)) {
        this.close_playlist_filter();
      }
    },

    close_uploads_dropdown_on_outside_click(event) {
      if (!this.show_uploads_dropdown) return;
      if (event.target.closest(".upload-progress-indicator")) return;
      this.show_uploads_dropdown = false;
    },

    async handle_create_playlist() {
      const newId = await this.createPlaylist("Nova Playlist", "");
      await this._loadFromDB();
      const created = this.playlists.find((p) => p.local_id === newId);
      if (created) this.handle_select_playlist(created);
    },

    async handle_rename_playlist(playlist, newName) {
      if (!newName || newName.trim() === "") return;
      await this.renamePlaylist(playlist, newName.trim());
    },

    async handle_change_cover(playlist, image) {
      if (!image || image.trim() === "") return;
      playlist.cover = image;
      if (this.current_playlist?.local_id === playlist.local_id) {
        this.setCurrentPlaylist(playlist);
      }
      await this.update_playlist_cover(playlist.id || playlist.local_id, image);
    },

    async handle_delete_playlist(playlist) {
      await this.deletePlaylist(playlist.local_id, playlist.id);
      if (this.selected_playlist?.local_id === playlist.local_id) {
        this.selected_playlist = null;
        this.tracks = [];
        this.push_route({ type: "music" });
      }
    },

    handle_manual_add_queue(track) {
      this.add_to_queue(track);
    },

    async handle_upload_submit({ file, title }) {
      if (!this.selected_playlist) return;
      const uploadId = `upload-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      this.current_upload_id = uploadId;
      try {
        const newTrack = await this.uploadTrackFile(this.selected_playlist, file, { title, uploadId });
        if (this.selected_playlist?.local_id === newTrack.playlist_local_id) {
          this.tracks.push(newTrack);
        }
        this.show_upload_modal = false;
      } catch (error) {
        this.openConfirmation({
          message: error.response?.data?.message || error.message || "Não foi possível enviar a música.",
          description: "",
          confirmText: "Ok",
        });
      } finally {
        this.current_upload_id = null;
      }
    },

    async handle_add_to_another_playlist(track, playlist) {
      if (track.source === "upload") {
        try {
          const newTrack = await this.copyUploadToPlaylist(track, playlist);
          if (this.selected_playlist?.local_id === newTrack.playlist_local_id) {
            this.tracks.push(newTrack);
          }
        } catch (error) {
          this.openConfirmation({
            message: error.response?.data?.message || error.message || "Não foi possível adicionar a música a esta playlist.",
            description: "",
            confirmText: "Ok",
          });
        }
        return;
      }
      this.track_being_added = track;
      await this.verify_and_add_track(playlist);
    },

    handle_play_playlist_btn() {
      if (!this.displayed_playlist_tracks.length) return;
      if (this.is_current_playlist_active && this.active_context === "music" && this.queue.length > 0) {
        this.toggle_play();
      } else {
        this.play_playlist_context(this.selected_playlist, this.tracks);
      }
    },

    async toggle_playlist_similar() {
      const playlist = this.selected_playlist;
      if (!playlist || this.similar_tracks_loading) return;
      const playlist_id = playlist.local_id;
      const enabled = !this.similar_tracks_enabled;
      this.loading_similar_playlists[playlist_id] = true;
      try {
        const preference = await this.radioStore.setPlaylistSimilarEnabled(playlist, this.tracks, enabled);
        const message = !enabled ? "Músicas semelhantes ocultadas."
          : preference?.enabled ? "Músicas semelhantes exibidas na playlist."
          : "Não encontramos músicas semelhantes agora.";
        useAppStore().showToast?.({ message, type: preference?.enabled ? "success" : "info" });
      } catch {
        useAppStore().showToast?.({ message: "Não foi possível alterar as músicas semelhantes.", type: "error" });
      } finally {
        delete this.loading_similar_playlists[playlist_id];
      }
    },

    async handle_accept_suggested_track(track) {
      const playlist = this.selected_playlist;
      if (!playlist || !track?.youtube_id || track.suggested_for_playlist_id !== playlist.local_id) return null;
      const playlist_id = playlist.local_id;
      const key = JSON.stringify([playlist_id, track.youtube_id]);
      if (this.saving_suggestions[key] || this.replacing_suggestion_id === track.youtube_id) return null;

      this.saving_suggestions[key] = true;
      const isCurrent = captureSyncSession();
      try {
        let savedTrack;
        if (playlist.is_liked_playlist || playlist_id === "liked") {
          await this.setReaction(track, 1);
          if (!isCurrent()) return null;
          if (useRadioInsightsStore().reactionFor(track) === 1) {
            savedTrack = {
              ...track,
              local_id: `liked_${track.youtube_id}`,
              playlist_local_id: "liked",
              is_suggested: false,
              suggested_for_playlist_id: null,
            };
          }
        } else {
          const existing = await radioRepository.getLocalTracks(playlist_id);
          if (!isCurrent()) return null;
          savedTrack = existing.find((item) => item.youtube_id === track.youtube_id);
          if (!savedTrack) {
            const id = await this.addTrackToPlaylist(playlist, track);
            if (id != null && isCurrent()) savedTrack = await radioRepository.getLocalTrack(id);
          }
        }
        if (!isCurrent()) return null;
        if (!savedTrack) {
          useAppStore().showToast?.({ message: "Não foi possível adicionar a música à playlist.", type: "error" });
          return null;
        }
        this.remove_playlist_suggestion(track, savedTrack);
        if (this.selected_playlist?.local_id === playlist_id) {
          await this.load_playlist_tracks(playlist, { load_reactions: false });
        }
        if (!isCurrent()) return null;
        useAppStore().showToast?.({ message: "Música adicionada à playlist!", type: "success" });
        return savedTrack;
      } finally {
        delete this.saving_suggestions[key];
      }
    },

    async handle_download_suggested_track(track, options) {
      const savedTrack = await this.handle_accept_suggested_track(track);
      if (savedTrack) await this.downloadTrack(savedTrack, options);
    },

    async handle_replace_suggested_track(track) {
      const playlist = this.selected_playlist;
      if (!playlist || track.suggested_for_playlist_id !== playlist.local_id || this.similar_tracks_loading) return;
      const { local_id: playlist_id } = playlist;
      if (this.saving_suggestions[JSON.stringify([playlist_id, track.youtube_id])]) return;
      const notify = (message, type) => useAppStore().showToast?.({ message, type });
      if (!this.connection.connected) {
        notify("Conecte-se à internet para trocar a sugestão.", "info");
        return;
      }

      const isCurrent = captureSyncSession();
      this.loading_similar_playlists[playlist_id] = track.youtube_id;
      try {
        const outcome = await this.radioStore.replacePlaylistSimilar(playlist, this.tracks, track.youtube_id);
        if (!isCurrent()) return;
        if (outcome === "replaced") notify("Sugestão trocada.", "success");
        else if (outcome === "timeout") notify("A busca demorou demais. A sugestão atual foi mantida.", "info");
        else notify("Nenhuma outra sugestão disponível agora.", "info");
      } catch (error) {
        if (!isCurrent()) return;
        const timed_out = error?.code === "ECONNABORTED" || error?.code === "ETIMEDOUT" || error?.response?.status === 504;
        notify(timed_out ? "A conexão demorou demais para confirmar a troca." : "Não foi possível trocar a sugestão.", "error");
      } finally {
        delete this.loading_similar_playlists[playlist_id];
      }
    },

    remove_playlist_suggestion(track, replacement = null) {
      const playlist_id = track.suggested_for_playlist_id;
      this.radioStore.dismissPlaylistSimilar(playlist_id, track.youtube_id);
      this.update_playlist_suggestions(playlist_id, track.youtube_id, replacement);
    },

    play_specific_track(track) {
      this.play_playlist_context(this.selected_playlist, this.tracks, track);
    },

    async open_playlist_selector(track, event) {
      this.track_being_added = track;
      this.target_track_playlist_ids = [];
      try {
        if (track?.youtube_id) {
          const existing_entries = await db.tracks.where("youtube_id").equals(track.youtube_id).toArray();
          this.target_track_playlist_ids = existing_entries.map((t) => t.playlist_local_id);
        }
      } catch (error) {
        console.error("Erro ao verificar duplicatas:", error);
      }

      if (event?.target) {
        const targetElement = event.target.closest("button") || event.target;
        const rect = targetElement.getBoundingClientRect();
        this.selector_position = { x: rect.x, y: rect.y };
      } else {
        this.selector_position = {
          x: Math.round((typeof window !== "undefined" ? window.innerWidth : 800) / 2 - 120),
          y: Math.round((typeof window !== "undefined" ? window.innerHeight : 600) / 2 - 120),
        };
      }
      this.show_playlist_selector = true;
    },

    async verify_and_add_track(playlist) {
      this.target_playlist_for_add = playlist;
      this.show_playlist_selector = false;
      const existing_tracks = await radioRepository.getLocalTracks(playlist.local_id);
      const exists = existing_tracks.some((t) => t.youtube_id === this.track_being_added?.youtube_id);
      if (exists) {
        this.openConfirmation({
          message: "Esta música já está na playlist selecionada.",
          description: "",
          confirmText: "Ok",
        });
      } else {
        await this.execute_add_track();
      }
    },

    async execute_add_track() {
      if (!this.target_playlist_for_add || !this.track_being_added) return;
      const newTrackId = await this.addTrackToPlaylist(
        this.target_playlist_for_add,
        this.track_being_added
      );
      if (this.selected_playlist?.local_id === this.target_playlist_for_add.local_id) {
        const savedTrack = await radioRepository.getLocalTrack(newTrackId);
        if (savedTrack) this.tracks.push(savedTrack);
      }
      this.target_playlist_for_add = null;
      this.track_being_added = null;
    },

    openConfirmation({ description, message, confirmText, action }) {
      this.confirmationState = {
        show: true,
        message,
        confirmText: confirmText || "Confirmar",
        action,
        description: description || "",
      };
    },

    async execute_confirmation_action() {
      if (this.confirmationState.action) await this.confirmationState.action();
      this.confirmationState.show = false;
    },

    handle_delete_track(track) {
      if (this.selected_playlist?.is_liked_playlist || this.selected_playlist?.local_id === "liked") {
        this.openConfirmation({
          message: `Tem certeza que deseja remover <br> ${track.title} das músicas curtidas?`,
          confirmText: "Remover",
          action: async () => {
            await this.setReaction(track, 0);
            this.tracks = this.tracks.filter((t) => t.youtube_id !== track.youtube_id);
          },
        });
        return;
      }
      this.openConfirmation({
        message: `Tem certeza que deseja remover <br> ${track.title} da playlist?`,
        confirmText: "Remover",
        action: async () => {
          await this.removeTrackFromPlaylist(track);
          this.tracks = this.tracks.filter((t) => t.local_id !== track.local_id);
        },
      });
    },

    open_lyrics_modal() {
      this.show_lyrics_modal = true;
    },

    open_video_modal() {
      this.show_video_modal = true;
    },

    start_modal_ticker() {
      this.stop_modal_ticker();
      this.modal_current_time = this.get_current_time();
      this.modal_timer = setInterval(() => {
        this.modal_current_time = this.get_current_time();
      }, 400);
    },

    stop_modal_ticker() {
      if (this.modal_timer) {
        clearInterval(this.modal_timer);
        this.modal_timer = null;
      }
    },

    update_container_width() {
      const container = this.$refs.containerRef;
      if (!container) return;
      this.container_width = container.clientWidth;
    },
  },
  mounted() {
    this.update_container_width();
    if (typeof ResizeObserver !== "undefined" && this.$refs.containerRef) {
      this.resize_observer = new ResizeObserver(() => this.update_container_width());
      this.resize_observer.observe(this.$refs.containerRef);
    }
    this.drawer_open = this.is_desktop;
    document.addEventListener("click", this.close_playlist_filter_on_outside_click);
    document.addEventListener("click", this.close_uploads_dropdown_on_outside_click);
    void this.load_data();
  },
  beforeUnmount() {
    this.stop_modal_ticker();
    this.resize_observer?.disconnect();
    document.removeEventListener("click", this.close_playlist_filter_on_outside_click);
    document.removeEventListener("click", this.close_uploads_dropdown_on_outside_click);
  },
};
</script>

<style scoped>
.radio-shell {
  width: 100%;
  height: 100%;
  min-height: 0;
  display: grid;
  grid-template-rows: minmax(0, 1fr) auto;
  gap: var(--space-3);
  overflow: hidden;
  container-type: inline-size;
  container-name: radio-shell;
  color: var(--text-primary);
}

.radio-shell.is-phone {
  grid-template-rows: minmax(0, 1fr) auto auto;
  gap: 0;
}

.radio-workspace {
  position: relative;
  min-height: 0;
  height: 100%;
  display: grid;
  grid-template-columns: 240px minmax(0, 1fr);
  gap: var(--space-3);
  overflow: hidden;
  transition: grid-template-columns var(--transition-spring);
}

.stage-view-host {
  min-height: 100%;
}

.drawer-slide-enter-active,
.drawer-slide-leave-active {
  transition: transform var(--transition-spring), opacity var(--transition-base);
}

.drawer-slide-enter-from,
.drawer-slide-leave-to {
  opacity: 0;
  transform: translateX(18px);
}

.workspace-drawer.drawer-slide-leave-active:not(.is-overlay) {
  position: absolute;
  top: 0;
  right: 0;
  bottom: 0;
  width: 320px;
  z-index: 20;
  pointer-events: none;
}

.radio-shell.is-rail-collapsed .radio-workspace {
  grid-template-columns: 68px minmax(0, 1fr);
}

.radio-shell.is-drawer-open .radio-workspace {
  grid-template-columns: 240px minmax(0, 1fr) 320px;
}

.radio-shell.is-rail-collapsed.is-drawer-open .radio-workspace {
  grid-template-columns: 68px minmax(0, 1fr) 320px;
}

.radio-shell.is-phone .radio-workspace {
  grid-template-columns: minmax(0, 1fr);
  gap: 0;
}

.workspace-rail,
.workspace-drawer {
  min-height: 0;
  height: 100%;
  overflow: hidden;
}

.workspace-main {
  min-width: 0;
  min-height: 0;
  height: 100%;
  display: flex;
  flex-direction: column;
  border-radius: var(--radius-lg);
  overflow: hidden;
}

.radio-shell.is-phone .workspace-main {
  border-radius: 0;
  border-left: none;
  border-right: none;
}

.stage-scroll {
  flex: 1 1 auto;
  min-height: 0;
  overflow-y: auto;
  overflow-x: hidden;
  padding: var(--space-4) var(--space-5) var(--space-7);
}

.radio-shell.is-phone .stage-scroll {
  padding: var(--space-3) var(--space-3) var(--space-5);
}

.drawer-backdrop {
  position: absolute;
  inset: 0;
  background: rgba(15, 23, 42, 0.35);
  backdrop-filter: blur(2px);
  z-index: 25;
}

.workspace-drawer.is-overlay {
  position: absolute;
  top: 0;
  right: 0;
  bottom: 0;
  width: min(340px, 92%);
  z-index: 30;
  box-shadow: var(--shadow-elevated);
}

.workspace-drawer.is-phone-drawer {
  width: 100%;
  border-radius: 0;
}

.shell-dock {
  min-width: 0;
}

.shell-mobile-nav {
  min-width: 0;
}

.playlist-detail-stage {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
}

.playlist-controls {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-3);
  flex-wrap: wrap;
}

.play-actions {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  flex-wrap: wrap;
}

.btn-circle.play {
  width: 48px;
  height: 48px;
  border-radius: var(--radius-full);
  border: none;
  background: var(--blue);
  color: #fff;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-size: 1.5rem;
  cursor: pointer;
  box-shadow: var(--shadow-card);
  transition: transform var(--transition-fast);
}

.btn-circle.play:hover {
  transform: scale(1.05);
}

.btn-icon {
  width: 36px;
  height: 36px;
  border-radius: var(--radius-full);
  border: 1px solid var(--glass-border);
  background: var(--surface-1);
  color: var(--text-primary);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 4px;
  cursor: pointer;
  transition: background var(--transition-fast), color var(--transition-fast);
}

.btn-icon:hover {
  background: var(--surface-3);
}

.btn-icon.active {
  background: var(--blue);
  border-color: var(--blue);
  color: #fff;
}

.btn-pill-action {
  height: 36px;
  padding: 0 var(--space-3);
  border-radius: var(--radius-pill);
  border: 1px solid var(--glass-border);
  background: var(--surface-1);
  color: var(--ai-accent);
  font-weight: 600;
  font-size: 0.82rem;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  cursor: pointer;
  transition: background var(--transition-fast), color var(--transition-fast);
}

.btn-pill-action:hover,
.btn-pill-action.active {
  background: var(--ai-accent);
  border-color: var(--ai-accent);
  color: #fff;
}

.playlist-filter {
  display: inline-flex;
  align-items: center;
  gap: var(--space-2);
}

.playlist-filter-input {
  display: inline-flex;
  align-items: center;
  gap: var(--space-1);
  background: var(--surface-1);
  border: 1px solid var(--glass-border);
  border-radius: var(--radius-pill);
  padding: 2px 6px 2px 12px;
}

.playlist-filter-input input {
  border: none;
  background: transparent;
  color: var(--text-primary);
  outline: none;
  font-size: 0.85rem;
  width: 170px;
}

.clear-playlist-filter {
  width: 24px;
  height: 24px;
  border: none;
  background: transparent;
}

.upload-actions {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  position: relative;
}

.upload-progress-indicator {
  position: relative;
}

.upload-count-badge {
  font-size: 0.7rem;
  font-weight: 700;
}

.uploads-dropdown {
  position: absolute;
  right: 0;
  top: calc(100% + 8px);
  width: 240px;
  padding: var(--space-3);
  border-radius: var(--radius-md);
  z-index: 40;
  box-shadow: var(--shadow-elevated);
}

.uploads-dropdown-header {
  font-size: 0.75rem;
  font-weight: 700;
  color: var(--text-muted);
  text-transform: uppercase;
  margin-bottom: var(--space-2);
}

.uploads-dropdown-item {
  display: flex;
  justify-content: space-between;
  gap: var(--space-2);
  font-size: 0.82rem;
  padding: 4px 0;
}

.uploads-dropdown-title {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.center-loading {
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 240px;
}
</style>
