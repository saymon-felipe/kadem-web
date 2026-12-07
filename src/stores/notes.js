import { ref } from 'vue';
import { defineStore } from 'pinia';
import { liveQuery } from 'dexie';
import { useAuthStore } from '@/stores/auth';
import { notesRepository } from '@/services/localData/notesRepository';
import { syncService } from '@/services/syncService';
import { syncQueueRepository } from '@/services/localData/syncQueueRepository';
import { captureSyncSession } from '@/utils/syncState';

export const useNotesStore = defineStore('notes', () => {
  const notes = ref([]);
  const loading = ref(false);
  const saving = ref(false);
  const error = ref('');
  const pending = ref(false);
  const notice = ref('');
  let subscription = null;
  let generation = 0;
  let writes = 0;

  function userId() {
    const id = useAuthStore().user?.id;
    if (!id) throw new Error('Entre na sua conta para acessar suas notas.');
    return String(id);
  }
  function clearState() {
    generation++;
    subscription?.unsubscribe();
    subscription = null;
    notes.value = [];
    error.value = '';
    pending.value = false;
    notice.value = '';
    loading.value = false;
    saving.value = false;
  }
  async function loadLocalNotes() {
    const current = captureSyncSession();
    const token = generation;
    const rows = await notesRepository.getNotes(userId());
    if (current() && token === generation) notes.value = rows.map(row => ({ ...row, id: row.local_key }));
    return rows.map(row => ({ ...row, id: row.local_key }));
  }
  async function loadNotes() {
    const token = ++generation;
    const current = captureSyncSession();
    loading.value = true;
    error.value = '';
    try {
      const owner = userId();
      subscription?.unsubscribe();
      subscription = liveQuery(() => notesRepository.getView(owner)).subscribe({
        next(view) {
          if (current() && generation === token) {
            notes.value = view.notes.map(row => ({ ...row, id: row.local_key })).sort((a, b) => b.updated_at.localeCompare(a.updated_at));
            pending.value = view.pending;
            notice.value = view.notice;
          }
        },
        error(err) { if (current() && generation === token) error.value = err.message || 'Não foi possível carregar suas notas.'; },
      });
      await loadLocalNotes();
      await Promise.all(['UPSERT_PERSONAL_NOTE', 'DELETE_PERSONAL_NOTE'].map(type =>
        syncQueueRepository.reviveFailedTasks(type, task => String(task.payload?.user_id) === owner)));
      // O cache local aparece primeiro; a fila sincroniza sem bloquear a edição.
      syncService.processSyncQueue().catch(() => {});
    } catch (err) {
      if (current() && generation === token) error.value = err.message || 'Não foi possível carregar suas notas.';
    } finally {
      if (current() && generation === token) loading.value = false;
    }
  }
  async function save(key, values, deleted = false, ifAbsent = false) {
    const current = captureSyncSession();
    const owner = userId();
    const title = String(values.title ?? '');
    const content = String(values.content ?? '');
    if (title.length > 255 || content.length > 100000) throw new Error('A nota excede o tamanho permitido.');
    writes++;
    saving.value = true;
    try {
      const result = await notesRepository.save(owner, key, { title, content }, deleted, ifAbsent);
      if (current()) {
        error.value = '';
        await loadLocalNotes();
        syncService.processSyncQueue().catch(() => {});
      }
      return result && { ...result, id: result.local_key };
    } catch (err) {
      if (current()) error.value = err.message || 'Não foi possível salvar sua nota.';
      throw err;
    } finally {
      writes--;
      if (current()) saving.value = writes > 0;
    }
  }
  async function createNote(data = {}) {
    const key = data.local_key || crypto.randomUUID();
    // Chave enviada pelo Genos é estável em tentativas repetidas, inclusive concorrentes.
    return save(key, data, false, true);
  }
  const updateNote = ({ id, title, content }) => save(id, { title, content });
  const deleteNote = (id) => save(id, {}, true);
  const dismissNotice = () => notesRepository.dismissNotice(userId());
  return { notes, loading, saving, error, pending, notice, clearState, loadNotes, loadLocalNotes, createNote, updateNote, deleteNote, dismissNotice };
});
