import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import process from 'node:process';
import 'fake-indexeddb/auto';
import { createServer } from 'vite';
import vue from '@vitejs/plugin-vue';
import { createPinia, setActivePinia } from 'pinia';
import { readSyncTimestamp, writeSyncTimestamp, normalizeSyncCursor } from '../src/utils/syncState.js';
import { normalizeWindowStates } from '../src/utils/windowState.js';

async function withModules(run) {
  const storage = new Map();
  globalThis.localStorage = { getItem: key => storage.get(key) ?? null, setItem: (key, value) => storage.set(key, String(value)), removeItem: key => storage.delete(key) };
  globalThis.Audio = class { play() {} pause() {} addEventListener() {} removeEventListener() {} };
  const server = await createServer({ configFile: false, root: process.cwd(),
    plugins: [{ name: 'stub-router', enforce: 'pre', resolveId(id) { if (/router(\/index(\.js)?)?$/.test(id)) return '\0stub-router'; }, load(id) { if (id === '\0stub-router') return 'export default { push() {}, currentRoute: { value: {} } };'; } }, vue()],
    resolve: { alias: { '@': path.resolve('src') } }, server: { middlewareMode: true, hmr: false }, appType: 'custom', optimizeDeps: { noDiscovery: true, include: [] }, logLevel: 'error' });
  let db;
  try {
    ({ db } = await server.ssrLoadModule('/src/db.js'));
    setActivePinia(createPinia());
    const { useAuthStore } = await server.ssrLoadModule('/src/stores/auth.js');
    useAuthStore().user = { id: 'module-recovery-test' };
    const { api } = await server.ssrLoadModule('/src/plugins/api.js');
    await run({ server, db, api, storage });
  } finally { db?.close(); await server.close(); }
}

test('cursores escalares inválidos e janelas salvas corrompidas recebem valores seguros', () => {
  const previous = globalThis.localStorage;
  try {
    for (const timestamp of ['null', 'undefined', 'sem data', '']) {
      globalThis.localStorage = { getItem: () => timestamp };
      assert.equal(readSyncTimestamp('cursor'), null);
    }
    globalThis.localStorage = { getItem() { throw new Error('Bloqueado'); }, setItem() { throw new Error('Cheio'); } };
    assert.equal(readSyncTimestamp('cursor'), null);
    assert.equal(writeSyncTimestamp('cursor', '2026-10-14T15:00:00.000Z'), '2026-10-14T15:00:00.000Z');
    assert.equal(normalizeSyncCursor('NaN'), 0);
    assert.equal(normalizeSyncCursor(-1), 0);
    assert.equal(normalizeSyncCursor(12), 12);
    assert.deepEqual(normalizeWindowStates(null), {});
    const restored = normalizeWindowStates({ user: { openWindows: { bad: null, valid: { componentId: 'ProductivityWindow', position: null, size: null, previousSize: {}, zIndex: NaN } }, windowPrefs: { bad: null, valid: { size: { width: -1 }, pos: {} } } } });
    assert.equal(restored.user.openWindows.bad, undefined);
    assert.deepEqual(restored.user.openWindows.valid.position, { x: 50, y: 100 });
    assert.deepEqual(restored.user.openWindows.valid.size, { width: 900, height: 600 });
    assert.deepEqual(restored.user.openWindows.valid.previousSize, { width: 900, height: 600 });
    assert.deepEqual(restored.user.windowPrefs.bad, { pos: { x: 100, y: 100 }, size: { width: 500, height: 400 }, isMaximized: false });
    assert.deepEqual(restored.user.windowPrefs.valid.size, { width: 400, height: 400 });
  } finally { globalThis.localStorage = previous; }
});

