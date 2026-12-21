// jsdom has no layout or scrolling. A component that scrolls a line into view (ChangesPanel) gets a no-op here, so a
// frame callback that runs after a test does not throw. Node test files have no Element, so the stub is applied only
// where jsdom is present.
if (typeof Element !== 'undefined' && typeof Element.prototype.scrollIntoView !== 'function') {
  Element.prototype.scrollIntoView = () => undefined;
}
