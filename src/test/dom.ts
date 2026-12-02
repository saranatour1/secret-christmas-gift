// Setup for component tests, which run in jsdom: import it first in any test
// file that starts with `// @vitest-environment jsdom`. jsdom leaves out some
// browser APIs the page and ui-sdk use, so they're stubbed here.
import { cleanup } from '@testing-library/react'
import { afterEach } from 'vite-plus/test'

declare global {
  var __UI_SDK_STRICT__: boolean | undefined
}
globalThis.__UI_SDK_STRICT__ = true

// What ui-sdk's components need (see the ui-sdk skill's testing guide).
HTMLElement.prototype.showPopover = function () {}
HTMLElement.prototype.hidePopover = function () {}
Element.prototype.getAnimations = () => []
Element.prototype.scrollIntoView = function () {}
Element.prototype.checkVisibility = () => true
Element.prototype.getClientRects = () => [] as unknown as DOMRectList
document.elementFromPoint = () => null
document.elementsFromPoint = () => []
// jsdom has no ResizeObserver.
globalThis.ResizeObserver = class {
  observe() {}
  unobserve() {}
  disconnect() {}
}
document.head.append(
  Object.assign(document.createElement('style'), {
    textContent: '[popover] { display: block !important }',
  }),
)

// The rule from styles.css that swaps a pending button's words, so its name
// in tests is what people see: "Send", not "SendSending…".
document.head.append(
  Object.assign(document.createElement('style'), {
    textContent: `[data-slot='button']:not([data-pending]) [data-show='pending'],
      [data-slot='button'][data-pending] [data-show='idle'] { display: none }`,
  }),
)

// What the page needs: reduced motion, so the gift opens without animating,
// a canvas that draws nothing, and pictures and fonts that load at once.
window.matchMedia = (query: string) =>
  ({
    matches: query.includes('prefers-reduced-motion'),
    media: query,
    onchange: null,
    addEventListener() {},
    removeEventListener() {},
    addListener() {},
    removeListener() {},
    dispatchEvent: () => false,
  }) as MediaQueryList
const canvas: unknown = new Proxy(() => canvas, {
  get: (_, key) => (key === Symbol.toPrimitive ? () => 0 : canvas),
  apply: () => canvas,
})
HTMLCanvasElement.prototype.getContext = (() =>
  canvas) as unknown as HTMLCanvasElement['getContext']
HTMLImageElement.prototype.decode = () => Promise.resolve()
Object.defineProperty(document, 'fonts', {
  value: Object.assign(new EventTarget(), {
    load: () => Promise.resolve([]),
    ready: Promise.resolve(),
  }),
})

afterEach(cleanup)
