<template>
  <section class="notes" aria-label="Notas pessoais">
    <aside class="notes-sidebar" :class="{ 'mobile-hidden': selectedId !== null }">
      <div v-if="notice" class="banner notice" role="status">
        <font-awesome-icon icon="circle-info" class="banner-icon" aria-hidden="true" />
        <p>{{ notice }}</p>
        <button type="button" class="banner-close" aria-label="Dispensar aviso" @click="$emit('dismiss-notice')"><font-awesome-icon icon="xmark" /></button>
      </div>
      <div v-if="error" class="banner sidebar-error" role="alert">
        <font-awesome-icon icon="triangle-exclamation" class="banner-icon" aria-hidden="true" />
        <p>{{ error }}</p>
        <button type="button" class="banner-action" @click="retrySave">Tentar novamente</button>
      </div>
      <div v-if="hasPendingDrafts && !error" class="banner draft-warning" role="status">
        <font-awesome-icon icon="triangle-exclamation" class="banner-icon" aria-hidden="true" />
        <p>Há alterações ainda não salvas neste dispositivo. Abra a nota e tente novamente.</p>
        <button v-if="selectedId !== null" type="button" class="banner-action" @click="retrySave">Tentar novamente</button>
      </div>
      <header class="sidebar-header">
        <div class="sidebar-title">
          <h1>Notas</h1>
          <p v-if="notes.length" class="count">{{ query ? `${filteredNotes.length} de ${notes.length}` : notes.length }} {{ notes.length === 1 ? 'nota' : 'notas' }}</p>
        </div>
        <button class="new-button" type="button" @click="createNote"><font-awesome-icon icon="plus" aria-hidden="true" /><span>Nova nota</span></button>
      </header>
      <label class="search">
        <font-awesome-icon icon="magnifying-glass" class="search-icon" aria-hidden="true" />
        <input v-model="query" type="search" placeholder="Buscar nas notas" aria-label="Buscar nas notas" />
      </label>
      <div v-if="loading && !notes.length" class="list-message" role="status">Carregando suas notas…</div>
      <div v-else-if="!filteredNotes.length" class="list-message">{{ query ? 'Nenhuma nota encontrada.' : 'Suas ideias começam aqui.' }}</div>
      <div v-else class="note-list">
        <button v-for="note in filteredNotes" :key="note.id" type="button" class="note-card" :class="{ active: note.id === selectedId }" :aria-current="note.id === selectedId ? 'true' : undefined" @click="selectNote(note.id)">
          <span class="note-top">
            <strong class="note-title" :class="{ 'is-empty': !note.title }">{{ note.title || 'Sem título' }}</strong>
            <span class="note-date">{{ formatDate(note.updated_at || note.updatedAt || note.created_at) }}</span>
          </span>
          <span class="note-excerpt" :class="{ 'is-empty': !note.content }">{{ note.content || 'Comece a escrever…' }}</span>
        </button>
      </div>
      <button class="refresh" type="button" :disabled="loading" @click="$emit('refresh')"><font-awesome-icon icon="arrows-rotate" :spin="loading" aria-hidden="true" /><span>Atualizar notas</span></button>
    </aside>
    <div class="editor" :class="{ 'mobile-hidden': selectedId === null }">
      <div v-if="notice" class="banner notice editor-notice" role="status">
        <font-awesome-icon icon="circle-info" class="banner-icon" aria-hidden="true" />
        <p>{{ notice }}</p>
        <button type="button" class="banner-close" aria-label="Dispensar aviso" @click="$emit('dismiss-notice')"><font-awesome-icon icon="xmark" /></button>
      </div>
      <div v-if="hasPendingDrafts && !error" class="banner draft-warning editor-notice" role="status">
        <font-awesome-icon icon="triangle-exclamation" class="banner-icon" aria-hidden="true" />
        <p>Há alterações ainda não salvas neste dispositivo.</p>
        <button v-if="selectedId !== null" type="button" class="banner-action" @click="retrySave">Tentar novamente</button>
      </div>
      <div v-if="error" class="banner error" role="alert">
        <font-awesome-icon icon="triangle-exclamation" class="banner-icon" aria-hidden="true" />
        <p>{{ error }}</p>
        <button type="button" class="banner-action" @click="retrySave">Tentar novamente</button>
      </div>
      <template v-if="selectedNote">
        <div class="editor-toolbar">
          <button class="back" type="button" @click="selectNote(null)"><font-awesome-icon icon="chevron-left" aria-hidden="true" /><span>Notas</span></button>
          <span class="save-status" :class="saving ? 'is-saving' : pending ? 'is-pending' : 'is-saved'" role="status"><span class="status-dot" aria-hidden="true"></span>{{ saving ? 'Salvando…' : pending ? 'Alterações aguardando sincronização' : 'Salvo neste dispositivo' }}</span>
          <button class="delete" type="button" @click="confirmDelete = true"><font-awesome-icon icon="trash-can" aria-hidden="true" /><span>Excluir</span></button>
        </div>
        <div class="paper">
          <input v-model="draftTitle" class="title-input" maxlength="255" placeholder="Sem título" aria-label="Título da nota" @input="scheduleSave" />
          <p v-if="formatDate(selectedNote.updated_at || selectedNote.updatedAt || selectedNote.created_at)" class="date">Atualizada em {{ formatDate(selectedNote.updated_at || selectedNote.updatedAt || selectedNote.created_at) }}</p>
          <textarea v-model="draftContent" class="content-input" maxlength="100000" placeholder="Comece a escrever…" aria-label="Conteúdo da nota" @input="scheduleSave"></textarea>
        </div>
        <div v-if="confirmDelete" class="confirm" role="alertdialog" aria-label="Excluir nota?">
          <div class="confirm-card">
            <strong>Excluir esta nota?</strong>
            <p>Esta ação não pode ser desfeita.</p>
            <div class="confirm-actions"><button type="button" @click="confirmDelete = false">Cancelar</button><button type="button" class="confirm-delete" @click="deleteNote">Excluir nota</button></div>
          </div>
        </div>
      </template>
      <div v-else class="empty-editor">
        <h2>{{ notes.length ? 'Escolha uma nota para continuar' : 'Escreva sua primeira nota' }}</h2>
        <p>{{ notes.length ? 'Ou comece uma nova. O que você digita fica salvo neste dispositivo.' : 'Ideias, listas e planos ficam salvos neste dispositivo e sincronizam quando houver conexão.' }}</p>
        <button type="button" @click="createNote"><font-awesome-icon icon="plus" aria-hidden="true" /><span>Nova nota</span></button>
      </div>
    </div>
  </section>