test('Nexo rejeita respostas nulas sem apagar categorias, movimentos, orçamento ou investimentos', () => withModules(async ({ server, db, api }) => {
  const { financeService: service } = await server.ssrLoadModule('/src/services/financeService.js');
  const tables = ['finance_categories', 'finance_macro_categories', 'finance_transactions', 'finance_connections', 'finance_budget_groups', 'finance_budgets', 'finance_investment_goals', 'finance_investment_events'];
  for (const table of tables) await db[table].clear();
  const categoryId = await db.finance_categories.add({ id: 1, name: 'Preservada', pending_sync: false });
  await db.finance_macro_categories.add({ id: 2, name: 'Geral', pending_sync: false });
  await db.finance_transactions.add({ id: 3, description: 'Movimento salvo', transaction_date: '2026-10-14', amount: 10, pending_sync: false });
  await db.finance_connections.add({ id: 4, name: 'Conexão salva' });
  await db.finance_budget_groups.add({ id: 5, month: '2026-10', name: 'Orçamento salvo' });
  await db.finance_investment_goals.add({ id: 6, name: 'Meta salva', pending_sync: false });
  await db.finance_investment_events.add({ id: 7, amount: 10, event_date: '2026-10-14', pending_sync: false });
  api.get = async () => ({ data: null });
  await service.getCategories(); await service.getMacroCategories(); await service.listTransactions({ month: '2026-10' });
  await service.getConnections(); await service.getBudgets({ month: '2026-10' }); await service.getInvestments({ month: '2026-10' });
  for (const table of tables.filter(table => table !== 'finance_budgets')) assert.equal(await db[table].count(), 1, table);
  assert.equal((await db.finance_categories.get(categoryId)).name, 'Preservada');
  api.get = async () => ({ data: [] });
  await service.getCategories();
  assert.equal(await db.finance_categories.count(), 0, 'Uma lista vazia válida ainda pode ser aplicada');
}));

test('delta de rádio preserva playlists não alteradas e respostas inválidas não removem dados', () => withModules(async ({ server, db }) => {
  const { radioRepository: repo } = await server.ssrLoadModule('/src/services/localData/radioRepository.js');
  await db.playlists.clear(); await db.tracks.clear();
  await db.playlists.add({ id: 1, name: 'Atualizada' });
  const retained = await db.playlists.add({ id: 2, name: 'Não alterada' });
  const trackId = await db.tracks.add({ id: 20, playlist_local_id: retained, title: 'Faixa preservada' });
  await repo.mergeApiPlaylists([{ id: 1, name: 'Novo nome', tracks: [] }], { isDelta: true });
  assert.equal((await db.playlists.get(retained)).name, 'Não alterada');
  assert.equal((await db.tracks.get(trackId)).title, 'Faixa preservada');
  await assert.rejects(repo.mergeApiPlaylists(null), /inválida/);
  await assert.rejects(repo.mergeApiPlaylists([{ id: 1, tracks: null }]), /inválida/);
  assert.equal(await db.playlists.count(), 2);
  const { invalidateSyncSession } = await server.ssrLoadModule('/src/utils/syncState.js');
  const invalidate = () => { invalidateSyncSession(); };
  db.playlists.hook('updating', invalidate);
  try { await assert.rejects(repo.mergeApiPlaylists([{ id: 1, name: 'Não deve entrar' }], { isDelta: true }), /troca de sessão/); }
  finally { db.playlists.hook('updating').unsubscribe(invalidate); }
  assert.equal((await db.playlists.where('id').equals(1).first()).name, 'Novo nome');
}));

test('projetos, rádio e cofre ignoram respostas recebidas depois da troca de sessão', () => withModules(async ({ server, db, api }) => {
  const { invalidateSyncSession } = await server.ssrLoadModule('/src/utils/syncState.js');
  const { useProjectStore } = await server.ssrLoadModule('/src/stores/projects.js');
  const { useRadioStore } = await server.ssrLoadModule('/src/stores/radio.js');
  const { useVaultStore } = await server.ssrLoadModule('/src/stores/vault.js');
  for (const [store, pull, table] of [[useProjectStore(), 'pullProjects', 'projects'], [useRadioStore(), 'pullPlaylists', 'playlists'], [useVaultStore(), 'pullAccounts', 'accounts']]) {
    await db[table].clear();
    let release; let started;
    const requestStarted = new Promise(resolve => { started = resolve; });
    api.get = () => new Promise(resolve => { release = resolve; started(); });
    const operation = store[pull]();
    await requestStarted;
    invalidateSyncSession();
    release({ data: { items: [{ id: 100, name: 'Resposta antiga', data: 'ciphertext', tracks: [] }], server_timestamp: '2026-10-14T15:00:00.000Z' } });
    await operation;
    assert.equal(await db[table].count(), 0, table);
  }
}));

test('preferências remotas preservam a navegação local e descartam uma fila inválida', () => withModules(async ({ server, api }) => {
  const { usePlayerStore } = await server.ssrLoadModule('/src/stores/player.js');
  const player = usePlayerStore();
  player.queue = [{ youtube_id: 'preservada' }];
  let respond;
  api.get = () => new Promise(resolve => { respond = resolve; });
  player.setActiveApp('kadem_nexo');
  const pull = player.pullPlayerState();
  player.setActiveApp('kadem_health');
  respond({ data: { queue: { inválida: true }, active_app: 'kadem_nexo', is_shuffle: true } });
  await pull;
  assert.equal(player.active_app, 'kadem_health');
  assert.equal(player.is_shuffle, true);

  player.setActiveApp(null);
  api.get = async () => ({ data: { active_app: 'radio_flow' } });
  await player.pullPlayerState();
  assert.equal(player.queue[0].youtube_id, 'preservada');
  assert.equal(player.active_app, null);
}));

