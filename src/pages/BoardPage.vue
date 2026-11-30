<template>
  <q-page class="board-page column no-wrap q-pa-md">
    <div v-if="board" class="column no-wrap col">
      <h1 class="text-h5 q-my-none q-mb-md">{{ board.name }}</h1>
      <div class="board-page__columns row no-wrap items-start q-gutter-md col">
        <BoardColumn v-for="column in board.columns" :key="column.id" :column="column" />
      </div>
    </div>

    <div v-else-if="loading" role="status" class="column flex-center col q-gutter-sm">
      <q-spinner size="3em" color="primary" />
      <div>Loading Board…</div>
    </div>

    <div v-else-if="error?.kind === 'not-found'" class="column flex-center col q-gutter-md">
      <q-icon name="dashboard" size="4em" color="grey-6" />
      <div class="text-h6">This server has no Board yet</div>
      <q-btn color="primary" label="Retry" @click="boardStore.fetchBoard()" />
    </div>

    <div v-else-if="error" class="column flex-center col q-gutter-md">
      <div class="text-h6">The Board couldn't be loaded</div>
      <q-btn color="primary" label="Retry" @click="boardStore.fetchBoard()" />
    </div>

    <TaskDialog />
  </q-page>
</template>

<script setup lang="ts">
import { storeToRefs } from 'pinia'
import { onMounted } from 'vue'
import BoardColumn from '@/components/BoardColumn.vue'
import TaskDialog from '@/components/TaskDialog.vue'
import { useRefetchOnVisible } from '@/composables/use-refetch-on-visible'
import { useBoardStore } from '@/stores/board-store'

defineOptions({ name: 'BoardPage' })

const boardStore = useBoardStore()
const { board, loading, error } = storeToRefs(boardStore)

onMounted(() => void boardStore.fetchBoard())
useRefetchOnVisible(() => boardStore.fetchBoard())
</script>

<style scoped lang="scss">
.board-page__columns {
  overflow-x: auto;
}
</style>
