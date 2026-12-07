<template>
  <NotesWindow :notes="store.notes" :owner-id="String(auth.user?.id || '')" :loading="store.loading" :saving="store.saving" :error="store.error" :pending="store.pending" :notice="store.notice"
    @create="run(() => store.createNote())" @update="value => run(() => store.updateNote(value))"
    @delete="id => run(() => store.deleteNote(id))" @refresh="store.loadNotes()" @dismiss-notice="store.dismissNotice()" />
</template>

<script setup>
import { onMounted } from 'vue';
import NotesWindow from '@/components/notes/NotesWindow.vue';
import { useNotesStore } from '@/stores/notes';
import { useAuthStore } from '@/stores/auth';

const store = useNotesStore();
const auth = useAuthStore();
function run(action) { Promise.resolve().then(action).catch(() => {}); }
onMounted(() => store.loadNotes());
</script>
