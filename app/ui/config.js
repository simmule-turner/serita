// Settings kept on this device: plain settings and secrets (tokens, passwords), as two flat
// maps of string to string. The names match the settings file (core/settings-file.js).
// The settings live in the page's own storage; where the secrets live is app/ui/secret-store.js, and the setup screen says which.

import { browserSecrets } from './secret-store.js';
import { EDIT_ROWS } from '../../core/edit-rows.js';
import { RULES } from '../../core/agenda-rules.js';
import { EXPORT_VARS } from '../../core/export-vars.js';
export const SETTING_KEYS = Object.freeze([...Object.keys(RULES), ...Object.keys(EXPORT_VARS), ...EDIT_ROWS.map((r) => r[2]), 'serita-god-pad-opacity', 'org-use-speed-commands', 'org-speed-commands', 'org-use-property-inheritance', 'github.owner', 'github.repo', 'github.branch', 'webdav.url', 'webdav.username', 'sync.calendar', 'sync.contacts', 'sync.back', 'sync.ahead', 'appt-message-warning-time', 'appt-display-interval', 'sync.webdav', 'sync.username', 'view.mode', 'view.tabs', 'org-hide-emphasis-markers', 'org-hide-leading-stars', 'org-link-descriptive', 'org-icalendar-use-scheduled', 'org-icalendar-use-deadline', 'org-icalendar-include-todo', 'org-icalendar-include-body', 'org-icalendar-include-sexps', 'org-icalendar-exclude-tags', 'org-html-head', 'org-latex-packages-alist', 'org-startup-indented', 'org-table-widget-wrap-columns', 'org-table-widget-max-width-fraction', 'org-table-widget-font-size', 'org-table-widget-row-spacing', 'org-table-widget-zebra-stripe', 'view.lineNumbers', 'org-startup-truncated', 'view.fontSize', 'view.toolRowText', 'view.toolRowOutline', 'view.theme', 'view.colors.light', 'view.colors.dark', 'view.font', 'view.paragraphSpacing', 'org.tagsColumn', 'session.restore', 'view.beep', 'view.godCard', 'view.debugLog', 'view.debugWrap', 'org-agenda-files', 'org-agenda-custom-commands', 'org-capture-templates', 'org-refile-settings', 'org-agenda-prefix-settings', 'org-archive-location', 'org-log-into-drawer', 'org-log-repeat', 'org-log-done', 'org-log-reschedule', 'org-log-redeadline', 'org-log-refile', 'org-log-note-clock-out', 'org-clock-into-drawer', 'org-clock-in-switch-to-state', 'org-clock-out-switch-to-state', 'org-clock-out-when-done', 'epa-file-cache-passphrase-for-symmetric-encryption', 'org-clock-mode-line-total', 'org-clock-clocked-in-display', 'org-clock-goto-may-find-recent-task', 'org-confirm-babel-evaluate', 'org-src-fontify-natively', 'org-src-tab-acts-natively', 'org-yank-folded-subtrees', 'org-clock-string-limit', 'org-clock-idle-time', 'org-clock-auto-clock-resolution', 'org-duration-units', 'org-clock-out-remove-zero-time-clocks', 'org-enforce-todo-dependencies', 'org-enforce-todo-checkbox-dependencies', 'org-checkbox-hierarchical-statistics', 'org-hierarchical-todo-statistics', 'org-provide-todo-statistics', 'org-timer-default-timer', 'org-blank-before-new-entry', 'org-insert-heading-respect-content', 'org-duration-format', 'org-use-fast-todo-selection', 'org-use-tag-inheritance', 'org-tags-exclude-from-inheritance', 'org-archive-reversed-order', 'org-archive-subtree-add-inherited-tags', 'org-adapt-indentation', 'org-cycle-emulate-tab', 'tab-always-indent', 'fill-column', 'appt-active', 'appt-audible', 'org-clock-sound', 'calendar-latitude', 'calendar-longitude', 'calendar-location-name', 'org-pretty-entities', 'org-pretty-entities-include-sub-superscripts', 'org-use-sub-superscripts', 'org-cycle-open-archived-trees', 'org-startup-align-all-tables', 'org-startup-with-inline-images', 'org-image-actual-width', 'org-display-remote-inline-images', 'org-attach-id-dir', 'org-attach-method', 'org-attach-preferred-new-method', 'org-attach-auto-tag', 'org-attach-dir-relative', 'org-attach-use-inheritance', 'org-attach-store-link-p', 'org-attach-archive-delete', 'org-attach-expert', 'org-attach-id-to-path-function-list', 'attach.warnMb', 'attach.maxMb', 'user-login-name', 'user-full-name', 'calendar-time-display-form', 'org-weather-format', 'org-weather-refresh-interval', 'org-weather-temperature-unit', 'org-weather-speed-unit', 'org-log-note-headings', 'org-support-shift-select', 'org-link-abbrev-alist', 'serita-contact-photos', 'serita-agenda-search-context', 'org-agenda-text-search-extra-files', 'org-modules', 'org-priority-highest', 'org-priority-lowest', 'org-priority-default', 'org-agenda-time-grid', 'org-agenda-show-current-time-in-grid', 'org-agenda-current-time-string', 'org-sort-agenda-notime-is-late', 'org-sort-agenda-noeffort-is-high', 'org-agenda-sorting-strategy', 'org-agenda-tags-column', 'org-contacts-birthday-format', 'org-agenda-cmp-user-defined', 'org-habit-graph-column', 'org-habit-preceding-days', 'org-habit-following-days', 'org-habit-show-habits', 'org-habit-show-habits-only-for-today', 'org-habit-show-all-today', 'org-habit-show-done-always-green', 'org-habit-today-glyph', 'org-habit-completed-glyph', 'org-habit-scheduled-past-days', 'org-link-search-must-match-exact-headline', 'org-link-keep-stored-after-insertion', 'org-id-link-to-org-use-id', 'org-footnote-auto-label', 'org-footnote-section', 'org-footnote-define-inline', 'org-footnote-auto-adjust', 'org-archive-mark-done', 'org-archive-save-context-info', 'org-refile-allow-creating-parent-nodes', 'org-agenda-use-time-grid', 'org-agenda-include-diary', 'diary-file', 'calendar-date-style', 'calendar-holidays', 'holiday-local-holidays', 'diary-show-holidays-flag', 'org-contacts-files', 'org-contacts-birthday-property', 'serita-offline-files', 'serita-init-file', 'serita-extra-menu']);
export const SECRET_KEYS = Object.freeze(['github.token', 'webdav.password', 'sync.password']);

