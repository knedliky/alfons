/**
 * Motif Design Library
 *
 * CSS tokens are separate entry points — import them directly:
 *   @import '@motivka/design/public';
 *   @import '@motivka/design/base';
 *
 * Component usage:
 *   import { Button, Input } from '@motivka/design';
 *
 * Themes are token values applied with data-theme, never a script context
 * (D-238): <div data-theme="admin"> puts its subtree on the admin overlay.
 */
export * from './components/index.js';
