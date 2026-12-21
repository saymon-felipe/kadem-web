import { defineStore } from "pinia";
import { markRaw } from "vue";
import { radioRepository, radioPodcastRepository } from "../services/localData";
import { api } from "../plugins/api";
import { useRadioStore } from "./radio.js";
import { usePodcastsStore, resolveEpisodeMediaUrl, isPersistedEpisodeId } from "./podcasts.js";
import { useDiscoveryStore } from "./discovery.js";
import { useAppStore } from "./app.js";
import { useUtilsStore } from "../stores/utils";
import MediaSessionManager from "../services/MediaSessionManager";
import silentAudioUrl from "@/assets/audios/silent-audio.mp3";
import { db } from "../db";
import { parse_srt } from "../utils/srt_parser";
import { apiServices } from "../plugins/apiServices";
import { useAuthStore } from "./auth";
import { VolumeNormalizer } from "../services/audio/volumeNormalizer";
import { db_to_gain, profile_key, PROFILE_VERSION } from "../services/audio/loudness";
import { loudnessRepository } from "../services/localData/loudnessRepository";
import { AUDIO_PRESETS, default_audio_settings, sanitize_audio_settings } from "../services/audio/audioSettings";
import { RadioListeningTracker } from '../services/radioListeningTracker';
import { radioInsightsRepository } from '../services/localData/radioInsightsRepository';
import { syncService } from '../services/syncService';
import { captureSyncSession } from '../utils/syncState';
import { record_player_event } from '../services/playerDiagnostics';

function debounce(func, wait) {
  let timeout;
  return function (...args) {
    const context = this;
    clearTimeout(timeout);
    timeout = setTimeout(() => func.apply(context, args), wait);
  };
}

const DEFAULT_PLAYER_VOLUME = 1;
const PLAYER_VOLUME_STORAGE_PREFIX = "kadem_radio_player_volume";
const NORMALIZATION_STORAGE_PREFIX = "kadem_radio_normalization_enabled";
const AUDIO_SETTINGS_STORAGE_PREFIX = "kadem_radio_audio_settings";
const normalization_runtimes = new WeakMap();
const listening_runtimes = new WeakMap();
const sleep_timer_handles = new WeakMap();
const listening_bound_media = new WeakSet();
// Eventos que fecham/abrem um trecho de escuta: sem timer, a medição é disparada por eventos do elemento.
const LISTENING_MEDIA_EVENTS = ["playing", "pause", "ended", "waiting"];

function bind_listening_media(store, element) {
  if (!element || typeof element.addEventListener !== "function" || listening_bound_media.has(element)) return;
  listening_bound_media.add(element);
  for (const type of LISTENING_MEDIA_EVENTS) {
    element.addEventListener(type, () => {
      void store.listening_checkpoint({ sync: type === "pause" || type === "ended" });
    });
  }
}

// Envia o sync da fila só quando há escuta nova gravada; não bloqueia quem chamou.
function sync_listening_if_needed(runtime) {
  if (!runtime?.needs_sync) return;
  runtime.needs_sync = false;
  syncService.processSyncQueue().catch((error) => console.warn("[Radio Flow] Falha ao sincronizar a escuta:", error));
}

function normalization_runtime(store) {
  // Pinia can wrap `this` in a distinct proxy for each action (devtools).
  // The state object is stable across actions and never serializes this runtime.
  const identity = store.$state;
  if (!normalization_runtimes.has(identity)) {
    normalization_runtimes.set(identity, { native: null, video: null, normalizer: null,
      epoch: 0, request: null, volume_timer: null });
  }
  return normalization_runtimes.get(identity);
}

