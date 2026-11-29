<template>
  <section
    data-column
    class="board-column column no-wrap q-pa-sm rounded-borders"
    :aria-labelledby="headingId"
  >
    <h2 :id="headingId" class="text-subtitle1 text-weight-medium q-my-none q-px-xs q-pb-sm">
      {{ column.name }}
    </h2>
    <div class="column no-wrap q-gutter-y-sm">
      <BoardTask v-for="task in column.tasks" :key="task.id" :task="task" />
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import BoardTask from './BoardTask.vue'
import type { Column } from '@/stores/board-store'

defineOptions({ name: 'BoardColumn' })

const props = defineProps<{ column: Column }>()

const headingId = computed(() => `column-${props.column.id}-heading`)
</script>

<style scoped lang="scss">
.board-column {
  width: 280px;
  flex: 0 0 280px;
  background: rgba(0, 0, 0, 0.04);
}

.body--dark .board-column {
  background: rgba(255, 255, 255, 0.06);
}
</style>
