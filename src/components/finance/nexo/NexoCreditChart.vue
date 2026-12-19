<template>
  <NexoAllocationDonut
    title="Crédito por categoria"
    :show-total="true"
    :totals="{ income: 0, expense: summary.expense || 0 }"
    :macro-distribution="summary.categories || []"
    :format-money="formatMoney"
    :selected-category="selectedCategory"
    @category-selected="$emit('category-selected', $event)"
  >
    <template #controls><slot name="controls" /></template>
  </NexoAllocationDonut>
</template>
<script>
import NexoAllocationDonut from "./NexoAllocationDonut.vue";
export default {
  components: { NexoAllocationDonut },
  emits: ['category-selected'],
  props: { selectedCategory: { type: String, default: null }, summary: { type: Object, required: true }, formatMoney: { type: Function, required: true } },
};
</script>
