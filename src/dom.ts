/**
 * The focused element in the document or shadow root that holds `node`. Inside a shadow root,
 * `document.activeElement` is the shadow host, never the element in the root that has focus.
 */
export const activeElementIn = (node: Node): Element | null =>
  (node.getRootNode() as Document | ShadowRoot).activeElement ?? null;
