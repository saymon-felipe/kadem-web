import { defineStore } from 'pinia';
import { api } from '@/plugins/api';
import { apiServices } from '@/plugins/apiServices';
import { radioPodcastRepository } from '@/services/localData';
import { useRadioStore } from './radio';
import { useUtilsStore } from './utils';

const AUTO_COMPLETE_RATIO = 0.95;

function parseTimestamp(value) {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim()) {
    const parsed = Date.parse(value);
    if (!Number.isNaN(parsed)) return parsed;
  }
  return null;
}

function sortByOrder(items = []) {
  return [...items].sort((a, b) => (a?.sort_order ?? 0) - (b?.sort_order ?? 0));
}

function sortEpisodesDesc(episodes = []) {
  return [...episodes].sort((a, b) => {
    const aMs = parseTimestamp(a?.published_at) ?? 0;
    const bMs = parseTimestamp(b?.published_at) ?? 0;
    return bMs - aMs;
  });
}

function extractProgress(episode, existing = null) {
  if (!episode || episode.id == null) return existing;
  const status = episode.status ?? episode.progress_status ?? existing?.status ?? 'unplayed';
  const position_seconds = episode.position_seconds !== undefined
    ? Number(episode.position_seconds) || 0
    : (existing?.position_seconds ?? 0);
  const duration_seconds = episode.duration_seconds !== undefined
    ? Number(episode.duration_seconds) || 0
    : (existing?.duration_seconds ?? 0);

  return {
    episode_id: episode.id,
    position_seconds,
    duration_seconds,
    status,
    is_saved: episode.is_saved !== undefined ? Boolean(episode.is_saved) : Boolean(existing?.is_saved),
    completed_at: episode.completed_at !== undefined ? episode.completed_at : (existing?.completed_at ?? null),
    last_played_at: episode.last_played_at !== undefined ? episode.last_played_at : (existing?.last_played_at ?? null),
    updated_at: episode.updated_at || existing?.updated_at || new Date().toISOString(),
  };
}

function normalizeEpisode(episode, progressOverride = null, showMeta = null) {
  if (!episode) return null;
  const prog = progressOverride || extractProgress(episode);
  const resolvedProxy = episode.media_proxy_url ? resolveEpisodeMediaUrl({ media_proxy_url: episode.media_proxy_url }) : null;
  return {
    ...episode,
    ...(resolvedProxy ? { media_proxy_url: resolvedProxy } : {}),
    show_title: episode.show_title ?? showMeta?.title ?? null,
    show_artwork_url: episode.show_artwork_url ?? showMeta?.artwork_url ?? null,
    show_author: episode.show_author ?? showMeta?.author ?? null,
    status: prog?.status ?? episode.status ?? episode.progress_status ?? 'unplayed',
    progress_status: prog?.status ?? episode.progress_status ?? episode.status ?? 'unplayed',
    position_seconds: prog?.position_seconds ?? Number(episode.position_seconds ?? 0),
    duration_seconds: Number(episode.duration_seconds ?? prog?.duration_seconds ?? 0),
    is_saved: prog?.is_saved ?? Boolean(episode.is_saved),
    completed_at: prog?.completed_at ?? episode.completed_at ?? null,
    last_played_at: prog?.last_played_at ?? episode.last_played_at ?? null,
  };
}

function normalizeSubscription(sub) {
  if (!sub) return null;
  const show = sub.show && typeof sub.show === 'object' ? sub.show : null;
  const show_id = sub.show_id ?? show?.id ?? sub.id;
  return {
    ...show,
    ...sub,
    show_id,
    collection_id: sub.collection_id ?? null,
    default_playback_rate: Number(sub.default_playback_rate ?? 1),
    auto_queue: Boolean(sub.auto_queue),
    sort_order: Number(sub.sort_order ?? 0),
    unplayed_count: Number(sub.unplayed_count ?? show?.unplayed_count ?? 0),
    in_progress_count: Number(sub.in_progress_count ?? show?.in_progress_count ?? 0),
  };
}

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isPersistedEpisodeId(id) {
  return UUID_REGEX.test(String(id || ''));
}

