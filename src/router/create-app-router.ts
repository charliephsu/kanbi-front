import { createRouter, type RouterHistory } from 'vue-router'
import routes from './routes'

/** The app's router. The app passes browser history; tests pass memory history. */
export function createAppRouter(history: RouterHistory) {
  return createRouter({
    scrollBehavior: () => ({ left: 0, top: 0 }),
    routes,
    history,
  })
}