</template>

<script setup>
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { notesDraftsFor } from './notesDrafts'

const props = defineProps({ notes: { type: Array, default: () => [] }, loading: Boolean, error: { type: String, default: '' }, saving: Boolean, pending: Boolean, notice: { type: String, default: '' }, ownerId: { type: [String, Number], default: null } })
const emit = defineEmits(['create', 'update', 'delete', 'refresh', 'dismiss-notice'])
const query = ref('')
const selectedId = ref(null)
const draftTitle = ref('')
const draftContent = ref('')
const confirmDelete = ref(false)
let saveTimer
let dirty = false
let pendingDrafts = notesDraftsFor(props.ownerId)
const hasPendingDrafts = ref(pendingDrafts.size > 0)
let awaitingCreate = false
let idsBeforeCreate = new Set()
const selectedNote = computed(() => props.notes.find(note => note.id === selectedId.value))
const filteredNotes = computed(() => {
  const term = query.value.trim().toLocaleLowerCase('pt-BR')
  return term ? props.notes.filter(note => `${note.title || ''} ${note.content || ''}`.toLocaleLowerCase('pt-BR').includes(term)) : props.notes
})
function flushSave() {
  clearTimeout(saveTimer)
  if (dirty && selectedId.value !== null) emit('update', { id: selectedId.value, title: draftTitle.value, content: draftContent.value })
  dirty = false
}
function retrySave() {
  const draft = pendingDrafts.get(selectedId.value)
  if (draft) emit('update', { id: selectedId.value, ...draft })
  else emit('refresh')
}
function scheduleSave() { pendingDrafts.set(selectedId.value, { title: draftTitle.value, content: draftContent.value }); hasPendingDrafts.value = true; dirty = true; clearTimeout(saveTimer); saveTimer = setTimeout(flushSave, 500) }
function selectNote(id) {
  if (id === selectedId.value) return
  flushSave()
  selectedId.value = id
  confirmDelete.value = false
  const note = props.notes.find(item => item.id === id)
  const draft = pendingDrafts.get(id) || note
  draftTitle.value = draft?.title || ''
  draftContent.value = draft?.content || ''
}
function createNote() {
  flushSave()
  query.value = ''
  idsBeforeCreate = new Set(props.notes.map(note => note.id))
  awaitingCreate = true
  emit('create')
}
function deleteNote() {
  clearTimeout(saveTimer)
  dirty = false
  const id = selectedId.value
  pendingDrafts.delete(id)
  hasPendingDrafts.value = pendingDrafts.size > 0
  selectedId.value = null
  confirmDelete.value = false
  emit('delete', id)
}
function formatDate(value) {
  if (!value) return ''
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? '' : new Intl.DateTimeFormat('pt-BR', { day: 'numeric', month: 'short', year: 'numeric' }).format(date)
}
watch(() => props.notes, notes => {
  if (awaitingCreate) {
    const created = notes.find(note => !idsBeforeCreate.has(note.id))
    if (created) { awaitingCreate = false; selectNote(created.id) }
  }
  for (const note of notes) {
    const draft = pendingDrafts.get(note.id)
    if (draft && draft.title === (note.title || '') && draft.content === (note.content || '')) pendingDrafts.delete(note.id)
  }
  hasPendingDrafts.value = pendingDrafts.size > 0
  const current = notes.find(note => note.id === selectedId.value)
  if (current && !pendingDrafts.has(selectedId.value) && !dirty) { draftTitle.value = current.title || ''; draftContent.value = current.content || '' }
  if (selectedId.value !== null && !notes.some(note => note.id === selectedId.value)) { clearTimeout(saveTimer); dirty = false; selectedId.value = null }
}, { deep: true })
watch(() => props.ownerId, (ownerId) => {
  clearTimeout(saveTimer)
  dirty = false
  selectedId.value = null
  draftTitle.value = ''
  draftContent.value = ''
  pendingDrafts = notesDraftsFor(ownerId)
  hasPendingDrafts.value = pendingDrafts.size > 0
})
onBeforeUnmount(flushSave)
</script>

