import { defineStore } from "pinia";
import { api } from "../plugins/api";
import { syncService } from "../services/syncService";
import { radioRepository, syncQueueRepository } from "../services/localData";
import { usePlayerStore } from "./player";
import { apiServices } from "../plugins/apiServices";
import { useAuthStore } from "@/stores/auth";
import { useRadioInsightsStore } from './radioInsights';
import { useDiscoveryStore } from './discovery';
import { useUtilsStore } from "@/stores/utils";
import { db } from "../db";
import { captureSyncSession, normalizeSyncTimestamp, readSyncTimestamp, writeSyncTimestamp, requireSyncArray } from "../utils/syncState";
import { downloadMediaProgressively } from "../utils/media_download";

const runningDownloads = new Map();
const SUGGESTION_REQUEST_TIMEOUT_MS = 22000;
let isPageUnloading = false;

if (typeof window !== "undefined") {
  const markUnloading = () => {
    isPageUnloading = true;
  };
  window.addEventListener("beforeunload", markUnloading);
  window.addEventListener("pagehide", markUnloading);
}

function buildDownloadKey(track, media) {
  return `${media}:${track.youtube_id || track.local_id}`;
}

function playlistSimilarKey(playlist_id) {
  const user_id = useAuthStore().user?.id;
  if (user_id == null || playlist_id == null) return null;
  return `kadem_radio_similar:${JSON.stringify([user_id, playlist_id])}`;
}

