import { db, runDbOperation } from '@/db';
import { assertSyncSession, captureSyncSession, normalizeSyncCursor, requireSyncArray } from '@/utils/syncState';

const byKey = (userId, key) => db.personal_notes.where('[user_id+local_key]').equals([userId, key]).first();

export const notesRepository = {
  getNotes(userId) {
    return runDbOperation(async () => (await db.personal_notes.where('user_id').equals(userId).toArray()).filter(row => !row.deleted_at), {
      userMessage: 'Não foi possível abrir suas notas neste dispositivo.',
    });
  },
  getCursor(userId) {
    return runDbOperation(async () => normalizeSyncCursor((await db.personal_notes_sync_state.get(userId))?.cursor));
  },
  async getView(userId) {
    return runDbOperation(async () => {
      const rows = await db.personal_notes.where('user_id').equals(userId).toArray();
      const state = await db.personal_notes_sync_state.get(userId);
      return { notes: rows.filter(row => !row.deleted_at), pending: rows.some(row => row.pending_sync), notice: state?.conflict_message || '' };
    });
  },
  dismissNotice(userId) {
    return runDbOperation(() => db.transaction('rw', db.personal_notes_sync_state, async () => {
      const state = await db.personal_notes_sync_state.get(userId);
      if (state) await db.personal_notes_sync_state.put({ ...state, conflict_message: '' });
    }));
  },
  async save(userId, key, values, deleted = false, ifAbsent = false) {
    const session = captureSyncSession();
    return runDbOperation(() => db.transaction('rw', db.personal_notes, db.syncQueue, async () => {
      assertSyncSession(session);
      const previous = await byKey(userId, key);
      if (ifAbsent && previous?.deleted_at) throw new Error('Esta nota já foi excluída.');
      if (ifAbsent && previous) return previous;
      if (deleted && !previous) return null;
      const timestamp = new Date(Math.max(Date.now(), previous ? Date.parse(previous.updated_at) + 1 : 0)).toISOString();
      const record = {
        ...previous, user_id: userId, local_key: key,
        revision: previous?.revision ?? 0,
        title: values.title ?? previous?.title ?? '', content: values.content ?? previous?.content ?? '',
        created_at: previous?.created_at || timestamp, updated_at: timestamp,
        deleted_at: deleted ? timestamp : null, pending_sync: true,
      };
      record.local_id = await db.personal_notes.put(record);
      // Cada revisão recebe uma tarefa própria: uma edição durante o envio nunca substitui a tarefa em voo.
      await db.syncQueue.add({
        type: deleted ? 'DELETE_PERSONAL_NOTE' : 'UPSERT_PERSONAL_NOTE',
        payload: { user_id: userId, local_key: key, updated_at: timestamp, data: { title: record.title, content: record.content } },
        timestamp, next_attempt_at: timestamp, status: 'PENDING', retry_count: 0,
        idempotency_key: crypto.randomUUID(), last_error: null,
      });
      assertSyncSession(session);
      return record;
    }), { userMessage: 'Não foi possível salvar a nota neste dispositivo.' });
  },
  acknowledge(userId, payload, result, deleted) {
    const session = captureSyncSession();
    return runDbOperation(() => db.transaction('rw', db.personal_notes, db.personal_notes_sync_state, async () => {
      assertSyncSession(session);
      const current = await byKey(userId, payload.local_key);
      if (!current) return;
      const revision = Number(result.record?.revision ?? result.revision);
      if (!Number.isSafeInteger(revision) || revision < 1) throw new Error('Revisão de nota inválida.');
      // Uma edição posterior já pode estar pendente: guarda a nova base sem sobrescrever o texto.
      if (current.updated_at !== payload.updated_at) {
        await db.personal_notes.update(current.local_id, { revision });
        return;
      }
      if (deleted && !result.ignored) {
        await db.personal_notes.delete(current.local_id);
      } else if (result.record) {
        await db.personal_notes.put({ ...current, ...result.record, local_id: current.local_id, user_id: userId, pending_sync: false, deleted_at: null });
      } else {
        throw new Error('Resposta de sincronização de nota inválida.');
      }
      assertSyncSession(session);
    }));
  },
  getNote(userId, key) {
    return runDbOperation(() => byKey(userId, key));
  },
  resolveConflict(userId, task, conflict) {
    const session = captureSyncSession();
    return runDbOperation(() => db.transaction('rw', db.personal_notes, db.personal_notes_sync_state, db.syncQueue, async () => {
      assertSyncSession(session);
      const current = await byKey(userId, task.payload.local_key);
      if (!current) return;
      const others = (await db.syncQueue.toArray()).filter(item => item.id !== task.id && item.type.endsWith('PERSONAL_NOTE') &&
        String(item.payload?.user_id) === userId && item.payload?.local_key === current.local_key);
      await db.syncQueue.bulkDelete(others.map(item => item.id));
      if (!current.deleted_at) {
        const newKey = crypto.randomUUID();
        const timestamp = new Date().toISOString();
        const title = `${current.title.slice(0, 242)} (conflito)`;
        const copy = { ...current, local_id: undefined, local_key: newKey, title, revision: 0,
          created_at: timestamp, updated_at: timestamp, deleted_at: null, pending_sync: true };
        await db.personal_notes.put(copy);
        await db.syncQueue.add({ type: 'UPSERT_PERSONAL_NOTE', payload: { user_id: userId, local_key: newKey,
          updated_at: timestamp, data: { title, content: copy.content } }, timestamp, next_attempt_at: timestamp,
          status: 'PENDING', retry_count: 0, idempotency_key: crypto.randomUUID(), last_error: null });
      }
      if (conflict.current) {
        await db.personal_notes.put({ ...conflict.current, local_id: current.local_id, user_id: userId,
          local_key: current.local_key, pending_sync: false, deleted_at: null });
      } else await db.personal_notes.delete(current.local_id);
      const state = await db.personal_notes_sync_state.get(userId);
      await db.personal_notes_sync_state.put({ ...state, user_id: userId, cursor: state?.cursor ?? 0,
        conflict_message: current.deleted_at
          ? 'A nota foi alterada em outro dispositivo. A exclusão não foi aplicada; confira a versão mais recente.'
          : 'Esta nota foi alterada em outro dispositivo. Suas alterações foram preservadas em uma cópia identificada como conflito.' });
      assertSyncSession(session);
    }));
  },
  applyChanges(userId, changes, cursor) {
    const session = captureSyncSession();
    requireSyncArray(changes);
    return runDbOperation(() => db.transaction('rw', db.personal_notes, db.personal_notes_sync_state, async () => {
      assertSyncSession(session);
      for (const change of changes) {
        const current = await byKey(userId, change.local_key);
        if (current?.pending_sync) continue;
        if (change.operation === 'DELETE') {
          if (current) await db.personal_notes.delete(current.local_id);
        } else if (change.operation === 'UPSERT' && change.record) {
          await db.personal_notes.put({ ...change.record, local_id: current?.local_id, user_id: userId, local_key: change.local_key, pending_sync: false, deleted_at: null });
        } else throw new Error('Alteração de nota inválida.');
      }
      const state = await db.personal_notes_sync_state.get(userId);
      await db.personal_notes_sync_state.put({ ...state, user_id: userId, cursor });
      assertSyncSession(session);
    }));
  },
};
