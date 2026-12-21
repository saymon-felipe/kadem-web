<template>
  <div class="repeat-fields">
    <label>
      Repetição
      <select class="nexo-control" aria-label="Repetição" :value="modelValue.frequency" @change="update({ frequency: $event.target.value })">
        <option v-if="checklist" value="">Somente neste dia</option>
        <option value="daily">Todos os dias</option>
        <option value="weekly">Dias da semana</option>
        <option v-if="!checklist" value="monthly">Mesmo dia do mês</option>
      </select>
    </label>
    <fieldset v-if="modelValue.frequency === 'weekly'">
      <legend>Dias da semana</legend>
      <label v-for="day in weekdays" :key="day.value" class="weekday">
        <input type="checkbox" :checked="modelValue.weekdays.includes(day.value)" @change="toggle(day.value, $event.target.checked)" />
        <span>{{ day.label }}</span>
      </label>
    </fieldset>
    <label v-if="modelValue.frequency">
      Repetir até (opcional)
      <input class="nexo-control" type="date" :min="startDay" :value="modelValue.until" @input="update({ until: $event.target.value })" />
    </label>
  </div>
</template>

<script setup>
const props = defineProps({
  modelValue: { type: Object, required: true },
  startDay: { type: String, default: "" },
  checklist: { type: Boolean, default: false },
});
const emit = defineEmits(["update:modelValue"]);
const weekdays = ["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb", "Dom"].map((label, index) => ({ label, value: (index + 1) % 7 }));

function update(change) {
  emit("update:modelValue", { ...props.modelValue, ...change });
}

function toggle(day, checked) {
  const selected = props.modelValue.weekdays;
  update({ weekdays: checked ? [...selected, day] : selected.filter((value) => value !== day) });
}
</script>

<style scoped>
.repeat-fields { display: grid; gap: .75rem; }
.repeat-fields > label { display: grid; gap: .35rem; font-size: .86rem; font-weight: 600; min-width: 0; }
.repeat-fields :is(select, input[type="date"]) { width: 100%; min-width: 0; }
fieldset { display: flex; flex-wrap: wrap; gap: .5rem .75rem; margin: 0; border: 0; padding: 0; }
legend { margin-bottom: .35rem; padding: 0; font-size: .86rem; font-weight: 600; }
.weekday { display: inline-flex; align-items: center; gap: .25rem; min-height: 2rem; font-size: .85rem; }
</style>
