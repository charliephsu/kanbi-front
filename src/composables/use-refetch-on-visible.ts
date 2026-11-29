import { onBeforeUnmount, onMounted } from 'vue'

/** Calls `refetch` each time the browser tab becomes visible again. */
export function useRefetchOnVisible(refetch: () => unknown): void {
  function onVisibilityChange() {
    if (document.visibilityState === 'visible') void refetch()
  }

  onMounted(() => document.addEventListener('visibilitychange', onVisibilityChange))
  onBeforeUnmount(() => document.removeEventListener('visibilitychange', onVisibilityChange))
}