test('semelhantes ficam por playlist e entram na fila ativa sem reiniciar a música', () => withModules(async ({ server }) => {
  const { usePlayerStore } = await server.ssrLoadModule('/src/stores/player.js');
  const { useRadioStore } = await server.ssrLoadModule('/src/stores/radio.js');
  const player = usePlayerStore();
  const radio = useRadioStore();
  const track = youtube_id => ({ youtube_id });
  const originals = ['atual', 'proxima', 'terceira', 'quarta'].map(track);
  const suggestions = ['nova-1', 'nova-2', 'proxima', 'nova-1'].map(track);
  const ids = items => items.map(item => item.youtube_id);
  player.syncState = () => {};
  player.current_playlist = { local_id: 7 };
  player.current_music = originals[0];
  player.is_playing = true;
  player.queue = [track('manual'), ...originals.slice(1)];
  radio.applyRemotePlaylistSimilar(player.current_playlist, { enabled: true, tracks: suggestions });
  radio.$reset();
  assert.equal(radio.playlistSimilar(7).enabled, true);
  assert.equal(radio.playlistSimilar(8), null);

  const playlist = radio.playlistWithSimilar(7, originals);
  player.add_playlist_suggestions(8, playlist);
  assert.deepEqual(ids(player.queue), ['manual', 'proxima', 'terceira', 'quarta']);
  player.add_playlist_suggestions(7, playlist);
  player.add_playlist_suggestions(7, playlist);
  assert.deepEqual(ids(player.queue), ['manual', 'proxima', 'nova-1', 'terceira', 'quarta', 'nova-2']);
  assert.equal(player.queue[2].is_suggested, true);
  assert.equal(player.current_music.youtube_id, 'atual');
  assert.equal(player.is_playing, true);

  player.update_playlist_suggestions(7, 'nova-1', track('nova-1'));
  player.update_playlist_suggestions(7);
  assert.deepEqual(ids(player.queue), ['manual', 'proxima', 'nova-1', 'terceira', 'quarta']);
  player.is_shuffle = true;
  const random = Math.random;
  try {
    Math.random = () => 0;
    player.add_playlist_suggestions(7, playlist);
  } finally { Math.random = random; }
  assert.deepEqual(ids(player.queue), ['nova-2', 'manual', 'proxima', 'nova-1', 'terceira', 'quarta']);
}));

test('troca uma sugestão sincronizada na fila e deixa a faixa atual tocar', () => withModules(async ({ server, api }) => {
  const { usePlayerStore } = await server.ssrLoadModule('/src/stores/player.js');
  const { useRadioStore } = await server.ssrLoadModule('/src/stores/radio.js');
  const player = usePlayerStore();
  const radio = useRadioStore();
  const playlist = { id: 3, local_id: 7 };
  const track = youtube_id => ({ youtube_id });
  const tracks = [track('salva')];
  const preference = radio.applyRemotePlaylistSimilar(playlist, {
    enabled: true, tracks: [track('anterior'), track('outra')],
  });
  player.syncState = () => {};
  player.current_music = preference.tracks[0];
  player.queue = [tracks[0], ...preference.tracks];

  api.put = async (url, body, options) => {
    assert.equal(url, '/radio/playlists/3/similar');
    assert.deepEqual(body, { replace: 'anterior' });
    assert.ok(options.timeout > 15000);
    return { data: { enabled: true, tracks: preference.tracks, replacement_status: 'timeout' } };
  };
  assert.equal(await radio.replacePlaylistSimilar(playlist, tracks, 'anterior'), 'timeout');
  assert.deepEqual(radio.playlistSimilar(7).tracks.map(item => item.youtube_id), ['anterior', 'outra']);
  assert.deepEqual(player.queue.map(item => item.youtube_id), ['salva', 'anterior', 'outra']);

  api.put = async () => {
    return { data: { enabled: true, tracks: [track('substituta'), track('outra')], replaced_with: 'substituta' } };
  };
  assert.equal(await radio.replacePlaylistSimilar(playlist, tracks, 'anterior'), 'replaced');
  assert.deepEqual(radio.playlistSimilar(7).tracks.map(item => item.youtube_id), ['substituta', 'outra']);
  assert.deepEqual(player.queue.map(item => item.youtube_id), ['salva', 'substituta', 'outra']);
  assert.equal(player.current_music.youtube_id, 'anterior');
}));

