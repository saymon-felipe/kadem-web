import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import process from 'node:process';
import 'fake-indexeddb/auto';
import { createServer } from 'vite';

test('notas offline preservam edição em voo, dados por conta e exclusão sincronizada', async () => {
  const server = await createServer({ configFile: false, root: process.cwd(), resolve: { alias: { '@': path.resolve('src') } },
    server: { middlewareMode: true }, appType: 'custom', optimizeDeps: { noDiscovery: true, include: [] }, logLevel: 'error' });
  let db;
  try {
    ({ db } = await server.ssrLoadModule('/src/db.js'));
    const { notesRepository: repo } = await server.ssrLoadModule('/src/services/localData/notesRepository.js');
    await db.delete();
    const key = crypto.randomUUID();
    const first = await repo.save('1', key, { title: 'Ideia', content: 'Primeira versão' });
    assert.equal((await db.syncQueue.toArray()).length, 1);
    const second = await repo.save('1', key, { title: 'Ideia', content: 'Mais recente' });
    await repo.acknowledge('1', { local_key: key, updated_at: first.updated_at }, { record: { ...first, revision: 1 } }, false);
    await repo.applyChanges('1', [{ operation: 'UPSERT', local_key: key, record: { ...first, content: 'Remota' } }], 1);
    assert.equal((await repo.getNotes('1'))[0].content, 'Mais recente');
    assert.equal((await repo.getNotes('1'))[0].pending_sync, true);
    assert.deepEqual(await repo.getNotes('2'), []);
    await repo.acknowledge('1', { local_key: key, updated_at: second.updated_at }, { record: { ...second, revision: 2 } }, false);
    assert.equal((await repo.getNotes('1'))[0].pending_sync, false);
    const deleted = await repo.save('1', key, {}, true);
    assert.deepEqual(await repo.getNotes('1'), []);
    assert.equal((await db.syncQueue.toArray()).length, 3);
    await repo.acknowledge('1', { local_key: key, updated_at: deleted.updated_at }, { revision: 3 }, true);
    assert.equal(await db.personal_notes.count(), 0);

    const conflictKey = crypto.randomUUID();
    const local = await repo.save('1', conflictKey, { title: 'Ideia', content: 'Minha edição' });
    await repo.save('1', conflictKey, { title: 'Ideia', content: 'Minha última edição' });
    const task = (await db.syncQueue.toArray()).find(item => item.payload.local_key === conflictKey);
    await repo.resolveConflict('1', task, { current: { local_key: conflictKey, title: 'Ideia', content: 'Edição de outro aparelho',
      created_at: local.created_at, updated_at: local.updated_at, revision: 12 } });
    const resolved = await repo.getView('1');
    assert.equal(resolved.notes.find(note => note.local_key === conflictKey).content, 'Edição de outro aparelho');
    assert.equal(resolved.notes.find(note => note.local_key !== conflictKey).content, 'Minha última edição');
    assert.match(resolved.notice, /cópia/);
    assert.equal(resolved.pending, true);
    const later = (await db.syncQueue.toArray()).filter(item => item.payload.local_key === conflictKey && item.id !== task.id);
    assert.equal(later.length, 0);

    const retryKey = crypto.randomUUID();
    const retryNote = await repo.save('1', retryKey, { title: 'Retry', content: 'Texto' });
    const retryTask = (await db.syncQueue.toArray()).find(item => item.payload.local_key === retryKey);
    const requests = [];
    const { createPersonalSyncExecutor } = await server.ssrLoadModule('/src/services/personalSyncExecutor.js');
    const executor = createPersonalSyncExecutor({ getUserId: () => '1', api: { async post(_url, data) {
      requests.push(data);
      if (requests.length === 1) throw new Error('timeout');
      return { data: { record: { ...retryNote, revision: 1 }, revision: 1 } };
    } } });
    await assert.rejects(executor.notes(retryTask), /timeout/);
    await db.personal_notes.update(retryNote.local_id, { revision: 77 });
    await executor.notes(await db.syncQueue.get(retryTask.id));
    assert.equal(requests[0].base_revision, 0);
    assert.deepEqual(requests[1], requests[0]);
  } finally {
    if (db) await db.delete();
    await server.close();
  }
});
