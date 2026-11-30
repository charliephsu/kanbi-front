/**
 * Browser features jsdom doesn't have. These stand in for the browser, not
 * for app code: the system colour scheme (light), element resizing (jsdom
 * never lays anything out, so nothing ever resizes) and window scrolling.
 */

if (typeof window.matchMedia !== 'function') {
  window.matchMedia = (query: string): MediaQueryList => ({
    matches: false,
    media: query,
    onchange: null,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
    dispatchEvent: () => false,
  })
}

window.scrollTo = () => {}
Element.prototype.scrollTo = () => {}

if (typeof globalThis.ResizeObserver !== 'function') {
  globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
}
