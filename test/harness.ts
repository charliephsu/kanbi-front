/**
 * Mounts the real app (the real router, Pinia and API client) at a route,
 * talking to the fake Kanbi API over HTTP. Tests drive it the way a user
 * would and check what is on screen.
 */
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createPinia } from 'pinia'
import { Quasar } from 'quasar'
import { createMemoryHistory } from 'vue-router'
import { vi } from 'vitest'
import App from '@/App.vue'
import { createAppRouter } from '@/router/create-app-router'
import { quasarFrameworkConfig } from '@/quasar-options'

const mounted: VueWrapper[] = []

export async function mountApp(path = '/') {
  const router = createAppRouter(createMemoryHistory())
  await router.push(path)
  await router.isReady()

  const wrapper = mount(App, {
    attachTo: document.body,
    global: {
      plugins: [[Quasar, { config: quasarFrameworkConfig }], router, createPinia()],
    },
  })
  mounted.push(wrapper)

  return { wrapper, router }
}

/** Unmounts every app mounted in the current test. */
export function unmountAll(): void {
  while (mounted.length > 0) mounted.pop()?.unmount()
}

/** Waits until `assertion` stops throwing, letting requests settle between tries. */
export async function eventually(assertion: () => void): Promise<void> {
  await vi.waitFor(async () => {
    await flushPromises()
    assertion()
  })
}

/** Simulates the user switching back to this browser tab. */
export function returnToTab(): void {
  setVisibility('visible')
}

/** Simulates the user switching to another browser tab. */
export function leaveTab(): void {
  setVisibility('hidden')
}

function setVisibility(state: DocumentVisibilityState): void {
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => state })
  document.dispatchEvent(new Event('visibilitychange'))
}
