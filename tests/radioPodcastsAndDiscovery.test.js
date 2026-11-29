import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import process from 'node:process';
import 'fake-indexeddb/auto';
import { createServer } from 'vite';
import {
  GENOS_QUERY_KEYS,
  genos_failure_message,
  is_requested_track_playing,
  match_episode,
  match_podcast,
  parse_genos_command,
  strip_genos_query,
} from '../src/utils/genos_command.js';
import { AUDIO_PRESETS } from '../src/services/audio/audioSettings.js';

const KEY = 'k7Qp2xVn9LmR4sTw';

async function createViteTestServer() {
  return createServer({
    configFile: false,
    root: process.cwd(),
    plugins: [
      {
        name: 'stub-router',
        enforce: 'pre',
        resolveId(id) {
          if (/router(\/index(\.js)?)?$/.test(id)) return '\0router';
        },
        load(id) {
          if (id === '\0router') {
            return 'export default { push(){}, replace(){}, currentRoute:{ value:{} } };';
          }
        },
      },
    ],
    resolve: { alias: { '@': path.resolve('src') } },
    server: { middlewareMode: true },
    appType: 'custom',
    optimizeDeps: { noDiscovery: true, include: [] },
    logLevel: 'error',
  });
}

test('Dexie v30 → v31 cria stores de podcasts/discovery e preserva dados existentes', { timeout: 30000 }, async () => {
  const memory = new Map();
  globalThis.localStorage = {
    getItem: (key) => memory.get(key) ?? null,
    setItem: (key, value) => memory.set(key, String(value)),
    removeItem: (key) => memory.delete(key),
  };

  const server = await createViteTestServer();
  let db;
  try {
    ({ db } = await server.ssrLoadModule('/src/db.js'));
    await db.delete();

    const v31Tables = new Set([
      'podcast_shows',
      'podcast_subscriptions',
      'podcast_episodes',
      'episode_progress',
      'radio_collections',
      'followed_creators',
      'global_podcast_audio_cache',
      'radio_discovery_cache',
    ]);

    const old = new db.constructor(db.name);
    old.version(30).stores(
      Object.fromEntries(
        db.tables
          .filter((table) => !v31Tables.has(table.name))
          .map((table) => [
            table.name,
            [table.schema.primKey.src, ...table.schema.indexes.map((index) => index.src)].join(','),
          ]),
      ),
    );
    await old.open();
    await old.global_audio_cache.put({ youtube_id: 'legacy_yt_1', audio_blob: new Blob(['music']) });
    old.close();

    await db.open();
    assert.equal(db.verno, 31);
    for (const tableName of v31Tables) {
      assert.ok(db[tableName], `tabela ${tableName} deve existir na v31`);
    }
    assert.equal((await db.global_audio_cache.get('legacy_yt_1')).audio_blob.size, 5);

    const { radioPodcastRepository } = await server.ssrLoadModule('/src/services/localData/radioPodcastRepository.js');
    const { radioDiscoveryCacheRepository } = await server.ssrLoadModule('/src/services/localData/radioDiscoveryCacheRepository.js');
    const { radioRepository } = await server.ssrLoadModule('/src/services/localData/radioRepository.js');

    // Preservação de collection_id, channel_id e creator_id em playlists/tracks
    await radioRepository.mergeApiPlaylists([
      {
        id: 'pl-1',
        name: 'Playlist com Coleção',
        collection_id: 'col-music-1',
        created_at: '2026-11-01T10:00:00Z',
        updated_at: '2026-11-01T10:00:00Z',
        tracks: [
          {
            id: 'tr-1',
            youtube_id: 'yt_abc123',
            title: 'Faixa 1',
            channel: 'Canal 1',
            channel_id: 'ch-1',
            creator_id: 'cr-1',
            collection_id: 'col-music-1',
            duration_seconds: 180,
          },
        ],
      },
    ]);
    const playlists = await radioRepository.getLocalPlaylists();
    assert.equal(playlists[0].collection_id, 'col-music-1');
    const tracks = await radioRepository.getLocalTracks(playlists[0].local_id);
    assert.equal(tracks[0].channel_id, 'ch-1');
    assert.equal(tracks[0].creator_id, 'cr-1');
    assert.equal(tracks[0].collection_id, 'col-music-1');

    // Progresso local mais novo não pode ser sobrescrito por replaceState mais antigo (LWW)
    await radioPodcastRepository.saveEpisodeProgress('ep-1', {
      status: 'in_progress',
      position_seconds: 240,
      is_saved: true,
      updated_at: '2026-11-28T12:00:00Z',
    });

    await radioPodcastRepository.replaceState({
      collections: [
        { id: 'col-2', scope: 'podcast', name: 'Notícias', sort_order: 2 },
        { id: 'col-1', scope: 'podcast', name: 'Tech', sort_order: 1 },
      ],
      followed_creators: [{ id: 'creator-1', source_type: 'youtube', name: 'Dev Channel' }],
      subscriptions: [
        {
          show_id: 'show-1',
          collection_id: 'col-1',
          sort_order: 1,
          show: { id: 'show-1', source_type: 'rss', title: 'Podcast Tech', author: 'Ana' },
        },
      ],
      inbox: [
        {
          id: 'ep-1',
          show_id: 'show-1',
          title: 'Episódio 1',
          published_at: '2026-11-28T08:00:00Z',
          progress: {
            status: 'unplayed',
            position_seconds: 10,
            is_saved: false,
            updated_at: '2026-11-28T10:00:00Z',
          },
        },
      ],
      in_progress: [
        {
          id: 'ep-2',
          show_id: 'show-1',
          title: 'Episódio 2',
          published_at: '2026-11-28T09:00:00Z',
          status: 'in_progress',
          position_seconds: 90,
          updated_at: '2026-11-28T11:00:00Z',
        },
      ],
      saved: [
        {
          episode: { id: 'ep-3', show_id: 'show-1', title: 'Episódio 3', published_at: '2026-11-27T09:00:00Z' },
          progress: { status: 'completed', is_saved: true, updated_at: '2026-11-28T11:30:00Z' },
        },
      ],
    });

    const state = await radioPodcastRepository.getLocalState();
    assert.deepEqual(state.collections.map((c) => c.id), ['col-1', 'col-2']);
    assert.equal(state.followed_creators.length, 1);
    assert.equal(state.subscriptions[0].show.title, 'Podcast Tech');
    assert.equal(state.progress_map['ep-1'].position_seconds, 240);
    assert.equal(state.progress_map['ep-1'].is_saved, true);

    const showStats = state.shows.find((s) => s.id === 'show-1');
    assert.equal(showStats.episode_count, 3);
    assert.equal(showStats.in_progress_count, 2);
    assert.equal(showStats.completed_count, 1);
    assert.equal(showStats.saved_count, 2);

    // upsertShowAndEpisodes + getShowWithEpisodes
    await radioPodcastRepository.upsertShowAndEpisodes(
      { id: 'show-2', source_type: 'rss', title: 'História Geral', last_synced_at: '2026-11-28T12:00:00Z' },
      [
        { id: 'ep-20', title: 'Antiguidade', published_at: '2026-11-20T00:00:00Z' },
        { id: 'ep-21', title: 'Idade Média', published_at: '2026-11-25T00:00:00Z' },
      ],
    );
    const loadedShow = await radioPodcastRepository.getShowWithEpisodes('show-2');
    assert.equal(loadedShow.show.title, 'História Geral');
    assert.deepEqual(loadedShow.episodes.map((e) => e.id), ['ep-21', 'ep-20']);
    assert.equal(await radioPodcastRepository.getShowWithEpisodes('inexistente'), null);

    // LWW direto em saveEpisodeProgress
    await radioPodcastRepository.saveEpisodeProgress('ep-1', {
      position_seconds: 5,
      updated_at: '2026-11-28T09:00:00Z',
    });
    assert.equal((await radioPodcastRepository.getEpisodeProgress('ep-1')).position_seconds, 240);
    await radioPodcastRepository.saveEpisodeProgress('ep-1', {
      position_seconds: 360,
      updated_at: '2026-11-28T13:00:00Z',
    });
    assert.equal((await radioPodcastRepository.getEpisodeProgress('ep-1')).position_seconds, 360);
    assert.equal((await radioPodcastRepository.getAllEpisodeProgress()).length, 3);

    // Collections, subscriptions e creators CRUD
    await radioPodcastRepository.saveCollection({ id: 'col-3', scope: 'podcast', name: 'Ciência', sort_order: 3 });
    await radioPodcastRepository.saveSubscription({ show_id: 'show-2', collection_id: 'col-3', sort_order: 2 });
    await radioPodcastRepository.deleteCollection('col-3');
    const sub2 = await db.podcast_subscriptions.get('show-2');
    assert.equal(sub2.collection_id, null);
    await radioPodcastRepository.deleteSubscription('show-2');
    assert.equal(await db.podcast_subscriptions.get('show-2'), undefined);

    await radioPodcastRepository.saveFollowedCreator({ id: 'creator-2', source_type: 'rss', name: 'Host' });
    await radioPodcastRepository.deleteFollowedCreator('creator-2');
    assert.equal(await db.followed_creators.get('creator-2'), undefined);

    // Cache offline de áudio RSS
    const audioBlob = new Blob(['rss-mp3-bytes'], { type: 'audio/mpeg' });
    await radioPodcastRepository.savePodcastAudioBlob('ep-1', audioBlob, { show_id: 'show-1' });
    assert.equal(await radioPodcastRepository.hasPodcastAudioBlob('ep-1'), true);
    assert.equal((await radioPodcastRepository.getPodcastAudioBlob('ep-1')).size, audioBlob.size);
    assert.deepEqual(await radioPodcastRepository.listDownloadedEpisodeIds(), ['ep-1']);
    await radioPodcastRepository.deletePodcastAudioBlob('ep-1');
    assert.equal(await radioPodcastRepository.hasPodcastAudioBlob('ep-1'), false);
    assert.deepEqual(await radioPodcastRepository.listDownloadedEpisodeIds(), []);

    // Cache L1 SWR (radioDiscoveryCacheRepository)
    assert.equal(await radioDiscoveryCacheRepository.getEntry('missing'), null);
    const t0 = 1_700_000_000_000;
    await radioDiscoveryCacheRepository.setEntry('discover:trending', {
      namespace: 'discovery',
      payload: { items: [1, 2] },
      stale_ms: 1000,
      ttl_ms: 5000,
      now: t0,
    });
    await radioDiscoveryCacheRepository.setEntry('discover:news', {
      namespace: 'discovery',
      payload: { items: [3] },
      stale_ms: 1000,
      ttl_ms: 5000,
      now: t0,
    });
    await radioDiscoveryCacheRepository.setEntry('search:rock', {
      namespace: 'search',
      payload: { items: ['rock'] },
      stale_ms: 1000,
      ttl_ms: 2000,
      now: t0,
    });

    const fresh = await radioDiscoveryCacheRepository.getEntry('discover:trending', t0 + 500);
    assert.equal(fresh.state, 'fresh');
    assert.deepEqual(fresh.payload, { items: [1, 2] });

    const stale = await radioDiscoveryCacheRepository.getEntry('discover:trending', t0 + 1500);
    assert.equal(stale.state, 'stale');

    const expired = await radioDiscoveryCacheRepository.getEntry('discover:trending', t0 + 6000);
    assert.equal(expired.state, 'expired');

    await radioDiscoveryCacheRepository.pruneExpired(t0 + 2500);
    assert.equal(await radioDiscoveryCacheRepository.getEntry('search:rock', t0 + 2500), null);
    assert.ok(await radioDiscoveryCacheRepository.getEntry('discover:trending', t0 + 2500));

    await radioDiscoveryCacheRepository.invalidateKey('discover:news');
    assert.equal(await radioDiscoveryCacheRepository.getEntry('discover:news', t0), null);

    await radioDiscoveryCacheRepository.invalidateNamespace('discovery');
    assert.equal(await radioDiscoveryCacheRepository.getEntry('discover:trending', t0), null);
  } finally {
    if (db) {
      db.close();
      await db.delete();
    }
    await server.close();
  }
});

