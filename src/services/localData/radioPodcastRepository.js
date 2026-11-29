import { db, runDbOperation } from '../../db';
import { captureSyncSession, assertSyncSession } from '../../utils/syncState';

const DB_ERROR_OPTIONS = {
  userMessage: 'Não foi possível acessar os dados locais de podcasts.',
};

function parseTimestamp(value) {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim()) {
    const parsed = Date.parse(value);
    if (!Number.isNaN(parsed)) return parsed;
  }
  return null;
}

function isLocalProgressNewer(existing, incoming) {
  const existingMs = parseTimestamp(existing?.updated_at);
  const incomingMs = parseTimestamp(incoming?.updated_at);
  return existingMs != null && incomingMs != null && existingMs > incomingMs;
}

function sortByOrder(items) {
  return [...items].sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0));
}

function sortEpisodesDesc(episodes) {
  return [...episodes].sort((a, b) => {
    const aMs = parseTimestamp(a?.published_at) ?? 0;
    const bMs = parseTimestamp(b?.published_at) ?? 0;
    return bMs - aMs;
  });
}

function toPlainCloneable(value) {
  if (value == null || typeof value !== 'object') return value;
  try {
    return JSON.parse(JSON.stringify(value));
  } catch {
    return value;
  }
}

async function mergePutTable(table, items, keyField = 'id') {
  const valid = items
    .filter((item) => item && item[keyField] != null)
    .map((item) => toPlainCloneable(item));
  if (!valid.length) return [];

  const deduped = new Map();
  for (const item of valid) {
    const key = item[keyField];
    const prev = deduped.get(key);
    deduped.set(key, prev ? { ...prev, ...item } : item);
  }

  const keys = [...deduped.keys()];
  const existingList = await table.bulkGet(keys);
  const merged = keys.map((key, index) => {
    const existing = existingList[index];
    return toPlainCloneable(existing ? { ...existing, ...deduped.get(key) } : deduped.get(key));
  });

  await table.bulkPut(merged);
  return merged;
}

async function mergeProgressLww(progressItems) {
  const valid = progressItems.filter((item) => item && item.episode_id != null);
  if (!valid.length) return [];

  const deduped = new Map();
  for (const item of valid) {
    const prev = deduped.get(item.episode_id);
    if (!prev || !isLocalProgressNewer(prev, item)) {
      deduped.set(item.episode_id, prev ? { ...prev, ...item } : item);
    }
  }

  const keys = [...deduped.keys()];
  const existingList = await db.episode_progress.bulkGet(keys);
  const toPut = [];
  const results = [];

  for (let i = 0; i < keys.length; i++) {
    const existing = existingList[i];
    const incoming = deduped.get(keys[i]);
    if (existing && isLocalProgressNewer(existing, incoming)) {
      results.push(existing);
      continue;
    }
    const next = {
      ...existing,
      ...incoming,
      episode_id: keys[i],
      updated_at: incoming.updated_at || existing?.updated_at || new Date().toISOString(),
    };
    toPut.push(next);
    results.push(next);
  }

  if (toPut.length) {
    await db.episode_progress.bulkPut(toPut);
  }
  return results;
}

function extractItemEntities(item) {
  if (!item || typeof item !== 'object') return {};

  const rawEp = item.episode && typeof item.episode === 'object' ? item.episode : item;
  const rawShow = item.show || rawEp.show || null;
  const rawProgress = item.progress && typeof item.progress === 'object' ? item.progress : null;

  const show = rawShow && rawShow.id != null ? rawShow : null;
  const episodeId = rawEp.id ?? rawProgress?.episode_id ?? item.episode_id ?? null;

  let episode = null;
  if (rawEp && rawEp.id != null) {
    const { show: _s, progress: _p, ...epFields } = rawEp;
    episode = {
      ...epFields,
      show_id: epFields.show_id ?? show?.id ?? item.show_id ?? null,
    };
  }

  const hasProgressFields = rawProgress
    || item.status !== undefined
    || item.position_seconds !== undefined
    || item.is_saved !== undefined
    || item.last_played_at !== undefined;

  let progress = null;
  if (episodeId != null && hasProgressFields) {
    const src = rawProgress || item;
    progress = {
      episode_id: episodeId,
      ...(src.status !== undefined ? { status: src.status } : {}),
      ...(src.position_seconds !== undefined ? { position_seconds: src.position_seconds } : {}),
      ...(src.duration_seconds !== undefined ? { duration_seconds: src.duration_seconds } : {}),
      ...(src.is_saved !== undefined ? { is_saved: !!src.is_saved } : {}),
      ...(src.last_played_at !== undefined ? { last_played_at: src.last_played_at } : {}),
      ...(src.completed_at !== undefined ? { completed_at: src.completed_at } : {}),
      updated_at: src.updated_at || new Date().toISOString(),
    };
  }

  return { show, episode, progress };
}

