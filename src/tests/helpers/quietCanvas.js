/**
 * jsdom prints "Not implemented: HTMLCanvasElement.getContext" to stderr on every call.
 * Without the canvas package it returns null anyway, so return null quietly instead.
 * No-op in the default node environment (no HTMLCanvasElement); tests that need a
 * real context stub getContext themselves.
 */
if (typeof HTMLCanvasElement !== 'undefined') {
  HTMLCanvasElement.prototype.getContext = function getContext() {
    return null;
  };
}