test('genos_command: novos parâmetros de podcast/episódio/retomada/fila/rádio e matchers', () => {
  for (const key of ['podcast', 'episode', 'resume', 'queue', 'radio']) {
    assert.ok(GENOS_QUERY_KEYS.includes(key));
  }
  assert.deepEqual(
    strip_genos_query({ genos: 'play', podcast: 'Nerdcast', episode: 'Ep', resume: 'podcast', queue: 'inbox', radio: 'rock', source: 'x' }),
    { source: 'x' },
  );

  assert.deepEqual(parse_genos_command({ genos: 'play', podcast: ' Nerdcast ', key: KEY, nonce: 'n2' }), {
    action: 'play', kind: 'podcast', name: 'Nerdcast', shuffle: false, key: KEY, nonce: 'n2',
  });
  assert.deepEqual(parse_genos_command({ genos: 'play', episode: ' IA na prática ', key: KEY }), {
    action: 'play', kind: 'episode', name: 'IA na prática', shuffle: false, key: KEY, nonce: '',
  });
  assert.deepEqual(parse_genos_command({ genos: 'play', resume: 'Podcast', key: KEY }), {
    action: 'play', kind: 'resume', context: 'podcast', name: 'podcast', shuffle: false, key: KEY, nonce: '',
  });
  assert.deepEqual(parse_genos_command({ genos: 'play', resume: 'music', key: KEY }), {
    action: 'play', kind: 'resume', context: 'music', name: 'music', shuffle: false, key: KEY, nonce: '',
  });
  assert.equal(parse_genos_command({ genos: 'play', resume: 'invalido', key: KEY }), null);

  assert.deepEqual(parse_genos_command({ genos: 'play', queue: 'inbox', key: KEY }), {
    action: 'play', kind: 'podcast_inbox', name: 'inbox', shuffle: false, key: KEY, nonce: '',
  });
  assert.deepEqual(parse_genos_command({ genos: 'play', queue: 'podcasts', key: KEY }), {
    action: 'play', kind: 'podcast_inbox', name: 'podcasts', shuffle: false, key: KEY, nonce: '',
  });
  assert.equal(parse_genos_command({ genos: 'play', queue: 'outra', key: KEY }), null);

  assert.deepEqual(parse_genos_command({ genos: 'play', radio: 'current', key: KEY }), {
    action: 'play', kind: 'radio', name: 'current', shuffle: false, key: KEY, nonce: '',
  });

  const shows = [
    { id: 's1', title: 'NerdCast', author: 'Jovem Nerd' },
    { id: 's2', title: 'Café da Manhã', author: 'Folha de S.Paulo' },
    { id: 's3', title: 'NerdCast Empreendedor', author: 'Jovem Nerd' },
  ];
  assert.equal(match_podcast(shows, 'nerdcast')?.id, 's1');
  assert.equal(match_podcast(shows, 'cafe da manha')?.id, 's2');
  assert.equal(match_podcast(shows, 'folha de s paulo')?.id, 's2');
  assert.equal(match_podcast(shows, 'desconhecido'), null);

  const episodes = [
    { id: 'e1', title: 'Futuro da IA', show_title: 'Podcast Tech' },
    { id: 'e2', title: 'Futuro da IA', show_title: 'Café da Manhã' },
    { id: 'e3', title: 'História de Roma', show_title: 'NerdCast' },
  ];
  assert.equal(match_episode(episodes, 'historia de roma')?.id, 'e3');
  assert.equal(match_episode(episodes, 'futuro da ia cafe da manha')?.id, 'e2');
  assert.equal(match_episode(episodes, 'futuro da ia', { prefer: (ep) => ep.id === 'e2' })?.id, 'e2');
  assert.equal(match_episode(episodes, 'inexistente'), null);

  const podcastPlayer = {
    active_context: 'podcast',
    is_loading: false,
    player_mode: 'native',
    current_episode: { id: 'ep-rss-1', youtube_id: null },
    native_audio_instance: { paused: false, ended: false, readyState: 4 },
  };
  assert.equal(is_requested_track_playing(podcastPlayer, 'ep-rss-1'), true);
  assert.equal(is_requested_track_playing(podcastPlayer, 'ep-outro'), false);

  const ytPodcastPlayer = {
    active_context: 'podcast',
    is_loading: false,
    player_mode: 'youtube',
    current_episode: { id: 'ep-yt-1', youtube_id: 'yt_999' },
    yt_player_instance: { getPlayerState: () => 1, getVideoData: () => ({ video_id: 'yt_999' }) },
  };
  assert.equal(is_requested_track_playing(ytPodcastPlayer, 'ep-yt-1'), true);
  assert.equal(is_requested_track_playing(ytPodcastPlayer, 'yt_999'), true);

  assert.match(genos_failure_message('podcast_not_found', 'NerdCast'), /NerdCast/);
  assert.match(genos_failure_message('podcast_empty', 'NerdCast'), /episódios/);
  assert.match(genos_failure_message('episode_not_found', 'Ep 1'), /episódio/);
  assert.match(genos_failure_message('radio_failed', 'Rock'), /rádio/);
});

