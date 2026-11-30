/**
 * Mounts the real app (the real router, Pinia and API client) at a route,
 * talking to the fake Kanbi API over HTTP. Tests drive it the way a user
 * would and check what is on screen.
 */
import { flushPromises, mount, type DOMWrapper, type VueWrapper } from '@vue/test-utils'
import { createPinia } from 'pinia'
import { Notify, Quasar } from 'quasar'
import { createMemoryHistory } from 'vue-router'
import { vi } from 'vitest'
import App from '@/App.vue'
import { createAppRouter } from '@/router/create-app-router'
import { quasarFrameworkConfig } from '@/quasar-options'

const mounted: VueWrapper[] = []

/** The mounted app, as `mountApp` returns it. */
export type AppWrapper = VueWrapper

export async function mountApp(path = '/') {
  const router = createAppRouter(createMemoryHistory())
  await router.push(path)
  await router.isReady()

  const wrapper = mount(App, {
    attachTo: document.body,
    global: {
      plugins: [
        // The same Quasar plugins as quasar.config.ts.
        [Quasar, { config: quasarFrameworkConfig, plugins: { Notify } }],
        router,
        createPinia(),
      ],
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

/**
 * Clicks the button named `label`, as a user would: by its visible text, or
 * by its `aria-label` when it shows only an icon.
 */
export async function clickButton(
  wrapper: Pick<VueWrapper, 'findAll'>,
  label: string,
): Promise<void> {
  const button = wrapper
    .findAll('button')
    .find((b) => b.attributes('aria-label') === label || b.text().trim() === label)
  if (button === undefined) throw new Error(`No "${label}" button on screen`)
  await button.trigger('click')
}

/**
 * The text of every toast on screen, as one string. Toasts live outside the
 * app's root element. Each test starts with none (see setup.ts).
 */
export function toastsOnScreen(): string {
  return [...document.querySelectorAll('[role="alert"]')]
    .map((toast) => toast.textContent ?? '')
    .join('\n')
}

/**
 * The error message tied to the field with this label, found the way a
 * screen reader finds it (`aria-errormessage`), or null when it has none.
 */
export function fieldError(within: DOMWrapper<Element>, label: string): string | null {
  const field = within.get(`[aria-label="${label}"]`)
  if (field.attributes('aria-invalid') !== 'true') return null
  const messageId = field.attributes('aria-errormessage')
  return messageId === undefined ? null : (document.getElementById(messageId)?.textContent ?? null)
}