test('preferências do servidor que chegam depois de um play desta aba não trocam faixa, fila nem app ativo', () => withModules(async ({ server, api }) => {
  const { usePlayerStore } = await server.ssrLoadModule('/src/stores/player.js');
  const player = usePlayerStore();
  player.current_music = { youtube_id: 'pedida-pelo-genos', title: 'Pedida' };
  player.queue = [{ youtube_id: 'seguinte' }];
  player.active_app = 'radio_flow';
  let release; let started;
  const requestStarted = new Promise(resolve => { started = resolve; });
  api.get = () => new Promise(resolve => { release = resolve; started(); });
  const pull = player.pullPlayerState();
  await requestStarted;
  // Comando do Genos tocou algo enquanto as preferências estavam a caminho.
  player.local_play_epoch += 1;
  player.is_playing = true;
  let restored = false;
  player.restorePlayerConnection = async () => { restored = true; };
  release({ data: { active_app: 'kadem_nexo', queue: [{ youtube_id: 'antiga' }], is_shuffle: true, current_track_id: 999 } });
  await pull;
  assert.equal(player.active_app, 'radio_flow');
  assert.equal(player.current_music.youtube_id, 'pedida-pelo-genos');
  assert.equal(player.queue[0].youtube_id, 'seguinte');
  assert.equal(player.is_shuffle, false);
  assert.equal(player.is_playing, true);
  assert.equal(restored, false);
  assert.equal(player.is_initialized, true);
}));

test('sincronização iniciada com uma faixa nativa tocando preserva o player', () => withModules(async ({ server, api }) => {
  const { usePlayerStore } = await server.ssrLoadModule('/src/stores/player.js');
  const { radioRepository } = await server.ssrLoadModule('/src/services/localData/radioRepository.js');
  const player = usePlayerStore();
  player.current_music = { local_id: 1, youtube_id: 'pedida-pelo-genos' };
  player.queue = [{ youtube_id: 'seguinte' }];
  player.active_app = 'radio_flow';
  player.player_mode = 'native';
  player.is_playing = true;
  player.local_play_epoch = 1;
  let restored = false;
  api.get = async () => ({
    data: { current_track_id: 2, queue: [{ youtube_id: 'antiga' }], active_app: 'kadem_nexo' },
  });
  radioRepository.getLocalTrackByServerId = async () => ({ local_id: 2, youtube_id: 'antiga', source: 'upload' });
  player.restorePlayerConnection = async () => { restored = true; };

  await player.pullPlayerState();

  assert.equal(restored, false);
  assert.equal(player.current_music.youtube_id, 'pedida-pelo-genos');
  assert.equal(player.queue[0].youtube_id, 'seguinte');
  assert.equal(player.active_app, 'radio_flow');
  assert.equal(player.is_playing, true);
  assert.equal(player.is_initialized, true);
}));

test('restaurar o player não pausa a música nativa que já está tocando', () => withModules(async ({ server }) => {
  const { usePlayerStore } = await server.ssrLoadModule('/src/stores/player.js');
  const player = usePlayerStore();
  let reloaded = false;
  player._handle_native_playback = async () => { reloaded = true; };
  player.current_music = { local_id: 1, youtube_id: 'tocando' };
  player.player_mode = 'native';
  player.is_playing = true;
  player.native_audio_instance = { paused: false, play() {}, pause() {} };
  await player.restorePlayerConnection();
  assert.equal(reloaded, false);
  assert.equal(player.is_playing, true);
  assert.equal(player.is_player_ready, true);
}));

test('sincronização iniciada depois do pedido local não restaura a faixa antiga enquanto o player carrega', () => withModules(async ({ server, api }) => {
  const { usePlayerStore } = await server.ssrLoadModule('/src/stores/player.js');
  const player = usePlayerStore();
  player.current_music = { youtube_id: 'pedida' };
  player.local_play_epoch = 1;
  player.is_playing = false;
  player.is_loading = true;
  let fetched = false;
  api.get = async () => { fetched = true; return { data: { current_track_id: 99 } }; };
  await player.pullPlayerState();
  assert.equal(fetched, false);
  assert.equal(player.current_music.youtube_id, 'pedida');
  assert.equal(player.is_loading, true);
}));

test('pedido do Genos em preparação impede que a sincronização reponha a faixa antiga', () => withModules(async ({ server, api }) => {
  const { usePlayerStore } = await server.ssrLoadModule('/src/stores/player.js');
  const player = usePlayerStore();
  player.genos_command_pending = true;
  player.current_music = { youtube_id: 'local' };
  let fetched = false;
  api.get = async () => { fetched = true; return { data: { current_track_id: 99 } }; };
  await player.pullPlayerState();
  assert.equal(fetched, false);
  assert.equal(player.current_music.youtube_id, 'local');
}));