test('audioSettings inclui preset podcast e MediaSessionManager suporta episódios e seek +/-', async () => {
  const podcastPreset = AUDIO_PRESETS.find((preset) => preset.id === 'podcast');
  assert.deepEqual(podcastPreset, {
    id: 'podcast',
    label: 'Podcast (Voz + Conforto)',
    bands: { bass: -4, mid: 4, treble: -1 },
    night_mode: true,
  });

  const registered = new Map();
  Object.defineProperty(globalThis, 'navigator', {
    value: {
      mediaSession: {
        setActionHandler(action, handler) {
          registered.set(action, handler);
        },
      },
    },
    configurable: true,
  });
  globalThis.MediaMetadata = class {
    constructor(value) {
      Object.assign(this, value);
    }
  };

  const manager = (await import('../src/services/MediaSessionManager.js')).default;
  manager.set_metadata(
    { title: 'Episódio 42', show_title: 'Podcast Tech', thumbnail_url: 'https://img.example/cover.png' },
    'native',
    'podcast',
  );
  assert.equal(navigator.mediaSession.metadata.title, 'Episódio 42');
  assert.equal(navigator.mediaSession.metadata.artist, 'Podcast Tech');
  assert.equal(navigator.mediaSession.metadata.album, 'Kadem Queue · native');
  assert.equal(navigator.mediaSession.metadata.artwork[0].src, 'https://img.example/cover.png');

  const onSeekBackward = () => {};
  const onSeekForward = () => {};
  manager.set_action_handlers({ onSeekBackward, onSeekForward });
  assert.equal(registered.get('seekbackward'), onSeekBackward);
  assert.equal(registered.get('seekforward'), onSeekForward);
});
