import { defineStore } from 'pinia';
import { api } from '@/plugins/api';
import { radioDiscoveryCacheRepository } from '@/services/localData';
import { resolveEpisodeMediaUrl } from './podcasts';

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;
const CACHE_VERSION = 'v2';
const inFlightTrackResolutions = new Map();

const SEARCH_TYPE_API_MAP = {
  all: 'all',
  music: 'music',
  podcast: 'podcasts',
  podcasts: 'podcasts',
  episode: 'episodes',
  episodes: 'episodes',
  creator: 'creators',
  creators: 'creators',
};

async function swrFetch({
  cache_key,
  namespace,
  stale_ms,
  ttl_ms,
  fetcher,
  onData,
  force = false,
}) {
  const entry = await radioDiscoveryCacheRepository.getEntry(cache_key).catch(() => null);

  if (!force && entry) {
    if (entry.state === 'fresh') {
      onData(entry.payload);
      return entry.payload;
    }

    if (entry.state === 'stale') {
      onData(entry.payload);
      Promise.resolve()
        .then(() => fetcher())
        .then(async (fresh) => {
          await radioDiscoveryCacheRepository.setEntry(cache_key, {
            namespace,
            payload: fresh,
            stale_ms,
            ttl_ms,
          }).catch(() => null);
          onData(fresh);
        })
        .catch(() => {});
      return entry.payload;
    }
  }

  try {
    const fresh = await fetcher();
    await radioDiscoveryCacheRepository.setEntry(cache_key, {
      namespace,
      payload: fresh,
      stale_ms,
      ttl_ms,
    }).catch(() => null);
    onData(fresh);
    return fresh;
  } catch (error) {
    if (entry && entry.payload !== undefined) {
      onData(entry.payload);
      return entry.payload;
    }
    throw error;
  }
}

