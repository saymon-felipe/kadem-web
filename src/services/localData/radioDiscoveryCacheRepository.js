import { db, runDbOperation } from '../../db';

const DB_ERROR_OPTIONS = {
  userMessage: 'Não foi possível acessar o cache local de descoberta da rádio.',
};

function computeEntryState(entry, now = Date.now()) {
  if (now >= entry.expires_at) return 'expired';
  if (now >= entry.stale_at) return 'stale';
  return 'fresh';
}

export const radioDiscoveryCacheRepository = {
  async getEntry(cache_key, now = Date.now()) {
    if (!cache_key) return null;
    return runDbOperation(async () => {
      const entry = await db.radio_discovery_cache.get(cache_key);
      if (!entry) return null;
      return {
        payload: entry.payload,
        fetched_at: entry.fetched_at,
        stale_at: entry.stale_at,
        expires_at: entry.expires_at,
        state: computeEntryState(entry, now),
      };
    }, DB_ERROR_OPTIONS);
  },

  async setEntry(cache_key, { namespace = 'default', payload, stale_ms = 60_000, ttl_ms = 300_000, now = Date.now() } = {}) {
    if (!cache_key) return null;
    const fetched_at = now;
    const stale_at = fetched_at + Math.max(0, Number(stale_ms) || 0);
    const expires_at = fetched_at + Math.max(0, Number(ttl_ms) || 0);
    const record = {
      cache_key,
      namespace,
      payload,
      fetched_at,
      stale_at,
      expires_at,
    };
    return runDbOperation(async () => {
      await db.radio_discovery_cache.put(record);
      return record;
    }, DB_ERROR_OPTIONS);
  },

  async invalidateKey(cache_key) {
    if (!cache_key) return;
    return runDbOperation(() => db.radio_discovery_cache.delete(cache_key), DB_ERROR_OPTIONS);
  },

  async invalidateNamespace(namespace) {
    if (!namespace) return 0;
    return runDbOperation(
      () => db.radio_discovery_cache.where('namespace').equals(namespace).delete(),
      DB_ERROR_OPTIONS,
    );
  },

  async pruneExpired(now = Date.now()) {
    return runDbOperation(
      () => db.radio_discovery_cache.where('expires_at').belowOrEqual(now).delete(),
      DB_ERROR_OPTIONS,
    );
  },
};