<style scoped>
/* Notas — mesa de escrita.
   Cores: só tokens de variables.css (tema claro e escuro herdados).
   Tipografia: Roboto no controle; serifa do sistema só na folha (título e texto).
   Escala: 12 / 13 / 14 / 17 / 24 / 36 px.
   Marcador: o amarelo da marca é o "marca-texto" — nota ativa, seleção de texto e ação principal. */
.notes {
  --n-desk: var(--surface-2);
  --n-sheet: var(--surface-0);
  --n-pop: var(--surface-0);
  --n-line: var(--glass-border);
  --n-marker: var(--yellow);
  --n-marker-ink: #1f274c; /* fixo: --deep-blue clareia no tema escuro */
  --n-serif: ui-serif, 'Iowan Old Style', 'Palatino Linotype', Palatino, Georgia, serif;
  display: flex;
  height: 100%;
  min-height: 0;
  font-size: 14px;
  color: var(--text-primary);
  background: var(--n-sheet);
  container-type: inline-size;
}
:global([data-theme='dark']) .notes {
  --n-desk: var(--surface-0);
  --n-sheet: var(--surface-1);
  --n-pop: var(--surface-2);
}
.notes *,
.notes *::before,
.notes *::after { box-sizing: border-box; }
:where(.notes) :is(button, input, textarea) { font: inherit; color: inherit; }
:where(.notes) button { cursor: pointer; }
.notes button:focus-visible { outline: 2px solid var(--color-info); outline-offset: 2px; }
.notes button:disabled { cursor: default; opacity: .6; }

/* ---------- Lista ---------- */
.notes-sidebar {
  flex: 0 0 clamp(250px, 30cqi, 320px);
  width: clamp(250px, 30cqi, 320px);
  min-height: 0;
  display: flex;
  flex-direction: column;
  padding: 22px 12px 10px;
  border-right: 1px solid var(--n-line);
  background: var(--n-desk);
}
.sidebar-header { display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 0 6px; }
.sidebar-title h1 { margin: 0; font-size: 24px; font-weight: 700; line-height: 1.15; letter-spacing: -.02em; }
.count { margin: 3px 0 0; color: var(--text-muted); font-size: 12px; }

.new-button,
.empty-editor button {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  border: 0;
  border-radius: var(--radius-pill);
  background: var(--n-marker);
  color: var(--n-marker-ink);
  font-size: 13px;
  font-weight: 700;
  line-height: 1;
  transition: filter .12s ease;
}
.new-button { height: 36px; padding: 0 14px; flex: none; }
.new-button:hover,
.empty-editor button:hover { filter: brightness(.95); }

.search {
  display: flex;
  align-items: center;
  gap: 9px;
  height: 40px;
  margin: 18px 0 10px;
  padding: 0 12px;
  border: 1px solid var(--n-line);
  border-radius: var(--radius-sm);
  background: var(--n-sheet);
  color: var(--text-muted);
}
.search:focus-within { outline: 2px solid var(--color-info); outline-offset: 2px; }
.search-icon { flex: none; font-size: 13px; }
/* main.css força font-size, sombra e raio em todo input/textarea (font-size com !important):
   por isso os tamanhos dos três campos abaixo também usam !important. */
