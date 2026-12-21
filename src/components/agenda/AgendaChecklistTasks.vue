<template>
  <fieldset class="checklist-fields">
    <legend>Tarefas</legend>
    <div v-for="(task, index) in modelValue" :key="task.id" class="task-fields">
      <label class="task-name">
        Tarefa {{ index + 1 }}
        <input class="nexo-control" :value="task.title" maxlength="200" required @input="update(task.id, { title: $event.target.value })" />
      </label>
      <button type="button" class="task-action remove-task" :aria-label="`Remover tarefa ${index + 1}`" @click="remove(task.id)">
        <font-awesome-icon icon="trash" />
      </button>
      <label>
        Horário
        <input class="nexo-control" type="time" :value="task.time" @input="update(task.id, { time: $event.target.value, lead: $event.target.value ? task.lead : '' })" />
      </label>
      <label>
        Lembrete
        <select
          class="nexo-control"
          :aria-label="`Lembrete da tarefa ${index + 1}`"
          :disabled="!task.time"
          :value="task.lead ?? ''"
          @change="update(task.id, { lead: $event.target.value })"
        >
          <option value="">Sem lembrete</option>
          <option v-for="minutes in AGENDA_LEADS" :key="minutes" :value="minutes">{{ agendaLeadLabel(minutes) }}</option>
        </select>
      </label>
    </div>
    <button type="button" class="task-action add-task" :disabled="modelValue.length >= 50" @click="add">
      <font-awesome-icon icon="plus" /> Adicionar tarefa
    </button>
  </fieldset>
</template>

<script setup>
import { AGENDA_LEADS, agendaLeadLabel, newChecklistTask } from "@/utils/agendaCalendar";

const props = defineProps({ modelValue: { type: Array, required: true } });
const emit = defineEmits(["update:modelValue"]);

function update(id, changes) {
  emit("update:modelValue", props.modelValue.map((task) => task.id === id ? { ...task, ...changes } : task));
}

function remove(id) {
  emit("update:modelValue", props.modelValue.filter((task) => task.id !== id));
}

function add() {
  emit("update:modelValue", [...props.modelValue, newChecklistTask()]);
}
</script>

<style scoped>
.checklist-fields { display: grid; gap: .75rem; min-width: 0; margin: 0; padding: 0; border: 0; }
legend { margin-bottom: .45rem; padding: 0; font-size: .9rem; font-weight: 700; }
.task-fields { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1.25fr) auto; gap: .6rem; padding-bottom: .75rem; border-bottom: 1px solid var(--agenda-task-border, #8794a240); }
.task-fields label { display: grid; gap: .3rem; min-width: 0; font-size: .82rem; }
.task-fields .task-name { grid-column: span 2; }
.task-fields .nexo-control { width: 100%; min-width: 0; }
.task-action { border: 1px solid var(--agenda-task-border, #8794a240); border-radius: 8px; background: transparent; color: inherit; padding: .55rem .75rem; cursor: pointer; }
.remove-task { align-self: end; min-height: 2.5rem; }
.add-task { justify-self: start; }
.task-action:disabled { opacity: .55; cursor: default; }
</style>