export const usePlayerStore = defineStore("player", {
  state: () => ({
    active_context: "music", // "music" | "podcast"
    current_music: null,
    current_playlist: null,
    viewed_playlist_id: null,
    queue: [],
    played_history: [],
    current_episode: null,
    podcast_queue: [],
    podcast_played_history: [],
    podcast_playback_position: 0,
    podcast_playback_rate: 1.0,
    last_episode_progress_sync_at: 0,
    music_playback_position: 0,
    autoplay_music_radio: true,
    autoplay_podcast_inbox: false,
    radio_seed_track: null,
    sleep_timer_ends_at: null,
    sleep_timer_mode: null,
    is_loading: false,
    is_playing: false,
    player_mode: "none",
    volume: DEFAULT_PLAYER_VOLUME,
    normalization_enabled: false,
    normalization_status: "disabled",
    normalization_gain_db: 0,
    normalization_is_estimated: false,
    normalization_detail: "",
    audio_settings: default_audio_settings(),
    audio_settings_status: "disabled",
    audio_settings_detail: "",
    playback_position: 0,
    last_playback_position_sync_at: 0,
    is_shuffle: false,
    active_app: null,
    // Aba ativa por app do Produtividade ({ kadem_nexo: "budget", ... }); so local, sobrevive ao F5.
    active_app_tabs: {},
    mobile_tab: "discover",
    is_initialized: false,
    // Conta os pedidos de reprodução desta aba. A restauração da sessão anterior (preferências do servidor e o
    // player do YouTube ficando pronto) desiste quando ele muda, para não pausar nem trocar o que acabou de começar.
    local_play_epoch: 0,
    genos_command_pending: false,
    // O Genos pediu uma faixa que o Chrome só toca depois de um toque: GenosTapPrompt cobre a tela até a pessoa tocar.
    genos_tap_prompt: false,
    // Último erro do iframe do YouTube ({ youtube_id, code }) ou a faixa que não iniciou sozinha ({ reason: 'needs_tap' }).
    youtube_failure: null,
    is_player_ready: false,
    yt_player_instance: null,
    pending_youtube_restore: null,
    pending_youtube_play: null,
    native_audio_instance: markRaw(new Audio()),
    current_audio_url: null,
    current_lyrics: [],
    show_lyrics: false,
    is_video_active: false,
  }),

  getters: {
    active_media: (state) => (state.active_context === "podcast" ? state.current_episode : state.current_music),
    active_queue: (state) => (state.active_context === "podcast" ? state.podcast_queue : state.queue),
    active_chapters: (state) => {
      const chapters = state.current_episode?.chapters_json;
      if (!Array.isArray(chapters)) return [];
      return [...chapters]
        .filter((ch) => ch && Number.isFinite(Number(ch.start_seconds)) && ch.title)
        .sort((a, b) => Number(a.start_seconds) - Number(b.start_seconds));
    },
  },

  actions: {
    start_listening_tracking() {
      if (listening_runtimes.has(this.$state)) return;
      const tracker = new RadioListeningTracker({
        snapshot: () => {
          const video = this.is_video_active ? normalization_runtime(this).video?.element : null;
          const media = video || (this.player_mode === 'native' ? this.native_audio_instance : null);
          const yt = !media && this.player_mode === 'youtube' ? this.yt_player_instance : null;
          // active: tocando ou tentando tocar (buffering não avança a posição, então não credita).
          // audible: volume > 0 e saída não muda; sem isso o trecho não conta.
          const yt_state = yt?.getPlayerState?.();
          const active = media ? !media.paused && !media.ended : yt_state === 1 || yt_state === 3;
          const audible = this.volume > 0 && !(media ? media.muted : yt?.isMuted?.());
          // Só música entra nas estatísticas. No modo podcast o current_music continua apontando
          // para a última música (não é limpo), e sem esse filtro o episódio era somado nela.
          const track = this.active_context === 'music' ? this.current_music : null;
          return { user_id: useAuthStore().user?.id, track,
            position: media ? media.currentTime : this.get_current_time(),
            active: !!active, audible: !!audible,
            offline: !!video || !!this.current_audio_url?.startsWith('blob:') };
        },
        persist: async (user_id, rows) => {
          await radioInsightsRepository.addListening(user_id, rows);
          const runtime = listening_runtimes.get(this.$state);
          if (runtime) runtime.needs_sync = true;
        },
        onError: (error) => console.warn('[Radio Flow] Falha no checkpoint de reprodução:', error),
      });
      const runtime = { tracker, checkpoint: null, visibility: null, needs_sync: false };
      runtime.checkpoint = () => {
        tracker.sample();
        return tracker.flush();
      };
      runtime.visibility = () => {
        if (document.visibilityState === 'hidden') void runtime.checkpoint().then(() => sync_listening_if_needed(runtime));
      };
      window.addEventListener('pagehide', runtime.checkpoint);
      document.addEventListener('visibilitychange', runtime.visibility);
      listening_runtimes.set(this.$state, runtime);
      bind_listening_media(this, this.native_audio_instance);
      tracker.sample();
    },

    async stop_listening_tracking() {
      const runtime = listening_runtimes.get(this.$state);
      if (!runtime) return;
      window.removeEventListener('pagehide', runtime.checkpoint);
      document.removeEventListener('visibilitychange', runtime.visibility);
      await runtime.tracker.finish();
      listening_runtimes.delete(this.$state);
    },

    flush_listening() {
      const runtime = listening_runtimes.get(this.$state);
      return runtime?.checkpoint() || Promise.resolve();
    },

    // Checkpoint disparado por evento (play/pause/volume/modo de vídeo/YouTube). Sem timer.
    listening_checkpoint({ sync = false } = {}) {
      const runtime = listening_runtimes.get(this.$state);
      if (!runtime) return Promise.resolve();
      runtime.tracker.sample();
      return runtime.tracker.flush().then(() => { if (sync) sync_listening_if_needed(runtime); });
    },

    _listening_event(kind, position) {
      const runtime = listening_runtimes.get(this.$state);
      if (!runtime) return undefined;
      return runtime.tracker.event(kind, position).then(() => { if (kind === 'pause') sync_listening_if_needed(runtime); });
    },

    _finish_listening(reason) {
      const runtime = listening_runtimes.get(this.$state);
      if (!runtime) return undefined;
      return runtime.tracker.finish(reason).then(() => sync_listening_if_needed(runtime));
    },

    _set_normalization_state({ status, gain_db = 0, estimated = false, detail = "" }) {
      this.normalization_status = status;
      this.normalization_gain_db = gain_db;
      this.normalization_is_estimated = estimated;
      this.normalization_detail = detail;
    },

    _get_normalizer() {
      const runtime = normalization_runtime(this);
      if (!runtime.normalizer) {
        runtime.normalizer = new VolumeNormalizer({
          repository: loudnessRepository,
          onState: (state) => this._set_normalization_state(state),
          onAudioState: (status, detail) => {
            this.audio_settings_status = status;
            this.audio_settings_detail = detail;
          },
          onFailure: (element) => {
            if (runtime.video?.element === element) runtime.video.recover?.();
            else this._recover_native_audio(element);
          },
        });
        runtime.normalizer.set_audio_settings(this.audio_settings);
      }
      return runtime.normalizer;
    },

    restore_local_normalization() {
      const user_id = useAuthStore().user?.id;
      if (!user_id) return;
      try {
        const enabled = localStorage.getItem(`${NORMALIZATION_STORAGE_PREFIX}:${user_id}`) === "true";
        if (this.normalization_enabled !== enabled) this.set_normalization_enabled(enabled, { persist: false });
      } catch { /* Storage restrictions do not block playback. */ }
    },

    set_normalization_enabled(enabled, { persist = true } = {}) {
      if (typeof enabled !== "boolean") return;
      this.normalization_enabled = enabled;
      const user_id = useAuthStore().user?.id;
      if (persist && user_id) {
        try { localStorage.setItem(`${NORMALIZATION_STORAGE_PREFIX}:${user_id}`, String(enabled)); } catch { /* Optional preference. */ }
      }
      if (enabled) this._get_normalizer().warmup();
      this._refresh_normalization();
    },

    restore_local_audio_settings() {
      const user_id = useAuthStore().user?.id;
      if (!user_id) return;
      let settings = default_audio_settings();
      try {
        settings = sanitize_audio_settings(JSON.parse(localStorage.getItem(`${AUDIO_SETTINGS_STORAGE_PREFIX}:${user_id}`)));
      } catch { /* Invalid or inaccessible preferences fall back to neutral audio. */ }
      this.set_audio_settings(settings, { persist: false });
    },

    set_audio_settings(patch, { persist = true } = {}) {
      if (!patch || typeof patch !== "object") return;
      this.audio_settings = sanitize_audio_settings({ ...this.audio_settings, ...patch,
        bands: { ...this.audio_settings.bands, ...patch.bands } });
      const user_id = useAuthStore().user?.id;
      if (persist && user_id) {
        try {
          localStorage.setItem(`${AUDIO_SETTINGS_STORAGE_PREFIX}:${user_id}`, JSON.stringify(this.audio_settings));
        } catch { /* Optional device preference. */ }
      }
      const runtime = normalization_runtime(this);
      this.audio_settings_status = this.audio_settings.enabled ? "pending" : "disabled";
      this.audio_settings_detail = "";
      runtime.normalizer?.set_audio_settings(this.audio_settings);
      if (runtime.normalizer?.active && (this.audio_settings.enabled || this.normalization_enabled)) return;
      if (this.audio_settings.enabled) this._get_normalizer().warmup();
      this._refresh_normalization();
    },

    set_audio_preset(id) {
      const preset = AUDIO_PRESETS.find((item) => item.id === id);
      if (!preset) return;
      this.set_audio_settings({ enabled: true, preset: id, bands: preset.bands, night_mode: preset.night_mode });
    },

    reset_audio_settings() {
      this.set_audio_settings(default_audio_settings());
    },

    _refresh_normalization() {
      const runtime = normalization_runtime(this);
      const epoch = ++runtime.epoch;
      runtime.request?.abort();
      runtime.request = null;
      clearInterval(runtime.volume_timer);
      runtime.normalizer?.stop();
      this._set_normalization_state({ status: this.normalization_enabled ? "measuring" : "disabled" });
      this._apply_youtube_volume(!this.normalization_enabled);
      this.audio_settings_status = this.audio_settings.enabled ? "pending" : "disabled";
      this.audio_settings_detail = "";
      if (!this.active_media) return;
      const descriptor = this.is_video_active ? runtime.video : this.player_mode === "native" ? runtime.native : null;
      if (descriptor) {
        if (descriptor.allowed === false) {
          if (this.normalization_enabled) this._set_normalization_state({ status: "unavailable", detail: "Não foi possível processar este áudio. Reprodução original mantida." });
          this.audio_settings_status = "unavailable";
          this.audio_settings_detail = "Esta faixa não permite ajustes de áudio. Reprodução original mantida.";
          return;
        }
        if (!this.normalization_enabled && !this.audio_settings.enabled) return;
        const user_id = useAuthStore().user?.id;
        void this._get_normalizer().start(descriptor.element, {
          key: profile_key(user_id, this.active_media, descriptor.source), user_id,
          remote: typeof descriptor.source === "string" && !descriptor.source.startsWith("blob:"),
          start_position: descriptor.start_position || 0,
          initial_profile: descriptor.initial_profile,
          normalize: this.normalization_enabled,
        });
      } else if (!this.is_video_active && this.player_mode === "youtube") {
        this.audio_settings_status = "unavailable";
        this.audio_settings_detail = "O YouTube online permite volume e normalização, mas não equalização. Use uma faixa baixada para aplicar os perfis.";
        if (this.normalization_enabled) void this._normalize_youtube(epoch);
      }
    },

    async _normalize_youtube(epoch) {
      const runtime = normalization_runtime(this);
      const video_id = this.current_music?.youtube_id;
      const user_id = useAuthStore().user?.id;
      if (!/^[a-zA-Z0-9_-]{11}$/.test(video_id || "")) return;
      const key = `${user_id}:v${PROFILE_VERSION}:youtube:${video_id}`;
      const is_current = () => runtime.epoch === epoch && this.normalization_enabled &&
        this.player_mode === "youtube" && this.current_music?.youtube_id === video_id && !this.is_video_active;
      try {
        let profile = await loudnessRepository.getYoutube(key).catch(() => null);
        if (!is_current()) return;
        if (!profile) {
          const controller = new AbortController();
          runtime.request = controller;
          const response = await api.get(`${apiServices.MEDIA_ENGINE}/loudness/${video_id}`, {
            signal: controller.signal, timeout: 20000,
            headers: { Authorization: `Bearer ${useAuthStore().getToken}` },
          });
          if (!is_current()) return;
          if (response.data?.status !== "ready" || !Number.isFinite(response.data.gain_db)) {
            this._set_normalization_state({ status: "unavailable", detail: "YouTube não forneceu uma medição confiável para esta faixa." });
            return;
          }
          profile = { gain_db: Math.max(-30, Math.min(12, response.data.gain_db)) };
          void loudnessRepository.saveYoutube(key, user_id, profile).catch(() => {});
        }
        if (!is_current()) return;
        this._set_normalization_state({ status: "limited", gain_db: profile.gain_db, estimated: true,
          detail: "YouTube: ajuste estimado, limitado ao volume máximo do player." });
        this._apply_youtube_volume(true);
      } catch {
        if (is_current()) this._set_normalization_state({ status: "unavailable", detail: "Medição indisponível. Reprodução original mantida." });
      } finally {
        if (runtime.epoch === epoch) runtime.request = null;
      }
    },

    _apply_youtube_volume(smooth = false) {
      const runtime = normalization_runtime(this);
      clearInterval(runtime.volume_timer);
      if (!this.yt_player_instance?.setVolume) return;
      const gain = this.normalization_enabled && this.player_mode === "youtube" ? db_to_gain(this.normalization_gain_db) : 1;
      const target = Math.round(Math.min(100, Math.max(0, this.volume * gain * 100)));
      if (!smooth) { this.yt_player_instance.setVolume(target); return; }
      const start = this.yt_player_instance.getVolume?.() ?? this.volume * 100;
      let step = 0;
      runtime.volume_timer = setInterval(() => {
        this.yt_player_instance?.setVolume(Math.round(start + (target - start) * ++step / 6));
        if (step >= 6) clearInterval(runtime.volume_timer);
      }, 40);
    },

    set_video_normalization_element(element, source = null, recover = null, { unavailable = false } = {}) {
      const runtime = normalization_runtime(this);
      if (runtime.video?.element === element && !unavailable) return;
      if (runtime.video?.element) runtime.normalizer?.release(runtime.video.element);
      const initial_profile = runtime.normalizer?.active?.profile || runtime.handoff_profile;
      bind_listening_media(this, element);
      runtime.video = element ? { element, source, recover, initial_profile,
        start_position: this.get_current_time() } : unavailable ? { allowed: false } : null;
      this._refresh_normalization();
    },

    _recover_native_audio(element) {
      record_player_event("recover-native-audio");
      const runtime = normalization_runtime(this);
      if (this.native_audio_instance !== element || !element.src) return;
      runtime.normalizer?.release(element);
      const position = element.currentTime || runtime.native?.start_position || 0;
      const should_play = this.is_playing || !element.paused || runtime.native?.pending_play;
      const recovered = markRaw(new Audio());
      bind_listening_media(this, recovered);
      recovered.volume = this.volume;
      recovered.src = element.src;
      recovered.loop = element.loop;
      recovered.onloadedmetadata = () => { recovered.currentTime = Math.min(position, Math.max(0, recovered.duration - 0.25)); };
      recovered.ontimeupdate = () => { if (Math.floor(recovered.currentTime) % 5 === 0) this._update_media_session_position(); };
      recovered.onended = () => this.next({ completed: true });
      element.pause();
      element.removeAttribute("src");
      this.native_audio_instance = recovered;
      runtime.native = { ...runtime.native, element: recovered, allowed: false };
      this.audio_settings_status = "unavailable";
      this.audio_settings_detail = "Não foi possível processar este áudio. Reprodução original mantida.";
      if (should_play) recovered.play().then(() => { this.is_playing = true; }).catch(() => { this.is_playing = false; });
    },

    setViewedPlaylistId(id) {
      this.viewed_playlist_id = id;
    },
    set_player_ready(is_ready) {
      this.is_player_ready = !!is_ready;
    },
    wait_for_player_ready(timeout_ms = 10000) {
      if (this.is_player_ready) return Promise.resolve(true);

      return new Promise((resolve) => {
        const started_at = Date.now();
        const check_ready = setInterval(() => {
          if (this.is_player_ready || Date.now() - started_at >= timeout_ms) {
            clearInterval(check_ready);
            resolve(this.is_player_ready);
          }
        }, 50);
      });
    },
    async download_lyrics_background(video_id) {
      if (!video_id) return;

      try {
        const exists = await db.lyrics.get(video_id);
        if (exists) return;

        const auth_store = useAuthStore();
        const token = auth_store.token || auth_store.getToken;

        if (!token) {
          console.warn(
            "[Player] Tentativa de download de legendas sem token de autenticação."
          );
          return;
        }

        const endpoint = `${apiServices.MEDIA_ENGINE}/subtitles/${video_id}`;

        const response = await api.get(endpoint, {
          headers: {
            Authorization: `Bearer ${token}`,
            "Cache-Control": "no-cache",
          },
          // A detecção de idioma Enterprise pode baixar e analisar uma amostra
          // de áudio antes de devolver a legenda.
          timeout: 0,
        });

        const subtitle_data = response.data?.subtitles || response.data;

        if (subtitle_data) {
          const parsed = parse_srt(subtitle_data);

          await db.lyrics.put({
            video_id: video_id,
            content: parsed,
            downloaded_at: new Date().toISOString(),
          });

          if (this.current_music && this.current_music.youtube_id === video_id) {
            this.current_music.lyrics = parsed;
            this.$forceUpdate();
          }

          console.log(
            `[Player] Legendas sincronizadas via Media Engine para ${video_id}`
          );
        }
      } catch (error) {
        console.warn(
          `[Player] Falha no download de legendas (Media Engine): ${error.message}`
        );
      }
    },

    async load_current_lyrics() {
      this.current_lyrics = [];
      const video_id = this.current_music?.youtube_id || this.current_music?.id;

      if (!video_id) return;

      try {
        let record = await db.lyrics.get(video_id);

        if (!record) {
          await this.download_lyrics_background(video_id);
          record = await db.lyrics.get(video_id);
        }

        if (record) {
          this.current_lyrics = record.content;
        }
      } catch (err) {
        console.error("[Player] Erro ao carregar legendas", err);
      }
    },

    toggle_lyrics() {
      this.show_lyrics = !this.show_lyrics;
    },

    /* ==========================================================================
       SECTION 1: INTERNAL HELPERS & SAFETY MECHANISMS
       ========================================================================== */

    _ensure_audio_instance() {
      if (
        !this.native_audio_instance ||
        typeof this.native_audio_instance.play !== "function"
      ) {
        console.warn("[PlayerStore] Instância de áudio recuperada/recriada.");
        this.native_audio_instance = markRaw(new Audio());
        bind_listening_media(this, this.native_audio_instance);
        this.native_audio_instance.volume = this.volume;
      }
      return this.native_audio_instance;
    },

    async _activate_silent_anchor() {
      const audio = this._ensure_audio_instance();

      if (!audio.src || !audio.src.includes("silent")) {
        audio.src = silentAudioUrl;
        audio.volume = 0;
        audio.loop = true;
        audio.preload = "auto";
      }

      try {
        await audio.play();
      } catch (error) {
        if (error.name !== "AbortError") {
          console.debug("[PlayerStore] Status âncora:", error.message);
        }
      }
    },

    _reset_native_player() {
      const runtime = normalization_runtime(this);
      ++runtime.epoch;
      runtime.request?.abort();
      runtime.normalizer?.stop();
      clearInterval(runtime.volume_timer);
      runtime.native = null;
      this._ensure_audio_instance();
      this.native_audio_instance.pause();
      this.native_audio_instance.loop = false;
      this.native_audio_instance.removeAttribute("src");
      this.native_audio_instance.onended = null;
      this.native_audio_instance.ontimeupdate = null;
      this.native_audio_instance.onloadedmetadata = null;
      this.native_audio_instance.onerror = null;
    },

    /**
     * Centraliza a atualização completa da MediaSession (Handlers + Metadados + Estado)
     */
    _refresh_media_session(track = this.active_media, is_playing = this.is_playing, mode = this.player_mode) {
      if (!track) return;
      this._setup_media_session_handlers();
      MediaSessionManager.set_metadata(track, mode, this.active_context);
      MediaSessionManager.set_playback_state(is_playing);
    },

    _setup_media_session_handlers() {
      const store = this;
      MediaSessionManager.set_action_handlers({
        onPlay: () => { record_player_event("media-session:play"); return !store.is_playing && store.toggle_play(); },
        onPause: () => { record_player_event("media-session:pause"); return store.is_playing && store.toggle_play(); },
        onPrev: () => store.prev(),
        onNext: () => store.next(),
        onSeek: (details) =>
          details.seekTime !== undefined && store.seek_to(details.seekTime),
        onSeekBackward: (details) => store.skip_relative(-(details?.seekOffset || 15)),
        onSeekForward: (details) => store.skip_relative(details?.seekOffset || 15),
      });
    },

    _force_media_session_override(track) {
      [500, 1500, 3000].forEach((delay) => {
        setTimeout(() => {
          if (this.is_playing && this.player_mode === "youtube") {
            this._refresh_media_session(track, true);
          }
        }, delay);
      });
    },

    _update_media_session_position() {
      const duration = this.get_duration();
      const position = this.get_current_time();
      if (!Number.isFinite(duration) || !Number.isFinite(position) || duration <= 0)
        return;

      const rate = this.active_context === "podcast" ? Number(this.podcast_playback_rate) || 1.0 : 1.0;
      MediaSessionManager.set_position_state({
        duration: duration,
        position: Math.min(position, duration),
        playbackRate: this.is_playing ? rate : 0.0,
      });
    },

    _apply_active_playback_rate() {
      const rate = this.active_context === "podcast" ? Math.min(2.5, Math.max(0.5, Number(this.podcast_playback_rate) || 1.0)) : 1.0;
      if (this.native_audio_instance) {
        try { this.native_audio_instance.playbackRate = rate; } catch { /* noop */ }
      }
      if (this.yt_player_instance?.setPlaybackRate) {
        try { this.yt_player_instance.setPlaybackRate(rate); } catch { /* noop */ }
      }
    },

    async _handle_native_playback(track, source, should_play, start_seconds = 0, { fallback_source = null } = {}) {
      const audio = this._ensure_audio_instance();
      this.is_loading = true;
      let fallback_attempted = false;

      try {
        audio.crossOrigin = "anonymous";
        if (source instanceof Blob) {
          this.current_audio_url = URL.createObjectURL(source);
          audio.src = this.current_audio_url;
        } else {
          // URL remota (ex.: música enviada ou podcast RSS): o
          // áudio nativo consome direto via range requests, sem blob local.
          this.current_audio_url = null;
          audio.src = source;
        }
        audio.loop = false;
        audio.volume = this.volume;
        audio.playbackRate = this.active_context === "podcast" ? (Number(this.podcast_playback_rate) || 1.0) : 1.0;
        const runtime = normalization_runtime(this);
        runtime.native = { element: audio, source, start_position: start_seconds, pending_play: should_play };
        audio.onerror = () => {
          if (typeof source !== "string" || this.native_audio_instance !== audio) return;
          if (fallback_source && !fallback_attempted && audio.src !== fallback_source) {
            fallback_attempted = true;
            audio.crossOrigin = null;
            audio.removeAttribute("crossorigin");
            audio.src = fallback_source;
            if (should_play) {
              audio.play().then(() => { this.is_playing = true; }).catch(() => { this.is_playing = false; });
            }
            return;
          }
          this._recover_native_audio(audio);
          if (this.normalization_enabled) this._set_normalization_state({ status: "unavailable", detail: "Este áudio não permite análise avançada. Reprodução original mantida." });
        };
        this._refresh_normalization();

        const resume_position = Math.max(0, Number(start_seconds) || 0);
        audio.onloadedmetadata = () => {
          if (resume_position > 0 && Number.isFinite(audio.duration)) {
            audio.currentTime = Math.min(resume_position, Math.max(0, audio.duration - 0.25));
          }
        };

        audio.ontimeupdate = () => {
          if (Math.floor(audio.currentTime) % 5 === 0)
            this._update_media_session_position();
        };

        audio.onended = () => this.next({ completed: true });
        audio.onpause = () => record_player_event("audio:pause", { is_playing: this.is_playing, at_s: Math.round(audio.currentTime) });

        if (should_play) {
          await audio.play();
          this.is_playing = true;
        } else {
          this.is_playing = false;
        }
      } catch (e) {
        if (this.native_audio_instance !== audio) return;
        const retry_urls = [];
        if (typeof source === "string" && audio.crossOrigin) retry_urls.push(source);
        if (fallback_source && fallback_source !== source && !fallback_attempted) {
          fallback_attempted = true;
          retry_urls.push(fallback_source);
        }

        for (const candidate_url of retry_urls) {
          try {
            audio.crossOrigin = null;
            audio.removeAttribute("crossorigin");
            audio.src = candidate_url;
            if (should_play) {
              await audio.play();
              this.is_playing = true;
              return;
            }
          } catch (retryErr) {
            console.warn("Erro playback nativo (retry):", retryErr?.message || retryErr);
          }
        }
        console.error("Erro fatal nativo:", e);
        this.is_playing = false;
        try {
          useAppStore().showToast?.({ message: "Não foi possível reproduzir este áudio agora.", type: "error" });
        } catch { /* store opcional em testes */ }
      } finally {
        const descriptor = normalization_runtime(this).native;
        if (descriptor?.element === audio) descriptor.pending_play = false;
        this.is_loading = false;
      }
    },

    /**
     * `loadVideoById` não garante que o vídeo começou: com o app aberto por intent (Genos) o Chrome pode bloquear o
     * autoplay e o iframe fica parado (cued/unstarted/pausado) enquanto `is_playing` já é true. A interface então mostra
     * "tocando" sem som e o primeiro toque pausa de verdade. Confere o estado real, tenta `playVideo` de novo e, se
     * continuar parado, desfaz o estado otimista e registra que falta um toque (`youtube_failure.reason = "needs_tap"`).
     */
    _watch_youtube_start(youtube_id, delays = [2500, 3000]) {
      const epoch = this.local_play_epoch;
      const check = (attempt) => setTimeout(() => {
        if (this.local_play_epoch !== epoch || this.player_mode !== "youtube") return;
        if (this.current_music?.youtube_id !== youtube_id || !this.is_playing) return;
        const yt = this.yt_player_instance;
        const state = yt?.getPlayerState?.();
        // 1 tocando, 3 carregando, 0 terminou: nada a corrigir.
        if (state === 1 || state === 3 || state === 0) return;
        if (attempt < delays.length - 1) {
          record_player_event("youtube:start-retry", { state });
          try { yt?.playVideo?.(); } catch { /* iframe ainda carregando */ }
          check(attempt + 1);
          return;
        }
        record_player_event("youtube:start-stalled", { state });
        this.is_playing = false;
        this.is_loading = false;
        this.youtube_failure = { youtube_id, reason: "needs_tap", state };
        this._refresh_media_session(this.current_music, false, "tap");
      }, delays[attempt]);
      check(0);
    },

    /** Erro do iframe (101/150/153: incorporação bloqueada; 100: removido; 2/5: pedido ou HTML5 inválido). */
    handle_youtube_error(event) {
      const code = Number(event?.data) || 0;
      record_player_event("youtube:error", { code });
      this.is_playing = false;
      this.is_loading = false;
      this.youtube_failure = {
        youtube_id: this.current_music?.youtube_id || "",
        reason: [100, 101, 150, 153].includes(code) ? "unavailable" : "playback_failed",
        code,
      };
    },

    async _playYoutube(track, should_play = true, start_seconds = 0) {
      if (
        this.yt_player_instance &&
        typeof this.yt_player_instance.loadVideoById === "function"
      ) {
        this.pending_youtube_play = null;
        this.is_loading = true;
        this._refresh_normalization();

        if (should_play) {
          await this.yt_player_instance.loadVideoById({
            videoId: track.youtube_id,
            startSeconds: Math.max(0, Number(start_seconds) || 0),
          });
          this._apply_active_playback_rate();
          this.is_playing = true;
          this._activate_silent_anchor();
          this._watch_youtube_start(track.youtube_id);
        } else {
          await this.yt_player_instance.cueVideoById({
            videoId: track.youtube_id,
            startSeconds: Math.max(0, Number(start_seconds) || 0),
          });
          this._apply_active_playback_rate();
          this.is_playing = false;
        }

        this.is_loading = false;
        this._force_media_session_override(track);
      } else {
        if (should_play) {
          this.pending_youtube_play = { track, start_seconds };
          this.is_loading = true;
        }
      }
    },

    /* ==========================================================================
       SECTION 2: PLAYBACK CONTROL (CORE ACTIONS)
       ========================================================================== */

    async play_playlist_context(playlist, tracks, start_track = null) {
      this.current_playlist = playlist;
      const radio = useRadioStore();
      const online = useUtilsStore().connection.connected;
      let new_queue = radio.playlistWithSimilar(playlist?.local_id, tracks)
        .filter((track) => online || !track.is_suggested || radio.hasTrackAudio(track));
      this.played_history = [];

      if (this.is_shuffle) new_queue = this._shuffle_tracks(new_queue);

      if (start_track) {
        new_queue = new_queue.filter((t) => t.youtube_id !== start_track.youtube_id);
        new_queue.unshift(start_track);
      }

      this.queue = new_queue;

      if (this.queue.length > 0) {
        const first_track = this.queue.shift();
        await this.play_track(first_track, playlist, { preserve_queue: true });
      }
      this.syncState();
    },

    remove_from_queue(i) {
      this.queue.splice(i, 1);
      this.syncState();
    },

    async play_from_queue(index) {
      if (index < 0 || index >= this.queue.length) return;

      if (this.current_music) this.played_history.push(this.current_music);
      const [target_track] = this.queue.splice(index, 1);
      await this.play_track(target_track, this.current_playlist, { preserve_queue: true });
      this.syncState();
    },

    _are_same_tracks(first_track, second_track) {
      if (!first_track || !second_track) return false;

      return (
        (first_track.youtube_id && first_track.youtube_id === second_track.youtube_id) ||
        (first_track.id && first_track.id === second_track.id) ||
        (first_track.local_id && first_track.local_id === second_track.local_id)
      );
    },

    _shuffle_tracks(tracks) {
      const shuffled_tracks = [...tracks];
      for (let index = shuffled_tracks.length - 1; index > 0; index--) {
        const random_index = Math.floor(Math.random() * (index + 1));
        [shuffled_tracks[index], shuffled_tracks[random_index]] = [
          shuffled_tracks[random_index],
          shuffled_tracks[index],
        ];
      }
      return shuffled_tracks;
    },

    async play_track(track, playlist = null, { force_restart = false, preserve_radio_seed = false, preserve_queue = false } = {}) {
      this.local_play_epoch += 1;
      this.youtube_failure = null;
      this.pending_youtube_restore = null;
      this.pending_youtube_play = null;

      if (this.active_context === "podcast" && this.current_episode) {
        const current_ep_pos = this.get_current_time();
        this.podcast_playback_position = current_ep_pos;
        void this._persist_episode_progress(this.current_episode, current_ep_pos, { force: true });
      }

      const was_music = this.active_context === "music";
      this.active_context = "music";
      if (!preserve_radio_seed && playlist) this.radio_seed_track = null;

      const isSameTrack = was_music && this._are_same_tracks(track, this.current_music);

      if (isSameTrack && !force_restart) {
        this.toggle_play();
        return;
      }

      await this._finish_listening('skipped');

      if (playlist) {
        const current_pl_id = this.current_playlist?.local_id;
        const new_pl_id = playlist.local_id;

        if (!preserve_queue && (current_pl_id !== new_pl_id || this.queue.length === 0)) {
          this.current_playlist = playlist;
          if (!playlist.is_liked_playlist && playlist.local_id !== "liked") {
            const tracks = await radioRepository.getLocalTracks(playlist.local_id);
            if (tracks?.length) {
              const playlist_tracks = useRadioStore().playlistWithSimilar(new_pl_id, tracks);
              this.queue = this.is_shuffle ? this._shuffle_tracks(playlist_tracks) : playlist_tracks;
            }
          }
        } else {
          this.current_playlist = playlist;
        }
      }

      let resolved_playlist = playlist;

      if (!resolved_playlist) {
        const radioStore = useRadioStore();

        if (track.playlist_local_id) {
          resolved_playlist = radioStore.playlists.find(
            (p) => p.local_id === track.playlist_local_id
          );
        } else if (track.playlist_id) {
          resolved_playlist = radioStore.playlists.find(
            (p) => p.id === track.playlist_id
          );
        }
      }

      if (resolved_playlist) {
        this.current_playlist = resolved_playlist;
      } else if (!this.current_playlist) {
        this.current_playlist = null;
      }

      this.queue = this.queue.filter((t) => t.youtube_id !== track.youtube_id);

      if (this.current_audio_url) {
        URL.revokeObjectURL(this.current_audio_url);
        this.current_audio_url = null;
      }
      this._reset_native_player();

      let targetTrack = track;
      try {
        let freshTrack = null;

        if (track.local_id) {
          freshTrack = await radioRepository.getLocalTrack(track.local_id);
        }

        if (!freshTrack && track.id) {
          freshTrack = await radioRepository.getLocalTrackByServerId(track.id);
        }

        if (freshTrack) {
          targetTrack = freshTrack;
        }
      } catch (err) {
        console.warn("[PlayerStore] Aviso: Falha ao hidratar metadados da track:", err);
      }

      if (!targetTrack.youtube_id && targetTrack.source !== "upload" && targetTrack.title) {
        this.is_loading = true;
        const resolved = await useDiscoveryStore().resolveTrack(targetTrack);
        if (resolved?.youtube_id) {
          targetTrack = resolved;
        } else {
          this.is_loading = false;
          this.is_playing = false;
          try {
            useAppStore().showToast?.({ message: "Não foi possível localizar o áudio desta faixa agora.", type: "error" });
          } catch { /* store opcional */ }
          return;
        }
      }

      const { audio_blob: _audio_blob, ...cleanTrack } = targetTrack;
      this.current_music = cleanTrack;
      this.playback_position = 0;
      this.last_playback_position_sync_at = 0;

      this.is_loading = true;
      this.is_playing = false;

      this._refresh_media_session(targetTrack, false, "unknown");

      let finalAudioBlob = targetTrack.audio_blob;

      if (!finalAudioBlob) {
        try {
          if (targetTrack.local_id) {
            finalAudioBlob = await radioRepository.getTrackBlob(targetTrack.local_id);
          }

          if (!finalAudioBlob && targetTrack.youtube_id) {
            finalAudioBlob = await radioRepository.getGlobalAudioBlob(
              targetTrack.youtube_id
            );
            if (!finalAudioBlob) {
              finalAudioBlob = await radioRepository.getGlobalVideoBlob(
                targetTrack.youtube_id
              );
            }
          }
        } catch (e) {
          console.warn("[PlayerStore] Blob não encontrado:", e);
        }
      }

      if (finalAudioBlob) {
        console.log("[Player] Modo: Offline (Nativo) - Recurso validado.");
        this.player_mode = "native";

        if (this.yt_player_instance?.pauseVideo) this.yt_player_instance.pauseVideo();

        await this._handle_native_playback(targetTrack, finalAudioBlob, true);
      } else if (targetTrack.source === "upload" && targetTrack.storage_key) {
        console.log("[Player] Modo: Nativo (streaming do arquivo enviado).");
        this.player_mode = "native";

        if (this.yt_player_instance?.pauseVideo) this.yt_player_instance.pauseVideo();

        await this._handle_native_playback(targetTrack, targetTrack.storage_key, true);
      } else if (targetTrack.youtube_id) {
        const utilsStore = useUtilsStore();

        if (!utilsStore.connection.connected) {
          console.warn("Sem internet e sem arquivo local. Pulando...");
          this.is_loading = false;
          this.next();
          return;
        }
        console.log("[Player] Modo: YouTube");
        this.player_mode = "youtube";

        await this._activate_silent_anchor();
        await this._playYoutube(targetTrack, true);
      } else {
        this.next();
        return;
      }

      this._refresh_media_session(targetTrack, true);
      this.syncState();
    },

    async _persist_episode_progress(episode, position_seconds, { status = null, force = false } = {}) {
      if (!episode?.id) return;
      const now = Date.now();
      if (!force && now - this.last_episode_progress_sync_at < 10000) return;
      this.last_episode_progress_sync_at = now;
      const duration = Number(episode.duration_seconds) || this.get_duration() || 0;
      const clamped = Math.max(0, Number(position_seconds) || 0);
      const next_status = status || (duration > 0 && clamped / duration >= 0.95 ? "completed" : "in_progress");
      try {
        await usePodcastsStore().saveEpisodeProgress(episode, {
          position_seconds: next_status === "completed" ? 0 : clamped,
          duration_seconds: Math.round(duration),
          status: next_status,
        });
      } catch (err) {
        console.warn("[PlayerStore] Falha ao salvar progresso do episódio:", err?.message || err);
      }
    },

    async play_episode(episode, { queue = null, start_seconds = null, force_restart = false, show_rate = null } = {}) {
      if (!episode) return;
      this.local_play_epoch += 1;
      this.youtube_failure = null;
      this.pending_youtube_restore = null;
      this.pending_youtube_play = null;

      if (this.active_context === "music" && this.current_music) {
        this.music_playback_position = this.get_current_time();
        this.playback_position = this.music_playback_position;
        await this._finish_listening("skipped");
      } else if (this.active_context === "podcast" && this.current_episode && this.current_episode.id !== episode.id) {
        const prev_pos = this.get_current_time();
        this.podcast_playback_position = prev_pos;
        void this._persist_episode_progress(this.current_episode, prev_pos, { force: true });
      }

      const was_podcast = this.active_context === "podcast";
      const is_same = was_podcast && this.current_episode?.id && this.current_episode.id === episode.id;
      this.active_context = "podcast";

      if (is_same && !force_restart) {
        this.toggle_play();
        return;
      }

      if (Array.isArray(queue)) {
        this.podcast_queue = queue.filter((ep) => ep && ep.id !== episode.id);
      } else {
        this.podcast_queue = this.podcast_queue.filter((ep) => ep && ep.id !== episode.id);
      }

      if (this.current_audio_url) {
        URL.revokeObjectURL(this.current_audio_url);
        this.current_audio_url = null;
      }
      this._reset_native_player();

      const podcastsStore = usePodcastsStore();
      const saved_progress = podcastsStore.progressFor(episode.id);
      let resume_pos = start_seconds != null
        ? Math.max(0, Number(start_seconds) || 0)
        : (saved_progress?.status !== "completed" ? Math.max(0, Number(saved_progress?.position_seconds) || 0) : 0);

      if (force_restart && start_seconds == null) resume_pos = 0;

      if (show_rate && Number.isFinite(Number(show_rate))) {
        this.podcast_playback_rate = Math.min(2.5, Math.max(0.5, Number(show_rate)));
      }

      this.current_episode = { ...episode, kind: "episode" };
      this.podcast_playback_position = resume_pos;
      this.playback_position = resume_pos;
      this.last_episode_progress_sync_at = 0;
      this.is_loading = true;
      this.is_playing = false;

      this._refresh_media_session(this.current_episode, false, "unknown");

      const is_youtube = episode.source_type === "youtube" && !!episode.youtube_id;
      let offline_blob = null;
      try {
        if (is_youtube) {
          offline_blob = await radioRepository.getGlobalAudioBlob(episode.youtube_id)
            || await radioRepository.getGlobalVideoBlob(episode.youtube_id);
        } else {
          offline_blob = await radioPodcastRepository.getPodcastAudioBlob(episode.id);
        }
      } catch (err) {
        console.warn("[PlayerStore] Falha ao checar cache offline de episódio:", err);
      }

      const resolvedStreamUrl = resolveEpisodeMediaUrl(episode);
      if (offline_blob) {
        this.player_mode = "native";
        if (this.yt_player_instance?.pauseVideo) this.yt_player_instance.pauseVideo();
        await this._handle_native_playback(this.current_episode, offline_blob, true, resume_pos);
      } else if (!is_youtube && resolvedStreamUrl) {
        const utilsStore = useUtilsStore();
        if (!utilsStore.connection.connected) {
          this.is_loading = false;
          this.is_playing = false;
          try {
            useAppStore().showToast?.({ message: "Sem internet e este episódio não está baixado offline.", type: "warning" });
          } catch { /* noop */ }
          return;
        }
        this.player_mode = "native";
        if (this.yt_player_instance?.pauseVideo) this.yt_player_instance.pauseVideo();
        const directFallback = episode.audio_url && episode.audio_url !== resolvedStreamUrl ? episode.audio_url : null;
        await this._handle_native_playback(this.current_episode, resolvedStreamUrl, true, resume_pos, {
          fallback_source: directFallback,
        });
      } else if (is_youtube) {
        const utilsStore = useUtilsStore();
        if (!utilsStore.connection.connected) {
          this.is_loading = false;
          this.is_playing = false;
          try {
            useAppStore().showToast?.({ message: "Sem internet e este episódio não está baixado offline.", type: "warning" });
          } catch { /* noop */ }
          return;
        }
        this.player_mode = "youtube";
        await this._activate_silent_anchor();
        await this._playYoutube(this.current_episode, true, resume_pos);
      } else {
        this.is_loading = false;
        this.is_playing = false;
        try {
          useAppStore().showToast?.({ message: "Este episódio não possui fonte de áudio reproduzível.", type: "warning" });
        } catch { /* noop */ }
        return;
      }

      this._apply_active_playback_rate();
      this._refresh_media_session(this.current_episode, this.is_playing);
      void this._persist_episode_progress(this.current_episode, resume_pos, { status: "in_progress", force: true });
      this.syncState();
    },

    async switch_context(target_context, { auto_play = false } = {}) {
      if (!["music", "podcast"].includes(target_context)) return;
      if (this.active_context === target_context) {
        if (auto_play && !this.is_playing && this.active_media) await this.toggle_play();
        return;
      }

      const current_time = this.get_current_time();
      if (this.active_context === "podcast" && this.current_episode) {
        this.podcast_playback_position = current_time;
        void this._persist_episode_progress(this.current_episode, current_time, { force: true });
      } else if (this.active_context === "music" && this.current_music) {
        this.music_playback_position = current_time;
      }

      if (this.is_playing) {
        if (this.player_mode === "native") this.native_audio_instance?.pause();
        if (this.player_mode === "youtube") this.yt_player_instance?.pauseVideo?.();
        this.is_playing = false;
      }

      this.active_context = target_context;
      this.playback_position = target_context === "podcast"
        ? (Number(this.podcast_playback_position) || 0)
        : (Number(this.music_playback_position) || 0);

      if (target_context === "podcast" && this.current_episode) {
        if (auto_play) {
          await this.play_episode(this.current_episode, { start_seconds: this.podcast_playback_position, force_restart: true });
        } else {
          this._refresh_media_session(this.current_episode, false);
          this.syncState();
        }
      } else if (target_context === "music" && this.current_music) {
        if (auto_play) {
          const resume_at = this.music_playback_position;
          await this.play_track(this.current_music, this.current_playlist, { force_restart: true });
          if (resume_at > 1) this.seek_to(resume_at);
        } else {
          this._refresh_media_session(this.current_music, false);
          this.syncState();
        }
      } else {
        this.syncState();
      }
    },

    set_playback_rate(rate) {
      const clamped = Math.round(Math.min(2.5, Math.max(0.5, Number(rate) || 1.0)) * 100) / 100;
      this.podcast_playback_rate = clamped;
      this._apply_active_playback_rate();
      this._update_media_session_position();
      this.syncState();
    },

    skip_relative(delta_seconds) {
      const duration = this.get_duration();
      const current = this.get_current_time();
      const target = Math.max(0, duration > 0 ? Math.min(duration, current + Number(delta_seconds || 0)) : current + Number(delta_seconds || 0));
      this.seek_to(target);
    },

    set_sleep_timer(modeOrMinutes) {
      const existing = sleep_timer_handles.get(this.$state);
      if (existing) {
        clearTimeout(existing);
        sleep_timer_handles.delete(this.$state);
      }

      if (!modeOrMinutes) {
        this.sleep_timer_mode = null;
        this.sleep_timer_ends_at = null;
        return;
      }

      if (modeOrMinutes === "end_of_episode") {
        this.sleep_timer_mode = "end_of_episode";
        this.sleep_timer_ends_at = null;
        return;
      }

      const minutes = Math.max(1, Number(modeOrMinutes) || 0);
      if (!minutes) {
        this.sleep_timer_mode = null;
        this.sleep_timer_ends_at = null;
        return;
      }

      const ms = minutes * 60 * 1000;
      this.sleep_timer_mode = "minutes";
      this.sleep_timer_ends_at = Date.now() + ms;
      const handle = setTimeout(() => {
        sleep_timer_handles.delete(this.$state);
        this.sleep_timer_mode = null;
        this.sleep_timer_ends_at = null;
        if (this.is_playing) void this.toggle_play();
      }, ms);
      sleep_timer_handles.set(this.$state, handle);
    },

    add_to_podcast_queue(episode, { front = false } = {}) {
      if (!episode?.id) return;
      const clean = { ...episode, kind: "episode" };
      this.podcast_queue = this.podcast_queue.filter((ep) => ep.id !== clean.id);
      if (front) this.podcast_queue.unshift(clean);
      else this.podcast_queue.push(clean);
      this.syncState();
    },

    remove_from_podcast_queue(index) {
      this.podcast_queue.splice(index, 1);
      this.syncState();
    },

    set_podcast_queue(episodes) {
      this.podcast_queue = Array.isArray(episodes) ? episodes.map((ep) => ({ ...ep, kind: "episode" })) : [];
      this.syncState();
    },

    async play_from_podcast_queue(index) {
      if (index < 0 || index >= this.podcast_queue.length) return;
      if (this.current_episode) this.podcast_played_history.push(this.current_episode);
      const [target] = this.podcast_queue.splice(index, 1);
      await this.play_episode(target);
      this.syncState();
    },

    set_autoplay_music_radio(enabled) {
      this.autoplay_music_radio = !!enabled;
      if (!this.autoplay_music_radio) this.radio_seed_track = null;
      this.syncState();
    },

    async toggle_music_radio({ seed_track = null } = {}) {
      const next = !this.autoplay_music_radio;
      this.set_autoplay_music_radio(next);

      try {
        useAppStore().showToast?.({
          message: next
            ? "Rádio Infinita ativada — músicas parecidas continuarão tocando ao fim da fila."
            : "Rádio Infinita desativada.",
          type: "info",
        });
      } catch { /* store opcional */ }

      if (next && this.active_context === "music" && this.queue.length === 0) {
        const seed = seed_track || this.current_music;
        if (seed?.youtube_id && !String(seed.youtube_id).startsWith("upload:")) {
          try {
            const related = await useDiscoveryStore().fetchRadioUpNext(seed.youtube_id, { limit: 15 });
            if (related?.length) {
              const seen = new Set([seed.youtube_id]);
              this.queue = related.filter((item) => item?.youtube_id && !seen.has(item.youtube_id));
              this.radio_seed_track = seed;
              this.syncState();
            }
          } catch { /* preenchimento silencioso opcional */ }
        }
      }
      return next;
    },

    set_autoplay_podcast_inbox(enabled) {
      this.autoplay_podcast_inbox = !!enabled;
      this.syncState();
    },

    async start_music_radio(seed_track = null) {
      let seed = seed_track || this.current_music;
      if (!seed || String(seed.youtube_id || "").startsWith("upload:")) return [];
      const discovery = useDiscoveryStore();
      if (!seed.youtube_id && seed.title) {
        seed = await discovery.resolveTrack(seed);
      }
      if (!seed?.youtube_id) {
        try {
          useAppStore().showToast?.({ message: "Não foi possível iniciar a rádio a partir desta faixa.", type: "error" });
        } catch { /* noop */ }
        return [];
      }
      const related = await discovery.fetchRadioUpNext(seed.youtube_id, { limit: 20 });
      if (!related?.length) {
        try {
          useAppStore().showToast?.({ message: "Não encontramos faixas relacionadas agora.", type: "info" });
        } catch { /* noop */ }
        return [];
      }
      this.autoplay_music_radio = true;

      this.radio_seed_track = seed;
      this.current_playlist = null;
      const seen = new Set([seed.youtube_id]);
      const fresh_queue = related
        .filter((item) => {
          if (!item?.youtube_id || seen.has(item.youtube_id)) return false;
          seen.add(item.youtube_id);
          return true;
        })
        .map((item) => ({ ...item, is_suggested: true }));

      this.queue = fresh_queue;
      if (!this.current_music || this.current_music.youtube_id !== seed.youtube_id || this.active_context !== "music") {
        await this.play_track(seed, null, { force_restart: true, preserve_radio_seed: true });
      } else if (!this.is_playing) {
        await this.toggle_play();
      }
      this.syncState();
      return fresh_queue;
    },

    setCurrentPlaylist(playlist) {
      this.current_playlist = playlist;
    },

    async toggle_play() {
      const media = this.active_media;
      if (!media) return;
      if (this.normalization_enabled || this.audio_settings.enabled) this._get_normalizer().warmup();

      this.update_playback_position(this.get_current_time(), { force_sync: true });

      this.$patch((state) => {
        state.is_playing = !state.is_playing;
      });

      const should_play = this.is_playing;
      if (!should_play) {
        record_player_event("toggle_play:pause", { mode: this.player_mode });
        if (this.active_context === "music") void this._listening_event("pause");
        if (this.active_context === "podcast" && this.current_episode) {
          void this._persist_episode_progress(this.current_episode, this.get_current_time(), { force: true });
        }
      }

      if (should_play && this.active_context === "music" && this.player_mode === "youtube" && this.current_music) {
        try {
          const blob = await radioRepository.getTrackBlob(this.current_music.local_id);

          if (blob) {
            console.debug(
              "[PlayerStore] Upgrade para modo Offline detectado no toggle_play."
            );

            if (this.yt_player_instance?.pauseVideo) {
              this.yt_player_instance.pauseVideo();
            }

            this.player_mode = "native";
            await this._handle_native_playback(this.current_music, blob, true);

            this._refresh_media_session(this.current_music, true);
            this.syncState();
            return;
          }
        } catch (error) {
          console.warn("[PlayerStore] Falha na verificação JIT de blob:", error);
        }
      }

      this._refresh_media_session(media, should_play);
      this._ensure_audio_instance();

      if (this.player_mode === "native") {
        if (this.native_audio_instance.src) {
          this._apply_active_playback_rate();
          if (should_play) {
            this.native_audio_instance
              .play()
              .catch((e) => console.error("Erro playback nativo:", e));
          } else {
            this.native_audio_instance.pause();
          }
        } else if (should_play && this.active_context === "podcast" && this.current_episode) {
          await this.play_episode(this.current_episode, { start_seconds: this.podcast_playback_position, force_restart: true });
          return;
        }
      } else if (this.player_mode === "youtube") {
        if (this.yt_player_instance?.playVideo) {
          if (should_play) {
            this._apply_active_playback_rate();
            this.yt_player_instance.playVideo();
          } else {
            this.yt_player_instance.pauseVideo();
          }
        }

        if (should_play) {
          this._activate_silent_anchor();
        } else {
          this.native_audio_instance.pause();
        }
      } else if (should_play && this.active_context === "podcast" && this.current_episode) {
        await this.play_episode(this.current_episode, { start_seconds: this.podcast_playback_position, force_restart: true });
        return;
      } else if (should_play && this.active_context === "music" && this.current_music) {
        await this.play_track(this.current_music, this.current_playlist, { force_restart: true });
        return;
      }
      this._update_media_session_position();
    },

    async _rebuild_queue_from_current_playlist() {
      const playlist_id = this.current_playlist?.local_id;
      if (!playlist_id) return { force_restart: false };

      const tracks = await radioRepository.getLocalTracks(playlist_id);
      if (!tracks?.length || this.queue.length || this.current_playlist?.local_id !== playlist_id) {
        return { force_restart: false };
      }
      const playlist_tracks = useRadioStore().playlistWithSimilar(playlist_id, tracks);

      const current_track_index = playlist_tracks.findIndex((track) =>
        this._are_same_tracks(track, this.current_music)
      );

      if (current_track_index === -1) {
        this.queue = this.is_shuffle
          ? this._shuffle_tracks(playlist_tracks)
          : playlist_tracks;
        return { force_restart: false };
      }

      const current_track = playlist_tracks[current_track_index];
      let next_queue = playlist_tracks.filter(
        (_track, index) => index !== current_track_index
      );

      if (this.is_shuffle) next_queue = this._shuffle_tracks(next_queue);

      if (next_queue.length > 0) {
        this.queue = [...next_queue, current_track];
        return { force_restart: false };
      }

      this.queue = [current_track];
      return { force_restart: true };
    },

    async next({ completed = false } = {}) {
      if (completed && this.sleep_timer_mode === "end_of_episode") {
        this.set_sleep_timer(null);
        if (this.active_context === "podcast" && this.current_episode) {
          await this._persist_episode_progress(this.current_episode, 0, { status: "completed", force: true });
        } else {
          await this._finish_listening("completed");
        }
        this.is_playing = false;
        this.syncState();
        return;
      }

      if (this.active_context === "podcast") {
        if (this.current_episode) {
          if (completed) {
            await this._persist_episode_progress(this.current_episode, 0, { status: "completed", force: true });
          } else {
            await this._persist_episode_progress(this.current_episode, this.get_current_time(), { force: true });
          }
        }

        if (this.podcast_queue.length === 0 && this.autoplay_podcast_inbox) {
          const podcasts = usePodcastsStore();
          const candidate = podcasts.inbox.find((ep) => {
            if (!ep || ep.id === this.current_episode?.id) return false;
            const prog = podcasts.progressFor(ep.id);
            return prog?.status !== "completed" && prog?.status !== "archived";
          });
          if (candidate) this.podcast_queue.push({ ...candidate, kind: "episode" });
        }

        if (this.podcast_queue.length === 0) {
          this.is_playing = false;
          this.syncState();
          return;
        }

        if (this.current_episode) this.podcast_played_history.push(this.current_episode);
        const next_episode = this.podcast_queue.shift();
        await this.play_episode(next_episode);
        this.syncState();
        return;
      }

      await this._finish_listening(completed ? 'completed' : 'skipped');
      let force_restart = false;

      if (this.queue.length === 0) {
        try {
          ({ force_restart } = await this._rebuild_queue_from_current_playlist());
        } catch (error) {
          console.warn("[PlayerStore] Falha ao recriar a fila da playlist:", error);
        }
      }

      if (this.queue.length === 0 && this.autoplay_music_radio && this.current_music?.youtube_id && !String(this.current_music.youtube_id).startsWith("upload:")) {
        try {
          const discovery = useDiscoveryStore();
          const related = await discovery.fetchRadioUpNext(this.current_music.youtube_id, { limit: 15 });
          const played_ids = new Set([
            this.current_music.youtube_id,
            ...this.played_history.slice(-20).map((t) => t?.youtube_id).filter(Boolean),
          ]);
          const candidates = (related || []).filter((t) => t?.youtube_id && !played_ids.has(t.youtube_id));
          if (candidates.length) {
            this.queue = candidates;
            this.radio_seed_track = this.radio_seed_track || this.current_music;
          }
        } catch (error) {
          console.warn("[PlayerStore] Falha ao buscar Rádio Infinita:", error);
        }
      }

      if (this.queue.length === 0) {
        this.is_playing = false;
        this.syncState();
        return;
      }

      if (this.current_music) this.played_history.push(this.current_music);
      const next_track = this.queue.shift();
      await this.play_track(next_track, this.current_playlist, {
        force_restart,
        preserve_radio_seed: true,
        preserve_queue: true,
      });
      this.syncState();
    },

    prev() {
      if (this.active_context === "podcast") {
        if (this.get_current_time() > 10) {
          this.seek_to(0);
          return;
        }
        if (this.podcast_played_history.length === 0) return;
        if (this.current_episode) this.podcast_queue.unshift(this.current_episode);
        const prev_ep = this.podcast_played_history.pop();
        void this.play_episode(prev_ep);
        this.syncState();
        return;
      }

      if (this.played_history.length === 0) return;
      if (this.current_music) this.queue.unshift(this.current_music);
      const prev_track = this.played_history.pop();
      this.play_track(prev_track, this.current_playlist);
      this.syncState();
    },

    seek_to(seconds) {
      const position = Math.max(0, Number(seconds) || 0);
      void this._listening_event('seek', position);
      if (this.player_mode === "native") {
        this.native_audio_instance.currentTime = position;
      } else if (this.player_mode === "youtube" && this.yt_player_instance) {
        this.yt_player_instance.seekTo(position, true);
      }
      this.update_playback_position(position, { force_sync: true });
      this._update_media_session_position();
    },

    /* ==========================================================================
       SECTION 3: GETTERS, SETTERS & QUEUE
       ========================================================================== */

    get_current_time() {
      if (this.player_mode === "native")
        return this.native_audio_instance.currentTime || 0;
      if (this.player_mode === "youtube" && this.yt_player_instance?.getCurrentTime)
        return this.yt_player_instance.getCurrentTime() || 0;
      return 0;
    },

    get_duration() {
      const media = this.active_media;
      if (media?.duration_seconds)
        return media.duration_seconds;
      if (this.player_mode === "native") return this.native_audio_instance.duration || 0;
      if (this.player_mode === "youtube")
        return this.yt_player_instance?.getDuration() || 0;
      return 0;
    },

    _get_local_volume_storage_key() {
      const user_id = useAuthStore().user?.id;
      return user_id ? `${PLAYER_VOLUME_STORAGE_PREFIX}:${user_id}` : null;
    },

    restore_local_volume() {
      const storage_key = this._get_local_volume_storage_key();
      if (!storage_key) return;

      try {
        const saved_volume = localStorage.getItem(storage_key);
        this.set_volume(
          saved_volume === null ? DEFAULT_PLAYER_VOLUME : saved_volume,
          { persist: false },
        );
      } catch (error) {
        console.warn("[PlayerStore] Falha ao restaurar o volume local:", error);
      }
    },

    _persist_local_volume() {
      const storage_key = this._get_local_volume_storage_key();
      if (!storage_key) return;

      try {
        localStorage.setItem(storage_key, String(this.volume));
      } catch (error) {
        console.warn("[PlayerStore] Falha ao persistir o volume local:", error);
      }
    },

    set_volume(val, { persist = true } = {}) {
      let normalized_volume = Number(val);
      if (!Number.isFinite(normalized_volume)) return;
      if (normalized_volume > 1) normalized_volume /= 100;

      // Fecha o trecho com a audibilidade antiga e abre o seguinte com a nova.
      void this.listening_checkpoint();
      this.volume = Math.min(Math.max(normalized_volume, 0), 1);
      if (this.native_audio_instance) this.native_audio_instance.volume = this.volume;
      this._apply_youtube_volume();
      normalization_runtime(this).normalizer?.update_activity();
      if (persist) this._persist_local_volume();
      void this.listening_checkpoint();
    },

    set_video_modal_active(active) {
      void this.listening_checkpoint();
      const runtime = normalization_runtime(this);
      runtime.handoff_profile = runtime.normalizer?.active?.profile || null;
      this.is_video_active = !!active;
      if (this.native_audio_instance) {
        this.native_audio_instance.muted = !!active;
      }
      if (this.yt_player_instance) {
        if (active && this.yt_player_instance.mute) {
          this.yt_player_instance.mute();
        } else if (!active && this.yt_player_instance.unMute) {
          this.yt_player_instance.unMute();
          if (this.yt_player_instance.setVolume) {
            this._apply_youtube_volume();
          }
        }
      }
      this._refresh_normalization();
      void this.listening_checkpoint();
    },

    register_yt_instance(player) {
      this.yt_player_instance = markRaw(player);
      this._apply_youtube_volume();
      if (this.normalization_enabled && this.player_mode === "youtube") this._refresh_normalization();
    },

    add_to_queue(track) {
      this.queue.unshift(track);
      this.syncState();
    },

    add_playlist_suggestions(playlist_id, playlist_tracks) {
      if (
        this.active_context !== "music" ||
        this.current_playlist?.local_id !== playlist_id ||
        (!this.current_music && this.queue.length === 0)
      ) return;

      const queue = [...this.queue];
      const queued_ids = new Set(queue.map((track) => track.youtube_id));
      const seen = new Set([...queued_ids, this.current_music?.youtube_id]);
      const suggestions = playlist_tracks.filter((track) => {
        if (track.suggested_for_playlist_id !== playlist_id || seen.has(track.youtube_id)) return false;
        seen.add(track.youtube_id);
        return true;
      });
      if (!suggestions.length) return;

      if (this.is_shuffle) {
        for (const track of suggestions) {
          queue.splice(Math.floor(Math.random() * (queue.length + 1)), 0, track);
        }
        this.set_queue(queue);
        return;
      }

      const new_ids = new Set(suggestions.map((track) => track.youtube_id));
      const before_track = new Map();
      let next_id;
      for (let index = playlist_tracks.length - 1; index >= 0; index -= 1) {
        const track = playlist_tracks[index];
        const id = track.youtube_id;
        if (new_ids.has(id)) {
          if (!before_track.has(next_id)) before_track.set(next_id, []);
          before_track.get(next_id).push(track);
        } else if (queued_ids.has(id)) {
          next_id = id;
        }
      }

      const merged = [];
      for (const track of queue) {
        const before = before_track.get(track.youtube_id);
        if (before) {
          merged.push(...before.reverse());
          before_track.delete(track.youtube_id);
        }
        merged.push(track);
      }
      merged.push(...(before_track.get(undefined) || []).reverse());
      this.set_queue(merged);
    },

    update_playlist_suggestions(playlist_id, youtube_id = null, replacement = null) {
      const matches = (track) =>
        track?.suggested_for_playlist_id === playlist_id &&
        (youtube_id === null || track.youtube_id === youtube_id);
      const updates_queue = this.queue.some(matches);
      if (updates_queue) {
        this.queue = replacement
          ? this.queue.map((track) => matches(track) ? replacement : track)
          : this.queue.filter((track) => !matches(track));
      }
      const updates_current = replacement && matches(this.current_music);
      if (updates_current) this.current_music = replacement;
      if (updates_queue || updates_current) this.syncState();
    },

    set_queue(q) {
      this.queue = [...q];
      this.syncState();
    },

    toggle_shuffle() {
      this.is_shuffle = !this.is_shuffle;
      this.syncState();
    },

    setActiveApp(appName) {
      this.active_app = appName;
      this.syncState();
    },

    setActiveAppTab(tabKey, tabId) {
      if (!tabKey || !tabId || this.active_app_tabs?.[tabKey] === tabId) return;
      this.active_app_tabs = { ...this.active_app_tabs, [tabKey]: tabId };
    },

    set_mobile_tab(t) {
      this.mobile_tab = t;
    },

    update_playback_position(seconds, { force_sync = false } = {}) {
      const position = Number(seconds);
      if (!Number.isFinite(position) || position < 0) return;

      const rounded = Math.round(position * 1000) / 1000;
      this.playback_position = rounded;
      if (this.active_context === "podcast") {
        this.podcast_playback_position = rounded;
        if (this.current_episode) {
          void this._persist_episode_progress(this.current_episode, rounded, { force: force_sync });
        }
      } else {
        this.music_playback_position = rounded;
      }

      const now = Date.now();
      if (
        this.is_initialized &&
        (force_sync || now - this.last_playback_position_sync_at >= 5000)
      ) {
        this.last_playback_position_sync_at = now;
        this.syncState();
      }
    },

    /* ==========================================================================
       SECTION 4: STATE MANAGEMENT & SYNC
       ========================================================================== */

    async restorePlayerConnection() {
      const play_epoch = this.local_play_epoch;
      // Um play desta aba durante a restauração (ex.: comando do Genos antes de o YouTube carregar) vence.
      const superseded = () => this.local_play_epoch !== play_epoch;
      if (this.pending_youtube_play && this.yt_player_instance?.loadVideoById) {
        const pending = this.pending_youtube_play;
        if (this.current_music?.youtube_id === pending.track.youtube_id) {
          await this._playYoutube(pending.track, true, pending.start_seconds);
          this.set_player_ready(true);
          return;
        }
        this.pending_youtube_play = null;
      }
      // Uma restauração tardia nunca deve voltar a faixa anterior após um play local desta aba.
      if (this.local_play_epoch > 0) {
        this.set_player_ready(true);
        return;
      }
      if (this.is_playing && this.player_mode === "native" && this.native_audio_instance && !this.native_audio_instance.paused) {
        this.set_player_ready(true);
        return;
      }
      this.set_player_ready(false);
      this._ensure_audio_instance();
      this.restore_local_volume();
      this.restore_local_normalization();
      this.restore_local_audio_settings();
      const resume_position = Math.max(0, Number(this.playback_position) || 0);
      let waiting_for_youtube_cue = false;

      if (this.current_music && this.player_mode === "youtube") {
        this._refresh_normalization();
        if (this.yt_player_instance?.cueVideoById) {
          this.pending_youtube_restore = {
            youtube_id: this.current_music.youtube_id,
            position: resume_position,
          };
          waiting_for_youtube_cue = true;
          await this.yt_player_instance.cueVideoById({
            videoId: this.current_music.youtube_id,
            startSeconds: 0,
          });
          if (superseded()) {
            this.pending_youtube_restore = null;
            this.is_loading = false;
            this.set_player_ready(true);
            return;
          }
        } else {
          this.is_loading = true;
          this.is_playing = false;
          return;
        }
      } else if (this.current_music && this.player_mode === "native") {
        try {
          const blob = await radioRepository.getTrackBlob(this.current_music.local_id);
          if (superseded()) {
            this.set_player_ready(true);
            return;
          }
          if (blob || this.current_music.storage_key) record_player_event("restore:native-reload");
          if (blob) {
            await this._handle_native_playback(
              this.current_music,
              blob,
              false,
              resume_position,
            );
          } else if (this.current_music.source === "upload" && this.current_music.storage_key) {
            // Ainda não cacheada neste dispositivo: retoma via streaming
            // direto do arquivo, igual ao que play_track já faz.
            await this._handle_native_playback(
              this.current_music,
              this.current_music.storage_key,
              false,
              resume_position,
            );
          }
        } catch (e) {
          console.warn("Falha ao restaurar nativo:", e);
        }
      }

      if (superseded()) {
        this.set_player_ready(true);
        return;
      }
      if (this.current_music) {
        this._refresh_media_session(this.current_music, false);
      }
      this.is_loading = waiting_for_youtube_cue && !!this.pending_youtube_restore;
      this.is_playing = false;

      if (!waiting_for_youtube_cue) this.set_player_ready(true);
    },

    handle_youtube_state_change(event) {
      // 2 pausou e 0 terminou: fecham o trecho e enviam; 1/3 só registram o ponto.
      void this.listening_checkpoint({ sync: event?.data === 2 || event?.data === 0 });
      if (event?.data !== 5 || !this.pending_youtube_restore) return;

      const pending_restore = this.pending_youtube_restore;
      if (this.current_music?.youtube_id !== pending_restore.youtube_id) {
        this.pending_youtube_restore = null;
        this.is_loading = false;
        this.set_player_ready(true);
        return;
      }

      if (this.yt_player_instance?.seekTo) {
        this.yt_player_instance.seekTo(pending_restore.position, true);
        this.yt_player_instance.pauseVideo?.();
      }

      this.playback_position = pending_restore.position;
      this.pending_youtube_restore = null;
      this.is_playing = false;
      this.is_loading = false;
      this.set_player_ready(true);
      this._update_media_session_position();
    },

    async pullPlayerState() {
      const isCurrent = captureSyncSession();
      const play_epoch = this.local_play_epoch;
      // Uma sincronização tardia também pode começar depois que o Genos já colocou uma faixa para tocar.
      const played_here = () => this.genos_command_pending || this.is_playing || this.local_play_epoch > 0 || this.local_play_epoch !== play_epoch;

      try {
        if (played_here()) return;
        this.restore_local_volume();
        const response = await api.get("/radio/preferences", { timeout: 15000 });
        if (!isCurrent() || played_here()) return;
        const prefs = response.data;

        if (prefs && Object.keys(prefs).length > 0) {
          if (prefs.is_shuffle !== undefined) this.is_shuffle = !!prefs.is_shuffle;
          if (["radio_flow", "kadem_nexo", "kadem_health", "kadem_agenda", "kadem_notes"].includes(prefs.active_app)) this.active_app = prefs.active_app;
          if (["music", "podcast"].includes(prefs.active_context)) this.active_context = prefs.active_context;
          if (Array.isArray(prefs.queue) && prefs.queue.every(track => track && typeof track === "object")) {
            // A fila compacta do servidor omite a origem das sugestões locais.
            const local_suggestions = new Map(this.queue
              .filter((track) => track.is_suggested)
              .map((track) => [track.youtube_id, track]));
            this.queue = prefs.queue.map((track) =>
              track.id && !track.is_suggested ? track : local_suggestions.get(track.youtube_id) ?? track);
          }
          if (Array.isArray(prefs.podcast_queue) && prefs.podcast_queue.every(ep => ep && typeof ep === "object")) this.podcast_queue = prefs.podcast_queue;
          if (prefs.podcast_playback_rate !== undefined && Number.isFinite(Number(prefs.podcast_playback_rate))) {
            this.podcast_playback_rate = Math.min(2.5, Math.max(0.5, Number(prefs.podcast_playback_rate)));
          }
          if (prefs.autoplay_music_radio !== undefined) this.autoplay_music_radio = !!prefs.autoplay_music_radio;
          if (prefs.autoplay_podcast_inbox !== undefined) this.autoplay_podcast_inbox = !!prefs.autoplay_podcast_inbox;
          if (prefs.playback_position !== undefined) {
            this.playback_position = Math.max(0, Number(prefs.playback_position) || 0);
            if (this.active_context === "music") this.music_playback_position = this.playback_position;
          }

          // Restaura episódio de podcast se houver
          if (prefs.podcast_current_episode_id) {
            const podcasts = usePodcastsStore();
            const ep = podcasts.inbox.find((item) => item.id === prefs.podcast_current_episode_id)
              || podcasts.in_progress.find((item) => item.id === prefs.podcast_current_episode_id)
              || this.podcast_queue.find((item) => item.id === prefs.podcast_current_episode_id)
              || null;
            if (ep) {
              this.current_episode = ep;
              const prog = podcasts.progressFor(ep.id);
              if (prog?.position_seconds) this.podcast_playback_position = Number(prog.position_seconds) || 0;
            }
          }

          // Restaura Playlist
          if (prefs.current_playlist_id) {
            let pl = await radioRepository.getLocalPlaylistByServerId(
              prefs.current_playlist_id
            );
            if (!pl)
              pl = await radioRepository.getLocalPlaylist(prefs.current_playlist_id);
            if (!isCurrent() || played_here()) return;
            if (pl) this.current_playlist = pl;
          }

          // Restaura Track e define modo
          if (prefs.current_track_id) {
            let track = await radioRepository.getLocalTrackByServerId(
              prefs.current_track_id
            );
            if (!track)
              track = await radioRepository.getLocalTrack(prefs.current_track_id);

            if (!track && this.queue.length > 0) {
              track = this.queue.find((t) => t.id === prefs.current_track_id);
            }

            if (!isCurrent() || played_here()) return;
            if (track) {
              this.current_music = track;
              this.queue = this.queue.filter((t) => t.youtube_id !== track.youtube_id);

              if (track.source === "upload") {
                // Música enviada não tem vídeo do YouTube pra cuear: o modo é
                // sempre nativo, com ou sem cache offline (com fallback pra
                // streaming direto do storage_key em restorePlayerConnection).
                this.player_mode = "native";
              } else {
                const hasBlob = await radioRepository.hasGlobalPlayableMedia(track.youtube_id);
                if (!isCurrent() || played_here()) return;
                this.player_mode = hasBlob ? "native" : "youtube";
              }
              this.is_playing = false;
            }
          }
        }
      } catch (error) {
        console.warn("[PlayerStore] Falha ao carregar preferências:", error.message);
      } finally {
        if (isCurrent()) this.is_initialized = true;
        if (isCurrent() && this.current_music && !this.is_playing && !played_here()) {
          await this.restorePlayerConnection();
        }
      }
    },

    syncState: debounce(async function () {
      if (!this.is_initialized) return;

      let plId = null;
      let trId = null;

      if (this.current_playlist) {
        plId = this.current_playlist.id || null;
        if (!plId && this.current_playlist.local_id) {
          const freshPl = await radioRepository.getLocalPlaylist(
            this.current_playlist.local_id
          );
          if (freshPl && freshPl.id) {
            plId = freshPl.id;
            this.current_playlist.id = freshPl.id;
          }
        }
      }

      if (this.current_music) {
        trId = this.current_music.id || null;
        if (!trId && this.current_music.local_id) {
          const freshTr = await radioRepository.getLocalTrack(
            this.current_music.local_id
          );
          if (freshTr && freshTr.id) {
            trId = freshTr.id;
            this.current_music.id = freshTr.id;
          }
        }
      }

      const sanitizedQueue = this.queue.map(({ audio_blob: _audio_blob, ...rest }) => rest);
      const sanitizedPodcastQueue = (this.podcast_queue || []).map(({ audio_blob: _audio_blob, ...rest }) => rest);

      const persistedEpisodeId = isPersistedEpisodeId(this.current_episode?.id)
        ? this.current_episode.id
        : null;

      const payload = {
        active_app: this.active_app,
        active_context: this.active_context,
        is_shuffle: this.is_shuffle,
        playback_position: this.active_context === "music" ? this.playback_position : this.music_playback_position,
        current_playlist_id: plId,
        current_track_id: trId,
        queue: sanitizedQueue,
        podcast_current_episode_id: persistedEpisodeId,
        podcast_queue: sanitizedPodcastQueue,
        podcast_playback_rate: this.podcast_playback_rate,
        autoplay_music_radio: this.autoplay_music_radio,
        autoplay_podcast_inbox: this.autoplay_podcast_inbox,
      };

      try {
        await api.put("/radio/preferences", payload);
      } catch (error) {
        console.error("[PlayerStore] Erro no sync:", error);
      }
    }, 2000),

    clearState() {
      this.set_sleep_timer(null);
      void this.stop_listening_tracking();
      this._reset_native_player();
      normalization_runtime(this).normalizer?.dispose();
      normalization_runtimes.delete(this.$state);
      try {
        if (this.yt_player_instance?.stopVideo) this.yt_player_instance.stopVideo();
      } catch (error) {
        console.warn("[PlayerStore] Falha ao parar player do YouTube (instância já destruída).", error);
      }
      this.played_history = [];
      this.podcast_played_history = [];
      this.is_initialized = false;
      this.is_player_ready = false;
      this.is_playing = false;
      localStorage.removeItem("player");
      localStorage.removeItem("player:playback_position");
      this.$reset();
      this.native_audio_instance = markRaw(new Audio());
      bind_listening_media(this, this.native_audio_instance);
    },
  },

  localPersist: {
    separate: ["playback_position"],
    pick: [
      "active_context",
      "current_music",
      "current_playlist",
      "viewed_playlist_id",
      "queue",
      "played_history",
      "current_episode",
      "podcast_queue",
      "podcast_played_history",
      "podcast_playback_position",
      "podcast_playback_rate",
      "music_playback_position",
      "autoplay_music_radio",
      "autoplay_podcast_inbox",
      "playback_position",
      "is_shuffle",
      "active_app",
      "active_app_tabs",
      "mobile_tab",
    ],
    serializer: {
      serialize: (state) =>
        JSON.stringify(state, (key, value) => {
          if (key === "audio_blob") return undefined;
          return value;
        }),
      deserialize: (value) => JSON.parse(value),
    },
    afterHydrate: (ctx) => {
      if (!["music", "podcast"].includes(ctx.store.active_context)) ctx.store.active_context = "music";
      ctx.store.queue = Array.isArray(ctx.store.queue) ? ctx.store.queue.filter(track => track && typeof track === 'object' && !Array.isArray(track)) : [];
      ctx.store.played_history = Array.isArray(ctx.store.played_history) ? ctx.store.played_history.filter(track => track && typeof track === 'object' && !Array.isArray(track)) : [];
      ctx.store.podcast_queue = Array.isArray(ctx.store.podcast_queue) ? ctx.store.podcast_queue.filter(ep => ep && typeof ep === 'object' && !Array.isArray(ep)) : [];
      ctx.store.podcast_played_history = Array.isArray(ctx.store.podcast_played_history) ? ctx.store.podcast_played_history.filter(ep => ep && typeof ep === 'object' && !Array.isArray(ep)) : [];
      ctx.store.podcast_playback_rate = Math.min(2.5, Math.max(0.5, Number(ctx.store.podcast_playback_rate) || 1.0));
      if (![null, 'radio_flow', 'kadem_nexo', 'kadem_health', 'kadem_agenda', 'kadem_notes'].includes(ctx.store.active_app)) ctx.store.active_app = null;
      if (!ctx.store.active_app_tabs || typeof ctx.store.active_app_tabs !== 'object' || Array.isArray(ctx.store.active_app_tabs)) ctx.store.active_app_tabs = {};
      ctx.store.is_playing = false;
      ctx.store.is_loading = false;
      ctx.store.current_audio_url = null;
      ctx.store.sleep_timer_mode = null;
      ctx.store.sleep_timer_ends_at = null;

      ctx.store.volume = DEFAULT_PLAYER_VOLUME;

      if (
        !ctx.store.native_audio_instance ||
        typeof ctx.store.native_audio_instance.play !== "function"
      ) {
        ctx.store.native_audio_instance = markRaw(new Audio());
      }
      if (ctx.store.native_audio_instance) {
        bind_listening_media(ctx.store, ctx.store.native_audio_instance);
        ctx.store.native_audio_instance.volume = ctx.store.volume;
      }
    },
  },
});