test('player inicia vídeo pendente quando o iframe fica pronto, sem restaurar a música antiga', () => withModules(async ({ server }) => {
  const { usePlayerStore } = await server.ssrLoadModule('/src/stores/player.js');
  const player = usePlayerStore();
  const track = { youtube_id: 'new' };
  player.current_music = track;
  player.local_play_epoch = 1;
  player.is_loading = true;
  player.pending_youtube_play = { track, start_seconds: 0 };
  player.yt_player_instance = { loadVideoById() {} };
  let played = null;
  player._playYoutube = async (item) => { played = item.youtube_id; player.pending_youtube_play = null; };
  await player.restorePlayerConnection();
  assert.equal(played, 'new');
  assert.equal(player.is_player_ready, true);
}));

test('YouTube que não inicia (autoplay bloqueado) deixa de aparecer como tocando e avisa que falta um toque', (context) => withModules(async ({ server }) => {
  context.mock.timers.enable({ apis: ['setTimeout'] });
  const { usePlayerStore } = await server.ssrLoadModule('/src/stores/player.js');
  const player = usePlayerStore();
  let plays = 0;
  player.yt_player_instance = { getPlayerState: () => 5, playVideo() { plays += 1; } };
  player.player_mode = 'youtube';
  player.current_music = { youtube_id: 'abc' };
  player.local_play_epoch = 1;
  player.is_playing = true;
  player._watch_youtube_start('abc');
  context.mock.timers.tick(2500);
  assert.equal(plays, 1);
  assert.equal(player.is_playing, true);
  context.mock.timers.tick(3000);
  assert.equal(player.is_playing, false);
  assert.deepEqual({ ...player.youtube_failure }, { youtube_id: 'abc', reason: 'needs_tap', state: 5 });
  assert.equal(player.is_playing, false);
}));

test('YouTube que começa a tocar dentro do prazo mantém o estado e não registra falha', (context) => withModules(async ({ server }) => {
  context.mock.timers.enable({ apis: ['setTimeout'] });
  const { usePlayerStore } = await server.ssrLoadModule('/src/stores/player.js');
  const player = usePlayerStore();
  player.yt_player_instance = { getPlayerState: () => 1, playVideo() { assert.fail('não deve reenviar play'); } };
  player.player_mode = 'youtube';
  player.current_music = { youtube_id: 'abc' };
  player.is_playing = true;
  player._watch_youtube_start('abc');
  context.mock.timers.tick(6000);
  assert.equal(player.is_playing, true);
  assert.equal(player.youtube_failure, null);
}));

test('Erro do iframe do YouTube desfaz o estado de tocando e classifica o motivo', (_context) => withModules(async ({ server }) => {
  const { usePlayerStore } = await server.ssrLoadModule('/src/stores/player.js');
  const player = usePlayerStore();
  player.current_music = { youtube_id: 'abc' };
  player.is_playing = true;
  player.handle_youtube_error({ data: 150 });
  assert.equal(player.is_playing, false);
  assert.equal(player.youtube_failure.reason, 'unavailable');
  player.handle_youtube_error({ data: 5 });
  assert.equal(player.youtube_failure.reason, 'playback_failed');
}));

test('Health recupera cursor corrompido e interrompe paginação sem avanço', (context) => withModules(async ({ server, db, api }) => {
  context.mock.method(console, 'error', () => {});
  const { healthRepository } = await server.ssrLoadModule('/src/services/localData/healthRepository.js');
  await db.health_sync_state.put({ user_id: 'module-recovery-test', cursor: 'NaN' });
  assert.equal(await healthRepository.getSyncCursor('module-recovery-test'), 0);
  const { useUtilsStore } = await server.ssrLoadModule('/src/stores/utils.js');
  useUtilsStore().is_network_online = true;
  useUtilsStore().is_kadem_api_available = true;
  const { syncService } = await server.ssrLoadModule('/src/services/syncService.js');
  await db.syncQueue.clear();
  let calls = 0;
  api.get = async () => { calls++; return { data: { changes: [], next_cursor: 0, has_more: true } }; };
  await syncService.processSyncQueue();
  assert.equal(calls, 1, 'Não pode entrar em loop infinito quando o servidor não avança o cursor');
  assert.equal(await healthRepository.getSyncCursor('module-recovery-test'), 0);
}));