function buildShowCounts(episodes, progressMap) {
  const countsByShow = new Map();
  const ensure = (showId) => {
    if (!countsByShow.has(showId)) {
      countsByShow.set(showId, {
        episode_count: 0,
        unplayed_count: 0,
        in_progress_count: 0,
        completed_count: 0,
        saved_count: 0,
      });
    }
    return countsByShow.get(showId);
  };

  for (const ep of episodes) {
    if (!ep?.show_id) continue;
    const stats = ensure(ep.show_id);
    stats.episode_count += 1;
    const prog = progressMap[ep.id];
    if (prog?.is_saved) stats.saved_count += 1;
    if (prog?.status === 'completed') stats.completed_count += 1;
    else if (prog?.status === 'in_progress') stats.in_progress_count += 1;
    else stats.unplayed_count += 1;
  }
  return countsByShow;
}

export const radioPodcastRepository = {
  async replaceState({ collections, subscriptions, followed_creators, inbox, in_progress, saved } = {}) {
    const isCurrent = captureSyncSession();
    return runDbOperation(() => db.transaction(
      'rw',
      [
        db.radio_collections,
        db.podcast_shows,
        db.podcast_subscriptions,
        db.podcast_episodes,
        db.episode_progress,
        db.followed_creators,
      ],
      async () => {
        assertSyncSession(isCurrent);

        const showsToMerge = [];
        const episodesToMerge = [];
        const progressToMerge = [];

        if (Array.isArray(collections)) {
          await db.radio_collections.clear();
          const validCollections = collections.filter((col) => col && col.id != null);
          if (validCollections.length) await db.radio_collections.bulkPut(validCollections);
        }

        if (Array.isArray(followed_creators)) {
          await db.followed_creators.clear();
          const validCreators = followed_creators.filter((creator) => creator && creator.id != null);
          if (validCreators.length) await db.followed_creators.bulkPut(validCreators);
        }

        if (Array.isArray(subscriptions)) {
          await db.podcast_subscriptions.clear();
          const cleanSubs = [];
          for (const sub of subscriptions) {
            if (!sub) continue;
            if (sub.show && sub.show.id != null) showsToMerge.push(sub.show);
            const show_id = sub.show_id ?? sub.show?.id;
            if (show_id == null) continue;
            const { show: _s, ...subFields } = sub;
            cleanSubs.push({
              ...subFields,
              show_id,
              collection_id: subFields.collection_id ?? null,
              sort_order: subFields.sort_order ?? 0,
            });
          }
          if (cleanSubs.length) await db.podcast_subscriptions.bulkPut(cleanSubs);
        }

        const feedItems = [
          ...(Array.isArray(inbox) ? inbox : []),
          ...(Array.isArray(in_progress) ? in_progress : []),
          ...(Array.isArray(saved) ? saved : []),
        ];
        for (const item of feedItems) {
          const { show, episode, progress } = extractItemEntities(item);
          if (show) showsToMerge.push(show);
          if (episode) episodesToMerge.push(episode);
          if (progress) progressToMerge.push(progress);
        }

        if (showsToMerge.length) await mergePutTable(db.podcast_shows, showsToMerge, 'id');
        if (episodesToMerge.length) await mergePutTable(db.podcast_episodes, episodesToMerge, 'id');
        if (progressToMerge.length) await mergeProgressLww(progressToMerge);

        assertSyncSession(isCurrent);
      },
    ), DB_ERROR_OPTIONS);
  },

  async getLocalState() {
    return runDbOperation(async () => {
      const [collections, subscriptions, followed_creators, shows, episodes, progressRows] = await Promise.all([
        db.radio_collections.toArray(),
        db.podcast_subscriptions.toArray(),
        db.followed_creators.toArray(),
        db.podcast_shows.toArray(),
        db.podcast_episodes.toArray(),
        db.episode_progress.toArray(),
      ]);

      const progress_map = Object.fromEntries(progressRows.map((row) => [row.episode_id, row]));
      const countsByShow = buildShowCounts(episodes, progress_map);
      const emptyCounts = {
        episode_count: 0,
        unplayed_count: 0,
        in_progress_count: 0,
        completed_count: 0,
        saved_count: 0,
      };

      const enrichedShows = shows.map((show) => ({
        ...show,
        ...(countsByShow.get(show.id) || emptyCounts),
      }));
      const showsById = new Map(enrichedShows.map((show) => [show.id, show]));

      const enrichedSubscriptions = sortByOrder(subscriptions).map((sub) => ({
        ...sub,
        show: showsById.get(sub.show_id) || null,
      }));

      return {
        collections: sortByOrder(collections),
        subscriptions: enrichedSubscriptions,
        followed_creators,
        shows: enrichedShows,
        episodes: sortEpisodesDesc(episodes),
        progress_map,
      };
    }, DB_ERROR_OPTIONS);
  },

  async upsertShowAndEpisodes(show, episodes = []) {
    return runDbOperation(() => db.transaction('rw', db.podcast_shows, db.podcast_episodes, async () => {
      let savedShow = null;
      if (show && show.id != null) {
        const [mergedShow] = await mergePutTable(db.podcast_shows, [show], 'id');
        savedShow = mergedShow ?? null;
      }

      let savedEpisodes = [];
      if (Array.isArray(episodes) && episodes.length) {
        const normalized = episodes
          .filter((ep) => ep && ep.id != null)
          .map((ep) => ({
            ...ep,
            show_id: ep.show_id ?? show?.id ?? null,
          }));
        savedEpisodes = await mergePutTable(db.podcast_episodes, normalized, 'id');
      }

      return { show: savedShow, episodes: sortEpisodesDesc(savedEpisodes) };
    }), DB_ERROR_OPTIONS);
  },

  async getShowWithEpisodes(show_id) {
    if (!show_id) return null;
    return runDbOperation(async () => {
      const [show, rawEpisodes] = await Promise.all([
        db.podcast_shows.get(show_id),
        db.podcast_episodes.where('show_id').equals(show_id).toArray(),
      ]);

      if (!show && rawEpisodes.length === 0) return null;

      const episodes = sortEpisodesDesc(rawEpisodes);
      const episodeIds = episodes.map((ep) => ep.id);
      const progressRows = episodeIds.length ? await db.episode_progress.bulkGet(episodeIds) : [];
      const progress_map = {};
      for (const row of progressRows) {
        if (row) progress_map[row.episode_id] = row;
      }

      return {
        show: show ?? null,
        episodes,
        progress_map,
      };
    }, DB_ERROR_OPTIONS);
  },

  async saveSubscription(sub) {
    if (!sub) return null;
    const show_id = sub.show_id ?? sub.show?.id;
    if (show_id == null) return null;

    return runDbOperation(() => db.transaction('rw', db.podcast_shows, db.podcast_subscriptions, async () => {
      if (sub.show && sub.show.id != null) {
        await mergePutTable(db.podcast_shows, [sub.show], 'id');
      }
      const { show: _s, ...subFields } = sub;
      const payload = toPlainCloneable({
        ...subFields,
        show_id,
        collection_id: subFields.collection_id ?? null,
        sort_order: subFields.sort_order ?? 0,
      });
      await db.podcast_subscriptions.put(payload);
      return payload;
    }), DB_ERROR_OPTIONS);
  },

  async deleteSubscription(show_id) {
    if (!show_id) return;
    return runDbOperation(() => db.podcast_subscriptions.delete(show_id), DB_ERROR_OPTIONS);
  },

  async saveEpisodeProgress(episode_id, progress = {}) {
    if (!episode_id) return null;
    return runDbOperation(() => db.transaction('rw', db.episode_progress, async () => {
      const existing = await db.episode_progress.get(episode_id);
      const incoming = {
        ...progress,
        episode_id,
        updated_at: progress?.updated_at || new Date().toISOString(),
      };
      if (existing && isLocalProgressNewer(existing, incoming)) {
        return existing;
      }
      const next = toPlainCloneable({
        ...existing,
        ...incoming,
        episode_id,
      });
      await db.episode_progress.put(next);
      return next;
    }), DB_ERROR_OPTIONS);
  },

  async getEpisodeProgress(episode_id) {
    if (!episode_id) return null;
    return runDbOperation(async () => (await db.episode_progress.get(episode_id)) ?? null, DB_ERROR_OPTIONS);
  },

  async getAllEpisodeProgress() {
    return runDbOperation(() => db.episode_progress.toArray(), DB_ERROR_OPTIONS);
  },

  async saveCollection(col) {
    if (!col || col.id == null) return null;
    return runDbOperation(async () => {
      const plain = toPlainCloneable(col);
      await db.radio_collections.put(plain);
      return plain;
    }, DB_ERROR_OPTIONS);
  },

  async deleteCollection(id) {
    if (!id) return;
    return runDbOperation(() => db.transaction('rw', db.radio_collections, db.podcast_subscriptions, async () => {
      await db.podcast_subscriptions.where('collection_id').equals(id).modify({ collection_id: null });
      await db.radio_collections.delete(id);
    }), DB_ERROR_OPTIONS);
  },

  async saveFollowedCreator(creator) {
    if (!creator || creator.id == null) return null;
    return runDbOperation(async () => {
      const plain = toPlainCloneable(creator);
      await db.followed_creators.put(plain);
      return plain;
    }, DB_ERROR_OPTIONS);
  },

  async deleteFollowedCreator(id) {
    if (!id) return;
    return runDbOperation(() => db.followed_creators.delete(id), DB_ERROR_OPTIONS);
  },

  async savePodcastAudioBlob(episode_id, blob, meta = {}) {
    if (!episode_id) {
      throw new Error('episode_id é obrigatório para salvar áudio de podcast.');
    }
    if (!blob) {
      throw new Error('Tentativa de salvar blob de áudio nulo ou indefinido.');
    }
    const record = {
      ...meta,
      episode_id,
      audio_blob: blob,
      size_bytes: meta.size_bytes ?? blob.size ?? null,
      mime_type: meta.mime_type ?? (blob.type || null),
      created_at: meta.created_at || new Date().toISOString(),
    };
    return runDbOperation(async () => {
      await db.global_podcast_audio_cache.put(record);
      return record;
    }, DB_ERROR_OPTIONS);
  },

  async getPodcastAudioBlob(episode_id) {
    if (!episode_id) return null;
    return runDbOperation(async () => {
      const record = await db.global_podcast_audio_cache.get(episode_id);
      return record ? record.audio_blob : null;
    }, DB_ERROR_OPTIONS);
  },

  async hasPodcastAudioBlob(episode_id) {
    if (!episode_id) return false;
    return runDbOperation(async () => {
      const count = await db.global_podcast_audio_cache.where('episode_id').equals(episode_id).count();
      return count > 0;
    }, DB_ERROR_OPTIONS);
  },

  async deletePodcastAudioBlob(episode_id) {
    if (!episode_id) return;
    return runDbOperation(() => db.global_podcast_audio_cache.delete(episode_id), DB_ERROR_OPTIONS);
  },

  async listDownloadedEpisodeIds() {
    return runDbOperation(async () => {
      const rows = await db.global_podcast_audio_cache.toArray();
      return rows.map((row) => row.episode_id);
    }, DB_ERROR_OPTIONS);
  },
};