export function resolveEpisodeMediaUrl(episode) {
  const proxyRaw = episode?.media_proxy_url;
  const mediaOrigin = String(apiServices.MEDIA_ENGINE || '').replace(/\/api\/v1\/?$/i, '');

  if (proxyRaw) {
    // Sempre redireciona o path /api/v1/podcast-audio/... para o MEDIA_ENGINE configurado no cliente
    // (evita que túneis temporários expirados em MEDIA_ENGINE_PUBLIC_URL do core quebrem o dev/web).
    const proxyPathMatch = String(proxyRaw).match(/(\/api\/v1\/podcast-audio\/[^#]*)$/i);
    if (proxyPathMatch && mediaOrigin) {
      return `${mediaOrigin}${proxyPathMatch[1]}`;
    }
    if (/^https?:\/\//i.test(proxyRaw)) return proxyRaw;
    if (proxyRaw.startsWith('/') && mediaOrigin) return `${mediaOrigin}${proxyRaw}`;
  }

  const raw = episode?.audio_url;
  if (!raw) return null;
  if (/^https?:\/\//i.test(raw)) return raw;
  if (raw.startsWith('/') && mediaOrigin) return `${mediaOrigin}${raw}`;
  return `${apiServices.MEDIA_ENGINE.replace(/\/+$/, '')}/${raw}`;
}

function upsertById(list, item, idField = 'id', prepend = false) {
  const targetId = item?.[idField];
  if (targetId == null) return list;
  const index = list.findIndex((entry) => String(entry?.[idField]) === String(targetId));
  if (index === -1) {
    return prepend ? [item, ...list] : [...list, item];
  }
  const next = [...list];
  next[index] = { ...next[index], ...item };
  return next;
}

function mergeEpisodeCollections(existingList = [], incomingList = []) {
  const map = new Map();
  for (const ep of existingList) {
    if (ep?.id != null) map.set(String(ep.id), ep);
  }
  for (const ep of incomingList) {
    if (ep?.id != null) {
      const key = String(ep.id);
      map.set(key, map.has(key) ? { ...map.get(key), ...ep } : ep);
    }
  }
  return sortEpisodesDesc([...map.values()]);
}

export const usePodcastsStore = defineStore('podcasts', {
  state: () => ({
    collections: [],
    subscriptions: [],
    followed_creators: [],
    inbox: [],
    in_progress: [],
    saved: [],
    shows_by_id: {},
    progress_by_episode: {},
    downloaded_episode_ids: [],
    downloading_episodes: {},
    is_loading: false,
    is_syncing: false,
    last_synced_at: null,
    error: null,
  }),

  getters: {
    inbox_unplayed_count: (state) => state.inbox.filter((ep) => {
      const status = state.progress_by_episode[ep.id]?.status ?? ep.status ?? ep.progress_status ?? 'unplayed';
      return status !== 'completed' && status !== 'archived';
    }).length,

    progressFor: (state) => (episodeId) => state.progress_by_episode[episodeId] || {
      position_seconds: 0,
      status: 'unplayed',
      is_saved: false,
    },

    isDownloaded: (state) => (episodeId) => Boolean(
      episodeId && state.downloaded_episode_ids.includes(episodeId),
    ),

    isSubscribed: (state) => (sourceKeyOrShowId) => {
      if (!sourceKeyOrShowId) return false;
      const needle = String(sourceKeyOrShowId);
      return state.subscriptions.some((sub) => (
        String(sub.show_id) === needle
        || (sub.id != null && String(sub.id) === needle)
        || (sub.source_key && String(sub.source_key) === needle)
        || (sub.show?.source_key && String(sub.show.source_key) === needle)
      ));
    },

    isFollowingCreator: (state) => (sourceType, externalId) => {
      if (!sourceType || !externalId) return false;
      return state.followed_creators.some(
        (creator) => creator.source_type === sourceType && String(creator.external_id) === String(externalId),
      );
    },

    subscriptionsByCollection: (state) => (collectionId) => {
      if (!collectionId || collectionId === 'all') return state.subscriptions;
      if (collectionId === 'uncategorized') {
        return state.subscriptions.filter((sub) => !sub.collection_id);
      }
      return state.subscriptions.filter((sub) => String(sub.collection_id) === String(collectionId));
    },
  },

  actions: {
    _applyEpisodeProgressToLists(episode, nextProgress) {
      const episodeId = episode?.id;
      if (!episodeId) return;

      const patch = {
        position_seconds: nextProgress.position_seconds,
        duration_seconds: nextProgress.duration_seconds,
        status: nextProgress.status,
        progress_status: nextProgress.status,
        is_saved: nextProgress.is_saved,
        completed_at: nextProgress.completed_at,
        last_played_at: nextProgress.last_played_at,
      };

      const applyPatch = (list) => list.map((item) => (
        String(item.id) === String(episodeId) ? { ...item, ...patch } : item
      ));

      if (nextProgress.status === 'archived') {
        this.inbox = this.inbox.filter((item) => String(item.id) !== String(episodeId));
      } else {
        this.inbox = applyPatch(this.inbox);
      }

      const hydratedEpisode = normalizeEpisode(
        this.inbox.find((item) => String(item.id) === String(episodeId))
        || this.in_progress.find((item) => String(item.id) === String(episodeId))
        || this.saved.find((item) => String(item.id) === String(episodeId))
        || episode,
        nextProgress,
      );

      if (nextProgress.status === 'in_progress') {
        const filtered = this.in_progress.filter((item) => String(item.id) !== String(episodeId));
        this.in_progress = [hydratedEpisode, ...filtered];
      } else {
        this.in_progress = this.in_progress.filter((item) => String(item.id) !== String(episodeId));
      }

      if (nextProgress.is_saved) {
        const filtered = this.saved.filter((item) => String(item.id) !== String(episodeId));
        this.saved = [hydratedEpisode, ...filtered];
      } else {
        this.saved = this.saved.filter((item) => String(item.id) !== String(episodeId));
      }

      const showId = hydratedEpisode?.show_id;
      if (showId && this.shows_by_id[showId]?.episodes) {
        this.shows_by_id[showId] = {
          ...this.shows_by_id[showId],
          episodes: applyPatch(this.shows_by_id[showId].episodes),
        };
      }
    },

    async loadLocal() {
      try {
        const [localState, downloadedIds] = await Promise.all([
          radioPodcastRepository.getLocalState(),
          radioPodcastRepository.listDownloadedEpisodeIds(),
        ]);

        const showsById = new Map((localState.shows || []).map((show) => [show.id, show]));
        const progressMap = { ...localState.progress_map };
        const subscriptions = (localState.subscriptions || []).map(normalizeSubscription).filter(Boolean);
        const subscribedShowIds = new Set(subscriptions.map((sub) => String(sub.show_id)));

        const enrichedEpisodes = (localState.episodes || []).map((ep) => (
          normalizeEpisode(ep, progressMap[ep.id] || null, showsById.get(ep.show_id) || null)
        )).filter(Boolean);

        this.collections = sortByOrder(localState.collections || []);
        this.subscriptions = subscriptions;
        this.followed_creators = localState.followed_creators || [];
        this.progress_by_episode = progressMap;
        this.downloaded_episode_ids = downloadedIds || [];

        this.inbox = enrichedEpisodes.filter((ep) => (
          subscribedShowIds.has(String(ep.show_id)) && ep.status !== 'archived'
        ));

        this.in_progress = enrichedEpisodes
          .filter((ep) => ep.status === 'in_progress')
          .sort((a, b) => (parseTimestamp(b.last_played_at) ?? 0) - (parseTimestamp(a.last_played_at) ?? 0));

        this.saved = enrichedEpisodes.filter((ep) => Boolean(ep.is_saved));
      } catch (error) {
        this.error = error?.message || 'Não foi possível carregar os podcasts locais.';
      }
    },

    async pullState() {
      this.is_loading = true;
      this.error = null;
      try {
        const { data } = await api.get('/radio/podcasts/state');
        const collections = Array.isArray(data?.collections) ? data.collections : [];
        const subscriptions = Array.isArray(data?.subscriptions)
          ? data.subscriptions.map(normalizeSubscription).filter(Boolean)
          : [];
        const followed_creators = Array.isArray(data?.followed_creators) ? data.followed_creators : [];

        const normalizeList = (items = []) => (Array.isArray(items) ? items : [])
          .map((ep) => normalizeEpisode(ep))
          .filter(Boolean);

        const inbox = normalizeList(data?.inbox);
        const in_progress = normalizeList(data?.in_progress);
        const saved = normalizeList(data?.saved);

        await radioPodcastRepository.replaceState({
          collections,
          subscriptions,
          followed_creators,
          inbox,
          in_progress,
          saved,
        });

        const localProgressRows = await radioPodcastRepository.getAllEpisodeProgress();
        const nextProgressMap = { ...this.progress_by_episode };
        for (const row of localProgressRows || []) {
          if (row?.episode_id != null) nextProgressMap[row.episode_id] = row;
        }
        for (const ep of [...inbox, ...in_progress, ...saved]) {
          if (ep?.id != null && !nextProgressMap[ep.id]) {
            nextProgressMap[ep.id] = extractProgress(ep);
          }
        }

        const hydrateWithProgress = (list) => list.map((ep) => normalizeEpisode(ep, nextProgressMap[ep.id] || null));
        const localOnlySaved = (this.saved || []).filter(
          (ep) => ep?.id && !isPersistedEpisodeId(ep.id) && (nextProgressMap[ep.id]?.is_saved || ep.is_saved),
        );

        this.collections = sortByOrder(collections);
        this.subscriptions = subscriptions;
        this.followed_creators = followed_creators;
        this.progress_by_episode = nextProgressMap;
        this.inbox = hydrateWithProgress(inbox).filter((ep) => ep.status !== 'archived');
        this.in_progress = hydrateWithProgress(in_progress).filter((ep) => ep.status === 'in_progress');
        this.saved = mergeEpisodeCollections(
          hydrateWithProgress(saved).filter((ep) => ep.is_saved),
          hydrateWithProgress(localOnlySaved),
        );
        this.last_synced_at = new Date().toISOString();

        return data;
      } catch (error) {
        this.error = error?.response?.data?.message || error?.message || 'Erro ao sincronizar podcasts.';
        throw error;
      } finally {
        this.is_loading = false;
      }
    },

    async syncFeeds({ force = false, show_id = null } = {}) {
      this.is_syncing = true;
      this.error = null;
      try {
        const { data } = await api.post('/radio/podcasts/sync', { force, show_id });
        await this.pullState();
        return data;
      } catch (error) {
        this.error = error?.response?.data?.message || error?.message || 'Erro ao atualizar feeds.';
        throw error;
      } finally {
        this.is_syncing = false;
      }
    },

    async subscribe({ source_type, url_or_id, collection_id = null }) {
      this.error = null;
      try {
        const payload = { url_or_id, collection_id };
        if (source_type) payload.source_type = source_type;

        const { data } = await api.post('/radio/podcasts/subscribe', payload);
        const show = data?.show || data;
        const subscription = data?.subscription || {};
        const episodes = (Array.isArray(data?.episodes) ? data.episodes : [])
          .map((ep) => normalizeEpisode(ep, null, show))
          .filter(Boolean);

        const mergedSub = normalizeSubscription({
          ...show,
          ...subscription,
          show_id: subscription.show_id ?? show?.id,
          show,
        });

        await Promise.all([
          radioPodcastRepository.upsertShowAndEpisodes(show, episodes),
          radioPodcastRepository.saveSubscription({ ...mergedSub, show }),
        ]);

        this.subscriptions = upsertById(this.subscriptions, mergedSub, 'show_id', true);

        if (show?.id != null) {
          this.shows_by_id[show.id] = {
            show,
            subscription: mergedSub,
            episodes,
          };
        }

        if (episodes.length) {
          const nextProgress = { ...this.progress_by_episode };
          for (const ep of episodes) {
            if (!nextProgress[ep.id]) nextProgress[ep.id] = extractProgress(ep);
          }
          this.progress_by_episode = nextProgress;
          this.inbox = mergeEpisodeCollections(this.inbox, episodes.filter((ep) => ep.status !== 'archived'));
        }

        return show;
      } catch (error) {
        this.error = error?.response?.data?.message || error?.message || 'Não foi possível seguir o podcast.';
        throw error;
      }
    },

    async updateSubscription(show_id, patch) {
      this.error = null;
      try {
        const { data } = await api.patch(`/radio/podcasts/subscriptions/${show_id}`, patch);
        const existing = this.subscriptions.find((sub) => String(sub.show_id) === String(show_id)) || {};
        const updatedSub = normalizeSubscription({
          ...existing,
          ...patch,
          ...data,
          show_id,
        });

        await radioPodcastRepository.saveSubscription(updatedSub);
        this.subscriptions = upsertById(this.subscriptions, updatedSub, 'show_id');

        if (this.shows_by_id[show_id]) {
          this.shows_by_id[show_id] = {
            ...this.shows_by_id[show_id],
            subscription: updatedSub,
          };
        }

        return updatedSub;
      } catch (error) {
        this.error = error?.response?.data?.message || error?.message || 'Erro ao atualizar assinatura.';
        throw error;
      }
    },

    async unsubscribe(show_id) {
      this.error = null;
      try {
        await api.delete(`/radio/podcasts/subscriptions/${show_id}`);
        await radioPodcastRepository.deleteSubscription(show_id);

        this.subscriptions = this.subscriptions.filter((sub) => String(sub.show_id) !== String(show_id));
        this.inbox = this.inbox.filter((ep) => String(ep.show_id) !== String(show_id));

        if (this.shows_by_id[show_id]) {
          this.shows_by_id[show_id] = {
            ...this.shows_by_id[show_id],
            subscription: null,
          };
        }
      } catch (error) {
        this.error = error?.response?.data?.message || error?.message || 'Erro ao deixar de seguir podcast.';
        throw error;
      }
    },

    async loadShowDetail(show_id, { status, q, limit = 50, offset = 0 } = {}) {
      if (!show_id) return null;
      this.error = null;

      const local = await radioPodcastRepository.getShowWithEpisodes(show_id);
      if (local) {
        const localEpisodes = (local.episodes || []).map((ep) => (
          normalizeEpisode(ep, local.progress_map?.[ep.id] || this.progress_by_episode[ep.id] || null, local.show)
        )).filter(Boolean);

        const subscription = this.subscriptions.find((sub) => String(sub.show_id) === String(show_id)) || null;
        this.shows_by_id[show_id] = {
          show: local.show,
          subscription,
          episodes: localEpisodes,
        };

        if (local.progress_map) {
          this.progress_by_episode = {
            ...this.progress_by_episode,
            ...local.progress_map,
          };
        }
      }

      if (!useUtilsStore().connection.connected) {
        return this.shows_by_id[show_id] || null;
      }

      try {
        const params = { limit, offset };
        if (status) params.status = status;
        if (q) params.q = q;

        const { data } = await api.get(`/radio/podcasts/shows/${show_id}`, { params });
        const show = data?.show || null;
        const episodes = (Array.isArray(data?.episodes) ? data.episodes : [])
          .map((ep) => normalizeEpisode(ep, null, show))
          .filter(Boolean);

        await radioPodcastRepository.upsertShowAndEpisodes(show, episodes);

        const nextProgress = { ...this.progress_by_episode };
        for (const ep of episodes) {
          if (!nextProgress[ep.id]) nextProgress[ep.id] = extractProgress(ep);
        }
        this.progress_by_episode = nextProgress;

        const subscription = data?.subscription
          ? normalizeSubscription({ ...show, ...data.subscription, show })
          : (this.subscriptions.find((sub) => String(sub.show_id) === String(show_id)) || null);

        this.shows_by_id[show_id] = {
          show,
          subscription,
          episodes: episodes.map((ep) => normalizeEpisode(ep, nextProgress[ep.id] || null, show)),
        };

        return this.shows_by_id[show_id];
      } catch (error) {
        if (this.shows_by_id[show_id]) return this.shows_by_id[show_id];
        this.error = error?.response?.data?.message || error?.message || 'Erro ao carregar detalhes do podcast.';
        throw error;
      }
    },

    async saveEpisodeProgress(episode, patch = {}, { syncRemote = true } = {}) {
      const episodeObj = typeof episode === 'object' && episode !== null ? episode : { id: episode };
      const episodeId = episodeObj?.id;
      if (!episodeId) return null;

      const existing = this.progress_by_episode[episodeId] || {
        episode_id: episodeId,
        position_seconds: Number(episodeObj.position_seconds ?? 0),
        duration_seconds: Number(episodeObj.duration_seconds ?? 0),
        status: episodeObj.status ?? episodeObj.progress_status ?? 'unplayed',
        is_saved: Boolean(episodeObj.is_saved),
        completed_at: episodeObj.completed_at ?? null,
        last_played_at: episodeObj.last_played_at ?? null,
      };

      const nowIso = new Date().toISOString();
      const hasPosition = patch.position_seconds !== undefined;
      const position_seconds = hasPosition
        ? Math.max(0, Number(patch.position_seconds) || 0)
        : existing.position_seconds;
      const duration_seconds = patch.duration_seconds !== undefined
        ? Math.max(0, Math.round(Number(patch.duration_seconds) || 0))
        : Number(existing.duration_seconds || episodeObj.duration_seconds || 0);

      let status = patch.status !== undefined ? patch.status : existing.status;
      let completed_at = patch.completed_at !== undefined ? patch.completed_at : existing.completed_at;
      let last_played_at = patch.last_played_at !== undefined ? patch.last_played_at : existing.last_played_at;

      if (patch.status === undefined && hasPosition) {
        if (duration_seconds > 0 && position_seconds / duration_seconds >= AUTO_COMPLETE_RATIO) {
          status = 'completed';
          if (!completed_at) completed_at = nowIso;
        } else if (position_seconds > 0 && status !== 'completed') {
          status = 'in_progress';
        }
      } else if (status === 'completed' && completed_at === undefined) {
        completed_at = nowIso;
      }

      if (hasPosition && last_played_at === undefined) {
        last_played_at = nowIso;
      }

      const nextProgress = {
        ...existing,
        ...patch,
        episode_id: episodeId,
        position_seconds,
        duration_seconds,
        status: status || 'unplayed',
        is_saved: patch.is_saved !== undefined ? Boolean(patch.is_saved) : Boolean(existing.is_saved),
        completed_at: completed_at ?? null,
        last_played_at: last_played_at ?? null,
        updated_at: patch.updated_at || nowIso,
      };

      this.progress_by_episode[episodeId] = nextProgress;
      this._applyEpisodeProgressToLists(episodeObj, nextProgress);

      const savedLocal = await radioPodcastRepository.saveEpisodeProgress(episodeId, nextProgress);

      if (syncRemote && isPersistedEpisodeId(episodeId) && useUtilsStore().connection.connected) {
        try {
          await api.put(`/radio/podcasts/episodes/${episodeId}/progress`, {
            position_seconds: nextProgress.position_seconds,
            duration_seconds: nextProgress.duration_seconds,
            status: nextProgress.status,
            is_saved: nextProgress.is_saved,
            updated_at: nextProgress.updated_at,
          });
        } catch {
          // Falha silenciosa quando offline; LWW local preserva o progresso.
        }
      }

      return savedLocal || nextProgress;
    },

    toggleSaveEpisode(episode) {
      if (!episode?.id) return null;
      const current = this.progressFor(episode.id);
      return this.saveEpisodeProgress(episode, { is_saved: !current.is_saved });
    },

    markEpisodeCompleted(episode, completed = true) {
      if (!episode?.id) return null;
      if (completed) {
        return this.saveEpisodeProgress(episode, {
          status: 'completed',
          completed_at: new Date().toISOString(),
        });
      }
      return this.saveEpisodeProgress(episode, {
        status: 'unplayed',
        position_seconds: 0,
        completed_at: null,
      });
    },

    async downloadEpisodeAudio(episode, { save = false, show = null } = {}) {
      if (!episode?.id) return;

      const normalizedShow = show && show.id != null
        ? show
        : (episode.show_id
          ? {
            id: episode.show_id,
            title: episode.show_title || 'Podcast',
            author: episode.show_author || episode.author || null,
            artwork_url: episode.show_artwork_url || episode.artwork_url || null,
            source_type: episode.source_type || 'rss',
          }
          : null);

      const persistLocalEpisode = async () => {
        if (normalizedShow || !isPersistedEpisodeId(episode.id)) {
          const epToPersist = normalizeEpisode(episode, this.progress_by_episode[episode.id] || null, normalizedShow);
          try {
            await radioPodcastRepository.upsertShowAndEpisodes(normalizedShow, epToPersist ? [epToPersist] : []);
          } catch {
            // Best-effort local persistence
          }
        }
        if (save) {
          const current = this.progressFor(episode.id);
          if (!current.is_saved) {
            await this.saveEpisodeProgress(
              normalizeEpisode(episode, current, normalizedShow) || episode,
              { is_saved: true },
            );
          }
        }
      };

      if (episode.source_type === 'youtube' && episode.youtube_id) {
        const radioStore = useRadioStore();
        await radioStore.downloadTrack({
          local_id: episode.local_id || episode.id,
          youtube_id: episode.youtube_id,
          title: episode.title,
          channel: episode.show_title || episode.author || '',
          duration_seconds: episode.duration_seconds || 0,
        });
        if (!this.downloaded_episode_ids.includes(episode.id)) {
          this.downloaded_episode_ids = [...this.downloaded_episode_ids, episode.id];
        }
        await persistLocalEpisode();
        return;
      }

      if (episode.source_type && episode.source_type !== 'rss' && !episode.audio_url && !episode.media_proxy_url) {
        return;
      }
      if (this.downloading_episodes[episode.id]?.status === 'downloading') return;
      if (this.isDownloaded(episode.id)) {
        if (save) await persistLocalEpisode();
        return;
      }

      const mediaUrl = resolveEpisodeMediaUrl(episode);
      if (!mediaUrl) {
        throw new Error('URL de áudio do episódio indisponível.');
      }

      this.downloading_episodes[episode.id] = { progress: 0, status: 'downloading' };

      try {
        const response = await fetch(mediaUrl);
        if (!response.ok) {
          throw new Error(`Falha ao baixar episódio (${response.status}).`);
        }

        let blob;
        const totalBytes = Number(response.headers.get('content-length') || 0);
        const contentType = response.headers.get('content-type') || 'audio/mpeg';

        if (response.body?.getReader) {
          const reader = response.body.getReader();
          const chunks = [];
          let receivedBytes = 0;

          while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            if (value) {
              chunks.push(value);
              receivedBytes += value.byteLength;
              if (totalBytes > 0) {
                const progress = Math.min(99, Math.floor((receivedBytes / totalBytes) * 100));
                this.downloading_episodes[episode.id] = { progress, status: 'downloading' };
              }
            }
          }

          blob = new Blob(chunks, { type: contentType });
        } else {
          blob = await response.blob();
        }

        await radioPodcastRepository.savePodcastAudioBlob(episode.id, blob, {
          title: episode.title,
          show_id: episode.show_id,
        });

        if (!this.downloaded_episode_ids.includes(episode.id)) {
          this.downloaded_episode_ids = [...this.downloaded_episode_ids, episode.id];
        }

        await persistLocalEpisode();

        this.downloading_episodes[episode.id] = { progress: 100, status: 'completed' };
        delete this.downloading_episodes[episode.id];
      } catch (error) {
        this.downloading_episodes[episode.id] = { progress: 0, status: 'error' };
        this.error = error?.message || 'Erro ao baixar áudio do episódio.';
        throw error;
      }
    },

    async downloadEpisodesBatch(episodes = [], { save = false, show = null, onProgress = null } = {}) {
      const pending = (Array.isArray(episodes) ? episodes : []).filter(
        (ep) => ep?.id && !this.isDownloaded(ep.id) && this.downloading_episodes[ep.id]?.status !== 'downloading',
      );
      const total = pending.length;
      let completed = 0;
      let failed = 0;

      for (const ep of pending) {
        try {
          await this.downloadEpisodeAudio(ep, { save, show });
          completed += 1;
        } catch {
          failed += 1;
        }
        if (typeof onProgress === 'function') {
          onProgress({ completed, failed, done: completed + failed, total });
        }
      }

      return { completed, failed, total };
    },

    async removeEpisodeAudio(episode) {
      const episodeId = typeof episode === 'object' && episode !== null ? episode.id : episode;
      if (!episodeId) return;
      await radioPodcastRepository.deletePodcastAudioBlob(episodeId);
      this.downloaded_episode_ids = this.downloaded_episode_ids.filter((id) => id !== episodeId);
    },

    async createCollection(data) {
      this.error = null;
      const { data: created } = await api.post('/radio/collections', data);
      await radioPodcastRepository.saveCollection(created);
      this.collections = sortByOrder([...this.collections, created]);
      return created;
    },

    async updateCollection(id, data) {
      this.error = null;
      const { data: updated } = await api.patch(`/radio/collections/${id}`, data);
      await radioPodcastRepository.saveCollection(updated);
      this.collections = sortByOrder(upsertById(this.collections, updated, 'id'));
      return updated;
    },

    async deleteCollection(id) {
      this.error = null;
      await api.delete(`/radio/collections/${id}`);
      await radioPodcastRepository.deleteCollection(id);
      this.collections = this.collections.filter((col) => String(col.id) !== String(id));
      this.subscriptions = this.subscriptions.map((sub) => (
        String(sub.collection_id) === String(id) ? { ...sub, collection_id: null } : sub
      ));
    },

    async followCreator(payload) {
      this.error = null;
      const { data } = await api.post('/radio/creators/follow', payload);
      const record = data?.creator
        ? {
          ...data.creator,
          collection_id: data.follow?.collection_id ?? payload?.collection_id ?? null,
          followed_at: data.follow?.created_at ?? new Date().toISOString(),
        }
        : data;

      await radioPodcastRepository.saveFollowedCreator(record);
      this.followed_creators = upsertById(this.followed_creators, record, 'id', true);
      return record;
    },

    async unfollowCreator(creatorId) {
      this.error = null;
      await api.delete(`/radio/creators/${creatorId}/follow`);
      await radioPodcastRepository.deleteFollowedCreator(creatorId);
      this.followed_creators = this.followed_creators.filter(
        (creator) => String(creator.id) !== String(creatorId),
      );
    },

    clearState() {
      this.$reset();
    },
  },
});