export const useDiscoveryStore = defineStore('discovery', {
  state: () => ({
    home: null,
    home_loading: false,
    search_query: '',
    search_type: 'all',
    search_include_videos: false,
    search_results: null,
    search_loading: false,
    active_category: null,
    category_items: [],
    category_loading: false,
    active_mood: null,
    mood_tracks: [],
    mood_loading: false,
    creator_profiles: {},
    creator_loading: false,
    error: null,
  }),

  actions: {
    async loadHome({ country = 'BR', force = false } = {}) {
      this.home_loading = true;
      this.error = null;
      try {
        return await swrFetch({
          cache_key: `${CACHE_VERSION}:discover:home:${country}`,
          namespace: 'home',
          stale_ms: 6 * HOUR_MS,
          ttl_ms: 48 * HOUR_MS,
          force,
          fetcher: async () => {
            const { data } = await api.get('/radio/discover/home', { params: { country } });
            return data;
          },
          onData: (data) => {
            this.home = data;
          },
        });
      } catch (error) {
        this.error = error?.response?.data?.message || error?.message || 'Erro ao carregar descoberta.';
        throw error;
      } finally {
        this.home_loading = false;
      }
    },

    async search(query, { type = 'all', country = 'BR', include_videos = undefined, force = false } = {}) {
      const cleanQuery = String(query || '').trim();
      const apiType = SEARCH_TYPE_API_MAP[type] || 'all';
      const includeVideos = include_videos !== undefined ? Boolean(include_videos) : Boolean(this.search_include_videos);
      this.search_query = cleanQuery;
      this.search_type = type;
      this.search_include_videos = includeVideos;

      if (!cleanQuery) {
        this.search_results = { music: [], podcasts: [], episodes: [], creators: [] };
        this.search_loading = false;
        return this.search_results;
      }

      this.search_loading = true;
      this.error = null;
      try {
        return await swrFetch({
          cache_key: `${CACHE_VERSION}:discover:search:${country}:${apiType}:v${includeVideos ? 1 : 0}:${cleanQuery.toLowerCase()}`,
          namespace: 'search',
          stale_ms: 1 * HOUR_MS,
          ttl_ms: 6 * HOUR_MS,
          force,
          fetcher: async () => {
            const params = { q: cleanQuery, type: apiType, country };
            if (includeVideos) params.include_videos = 'true';
            const { data } = await api.get('/radio/discover/search', { params });
            return data;
          },
          onData: (data) => {
            if (this.search_query === cleanQuery) {
              this.search_results = data;
            }
          },
        });
      } catch (error) {
        this.error = error?.response?.data?.message || error?.message || 'Erro ao pesquisar conteúdo.';
        throw error;
      } finally {
        this.search_loading = false;
      }
    },

    async loadPodcastCategory(category, { country = 'BR', force = false } = {}) {
      const categoryParam = typeof category === 'object' && category !== null
        ? (category.id || category.slug || '')
        : String(category || '');

      this.active_category = category;
      this.category_loading = true;
      this.error = null;
      try {
        return await swrFetch({
          cache_key: `${CACHE_VERSION}:discover:category:${country}:${categoryParam || 'all'}`,
          namespace: 'charts',
          stale_ms: 6 * HOUR_MS,
          ttl_ms: 48 * HOUR_MS,
          force,
          fetcher: async () => {
            const params = { kind: 'podcasts', country };
            if (categoryParam && categoryParam !== 'all') {
              params.category = categoryParam;
            }
            const { data } = await api.get('/radio/discover/charts', { params });
            return Array.isArray(data?.items) ? data.items : (Array.isArray(data) ? data : []);
          },
          onData: (items) => {
            this.category_items = items;
          },
        });
      } catch (error) {
        this.error = error?.response?.data?.message || error?.message || 'Erro ao carregar categoria de podcasts.';
        throw error;
      } finally {
        this.category_loading = false;
      }
    },

    async loadMoodTracks(mood, { country = 'BR', force = false } = {}) {
      const normalizedMood = typeof mood === 'string' ? { slug: mood, title: mood } : mood;
      const slug = normalizedMood?.slug;
      if (!slug) return [];

      this.active_mood = normalizedMood;
      this.mood_loading = true;
      this.error = null;
      try {
        return await swrFetch({
          cache_key: `${CACHE_VERSION}:discover:mood:${country}:${slug}`,
          namespace: 'moods',
          stale_ms: 12 * HOUR_MS,
          ttl_ms: 72 * HOUR_MS,
          force,
          fetcher: async () => {
            const params = { country };
            if (normalizedMood?.query) params.query = normalizedMood.query;
            if (normalizedMood?.params) params.params = normalizedMood.params;
            const { data } = await api.get(`/radio/discover/moods/${encodeURIComponent(slug)}`, {
              params,
            });
            return Array.isArray(data?.items) ? data.items : (Array.isArray(data) ? data : []);
          },
          onData: (items) => {
            this.mood_tracks = items;
          },
        });
      } catch (error) {
        this.error = error?.response?.data?.message || error?.message || 'Erro ao carregar faixas do clima.';
        throw error;
      } finally {
        this.mood_loading = false;
      }
    },

    async loadCreatorProfile({ source_type, external_id, name, force = false }) {
      if (!source_type || !external_id) return null;
      const key = `${source_type}:${external_id}`;
      this.creator_loading = true;
      this.error = null;
      try {
        return await swrFetch({
          cache_key: `${CACHE_VERSION}:discover:creator:${key}`,
          namespace: 'creator',
          stale_ms: 24 * HOUR_MS,
          ttl_ms: 7 * DAY_MS,
          force,
          fetcher: async () => {
            const { data } = await api.get(
              `/radio/discover/creators/${encodeURIComponent(source_type)}/${encodeURIComponent(external_id)}`,
              { params: name ? { name } : undefined },
            );
            return data;
          },
          onData: (profile) => {
            this.creator_profiles[key] = profile;
          },
        });
      } catch (error) {
        this.error = error?.response?.data?.message || error?.message || 'Erro ao carregar perfil do criador.';
        throw error;
      } finally {
        this.creator_loading = false;
      }
    },

    async fetchRadioUpNext(video_id, { limit = 20, force = false, timeout, throwOnError = false } = {}) {
      if (!video_id) return [];
      this.error = null;
      try {
        return await swrFetch({
          cache_key: `${CACHE_VERSION}:discover:radio:${video_id}:${limit}`,
          namespace: 'radio',
          stale_ms: 12 * HOUR_MS,
          ttl_ms: 72 * HOUR_MS,
          force,
          fetcher: async () => {
            const { data } = await api.get(`/radio/discover/radio/${encodeURIComponent(video_id)}`, {
              params: { limit },
              timeout,
            });
            return Array.isArray(data?.items) ? data.items : (Array.isArray(data) ? data : []);
          },
          onData: () => {},
        });
      } catch (error) {
        this.error = error?.response?.data?.message || error?.message || 'Erro ao carregar próximas faixas.';
        if (throwOnError) throw error;
        return [];
      }
    },

    async resolveTrack(track) {
      if (!track) return null;
      if (track.youtube_id || (track.source === 'upload' && track.storage_key)) return track;
      const title = String(track.title || '').trim();
      const artist = String(track.channel || track.artist || '').trim();
      if (!title) return null;

      const cacheKey = `${CACHE_VERSION}:resolve:track:${title.toLowerCase()}::${artist.toLowerCase()}`;
      if (inFlightTrackResolutions.has(cacheKey)) {
        return inFlightTrackResolutions.get(cacheKey);
      }

      const promise = (async () => {
        try {
          const resolved = await swrFetch({
            cache_key: cacheKey,
            namespace: 'resolve',
            stale_ms: 24 * HOUR_MS,
            ttl_ms: 7 * DAY_MS,
            fetcher: async () => {
              const { data } = await api.post('/radio/discover/resolve-track', {
                title,
                artist,
                channel: artist,
              });
              return data?.item || data || null;
            },
            onData: () => {},
          });

          if (!resolved?.youtube_id) return null;
          const merged = {
            ...track,
            youtube_id: resolved.youtube_id,
            channel: track.channel || resolved.channel || artist,
            channel_id: track.channel_id || resolved.channel_id || null,
            thumbnail: track.thumbnail || resolved.thumbnail || null,
            duration_seconds: Number(track.duration_seconds) || Number(resolved.duration_seconds) || 0,
            source: 'youtube',
          };
          return merged;
        } catch (error) {
          console.warn('[DiscoveryStore] Falha ao resolver faixa para reprodução:', error?.message || error);
          return null;
        } finally {
          inFlightTrackResolutions.delete(cacheKey);
        }
      })();

      inFlightTrackResolutions.set(cacheKey, promise);
      return promise;
    },

    async previewPodcast(show, { force = false } = {}) {
      if (!show) return null;
      const payload = {
        source_type: show.source_type === 'youtube_channel' || show.source_type === 'youtube_playlist'
          ? show.source_type
          : (show.channel_id ? 'youtube_channel' : 'rss'),
        url_or_id: show.feed_url || show.channel_id || show.url_or_id || show.source_key || null,
        feed_url: show.feed_url || null,
        itunes_id: show.itunes_id ? String(show.itunes_id) : null,
        title: show.title || null,
        author: show.author || null,
        artwork_url: show.artwork_url || show.thumbnail_url || null,
      };
      const keyPart = payload.feed_url || payload.url_or_id || payload.itunes_id || show.title || '';
      if (!keyPart) return null;

      return swrFetch({
        cache_key: `${CACHE_VERSION}:discover:podcast_preview:${String(keyPart).toLowerCase()}`,
        namespace: 'podcast_preview',
        stale_ms: 30 * 60 * 1000,
        ttl_ms: 6 * HOUR_MS,
        force,
        fetcher: async () => {
          const { data } = await api.post('/radio/podcasts/preview', payload);
          const episodes = (data?.episodes || []).map((ep) => ({
            ...ep,
            kind: 'episode',
            media_proxy_url: ep.media_proxy_url ? resolveEpisodeMediaUrl({ media_proxy_url: ep.media_proxy_url }) : null,
          }));
          return {
            ...data,
            episodes,
          };
        },
        onData: () => {},
      });
    },

    clearSearch() {
      this.search_query = '';
      this.search_type = 'all';
      this.search_results = null;
      this.search_loading = false;
    },

    clearState() {
      this.$reset();
    },
  },
});