.notes .search input {
  width: 100%;
  height: 100%;
  min-width: 0;
  padding: 0;
  border: 0;
  border-radius: 0;
  box-shadow: none;
  outline: none;
  background: transparent;
  color: var(--text-primary);
  font-size: 14px !important;
}
.notes .search input::placeholder { color: var(--text-muted); }

.note-list { flex: 1; min-height: 0; overflow-y: auto; margin: 0 -4px; padding: 0 4px; }
.note-card {
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 4px;
  width: 100%;
  padding: 12px 12px 12px 14px;
  border: 0;
  border-bottom: 1px solid var(--n-line);
  border-radius: 0;
  background: transparent;
  color: var(--text-primary);
  text-align: left;
  transition: background-color .12s ease;
}
.note-card:hover { background: color-mix(in srgb, var(--n-sheet) 55%, transparent); }
.note-card.active {
  border-radius: var(--radius-xs);
  border-bottom-color: transparent;
  background: var(--n-sheet);
  box-shadow: var(--shadow-xs);
}
.note-card:has(+ .note-card.active) { border-bottom-color: transparent; }
.note-card.active::before {
  content: '';
  position: absolute;
  left: 4px;
  top: 12px;
  bottom: 12px;
  width: 4px;
  border-radius: var(--radius-pill);
  background: var(--n-marker);
}
.note-top { display: flex; align-items: baseline; justify-content: space-between; gap: 10px; min-width: 0; }
.note-title { min-width: 0; overflow: hidden; font-size: 14px; font-weight: 600; text-overflow: ellipsis; white-space: nowrap; }
.note-date { flex: none; color: var(--text-muted); font-size: 12px; }
.note-excerpt {
  display: -webkit-box;
  overflow: hidden;
  color: var(--text-secondary);
  font-size: 13px;
  line-height: 1.45;
  -webkit-line-clamp: 2;
  line-clamp: 2;
  -webkit-box-orient: vertical;
}
.note-title.is-empty,
.note-excerpt.is-empty { color: var(--text-muted); font-style: italic; font-weight: 400; }
.list-message { flex: 1; padding: 22px 8px; color: var(--text-muted); font-size: 13px; line-height: 1.5; }
.refresh {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-top: 6px;
  padding: 10px 8px;
  border: 0;
  border-radius: var(--radius-xs);
  background: transparent;
  color: var(--text-muted);
  font-size: 13px;
  text-align: left;
}
.refresh:hover:not(:disabled) { color: var(--text-primary); }

/* ---------- Avisos ---------- */
.banner {
  --tone: var(--color-info);
  display: flex;
  align-items: flex-start;
  gap: 10px;
  margin: 0 0 12px;
  padding: 10px 10px 10px 12px;
  border-left: 3px solid var(--tone);
  border-radius: 8px;
  background: color-mix(in srgb, var(--tone) 10%, var(--n-sheet));
  color: var(--text-primary);
  font-size: 13px;
  line-height: 1.45;
}
.banner p { flex: 1; min-width: 0; margin: 0; }
.banner-icon { flex: none; margin-top: 2px; color: var(--tone); }
.draft-warning { --tone: var(--color-warning); }
.error,
.sidebar-error { --tone: var(--red); }
.banner-close {
  display: grid;
  flex: none;
  place-items: center;
  width: 24px;
  height: 24px;
  margin: -2px -2px 0 0;
  border: 0;
  border-radius: 6px;
  background: transparent;
  color: var(--text-secondary);
}
.banner-close:hover { background: color-mix(in srgb, var(--tone) 16%, transparent); }
.banner-action { flex: none; padding: 0; border: 0; background: transparent; font-size: 13px; font-weight: 600; text-decoration: underline; text-underline-offset: 3px; }
.editor-notice,
.sidebar-error { display: none; }
.editor > .banner { margin: 12px 24px 0; }

/* ---------- Editor ---------- */
.editor { position: relative; display: flex; flex: 1; flex-direction: column; min-width: 0; min-height: 0; background: var(--n-sheet); }
.editor-toolbar { display: flex; align-items: center; gap: 12px; min-height: 56px; padding: 0 24px; border-bottom: 1px solid var(--n-line); }
.save-status { display: flex; flex: 1; align-items: center; gap: 8px; color: var(--text-muted); font-size: 13px; }
.status-dot { flex: none; width: 8px; height: 8px; border-radius: 50%; background: var(--green); }
.is-pending .status-dot { background: var(--color-warning); }
.is-saving .status-dot { background: var(--color-info); }
.delete,
.back {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  padding: 8px 10px;
  border: 0;
  border-radius: 8px;
  background: transparent;
  color: var(--text-secondary);
  font-size: 13px;
  transition: background-color .12s ease, color .12s ease;
}
.delete:hover { background: var(--red-high); color: var(--red-low); }
.back { display: none; margin-left: -10px; font-weight: 600; }

