<template>
  <div class="fullscreen text-center q-pa-md flex flex-center">
    <div>
      <h1 class="text-h3 q-my-none">Page not found</h1>
      <p class="text-body1 q-mt-md">There's nothing at this address.</p>
      <q-btn color="primary" unelevated :to="{ name: 'board' }" label="Go to the Board" no-caps />
    </div>
  </div>
</template>

<script setup lang="ts">
defineOptions({ name: 'ErrorNotFound' })
</script>
