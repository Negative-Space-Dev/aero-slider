/**
 * The focused element in the document or shadow root that holds `node`. Inside a shadow root,
 * `document.activeElement` is the shadow host, never the element in the root that has focus.
 */
export const activeElementIn = (node: Node): Element | null =>
  (node.getRootNode() as Document | ShadowRoot).activeElement;

/**
 * The element an event started on. A listener on `window` sees an event from inside a shadow root
 * as coming from the shadow host.
 */
export const originOf = (event: Event): EventTarget | null =>
  event.composedPath()[0] ?? event.target;