.paper { display: flex; flex: 1; flex-direction: column; width: min(100%, 46rem); min-height: 0; margin: 0 auto; padding: 44px 40px 28px; }
.notes .title-input {
  width: 100%;
  height: auto;
  padding: 0;
  border: 0;
  border-radius: 0;
  box-shadow: none;
  outline: none;
  background: transparent;
  color: var(--text-primary);
  font-family: var(--n-serif);
  font-size: 36px !important;
  font-weight: 700;
  line-height: 1.2;
  letter-spacing: -.01em;
}
.date { margin: 12px 0 0; padding-bottom: 20px; border-bottom: 1px solid var(--n-line); color: var(--text-muted); font-size: 13px; }
.notes .content-input {
  flex: 1;
  width: 100%;
  min-height: 120px;
  margin-top: 22px;
  padding: 0;
  resize: none;
  border: 0;
  border-radius: 0;
  box-shadow: none;
  outline: none;
  background: transparent;
  caret-color: var(--color-info);
  color: var(--text-primary);
  font-family: var(--n-serif);
  font-size: 17px !important;
  line-height: 1.75;
}
.notes .title-input::placeholder,
.notes .content-input::placeholder { color: var(--text-muted); font-weight: 400; }
.notes .title-input::selection,
.notes .content-input::selection { background: var(--n-marker); color: var(--n-marker-ink); }

.empty-editor { display: flex; flex: 1; flex-direction: column; align-items: center; justify-content: center; padding: 32px; text-align: center; }
.empty-editor h2 { max-width: 20ch; margin: 0; font-family: var(--n-serif); font-size: 24px; font-weight: 700; line-height: 1.25; letter-spacing: -.01em; }
.empty-editor p { max-width: 36ch; margin: 10px 0 0; color: var(--text-secondary); font-size: 14px; line-height: 1.6; }
.empty-editor button { height: 40px; margin-top: 22px; padding: 0 18px; }

/* ---------- Confirmar exclusão ---------- */
.confirm {
  position: absolute;
  inset: 0;
  z-index: 2;
  display: grid;
  place-items: center;
  padding: 16px;
  background: color-mix(in srgb, var(--n-sheet) 72%, transparent);
  backdrop-filter: blur(3px);
}
.confirm-card {
  width: min(340px, 100%);
  padding: 22px 24px 20px;
  border: 1px solid var(--n-line);
  border-radius: var(--radius-md);
  background: var(--n-pop);
  box-shadow: var(--shadow-elevated);
}
.confirm-card strong { font-size: 17px; }
.confirm-card p { margin: 6px 0 0; color: var(--text-secondary); font-size: 14px; line-height: 1.5; }
.confirm-actions { display: flex; justify-content: flex-end; gap: 10px; margin-top: 20px; }
.confirm-actions button { height: 38px; padding: 0 16px; border: 1px solid var(--n-line); border-radius: var(--radius-sm); background: var(--n-desk); font-size: 13px; font-weight: 600; }
.confirm-actions .confirm-delete { border-color: var(--red-low); background: var(--red-low); color: #fff; }
.confirm-actions .confirm-delete:hover { filter: brightness(1.08); }

@media (prefers-reduced-motion: no-preference) {
  .is-saving .status-dot { animation: n-pulse 1s ease-in-out infinite; }
  .confirm { animation: n-fade .12s ease-out; }
  .confirm-card { animation: n-pop .16s ease-out; }
}
@keyframes n-pulse { 50% { opacity: .35; } }
@keyframes n-fade { from { opacity: 0; } }
@keyframes n-pop { from { opacity: 0; transform: translateY(6px) scale(.98); } }

/* ---------- Janela estreita: uma coluna por vez ---------- */
@container (max-width: 620px) {
  .editor-notice,
  .sidebar-error { display: flex; }
  .editor > .banner { margin: 10px 14px 0; }
  .notes-sidebar { flex-basis: 100%; width: 100%; border-right: 0; }
  .editor { width: 100%; }
  .mobile-hidden { display: none; }
  .back { display: inline-flex; }
  .editor-toolbar { padding: 0 14px; }
  .paper { padding: 28px 20px 18px; }
  .notes .title-input { font-size: 28px !important; }
  .notes .content-input { font-size: 16px !important; }
}
</style>