export const useRadioStore = defineStore("radio", {
  state: () => ({
    playlists: [],
    playlist_similar: {},
    lastSyncTimestamp: readSyncTimestamp("kadem_radio_last_sync"),
    loading: false,
    active_downloads: {},
    active_download_types: {},
    offline_synced_ids: {},
    downloaded_youtube_ids: {},
    downloaded_video_youtube_ids: {},
    active_lyrics_downloads: {},
    downloaded_lyrics_map: {},
    lyrics_status_by_video_id: {},
    active_uploads: {},
    upload_usage_bytes: 0,
    upload_quota_bytes: 0,
  }),

  getters: {
    playlistSimilar: (state) => (playlist_id) => {
      const key = playlistSimilarKey(playlist_id);
      if (!key) return null;
      if (Object.hasOwn(state.playlist_similar, key)) return state.playlist_similar[key];
      try {
        const saved = JSON.parse(localStorage.getItem(key));
        if (typeof saved?.enabled === "boolean" && Array.isArray(saved.tracks)) return saved;
      } catch { /* Preferência indisponível neste navegador. */ }
      return null;
    },
    isTrackOffline: (state) => (track) => {
      if (!track) return false;

      if (track.youtube_id && state.downloaded_youtube_ids[track.youtube_id]) {
        return true;
      }

      if (track.audio_blob) {
        return true;
      }

      return !!track.is_offline;
    },
    hasTrackAudio: (state) => (track) => {
      if (!track) return false;
      return !!(
        track.youtube_id &&
        (state.downloaded_youtube_ids[track.youtube_id] || state.downloaded_video_youtube_ids[track.youtube_id])
      ) || !!track.audio_blob || !!track.is_offline;
    },
    hasTrackVideo: (state) => (track) => {
      if (!track) return false;
      return !!(track.youtube_id && state.downloaded_video_youtube_ids[track.youtube_id]) || !!track.is_video_offline;
    },
    isLyricDownloading: (state) => (video_id) => {
      return !!state.active_lyrics_downloads[video_id];
    },
    trackHasLyrics: (state) => (track) => {
      if (!track || !track.youtube_id) return false;
      const status = state.lyrics_status_by_video_id[track.youtube_id];
      if (status) return !!status.has_lyrics;
      if (state.downloaded_lyrics_map[track.youtube_id]) return true;
      return !!track.has_lyrics;
    },
    trackLyricsUnavailable: (state) => (track) => {
      if (!track || !track.youtube_id) return false;
      const status = state.lyrics_status_by_video_id[track.youtube_id];
      if (status) return !!status.lyrics_unavailable;
      return !!track.lyrics_unavailable;
    },
  },

  actions: {
    /* ==========================================================================
       SECTION 1: STATE MANAGEMENT & HELPERS
       ========================================================================== */

    getPlaylistByMusic(track) {
      if (!track.playlist_local_id) return null;
      return this.playlists.find((p) => p.local_id === track.playlist_local_id) || null;
    },

    async migrateOldOfflineTracks() {
      try {
        if (!db.tracks) return;
        const allTracks = await db.tracks.toArray();
        const oldTracks = allTracks.filter((t) => !!t.audio_blob);
        if (oldTracks.length > 0) {
          console.log(`[RadioStore] Migrando ${oldTracks.length} faixas antigas para o cache global.`);
          for (const track of oldTracks) {
            try {
              if (track.youtube_id && track.audio_blob) {
                await radioRepository.saveTrackAudio(track.local_id, track.youtube_id, track.audio_blob);
              }
            } catch (trackErr) {
              console.error(`[RadioStore] Erro ao migrar faixa ${track.title || track.local_id}:`, trackErr);
            }
          }
          console.log(`[RadioStore] Migração concluída com sucesso.`);
        }
      } catch (err) {
        console.error("[RadioStore] Erro geral na migração de faixas antigas:", err);
      }
    },

    async _loadFromDB() {
      const isCurrent = captureSyncSession();
      try {
        await this.migrateOldOfflineTracks();

        const playlists = await radioRepository.getLocalPlaylists();

        const [audioIds, videoIds] = await Promise.all([
          radioRepository.getAllDownloadedVideoIds(),
          radioRepository.getAllDownloadedVideoMediaIds(),
        ]);
        if (!isCurrent()) return;
        this.playlists = playlists;

        this.downloaded_youtube_ids = {};
        this.downloaded_video_youtube_ids = {};
        audioIds.forEach((id) => {
          this.downloaded_youtube_ids[id] = true;
        });
        videoIds.forEach((id) => {
          this.downloaded_youtube_ids[id] = true;
          this.downloaded_video_youtube_ids[id] = true;
        });

        console.log(`[RadioStore] Sistema Offline Inicializado: ${new Set([...audioIds, ...videoIds]).size} faixas disponíveis.`);
        await this.restorePendingDownloadsUI();
        void this.resumePendingDownloads();
      } catch (error) {
        console.error("[RadioStore] Falha ao carregar do Dexie:", error);
      }
    },

    async restorePendingDownloadsUI() {
      try {
        const pending = await radioRepository.getPendingMediaDownloads();
        for (const record of pending) {
          const media = record.media || "audio";
          const alreadyOffline = record.youtube_id && (
            media === "video"
              ? this.downloaded_video_youtube_ids[record.youtube_id]
              : this.downloaded_youtube_ids[record.youtube_id]
          );
          if (alreadyOffline) {
            await radioRepository.clearMediaDownload(record.key).catch(() => {});
            continue;
          }
          if (record.local_id !== undefined && record.local_id !== null) {
            this.active_downloads[record.local_id] = Number(record.progress) || 0;
            this.active_download_types[record.local_id] = media;
          }
        }
      } catch (error) {
        console.warn("[RadioStore] Falha ao restaurar downloads pendentes:", error);
      }
    },

    async resumePendingDownloads() {
      const authStore = useAuthStore();
      if (!authStore.getToken) return;

      try {
        const pending = await radioRepository.getPendingMediaDownloads();
        for (const record of pending) {
          if (runningDownloads.has(record.key) || !record.track) continue;
          void this.downloadTrack(record.track, {
            media: record.media || "audio",
            video_quality: record.video_quality || 480,
            resume: true,
          });
        }
      } catch (error) {
        console.warn("[RadioStore] Falha ao retomar downloads pendentes:", error);
      }
    },

    savePlaylistSimilar(playlist_id, preference) {
      const key = playlistSimilarKey(playlist_id);
      if (!key) return;
      this.playlist_similar[key] = preference;
      try {
        if (preference) localStorage.setItem(key, JSON.stringify(preference));
        else localStorage.removeItem(key);
      } catch { /* Mantém a preferência disponível durante a sessão. */ }
    },

    applyRemotePlaylistSimilar(playlist, preference) {
      const playlist_id = playlist.local_id;
      const normalized = {
        enabled: preference.enabled === true,
        tracks: preference.tracks.map((track) => ({
          ...track,
          local_id: `suggested_${track.youtube_id}`,
          is_suggested: true,
          suggested_for_playlist_id: playlist_id,
        })),
      };
      this.savePlaylistSimilar(playlist_id, normalized);
      return normalized;
    },

    async refreshPlaylistSimilar(playlist, tracks = null) {
      if (!playlist.id || !useUtilsStore().connection.connected) return;
      const isCurrent = captureSyncSession();
      const before = this.playlistSimilar(playlist.local_id);
      const path = `/radio/playlists/${playlist.id}/similar`;
      for (const dismiss of before?.pending_dismissed || []) {
        await api.put(path, { dismiss });
        if (!isCurrent()) return;
      }
      const { data } = typeof before?.pending_enabled === "boolean"
        ? await api.put(path, { enabled: before.pending_enabled })
        : await api.get(path);
      if (!isCurrent() || !Array.isArray(data?.tracks)) return;
      // Uma resposta iniciada antes de um clique não substitui a preferência alterada em seguida.
      if (JSON.stringify(this.playlistSimilar(playlist.local_id)) !== JSON.stringify(before)) return;
      const has_pending = typeof before?.pending_enabled === "boolean" || before?.pending_dismissed?.length;
      if (!has_pending && !data.enabled && !data.tracks.length && before) return;
      if (!has_pending && JSON.stringify(before?.tracks?.map((track) => track.youtube_id)) ===
          JSON.stringify(data.tracks.map((track) => track.youtube_id)) && before?.enabled === data.enabled) return;
      const preference = this.applyRemotePlaylistSimilar(playlist, data);
      const player = usePlayerStore();
      if (!preference.enabled) player.update_playlist_suggestions(playlist.local_id);
      else {
        const remote_ids = new Set(preference.tracks.map((track) => track.youtube_id));
        for (const track of before?.tracks || []) {
          if (!remote_ids.has(track.youtube_id)) player.update_playlist_suggestions(playlist.local_id, track.youtube_id);
        }
        if (tracks) player.add_playlist_suggestions(playlist.local_id, this.playlistWithSimilar(playlist.local_id, tracks));
      }
    },

    dismissPlaylistSimilar(playlist_id, youtube_id) {
      const preference = this.playlistSimilar(playlist_id);
      if (!preference) return;
      const playlist = this.playlists.find((item) => item.local_id === playlist_id);
      this.savePlaylistSimilar(playlist_id, {
        ...preference,
        tracks: preference.tracks.filter((item) => item.youtube_id !== youtube_id),
        ...(playlist?.id ? { pending_dismissed: [...new Set([...(preference.pending_dismissed || []), youtube_id])] } : {}),
      });
      if (playlist?.id && useUtilsStore().connection.connected) {
        void this.refreshPlaylistSimilar(playlist).catch(() => {});
      }
    },

    async replacePlaylistSimilar(playlist, tracks, youtube_id) {
      const playlist_id = playlist.local_id;
      const isCurrent = captureSyncSession();
      const previous = this.playlistSimilar(playlist_id);
      if (!previous?.enabled || !previous.tracks.some(track => track.youtube_id === youtube_id)) return "unavailable";

      let replacement;
      if (playlist.id) {
        if (previous.pending_dismissed?.length || typeof previous.pending_enabled === "boolean") {
          await this.refreshPlaylistSimilar(playlist, tracks);
          if (!isCurrent()) return "unavailable";
        }
        const { data } = await api.put(`/radio/playlists/${playlist.id}/similar`, { replace: youtube_id }, {
          timeout: SUGGESTION_REQUEST_TIMEOUT_MS,
        });
        if (!isCurrent()) return "unavailable";
        if (data?.replacement_status === "timeout") return "timeout";
        if (!Array.isArray(data?.tracks)) throw new Error("Resposta inválida de músicas semelhantes.");
        const pending = this.playlistSimilar(playlist_id)?.pending_dismissed || [];
        const preference = this.applyRemotePlaylistSimilar(playlist, {
          enabled: data.enabled,
          tracks: data.tracks.filter(track => !pending.includes(track.youtube_id)),
        });
        if (pending.length) this.savePlaylistSimilar(playlist_id, { ...preference, pending_dismissed: pending });
        replacement = preference.tracks.find(track => track.youtube_id === data.replaced_with);
        if (!replacement && !preference.tracks.some(track => track.youtube_id === youtube_id)) {
          usePlayerStore().update_playlist_suggestions(playlist_id, youtube_id);
        }
      } else {
        const candidates = await useDiscoveryStore().fetchRadioUpNext(youtube_id, {
          limit: 25,
          timeout: SUGGESTION_REQUEST_TIMEOUT_MS,
          throwOnError: true,
        });
        if (!isCurrent()) return "unavailable";
        const current = this.playlistSimilar(playlist_id);
        if (!current?.enabled || !current.tracks.some(track => track.youtube_id === youtube_id)) return "unavailable";
        const seen = new Set([...tracks, ...current.tracks].map(track => track.youtube_id));
        const candidate = candidates.find(track => track?.youtube_id && !seen.has(track.youtube_id));
        if (!candidate) return "unavailable";
        const preference = this.applyRemotePlaylistSimilar(playlist, {
          enabled: true,
          tracks: current.tracks.map(track => track.youtube_id === youtube_id ? candidate : track),
        });
        replacement = preference.tracks.find(track => track.youtube_id === candidate.youtube_id);
      }

      if (!replacement) return "unavailable";
      const player = usePlayerStore();
      const already_in_player = [player.current_music, ...player.queue]
        .some(track => track?.youtube_id === replacement.youtube_id);
      player.update_playlist_suggestions(playlist_id, youtube_id, already_in_player ? null : replacement, {
        update_current: false,
      });
      return "replaced";
    },

    async setPlaylistSimilarEnabled(playlist, tracks, enabled, { update_queue = true } = {}) {
      const playlist_id = playlist.local_id;
      const previous = this.playlistSimilar(playlist_id);
      const isCurrent = captureSyncSession();
      let preference;
      if (playlist.id && useUtilsStore().connection.connected) {
        const path = `/radio/playlists/${playlist.id}/similar`;
        for (const dismiss of previous?.pending_dismissed || []) {
          await api.put(path, { dismiss });
          if (!isCurrent()) return null;
        }
        const { data } = await api.put(path, { enabled });
        if (!isCurrent()) return null;
        if (Array.isArray(data?.tracks)) preference = this.applyRemotePlaylistSimilar(playlist, data);
      }
      if (!preference) {
        let suggestions = previous?.tracks || [];
        if (enabled && !previous?.enabled && !suggestions.length) {
          const seen = new Set(tracks.map((track) => track.youtube_id));
          const seeds = [...seen].filter((id) => id && !String(id).startsWith("upload:"));
          const picked = seeds.length > 2 ? [seeds[0], seeds[Math.floor(seeds.length / 2)]] : seeds.slice(0, 1);
          const discovery = useDiscoveryStore();
          const batches = await Promise.allSettled(picked.map((id) => discovery.fetchRadioUpNext(id, { limit: 10 })));
          if (!isCurrent()) return null;
          suggestions = batches.flatMap((batch) => batch.status === "fulfilled" ? batch.value || [] : [])
            .filter((track) => {
              if (!track?.youtube_id || seen.has(track.youtube_id)) return false;
              seen.add(track.youtube_id);
              return true;
            }).slice(0, 12);
          if (!suggestions.length) return null;
        }
        preference = this.applyRemotePlaylistSimilar(playlist, { enabled, tracks: suggestions });
        if (playlist.id) {
          this.savePlaylistSimilar(playlist_id, {
            ...preference, pending_enabled: enabled, pending_dismissed: previous?.pending_dismissed || [],
          });
        }
      }

      const player = usePlayerStore();
      if (!preference.enabled) player.update_playlist_suggestions(playlist_id);
      else if (update_queue) player.add_playlist_suggestions(playlist_id, this.playlistWithSimilar(playlist_id, tracks));
      return preference;
    },

    playlistWithSimilar(playlist_id, tracks) {
      const preference = this.playlistSimilar(playlist_id);
      if (!preference?.enabled || !preference.tracks.length) return tracks;

      const seen = new Set(tracks.map((track) => track.youtube_id));
      const suggestions = preference.tracks.filter((track) => {
        if (!track?.youtube_id || seen.has(track.youtube_id)) return false;
        seen.add(track.youtube_id);
        return true;
      });
      if (!suggestions.length) return tracks;

      const merged = [];
      let next = 0;
      for (const [index, track] of tracks.entries()) {
        merged.push(track);
        if ((index + 1) % 2 === 0 && next < suggestions.length) merged.push(suggestions[next++]);
      }
      return merged.concat(suggestions.slice(next));
    },

    async clearState() {
      for (const controller of runningDownloads.values()) {
        controller.abort();
      }
      runningDownloads.clear();
      this.active_downloads = {};
      this.active_download_types = {};
      this.playlists = [];
      this.playlist_similar = {};
      this.lastSyncTimestamp = null;
      this.offline_synced_ids = {};
      this.downloaded_youtube_ids = {};
      this.downloaded_video_youtube_ids = {};
      localStorage.removeItem("kadem_radio_last_sync");
    },

    async update_playlist_cover(playlist_id, cover_base64) {
      const playlist_index = this.playlists.findIndex((p) => p.id === playlist_id || p.local_id === playlist_id);

      if (playlist_index === -1) return;

      const playlist = this.playlists[playlist_index];
      const timestamp = new Date().toISOString();
      const previous_cover = playlist.cover;

      this.playlists[playlist_index] = {
        ...playlist,
        cover: cover_base64,
        updated_at: timestamp,
      };

      try {
        if (playlist.local_id) {
          await radioRepository.updateLocalPlaylist(playlist.local_id, {
            cover: cover_base64,
          });
        }

        await syncQueueRepository.addSyncQueueTask({
          type: "SYNC_PLAYLIST_CHANGE",
          payload: {
            playlist_id: playlist.id,
            localId: playlist.local_id,
            field: "cover",
            value: cover_base64,
            timestamp: timestamp,
          },
          timestamp: timestamp,
        });

        syncService.processSyncQueue();
      } catch (error) {
        console.error("[RadioStore] Erro ao atualizar capa:", error);
        this.playlists[playlist_index].cover = previous_cover;
      }
    },

    _updateLocalState(trackLocalId, changes) {
      // Atualiza nas playlists carregadas
      this.playlists.forEach((p) => {
        if (p.tracks) {
          const t = p.tracks.find((x) => x.local_id === trackLocalId);
          if (t) Object.assign(t, changes);
        }
      });

      // Atualiza no Player (Queue e Música Atual) se necessário
      const playerStore = usePlayerStore();
      const qTrack = playerStore.queue.find((t) => t.local_id === trackLocalId);
      if (qTrack) Object.assign(qTrack, changes);

      if (playerStore.current_music?.local_id === trackLocalId) {
        Object.assign(playerStore.current_music, changes);
      }
    },

    /* ==========================================================================
       SECTION 2: SYNCHRONIZATION (PULL)
       ========================================================================== */

    async pullPlaylists() {
      const isCurrent = captureSyncSession();
      await this._loadFromDB();
      if (!isCurrent()) return;

      try {
        const params = {};
        if (normalizeSyncTimestamp(this.lastSyncTimestamp)) {
          params.since = normalizeSyncTimestamp(this.lastSyncTimestamp);
        }

        const response = await api.get("/radio/state", { params, timeout: 15000 });
        if (!isCurrent()) return;
        const { items, server_timestamp } = response.data;
        requireSyncArray(items);

        if (Array.isArray(items) && items.length > 0) {
          console.log(`[RadioStore] Recebidos ${items.length} itens do servidor.`);
          await radioRepository.mergeApiPlaylists(items, { isDelta: Boolean(params.since) });
          if (!isCurrent()) return;
          await this._loadFromDB();
        }

        if (isCurrent() && normalizeSyncTimestamp(server_timestamp)) {
          this.lastSyncTimestamp = writeSyncTimestamp("kadem_radio_last_sync", server_timestamp);
        }
        await useRadioInsightsStore().pullReactions();
        void this.resumePendingDownloads();
      } catch (error) {
        console.warn("[RadioStore] Pull falhou ou offline:", error.message);
      }
    },

    /* ==========================================================================
       SECTION 3: OFFLINE ENGINE & DOWNLOADS
       ========================================================================== */

    async checkOfflineAvailability(tracks) {
      if (!tracks || tracks.length === 0) return;

      const allYoutubeIds = [...new Set(tracks.filter((t) => t.youtube_id).map((t) => t.youtube_id))];
      if (allYoutubeIds.length === 0) return;

      try {
        const [foundAudioIds, foundVideoIds] = await Promise.all([
          radioRepository.filterExistingAudioIds(allYoutubeIds),
          radioRepository.filterExistingVideoIds(allYoutubeIds),
        ]);
        const foundAudioSet = new Set(foundAudioIds);
        const foundVideoSet = new Set(foundVideoIds);
        const corrections = [];

        tracks.forEach((track) => {
          const hasAudio = foundAudioSet.has(track.youtube_id);
          const hasVideo = foundVideoSet.has(track.youtube_id);
          const existsReal = hasAudio || hasVideo;
          const flagLocal = track.is_offline;

          if (existsReal) {
            this.downloaded_youtube_ids[track.youtube_id] = true;
            if (hasVideo) this.downloaded_video_youtube_ids[track.youtube_id] = true;
            else delete this.downloaded_video_youtube_ids[track.youtube_id];
            if (!flagLocal || !!track.is_video_offline !== hasVideo) {
              track.is_offline = true;
              track.is_video_offline = hasVideo;
              corrections.push(
                radioRepository.updateLocalTrack(track.local_id, {
                  is_offline: true,
                  is_video_offline: hasVideo,
                }),
              );
            }
          } else {
            if (flagLocal) {
              console.warn(`[RadioStore] Inconsistência: ${track.title} sem binário.`);
              track.is_offline = false;
              delete this.downloaded_youtube_ids[track.youtube_id];
              delete this.downloaded_video_youtube_ids[track.youtube_id];

              corrections.push(
                radioRepository.updateLocalTrack(track.local_id, {
                  is_offline: false,
                  audio_blob: null,
                  is_video_offline: false,
                }),
              );
            }
          }
        });

        if (corrections.length > 0) {
          Promise.all(corrections).catch((err) => console.error("[RadioStore] Falha ao persistir correções:", err));
        }
      } catch (error) {
        console.error("[RadioStore] Erro verificação disponibilidade:", error);
      }
    },

    async downloadPlaylist(playlist, { media = "audio", video_quality = 480 } = {}) {
      const tracks = await radioRepository.getLocalTracks(playlist.local_id);
      if (!tracks || tracks.length === 0) return;

      console.log(`[RadioStore] Download Playlist (${media}): ${playlist.name}`);
      const tracksToDownload = tracks.filter((track) => {
        return media === "video" ? !this.hasTrackVideo(track) : !this.hasTrackAudio(track);
      });

      for (const track of tracksToDownload) {
        await this.downloadTrack(track, { media, video_quality });
      }
    },

    async downloadTrack(track, { force = false, media = "audio", video_quality = 480, resume = false } = {}) {
      const downloadKey = buildDownloadKey(track, media);
      if (runningDownloads.has(downloadKey)) return;

      const has_media = media === "video" ? this.hasTrackVideo(track) : this.hasTrackAudio(track);
      if (has_media && !force) {
        track.is_offline = true;
        await radioRepository.clearMediaDownload(downloadKey).catch(() => {});
        return;
      }

      const video_quality_number = Number(video_quality) || 480;
      const video_bytes_per_second = {
        360: 55000,
        480: 90000,
        720: 170000,
        1080: 300000,
      };
      const BYTES_PER_SECOND = media === "video"
        ? (video_bytes_per_second[video_quality_number] || video_bytes_per_second[480])
        : 16000;

      const estimatedTotal = (track.duration_seconds || 0) * BYTES_PER_SECOND;
      const controller = new AbortController();
      runningDownloads.set(downloadKey, controller);

      try {
        const existingRecord = force ? null : await radioRepository.getMediaDownload(downloadKey);
        if (force) {
          await radioRepository.clearMediaDownload(downloadKey).catch(() => {});
        }

        const initialProgress = resume && existingRecord ? (Number(existingRecord.progress) || 0) : 0;
        this.active_downloads[track.local_id] = initialProgress;
        this.active_download_types[track.local_id] = media;

        const is_cached = media === "video"
          ? await radioRepository.hasGlobalVideo(track.youtube_id)
          : await radioRepository.hasGlobalAudio(track.youtube_id);
        let media_blob = null;

        if (!is_cached || force) {
          if (track.source === "upload") {
            if (media === "video") throw new Error("Músicas enviadas não têm vídeo para baixar.");
            if (!track.storage_key) throw new Error("Arquivo da música enviada não encontrado.");

            console.log(`[RadioStore] Baixando música enviada: ${track.title}`);
            this.active_downloads[track.local_id] = 50;

            const fetch_response = await fetch(track.storage_key, { signal: controller.signal });
            if (!fetch_response.ok) throw new Error("Falha ao baixar o arquivo enviado.");
            media_blob = await fetch_response.blob();
          } else {
            console.log(
              `[RadioStore] Baixando ${media === "video" ? `vídeo ${video_quality_number}p` : "áudio"}: ${track.title}`,
            );
            const authStore = useAuthStore();
            const buildEndpoint = () => {
              const query = new URLSearchParams({ nocache: String(Date.now()) });
              if (media === "video") query.set("quality", String(video_quality_number));
              return `${apiServices.MEDIA_ENGINE}/${media === "video" ? "video" : "stream"}/${track.youtube_id}?${query.toString()}`;
            };

            await radioRepository.upsertMediaDownload({
              key: downloadKey,
              local_id: track.local_id,
              youtube_id: track.youtube_id || null,
              media,
              video_quality: video_quality_number,
              status: "downloading",
              bytes_received: existingRecord?.bytes_received || 0,
              chunk_count: existingRecord?.chunk_count || 0,
              progress: initialProgress,
              estimated_total: existingRecord?.estimated_total || estimatedTotal,
              content_type: existingRecord?.content_type || (media === "video" ? "video/mp4" : "audio/mpeg"),
              started_at: existingRecord?.started_at || new Date().toISOString(),
              updated_at: new Date().toISOString(),
              track: {
                local_id: track.local_id,
                id: track.id ?? null,
                youtube_id: track.youtube_id ?? null,
                title: track.title || "",
                channel: track.channel || "",
                duration_seconds: track.duration_seconds || 0,
                source: track.source || "youtube",
                storage_key: track.storage_key || null,
              },
            });

            media_blob = await downloadMediaProgressively({
              key: downloadKey,
              buildEndpoint,
              getHeaders: () => ({
                "Cache-Control": "no-cache",
                Authorization: `Bearer ${authStore.getToken}`,
              }),
              storage: {
                loadState: (k) => radioRepository.getMediaDownload(k),
                appendChunk: (k, seq, blob, offset, meta) => radioRepository.appendMediaDownloadChunk(k, seq, blob, offset, meta),
                resetChunks: (k, meta) => radioRepository.resetMediaDownloadChunks(k, meta),
                assembleBlob: (k, type) => radioRepository.assembleMediaDownloadBlob(k, type),
              },
              media,
              estimatedTotal,
              signal: controller.signal,
              shouldContinue: () => !isPageUnloading && Boolean(authStore.getToken),
              onProgress: ({ percent }) => {
                if (typeof percent === "number") {
                  this.active_downloads[track.local_id] = percent;
                }
              },
            });
          }
        }

        if (media_blob) {
          if (media === "video") {
            await radioRepository.saveTrackVideo(track.local_id, track.youtube_id, media_blob);
          } else {
            await radioRepository.saveTrackAudio(track.local_id, track.youtube_id, media_blob);
          }
        }

        await radioRepository.clearMediaDownload(downloadKey).catch(() => {});
        this.active_downloads[track.local_id] = 100;

        if (track.source !== "upload") this.queue_lyrics_download(track);

        setTimeout(() => {
          delete this.active_downloads[track.local_id];
          delete this.active_download_types[track.local_id];
          this.downloaded_youtube_ids[track.youtube_id] = true;
          if (media === "video") this.downloaded_video_youtube_ids[track.youtube_id] = true;
          this._updateLocalState(track.local_id, {
            is_offline: true,
            ...(media === "video" ? { is_video_offline: true } : {}),
          });
        }, 500);
      } catch (error) {
        if (isPageUnloading) {
          return;
        }
        console.error(`[RadioStore] Erro download:`, error);
        await radioRepository.clearMediaDownload(downloadKey).catch(() => {});
        track.is_offline = false;
        delete this.active_downloads[track.local_id];
        delete this.active_download_types[track.local_id];
      } finally {
        if (runningDownloads.get(downloadKey) === controller) {
          runningDownloads.delete(downloadKey);
        }
      }
    },

    /* ==========================================================================
       SECTION 4: CRUD OPERATIONS & PUSH SYNC
       ========================================================================== */

    async createPlaylist(name, cover) {
      const timestamp = new Date().toISOString();
      const playlistData = {
        name,
        cover,
        created_at: timestamp,
        track_count: 0,
      };

      try {
        const localId = await radioRepository.addLocalPlaylist(playlistData);
        this.playlists.unshift({ ...playlistData, local_id: localId });

        await syncQueueRepository.addSyncQueueTask({
          type: "CREATE_PLAYLIST",
          payload: { localId, name, cover, created_at: timestamp },
          timestamp: timestamp,
        });

        syncService.processSyncQueue();
        return localId;
      } catch (error) {
        console.error("[RadioStore] Erro ao criar playlist:", error);
      }
    },

    async renamePlaylist(playlist, newName) {
      if (!playlist || !newName || playlist.name === newName) return;

      const timestamp = new Date().toISOString();
      const plIndex = this.playlists.findIndex((p) => p.local_id === playlist.local_id);

      if (plIndex !== -1) {
        this.playlists[plIndex].name = newName;
      }

      try {
        await radioRepository.updateLocalPlaylist(playlist.local_id, { name: newName });

        await syncQueueRepository.addSyncQueueTask({
          type: "SYNC_PLAYLIST_CHANGE",
          payload: {
            playlist_id: playlist.id,
            localId: playlist.local_id,
            field: "name",
            value: newName,
            timestamp: timestamp,
          },
          timestamp: timestamp,
        });

        syncService.processSyncQueue();
      } catch (error) {
        console.error("[RadioStore] Erro ao renomear playlist:", error);
      }
    },

    async deletePlaylist(localId, serverId) {
      try {
        await radioRepository.deleteLocalPlaylist(localId);
        this.playlists = this.playlists.filter((p) => p.local_id !== localId);
        this.savePlaylistSimilar(localId, null);
        usePlayerStore().update_playlist_suggestions(localId);

        await syncQueueRepository.addSyncQueueTask({
          type: "DELETE_PLAYLIST",
          payload: { id: serverId, localId: localId },
          timestamp: new Date().toISOString(),
        });

        syncService.processSyncQueue();
      } catch (error) {
        console.error("[RadioStore] Erro ao excluir playlist:", error);
      }
    },

    async addTrackToPlaylist(playlist, trackObj) {
      const timestamp = new Date().toISOString();

      const trackData = {
        title: trackObj.title,
        youtube_id: trackObj.youtube_id,
        channel: trackObj.channel,
        thumbnail: trackObj.thumbnail,
        duration_seconds: trackObj.duration_seconds || 0,
        playlist_local_id: playlist.local_id,
        created_at: timestamp,
      };

      try {
        const trackId = await radioRepository.addLocalTrack(trackData);

        const pl = this.playlists.find((p) => p.local_id === playlist.local_id);
        if (pl) {
          pl.track_count = (pl.track_count || 0) + 1;

          if (pl.tracks && Array.isArray(pl.tracks)) {
            pl.tracks.push({
              ...trackData,
              local_id: trackId,
              has_lyrics: false,
              lyrics_unavailable: false,
            });
          }
        }

        await syncQueueRepository.addSyncQueueTask({
          type: "ADD_TRACK",
          payload: {
            ...trackData,
            localId: trackId,
            playlist_local_id: playlist.local_id,
            playlist_id: playlist.id,
            playlist_id_is_server: !!playlist.id,
          },
          timestamp: timestamp,
        });

        await this.queue_lyrics_download({ ...trackData, local_id: trackId });

        syncService.processSyncQueue();
        return trackId;
      } catch (error) {
        console.error("[RadioStore] Erro ao adicionar música:", error);
      }
    },

    async fetchStorageUsage() {
      try {
        const response = await api.get("/radio/storage-usage");
        this.upload_usage_bytes = response.data?.used_bytes || 0;
        this.upload_quota_bytes = response.data?.limit_bytes || 0;
      } catch (error) {
        console.warn("[RadioStore] Falha ao buscar uso de armazenamento:", error.message);
      }
    },

    async uploadTrackFile(playlist, file, { title, uploadId: providedUploadId } = {}) {
      const utilsStore = useUtilsStore();
      if (!utilsStore.connection.connected) {
        throw new Error("Sem conexão com a internet. Conecte-se para enviar uma música.");
      }
      if (!playlist.id) {
        throw new Error("Esta playlist ainda não sincronizou com o servidor. Tente novamente em instantes.");
      }

      const uploadId = providedUploadId || `upload-${Date.now()}`;
      const clean_title = title?.trim();
      this.active_uploads[uploadId] = { progress: 0, title: clean_title || file.name || "Música" };

      try {
        const headers = {
          "Content-Type": file.type || "application/octet-stream",
          "x-file-name": encodeURIComponent(file.name || "musica"),
        };
        if (clean_title) headers["x-track-title"] = encodeURIComponent(clean_title);

        const response = await api.post(`/radio/playlists/${playlist.id}/tracks/upload`, file, {
          headers,
          onUploadProgress: (progressEvent) => {
            if (progressEvent.total && this.active_uploads[uploadId]) {
              // Trava em 97%: o envio dos bytes termina antes do servidor
              // converter o áudio e confirmar o upload, então 100% só é
              // atingido depois da resposta da API (abaixo).
              const sent_pct = Math.floor((progressEvent.loaded / progressEvent.total) * 100);
              this.active_uploads[uploadId].progress = Math.min(97, sent_pct);
            }
          },
        });

        if (this.active_uploads[uploadId]) {
          this.active_uploads[uploadId].progress = 100;
        }

        const apiTrack = response.data;
        const trackData = {
          id: apiTrack.id,
          title: apiTrack.title,
          youtube_id: apiTrack.youtube_id,
          channel: apiTrack.channel,
          thumbnail: apiTrack.thumbnail,
          duration_seconds: apiTrack.duration_seconds || 0,
          source: apiTrack.source,
          storage_key: apiTrack.storage_key,
          original_size_bytes: apiTrack.original_size_bytes,
          playlist_id: playlist.id,
          playlist_local_id: playlist.local_id,
          created_at: apiTrack.created_at || new Date().toISOString(),
        };

        const trackId = await radioRepository.addLocalTrack(trackData);

        const pl = this.playlists.find((p) => p.local_id === playlist.local_id);
        if (pl) {
          pl.track_count = (pl.track_count || 0) + 1;
          if (pl.tracks && Array.isArray(pl.tracks)) {
            pl.tracks.push({ ...trackData, local_id: trackId, has_lyrics: false, lyrics_unavailable: false });
          }
        }

        this.upload_usage_bytes += apiTrack.original_size_bytes || 0;

        const savedTrack = { ...trackData, local_id: trackId };

        // Já deixa em cache offline neste dispositivo, sem bloquear o retorno.
        this.downloadTrack(savedTrack, { media: "audio" }).catch((error) => {
          console.warn("[RadioStore] Falha ao cachear música enviada offline:", error);
        });

        // Dá um respiro pro 100% aparecer na tela antes do modal fechar.
        await new Promise((resolve) => setTimeout(resolve, 400));

        return savedTrack;
      } catch (error) {
        console.error("[RadioStore] Erro ao enviar música:", error);
        throw error;
      } finally {
        delete this.active_uploads[uploadId];
      }
    },

    // Reaproveita uma música já enviada (existente em outra playlist) sem
    // subir o arquivo de novo: o servidor referencia o mesmo upload_id, então
    // não duplica espaço no S3 nem na cota.
    async copyUploadToPlaylist(track, playlist) {
      if (!track.id) {
        throw new Error("Aguarde a música sincronizar antes de adicioná-la a outra playlist.");
      }
      if (!playlist.id) {
        throw new Error("Esta playlist ainda não sincronizou com o servidor. Tente novamente em instantes.");
      }

      const response = await api.post(`/radio/playlists/${playlist.id}/tracks/copy-upload`, {
        source_track_id: track.id,
      });

      const apiTrack = response.data;
      const trackData = {
        id: apiTrack.id,
        title: apiTrack.title,
        youtube_id: apiTrack.youtube_id,
        channel: apiTrack.channel,
        thumbnail: apiTrack.thumbnail,
        duration_seconds: apiTrack.duration_seconds || 0,
        source: apiTrack.source,
        storage_key: apiTrack.storage_key,
        original_size_bytes: apiTrack.original_size_bytes,
        playlist_id: playlist.id,
        playlist_local_id: playlist.local_id,
        created_at: apiTrack.created_at || new Date().toISOString(),
      };

      const trackId = await radioRepository.addLocalTrack(trackData);

      const pl = this.playlists.find((p) => p.local_id === playlist.local_id);
      if (pl) {
        pl.track_count = (pl.track_count || 0) + 1;
        if (pl.tracks && Array.isArray(pl.tracks)) {
          pl.tracks.push({ ...trackData, local_id: trackId, has_lyrics: false, lyrics_unavailable: false });
        }
      }

      return { ...trackData, local_id: trackId };
    },

    async removeTrackFromPlaylist(track) {
      try {
        await radioRepository.deleteLocalTrack(track.local_id);
        const pl = this.playlists.find((p) => p.local_id === track.playlist_local_id);

        if (pl) {
          pl.track_count = Math.max(0, (pl.track_count || 1) - 1);
          if (pl.tracks && Array.isArray(pl.tracks)) {
            pl.tracks = pl.tracks.filter((t) => t.local_id !== track.local_id);
          }
        }

        await syncQueueRepository.addSyncQueueTask({
          type: "DELETE_TRACK",
          payload: { id: track.id, localId: track.local_id },
          timestamp: new Date().toISOString(),
        });

        syncService.processSyncQueue();
      } catch (error) {
        console.error("[RadioStore] Erro ao remover música:", error);
      }
    },

    update_track_lyrics_status_in_memory(video_id, { has_lyrics, lyrics_unavailable }) {
      const previousStatus = this.lyrics_status_by_video_id[video_id] || {};
      this.lyrics_status_by_video_id[video_id] = {
        has_lyrics: has_lyrics ?? previousStatus.has_lyrics ?? false,
        lyrics_unavailable: lyrics_unavailable ?? previousStatus.lyrics_unavailable ?? false,
      };

      if (has_lyrics) {
        this.downloaded_lyrics_map[video_id] = true;
      } else if (has_lyrics === false) {
        delete this.downloaded_lyrics_map[video_id];
      }

      const updatePayload = {};
      if (has_lyrics !== undefined) updatePayload.has_lyrics = has_lyrics;
      if (lyrics_unavailable !== undefined) updatePayload.lyrics_unavailable = lyrics_unavailable;

      this.playlists.forEach((playlist) => {
        if (playlist.tracks && Array.isArray(playlist.tracks)) {
          const tracks = playlist.tracks.filter((t) => t.youtube_id === video_id);
          tracks.forEach((track) => Object.assign(track, updatePayload));
        }
      });

      const playerStore = usePlayerStore();

      if (playerStore.queue && Array.isArray(playerStore.queue)) {
        const queueTracks = playerStore.queue.filter((t) => t.youtube_id === video_id);
        queueTracks.forEach((track) => Object.assign(track, updatePayload));
      }

      if (playerStore.current_music && playerStore.current_music.youtube_id === video_id) {
        console.log(`[RadioStore] Sincronizando estado da legenda no Player: ${video_id}`);

        Object.assign(playerStore.current_music, updatePayload);

        if (has_lyrics !== undefined) playerStore.current_music.has_lyrics = has_lyrics;
        if (lyrics_unavailable !== undefined) playerStore.current_music.lyrics_unavailable = lyrics_unavailable;
      }
    },

    update_track_lyrics_content_in_memory(video_id, lyrics) {
      if (!video_id || !Array.isArray(lyrics)) return;

      const updatePayload = { lyrics };

      this.playlists.forEach((playlist) => {
        if (!Array.isArray(playlist.tracks)) return;
        playlist.tracks
          .filter((track) => track.youtube_id === video_id)
          .forEach((track) => Object.assign(track, updatePayload));
      });

      const playerStore = usePlayerStore();
      if (Array.isArray(playerStore.queue)) {
        playerStore.queue
          .filter((track) => track.youtube_id === video_id)
          .forEach((track) => Object.assign(track, updatePayload));
      }

      if (playerStore.current_music?.youtube_id === video_id) {
        playerStore.current_music.lyrics = lyrics;
      }
    },

    set_lyric_downloading(video_id, status) {
      if (status) {
        this.active_lyrics_downloads[video_id] = true;
      } else {
        delete this.active_lyrics_downloads[video_id];
      }
    },

    async queue_lyrics_download(track, { force = false } = {}) {
      if (!track.youtube_id || (!force && (this.trackHasLyrics(track) || this.trackLyricsUnavailable(track)))) return;

      this.set_lyric_downloading(track.youtube_id, true);

      await syncQueueRepository.addSyncQueueTask({
        type: "DOWNLOAD_LYRICS",
        payload: {
          video_id: track.youtube_id,
          track_local_id: track.local_id,
          force,
        },
        timestamp: new Date().toISOString(),
      });

      const utilsStore = useUtilsStore();
      if (utilsStore?.connection?.connected) {
        syncService.processSyncQueue();
      }
    },

    async download_missing_lyrics_for_playlist(playlist_local_id) {
      const tracks = await radioRepository.getLocalTracks(playlist_local_id);
      let count = 0;

      for (const track of tracks) {
        if (!this.trackHasLyrics(track) && !this.trackLyricsUnavailable(track)) {
          await this.queue_lyrics_download(track);
          count++;
        }
      }

      if (count > 0) {
        console.log(`[RadioStore] Agendado download de legendas para ${count} músicas.`);
        syncService.processSyncQueue();
      }
    },
  },
});