/**
 * @param {{ getItem(k: string): string|null, setItem(k: string, v: string): void }} store
 * @param {ReturnType<typeof browserSecrets>} [vault] where the secrets are kept
 */
export function createConfig(store, vault = browserSecrets(store)) {
  const load = (k) => {
    const raw = store.getItem(k);
    return raw === null ? {} : JSON.parse(raw);
  };
  const keep = (map, allowed) => Object.fromEntries(Object.entries(map).filter(([k, v]) => allowed.includes(k) && typeof v === 'string'));
  const listeners = new Set();
  const changed = () => { for (const cb of listeners) cb(); };
  return {
    onChange(cb) { listeners.add(cb); return () => listeners.delete(cb); },
    settings: () => load('serita.settings'),
    secrets: () => vault.all(),
    /** Resolves when the last change of the secrets is stored; rejects when it could not be. */
    stored: () => vault.stored(),
    /** Sets values from a map; an empty string removes the key. */
    update({ settings = {}, secrets = {} }) {
      const s = { ...load('serita.settings'), ...keep(settings, SETTING_KEYS) };
      const x = { ...vault.all(), ...keep(secrets, SECRET_KEYS) };
      for (const m of [s, x]) for (const k of Object.keys(m)) if (m[k] === '') delete m[k];
      store.setItem('serita.settings', JSON.stringify(s));
      if (Object.keys(secrets).length > 0) vault.set(x);
      changed();
    },
    /** Replaces everything, as an import does. */
    replaceAll({ settings, secrets }) {
      store.setItem('serita.settings', JSON.stringify(keep(settings, SETTING_KEYS)));
      vault.set(keep(secrets, SECRET_KEYS));
      changed();
    },
    githubReady() {
      const s = load('serita.settings');
      return !!(s['github.owner'] && s['github.repo'] && vault.all()['github.token']);
    },
    webdavReady() {
      const s = load('serita.settings');
      return !!(s['webdav.url'] && s['webdav.username'] && vault.all()['webdav.password']);
    },
  };
}
