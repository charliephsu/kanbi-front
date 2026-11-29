import { defineRouter } from '#q-app'
import { createWebHashHistory, createWebHistory } from 'vue-router'
import { createAppRouter } from './create-app-router'

export default defineRouter(() =>
  createAppRouter(
    import.meta.env.QUASAR_VUE_ROUTER_MODE === 'history'
      ? createWebHistory(import.meta.env.QUASAR_VUE_ROUTER_BASE)
      : createWebHashHistory(import.meta.env.QUASAR_VUE_ROUTER_BASE),
  ),
)
