import { watch } from "vue";
import { usePlayerStore } from "@/stores/player";
import { useRadioStore } from "@/stores/radio";
import { usePodcastsStore } from "@/stores/podcasts";
import { useWindowStore } from "@/stores/windows";
import { useRadioInsightsStore } from '@/stores/radioInsights';

const RADIO_FLOW_WINDOW = {
  id: "productivity",
  title: "Produtividade",
  componentId: "ProductivityWindow",
};

const player_store = () => usePlayerStore();
const radio_store = () => useRadioStore();
const podcasts_store = () => usePodcastsStore();
const window_store = () => useWindowStore();

const state_snapshot = () => {
  const player = player_store();
  const radio = radio_store();

  return {
    active_context: player.active_context,
    active_media: player.active_media,
    current_music: player.current_music,
    current_episode: player.current_episode,
    current_reaction: useRadioInsightsStore().reactionFor(player.current_music),
    current_playlist: player.current_playlist,
    is_playing: player.is_playing,
    is_loading: player.is_loading,
    playback_position: player.playback_position,
    podcast_playback_rate: player.podcast_playback_rate,
    duration: player.get_duration(),
    volume: player.volume,
    normalization_enabled: player.normalization_enabled,
    normalization_status: player.normalization_status,
    normalization_gain_db: player.normalization_gain_db,
    normalization_is_estimated: player.normalization_is_estimated,
    normalization_detail: player.normalization_detail,
    audio_settings: { ...player.audio_settings, bands: { ...player.audio_settings.bands } },
    audio_settings_status: player.audio_settings_status,
    audio_settings_detail: player.audio_settings_detail,
    is_shuffle: player.is_shuffle,
    queue: [...player.queue],
    podcast_queue: [...(player.podcast_queue || [])],
    playlists: [...radio.playlists],
  };
};

/**
 * Public frontend API for Radio Flow.
 *
 * Widgets and automations should use this facade for commands instead of
 * accessing the player, radio, or window stores directly.
 */
export const radioFlowApi = {
  get_state: state_snapshot,

  subscribe(listener, { immediate = true } = {}) {
    return watch(state_snapshot, listener, { deep: true, immediate });
  },

  open({ focus = false } = {}) {
    const player = player_store();
    const windows = window_store();
    const has_productivity_window = !!windows.currentUserWindows.productivity;

    if (!has_productivity_window || focus) {
      windows.openWindow({
        ...RADIO_FLOW_WINDOW,
        start_minimized: !focus,
      });
    }

    player.setActiveApp("radio_flow");
  },

  focus() {
    return radioFlowApi.open({ focus: true });
  },

  close() {
    window_store().closeWindow(RADIO_FLOW_WINDOW.id);
  },

  async play() {
    const player = player_store();
    if (!player.active_media || player.is_playing) return !!player.is_playing;

    const is_ready = await player.wait_for_player_ready();
    if (!is_ready || player.is_playing) return !!player.is_playing;

    await player.toggle_play();
    return player.is_playing;
  },

  async pause() {
    const player = player_store();
    if (player.is_playing) await player.toggle_play();
    return player.is_playing;
  },

  async toggle() {
    return player_store().is_playing ? radioFlowApi.pause() : radioFlowApi.play();
  },

  next() {
    return player_store().next();
  },

  previous() {
    return player_store().prev();
  },

  seek(seconds) {
    return player_store().seek_to(seconds);
  },

  get_current_time() {
    return player_store().get_current_time();
  },

  get_duration() {
    return player_store().get_duration();
  },

  update_playback_position(seconds, options) {
    return player_store().update_playback_position(seconds, options);
  },

  set_volume(value, options) {
    return player_store().set_volume(value, options);
  },

  set_normalization_enabled(enabled) {
    return player_store().set_normalization_enabled(enabled);
  },

  set_audio_settings(settings, options) {
    return player_store().set_audio_settings(settings, options);
  },

  set_audio_preset(id) {
    return player_store().set_audio_preset(id);
  },

  reset_audio_settings() {
    return player_store().reset_audio_settings();
  },

  play_track(track, playlist = null, options = {}) {
    return player_store().play_track(track, playlist, options);
  },

  play_episode(episode, options = {}) {
    return player_store().play_episode(episode, options);
  },

  async play_podcast(show, { episode_id = null, resume = true } = {}) {
    const podcasts = podcasts_store();
    const showId = show?.show_id || show?.id;
    if (!showId) return null;
    const detail = await podcasts.loadShowDetail(showId);
    const episodes = detail?.episodes || [];
    if (!episodes.length) return null;

    let target = episode_id ? episodes.find((ep) => ep.id === episode_id) : null;
    if (!target && resume) {
      target = episodes.find((ep) => podcasts.progressFor(ep.id)?.status === "in_progress")
        || episodes.find((ep) => podcasts.progressFor(ep.id)?.status !== "completed")
        || episodes[0];
    }
    target = target || episodes[0];
    const remaining = episodes.filter((ep) => ep.id !== target.id && podcasts.progressFor(ep.id)?.status !== "completed").slice(0, 15);
    await player_store().play_episode(target, {
      queue: remaining,
      show_rate: show?.default_playback_rate || null,
    });
    return target;
  },

  resume_context(context) {
    return player_store().switch_context(context, { auto_play: true });
  },

  async play_podcast_inbox() {
    const podcasts = podcasts_store();
    if (!podcasts.inbox.length) await podcasts.loadLocal();
    const candidates = podcasts.inbox.filter((ep) => {
      const prog = podcasts.progressFor(ep.id);
      return prog?.status !== "completed" && prog?.status !== "archived";
    });
    if (!candidates.length) return null;
    const [first, ...rest] = candidates;
    await player_store().play_episode(first, { queue: rest.slice(0, 20) });
    return first;
  },

  start_radio(seed_track = null) {
    return player_store().start_music_radio(seed_track);
  },

  skip_relative(delta_seconds) {
    return player_store().skip_relative(delta_seconds);
  },

  set_playback_rate(rate) {
    return player_store().set_playback_rate(rate);
  },

  set_sleep_timer(modeOrMinutes) {
    return player_store().set_sleep_timer(modeOrMinutes);
  },

  podcast_queue: {
    add(episode, options) {
      return player_store().add_to_podcast_queue(episode, options);
    },
    remove(index) {
      return player_store().remove_from_podcast_queue(index);
    },
    replace(episodes) {
      return player_store().set_podcast_queue(episodes);
    },
    clear() {
      return player_store().set_podcast_queue([]);
    },
  },

  podcasts: {
    load_local() {
      return podcasts_store().loadLocal();
    },
    refresh() {
      return podcasts_store().pullState();
    },
    sync(options) {
      return podcasts_store().syncFeeds(options);
    },
  },

  set_reaction(track, reaction) {
    return useRadioInsightsStore().setReaction(track, reaction);
  },

  get_reaction(track) {
    return useRadioInsightsStore().reactionFor(track);
  },

  play_playlist(playlist, tracks, start_track = null) {
    return player_store().play_playlist_context(playlist, tracks, start_track);
  },

  set_current_playlist(playlist) {
    return player_store().setCurrentPlaylist(playlist);
  },

  set_viewed_playlist(id) {
    return player_store().setViewedPlaylistId(id);
  },

  set_shuffle(enabled) {
    const player = player_store();
    const next_value = !!enabled;
    if (player.is_shuffle !== next_value) player.toggle_shuffle();
    return player.is_shuffle;
  },

  toggle_shuffle() {
    return player_store().toggle_shuffle();
  },

  queue: {
    add(track) {
      return player_store().add_to_queue(track);
    },
    remove(index) {
      return player_store().remove_from_queue(index);
    },
    replace(tracks) {
      return player_store().set_queue(tracks);
    },
    clear() {
      return player_store().set_queue([]);
    },
  },

  playlists: {
    refresh() {
      return radio_store().pullPlaylists();
    },
    load_local() {
      return radio_store()._loadFromDB();
    },
    create(name, cover = "") {
      return radio_store().createPlaylist(name, cover);
    },
    rename(playlist, name) {
      return radio_store().renamePlaylist(playlist, name);
    },
    remove(local_id, server_id) {
      return radio_store().deletePlaylist(local_id, server_id);
    },
    add_track(playlist, track) {
      return radio_store().addTrackToPlaylist(playlist, track);
    },
    remove_track(track) {
      return radio_store().removeTrackFromPlaylist(track);
    },
    set_cover(playlist_id, cover) {
      return radio_store().update_playlist_cover(playlist_id, cover);
    },
    download(playlist, options) {
      return radio_store().downloadPlaylist(playlist, options);
    },
    download_track(track, options) {
      return radio_store().downloadTrack(track, options);
    },
  },
};
