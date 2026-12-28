# Provenance log

Required by SPEC section 3, rule 5. One entry per module: who wrote it, which documents it was written from, and a statement about encumbered code.

Entry format:

    ## <module path>
    - Written by: <name or session>, <date>
    - Written from: <documents>
    - Statement: <no GNU Emacs, Org, or org-pwa source was read or consulted / exceptions>

## Project-level entries

### Session 2026-11-21: foundations planning
- Written by: Claude (Sonnet 5.5) session, 2026-11-21
- Written from: SPEC.md (as provided by the author); the Org Mode Compact Guide table of contents at https://orgmode.org/guide/ retrieved 2026-11-21 (titles only, see GUIDE-NODES.org)
- Statement: No GNU Emacs source, Org source, org-pwa source, or code derived from them was read, searched for, or fetched in this session. Limits of that statement: the model has general background knowledge of Org mode from its training, which cannot be audited; and the session's memory store holds the author's working preferences for org-pwa (process notes, not code). The spec's author states the spec was written by a session that had read parts of Emacs and Org source; the reviewer should confirm the spec's wording is behavioral only (SPEC section 3).

## Modules

Each tooling module below was written 2026-11-21 by the Claude (Sonnet 5.5) session from SPEC.md sections 3 and 11 and PROPOSAL-phase1.md only, using Node's standard library. Statement for every entry: no GNU Emacs, Org, or org-pwa source was read or consulted.

### `tools/license-check.mjs`
- Purpose: fail on a non-MIT project license or a dependency outside the lenient list (SPEC 3).

### `tools/denylist-check.mjs`
- Purpose: fail when source contains a string from `tools/denylist.txt` (license markers only so far; identifiers are added when identified).

### `tools/provenance-check.mjs`
- Purpose: fail when a code file has no entry in this log.

### `tools/dco-check.mjs`
- Purpose: fail when a commit lacks a Signed-off-by line.

### `core/names.js`
- Written from: SPEC 13.1 (storage names) and the author's examples (`github:home.org`, `local:notes.org`). Statement as above.

### `core/parse.js`
- Written from: SPEC 10 and 11 (lossless round trip, incremental reparse later) and the general shape of Org file syntax as an interface: headlines are stars then a space, then optional keyword, priority, comment marker, title and trailing tags; keyword lines, blocks with begin and end markers, drawers, tables, list items, planning lines. The Compact Guide was consulted only as a node list (`GUIDE-NODES.org`). The block rule (a begin line opens a block only when a matching end exists later) and the line classifier are the session's own design. Statement as above; the model's untraceable background knowledge of Org syntax applies.

### `core/serialize.js`
- Written from: SPEC 11 (parse then serialize returns the input). Statement as above.

### `core/document.js`
- Written from: PROPOSAL-phase1.md section 2 (immutable state, inverse patches, shared undo). The edit-batch and inverse-coordinate scheme is the session's own design. Statement as above.

### `app/interface/contract.js`, `app/interface/memory.js`
- Written from: PROPOSAL-phase1.md section 3 and SPEC 10 (the app interface, capability reporting, no imitation of missing capabilities, versioned writes with a conflict result). Statement as above.

### `app/storage/kv-memory.js`, `app/storage/kv-idb.js`, `app/storage/local.js`
- Written from: PROPOSAL-phase1.md and SPEC 4 and 13.1 (local app storage provider, versioned writes). The key-value contract (get, atomic update, keys) and the version-per-write scheme are the session's own design. `kv-idb.js` uses the standard browser IndexedDB interface as documented on the web platform; no code was copied from any library. Statement as above.

### `app/storage/github.js`
- Written from: GitHub's published REST documentation for repository contents (get, create or update, delete) and git trees, fetched 2026-11-21 from docs.github.com. Endpoint paths, headers, body fields, the 1 MB inline limit and the tree limits come from it. The documentation does not say which status a stale or missing sha produces, so the provider decides conflicts by re-reading the file; that rule is the session's own design. Statement as above.

### `app/storage/webdav.js`, `app/storage/xml.js`
- Written from: RFC 4918 (WebDAV) and RFC 9110 (HTTP semantics) as read from rfc-editor.org on 2026-11-21: PROPFIND with Depth 1 and the 207 multi-status structure, collections marked in resourcetype, hrefs as absolute paths or URIs and percent-encoded, PUT failing with 409 when the parent collection is missing, MKCOL status codes, If-Match (strong comparison) and If-None-Match: * with 412 on failure. The RFC text read did not state the success codes for PUT and DELETE, so any 2xx is accepted. The conflict rule (re-read after 404 or 412) and the ETag requirements are the session's own design. The XML reader is original, written from the XML structure those replies use. No WebDAV client, library or server source was read. Statement as above.

### `test/fake-webdav.js`, `test/webdav.test.js`, `test/xml.test.js`
- Written from: the same RFC text (the fake follows the rules listed above) and the module descriptions. Statement as above.

### `core/bytes.js`, `app/storage/browse.js`, `test/sizes.test.js`
- Written from: the author's request (Open shows a file's size when it can) and RFC 4918 section 15.4 as read on 2026-11-21 (the getcontentlength property carries the HTTP Content-Length value; the RFC does not say when it may be absent, so a missing size is null) and GitHub's tree documentation (blob entries include size). Folder browsing from a flat file list is the session's own design. Statement as above.

### `core/settings-file.js`, `test/settings-file.test.js`
- Written from: the author's decisions of 2026-11-21 (SPEC.md, "Settings export") and the Web Crypto API as documented (PBKDF2 key derivation, AES-GCM). The Org layout and the encrypted block are this project's own design. Statement as above.

### `app/main.js`, `app/ui/session.js`, `app/ui/config.js`, `app/ui/providers.js`, `app/ui/find.js`, `app/ui/recent.js`, `sw.js`, `index.html`, `app.css`, `manifest.webmanifest`
- Written from: the author's decisions and mockups of 2026-11-21 (SPEC.md, "Decided" tables), the author's screenshot of their own existing app for layout (shape of the screen only; no code), standard web platform documentation (service workers, Web App Manifest, IndexedDB, Web Crypto), and this project's own modules. The icons are generated plain images (a white letter on a green square). Statement as above.

- 0.11.20: keyboard focus after a sheet closes, the Menu button's focus, scroll position of the Settings screens and typed keys in the capture menu follow the author's decisions of 2026-11-27; no Emacs source or other program was consulted.
- 0.11.19: the Settings-wide search, single-panel Debugging and removal of Capture from the Menu follow the author's mockups and decisions of 2026-11-27; Skip and cross on a log note are the author's decision (no observed Emacs result: batch Emacs cannot cancel a note buffer); no Emacs source or other program was consulted.
- 0.11.18: the Settings regrouping (sections, search, Appearance and Debugging screens, Shift-selection and the three log rows) follows the author's mockups of 2026-11-27; the settings it exposes (org-log-done, org-log-reschedule, org-log-redeadline, org-support-shift-select) were already implemented from conformance results; no Emacs source or other program was consulted.

### `test/sw.test.js`, `test/config.test.js`, `test/find.test.js`, `test/recent.test.js`, `test/session.test.js`, `test/browser/app.mjs`, `test/browser/harness.mjs`
- Written from: the modules above and the author's decisions; expected values are hand-derived from those decisions, not from any other program. Statement as above.

### `core/outline.js`, `core/outline-edit.js`, `core/projection.js`, `app/ui/dom.js`, `app/ui/keys.js`, `app/ui/outline-view.js`, `test/outline.test.js`, `test/projection.test.js`, `test/keys.test.js`, `test/browser/views.mjs`
- Written from: the author's requests and mockups, and the Org Compact Guide's description of visibility cycling, #+STARTUP values, TODO sequences, and the structure-editing keys, read as behavior only. The fold model, projection, edit functions and key names are this project's own design. Statement as above.

### `app/ui/history.js`, `test/history.test.js`
- Written from: the author's request (a floating back button that returns to where the user came from, with a long press that says where) and the author's design. No other program or source was consulted. Statement as above.

### `core/lisp-list.js`, `core/effort.js`, `test/lisp-list.test.js`, `test/fixtures/emacs-effort.json`
- Written from: the author's request (agenda files kept as the list `init.el` would set) and the SPEC's storage names; the effort forms and the property text are the Emacs 30.1 conformance results for the ef-* cases, read as behavior only. Statement as above.

### `core/clock.js`, `test/clock.test.js`, `test/fixtures/emacs-clock.json`
- Written from: the author's request (clocking as Emacs does it) and the Emacs 30.1 conformance results for the ck-* cases (the text each key sequence leaves and the messages), read as behavior only. Statement as above.

### `core/body.js`, `test/body.test.js`
- Written from: the author's request (edit the text under a heading in the Outline view) and the author's design. No other program or source was consulted. Statement as above.

### `core/capture.js`, `core/lisp-read.js`, `test/capture.test.js`, `test/fixtures/emacs-capture.json`
- Written from: the author's request (capture as Emacs does it, templates stored as init.el writes them), the Org manual's description of capture templates, and the Emacs 30.1 conformance results for the cp-* cases (the text each template leaves and its errors), read as behavior only. Statement as above.

### `examples/*.org`, `test/examples.test.js`
- Written from: the author's request (SPEC.md section 9: a runnable example per chapter) and this project's own behavior. The text is original and dedicated to the public domain (CC0 1.0). No other program or source was consulted. Statement as above.

### `core/calendar.js`, `test/calendar.test.js`
- Written from: the author's request (a month to tap in the date prompt, with the time) and the calendar's own arithmetic (weeks start on Sunday; minutes step by five as the timestamp keys do). No other program or source was consulted. Statement as above.

### `core/refile.js`, `test/refile.test.js`
- Written from: the author's request (refile and archive as Emacs does), the Org manual's description of refile targets and archive locations, and the Emacs 30.1 conformance results for the rf-* and ar-* cases (the text each operation leaves, its messages and errors), read as behavior only. Statement as above.

### `app/ui/update.js`, `app/version.js`, `test/update.test.js`, `test/browser/update.mjs`
- Written from: the author's request (see an update, choose when to restart) and the service worker API as documented (waiting worker, updatefound, message ports, skipWaiting). Statement as above.

### `app/storage/device.js`, `test/device.test.js`
- Written from: the author's request (open and save files on a Chromebook) and the File System Access API as documented (file handles, permissions, createWritable). Names, versions by last-modified time and the permission handling are this project's own design. Statement as above.

### `app/storage/cached.js`
- Written from: SPEC 13.1 (offline cache for the GitHub and WebDAV providers, one commit per save, a three-way prompt on conflict) and the session's own design: a cache record per file holding the last server copy, an unsent local edit with a version token, and a queued delete; a sync that returns conflicts with base, mine and theirs. Only a typed network error counts as offline. Statement as above.

### `test/cached.test.js`
- Written from: the description above. Statement as above.

### `app/storage/conflict.js`
- Written from: the general idea of a three-way line merge (changes in different places combine; the same place changed differently is a conflict). The matching step is a standard longest-common-subsequence table written from its textbook definition. No diff or merge library or tool source was read. Statement as above.

### `test/fake-github.js`, `test/github.test.js`, `test/conflict.test.js`
- Written from: the same GitHub documentation (the fake follows the documented fields) and the module descriptions above. Statement as above.

### `app/interface/browser.js`
- Written from: PROPOSAL-phase1.md section 3 and SPEC 4 and 10 (browser implementation, capability reporting, no imitation of missing capabilities, native-only features reported unavailable). Browser feature names (clipboard, window.open, the file picker functions) are standard web platform interfaces. Statement as above.

### `test/local.test.js`, `test/browser.contract.test.js`
- Written from: the module descriptions above and the shared contract suite. Statement as above.

### `test/browser/run.mjs`
- Written from: SPEC 11 (browser smoke tests). A small static server and a Playwright launcher; Playwright is a development tool outside the project's dependencies. Statement as above.

### `test/contract.js`, `test/memory.contract.test.js`
- Written from: the interface description in PROPOSAL-phase1.md section 3; the shared suite every implementation must pass (SPEC 12, phase 9 gate). Statement as above.

### `test/parse.test.js`, `test/document.test.js`
- Written from: the module descriptions above; round-trip, metamorphic and seeded random tests per SPEC 11. Statement as above.

### `test/tools.test.js`
- Purpose: tests for the four checks above, written from their stated behavior.

## Conformance corpus

A separate repository holds questions (case files written by us) and results recorded by running GNU Emacs 30.1 on the maintainer's machine in batch mode through documented interfaces. No Emacs or Org source was read, and none is stored. The corpus is not imported by this repository and is not consulted while writing a module; mismatches found by the comparer are fixed from the Compact Guide and SPEC.

### `core/lines.js`, `core/killring.js`, `test/lines.test.js`, `test/browser/tools.mjs`
- Written from: the author's mockup and decisions (whole-line edits, a kill ring whose consecutive kills join), and observed results from the conformance corpus for M-RET and the TAB cycle, read as behavior only. Statement as above.

### `tools/install-hooks.mjs`, `.githooks/commit-msg`
- Written from: the git documentation (core.hooksPath, interpret-trailers). The hook signs off each commit, so the DCO check cannot fail for a missing line. Statement as above.

### `core/motion.js`, `test/motion.test.js`, `test/browser/motion.mjs`
- Written from: the author's decisions and observed results from the conformance corpus for the movement keys, read as behavior only. Statement as above.

### `core/properties.js`, `test/properties.test.js`, `app/ui/minibuffer.js`, `test/browser/commands.mjs`
- Written from: the author's mockups and decisions (the minibuffer row, Find with ▲ ▼ ✕, the command palette), and observed results from the conformance corpus for priorities, TODO states and property drawers, read as behavior only. Statement as above.

### `core/regexp.js`, `core/replace.js`, `core/sparse.js`, `core/timestamp.js`, `core/agenda.js`, `test/timestamp.test.js`, `test/agenda.test.js`, `test/regexp.test.js`, `test/replace.test.js`, `test/sparse.test.js`
- Written from: the Emacs manual's description of regexp syntax and query replace, and observed Emacs results (recorded as fixtures) read as data only. Statement as above.

### `core/diary.js`, `test/diary.test.js`
- Written from: observed Emacs 30.1 diary listings for the date forms and the calendar sexps (conformance v0.1.25), recorded as fixtures and read as behavior only. Statement as above.

### `core/holidays.js`, `test/holidays.test.js`
- Written from: observed Emacs 30.1 holiday lists for the general and Christian categories and the local forms (conformance v0.1.26), recorded as fixtures and read as behavior only, and the published Gauss/Meeus rule for the date of Easter. Statement as above.

### `app/ui/viewport.js`, `test/browser/keyboard.mjs`
- Written from: the standard Visual Viewport API (resize and scroll events, height and offsetTop). Statement as above.

### `core/contacts.js`, `test/contacts.test.js`, `test/diary-display.test.js`
- Written from the lists Emacs 30.1 showed for diary continuation, non-marking and time lines (conformance v0.1.33), and: observed Emacs 30.1 results with org-contacts 1.3 for which dates and properties it accepts (conformance v0.1.30 to v0.1.32), and the author's example contacts and agenda with the lines Emacs showed, read as behavior only. Statement as above.

### `core/solar.js`, `test/solar.test.js`
- Written from: the published equinox and solstice algorithm in Jean Meeus, Astronomical Algorithms, chapter 27, and the times Emacs 30.1 listed for 2026 to 2028 (conformance v0.1.26), read as behavior only. Statement as above.

### `core/agenda-filter.js`, `test/agenda-filter.test.js`
- Written from: observed Emacs 30.1 results for the agenda's tag, category, effort and regexp filters and for marks and bulk actions (conformance v0.1.23 and v0.1.24), read as behavior only. Statement as above.

### `test/browser/appearance.mjs`
- Written from: the author's mockup and decisions (Appearance screen, heading swipe, restore of open files). Statement as above.

### `core/table.js`, `test/table.test.js`
- Written from: the Org manual's description of tables and observed Emacs 30.1 results with Org 9.7.11 for the table keys, alignment, sorting, conversion, import and export (conformance v0.1.34), recorded as fixtures and read as behavior only. Statement as above.

### `core/prefix.js`, `test/prefix.test.js`
- Written from: observed Emacs 30.1 results with Org 9.7.11 for `org-agenda-prefix-format` and `org-agenda-category-icon-alist` (conformance v0.1.37), recorded as fixtures and read as behavior only. Statement as above.

### `core/universal.js`, `test/universal.test.js`, `test/prefix-args.test.js`
- Written from: the Emacs manual's description of the universal argument and observed Emacs 30.1 results with Org 9.7.11 for refile, cycling, TODO states, heading insertion and table sorting with a prefix (conformance v0.1.38), recorded as fixtures and read as behavior only. Statement as above.

### `app/storage/timeout.js`, `test/timeout.test.js`
- Written from: the Fetch standard's AbortController interface. No other project's code was consulted.

### `core/calc.js`, `core/units.js`, `core/tblfm.js`, `test/tblfm.test.js`, `test/fixtures/emacs-tblfm.json`
- Written from: the Org manual's chapter on the spreadsheet (references, ranges, flags, #+TBLFM: lines) and the Calc manual's description of algebraic entry and of units (usimplify), the unit sizes from standard reference tables, and observed Emacs 30.1 results with Org 9.7.11 for formula questions (conformance v0.1.40 to v0.1.53, the unit names and sizes from conversions the oracle performed), recorded as the fixture and read as behavior only. Statement as above.

### `core/tblcmd.js`, `test/tblcmd.test.js`, `test/fixtures/emacs-tblcmd.json`, `test/fixtures/emacs-iterate.json`
- Written from: the Org manual's description of recalculation (C-c *, C-u C-c *, C-u C-u C-c *, C-c =, C-u C-c =) and observed Emacs 30.1 results with Org 9.7.11 for the commands and messages (conformance v0.1.41, v0.1.42 and v0.1.49), recorded as the fixture and read as behavior only. No other project's code was consulted.

### `core/tblisp.js`
- Written from: the Emacs Lisp manual's descriptions of the functions it implements (arithmetic, strings, format, format-time-string, date-to-time) and observed Emacs 30.1 results with Org 9.7.11 for Lisp formulas (conformance v0.1.41), recorded as fixtures and read as behavior only. Statement as above.

### `core/plot.js`, `test/plot.test.js`, `test/fixtures/emacs-plot.json`, `test/fixtures/emacs-plotscript.json`
- Written from: the Org manual's section on org-plot (the `#+PLOT:` options and plot types) and observed Emacs 30.1 results with Org 9.7.11 for option merging, defaults and the gnuplot script it produces (conformance v0.1.45 to v0.1.48, gnuplot stubbed), recorded as fixtures and read as behavior only. The charts are drawn by Serita's own SVG code. No other project's code was consulted.

### `core/elisp.js`, `test/capture-templates.test.js`, `test/fixtures/emacs-capture-templates.json`, `test/fixtures/user-templates.el`
- Written from: the Emacs Lisp manual's descriptions of the functions it implements (let, setq, dolist, format, re-search-forward and re-search-backward, insert, replace-match, flush-lines) and observed Emacs 30.1 results with Org 9.7.11 for capture into a function target, :prepare-finalize, item bullets and numbering, tag alignment and table formulas after capture (conformance v0.1.55 and v0.1.56), recorded as fixtures and read as behavior only. user-templates.el is the author's own configuration. No other project's code was consulted.

### `core/tblexport.js`, `core/orgmarkup.js`, `core/entities.js`, `test/table-transfer.test.js`, `test/orgmarkup.test.js`, `test/orgmarkup-cells.test.js`, `test/fixtures/emacs-table-transfer.json`, `test/fixtures/emacs-markup-cells.json`
- Written from: the Org manual's chapters on tables (exporting, importing, rectangles, recalculation marks) and observed Emacs 30.1 results with Org 9.7.11 for orgtbl-to-csv, -tsv, -orgtbl, -generic, -latex, -html, -texinfo and -unicode, org-table-import, org-table-convert-region, rectangle copy, cut and paste, mark rotation, and the translation of inline markup, links, entities and special strings in cells (conformance v0.1.54, v0.1.57, v0.1.58 and v0.1.64 to v0.1.67; the entity table is a dump of org-entities), recorded as fixtures and read as behavior only. No other project's code was consulted.

### `core/init.js`, `test/init.test.js`, `test/fixtures/init/`
- Written from: the Emacs Lisp manual's descriptions of load, setq, defvar, defun and add-to-list (the new element goes first unless APPEND is given). The fixtures are the author's own configuration files. No other project's code was consulted.

### `core/subtree.js`, `test/subtree.test.js`, `test/fixtures/emacs-subtree.json`
- Written from: the Org manual's description of cutting, copying and pasting subtrees and observed Emacs 30.1 results with Org 9.7.11 for org-cut-subtree, org-copy-subtree and org-paste-subtree. No other project's code was consulted.

### `test/conditional.test.js`
- Written from: the HTTP standard's description of conditional requests (If-None-Match and 304). No other project's code was consulted.

### `core/datetree.js`, `test/datetree.test.js`, `test/capture-clock.test.js`, `test/fixtures/emacs-datetree.json`
- Written from: the Org manual's description of capture targets for date and week trees and observed Emacs 30.1 results with Org 9.7.11 for where an entry, item, checkitem, plain text or table row goes (existing and missing years, months, weeks and days, ordering, :prepend, :empty-lines, +prompt, file+olp+datetree), and for :clock-in, :clock-keep and :clock-resume (conformance v0.1.63), recorded as fixtures and read as behavior only. No other project's code was consulted.

### `core/extra-menu.js`, `test/extra-menu.test.js`
- Written from: the Emacs Lisp manual's description of easy-menu-define (menu items as vectors with :help, :enable and :visible, the "---" separator, submenus as lists) and observed Emacs 30.1 results with Org 9.7.11 for org-capture-select-template (groups, keys, order) and org-find-olp (conformance v0.1.61 to v0.1.63). No other project's code was consulted.

### `core/links.js`, `core/footnote.js`, `core/emphasize.js`, `core/emphasis.js`, `app/ui/inline.js`, `app/ui/linkcmds.js`, `test/links.test.js`, `test/footnote.test.js`, `test/emphasize.test.js`, `test/emphasis.test.js`, `test/insert-link.test.js`, `test/browser/links.mjs`, `test/fixtures/emacs-objects.json`, `test/fixtures/emacs-entry-links.json`, `test/fixtures/emacs-insert-link.json`, `test/fixtures/emacs-footnote.json`, `test/fixtures/emacs-emphasize.json`, `test/fixtures/emacs-emphasis.json`
- Written from: the Org manual's chapters on hyperlinks (link formats, internal links, search options, abbreviations, handling links), footnotes and emphasis markup, and observed Emacs 30.1 results with Org 9.7.11 for link parsing, org-open-at-point, org-store-link, org-insert-link, org-footnote-action and org-emphasize (conformance v0.1.70 to v0.1.75). No other project's code was consulted, and no Emacs or Org source was read.

### `test/datetree2.test.js`, `test/recalc-marks.test.js`, `test/fixtures/emacs-datetree2.json`, `test/fixtures/emacs-recalc-marks.json`
- Written from: the Org manual's description of date and week trees and of recalculation marks, and observed Emacs 30.1 results with Org 9.7.11 for ISO-year week trees, month trees, prompted dates, and which rows a recalculation covers (conformance v0.1.68 and v0.1.69). No other project's code was consulted.

### `core/lists.js`, `test/lists.test.js`, `test/lists2.test.js`, `test/browser/lists.mjs`, `test/fixtures/emacs-lists.json`, `test/fixtures/emacs-lists2.json`, `test/fixtures/emacs-paste-subtree.json`
- Written from: the Org manual's chapter on plain lists (items, bullets, numbering, checkboxes, sorting) and observed Emacs 30.1 results with Org 9.7.11 for M-RET, M-S-RET, C-c -, org-toggle-item, org-toggle-heading, org-toggle-checkbox with prefix arguments, org-sort-list, list repair, item moves and indents, and org-paste-subtree with prefix arguments (conformance v0.1.73). No other project's code was consulted.

### `test/lists3.test.js`, `test/dateprompt.test.js`, `test/fixtures/emacs-lists3.json`, `test/fixtures/emacs-dateprompt.json`, `test/fixtures/emacs-dateprefill.json`
- Written from observed Emacs 30.1 results with Org 9.7.11 for C-c - with prefix arguments, S-left and S-right on item lines, and the date a prompt gives when it starts from a date already set (conformance v0.1.76, v0.1.77 and v0.1.78 and v0.1.79: li3-*, li4-*,li5-*, dp-*, dt-*, dd-*, ddr-*); no Emacs or Org source was read.

### `test/logbook.test.js`, `test/browser/logging.mjs`, `test/fixtures/emacs-logging.json`
- Logging, radio targets, multi-line emphasis, typed dates and list details were written from observed Emacs 30.1 results (conformance v0.1.74 and v0.1.75: lg-*, rt-*, me-*, dq-*, li2-*); no Emacs or Org source was read.
- 0.11.11: the date prompt starting from the date already set follows the org-read-date default described in the Org manual and the `+N` / `++N` results of conformance v0.1.75 (dq-*); conformance v0.1.76 (dp-*) asks Emacs for the prompt text. The browser tests for it, for radio taps in the Outline view, for S-right on a bullet and for multi-line emphasis markers were written by us.

### 0.11.21: `core/solar.js` (sunriseSunset), `core/diary.js`, `test/sunrise.test.js`, `test/fixtures/emacs-sunrise.json`, `core/sparse.js` (dateSparse, deadlineSparse), `core/links.js` (radioBreaks), `core/timestamp.js` (formatHeading, closing notes for repeats), `core/outline.js` (startupLog), `core/init.js`, `examples/logging.org`, `test/fixtures/emacs-sparse-dates.json`, `test/fixtures/emacs-sparse-deadlines.json`, `test/fixtures/emacs-radio-breaks.json`, `test/fixtures/emacs-repeat-log.json`, `test/fixtures/emacs-logging.json` (org-log-refile)
- Written from observed Emacs 30.1 results with Org 9.7.11: sparse trees by date and radio targets over line breaks (conformance v0.1.76: sd-*, rt3-*), the refile log line (v0.1.74: lg-refile*), deadline sparse trees, repeat and closing-note logs, log note headings, `#+STARTUP: log*` words and `C-c .` on an existing stamp (v0.1.80: cd-*, se-*, rp-*, nh-*, sx-*, ts-*; v0.1.81: rf-*, np-*, ts-*, ds-*, kw-*); no Emacs or Org source was read. The note prompt texts follow the buffer text recorded in v0.1.81 (np-*).
- Sunrise and sunset use the published NOAA low-precision solar position method (equation of time and declination from the Julian century); the zenith angle 90.6 degrees was fitted to Emacs 30.1's results (v0.1.80 sun-*, v0.1.81 sn-*), and times can differ from Emacs by a minute.
- calendar-time-display-form, solar-sunrise-sunset, solar-time-string and the diary sexp forms when, let, format, apply, car, cadr and nth follow the Emacs manual's descriptions and Emacs 30.1's results for the 24-hour and 12-hour forms (v0.1.80 sun-h24, sun-h12ampm); calendar-current-date reads the device's date; string-replace and replace-regexp-in-string follow the Emacs manual (the regexp through the Emacs regexp translator).

### 0.11.22: `core/agenda.js` (sexpStamps, headline timestamps), `test/sexp-stamps.test.js`, `test/fixtures/emacs-sexp-stamps.json`
- Written from observed Emacs 30.1 results with Org 9.7.11 (conformance v0.1.82: ts-*): a timestamp in a headline and `<%%(sexp)>` in a headline, a body line or after SCHEDULED/DEADLINE show the heading on each day the sexp holds. Conformance v0.1.83 (ss-*) shows that the heading appears as written whatever the sexp returns (a string, a cons), and that a sexp that is nil or fails shows nothing.

### 0.11.29: `core/weather.js`, `core/diary.js` (org-weather, defineFunctions: init-file defuns callable from diary sexps), `core/init.js`, `app/main.js` (refreshWeather, org-weather-refresh), `test/weather.test.js`, `test/browser/weather.mjs`, `app/main.js` (the Agenda's Calendar button, × in the title row), `app.css` (the Agenda's top like the Calendar's), `test/browser/sun.mjs`, `test/browser/commands.mjs`, `core/pretty.js`, `app/ui/inline.js` (drawn scripts and entities), `core/sparse.js` (dateSparse type), `core/timestamp.js` (user, %u/%U), `app/ui/keys.js` (enter), `test/round88.test.js`, `test/fixtures/emacs-round88.json`, `examples/outline.org`, `examples/dates.org`, `examples/config.org`, `test/browser/scripts.mjs`, `test/fixtures/emacs-round89.json`, `test/fixtures/emacs-round90.json` (the case cd-neg was dropped from `emacs-sparse-deadlines.json`: it was recorded with a clock that disagreed with the date given to Org, and dd-neg replaces it)
- Written from the author's table of org-weather-format placeholders and units, and Open-Meteo's published parameters and WMO weather-code table at https://open-meteo.com/en/docs (fetched 2026-11-28). The forecast in the tests is hand-built in the shape that page describes. No Emacs, Org or org-weather source was read.

### 0.11.28: `app/main.js` (note prompt, unplanHere, C-u C-c ., startup settings), `app/ui/inline.js`, `app/ui/outline-view.js`, `core/timestamp.js` (removePlanning, stamp ranges), `core/init.js`, `test/unplan.test.js`, `test/fixtures/emacs-unplan.json`, `test/browser/logging.mjs`, `test/browser/commands.mjs`, `test/browser/links.mjs`
- Written from observed Emacs 30.1 results with Org 9.7.11: conformance v0.1.87 (sk-*) shows that a note saved empty logs the heading line alone and a canceled note logs nothing while the change itself stays; v0.1.81 ds-* shows the lines left by removing a schedule or deadline, that rescheduling drops CLOSED, and that leaving a done keyword in a file with log marks drops CLOSED; ts-cu-* shows what C-u C-c . puts in the prompt and keeps. The fixture holds the four ds-* buffers. Line numbers and wrapping come from display-line-numbers-mode and org-startup-truncated as the Emacs manual describes them. No Emacs or Org source was read.

### 0.11.27: `app.css` (the message line above the dimming layer behind every sheet), `test/browser/sun.mjs`
- Our own styling; the browser test checks the message is not under the dimming layer behind the Calendar and the month sheet.

### 0.11.26: `app.css` (the message line above the dimming layer in the Calendar), `test/browser/sun.mjs`
- Our own styling; the browser test checks that the message is not under the dimming layer.

### 0.11.25: `app/main.js` (the Calendar's Sun button), `test/browser/sun.mjs`
- The Sun button says what the S key says (conformance v0.1.86: cm-cal-day); its place in the row is our own layout.

### 0.11.24: `core/solar.js` (placeName, dateLabel, monthSunTimes), `app/main.js`, `test/sunrise.test.js`, `test/fixtures/emacs-sunrise-month.json`, `test/browser/sun.mjs`
- The sunrise-sunset message, its date prefix with an argument, the month list and the Calendar's S key follow Emacs 30.1's results (conformance v0.1.84: sr-*, v0.1.85: mo-*, v0.1.86: cm-*); the month sheet and its Copy and Close buttons are our own layout. The browser test was written by us.

### 0.11.23: `core/diary.js` (string-replace, replace-regexp-in-string, cons), `test/sunrise.test.js`
- string-replace and replace-regexp-in-string follow the Emacs manual; the regexp goes through the Emacs regexp translator. The sunrise tests fix their time zone, so they pass anywhere.

### 0.11.30: `core/outline.js` (foldArchived, cycle and cycleGlobal with openArchived), `core/weather.js` and `app/main.js` (the forecast kept in Celsius and km/h, converted when shown), `app/ui/keys.js` (C-TAB), `core/init.js`, `test/archived-cycle.test.js`, `test/fixtures/emacs-archived-cycle.json`, `test/weather.test.js`, `test/browser/scripts.mjs`, `test/browser/weather.mjs`, `examples/outline.org`, `examples/config.org`, `core/images.js`, `app/ui/images.js`, `app/ui/inline.js`, `app/ui/outline-view.js`, `app/storage/github.js`, `app/storage/webdav.js`, `app/storage/cached.js`, `app/interface/browser.js`, `app/interface/memory.js`, `app.css` (the sheet offset), `core/outline.js` (startupFolds folds archived trees), `app/ui/session.js`, `test/archived-startup.test.js`, `test/fixtures/emacs-archived-startup.json`, `test/images.test.js`, `test/browser/images.mjs`, `README.org`, `core/capture.js` (%n, %^T with the time), `test/capture.test.js`

### 0.12.0: `core/export-common.js`, `core/export-html.js`, `core/export-latex.js`, `core/export-slides.js`, `core/export-ascii.js`, `core/entities-ascii.js`, `core/dictionary.js`, `test/export-html.test.js`, `test/export-latex.test.js`, `test/export-slides.test.js`, `test/export-ascii.test.js`, `test/fixtures/emacs-export-html.json`, `test/fixtures/emacs-export-latex.json`, `test/fixtures/emacs-export-beamer.json`, `test/fixtures/emacs-export-ascii.json`, `test/browser/export.mjs`, `examples/export.org`, `examples/slides.org`
- The HTML, LaTeX, slides and plain-text exports follow Emacs 30.1's results (Org 9.7.11) as seen through the conformance oracle, rounds up to v0.1.100; the entity table and the translation dictionary are data read from that oracle. (Both tables, and `core/entities-ascii.js`, were replaced in 0.17.110 by tables made from public sources.) The page frame, the generator line, the themes and the slide player are our own. The tests replay the fixtures.

### 0.12.0: `core/info.js`, `core/manuals.js`, `tools/build-manual.mjs`, `app/ui/info.js`, `app/ui/palette.js`, `app/main.js` (Info menu entry, Help buttons, settings in alphabetical order), `app/ui/keys.js` (C-h i, C-h f), `manual/info.org`, `manual/keys.org`, `README.org`, `test/manual.test.js`, `test/browser/info.mjs`, `examples/info.org`
- The Info reader follows the Info keys and node model described in SPEC section 8 and the Emacs Info manual's list of keys as general knowledge; no Emacs or Org source was read. `core/manuals.js` is generated from `manual/*.org` and the README. The screens, Help buttons and bookmarks are our own design; the tests were written by us.

### 0.13.0: `core/export-ics.js`, `core/import-ics.js`, `core/vcard.js`, `core/export-common.js` (expandDocument, unescapeCode, the ASCII option keys), `core/export-ascii.js`, `core/export-html.js`, `core/export-latex.js`, `core/export-slides.js`, `core/dictionary.js`, `core/manuals.js`, `app/main.js` (Export formats, Import, the include reader), `tools/vcard-roundtrip.mjs`, `test/export-ics.test.js`, `test/import-ics.test.js`, `test/vcard.test.js`, `test/export-ascii.test.js`, `test/fixtures/emacs-export-ics.json`, `test/fixtures/emacs-export-ascii.json`, `test/fixtures/org-vcard-probe.txt`, `test/fixtures/org-vcard-probe2.txt`, `test/browser/export.mjs`, `test/browser/info.mjs`, `test/browser/commands.mjs`, `examples/export.org`, `README.org`
- The iCalendar export, the #+INCLUDE and #+SETUPFILE expansion and the plain-text options follow Emacs 30.1's results (Org 9.7.11, ox-icalendar, ox-ascii) as seen through the conformance oracle, rounds v0.1.102 to v0.1.105; the UID, DTSTAMP and PRODID lines are our own. The vCard export and import follow what org-vcard produced for the probes in `test/fixtures/org-vcard-probe*.txt` and the author's description of the contact layouts; no org-vcard code was read or used. The calendar import (`core/import-ics.js`) is our own design, since Emacs has no Org importer. The Import menu entry, the Export sheet rows and the browser tests were written by us.

### 0.13.1: `core/export-common.js` (broken links, macros, nested includes), `core/emphasis.js` (literalOverPlain), `core/export-html.js`, `core/export-latex.js`, `core/export-ascii.js`, `core/export-slides.js`, `core/export-ics.js`, `core/manuals.js`, `app/main.js` (Exporting message, Export log in Debugging, include reader), `test/links106.test.js`, `test/fixtures/emacs-export-links106.json`, `test/export-ascii.test.js`, `test/browser/export.mjs`, `examples/export.org`, `README.org`
- Broken-link handling, the link types doi, info and the generic ones, links inside code, nested includes, a missing SETUPFILE and the macros follow Emacs 30.1's results (Org 9.7.11) as seen through the conformance oracle, round v0.1.106. The Export log and the Exporting message are our own; the test was written by us.

### 0.14.0: `core/export-html.js` (HTML_HEAD lines, print head), `core/export-latex.js` (print layout), `core/export-common.js` (print option), `app/main.js` (HTML head setting, Export sheet rows), `sw.js`, `test/export-print.test.js`, `vendor/paged.polyfill.min.js`, `examples/export.org`, `README.org`
- `#+HTML_HEAD:` and `#+HTML_HEAD_EXTRA:` put their text into the page head, following Org's documented keywords. The print layouts (HTML page numbers, LaTeX margins, wrapped tables and code) are Serita's own design from the user's report and sample style block; no Emacs or Org source was read and Emacs has no such option, so `test/export-print.test.js` holds hand-written expectations.
- `vendor/paged.polyfill.min.js` is paged.js 0.4.3 (MIT, Copyright (c) 2018 Adam Hyde), copied unchanged from the npm package with its license in `vendor/LICENSE-pagedjs.md`; it is written into exported HTML when printing is on.

### 0.14.1: `app/ui/config.js` (the HTML head setting is kept), `examples/config.org`, `test/browser/commands.mjs`, `test/browser/export.mjs`
- Fixes to the 0.14.0 additions; no new source of behavior. The same provenance notes as 0.14.0 apply.

### 0.14.2: `core/export-html.js` (head lines outside blocks only), `test/export-print.test.js`
- A correction to the 0.14.1 keyword reading; the same provenance notes as 0.14.0 apply.

### 0.14.3: `app/main.js` (the preview runs scripts when printing is on), `test/browser/export.mjs`
- A correction to the 0.14.0 print option; the same provenance notes as 0.14.0 apply.

### 0.14.4: `app/ui/viewport.js` (tells when the keyboard opens or closes), `app/main.js` (the key row's keyboard button resets when the keyboard closes), `test/viewport.test.js`
- Our own fix to the key row's keyboard state; no external source.

### 0.14.5: `app/main.js` (the key row's keyboard button resets when the key row is hidden)
- Our own fix to the key row's keyboard state; no external source.

### 0.14.6: `app/main.js` (HTML head description), `app.css` (padding of sheet button rows)
- Our own interface adjustment; no external source.

### 0.17.14: `core/agenda.js`, `core/sparse.js`, `core/outline.js`, `core/inherit.js`, `core/prefix.js`, `core/lisp-font.js`, `core/manuals.js`, `manual/variables.org`, `app/main.js` (clock state switch, block lines), `README.org`, `ROADMAP.org`, `manual/babel.org`, `manual/info.org`, `tools/build-manual.mjs`, `test/manual.test.js`, `examples/dates.org`, `app/version.js`, `package.json`, `sw.js`, `CHANGELOG.org`, `test/agenda-dates.test.js`, `test/agenda-views.test.js`, `test/clock-oracle.test.js`, `test/lisp-indent.test.js`, `test/fixtures/oracle/agenda-dates.json`, `test/fixtures/oracle/agenda-views.json`, `test/fixtures/oracle/clock-buffers.json`, `test/fixtures/oracle/lisp-font.json`, `test/browser/commands.mjs`
- Original code. The agenda spans, repeaters, delays, ranges, warning periods, ordering, search, todo and tags views, FILETAGS and the clock state switch follow Emacs 30.1 / Org 9.7.11 results from conformance v0.1.126 to v0.1.128; the fixtures are those results (the oracle's `now` line follows the real clock and is left out). No Emacs source was read.

### 0.17.13: `core/babel.js`, `core/lisp-indent.js`, `core/lisp-font.js`, `app/main.js` (block background when coloring is off, example blocks), `app/ui/babel.js`, `app/ui/fieldkeys.js`, `app/ui/minibuffer.js`, `test/browser/commands.mjs`, `app.css`, `ROADMAP.org`, `app/version.js`, `package.json`, `sw.js`, `CHANGELOG.org`, `test/lisp-indent.test.js`, `test/babel-results.test.js`, `test/fixtures/oracle/lisp-tab.json`, `test/fixtures/oracle/lisp-font.json`, `test/fixtures/oracle/babel-results.json`, `test/browser/babel.mjs`
- Original code. TAB in a block, the faces and keyword words, the ten-line result threshold, the noweb separator and strip modes, and tangle comments follow Emacs 30.1 / Org 9.7.11 results from conformance v0.1.125; the fixtures are those results (tab characters written as spaces). No Emacs source was read.

### 0.17.12: `core/lisp-forms.js`, `core/lisp-more.js`, `core/lisp-indent.js`, `core/lisp-font.js`, `core/babel.js`, `core/elisp.js`, `core/lisp-lib.js`, `core/lisp-read.js`, `core/init.js`, `core/setting-lisp.js`, `app/main.js` (colored source blocks, TAB, Lisp setting boxes, export line mapping), `app/ui/babel.js`, `app/ui/fieldkeys.js`, `app/ui/minibuffer.js`, `test/browser/commands.mjs`, `app/ui/config.js`, `app/ui/keys.js`, `app/ui/palette.js`, `app.css`, `examples/babel.org`, `examples/config.org`, `README.org`, `ROADMAP.org`, `manual/keys.org`, `manual/variables.org`, `core/manuals.js`, `app/version.js`, `package.json`, `sw.js`, `.github/workflows/ci.yml`, `CHANGELOG.org`, `test/lisp-forms.test.js`, `test/lisp-indent.test.js`, `test/babel-edit.test.js`, `test/fixtures/oracle/lisp-forms.json`, `test/fixtures/oracle/lisp-indent.json`, `test/fixtures/oracle/babel-edit.json`, `test/browser/babel.mjs`, `test/browser/commands.mjs`
- Original code. The Emacs Lisp forms and functions, the indentation rules, the expand and demarcate behavior, tangle comments and noweb options follow Emacs 30.1 / Org 9.7.11 results from conformance v0.1.124; the fixtures are those results with tab characters written as spaces. Face names are those the Emacs Lisp manual lists; which words are keywords awaits a probe. No Emacs source was read.

### 0.17.11: `core/babel.js`, `core/lisp-num.js`, `core/lisp-lib.js`, `core/lisp-read.js`, `core/elisp.js`, `core/complete.js`, `core/init.js`, `core/setting-lisp.js`, `app/main.js` (Babel commands, source edit buffer, export), `app/ui/babel.js`, `app/ui/fieldkeys.js`, `app/ui/minibuffer.js`, `test/browser/commands.mjs`, `app/ui/config.js`, `app/ui/keys.js`, `app/ui/palette.js`, `index.html`, `app.css`, `examples/babel.org`, `examples/config.org`, `README.org`, `ROADMAP.org`, `manual/keys.org`, `manual/variables.org`, `core/manuals.js`, `app/version.js`, `package.json`, `sw.js`, `CHANGELOG.org`, `test/babel.test.js`, `test/elisp-oracle.test.js`, `test/complete.test.js`, `test/guide-keys.test.js`, `test/fixtures/oracle/babel.json`, `test/fixtures/oracle/elisp.json`, `test/browser/babel.mjs`
- Original code written from the Org manual and from Emacs 30.1 / Org 9.7.11 results (conformance v0.1.120 to v0.1.123): result formats, header arguments, the :cache hash input, #+CALL and inline results, tangle, export, the Emacs Lisp numeric tower and library, and the completion lists. The SHA-1 follows the published algorithm (FIPS 180-4). The unit-test expectations are those results; the moon example's expected times are from Emacs running the same block.

### 0.17.10: `core/headmotion.js`, `core/complete.js`, `app/main.js` (log-refile values, motion, COMMENT message, structure template), `app/ui/minibuffer.js` (list keeps the selected row in view), `app.css` (bars above the editor, list height), `manual/keys.org`, `manual/variables.org`, `core/manuals.js`, `app/version.js`, `package.json`, `sw.js`, `CHANGELOG.org`, `test/headmotion.test.js`, `test/complete.test.js`, `test/browser/motion.mjs`, `test/browser/commands.mjs`
- Original code. The motion, COMMENT, structure-template, completion and log-refile behavior follows Emacs 30.1 results (Org 9.7.11) from conformance v0.1.120; the unit-test expectations are those results.

### 0.17.9: `core/headmotion.js`, `core/complete.js`, `app/main.js` (heading motion, narrowing, COMMENT, structure templates, completion), `app/ui/keys.js`, `app/ui/palette.js`, `core/manuals.js`, `manual/keys.org`, `ROADMAP.org`, `examples/outline.org`, `app/version.js`, `package.json`, `sw.js`, `CHANGELOG.org`, `test/guide-keys.test.js`, `test/headmotion.test.js`, `test/complete.test.js`, `test/browser/motion.mjs`
- Original code. The key list is the Org Compact Guide's key names only; the motion, COMMENT and completion behavior follows what Org 9.7 documents and our recollection of Emacs, and awaits an oracle probe batch.

### 0.17.8: `core/export-ics.js`, `app/main.js` (describe-key modifier row and typed notation, Settings wrap, Outline call), `app/ui/outline-view.js`, `app.css`, `app/version.js`, `package.json`, `sw.js`, `CHANGELOG.org`, `examples/export.org`, `test/export-sample.test.js`, `test/browser/help.mjs`, `test/browser/views.mjs`, `test/browser/info.mjs`
- Original code. The macro expansion in iCalendar export follows what Emacs 30.1 does with #+MACRO in a whole document; the layouts follow the author's mockups.

### 0.17.7: `core/clock.js`, `core/setting-lisp.js`, `core/init.js`, `app/main.js` (clock string, org-clock-goto, history), `app/ui/config.js`, `app/ui/keys.js`, `app/ui/palette.js`, `app.css`, `app/version.js`, `package.json`, `sw.js`, `CHANGELOG.org`, `test/clock-modeline.test.js`, `test/browser/commands.mjs`
- The clock string format, the total modes and org-clock-goto's messages follow Emacs 30.1 results (Org 9.7.11) from conformance v0.1.119; the unit-test expectations are those strings. Code is original.

### 0.17.6: `core/footnote.js`, `core/setting-lisp.js`, `core/init.js`, `app/main.js` (clock total, log modes, footnote labels), `app/ui/config.js`, `app/version.js`, `package.json`, `sw.js`, `CHANGELOG.org`, `test/footnote.test.js`, `test/browser/logging.mjs`, `test/browser/commands.mjs`
- Footnote label, clock total and log value behavior follows Emacs 30.1 results (Org 9.7.11) from conformance v0.1.117 and v0.1.118. Code is original.

### 0.17.5: `core/setting-lisp.js`, `core/export-html.js`, `core/export-latex.js`, `app/main.js` (log-done values, defaults shown, holiday flag), `app/version.js`, `package.json`, `sw.js`, `CHANGELOG.org`, `test/export-x11.test.js`, `test/fixtures/emacs-export-x11.json`, `test/browser/commands.mjs`
- URL encoding and the defaults of variables follow Emacs 30.1 results (Org 9.7.11) from conformance v0.1.116; the fixture is those results with ids, dates and file names masked. Code is original.

### 0.17.4: `core/setting-lisp.js`, `core/init.js`, `core/clock.js`, `core/clocktable.js`, `core/duration.js`, `core/effort.js`, `core/dictionary.js`, `core/export-common.js`, `core/export-html.js`, `core/export-latex.js`, `core/export-ascii.js`, `app/main.js` (Settings, Emacs Lisp screen, clock commands and settings), `app/ui/keys.js`, `app/ui/palette.js`, `app/ui/config.js`, `app.css`, `app/version.js`, `package.json`, `sw.js`, `core/manuals.js` (generated), `manual/keys.org`, `manual/variables.org`, `README.org`, `examples/clocking.org`, `examples/config.org`, `CHANGELOG.org`, `test/setting-lisp.test.js`, `test/clock-into-drawer.test.js`, `test/export-x10.test.js`, `test/fixtures/emacs-clock-into-drawer.json`, `test/fixtures/emacs-export-x10.json`, `test/browser/commands.mjs`, `test/browser/info.mjs`, `test/browser/links.mjs`, `test/browser/logging.mjs`, `test/browser/scripts.mjs`, `test/browser/motion.mjs`, `test/browser/views.mjs`
- Clock, clocktable, duration and export behavior follows Emacs 30.1 results (Org 9.7.11) from conformance v0.1.114; both fixtures are those results with ids, dates and file names masked. The setting-to-Lisp screen is our own, written from the Emacs Lisp manual's description of setq and the variables' documented defaults. Code is original.

### 0.17.3: `core/export-common.js` (options, includes, macros, link abbreviations, numbering, tables), `core/export-html.js`, `core/export-latex.js`, `core/export-ascii.js`, `core/links.js` (plain links with brackets), `core/clock.js`, `core/clocktable.js`, `core/duration.js`, `core/effort.js`, `app/main.js` (clock-out on done, clock-line times), `app/version.js`, `package.json`, `sw.js`, `core/manuals.js` (generated), `manual/variables.org`, `README.org`, `examples/export.org`, `CHANGELOG.org`, `test/export-x9.test.js`, `test/clock-x9.test.js`, `test/fixtures/emacs-export-x9.json`, `test/fixtures/emacs-clock-x9.json`
- Export options, includes, links, lists, tables, macros, heading numbering, clock lines, clock reports, dynamic blocks, effort strings and duration formats follow Emacs 30.1 results (Org 9.7.11) from conformance v0.1.113; both fixtures are those results with ids, dates and file names masked. Code is original.

### 0.17.2: `core/regexp.js`, `core/sparse.js`, `core/effort.js`, `core/datetree.js`, `core/refile.js`, `core/capture.js`, `core/export-ics.js`, `core/elisp.js`, `core/agenda.js`, `core/init.js`, `core/attach.js`, `core/links.js`, `core/table.js`, `core/clock.js`, `core/export-html.js`, `core/export-common.js`, `core/export-ascii.js`, `core/export-latex.js`, `core/inherit.js` (tag inheritance), `core/duration.js` (org-duration-format), `core/clocktable.js` (clock sums, clocktable, dynamic blocks), `app/main.js` (Settings values, init-file view, dynamic block commands), `app/ui/attach.js`, `app/ui/keys.js`, `app/ui/palette.js`, `app.css`, `core/manuals.js` (generated), `manual/keys.org`, `manual/variables.org`, `README.org`, `examples/clocking.org`, `examples/config.org`, `CHANGELOG.org`, `test/oracle-0172.test.js`, `test/clocktable.test.js`, `test/fixtures/clocktable-oracle.json`, `test/browser/clocktable.mjs`, `test/browser/commands.mjs`, `test/attach.test.js`, `test/regexp.test.js`, `test/refile.test.js`, `sw.js`, `app/version.js`, `package.json`
- Our own changes. Written from the documented behavior of Org 9.7.11 and from the results of Emacs 30.1 batch runs of the conformance cases (clocktable text, duration formats, export output, capture, archive, regexp, match strings); no GNU Emacs or Org source was read. Fixtures hold those run results.

### 0.17.1: `core/attach.js` (ts layout, uuid for any ID, relName, link default), `app/ui/attach.js` (Set DIR, new file, attach buffer, prompts, export links), `app/main.js` (settings text, export hook, buffers), `core/manuals.js` (generated), `manual/keys.org`, `manual/variables.org`, `README.org`, `examples/attachments.org`, `examples/config.org`, `CHANGELOG.org`, `test/attach.test.js`, `test/browser/attach.mjs`, `sw.js`, `app/version.js`, `package.json`

### 0.17.0: `core/attach.js` (attachment folders, DIR rules, names, ID and tag), `core/init.js` (org-attach-* variables), `core/links.js` (attachment link type), `core/images.js` (attachment pictures), `core/manuals.js` (generated), `app/ui/attach.js` (dispatcher, Folder view, Set and Unset DIR, URL, camera, recorder, attachment links), `app/ui/linkcmds.js`, `app/ui/palette.js`, `app/ui/keys.js`, `app/ui/config.js`, `app/main.js` (Attach group, Settings, Attachments, archive hook, pictures), `app/interface/contract.js`, `app/interface/browser.js`, `app/interface/memory.js` (writeBytes), `app/storage/github.js`, `app/storage/webdav.js`, `app/storage/cached.js` (writeBytes), `manual/keys.org`, `manual/variables.org`, `README.org`, `examples/attachments.org`, `examples/config.org`, `test/attach.test.js`, `test/browser/attach.mjs`, `test/browser/views.mjs`, `test/browser/commands.mjs`, `sw.js`, `app/version.js`, `package.json`
- Our own changes. Written from the Org manual's chapter on attachments and the documentation of the org-attach variables, as that manual describes the dispatcher keys, the ID and DIR properties, the attachment: link and the variables; no GNU Emacs, Org or org-pwa source was read. The folder layouts (uuid, and the fallback __/X/ID) are from recollection of the documented defaults and are to be confirmed by an Emacs 30.1 case; the prefix-id layout is the folder layout of the author's existing files.

### 0.16.3: `app/main.js` (Outline Commands entries with heading and item pickers, variable search by description), `app/ui/info.js` (saved place), `app/ui/palette.js`, `app.css` (× of the Agenda and Calendar title bars), `README.org`, `manual/keys.org`, `core/manuals.js` (generated), `test/browser/sheets.mjs`, `test/browser/help.mjs`, `test/browser/info.mjs`, `test/browser/views.mjs`, `sw.js`, `app/version.js`, `package.json`
- Our own changes; no external source.

### 0.16.2: `app/main.js` (heading, table-cell and list sheets in the Outline view, sheet focus), `app/ui/outline-view.js` (list item tap), `app/ui/palette.js`, `app.css`, `README.org`, `examples/outline.org`, `examples/tables.org`, `test/browser/sheets.mjs`, `sw.js`, `app/version.js`, `package.json`
- Our own changes; no external source.

### 0.16.1: `app/main.js` (describe commands as dialogs in the Outline view), `app/ui/palette.js`, `app/ui/config.js` (view.exportLog), `README.org`, `examples/config.org`, `test/browser/help.mjs`, `test/browser/export.mjs`, `test/browser/commands.mjs`, `sw.js`, `app/version.js`, `package.json`
- Our own changes; no external source.

### 0.16.0: `core/filevars.js` (file-local variables), `core/manuals.js` (generated), `app/ui/session.js` (read-only buffers, special buffers), `app/ui/info.js` (Info and Help as tabs, notes), `app/ui/keys.js`, `app/ui/palette.js`, `app/main.js` (read-only, C-h v, C-h k, C-h a, sample list), `app.css`, `index.html`, `sw.js`, `tools/build-manual.mjs` (variables manual check), `manual/variables.org`, `manual/keys.org`, `README.org`, `examples/read-only.org`, `examples/info.org`, `examples/tables.org`, `examples/export.org`, `examples/outline.org`, `test/filevars.test.js`, `test/session.test.js`, `test/manual.test.js`, `test/browser/readonly.mjs`, `test/browser/help.mjs`, `test/browser/info.mjs`
- Our own changes; no external source. The first-line variable and the %% mode line follow the behavior Emacs 30.1 documents.

### 0.15.0: `core/export-ics.js` (includeSexps, excludeTags), `core/init.js` (org-icalendar-* variables), `core/emphasis.js` (code and verbatim may hold marker characters), `core/weather.js` (°C and °F only), `app/main.js` (iCalendar settings, agenda-files export, init file values shown, Calendar weather, current tab in view), `app/ui/config.js`, `app/ui/palette.js`, `app.css` (outline spacing), `README.org`, `manual/keys.org`, `ROADMAP.org`, `SPEC.md`, `examples/config.org`, `examples/export.org`, `test/export-ics.test.js`, `test/init.test.js`, `test/browser/commands.mjs`, `test/browser/export.mjs`, `test/weather.test.js`, `test/browser/weather.mjs`
- Our own changes; no external source. The iCalendar options follow the behavior Emacs 30.1 showed.

### 0.14.7: `app/main.js` (weather refreshed behind the Agenda, storage persistence request), `app/ui/info.js` (× at the right of the title row)
- Our own changes; no external source.

### 0.17.15: `core/sync.js`, `core/lisp-pp.js`, `core/elisp.js`, `core/babel.js`, `core/lisp-lib.js`, `core/lisp-more.js`, `core/lisp-indent.js`, `core/init.js`, `core/setting-lisp.js`, `core/agenda.js`, `core/manuals.js`, `app/storage/davsync.js`, `app/ui/syncing.js`, `app/ui/colors.js`, `app/ui/config.js`, `app/ui/babel.js`, `app/ui/fieldkeys.js`, `app/ui/minibuffer.js`, `test/browser/commands.mjs`, `app/ui/inline.js`, `app/ui/outline-view.js`, `app/main.js` (Settings, Syncing, GitHub and WebDAV sheets, hidden emphasis markers, colors), `app.css`, `README.org`, `ROADMAP.org`, `CHANGELOG.org`, `manual/babel.org`, `manual/info.org`, `manual/variables.org`, `tools/build-manual.mjs`, `examples/babel.org`, `examples/config.org`, `examples/export.org`, `app/version.js`, `package.json`, `sw.js`, `test/syncing.test.js`, `test/babel-lisp.test.js`, `test/babel.test.js`, `test/colors.test.js`, `test/manual.test.js`, `test/fixtures/oracle/babel-lisp.json`, `test/fixtures/oracle/babel-lisp-buffer.json`, `test/fixtures/oracle/agenda-dates.json`, `test/browser/syncing.mjs`, `test/browser/app.mjs`, `test/browser/appearance.mjs`, `test/browser/commands.mjs`, `test/browser/logging.mjs`, `test/browser/scripts.mjs`, `test/browser/update.mjs`, `test/browser/views.mjs`, `test/browser/info.mjs`, `test/browser/links.mjs`, `test/browser/sun.mjs`, `test/browser/tools.mjs`, `test/browser/lists.mjs`, `test/browser/motion.mjs`
- Original code. The Babel Emacs Lisp buffer, heading, property, time and pp behavior follows Emacs 30.1 / Org 9.7.11 results from conformance v0.1.129 and v0.1.130; the fixtures are those results (the install folder in the long `org-version` is left out). Syncing is written from RFC 4791 (CalDAV), RFC 6352 (CardDAV), RFC 4918 (PROPFIND) and RFC 5545 (iCalendar) and our own iCalendar and vCard export; no code from vdirsyncer, org-caldav or any other program, and no Emacs source was read. The colors, the hidden emphasis markers and the Outline spacing are our own interface work.

### 0.17.16: `core/sync-agenda.js`, `core/export-ics.js`, `core/init.js`, `core/manuals.js`, `app/ui/syncing.js`, `app/ui/config.js`, `app/main.js` (Syncing window, agenda calendar, heading emphasis), `app.css`, `sw.js`, `CHANGELOG.org`, `app/version.js`, `package.json`, `README.org`, `manual/variables.org`, `examples/config.org`, `examples/export.org`, `test/sync-agenda.test.js`, `test/browser/syncing.mjs`, `test/browser/scripts.mjs`
- Original code. The agenda is turned into iCalendar events by our own conversion from RFC 5545; no code from any other program and no Emacs source was read.

### 0.17.17: `core/sync-agenda.js`, `core/manuals.js`, `CHANGELOG.org`, `app/version.js`, `package.json`, `sw.js`, `app/storage/davsync.js`, `app/ui/syncing.js`, `app/main.js` (Syncing log, Debugging text), `README.org`, `test/sync-agenda.test.js`, `test/syncing.test.js`
- Original code. Requests to the calendar server are logged by our own wrapper around fetch; nothing is taken from any other program.

### 0.17.18: `core/sync.js`, `core/manuals.js`, `app/main.js` (Debug log, Show filter), `app/ui/config.js`, `app.css`, `README.org`, `examples/config.org`, `CHANGELOG.org`, `app/version.js`, `package.json`, `sw.js`, `test/syncing.test.js`, `test/browser/commands.mjs`, `test/browser/export.mjs`
- Original code. A UID is added to a vCard that has none, from the same hash the resource name uses; written from RFC 6350 and 6352 and the server's answer, no code from any other program.

### 0.17.19: `core/sync-agenda.js`, `core/manuals.js`, `app/main.js` (Debug log screen, kept log), `app.css`, `README.org`, `CHANGELOG.org`, `app/version.js`, `package.json`, `sw.js`, `test/browser/commands.mjs`
- Original code. The log is kept in localStorage by our own code; the heading check reads the outline analysis already in the app; nothing is taken from any other program.

### 0.17.20: `app/ui/syncing.js`, `core/sync.js`, `CHANGELOG.org`, `app/version.js`, `package.json`, `sw.js`, `app/main.js` (refused-object message), `core/vcard.js` (:RAW:), `core/manuals.js`, `README.org`, `examples/contacts.org`, `test/syncing.test.js`, `test/vcard.test.js`
- Original code. The Syncing sheet shows the time of a failed try as well as a good one; nothing is taken from any other program.

### 0.17.21: `core/vcard.js`, `test/vcard.test.js`, `app/main.js`, `app.css`, `test/browser/syncing.mjs`, `core/manuals.js`
- Original code. A comma in an ORG value is escaped, from RFC 2426 and the server's error message; nothing is taken from any other program.
- Original code. Syncing runs only at launch, on a new forecast (calendar only) and when asked; the calls after a save, on return to the app and on saving the Syncing sheet are removed. The Syncing sheet has Calendar and Contacts checkboxes that choose what Sync and Rebuild act on.

### 0.17.22: `core/parse.js`, `core/outline.js`, `core/document.js`, `test/incremental.test.js`, `ROADMAP.org`, `app/main.js`, `app.css`, `test/browser/syncing.mjs`, `README.org`, `CHANGELOG.org`, `app/version.js`, `package.json`, `sw.js`, `core/manuals.js`
- Original code. Reading an edited text again from the earlier result (the lines before and after the change keep their nodes) and reading a document's tree only when asked for; nothing is taken from any other program.
- Original code. The Syncing sheet puts the Calendar and Contacts checkboxes on their status lines and makes Sync plain.

### 0.17.23: `app.css`, `test/browser/sheets.mjs`, `app/version.js`, `package.json`, `sw.js`, `CHANGELOG.org`
- Original code. Sync and Rebuild on the Syncing sheet take the first two of three equal columns, so they line up with the buttons below.
- Original code. A panel and its scrim set `touch-action: pan-x pan-y`, so a pinch does not zoom the page while a panel is open.

### 0.17.24: `core/memo.js`, `core/outline.js`, `core/images.js`, `core/links.js`, `app/ui/inline.js`, `app.css`, `tools/perf-redraw.mjs`, `core/linkcomplete.js`, `test/linkcomplete.test.js`, `app/ui/linkcmds.js`, `app/ui/minibuffer.js`, `test/browser/links.mjs`, `core/init.js`, `test/init.test.js`, `test/extra-menu.test.js`, `app/main.js`, `app/ui/attach.js`, `test/browser/attach.mjs`, `README.org`, `core/manuals.js`, `test/browser/help.mjs`, `test/browser/harness.mjs`, `core/wordedit.js`, `core/elements.js`, `core/indentline.js`, `core/killring.js`, `core/lines.js`, `core/projection.js`, `app/ui/keys.js`, `app/ui/palette.js`, `app/ui/babel.js`, `app/ui/fieldkeys.js`, `test/browser/commands.mjs`, `test/edit-keys.test.js`, `test/fixtures/emacs-edit-keys.json`, `test/tab-drag.test.js`, `test/fixtures/emacs-tab-drag.json`, `test/lines.test.js`, `test/projection.test.js`, `manual/keys.org`, `examples/outline.org`
- Original code. In the Text view, Describe key takes Meta, Ctrl, Shift, Tab and the arrows from the key row and writes them in Emacs notation, as the Outline view's dialog does.
- Original code. The forecast request gives up after 8 seconds, so a screen waiting for it opens anyway; the browser tests refuse the forecast service's requests unless a test answers them.
- Original code. Attachment Open hands a file to the browser with the type its name gives, and opens a text file in the Text view, as `org-file-apps` does in Emacs.
- Original code. Attachments gain Share (key x, and a button in the Folder view) that passes the files to the browser's share sheet with the type their names give.
- Original code. The link prompt of C-c C-l completes as you type: stored links and link types, `*` headings, `#` custom IDs and `file:` names. Choosing one fills the field (new `fill` option of the prompt) so the link can be finished, where it used to answer with a bare `file:` at once. The candidate lists come from the app's own buffers, settings and recent files; no outside code.
- Original code. Large files: the Text view's highlight layer redraws only the rows between the unchanged top and bottom, no longer reads the editor's width on each edit (a change of width comes from an observer), and no longer scrolls the tab bar into view on every edit; the radio-target scan skips lines without `<<<`; a line's link ranges and the file's `#+STARTUP` lines are scanned once (new `core/memo.js`) instead of for every row or image link drawn. `tools/perf-redraw.mjs` measures an edit on a file of any size in headless Chrome.
- Original code. A capture-templates or extra-menu setting read from the init file holds only its own form; the init file's functions are kept once and put in front of the text when it is read.
- Original code, written to what Emacs 30.1 with Org 9.7.11 did in the conformance runs (0.1.131). Emacs's editing keys in the Text view: delete-char, kill-word and backward-kill-word, transpose-chars and transpose-words (after `transpose-subr`'s results), open-line, upcase-word, downcase-word and capitalize-word, in `core/wordedit.js`; kills that join (a backward kill goes in front), the mark and the region (set-mark-command, exchange-point-and-mark, kill-region, kill-ring-save, yank, yank-pop, mark-whole-buffer) and a numeric prefix for word motion. The caret after the end of a text that ends in a line break is placed at the end of the shown text. The conformance cases and results are the fixture `test/fixtures/emacs-edit-keys.json`.
- Original code, from the same runs. TAB on a line that is not a heading, item or table row indents it as `org-indent-line` does (a continuing line takes the indentation of the line above; the first line of an element takes the indentation of its parent's contents; a property line is aligned), in `core/indentline.js`. In a source block the caret follows the line's new start. M-up and M-down swap the element at point with its neighbour, leaving the blank lines between where they are, M-S-up and M-S-down swap lines as `transpose-lines` does, M-S-left and M-S-right give Org's message outside special context, and M-h marks the element at point, all in `core/elements.js`, which reads lines with `core/parse.js`. The conformance cases and results are `test/fixtures/emacs-tab-drag.json`.
- Original code, from the same runs (the minibuffer's map has no editing keys of its own in Emacs, so the global ones work there). With Emacs keys on, a one-line field (the minibuffer) takes C-a, C-e, C-f, C-b, M-f, M-b, C-d, C-k, M-d, M-DEL, C-y, M-y, C-w, M-w, C-t, M-t, M-u, M-l, M-c and C-SPC, using `core/wordedit.js` and the Text view's kill ring, in `app/ui/fieldkeys.js`.

### 0.17.25: `test/fixtures/emacs-drag-region.json`, `test/lisp-indent.test.js`, `core/spacekeys.js`, `core/sexpkeys.js`, `core/motionkeys.js`, `core/fill.js`, `core/tabkey.js`, `core/indentline.js`, `core/elements.js`, `core/babel.js`, `core/wordedit.js`, `core/outline-edit.js`, `core/setting-lisp.js`, `core/init.js`, `app/main.js`, `app/ui/keys.js`, `app/ui/palette.js`, `app/ui/babel.js`, `sw.js`, `test/keys2.test.js`, `test/fixtures/emacs-keys2.json`, `test/tab-drag2.test.js`, `test/fixtures/emacs-tab-drag2.json`, `manual/keys.org`, `manual/variables.org`, `README.org`, `ROADMAP.org`, `examples/outline.org`
- Original code, written to what Emacs 30.1 with Org 9.7.11 did in the conformance runs (0.1.132); no Emacs source was read. The whitespace and line keys M-m, M-^, M-\, M-SPC, C-x C-o, C-x C-t, C-j and C-d in headings, in `core/spacekeys.js` (C-x C-t uses the transpose routine now exported from `core/wordedit.js`; a heading's tags are lined up again with `withTags`, now exported from `core/outline-edit.js`). M-z follows the documentation of `zap-to-char`, as the run could not feed the command a character.
- Original code, from the same runs. The sexp keys C-M-f, C-M-b, C-M-k, C-M-t, C-M-d, C-M-u, C-M-n, C-M-p and C-M-@ in `core/sexpkeys.js` (a sexp is a word, a string or a bracketed group; the messages are those the runs showed); sentence motion M-a and M-e and element motion M-{ and M-} in `core/motionkeys.js`, using the paragraph-start pattern the runs printed through `core/regexp.js`; M-q in `core/fill.js` (greedy wrap at the fill column, two spaces kept after a sentence, a hanging indent in list items, random extra spaces when padded, as Emacs pads).
- Original code, from the same runs. TAB on text lines follows `org-cycle-emulate-tab`, `tab-always-indent` and `org-adapt-indentation` (`core/tabkey.js`, `core/indentline.js`); a source block's body is indented the way C-c ' writes it back for every language, the line like the one above it (Emacs Lisp keeps its own rules in `core/babel.js`). M-up and M-down inside quote, center and special blocks and footnote definitions, and Babel's session errors in a source block, in `core/elements.js`. The four settings are documented in `manual/variables.org` and listed in `core/setting-lisp.js` and `core/init.js`.
- The conformance cases and results are the fixtures `test/fixtures/emacs-keys2.json`, `test/fixtures/emacs-tab-drag2.json` and `test/fixtures/emacs-drag-region.json`, checked by `test/keys2.test.js` and `test/tab-drag2.test.js`.

### 0.17.26: `test/fixtures/emacs-drag-items.json`, `core/table.js`, `core/outline-edit.js`, `test/fixtures/emacs-yank.json`, `test/fixtures/emacs-drag-region.json`, `test/tab-drag2.test.js`, `core/elements.js`, `core/wordedit.js`, `app/main.js`
- Original code, written to what Emacs 30.1 with Org 9.7.11 did in the conformance runs (0.1.132); no Emacs source was read. The mark after M-S-up and M-S-down goes to the start of the two swapped lines when it was in the line that moved up and to their end when it was in the line that moved down, in `core/elements.js`; C-y inserts the kill as it is, with point after it and the mark before it, in `core/wordedit.js`. The cases and results are the fixtures `test/fixtures/emacs-drag-region.json` and `test/fixtures/emacs-yank.json`, checked by `test/tab-drag2.test.js`.
- Original code, from the conformance run 0.1.133 (Emacs 30.1, Org 9.7.11; no Emacs source was read). M-up and M-down inside a list item swap the element at point with its neighbor, an item's first paragraph being the one on the bullet line, and carry the caret by the distance of the beginnings going up and of the ends going down, in `core/elements.js`; the messages for items and table rows are those the run printed. With a region, the empty line after a final line break swaps like a line, and M-down leaves a region whose last line is blank where it is (conformance run 0.1.134). The cases and results are the fixtures `test/fixtures/emacs-drag-items.json` and `test/fixtures/emacs-drag-region.json`.

### 0.17.27: `core/modes.js`, `core/plaintext.js`, `test/modes.test.js`, `test/plain-keys.test.js`, `test/fixtures/emacs-plain-keys.json`, `test/browser/modes.mjs`, `core/dabbrev.js`, `test/dabbrev.test.js`, `app/ui/session.js`, `app/ui/palette.js`, `test/fixtures/emacs-dabbrev-tabs.json`, `test/fixtures/emacs-search-folds.json`, `test/emacs-x35.test.js`, `test/browser/repeat.mjs`, `test/fixtures/emacs-dabbrev.json`, `test/fixtures/emacs-yank-fold.json`, `test/fixtures/emacs-cycle.json`, `test/fixtures/emacs-src-drag.json`, `core/outline.js`, `core/wordedit.js`, `app/main.js`
- Original code, from the conformance run 0.1.135 (Emacs 30.1, Org 9.7.11; no Emacs source was read). `core/dabbrev.js` finds the candidates for M-/ and C-M-/ by the order and case rules the runs showed: nearest backward first, then forward, each word once, the typed case deciding the case of the result, and the errors worded as Emacs words them. M-/ goes on to the other open tabs, the one visited last first, as Emacs goes on to its other buffers; the fixture marks the cases that depended on buffers Serita does not have, and conformance 0.1.136 asks Emacs about the order among buffers.
- C-x z, and a bare z after it, repeat the last command with its argument; a typed character repeats as a z, as the runs showed. S-TAB steps overview, contents, show all from what the previous command left, not from what is folded; C-u C-u TAB leaves drawers open; overview and contents ignore drawers when finding the top level. C-y folds a pasted subtree under the conditions the runs showed (org-yank-folded-subtrees). The fixtures hold what Emacs answered: `emacs-dabbrev.json`, `emacs-yank-fold.json`, `emacs-cycle.json` and `emacs-src-drag.json`.
- Original code, from the conformance run 0.1.136 (Emacs 30.1, Org 9.7.11; no Emacs source was read). The names Emacs answered for each key (key-binding) are palette entries beside the plain ones (org-delete-char for C-d and so on). M-/ goes through the other tabs in the order they were visited, each from its start, and C-M-/ reads only its own text. A search accepted on a match opens the folds over that match and leaves the rest as they were before the search (`revealMatch` in `core/outline.js`). TAB with tab-always-indent complete completes, as M-TAB does, on a line that needs no indenting.
- Original code, from the conformance run 0.1.137 (Emacs 30.1, Org 9.7.11; no Emacs source was read). `core/modes.js` picks a buffer's mode from its name and a first-line `-*- mode -*-` as the runs showed (an unknown mode is ignored). `core/plaintext.js` is TAB (line up with the next word on the line above, else the next tab stop, with tab characters) and RET (a new line indented like the one above) of the plain modes; `emacs-plain-keys.json` holds what Emacs answered. Org buffers are the only ones with the Outline view, folding and Org keys.

### 0.17.28: `core/plaintext.js`, `core/lisp-mode.js`, `core/clockdisplay.js`, `core/lisp-indent.js`, `core/lisp-font.js`, `core/lists.js`, `core/outline-edit.js`, `test/plain-keys.test.js`, `test/lisp-mode.test.js`, `test/radio.test.js`, `test/clockdisplay.test.js`, `test/fixtures/emacs-lisp-indent.json`, `test/fixtures/emacs-lisp-keys.json`, `test/fixtures/emacs-lisp-font.json`, `test/fixtures/emacs-radio.json`, `app/main.js`, `app/ui/palette.js`, `app/ui/keys.js`
- Original code, from the conformance run 0.1.137 (Emacs 30.1, Org 9.7.11; no Emacs source was read). M-{, M-} and M-h in the plain modes move by paragraphs, which are separated by lines of whitespace, as the runs showed; in Org buffers they keep moving by element.
- Original code, from the conformance run 0.1.138 (Emacs 30.1, Org 9.7.11; no Emacs or Org source was read). `core/lisp-mode.js` is TAB, RET, DEL, C-M-q, M-; and C-M-t of emacs-lisp-mode on the existing Lisp indenter: tab characters in the indentation, `;` comments in column 40, a form's body indented by the number the run showed for it, and any `def...` form like a defun. The faces of Emacs Lisp code match the run's, with the autoload comment's warning face. `toggleRadio` in `core/lists.js` is org-toggle-radio-button as the 18 probes showed it; `core/clockdisplay.js` is the text org-clock-display put at the end of each headline. The fixtures hold what Emacs answered.

### 0.17.29: `core/clocktable.js`, `core/clockdisplay.js`, `core/fill.js`, `app/main.js`, `app/ui/keys.js`, `app/ui/palette.js`, `app.css`, `test/plain-keys.test.js`, `test/clockdisplay.test.js`, `test/browser/clockdisplay.mjs`, `test/fixtures/emacs-plain-motion.json`
- Original code, from the conformance runs 0.1.137 and 0.1.138 (Emacs 30.1, Org 9.7.11; no Emacs or Org source was read). `app/main.js` draws the totals of `core/clockdisplay.js` in grey at the end of headlines until the text changes or C-c C-c is pressed, and `blockRange` of `core/clocktable.js` is exported for the C-u C-u time block. M-q outside Org fills by blank lines only (`plain` in `core/fill.js`) and in Emacs Lisp buffers changes nothing, as the runs showed. The fixture `emacs-plain-motion.json` holds what Emacs answered for M-a, M-e, M-q and M-^.

### 0.17.30: `core/defun.js`, `core/names.js`, `core/lisp-mode.js`, `app/ui/session.js`, `app/main.js`, `app/ui/keys.js`, `app/ui/palette.js`, `test/defun.test.js`, `test/lisp-mode.test.js`, `test/modes.test.js`, `test/browser/modes.mjs`
- Original code, from the conformance run 0.1.138 (Emacs 30.1, Org 9.7.11; no Emacs source was read). `core/defun.js` is C-M-a, C-M-e and C-M-h: a defun starts at an open parenthesis in column 0, and the end of one moves past the line break when only blanks follow, as the run showed. `fillComment` in `core/lisp-mode.js` is M-q on a comment at column 70 with the prefix repeated. The mode names and the /d marker in the mode line come from the run's `mode-name`; the one-letter storage prefixes are Serita's own.

### 0.17.31: `core/defun.js`, `core/fill.js`, `core/lisp-mode.js`, `core/lisp-indent.js`, `core/motionkeys.js`, `app/main.js`, `test/defun.test.js`, `test/lisp-mode.test.js`, `test/plain-keys.test.js`, `test/fixtures/emacs-defun.json`, `test/fixtures/emacs-lisp-fill.json`, `test/fixtures/emacs-lisp-indent2.json`, `test/fixtures/emacs-text-fill.json`, `test/fixtures/emacs-sentence.json`
- Original code, from the conformance run 0.1.139 (Emacs 30.1, Org 9.7.11; no Emacs or Org source was read). The fill prefix rules (the first line keeps its prefix, the lines after it take the second line's, or the first line's written as spaces), the docstring column of 72 measured from the character after the quote, the comment after code, the defun rules (column-0 parentheses outside strings and comments, a defun's leading comments, the end past the line break) and the sentence motion at headings and items are what the run showed. The fixtures hold what Emacs answered.


### 0.17.32: `core/regioncmds.js`, `core/defun.js`, `core/fill.js`, `core/lisp-mode.js`, `core/motionkeys.js`, `app/main.js`, `test/region.test.js`, `test/defun.test.js`, `test/fixtures/emacs-region.json`, `test/fixtures/emacs-defun.json`, `test/fixtures/emacs-lisp-fill.json`
- Original code, from the conformance run 0.1.140 (Emacs 30.1, Org 9.7.11; no Emacs or Org source was read). `core/regioncmds.js` is M-; and M-q on an active region as the runs showed: a region that ends at the start of a line leaves that line out, blank lines are skipped, the comment start goes after the indentation (at the region's start on its first line), a region that ends inside a line breaks the line there and the rest is indented as Lisp, a region of comments is uncommented and any other is commented, C-u uncomments, and fill works on each paragraph. `core/fill.js` pads the lines of C-u M-q by spreading the extra blanks evenly, the first one nearer the middle of the first stretch, which fits the one case the run showed. `core/lisp-mode.js` fills a docstring paragraph that ends at a line starting with blanks, and M-; on an Org comment goes to its text. C-M-a and C-M-h in Org take the previous sibling (a heading, a list item) from the start of an element, and C-M-h starts at the blank line before it.

### 0.17.33: `core/regioncmds.js`, `core/lisp-mode.js`, `core/fill.js`, `core/motionkeys.js`, `core/defun.js`, `app/main.js`, `app/ui/attach.js`, `test/region.test.js`, `test/org-motion.test.js`, `test/defun.test.js`, `test/browser/attach.mjs`, `test/fixtures/emacs-region.json`, `test/fixtures/emacs-org-motion.json`, `test/fixtures/emacs-defun.json`, `test/fixtures/emacs-lisp-fill.json`
- Original code, from the conformance run 0.1.141 (Emacs 30.1, Org 9.7.11; no Emacs or Org source was read). `core/regioncmds.js` comments and uncomments a region with numeric prefixes (N semicolons, errors when a comment has fewer), fills Org and Lisp-comment paragraphs of a region, and toggles COMMENT on a heading keeping point. `core/fill.js` spreads justification blanks by the remainder rule the runs showed and keeps a period followed by one blank at the end of a line. `core/motionkeys.js` and `core/defun.js` move over Org elements as the runs showed: a heading or item ends before its blank lines, an item with a sub-list ends where the list starts, a property line ends at its drawer, the first and last heading give "Cannot move further up/down", a number repeats C-M-a and C-M-e, and C-M-h marks the defun at point, or the element that holds the end of this one when that ends before point, with a blank line before it. A negative count on C-M-e is fitted to one run. Attachments offer Download instead of Share (`app/ui/attach.js`). The fixtures hold what Emacs answered.

### 0.17.34: `core/godmode.js`, `app/ui/godmode.js`, `app/ui/keys.js`, `app/ui/palette.js`, `app/main.js`, `app.css`, `index.html`, `examples/god-mode.org`, `test/godmode.test.js`, `test/browser/godmode.mjs`
- Original code, written to the user's description of god-mode (a plain key is Control, g is Meta, G is Control and Meta, SPC switches literal mode, arrows, Tab and Return are never controlled, a card lists the keys that can follow); no code of the god-mode package was read. `core/godmode.js` turns key presses into Emacs chords and lists the keys that can follow a prefix, `app/ui/godmode.js` is the card, the g button and the bottom line, and `app/main.js` sends the chords through the same keymap the keyboard uses. C-h m opens Info. These are Serita's own rules, so the tests state them and are not Emacs replays.

### 0.17.35: `app/ui/godmode.js`, `app/main.js`, `app.css`, `index.html`, `test/browser/godmode.mjs`
- Original code. The floating pad (keyboard, Tab, arrows, S, g, with up and down above and below) follows the layout the user supplied as a screenshot; the card after g lists the Meta keys of the keymap.

### 0.17.36: `app/ui/godmode.js`, `app.css`
- Original code. The pad's outline (blue blocks under inset dark blocks) and its key sizes and gaps follow the screenshot the user supplied.

### 0.17.37: `core/orgtree.js`, `core/udiff.js`, `core/emphasis.js`, `core/defun.js`, `core/motionkeys.js`, `core/tblisp.js`, `core/tblfm.js`, `core/lisp-read.js`, `app/main.js`, `app/ui/session.js`, `app/ui/outline-view.js`, `app.css`, `index.html`, `test/org-motion.test.js`, `test/defun.test.js`, `test/table-emphasis.test.js`, `test/udiff.test.js`, `test/tblfm-lisp.test.js`, `test/tblfm-time.test.js`, `test/browser/godhead.mjs`, `test/browser/dragheading.mjs`, `test/fixtures/emacs-org-motion.json`, `test/fixtures/emacs-tblfm-lisp.json`, `test/fixtures/emacs-tblfm-time.json`
- Original code, written from the answers of conformance runs 0.1.143 and 0.1.145 (Emacs 30.1, Org 9.7.11); no Emacs or Org source was read. `core/orgtree.js` builds an element tree (sections, headings, items, paragraphs, drawers, blocks, tables) and the motions between its elements; the walker in `core/defun.js` for C-M-a, C-M-e and C-M-h is a model written from the author's general memory of how end-of-defun proceeds and checked only against the oracle answers (it matches all of those for C-M-a and C-M-e; twelve C-M-h answers still differ). `core/udiff.js` prints a unified diff in the layout the probe showed for diff-buffer-with-file. `core/emphasis.js` reads emphasis per table cell as the probe showed. The table-formula files add Lisp forms and time functions to #+TBLFM, checked against oracle fixtures.

### 0.17.42: `core/settings-file.js`, `app/storage/crypt.js`, `test/settings-file.test.js`, `test/gpgstorage.test.js`, `sw.js`
- Original code. The settings export reuses our OpenPGP writer under a `* Secrets :crypt:` heading (the layout org-crypt keeps); the older block still imports. `.gpg` saves ask for the passphrase each time, as Emacs does by default.

### 0.17.41: `core/outline.js`, `app/main.js`, `app/ui/outline-view.js`, `app/ui/viewport.js`, `app/ui/minibuffer.js`, `app/ui/config.js`, `app.css`, `index.html`, `sw.js`, `examples/god-mode.org`, `examples/config.org`, `test/outline.test.js`, `test/browser/harness.mjs`, `test/browser/godhead.mjs`, `test/browser/dragheading.mjs`, `test/browser/godmode.mjs`, `test/browser/views.mjs`, `test/browser/sheets.mjs`, `test/browser/help.mjs`, `test/browser/commands.mjs`, `test/browser/lists.mjs`, `test/browser/links.mjs`, `test/browser/modes.mjs`, `test/browser/scripts.mjs`, `test/browser/repeat.mjs`, `test/browser/motion.mjs`, `test/browser/logging.mjs`, `test/browser/babel.mjs`, `test/browser/clockdisplay.mjs`
- Original code. Row-by-row stepping and table cells in the Outline view's god-mode, one level of folding per Left or Right (built on the existing TAB cycle), the key row removed, a setting for the card of next keys, and the heading sheet's regrouped columns with a Move group. The tests drive Ctrl and Meta through god-mode.

### 0.17.40: `app/main.js`, `sw.js`
- Original code. The agenda's f, b and . keys ignore a field being typed in, but not the hidden editor behind the agenda.

### 0.17.39: `core/openpgp.js`, `core/crypt.js`, `core/dragheading.js`, `app/storage/crypt.js`, `app/storage/device.js`, `app/interface/browser.js`, `app/ui/outline-drag.js`, `app/ui/outline-view.js`, `app/ui/minibuffer.js`, `app/ui/keys.js`, `app/ui/palette.js`, `app/main.js`, `core/modes.js`, `app.css`, `sw.js`, `examples/crypt.org`, `test/openpgp.test.js`, `test/crypt.test.js`, `test/dragheading.test.js`, `test/gpgstorage.test.js`, `test/guide-keys.test.js`, `test/fixtures/openpgp-symmetric.json`, `test/fixtures/emacs-crypt.json`, `test/browser/cryptcycle.mjs`, `test/browser/dragheading.mjs`, `test/browser/views.mjs`, `test/browser/sheets.mjs`
- Original code, from the conformance runs 0.1.147 and 0.1.148 (Emacs 30.1, Org 9.7.11, gpg 2.x; no Emacs, Org or gpg source was read). `core/openpgp.js` writes and reads a passphrase-encrypted OpenPGP message from the packet layout those runs produced (RFC 4880: a symmetric-key session packet with iterated and salted SHA-1 string-to-key at count 255, AES-256 in CFB mode, a modification detection code, and a compressed packet around a literal one) using WebCrypto; AES-CFB is built from single AES-CBC blocks because WebCrypto has no CFB. `core/crypt.js` lays an encrypted entry out as the runs showed org-encrypt-entry do: the heading, planning line and property drawer stay, the ciphertext replaces the rest of the subtree, and blank lines at its end stay. `test/fixtures/openpgp-symmetric.json` and `emacs-crypt.json` hold ciphertexts and entries those runs produced (passphrase secret). An entry with an empty body followed by a heading is not yet checked against Emacs. `org-cycle-agenda-files` follows the runs 0.1.147 results (next file on the list, the first when the buffer is not on it or is last; a missing file opens as a new buffer).
- Original design, not from Emacs (Emacs has no drag): `core/dragheading.js`, `app/ui/outline-drag.js` and the grip, line and chip in `app.css`. The result of a drop is the move and level commands Emacs has; `test/dragheading.test.js` checks it against `moveSubtree` and `changeLevel`, which the Emacs runs verified. Serita keeps the passphrase of a .gpg file in memory until the app closes so a save does not ask again; Emacs asks again.

### 0.17.38: `core/diffmode.js`, `core/modes.js`, `app/main.js`, `app/ui/session.js`, `app/ui/outline-view.js`, `app.css`, `test/diffmode.test.js`, `test/tblfm-time.test.js`, `test/tblfm-lisp.test.js`, `test/fixtures/emacs-org-motion.json`, `test/browser/diffemph.mjs`, `test/browser/agendasearch.mjs`, `test/browser/godhead.mjs`
- Original code, from the conformance run 0.1.146 (Emacs 30.1, Org 9.7.11; no Emacs or Org source was read). `core/diffmode.js` gives each line of a *Diff* buffer the face Emacs gave it (diff-header, diff-file-header, diff-hunk-header, diff-indicator-added, diff-added, diff-context) and moves between hunks for the keys the run showed bound (n, p, TAB, M-n, M-p, q); the colors in `app.css` are Serita's own, and the behavior of n and p at the first and last hunk is not yet checked against Emacs. A table cell starting with = takes the formula color the run showed for org-formula. The new C-M-h answers were added to `emacs-org-motion.json`.

### 0.17.43: `core/defun.js`, `core/orgtree.js`, `core/diffmode.js`, `core/crypt.js`, `app/main.js`, `app.css`, `test/org-motion.test.js`, `test/diffmode.test.js`, `test/diffkeys.test.js`, `test/crypt.test.js`, `test/fixtures/emacs-org-motion149.json`, `test/fixtures/emacs-org-motion150.json`, `test/fixtures/emacs-org-motion154.json`, `test/fixtures/emacs-org-motion156.json`, `test/fixtures/emacs-diffkeys.json`
- Original code, from the conformance runs 0.1.149 to 0.1.156 (Emacs 30.1, Org 9.7.11, gpg 2.x; no Emacs, Org or gpg source was read). `core/defun.js` and `core/orgtree.js` fit C-M-a, C-M-e and C-M-h at every point of about 100 small Org structures (table rows, nested headings, preambles, blank lines before list items), and C-M-h with a count of 1 or more and repeated; `core/diffmode.js` fits n, p, N, P, TAB and M-n, M-p, M-N, M-P over 27 key and diff combinations and the colors of `app.css` are the values the runs showed; `core/crypt.js` keeps blank lines around the text outside the message and starts the message of a heading at the end of a file on its own line. The fixtures hold the answers; the tests replay them.


### 0.17.60 (round 175: habit priority and first completion, no-keys agenda, user-defined function in every view, agenda tags column): `core/habit.js`, `core/agenda.js`, `core/agenda-sort.js`, `core/init.js`, `core/setting-lisp.js`, `app/main.js`, `app/ui/config.js`, `manual/variables.org`, `examples/config.org`, `test/habits75.test.js`, `test/sorting75.test.js`, `test/fixtures/emacs-habits75.json`, `test/fixtures/emacs-sorting75.json`, `test/setting-lisp.test.js`, `README.org`, `ROADMAP.org`
- Original code, from the conformance run 0.1.175 (Emacs 30.1, Org 9.7.11; no source read). The priority a habit adds fits the 55 habits Emacs measured; a completion is judged by the schedule the one before it gave (a completion on the deadline day is ready, a late one overdue) and always-green leaves a clear day clear; an agenda strategy with no keys orders like no strategy, files apart and the time grid line before an entry at its time; the user-defined function gets the line with its tags 49 columns after the prefix whatever the tags column is; org-agenda-tags-column ends the tags at a negative column and starts them at a positive one.

### 0.17.60 (rounds 176 and 177: restricted agenda, agenda search with body lines): `core/agenda.js`, `core/init.js`, `core/setting-lisp.js`, `app/main.js`, `app/ui/config.js`, `app.css`, `manual/variables.org`, `examples/config.org`, `examples/weekly-review.org`, `test/searchcontext.test.js`, `test/browser/searchcontext.mjs`, `test/browser/bulkmore.mjs`, `core/sortfn.js`, `test/usercmp.test.js`, `test/browser/restricted.mjs`, `test/browser/commands.mjs`, `test/setting-lisp.test.js`, `README.org`, `ROADMAP.org`, `test/browser/agendafolders.mjs`, `core/babel.js`, `app/ui/babel.js`, `app/ui/palette.js`, `test/detangle.test.js`, `test/fixtures/oracle/detangle.json`, `manual/keys.org`, `manual/babel.org`, `examples/babel.org`, `test/browser/archives.mjs`
- Original code. The restriction follows the conformance runs 0.1.176 and 0.1.177 (Emacs 30.1, Org 9.7.11; no source read): a lock on a file limits the day, week, todo, tags and search views to that file, and the entries keep their file prefix. The body lines under a search match are a Serita addition: Emacs lists the heading lines only, so the option is off by default. From runs 0.1.178 and 0.1.179: a user-defined sort function's result orders a pair only as 1 or -1, nil and other numbers tie, other values are a type error; Scatter schedules each marked entry a random 1 to N days from today; Archive to sibling is the existing command run on each marked entry. Refile (run 0.1.178) moves every marked entry under the chosen target as its last child, in marked order, with the refile prompt's targets.
- Original code. Folders on the agenda files list (a name ending in /) follow run 0.1.179 (Emacs 30.1, Org 9.7.11; no source read): the .org files directly inside the folder, no dot files, subfolders or other extensions.
- Original code. Detangle follows run 0.1.176 (Emacs 30.1, Org 9.7.11; no source read): only comments with a link are read, each block body is rewritten from the tangled file with the block's indentation plus two, a noweb reference comes back expanded, and the number in a link comment counts every block of the heading. The fixture holds the oracle's before, after and tangled texts.
- Original code. Archived entries and search extra files follow run 0.1.180 (Emacs 30.1, Org 9.7.11; no source read): the archive mode shows ARCHIVE-tagged trees (trees) and also the entries of each agenda file's archive file (all); search ignores the mode and reads org-agenda-text-search-extra-files, where agenda-archives stands for the archive files; a missing extra file stops the search; the TODO and tags views do not read extra files.

### 0.17.60 (org-contacts-birthday-format): `core/init.js`, `core/setting-lisp.js`, `app/main.js`, `app/ui/config.js`, `manual/variables.org`, `examples/config.org`, `test/contacts.test.js`, `test/setting-lisp.test.js`, `ROADMAP.org`
- Original code, from org-contacts's public description of the variable (the text of a birthday line, with %l the name and %Y the age). The formatting itself was already in `core/contacts.js`; this adds the setting.

### 0.17.59 (round 172, user-defined sort key): `core/sortfn.js`, `core/agenda-sort.js`, `core/agenda.js`, `core/init.js`, `core/setting-lisp.js`, `app/main.js`, `app/ui/config.js`, `manual/variables.org`, `examples/config.org`, `test/usercmp.test.js`, `test/fixtures/emacs-usercmp72.json`, `test/setting-lisp.test.js`, `README.org`, `ROADMAP.org`
- Original code, from the conformance run 0.1.172 (Emacs 30.1, Org 9.7.11; no source read). `userCompare` runs the function with the Elisp interpreter on the text of two lines; the lines are the agenda's own with the tags aligned 4 columns short of the column (12 more with a time of day), the sort calls the function in the order Emacs's did (45 calls for the 15 lines), and a result of nil is a tie. The fixture holds the two orders Emacs gave and the number of calls.

### 0.17.59 (round 174: habit graph): `core/habit.js`, `core/agenda.js`, `core/init.js`, `core/setting-lisp.js`, `app/main.js`, `app/ui/config.js`, `app.css`, `sw.js`, `manual/variables.org`, `examples/config.org`, `examples/habits.org`, `test/habit.test.js`, `test/habits74.test.js`, `test/browser/habits.mjs`, `test/fixtures/emacs-habits74.json`, `test/setting-lisp.test.js`, `README.org`, `ROADMAP.org`
- Original code, from the conformance run 0.1.174 (Emacs 30.1, Org 9.7.11; no source read). The graph's cells, faces, glyphs and window, the habit line's layout at the graph column, the errors, the options and the sort order are what Emacs showed for 26 habits and 22 option cases; the face colors are the defface colors Emacs reported. The fixture holds those answers.

### 0.17.59 (round 173: time grid, priorities, habits, contacts completeness): `core/priority.js`, `core/timegrid.js`, `core/agenda.js`, `core/agenda-sort.js`, `core/outline-edit.js`, `core/contactbook.js`, `core/init.js`, `core/setting-lisp.js`, `app/main.js`, `app/ui/config.js`, `app.css`, `sw.js`, `manual/variables.org`, `examples/config.org`, `test/sorting73.test.js`, `test/fixtures/emacs-sorting73.json`, `test/contactbook.test.js`, `test/properties.test.js`, `test/setting-lisp.test.js`, `README.org`, `ROADMAP.org`
- Original code, from the conformance run 0.1.173 and the earlier run 0.1.172 (Emacs 30.1, Org 9.7.11; no source read). `core/timegrid.js` reads org-agenda-time-grid (flags daily, weekly, today, require-timed, remove-match; the hours; the two strings) and `core/agenda.js` draws it as the 41 recorded layouts show it, with the current-time line and its text. `core/priority.js` holds org-priority-highest, -lowest and -default (letters or numbers): an entry with none counts as the default when sorted, S-up on a heading with none gives the lowest and S-down the highest (the earlier guess of B is replaced by what Emacs gave), and stepping past an end removes the priority. org-sort-agenda-notime-is-late and org-sort-agenda-noeffort-is-high nil reverse where an entry with no value goes. The habit sorting keys act when org-habit is in org-modules. The contacts card shows every property (unknown ones too), the text under the heading and a photo, a heading is a contact when it has an org-contacts property, and the search matches field values; this follows the public description of org-contacts and org-vcard.

### 0.17.59 (round 172: sorting strategy follow-ups): `core/agenda-sort.js`, `core/agenda.js`, `test/sorting72.test.js`, `test/fixtures/emacs-sorting72.json`, `ROADMAP.org`
- Original code, from the conformance run 0.1.172 (Emacs 30.1, Org 9.7.11; no source read). A strategy that is set orders every view by its own keys even when it spells out Emacs's default, which the unset default (urgency counted) does not; a view the strategy leaves out is not sorted, the agenda with no keys by time; the timestamp key falls back from scheduled to deadline, a plain and then an inactive stamp; categories compare without case and titles without accents or punctuation (a space before a hyphen); diary lines sort before Org entries by alpha, with their time in the text; TODO states rank the finished states first and each group in the order of the files taken last to first; the urgency key does nothing in the tags view.

### 0.17.58 (round 169 to 171: agenda sorting strategies, contacts): `core/agenda-sort.js`, `core/agenda.js`, `core/init.js`, `core/setting-lisp.js`, `core/contactbook.js`, `core/contacts.js`, `core/vcard.js`, `app/main.js`, `app/ui/config.js`, `app/ui/palette.js`, `app.css`, `sw.js`, `manual/keys.org`, `manual/variables.org`, `README.org`, `examples/config.org`, `examples/contacts.org`, `test/sorting69.test.js`, `test/fixtures/emacs-sorting69.json`, `test/contactbook.test.js`, `test/setting-lisp.test.js`, `test/browser/contacts.mjs`
- Original code, from the conformance runs 0.1.169 to 0.1.171 (Emacs 30.1, Org 9.7.11, org-contacts 1.3 from GNU ELPA; no Emacs, Org or org-contacts source was read) and the packages' public descriptions. `core/agenda-sort.js` orders the lines of each view by the keys of org-agenda-sorting-strategy as the 60 outputs of round 169 showed (`test/sorting69.test.js`): lines gathered per file (deadlines, scheduled entries, the rest), a stable sort by the keys in turn, an -up key putting a line with no value last and a -down key first, a grid line counting as the lowest priority, the TODO keywords listed last declared first. `core/contactbook.js` finds contacts as org-contacts does (a heading with a contact property, ARCHIVE trees left out, a name searched as a regexp, a tag filter) and adds, changes, renames and deletes them in the flat and tree layouts of org-vcard; a phone number keeps its spaces and a changed contact keeps its layout, where org-contacts differs. The Contacts screen, card and form, and the commands org-contacts, org-contacts-agenda and org-contacts-export-as-vcard, are the app's own.

### 0.17.58 (round 168: the full Christian list, diary entries in the agenda, diary-remind wording): `core/holidays.js`, `core/diary.js`, `core/agenda.js`, `core/init.js`, `core/setting-lisp.js`, `app/main.js`, `manual/variables.org`, `test/calendars68.test.js`, `test/fixtures/emacs-calendars68.json`
- Original code, from the conformance run 0.1.168 (Emacs 30.1, Org 9.7.11; no Emacs or Org source was read). The full Christian holiday list (calendar-christian-all-holidays-flag) follows 9 years of lists Emacs gave (1999, 2024 to 2030, 2100): the days before and after Easter, Pascha counted by the Julian calendar (Meeus's public algorithm for the Julian Easter and the standard Julian day number formula), Advent as the Sunday nearest November 30, and Pascha ahead of Easter Sunday on the same day. Hebrew lists for 2041 to 2070 (30 years) were compared and needed no change. diary-remind reads "Reminder: Only N day(s)" and "1 week" for 7, from sweeps of counts 1, 2, 5, 7, 10, 0 and a list. In the agenda the time grid line comes before an entry of the same time, and an upcoming deadline ranks above a diary entry; day, week, no-grid and no-holiday agendas with diary and Org entries match the Emacs text. The fixture holds the Emacs answers; the test replays them.

### 0.17.58 (the view in use stays): `app/main.js`, `app/ui/attach.js`, `test/browser/links.mjs`, `test/browser/agendasearch.mjs`, `test/browser/attach.mjs`
- Original code. Back, a result of the Agenda or a calendar day, and an attachment opened with o no longer switch to the Text view: the view in use stays.

### 0.17.57 (file chooser, saving and viewing files in the Android app): `shells/android/app/src/main/java/org/serita/shell/MainActivity.kt`, `shells/android/app/src/main/java/org/serita/shell/OpenProvider.kt`, `shells/android/app/src/main/AndroidManifest.xml`, `shells/android/app/src/main/java/org/serita/shell/Bridge.kt`, `shells/BRIDGE.md`, `app/interface/contract.js`, `app/interface/browser.js`, `app/interface/native.js`, `app/interface/memory.js`, `app/main.js`, `app/ui/attach.js`, `test/native-mock.js`, `test/native.contract.test.js`, `test/browser.contract.test.js`
- Original code, from the public Android documentation of `WebChromeClient.onShowFileChooser`, `Intent.ACTION_OPEN_DOCUMENT` and `Intent.ACTION_CREATE_DOCUMENT`: an `<input type=file>` opens the phone's file chooser and a file the page makes is saved through the chooser, because a WebView neither opens a chooser by itself nor downloads a blob; an attachment is shown through a read-only `ContentProvider` (`ContentProvider`, `ParcelFileDescriptor`, `OpenableColumns`) that lends one cached file to the viewer app with a read grant.

### 0.17.56 (macro editing buffer): `core/edmacro.js`, `test/edmacro.test.js`, `app/main.js`, `app/ui/session.js`, `app/ui/keys.js`, `app/ui/palette.js`, `manual/keys.org`, `examples/god-mode.org`, `sw.js`, `test/browser/kmacro.mjs`
- Original code. The *Edit Macro* text (header lines, `Command:`, `Key:`, `Macro:`, one key per line with the command after `;;`, repeated keys as `2*C-f`) and C-c C-c finishing it follow the buffer text and key bindings Emacs 30.1 gave in conformance 0.1.164 (`test/edmacro.test.js`); reading the text back into steps, carrying answers to the key they were given for, and the *Edit Macro* tab are written for the app's own macro model. The prompt of C-x C-k e and the echo-area hint are the app's own wording. No Emacs source was read.

### 0.17.56 (security, accessibility): `index.html`, `core/export-slides.js`, `app/ui/outline-view.js`, `app/main.js`, `app.css`, `.github/workflows/android.yml`, `.github/workflows/ci.yml`, `shells/BRIDGE.md`, `shells/android/app/src/main/java/org/serita/shell/Storage.kt`, `test/csp.test.js`, `test/native-mock.js`, `test/native.contract.test.js`, `test/browser/harness.mjs`, `test/browser/links.mjs`, `test/browser/views.mjs`, `ROADMAP.org`
- Original code and text, from the public documentation of Content-Security-Policy (the `<meta>` form, hash sources, the policy that a `srcdoc` frame inherits), of the Storage Access Framework (`DocumentsContract.createDocument`, `renameDocument`, `deleteDocument`) and of WCAG 2.2 and axe-core's rules (nested interactive controls, label in name). The page's policy allows scripts only from its own files and the one slide-preview script by hash (`test/csp.test.js`), and the browser-test harness fails a script on any policy violation. The workflow actions are pinned to the commit of their `v4` tag, read from each action's repository. A write into a granted folder goes through a copy beside the file; a read stops at 16 MB. A heading with links is a row of text buttons and links, and day buttons are named with the number first.

### 0.17.56 (table sort with a function): `core/sortfn.js`, `core/table.js`, `core/lisp-lib.js`, `app/main.js`, `test/sortfn.test.js`, `test/fixtures/emacs-sortfn.json`, `README.org`, `manual/keys.org`, `examples/tables.org`
- Original code and text. The ordering (a run-detecting insertion and merge sort that calls the predicate with the later element first), the default comparison and the error messages follow the answers of the Emacs 30.1 oracle (conformance round 165, 55 cases in the fixture) and the published documentation of `sort`, `sort-subr` and `org-table-sort-lines`; no Emacs or Org source was read.

### 0.17.56 (Hebrew, Islamic, Bahá’í and Chinese calendars): `core/astro.js`, `core/cal-hebrew.js`, `core/cal-islamic.js`, `core/cal-bahai.js`, `core/cal-china.js`, `core/calendars.js`, `core/holidays.js`, `core/diary.js`, `core/init.js`, `core/setting-lisp.js`, `app/main.js`, `test/calendars.test.js`, `test/fixtures/emacs-calendars.json`, `test/calendars66.test.js`, `test/fixtures/emacs-calendars66.json`, `test/fixtures/emacs-calendars67.json`, `test/init.test.js`, `test/setting-lisp.test.js`, `README.org`, `manual/variables.org`, `examples/diary.org`, `ROADMAP.org`
- Original code and text, from published arithmetic: the molad and postponement rules of the Hebrew calendar and the new-moon and sun-longitude series and month rules of the Chinese calendar (Reingold and Dershowitz, Calendrical Calculations), the Meeus phase series (Astronomical Algorithms, chapter 49), the tabular Islamic calendar and the fixed Bahá’í calendar. The names, the dates and the holiday lists follow what Emacs 30.1 showed (conformance round 165: 12 years of each list, the full lists of three years, 12 dates of each diary expression, and the variables of round 164; rounds 166 and 167: nine more years of weekly readings, birthdays, Tal Umatar around 2100, Qingming to 2060, date sweeps, Rosh Hodesh, the omer, the weekly readings of four years, yahrzeits, candle lighting and the full lists of 87 years); no Emacs or Org source was read.

### 0.17.56 (shell version): `shells/android/SHELL_VERSION`, `shells/android/README.md`
- Original text. The shell version is 0.2.1: 0.2.0 for the capabilities added with 0.17.53 and 0.2.1 for the fixes of 0.17.55, which had kept 0.1.0.

### 0.17.55 (files shared by other apps, links with no app, tangling over an existing file, file name field, Check layers): `app/main.js`, `test/browser/incoming.mjs`, `test/browser/app.mjs`, `shells/android/app/src/main/java/org/serita/shell/Storage.kt`, `shells/android/app/src/main/java/org/serita/shell/Bridge.kt`, `test/browser/layercheck.mjs`, `sw.js`, `package.json`, `app/version.js`, `CHANGELOG.org`
- Original code, from the public Android documentation of `OpenableColumns` and `DocumentsContract.isDocumentUri`: a file another app opens with Serita through its own provider reports its name and size, not document columns, so it reads with its name and content. A link no app handles reports that no app opens that kind of link, instead of the system's intent text. Tangling over a file that exists writes with that file's current version, so it replaces it, as Emacs does. The Save as file name field turns off capitalization, correction and spell checking.

### 0.17.54 (blank rows in the highlight layer): `app.css`, `test/browser/layercheck.mjs`, `sw.js`, `package.json`, `app/version.js`, `CHANGELOG.org`
- Original code. A blank row of the highlight layer is one line tall (`1lh`), found with Check layers on a phone whose text size is scaled by the system.

### 0.17.53 (files and text from other apps, links, tangle folder, shell version line, Check layers): `app/main.js`, `app/interface/native.js`, `app/ui/babel.js`, `app/ui/linkcmds.js`, `app.css`, `layerprobe3.html`, `shells/BRIDGE.md`, `shells/android/app/src/main/AndroidManifest.xml`, `shells/android/app/src/main/java/org/serita/shell/Bridge.kt`, `shells/android/app/src/main/java/org/serita/shell/MainActivity.kt`, `shells/android/app/src/main/java/org/serita/shell/Storage.kt`, `test/native-mock.js`, `test/native.contract.test.js`, `test/browser/incoming.mjs`, `test/browser/layercheck.mjs`, `test/browser/commands.mjs`, `layerprobe4.html`, `layerprobe5.html`, `README.org`, `ROADMAP.org`, `examples/babel.org`, `examples/capture.org`, `examples/links.org`, `core/manuals.js`, `app/main.js`, `test/browser/shellversion.mjs`, `shells/android/app/build.gradle.kts`, `.github/workflows/ci.yml`, `sw.js`, `package.json`, `app/version.js`, `CHANGELOG.org`
- Original code and text, from the public Android documentation of intent filters, `ACTION_VIEW`, `ACTION_SEND` and the storage access framework, and from the app's own bridge protocol. Open with and Share are queued in the shell and taken by the page; In a native shell the Settings screen shows the version the shell reports (web version plus shell version), and the build trims whitespace from the signing password. Shared text is `%i` in a capture; links go through the shell; a file picked from the device asks once for a folder to tangle into; the text area fills the screen in a short file. `layerprobe3.html`, `layerprobe4.html` and `layerprobe5.html` are diagnostic pages that measure lines in a text area against a block, and Settings, Debugging, Check layers measures the live layers.

### 0.17.52 (one scroller, chips, icons, Android versions and signing): `app/main.js`, `app/ui/godtargets.js`, `index.html`, `app.css`, `test/browser/layers.mjs`, `test/browser/commands.mjs`, `test/browser/diffemph.mjs`, `test/browser/window.mjs`, `manifest.webmanifest`, `sw.js`, `app.css`, `package.json`, `app/version.js`, `CHANGELOG.org`, `tools/android-assets.mjs`, `.github/workflows/android.yml`
- Original code. The text area, the layer that draws links and highlights, and the cursor-line tint sit in one scrolling box and the text area is sized to its text with the standard `field-sizing: content` property, so the layers cannot trail each other while the text moves; the previous code that copied the scroll position between them is removed. The round icons and the maskable icon are original drawings of the app's letter.

### 0.17.51 (Android shell): `app/interface/bridge.js`, `app/interface/native.js`, `app/main.js`, `sw.js`, `package.json`, `app/version.js`, `CHANGELOG.org`, `tools/android-assets.mjs`, `test/native-mock.js`, `test/native.contract.test.js`, `test/native.selftest.test.js`, `shells/selftest.js`, `shells/selftest.html`, `shells/BRIDGE.md`, `shells/android/app/src/main/java/org/serita/shell/MainActivity.kt`, `shells/android/app/src/main/java/org/serita/shell/Assets.kt`, `shells/android/app/src/main/java/org/serita/shell/Bridge.kt`, `shells/android/app/src/main/java/org/serita/shell/Storage.kt`, `shells/android/app/src/main/java/org/serita/shell/Notifier.kt`
- Original code. The bridge client and the native interface are written from the public Android documentation (WebView, DocumentsContract, AlarmManager) and the app's own interface contract; the mock shell and the self-test define the bridge behavior and the Kotlin shell is written to them. No third-party code and no libraries.

### 0.17.50 (macros, C-q, C-l, M-r, minibuffer keys): `core/kmacro.js`, `app/main.js`, `app/ui/keys.js`, `app/ui/palette.js`, `app/ui/keyrouter.js`, `app/ui/minibuffer.js`, `manual/keys.org`, `README.org`, `examples/god-mode.org`, `ROADMAP.org`, `sw.js`, `test/kmacro.test.js`, `test/guide-keys.test.js`, `test/keys.test.js`, `test/godmode.test.js`, `test/browser/kmacro.mjs`, `test/browser/quoted.mjs`, `test/browser/window.mjs`, `test/browser/minibuf.mjs`, `test/browser/filekeys.mjs`
- Original code. Keyboard macros record the commands, typed text and answers a macro run needs and play them back through the app's own key code; counts, running until a failure, the counter and its format, and apply to region lines follow the answers Emacs 30.1 gave in conformance 0.1.163 (`test/kmacro.test.js`). C-q follows the 0.1.160 answers (C-q C-a, octal digits, TAB). C-l and M-r are written from the documented behavior (middle, top, bottom) with no oracle, since batch Emacs has no window. The minibuffer's M-p, M-n, M-r, M-s, M-<, M->, SPC and ? follow the key bindings of the minibuffer maps in conformance 0.1.160 and the documented history behavior.

### 0.17.49 (Emacs keys): `core/rect.js`, `core/taggroups.js`, `core/buflist.js`, `app/ui/session.js`, `core/sparse.js`, `sw.js`, `test/taggroups.test.js`, `test/guide-keys.test.js`, `app/main.js`, `app/ui/keys.js`, `app/ui/palette.js`, `manual/keys.org`, `README.org`, `examples/god-mode.org`, `ROADMAP.org`, `test/rect.test.js`, `test/fixtures/emacs-rect.json`, `test/endofdefun-neg.test.js`, `test/fixtures/emacs-endofdefun-neg.json`, `test/browser/filekeys.mjs`, `test/browser/rectkeys.mjs`
- Original code. The file and tab keys (C-x C-s, C-x C-w, C-x C-f, C-x i, C-x b, C-x k, C-x s) run the app's own save, open and close; the rectangle commands are written from the answers Emacs 30.1 gave in conformance 0.1.160 (`emacs-rect.json`, `emacs-endofdefun-neg.json`: 1,266 cases of C-u negative C-M-e), not from any Emacs source. The browser tests are new. The registers (C-x r s, r, i, SPC, j, n, +) follow the answers of conformance 0.1.161 (stored text, numbers and positions, the error messages, insert-register's point and mark). Tag groups (`core/taggroups.js`, matching in `core/sparse.js`, C-c C-x q) follow the 0.1.161 tag-group answers (nested groups, regexp and minus terms, the on/off messages); `core/buflist.js` follows the column layout Emacs gave for *Buffer List*. The *Buffer List* keys come from the documented Buffer Menu keys.


### 0.17.48: `app/main.js`, `test/browser/swipe.mjs`
- Original code. The sideways swipe cancels a touch move that is clearly sideways, so iOS does not pan the screen under the finger; `test/browser/swipe.mjs` checks that a sideways move is cancelled and a vertical one is not.

### 0.17.47 (swipe): `app/main.js`, `app.css`, `test/browser/swipe.mjs`
- Original code. The sideways swipe of the Agenda, the Calendar and the Info reader reads a finger from touch events, not pointer events, and `test/browser/swipe.mjs` swipes with a little vertical drift at the start. On iOS the Agenda and Calendar panels use the touch rules they had before 0.17.23 (`app.css`).

### 0.17.47 (Diff k): `core/diffmode.js`, `app/main.js`, `test/diffkill.test.js`, `test/fixtures/emacs-diffkill.json`, `test/browser/godtab.mjs`, `test/browser/diffemph.mjs`, `README.org`, `examples/search-replace.org`, `ROADMAP.org`
- Original code. `killHunk` and `killFile` remove the hunk at point, or its file, from a Diff buffer and find where point goes and what is killed; they are written from the answers Emacs 30.1 gave in conformance 0.1.150 and 0.1.159 (`test/fixtures/emacs-diffkill.json` holds those answers, 220 cases), not from any Emacs source. `test/browser/godtab.mjs` is a new test of Tab and S-Tab in god-mode.

### 0.17.47 (large files): `core/table.js`, `app/ui/outline-view.js`, `app.css`, `test/table-large.test.js`, `test/browser/bigoutline.mjs`, `ROADMAP.org`
- Original code. `core/table.js` reads the lines of a table's text once for each text instead of once for each table; the Outline view draws a file of more than 1,500 rows in blocks of 40 that `app.css` lets the browser skip while they are off screen. `test/table-large.test.js` and `test/browser/bigoutline.mjs` are new tests written for this; no outside source, test or data was used.

### 0.17.46: `app/ui/info.js`, `app/ui/godtargets.js`, `app/main.js`, `app.css`, `test/browser/godinfo.mjs`, `test/browser/swipe.mjs`, `README.org`, `examples/god-mode.org`
- Original code. With god-mode on in the Outline view, a mostly sideways swipe on a row (heading, line or list item) selects it and a scroll or a tap does not; `test/browser/swipe.mjs` checks it with real touch events. With god-mode on in the Info and Help tabs one row of the node is tinted; n, p and the arrows move it, Right follows the link in the row and Left goes back in the history; `test/browser/godinfo.mjs` checks it.

### 0.17.45: `test/browser/app.mjs`, `app.css`, `test/browser/swipe.mjs`, `app/ui/godtargets.js`
- Original code. A browser test that swipes the Calendar and the Agenda with real touch events (`test/browser/swipe.mjs`), a rule in `app.css` that lets those two panels keep their sideways swipe, and `app/ui/godtargets.js`: with god-mode on in the Outline view, the row a finger touches becomes the current one. The Export check now looks for an OpenPGP message under a :crypt: heading, which is what the export has written since 0.17.42.

### 0.17.44: `sw.js`, `test/browser/markdefun.mjs`, `test/browser/savesome.mjs`, `app/main.js`, `test/browser/diffemph.mjs`, `test/browser/godinfo.mjs`, `app/ui/info.js`, `app/ui/keyrouter.js`, `app/ui/godcontrol.js`, `app/ui/godtargets.js`, `app/ui/minibuffer.js`, `test/browser/keyrouter.mjs`
- Original code. A browser test of C-M-h in an Org buffer (a region of one item, extended by a second C-M-h or a count, started afresh after C-g, and the error past the last element); the expected texts are the conformance 0.1.154 answers for the same structure. `test/browser/savesome.mjs` checks the question of Save some buffers: it is asked in the minibuffer in both views, nothing dims the screen, C-h, C-r and d work, and the command ends on the tab it began on. A browser test of god-mode in the Info tab (button, pad, literal keys reaching the reader, button turning it off); the reader takes chords from god-mode through a press function. God-mode was moved out of `app/main.js` into a controller (`godcontrol.js`), one target per view (`godtargets.js`: Text, Outline, Info and Help) and a key router (`keyrouter.js`) that decides who gets a key press; a sheet or a question takes the keys through `takeKeys()` and the minibuffer's `onOpen`. Written by us, with no behavior change. A browser test of the router.

### 0.17.61 (org-crypt layouts): `core/crypt.js`, `test/crypt.test.js`, `test/fixtures/oracle/crypt-layouts.json`
- Original code. The encrypted block goes after the planning line, the property drawer and a :LOGBOOK: drawer, as in run 0.1.177 (Emacs 30.1, Org 9.7.11; no source read); the other eight layouts (empty body, body then heading, planning, drawer, planning and drawer, child, blank lines) already matched. The fixture holds the oracle's encrypted and decrypted texts.

### 0.17.61 (closures over let): `core/sortfn.js`, `app/main.js`, `test/usercmp.test.js`
- Original code. A user-defined sort function is evaluated once, as setq does, so a closure over a let variable keeps the variable between calls, as in run 0.1.177 (Emacs 30.1, Org 9.7.11; no source read): a counter in the let went on counting through the sort and the closure printed as #[(a b) body ((n . 6))]; a plain lambda prints with (t). The closure is kept while the setting's text is the same and made again when the init file is reloaded.

### 0.17.61 (keyboard macro editing): `core/edmacro.js`, `app/ui/keys.js`, `app/ui/palette.js`, `app/main.js`, `test/edmacro.test.js`, `test/browser/macroedit.mjs`, `test/browser/kmacro.mjs`, `manual/keys.org`, `examples/god-mode.org`, `README.org`
- Original code. Binding a macro to a key, the C-c C-q key line and the macro editing buffer follow conformance run 0.1.177 (Emacs 30.1, Org 9.7.11; no source read): the message "Keyboard macro bound to C-c a", a digit bound under C-x C-k, the question "C-f runs command forward-char.  Bind anyway? ", a macro of one repeated key written 2*C-f on the Original keys line, the cursor on the first key, and the key line added at the end. Serita asks for the key in a question (a phone has no key to press) instead of reading a key press.

### 0.17.61 (prefix keys): `app/main.js`, `core/refile.js`, `test/archive-prefix.test.js`, `test/fixtures/oracle/archive-prefix.json`, `test/browser/prefixkeys.mjs`, `README.org`, `manual/keys.org`, `examples/refile-archive.org`
- Original code. The prefix arguments of TAB, C-c C-t, C-c C-w and C-c C-x C-a follow the conformance run 0.1.178 (Emacs 30.1, Org 9.7.11; no source read): a number with TAB on a top-level heading is the error "Already at top level of the outline" and does nothing in a body; C-u C-c C-t changes the state as usual and asks for a note; a number other than 0 and 3 with C-c C-w only visits the target; C-u C-u C-c C-w with nothing stored is "Invalid bookmark org-refile-last-stored"; C-u C-c C-x C-a archives, in order, the entries below the heading whose keyword is not an open TODO state (done or none) and keeps the heading, and C-u C-u does nothing. The fixture holds the oracle's texts.

### 0.17.61 (round 181: org-crypt clock lines, detangle indentation, trees archived): `core/crypt.js`, `core/babel.js`, `app/main.js`, `test/fixtures/oracle/crypt-layouts.json`, `test/fixtures/oracle/detangle.json`, `test/detangle.test.js`
- Original code, from run 0.1.181 (Emacs 30.1, Org 9.7.11; no source read): an org-crypt message goes after CLOCK lines that follow the planning line and drawers, while other drawers are encrypted with the body; detangle writes each line moved right by the block's indentation plus two columns, with tabs where eight columns fit, reports an emptied block as "Not in tangled code", and skips a link comment that has no end line; C-u C-c C-x C-a ends with "N trees archived".
- Original code, from run 0.1.182 (Emacs 30.1, Org 9.7.11; no source read): `C-u C-c C-x C-a` leaves an entry that has an open TODO anywhere in its subtree (`core/refile.js`, `test/archive-prefix.test.js`); detangle with a renamed source heading reports "No match for fuzzy expression: *Heading" (`core/babel.js`, `test/detangle.test.js`).
- Original code, from runs 0.1.183 and 0.1.184 (Emacs 30.1, Org 9.7.11; no source read): `C-u C-c C-x C-a` asks "Move subtree to archive? (no open TODO items)" for each candidate and a no leaves it (`core/refile.js`, `app/main.js`, `test/archive-prefix.test.js`, `test/browser/prefixkeys.mjs`); the Original keys line of the macro editor writes each run of one key as N*key (`core/edmacro.js`, `test/edmacro.test.js`); detangle skips and still counts a hunk whose heading has fewer blocks (`core/babel.js`, `test/detangle.test.js`); a number prefix on TAB below the top level does nothing (`app/main.js`).
- Original code, from the Org manual text on the bulk Schedule action (public documentation; no source read) and run 0.1.185 (the date prompt of the schedule and deadline commands): `++Nd` at the bulk Schedule or Deadline prompt moves each marked entry's own date (`core/timestamp.js` `planningDate`, `app/main.js`, `test/browser/bulkmore.mjs`). The wording of the bulk prompt is a best guess: the oracle's bulk date path does not run in batch mode.
- Original code, from the Emacs manual text on kmacro-edit-lossage and view-lossage (public documentation; no source read): the lossage keeps the last 300 keys typed, including text and deletions (`app/main.js`, `test/browser/macroedit.mjs`); and the Emacs variable epa-file-cache-passphrase-for-symmetric-encryption, nil by default, keeps the passphrase for the next entry or file when t (`core/init.js`, `core/setting-lisp.js`, `app/main.js`, `app/ui/config.js`, `test/browser/cryptcycle.mjs`).

### 0.17.62 (org-crypt passphrase per entry, timers, popup buttons): `app/main.js`, `test/browser/cryptcycle.mjs`, `test/browser/cryptrestart.mjs`

- Original code, from the Org mailing-list statement (public documentation; no source read) that each encrypted entry asks for its own passphrase unless GnuPG or epa-file-cache-passphrase-for-symmetric-encryption keeps it: org-encrypt-entries and org-decrypt-entries ask for each entry.
- Original code, from the Org manual's text on relative timers (public documentation; no source read) and run 0.1.187 (Emacs 30.1, Org 9.7.11): C-c C-x 0 starts or resets the timer and says "Timer start time set to HH:MM:SS, current value is H:MM:SS"; with C-u it asks "Restart timer with offset [0:00:00]:" (empty is zero, anything else that is not a time is "Cannot parse HMS string"); C-c C-x . types the value and a space, and starts the timer on first use; C-c C-x , says "Timer paused at H:MM:SS " and "Timer continues at H:MM:SS "; C-c C-x _ says "Timer stopped"; without a timer, pause says "No timer is running" and stop "No timer running" (`core/timer.js`, `test/timer.test.js`). A footnote may be typed in a heading title but not on its stars, and without a footnote section its definition goes at the end of the entry (`core/footnote.js`).
- Original code, from this project's own plan (no Org source): the heading title popup's footnote, timer and timestamp buttons type at the cursor; the footnote button's reference follows org-footnote-auto-label and org-footnote-define-inline, and its definition is added with the existing footnote code when the title is accepted (`core/footnote.js` `reference` and `define`, `app/main.js`, `test/browser/headnotes.mjs`).
- Original code, from run 0.1.186 (Emacs 30.1, Org 9.7.11; no source read): an agenda file that does not exist asks "Non-existent agenda file F.  [R]emove from list or [A]bort?", Remove says "Removed from Org Agenda list: F" and goes on, Abort stops with "Abort" (`app/main.js`, `test/browser/agendamissing.mjs`); M-; on a comment of one semicolon moves it to the comment column, and C-u M-; on a blank line starts ";;;; " (`core/lisp-mode.js`, `test/lisp-mode.test.js`, `test/region.test.js`); a match expression reads `work&-home` as work and not home and reports a bad {regexp} as Invalid regexp (`core/sparse.js`, `test/sparse.test.js`); six more org-crypt entry layouts in `test/fixtures/emacs-crypt.json` (`test/crypt.test.js`). The oracle's answers for the other sparse-tree, effort-filter and top-headline cases did not show what each expression matched, and are asked again in run 0.1.188.
- Original code, from run 0.1.188 (Emacs 30.1, Org 9.7.11; no source read): `C-c / p` asks `Property: ` and `Value: ` and matches `P="V"` (a value in braces is a regexp, an empty value finds entries without it); match expressions: `&-` reads as AND NOT, `,` is no longer an alternation, a quoted name alone is not a term, `{regexp}` after `=` is read whole, and the TODO keywords end at a space. Fixture `test/fixtures/emacs-match.json` (52 expressions on a flat tree).
- Original code, from run 0.1.188 (Emacs 30.1; no source read): the agenda Filter has Top headline (org-agenda-filter-by-top-headline: the entries under the top-level heading of the entry, or with the strip argument all the others; the same heading again removes it). A copy of the open buffers kept for a restart holds an entry decrypted in this session as its armored message again (`withoutDecrypted`) and no draft of a `.gpg` file, so a restart has no decrypted text.

### 0.17.63 (contact form and card, capture headings, note buttons, org-modules)
- Original code, from the behavior of the contact form with org-vcard's tree layout (a textarea shown empty, fields the book does not name left out) and from Org's description of file+headline (a statistics cookie after the title does not matter): `app/main.js`, `core/capture.js`, `test/browser/contactform.mjs`, `test/capture.test.js`, `test/browser/headnotes.mjs`.

### 0.17.64 (contact card long fields)
- Original code, from the app's own design (no Emacs counterpart; no source read): the contact card caps a long note at four lines with Show more / Show less, ends a long web address in an ellipsis, copies a plain value on a tap and any value on a long press (`app/main.js`, `app.css`).
- Original code, from the same design: `test/browser/contactlong.mjs` checks the cap, the toggle, the ellipsis and both copies in headless Chrome.

### 0.17.65 (org-tempo templates, font size range, headings, table size and spacing, Android text zoom)
- Original code, from the app's own design (no Emacs counterpart; no source read): headings follow the font size, the size goes down to 6, Table font size and Table row spacing with live samples under the four size and spacing cards (`app/main.js`, `app/ui/config.js`, `app.css`), and `textZoom = 100` in `shells/android/app/src/main/java/org/serita/shell/MainActivity.kt` (the WebSettings property in Android's public documentation) so the phone's font size does not scale the page; `shells/android/SHELL_VERSION` 0.2.3.
- Original code, from the same design: `test/browser/appearancetable.mjs` checks the heading size, the minimum, both table controls and the samples in headless Chrome.
- Original code, from run 0.1.189 (Emacs 30.1, Org 9.7.11; no source read): `core/tempo.js` expands `<s` and the other template keys with TAB (the begin and end lines, the empty line between them, the cursor after `src ` or `export `, the indentation of a list item, no expansion after other text or inside a source block, the `#+include:` file prompt), with `test/tempo.test.js`, the fixture `test/fixtures/emacs-tempo.json` and `test/browser/tempo.mjs`; wired into TAB in `app/main.js`; `examples/babel.org` and the README and manual text.

### 0.17.66 (org-checklist reset of checkboxes)
- Original code, from run 0.1.190 (Emacs 30.1, Org 9.7.11; no source read) and the public Worg org-checklist page (prose only): `resetCheckboxes` in `core/outline-edit.js` (org-reset-checkbox-state-subtree: the entry and its child headings, cookies updated, blocks and plain text left alone, `Not inside a tree`), the palette command in `app/ui/palette.js` and `app/main.js`, and `:RESET_CHECK_BOXES: t` on a repeating entry with org-checklist in org-modules; `test/resetboxes.test.js`, the fixture `test/fixtures/emacs-reset-boxes.json` and `test/browser/resetboxes.mjs`; the README, manual and `examples/outline.org` text.
- Original code: heading rows in `app.css` scale with the font size (`--hh`), checked in `test/browser/appearance.mjs`.

### 0.17.67 (editing every line in the Outline view)
- Original code: wrapped tables in `app.css` fit their data instead of stretching, checked in `test/browser/appearancetable.mjs`.
- Original code: `bodyOf` and `setBody` with a whole-entry mode and `headerOf` and `setHeader` in `core/body.js`; tapping a line in `app/ui/outline-view.js` and the Edit entry and File header editors in `app/main.js`; the Repeat, Warning and Remove rows of the date sheet in `app/main.js` and `app.css`; `test/entrytext.test.js` and `test/browser/planedit.mjs`; the README and `examples/dates.org` text.

### 0.17.112 (what the matrix probes 0.1.257 to 0.1.259 showed, a row for every setting, a view for each tab)

- Written from the answers of conformance 0.1.257 (a matrix of 40 commands in 63 places): `core/outline-edit.js` (M-RET, boxes in mixed lists), `core/lists.js` (C-c - on headings and regions, M-RET below a list), `core/clone.js`, `core/lines.js`, `core/spacekeys.js` (M-z), `core/headmotion.js`, `core/tblcmd.js` (C-#), `core/table.js`, `core/rect.js`, `core/indentline.js`, `core/outline.js` (blocks and results fold), `core/dabbrev.js`, `core/godmode.js`, `app/ui/keys.js`, `app/ui/minibuffer.js`, `app/ui/outline-view.js`, and in `app/main.js` the cursor after a change, narrowed edits, cutting folded text, regions and undo. Documentation: `README.org`, `manual/keys.org`, `core/manuals.js`, `examples/god-mode.org`. Tests: `test/conf257.test.js`, and a change in `test/browser/godmode.mjs`.
- Original test: `test/browser/blocks.mjs` leaves out the holiday of the day it runs on. `test/browser/all.mjs` and `test/browser/typed.mjs` give every part of CI a share of the typed cases.
- Written from the answers of conformance 0.1.258 and 0.1.259 (a matrix of about 150 commands at every kind of place of nine small documents of ours), the Org manual (logging, deadlines, literal examples, internal archiving, the spreadsheet) and Org's published syntax description: `core/orgtree.js` and `core/elements.js` (the elements of a text, M-h, M-up, C-M-t), `core/motionkeys.js`, `core/defun.js`, `core/sexpkeys.js`, `core/wordedit.js`, `core/table.js` and `core/tblcmd.js` (formulas that follow rows and columns), `core/indentline.js` and `core/spacekeys.js` (RET), `core/outline-edit.js`, `core/outline.js`, `core/parse.js` (headings in blocks), `core/headmotion.js`, `core/lists.js`, `core/sort-entries.js`, `core/refile.js`, `core/clone.js`, `core/clock.js`, `core/timestamp.js`, `core/todo-state.js` (the LOGGING property), `core/lisp-mode.js`, `core/babel.js` and `core/export-common.js` (protecting commas), `core/fill.js` and `core/regioncmds.js` (M-q by element), `core/replace.js` (a region), `app/ui/linkcmds.js` and more of `app/main.js`. Statement as above.
- Fixtures: `test/fixtures/matrix-core.json` and `test/fixtures/matrix-app.json`, our own documents and keys with what Emacs 30.1 gave. Original tests: `test/matrix-core.test.js`, `test/conf258.test.js`, `test/browser/matrix.mjs`, and changes in `test/headmotion.test.js`, `test/incremental.test.js`, `test/outline-heading-commands.test.js`, `test/outline.test.js`, `test/parse.test.js`, `test/tblcmd.test.js` and `test/todo-oracle-215.test.js`.
- Original documentation: `README.org`, `ROADMAP.org`, `examples/tables.org` and `examples/logging.org`; `core/manuals.js` is built from them.
- Written from the answers of conformance 0.1.259 (settings, source blocks, undo, repeated keys) and the Org and Emacs manuals: `core/editsettings.js` (what the settings of headings, lists, tables and code decide), `core/drawer.js` (C-c C-x d), `core/occur.js` (M-s o), `core/priority.js`, `core/projection.js` (narrowed columns), `core/properties.js`, `core/sparse.js`, `core/tabkey.js`, `core/links.js`, `core/init.js`, `core/lisp-read.js` and `core/elisp.js` (characters such as `?\)`), `app/ui/babel.js`, `app/ui/palette.js`, and the undo cursor, typed dates and keys in `app/main.js` and `app/ui/session.js`.
- Original code, from Python's published language reference (indentation) and the same answers: `core/pyindent.js`.
- Original code and design, agreed with the maintainer from a mockup: `core/edit-rows.js` (a row for every setting) with `core/setting-lisp.js` and `app/ui/config.js`; the search in Settings, Emacs; Help on a setting with Back (`app/ui/history.js`, `app/ui/info.js`, `index.html`, `app.css`); a view, a cursor and table numbers of each tab's own (`app/ui/session.js`, `app/main.js`). The new modules are in the precache list of `sw.js`.
- Original tests: `test/conf259.test.js`, `test/browser/tabsettings.mjs`, and changes in `test/setting-lisp.test.js`, `test/manual.test.js`, `test/example-runs.js`, `test/browser/agendakeys.mjs`, `test/browser/commands.mjs`, `test/browser/editing-keys.mjs`, `test/browser/sheets.mjs` and `test/browser/views.mjs`.
- Original documentation and examples: `README.org`, `manual/keys.org`, `manual/variables.org`, `examples/clocking.org`, `examples/config.org`, `examples/diary.org`, `examples/editing.org` and `examples/tables.org`; `core/manuals.js` is built from the manual; `PROVENANCE.md`.
- Written from the remaining answers of conformance 0.1.259 (agenda, capture, refile, column view) and the Org manual (Using column view, Template elements, Agenda dispatcher): `core/capture.js` (targets here, clock, id and function), `core/agenda.js`, `core/agenda-rules.js`, `core/agenda-keys.js`, `core/refile.js`, `core/columnview.js`, `core/outline-edit.js` (cookies after a capture), `app/ui/keys.js` (custom commands after C-c a) and more of `app/main.js`. The agenda menu, the refile sheet and the sheet of a column are designs agreed with the maintainer from a mockup. A web search for the manual's page on 2026-12-25 also listed a page of Org source, org-colview.el, with a few of its lines in the result; it was not opened and nothing was taken from it.
- Fixture: `test/fixtures/capture-259.json`, our own documents and templates with what Emacs 30.1 gave. Original tests: `test/capture-259.test.js`, `test/browser/emacsviews.mjs`, and a change in `test/capture.test.js`.
- Original documentation and examples, besides the files above: `ROADMAP.org`, `examples/capture.org`, `examples/column-view.org` and `examples/weekly-review.org`.
- `core/blocks.js` and `app.css`: the line between the blocks of an agenda. Release: `package.json`, `app/version.js`, `sw.js`, `CHANGELOG.org`.

### 0.17.111 (what conformance 0.1.251 to 0.1.256 showed, searches, counts, the moon and its eclipses)

- Written from the answers of conformance 0.1.251, the Emacs manual's chapters on macros, registers, undo, arguments and recursive edits, and the Org manual's section on sparse trees: `app/main.js`, `app/ui/minibuffer.js`, `app/ui/fieldkeys.js`, `app/ui/keys.js`, `app/ui/palette.js`, `core/outline.js`, `core/sparse.js`, `core/outline-edit.js`, `core/spacekeys.js`, `core/motion.js`, `core/edmacro.js` and `core/init.js`. The questions and help lines of step-editing and C-x q are our own words, but for the prompt of C-x q. Statement as above.
- Fixture: `test/fixtures/typed-251.json`, 201 of our own questions with what a terminal Emacs 30.1 gave.
- Original tests: `test/browser/typed.mjs`, `test/browser/macrosteps.mjs`, `test/fieldkeys.test.js`, and changes in `test/sparse.test.js`, `test/outline-edit.test.js`, `test/example-runs.js`, `test/browser/kmacro.mjs`, `test/browser/rectkeys.mjs` and `test/browser/editing-keys.mjs`.
- Original documentation: `README.org`, `ROADMAP.org`, `manual/keys.org`, `manual/variables.org`, `examples/editing.org`, `examples/god-mode.org`, `examples/dates.org`, `examples/config.org`; `core/manuals.js` is built from them.
- Written from the answers of conformance 0.1.252, the Org manual (agenda commands, exports, sparse trees) and the public MathJax documentation (options of the TeX input and of the output): `core/export-common.js`, `core/export-html.js`, `core/export-latex.js`, `core/export-ascii.js`, `core/export-vars.js`, `core/export-lisp.js`, `core/export-rows.js` and more of `app/main.js`. The formula scripts of a page, the regexps of the image rules and the labels are our own; the option names and their values are those of the settings. Statement as above.
- Fixtures: `test/fixtures/export-252.json` and `test/fixtures/typed-252.json`, our own questions with what Emacs 30.1 gave.
- Original tests: `test/export-252.test.js`, and changes in `test/export-lisp.test.js`, `test/calendars66.test.js`, `test/browser/typed.mjs`, `test/browser/bulkmore.mjs`, `test/browser/bulkstate.mjs`, `test/browser/commands.mjs` and `test/browser/exportvars.mjs`.
- Original documentation, besides the files above: `examples/export.org` and `examples/weekly-review.org`.
- Original code and design, agreed with the maintainer from a mockup: the pad's key that follows the cursor (`app/ui/godmode.js`, `app/ui/godcontrol.js`, `lineAction` and `godPlace` in `app/main.js`), with `test/browser/godplace.mjs`, a change in `test/browser/godtable.mjs`, and text in `README.org`, `ROADMAP.org` and `examples/god-mode.org`.
- Written from the answers of conformance 0.1.253: `core/sparse.js` (narrowed files, archived subtrees, the drawer at the top of a file) and more of `app/main.js` (the cursor after a sparse tree, folds in M-%, the cursor after a search, C-u with the bulk actions). Fixture: `test/fixtures/typed-253.json`, our own questions with what a terminal Emacs 30.1 gave. Tests: changes in `test/browser/typed.mjs` and `test/browser/bulkmore.mjs`. Documentation: `README.org`, `SPEC.md`, `ROADMAP.org`, `manual/keys.org`.
- Written from the Emacs manual's sections on incremental search (Basic Isearch, Isearch Yank, Special Isearch, Not Exiting Isearch) and conformance 0.1.251 (sf-01): the keys of a search in `app/main.js`, `app/ui/find.js`, `app/ui/fieldkeys.js` and `app/ui/minibuffer.js`, with `test/browser/searchkeys.mjs`. A web search for those sections on 2026-12-24 also listed two pages of old Emacs source, with a few lines of each in the list of results (two option names and part of a list of keys). The pages were not opened and nothing was taken from those lines.
- Original code, from the Emacs manual's section on numeric arguments: C-f, C-b, C-n, C-p, the arrows and typed characters with a count in `app/main.js`, C-a and C-e with one from the Emacs Lisp manual's text on moving by lines, and C-v and M-v from the answers of conformance 0.1.251 (sc-*), with `test/browser/motioncount.mjs`.
- Written from the answers of conformance 0.1.254 (and 0.1.256, mc-*): M-<, M->, RET, C-o, M-a and M-e with a number, and tags that stay lined up while a heading is typed (`app/main.js`, `core/motionkeys.js`, `core/wordedit.js`), the width of tags (`core/outline-edit.js`), M-; in source blocks (`core/lisp-mode.js`), a bare `:nil` in an OPTIONS line (`core/export-common.js`), and an agenda that sorts nothing (`core/agenda-sort.js`, `core/init.js`). `core/width.js` holds the width table that was in `core/export-ascii.js`. C-x h and C-x C-x in a prompt (`app/ui/fieldkeys.js`). Fixture: `test/fixtures/typed-254.json`, our own questions with what a terminal Emacs 30.1 gave. Tests: `test/conf254.test.js` and `test/browser/headtags.mjs`, and changes in `test/browser/typed.mjs`.
- Written from the answers of conformance 0.1.256 and the Emacs manual's sections on incremental search: the steps of a search, its counts, whole words and symbols, line breaks, M-e, and C-s RET in `app/main.js`, `app/ui/fieldkeys.js` and `app/ui/minibuffer.js`; RET between blanks in `core/plaintext.js`; C-t with 0 in `core/wordedit.js`. `core/lineedge.js` (org-special-ctrl-a/e) follows the Org manual and two answers. Fixture: `test/fixtures/typed-256.json`, our own questions with what a terminal Emacs 30.1 gave. Tests: `test/conf256.test.js`, and changes in `sw.js`, `test/sw-examples.test.js`, `test/browser/searchkeys.mjs` and `test/browser/typed.mjs`.
- Release: `package.json`, `app/version.js`, `CHANGELOG.org`, `PROVENANCE.md`; examples of our own in `examples/diary.org` and `examples/search-replace.org`.
- diary-lunar-phases in `core/diary.js` and `core/moon.js`: original code, from the Emacs manual's list of diary sexps.
- Eclipses in `core/moon.js`: original code from chapter 54 of Jean Meeus, Astronomical Algorithms. The tests compare it with NASA's lists of eclipses (eclipse.gsfc.nasa.gov), dates only.
- The clean-room text of `SPEC.md` and `CONTRIBUTING.md` says how the work is done, as the maintainer decided on 2026-12-24.

### 0.17.110 (tables made from public sources, captions in the document's language, registers)

- Written anew: `core/entities.js`. It replaces a table printed by the oracle, and `core/entities-ascii.js`, which is deleted. Sources: the entity names of the W3C HTML 4 recommendation, the character names of the Unicode standard, the command names of LaTeX, amssymb and textcomp, the commands of the Texinfo manual, and the umlaut rules of ICAO 9303. The plain-text forms are our own choice. The entity names that Org adds to those of HTML 4 are file syntax.
- Written anew: `core/dictionary.js`, our own translations. It replaces a table printed by the oracle.
- Our own translations and the language names of ISO 639: the headings of `core/clocktable.js` and the PDF languages of `core/export-latex.js`. The ones before were the same as Org's.
- Original code: `core/export-ascii.js` reads the new table; `core/export-html.js` writes captions in the language of the document; the precache list in `sw.js`.
- Original tests: `test/entities.test.js`, `test/dictionary.test.js`, `test/our-tables.mjs`, and changes in `test/export-ascii.test.js`, `test/export-oracle-220.test.js`, `test/export-vars.test.js`, `test/export-vars-245.test.js`, `test/export-x9.test.js`, `test/export-x10.test.js`, `test/orgmarkup-cells.test.js` and `test/table-transfer.test.js`.
- Answers with the wording of the old tables are removed from `test/fixtures/emacs-export-ascii.json`, `test/fixtures/emacs-export-220.json`, `test/fixtures/emacs-export-x9.json`, `test/fixtures/emacs-export-x10.json`, `test/fixtures/export-vars-245.json` and `test/fixtures/clocktable-oracle.json`. The helper functions in `test/fixtures/agenda-skip-250.json` are written anew; the answers did not change.
- Original documentation: one line of `manual/keys.org`, from which `core/manuals.js` is built; `PROVENANCE.md`.
- Original code, from the Emacs manual's description of registers and markers: `core/textchange.js`, its use in `core/elisp.js` and `app/main.js`, with tests in `test/textchange.test.js` and `test/browser/rectkeys.mjs`.
- The heading names in the sample init files and in the capture answers are generic: `test/fixtures/init/templates.el`, `test/fixtures/user-templates.el`, `test/extra-menu.test.js` and `test/browser/commands.mjs`, with the files named next.
- The version in `package.json`, `sw.js` and `app/version.js`; `CHANGELOG.org`.
- The place in tests, documents and examples is New York, NY: `SPEC.md`, `core/solar.js` (comments), `test/fixtures/init/globals.el`, `test/fixtures/emacs-capture-templates.json`, `test/calendars66.test.js`, `test/browser/sun.mjs`, `test/browser/weather.mjs` and `test/babel.test.js`. The times in `test/fixtures/emacs-sunrise.json`, `test/fixtures/emacs-sunrise-month.json`, the candle lighting of `test/fixtures/emacs-calendars66.json` and `test/sunrise.test.js` are from PyEphem 4.2.1, in the forms Emacs 30.1 gives; the same method came within a minute of the 13 days recorded from Emacs before.
- Original documentation and examples: `README.org`, `manual/variables.org`, `examples/editing.org`, `examples/export.org`, `examples/babel.org`, `examples/attachments.org`, `examples/config.org`, `examples/diary.org` and `examples/god-mode.org`, with their tests in `test/example-runs.js`, `test/examples.test.js`, `test/examples-results.test.js` and `test/browser/editing-keys.mjs`, which types the keys the examples name.
- Compared by script with the texts of the Org manual and twenty chapters of the Emacs, Info, Remember and Emacs Lisp manuals (documentation only; no source was read): in the README, the manual, the examples and the code, the runs of eight words in common are names of settings and short code.

### 0.17.109 (org-map-entries over other files, an error for a skip function that stays in place, a tool that pushes a release, clean-room corrections)

- Original code, from the Org manual's description of `org-map-entries` and the answers of the Emacs 30.1 oracle (conformance 0.1.250): `core/lisp-files.js`, and its use in `core/lisp-org.js`, `core/elisp.js`, `core/agenda.js`, `core/agenda-skip.js`, `core/alerts.js`, `core/babel.js`, `core/capture.js`, `core/export-lisp.js`, `core/sortfn.js`, `app/ui/babel.js` and `app/main.js`; the precache entry in `sw.js`.
- Original tests: `test/browser/mapentries.mjs`, and changes in `test/lisp-org.test.js`, `test/agenda-skip.test.js`, `test/babel.test.js` and `test/examples.test.js`.
- Original documentation and examples: `README.org`, `ROADMAP.org`, `manual/babel.org`, `examples/babel.org` and `examples/capture.org`; `core/manuals.js` is built from the manual; `PROVENANCE.md`.
- Original code: `tools/push-release.mjs`, with its tests in `test/tools.test.js` and its description in `CONTRIBUTING.md`.
- The version in `package.json`, `sw.js` and `app/version.js`; `CHANGELOG.org`.
- Clean-room corrections:
  - `test/fixtures/org-vcard-probe.txt`: the documentation strings and argument lists of three org-vcard commands, which a probe had printed above its answers, are removed. They were in this file only; no test used them.
  - `test/fixtures/emacs-export-html.json`: Org's default style sheet, which Emacs writes into a full page, is removed from the two answers that had it. No test used it.
  - `core/export-html.js`: the style sheet of an exported page is written anew, to give the look it had. Fourteen one-line rules of the one before were the same as rules of Org's default style sheet.
  - `tools/denylist-check.mjs` and `tools/denylist.txt`: the check reads text, Org and Lisp files as well, in examples and manual too, and knows documentation strings and that style sheet.

### 0.17.107 (Skip functions, org-map-entries, attachments in exports)

- Original code, from the Org and Emacs manuals and the answers of the Emacs 30.1 oracle (conformance 0.1.248 and 0.1.250): `core/agenda-skip.js`, `core/lisp-org.js`, and their use in `core/agenda.js`, `core/agenda-rules.js`, `core/agenda-rows.js`, `core/blocks.js`, `core/elisp.js` and `app/main.js`; `string=` with symbols in `core/lisp-lib.js`; the folder of an exported attachment in `core/attach.js` and `app/ui/attach.js`.
- Original tests: `test/agenda-skip.test.js`, `test/lisp-org.test.js` and `test/attach-export.test.js`, with answers recorded from the Emacs 30.1 oracle in `test/fixtures/agenda-skip-250.json`, `test/fixtures/lisp-org-248.json` and `test/fixtures/attach-export-248.json`; `test/browser/skipfunction.mjs`; changes in `test/browser/attach.mjs`, `test/export-lisp.test.js` and `test/round223-oracle.test.js`.
- The version in `package.json`, `sw.js` and `app/version.js`, and the precache entries in `sw.js`; `CHANGELOG.org` and `PROVENANCE.md`.
- Original documentation and examples: `README.org`, `ROADMAP.org`, `manual/babel.org`, `manual/variables.org`, `examples/attachments.org`, `examples/babel.org`, `examples/config.org`, `examples/export.org` and `examples/weekly-review.org`; `core/manuals.js` is built from the manual.

### 0.17.106 (Lisp functions in exports, export snippets, planning in inline tasks, one font for the browser tests)

- Original code, from the Org manual's description of the export functions, filters and hooks and the answers of the Emacs 30.1 oracle (conformance 0.1.247): `core/export-lisp.js`, its use in `core/export-common.js`, `core/export-html.js`, `core/export-latex.js`, `core/export-ascii.js`, `core/export-vars.js`, `core/export-rows.js`, `core/links.js`, `core/init.js` and `app/main.js`; export snippets, the planning line of an inline task and its priority in the same exporters.
- Original code, from the Emacs Lisp manual: `replace-match` following the case, `substring-no-properties` and `plist-get` in `core/elisp.js` and `core/lisp-lib.js`.
- Original tests: `test/export-lisp.test.js`, with answers recorded from the Emacs 30.1 oracle in `test/fixtures/export-lisp-247.json`; `test/export-parts.test.js`, with answers in `test/fixtures/export-parts-247.json`; `test/browser/exportlisp.mjs`; `test/browser/fonts.conf`; changes to `test/browser/harness.mjs`, `test/browser/changedbar.mjs`, `test/browser/exportvars.mjs`, `test/browser/sun.mjs` and `test/browser/window.mjs`.
- The version in `package.json`, `sw.js` and `app/version.js`, and the precache entry in `sw.js`; `CHANGELOG.org` and `PROVENANCE.md`.
- Original documentation and examples: `README.org`, `ROADMAP.org`, `manual/variables.org`, `examples/config.org` and `examples/export.org`; `core/manuals.js` is built from the manual.

### 0.17.105 (Agenda keys, source block keys, inline tasks, keyboard focus, browser tests on GitHub)

- Original code, from the descriptions in the Org and Emacs manuals: `core/agenda-extra.js`, `core/agenda-keys.js`, `core/agenda-rules.js`, `core/agenda-rows.js`, `core/agenda.js`, `core/speedkeys.js`, the source block commands in `core/babel.js` and `app/ui/babel.js`, their use in `app/main.js`, `app/ui/keys.js` and `app/ui/palette.js`; the order of a date in diary sexps in `core/diary.js` and `core/export-ics.js`; the precache entries in `sw.js`.
- Original code, from Jean Meeus, Astronomical Algorithms, chapter 49: `core/moon.js`, with the terms shared from `core/astro.js`; checked against the published times of the US Naval Observatory.
- Original code, from the answers of the Emacs 30.1 oracle (conformance 0.1.245): inline tasks in `core/export-common.js`, `core/export-html.js`, `core/export-latex.js`, `core/export-ascii.js`, `core/export-vars.js` and `core/export-rows.js`.
- Original code, from the project's own design: the focus of a sheet in `app/main.js` and `app.css`; `tools/contrast.mjs`, from the formula of WCAG 2.1.
- Original tests: `test/agenda-extra.test.js`, `test/contrast.test.js`, `test/ci.test.js`, `test/export-inlinetask.test.js` with `test/fixtures/inlinetask-245.json`, `test/browser/a11y.mjs`, `test/browser/agendaextra.mjs` and `test/browser/all.mjs`; changes to `test/browser/agendakeys.mjs`, `test/browser/archives.mjs`, `test/browser/restricted.mjs`, `test/browser/crawl.mjs`, `test/browser/exportvars.mjs`, `test/browser/godhead.mjs`, `test/browser/info.mjs` and `test/browser/setupfile.mjs`; the workflow `.github/workflows/ci.yml`.
- The version in `package.json`, `sw.js` and `app/version.js`; `CHANGELOG.org` and `PROVENANCE.md`.
- Original documentation and examples: `README.org`, `ROADMAP.org`, `manual/keys.org`, `manual/variables.org`, `examples/config.org`, `examples/weekly-review.org`, `examples/babel.org` and `examples/export.org`; `core/manuals.js` is built from the manual.

### 0.17.104 (Agenda settings, log mode, clock report, agenda keys, speed keys, properties, export settings)

- Original code, from the answers of the Emacs 30.1 oracle (conformance 0.1.244) and the Org manual's descriptions: `core/agenda-rules.js`, `core/agenda-log.js`, `core/agenda-keys.js`, the clock report in `core/clocktable.js`, `core/property-get.js` and `core/speedkeys.js`, and their use in `core/agenda.js`, `core/blocks.js`, `core/prefix.js`, `core/properties.js`, `core/sparse.js`, `core/columnview.js`, `core/elisp.js`, `core/init.js`, `app/main.js` and `app/ui/config.js`; the precache entries in `sw.js`.
- Original code, from the project's own design: the button rows of the Agenda and Calendar, the current row and the clock report rows in `app/main.js` and `app.css`; the settings rows in `core/agenda-rows.js` and `core/setting-lisp.js`; selective attachment inheritance in `core/attach.js`.
- Original tests: `test/agenda-rules.test.js`, `test/properties-get.test.js`, `test/agenda-keys.test.js`, `test/speedkeys.test.js`, `test/browser/agendakeys.mjs`, `test/browser/agendarules.mjs` and `test/browser/speedkeys.mjs`, with answers recorded from the Emacs 30.1 oracle in `test/fixtures/agenda-rules-244.json`, `test/fixtures/properties-244.json` and `test/fixtures/speedkeys-244.json`; `test/fixtures/clock-report-244.json`; changes to `test/agenda.test.js`, `test/agenda-dates.test.js`, `test/setting-lisp.test.js`, `test/attach.test.js` and `test/browser/commands.mjs`.
- Original documentation and examples: `README.org`, `ROADMAP.org`, `manual/variables.org`, `examples/config.org`; `core/manuals.js` is built from the manual.
- Original code, from the answers of the Emacs 30.1 oracle (conformance 0.1.220 and 0.1.245 for exports, 0.1.244 for the agenda) and the Org manual's descriptions: `core/export-vars.js`, and its use in `core/export-common.js`, `core/export-html.js`, `core/export-latex.js` and `core/export-ascii.js`; the agenda settings of a block in `core/blocks.js`, `core/agenda-sort.js` and `core/timegrid.js`. The settings rows in `core/export-rows.js` are from the project's own design.
- Original tests: `test/export-vars.test.js`, `test/export-vars-245.test.js`, with answers recorded from the Emacs 30.1 oracle in `test/fixtures/export-vars-220.json` and `test/fixtures/export-vars-245.json`; `test/blocks-settings.test.js`; `test/browser/exportvars.mjs`; changes to `test/round223-oracle.test.js` and `test/browser/blocks.mjs`.
- Original documentation and examples: `manual/keys.org`, `examples/export.org`, `examples/outline.org` and `examples/weekly-review.org`.
- Original code, from the answers of the Emacs 30.1 oracle (conformance 0.1.246) and the Org manual's descriptions: the times written in headings, ranges, delays, COMMENT trees, effort limit, sublevels and blocked entries in `core/agenda.js`, `core/agenda-rules.js` and `core/dependencies.js`; the files, log mode and clock report of a command in `core/blocks.js` and `app/main.js`; the clock lines and timestamps in `core/export-common.js`, `core/export-html.js`, `core/export-latex.js` and `core/export-ascii.js`. The dimmed row in `app.css` is from the project's own design.
- Original tests: `test/agenda-246.test.js`, with answers recorded from the Emacs 30.1 oracle in `test/fixtures/agenda-246.json` and `test/fixtures/export-vars-246.json`; changes to `test/blocks-settings.test.js`, `test/round223-oracle.test.js`, `test/export-vars-245.test.js`, `test/browser/blocks.mjs` and `test/browser/exportvars.mjs`.
- The version in `package.json`, `sw.js` and `app/version.js`; `CHANGELOG.org` and `PROVENANCE.md`; a wait in `test/browser/app.mjs`.
- Original artwork: the undo, redo, narrow and widen icons in `app/main.js`, drawn for Serita from the project's own mockup; `test/browser/narrowtoggle.mjs` follows them.

### 0.17.103 (Setup files, Emacs defaults for long lines, aligned tables, readable README)

- Original code, from the project's own design and the Org manual's description of `#+STARTUP: align` and `org-startup-align-all-tables`: `startupAlign` and `alignAll` in `core/table.js`; the opening of a file in `app/ui/session.js`; the wrapping defaults and the Align tables setting in `app/main.js`; `truncate-lines` as a file variable in `core/filevars.js`; `app/ui/config.js`, `core/init.js` and `core/setting-lisp.js`; `core/manuals.js`, generated by `tools/build-manual.mjs`. The default of `org-table-widget-wrap-columns` is the one in that package's option table; its source was not read.
- Original code, from the answers of the Emacs 30.1 oracle (conformance 0.1.243): `core/setupfile.js`, and its use in `core/agenda.js`, `core/babel.js`, `core/clocktable.js`, `core/columns.js`, `core/columnview.js`, `core/images.js`, `core/outline.js`, `core/refile.js`, `core/table.js`, `core/taggroups.js`, `core/tblfm.js`, `app/ui/linkcmds.js`, `app/ui/session.js` and `app/main.js`; the precache entry in `sw.js` and the version in `app/version.js`.
- Original tests: `test/setupfile.test.js`, with recorded answers in `test/fixtures/setupfile-243.json`; `test/browser/setupfile.mjs`; `test/startup-align.test.js`, reading answers recorded from the Emacs 30.1 oracle (conformance 0.1.242) in `test/fixtures/table-align-242.json`; `test/browser/wrapdefault.mjs`; starting states in `test/browser/layers.mjs`, `test/browser/motion.mjs`, `test/browser/tools.mjs` and `test/browser/views.mjs`.
- Original documentation and examples: `README.org`, `SPEC.md`, `ROADMAP.org`, `manual/variables.org`, `examples/clocking.org`, `examples/config.org`, `examples/dates.org`, `examples/diary.org`, `examples/export.org`, `examples/god-mode.org`, `examples/outline.org`, `examples/search-replace.org`, `examples/tables.org`, `examples/weekly-review.org`.

### 0.17.102 (Save as while a listing arrives, one height for check box rows)

- Original code, from the project's own design: the in-place listing of Open and Save as and the check box rows in `app/main.js`; the styles in `app.css`; the version in `sw.js` and `app/version.js`.
- Original tests: additions to `test/browser/filecache.mjs` and `test/browser/syncing.mjs`; changes to `test/browser/app.mjs` and `test/browser/crawl.mjs`; the GitHub stand-in of `test/browser/vcdiff.mjs`.

### 0.17.101 (Interface audit, day-change syncing, titled Agenda and Calendar)

- Original code, from the project's own design: the sheet-chain close, the title line of the Agenda and Calendar, the dimmed buttons and the day-change sync in `app/main.js`; the styles in `app.css`; the precache entry in `sw.js`; the version in `app/version.js`; `core/manuals.js`, generated by `tools/build-manual.mjs`.
- Original tests: `test/browser/crawl.mjs`; additions to `test/browser/sheet-consistency.mjs` and `test/browser/syncing.mjs`; fixes in `test/browser/app.mjs`, `test/browser/bulkmore.mjs`, `test/browser/bulkstate.mjs`, `test/browser/commands.mjs`, `test/browser/contacts.mjs`, `test/browser/filecache.mjs`, `test/browser/godfold.mjs`, `test/browser/headnotes.mjs`, `test/browser/help.mjs`, `test/browser/incoming.mjs`, `test/browser/info.mjs`, `test/browser/menuhelp.mjs`, `test/browser/planedit.mjs`, `test/browser/sun.mjs`, `test/browser/swipe.mjs`, `test/browser/update.mjs`; the GitHub stand-in of `test/browser/vcdiff.mjs`.
- Original documentation and examples: `README.org`, `examples/config.org`, `ROADMAP.org`.

### 0.17.100 (Fold position, Narrow button, heading mark, Merge)

- Original code, from the project's own design: `core/linemap.js`; `differences`, `defaultPick` and `compose` in `app/storage/conflict.js`; the mark in `app/ui/godtargets.js` and `app/ui/godcontrol.js`; `holdScroll`, `toggleNarrow`, `mergeSheet`, `mergeFromBar` and the change bar in `app/main.js`; `app/ui/session.js`; the styles in `app.css`; the precache entry in `sw.js`.
- Original tests: `test/linemap.test.js`; additions to `test/conflict.test.js`; `test/browser/foldhold.mjs`, `test/browser/godmark.mjs`, `test/browser/narrowtoggle.mjs`; changes to `test/browser/changedbar.mjs`, `test/browser/app.mjs`, `test/browser/tools.mjs` and `test/session.test.js`.
- Original documentation and examples: `README.org`, `examples/outline.org`, `examples/links.org`.

### 0.17.99 (God-mode selection kept for the Commands list)

- Original code, from the project's own design: `holdGod`, `godHeld` and their use in `builtinMenu`, `commandPalette` and `runCommandNow` in `app/main.js`.
- Original tests: `test/browser/godheld.mjs`; `test/browser/commands.mjs` no longer counts Diary holiday rows in the empty-agenda check.

### 0.17.98 (Repeating appointment notifications)

- Original code, from the project's own design and the public documentation of `appt-display-interval`: `apptTimes` and `displayInterval` in `core/alerts.js`, `refreshAppts` in `app/main.js`.
- Original tests: `test/browser/apptrepeat.mjs`; additions to `test/alerts.test.js`; the alphabetical-order check in `test/browser/alerts.mjs`.

### 0.17.97 (LaTeX packages, Repeat interval)

- Original code, from the project's own design and the public documentation of `org-latex-packages-alist`, `with-eval-after-load` and `appt-display-interval`: `core/export-latex.js`, `core/init.js`, `core/elisp.js`, `core/alerts.js`, `core/setting-lisp.js`, `app/ui/config.js`, `app/main.js`.
- Original tests: `test/latex-packages.test.js`, `test/browser/latexpackages.mjs`, `test/browser/alertinterval.mjs`; additions to `test/alerts.test.js`.
- Original documentation and examples: `manual/variables.org`, `examples/config.org`, `examples/alerts.org`, `examples/export.org`, `README.org`.

### 0.17.96 (Print head example)

- Original documentation and examples: the printing section of `examples/export.org`, `examples/print-head.html` (CC0, written for this project) and the Export paragraph of `README.org`.

### 0.17.95 (God-mode keys, Sample documents list, README)

- Original code, from the project's own design: the C-g key and its outline blocks in `app/ui/godmode.js` and `app.css`, the row motion keys in `app/ui/godtargets.js` and `app/main.js`, the Sample documents order and the Debug sheet in `app/main.js`.
- Original tests: `test/browser/godquit.mjs`, `test/browser/godbuffer.mjs`, `test/browser/godmotion.mjs`; changes to `test/browser/sample-guide.mjs`, `test/browser/godmode.mjs`, `test/browser/menuhelp.mjs`, `test/browser/commands.mjs` and `test/browser/info.mjs`.
- Original documentation and examples: `README.org`, the printing section of `examples/export.org` and `examples/print-head.html` (CC0, written for this project).

### 0.17.94 (Sheet consistency, print style, iCalendar bodies)

- Original code: the sheet title, Import and Cancel order in `app/main.js`, the print style in `core/export-html.js`, and the body, footnote, link and comment handling in `core/export-ics.js`, `core/export-ascii.js` and `core/export-common.js`.
- Original tests: `test/browser/sheet-consistency.mjs`, `test/oracle-238.test.js`; `test/fixtures/emacs-export-ics.json` carries updated oracle answers.

### 0.17.93 (Emacs matches from rounds 238 to 240, complete examples)

- Original code, from the project's own design and from oracle answers only: `core/refile.js`, `core/capture.js`, `core/solar.js`, `core/table.js`, `core/export-common.js`, `core/export-ascii.js`, `core/export-ics.js`, `core/export-html.js`, `core/export-latex.js`, `core/export-slides.js` and the sample picture reader in `app/main.js`.
- Original tests: `test/oracle-238.test.js`, `test/sw-examples.test.js`, `test/browser/sample-image.mjs`, `test/browser/sample-guide.mjs`, and the C-c C-c checks in `test/browser/commands.mjs`; `test/fixtures/emacs-export-ics.json` carries updated oracle answers.
- Original example files: `examples/diagrams/overview.png`, `examples/data/meeting-notes/agenda.pdf` and `examples/data/meeting-notes/whiteboard.jpg` (drawn and written for this project), with changes to `examples/attachments.org`, `examples/links.org` and `examples/capture.org`.

### 0.17.92 (Guide sample file list)

- Original code: the file list in `sw.js`.
- Original tests: `test/sw-examples.test.js`.

### 0.17.91 (Guide sample, Emacs matches from rounds 236 and 237)

- Original code, from the project's own design and from oracle answers only: the sample list and include reader in `app/main.js`, `core/clocktable.js`, `core/export-ics.js`, `core/table.js`, `core/holidays.js`, `core/solar.js`.
- Original tests: `test/oracle-236.test.js`, `test/browser/sample-guide.mjs`, and the column view runner in `test/example-runs.js`.
- Original documentation: `examples/column-view.org`.

### 0.17.90 (Main Menu, Debug, check boxes)

- Original code, from the project's own design: the Main Menu title and the button row with Cancel in `app/main.js`, the Debug name, the check box rows of Recents and Cache, and the check box styles in `app.css`.
- Original tests: changes to `test/browser/menuhelp.mjs`, `test/browser/filecache.mjs`, `test/browser/info.mjs`, `test/browser/commands.mjs`, `test/browser/export.mjs` and `test/browser/layercheck.mjs`.
- Original documentation: `README.org`.

### 0.17.89 (examples that show their results, Recents and Cache)

- Original tests, from the project's own design: `test/example-runs.js` (what Serita writes for the Before text of each example section) and `test/examples-results.test.js` (each After text, the contents links and the guide), and the change to `test/examples.test.js`.
- Original documentation, written from the project's own code and README (no Emacs or Org source read; the files' After texts are Serita's output): `examples/contents.org` (contents with links), `examples/guide.org` (every example by `#+INCLUDE`), `examples/todo-states.org`, `examples/cookies.org`, `examples/clock-tables.org`, `examples/column-view.org`, `examples/match-queries.org`, `examples/capture-datetree.org`, `examples/icalendar.org`, `examples/archiving.org`, `examples/editing.org`, `examples/vcards.org`, `examples/holidays.org` and `examples/plots.org`, and the introductions added to `examples/refile-archive.org`, `examples/habits.org`, `examples/agenda-birthdays.org` and `examples/search-replace.org`. The structure of the examples (a plain rule, a Try it line, Before and After) follows the example set the project owner supplied as a level-setting reference; none of its text is reused.
- Original code: the sample list in `app/main.js` and the cached list in `sw.js` name the new examples.
- Original code and test: the Help and Debugging buttons of the Menu in `app/main.js` (an extra button row in the choice sheet, a Back label for Debugging, and Help opening `README.org` read-only), `README.org` in the cached list in `sw.js`, and `test/browser/menuhelp.mjs`.
- Original code, from the project's own design: the saved-copy list and forget in `app/storage/cached.js`, the Recents and Cache panels of the File sheet in `app/main.js`, and the `.warn` style in `app.css`; the new-archive-file mode line in `core/refile.js`, from conformance round 0.1.237 (data only).
- Original tests: `test/browser/filecache.mjs`, the saved and forget test in `test/cached.test.js`, and changes to `test/refile.test.js` and `test/subtree-oracle-215.test.js`.
- Original documentation: the Recents and Cache entries in `README.org`.

### 0.17.88 (large GitHub files read through the blob endpoint)

- Original code, from the project's own design: the large-file read and the size check in `app/storage/github.js`.
- Original tests: changes to `test/github.test.js` and the `git/blobs` endpoint and `blobShort` option of `test/fake-github.js`.

### 0.17.87 (GitHub debug log)

- Original code, from the project's own design: the `log` option of `app/storage/github.js`, `app/storage/cached.js` and `app/ui/providers.js`, and the GitHub kind of the debug log in `app/main.js`.
- Original tests: changes to `test/github.test.js` and `test/browser/commands.mjs`.
- Original documentation: `README.org`.

### 0.17.86 (Settings rows that keep their values)

- Original code, from the project's own design: the list of settings the app keeps in `app/ui/config.js`.
- Original tests: changes to `test/setting-lisp.test.js` and `test/browser/alerts.mjs`.
- Original documentation: `examples/config.org`.

### 0.17.85 (alerts, Outline heading commands and GitHub edge cases)

- Original code, from the answers of the Emacs 30.1 oracle (conformance rounds 233 to 235; answers only, no Emacs or Org source read): `core/alerts.js` (the timer, appointment and Effort alerts and their hooks), the hook, `beep` and `notifications-notify` functions in `core/elisp.js`, the alert forms the init file passes on in `core/init.js`, and the Alerts rows in `core/setting-lisp.js`.
- Original code, from the project's own design and the public GitHub REST documentation (repository contents, git references and git trees): the large-file read, the empty repository and the slash branch names in `app/storage/github.js`.
- Original code, from the project's own design: the alerts runtime, the Alerts rows and the heading-command routing in the Outline view in `app/main.js`, and `sw.js` (the asset list and version).
- Original tests: `test/alerts.test.js`, `test/outline-heading-commands.test.js`, `test/browser/alerts.mjs`, `test/browser/godheadings.mjs`; changes to `test/examples.test.js`, `test/github.test.js`, `test/fake-github.js` and `test/browser/commands.mjs`.
- Original documentation and example: `examples/alerts.org`, `README.org`, `manual/variables.org`, `ROADMAP.org`.

### 0.17.84 (timer alarm in the Android app)

- Original code, from the project's own design and the public Android documentation of `AlarmManager`, `NotificationChannel` and the `USE_EXACT_ALARM` permission: the timer alarm in `app/main.js`, the `alarm` field in `app/interface/native.js` and `app/interface/contract.js`, and the Timer channel and permissions in `shells/android/app/src/main/java/org/serita/shell/Notifier.kt`, `Bridge.kt` and `AndroidManifest.xml`.
- Original tests: changes to `test/native-mock.js` and `test/native.contract.test.js`.
- Original documentation: `README.org`, `manual/keys.org` and `shells/android/README.md`.

### 0.17.83 (revision picker for vc-diff)

- Original code, from the project's own design and the mockups the user approved: the revision sheets of `vc-diff` in `app/main.js`, `commits` pages and dates and `changes` in `app/storage/github.js` and `app/storage/cached.js`, `revisionTime` in `core/gitdiff.js`, the keyboard that stays up in `app/ui/godcontrol.js`, and the picker and one-line prompt styles in `app.css`.
- Original tests: changes to `test/github.test.js`, `test/gitdiff.test.js`, `test/fake-github.js`, `test/browser/vcdiff.mjs`, `test/browser/diffbuffer.mjs` and `test/browser/godmode.mjs`.
- Original documentation: `README.org`, `manual/keys.org` and `examples/search-replace.org`.

### 0.17.82 (vc-diff, skip functions and stuck projects)

- Original code, from the answers of the Emacs 30.1 oracle (conformance rounds 229 to 232; answers only, no Emacs or Org source read) and real `git` output: `core/gitdiff.js` (the git diff format, blob ids and run sliding), `core/udiff.js` (the optional settle step), `core/agenda.js` (`skipFunction`, `stuckView`, the skip hook of every view), `core/blocks.js` (`org-agenda-skip-function` and the stuck block), `core/init.js` (`org-stuck-projects`).
- Original code, from the project's own design and the mockups the user approved: the `vc-diff` and `diff-buffer-with-file` commands and the Stuck projects row of the Views sheet in `app/main.js`, `app/ui/session.js`, `app/ui/keys.js` and `app/ui/palette.js`; the history calls in `app/storage/github.js` and `app/storage/cached.js`; the service worker file list in `sw.js`.
- Original tests: `test/gitdiff.test.js`, `test/round231-oracle.test.js`, `test/browser/vcdiff.mjs`, `test/browser/stuck.mjs`; changes to `test/browser/diffbuffer.mjs`, `test/fake-github.js`, `test/github.test.js`, `test/cached.test.js` and `test/round223-oracle.test.js`.
- Fixtures: `test/fixtures/emacs-230.json` (Emacs 30.1 `*vc-diff*` outputs), `test/fixtures/git-diff.json` (git 2.43 diffs), `test/fixtures/emacs-231.json` and `test/fixtures/emacs-232.json` (Emacs 30.1 agenda outputs), and the regenerated `test/fixtures/emacs-223.json`.
- Original documentation: `README.org`, `manual/keys.org`, `examples/search-replace.org`, `examples/weekly-review.org` and `ROADMAP.org`.

### 0.17.81 (Keyboard detection on an installed iPhone app)

- Original code, from the project's own design and the viewport numbers an iPhone log gave: the keyboard check in `app/ui/viewport.js` and the echo of a command that stays in its prefix in `app/ui/godcontrol.js`.
- Original tests: changes to `test/viewport.test.js`, `test/browser/clocktable.mjs`, `test/browser/clockswitch.mjs` and `test/browser/scripts.mjs`.

### 0.17.80 (One echo area, message clearing, toggle borders)

- Original code, from the project's own design and the mockups the user approved: the echo area and message clearing in `app/main.js`, the god-mode echo in `app/ui/godcontrol.js` and `app/ui/godmode.js`, the shared toggle look in `app.css`, the removed god-mode line in `index.html`, and the viewport log in `app/ui/viewport.js`.
- Original tests: `test/browser/echo.mjs`; changes to `test/browser/godmode.mjs`, `test/browser/harness.mjs`, `test/browser/lists.mjs`, `test/browser/views.mjs` and the god-mode browser tests that read the old line.
- Original documentation: `README.org`.

### 0.17.79 (Block agendas, https only, checkbox commands and conformance rounds 223 to 228)

- Original code, from the answers of the Emacs 30.1 oracle (conformance rounds 223 to 228; answers only, no Emacs or Org source read): `core/blocks.js` (custom agenda commands and their block types, separators and headers), the item hang and justify rules in `core/fill.js`, `boxesOver` and `boxCommand` in `core/lists.js`, the checkbox and cookie rules in `core/outline-edit.js`, the split of C-c C-c and Toggle checkbox in `app/main.js`, `app/ui/keys.js` and `app/ui/palette.js`.
- Original code, from the project's own design: `app/storage/secure-url.js` and its use in `app/storage/webdav.js`, `app/storage/davsync.js` and `app/main.js`; the column view table roles and the PBKDF2 limit in `core/settings-file.js` from the accessibility and security reviews.
- Original tests and fixtures: `test/round223-oracle.test.js`, `test/round226-oracle.test.js`, `test/round227-oracle.test.js`, `test/round228-oracle.test.js`, `test/fixtures/emacs-223.json`, `test/fixtures/emacs-226.json`, `test/fixtures/emacs-227.json`, `test/fixtures/emacs-228.json`, `test/fixtures/agenda-223.org` (answers recorded from the Emacs 30.1 oracle), `test/secure-url.test.js`, `test/browser/blocks.mjs`, `test/browser/boxes.mjs`; changes to `test/round224-oracle.test.js`, `test/cookies-oracle.test.js`, `test/cookies-oracle-212.test.js`, `test/fixtures/emacs-224.json`, `test/browser/app.mjs`, `test/browser/syncing.mjs`.
- Original documentation: `README.org`, `ROADMAP.org`, `manual/keys.org`, `examples/weekly-review.org`, `examples/config.org`, `examples/outline.org`.

### 0.17.78 (Interactive column view and conformance round 225)

- Original code, from the answers of the Emacs 30.1 oracle (conformance round 225; answers only, no Emacs or Org source read): `core/columnview.js` (the table of org-columns, allowed values and their stepping, setting a cell), the archive rules in `core/refile.js` (ARCHIVE property and `#+ARCHIVE:`, the end-of-file blank line, no note in the same file), moves from body text in `core/outline-edit.js`, list item justification in `core/fill.js`, and `core/columns.js` (rows for the table).
- Original code: the column view sheet in `app/main.js` and `app.css`, from the project's own design.
- Original tests and fixtures: `test/columnview.test.js`, `test/browser/columnview.mjs`, `test/round225-oracle.test.js`, `test/fixtures/emacs-225.json` (answers recorded from the Emacs 30.1 oracle); changes to `test/round224-oracle.test.js`, `test/subtree-oracle-215.test.js`, `test/refile.test.js`.
- Original documentation: `README.org`, `ROADMAP.org`, `manual/keys.org`, `examples/clocking.org`.

### 0.17.77 (Column view and the oracle rounds 213 to 224)

- Original code, from the answers of the Emacs 30.1 oracle (conformance rounds 213 to 224; answers only, no Emacs or Org source read): `core/columns.js` (the columnview dynamic block: summaries, printf formats, durations, ages, links), `core/clone.js` (subtree cloning with a time shift), `core/sort-entries.js` (sorting entries), `core/todo-state.js` (TODO state changes); changes to `core/fill.js`, `core/lists.js`, `core/links.js`, `core/refile.js`, `core/properties.js`, `core/sparse.js`, `core/outline-edit.js`, `core/clocktable.js`, `core/table.js`, `core/init.js` and `app/main.js`.
- Original tests and fixtures, each reading answers recorded from the Emacs 30.1 oracle: `test/lists-oracle-213.test.js`, `test/lists-oracle-214.test.js`, `test/subtree-oracle-215.test.js`, `test/todo-oracle-215.test.js`, `test/heading-oracle-216.test.js`, `test/table-oracle-217.test.js`, `test/stamp-oracle-218.test.js`, `test/stamp-oracle-219.test.js`, `test/clocktable-oracle-219.test.js`, `test/clock-oracle-219.test.js`, `test/export-oracle-220.test.js`, `test/columns-oracle-221.test.js` and `test/round224-oracle.test.js`, with their files in `test/fixtures/`.
- Original documentation: `README.org`, `ROADMAP.org`, `examples/clocking.org`, `examples/config.org`.

### 0.17.76 (Cookie counting against the Emacs oracle)

- Original code, from the answers of the Emacs 30.1 oracle (conformance rounds 205 to 212; no Emacs source read): the cookie rules in `core/outline-edit.js` (`updateCookieAt`, `updateStatistics`, `updateStatisticsAt`, `updateCheckboxCounts`, `todoCount`, `toggleCheckbox`, `settleStates`) and the C-c C-c call in `app/main.js`.
- Original tests and fixtures: `test/cookies-oracle.test.js`, `test/fixtures/cookies-oracle.json`, `test/cookies-oracle-212.test.js`, `test/fixtures/cookies-oracle-212.json`; additions to `test/todo-statistics.test.js`.
- Original documentation: `README.org`.

### 0.17.75 (Timers, TODO statistics cookies, sticky device storage)

- Original code, from conformance runs 0.1.199 to 0.1.205 (Emacs 30.1, Org 9.7.11; answers only, no source read; the prompt of the region change from the function's interactive form): the countdown timer (`parseCountdown`, `countdown`, `firstTimer` in `core/timer.js`; `timerSet`, `expireCountdown`, the mode-line timer in `app/main.js`), `org-timer-default-timer`, `updateAncestors`, `updateStatistics`, `updateCookieAt`, `todoStatisticsFrom` and the tag realignment in `core/outline-edit.js`, `updateStatisticsCookies` in `app/main.js`, and the settings `org-hierarchical-todo-statistics`, `org-provide-todo-statistics`, `org-timer-default-timer` (`app/ui/config.js`, `core/setting-lisp.js`, `core/init.js`).
- Original code: sticky device storage and the no-overwrite rule of Save as (`app/main.js`), from the project's own design.
- Original tests: `test/todo-statistics.test.js`, `test/outline-edit.test.js`, `test/browser/timers.mjs`, `test/browser/todostats.mjs`, `test/browser/devicesave.mjs`; additions to `test/timer.test.js`, `test/outline.test.js`, `test/guide-keys.test.js`, `test/browser/commands.mjs`.
- Original documentation: `README.org`, `manual/keys.org`, `manual/variables.org`, `examples/dates.org`, `examples/project.org`, `examples/config.org`.

### 0.17.74 (Clock and bulk State change, dependency settings, folders in the browser, banner colors, C-c SPC)

- Original code, from the answers of the Emacs 30.1 oracle (conformance rounds 192 to 198; no Emacs source read): `changeState` in `app/main.js` gives a heading its new TODO keyword as org-todo does (CLOSED, the repeater, the State line or note a log marker asks for) and serves the clock switch and the Agenda's bulk State action. `core/dependencies.js` says what blocks a heading from reaching a done state under org-enforce-todo-dependencies and org-enforce-todo-checkbox-dependencies (open keywords below it, an earlier open sibling under :ORDERED:, unchecked boxes in its own text, :NOBLOCKING:) and gives Emacs's message; `core/init.js`, `core/setting-lisp.js`, `app/ui/config.js`, `sw.js` and the Settings rows in `app/main.js` carry the two settings.
- Original code, from the public File System Access documentation: `app/storage/device.js` keeps a folder handle the user picked and lists, reads, writes and creates files under it, named `folder/path/inside` as the Android shell names them; `app/interface/browser.js` reaches it through `pickFolder`. The unused `pickOpen` and `pickSave` of the interface are removed from `app/interface/contract.js`, `app/interface/native.js`, `app/interface/memory.js`, `shells/BRIDGE.md`, `PROPOSAL-phase1.md` and the Android `Bridge.kt` (shell version 0.2.4, `shells/android/SHELL_VERSION`).
- Original code and text: the changed-file banner colors and icon (`app/main.js`, `app.css`) and the `C-c SPC` binding (`app/ui/keys.js`).
- Original tests: `test/dependencies.test.js`, `test/browser/dependencies.mjs`, `test/browser/clockswitch.mjs`, `test/browser/bulkstate.mjs`, `test/browser/devicefolder.mjs`; changes to `test/device.test.js`, `test/browser.contract.test.js`, `test/native.contract.test.js`, `test/native-mock.js`, `test/contract.js`, `test/keys.test.js`, `test/browser/changedbar.mjs`, `test/browser/commands.mjs` and `test/browser/bulkmore.mjs`.
- Original documentation: `README.org`, `ROADMAP.org`, `manual/variables.org`, `examples/config.org`.

### 0.17.73 (God-mode table commands and the c` key)

- Original code, from the app's own table commands and the oracle-derived `core/table.js` (no Emacs source read): `runCommand` in `app/main.js` runs the table commands on the tinted cell of the Outline view and returns to god-mode after a box closes; `cell` and `moveTo` in `app/ui/godtargets.js`; the `table-edit-field` command (C-c `) in `app/main.js`, `app/ui/keys.js` and `app/ui/palette.js`; the pad's c` key and its corner in `app/ui/godmode.js`, `app/ui/godcontrol.js` and `app.css`.
- Original tests: `test/browser/godtable.mjs`; changes to `test/browser/godfold.mjs` and `test/browser/godhead.mjs`.
- Original documentation: `README.org`, `manual/keys.org`, `examples/god-mode.org`.

### 0.17.72 (Changed-file banner, undo across restarts, god-mode folding and cells, contacts)

- Original code, from the project's own design and observed behavior of the app (no Emacs, Org or contacts source read): the changed-file line (`renderChangeBar` and its helpers in `app/main.js`, `check`, `seen`, `theirs` and `update` in `app/ui/session.js`), undo history kept across restarts (`packList` and `unpackHistory` in `app/ui/session.js`), the viewport-aware god-mode pad (`app/ui/godmode.js`), drawer and list-item folding and table-cell Tab and Return in `app/ui/godtargets.js`, `editCell` and the multi-line Edit item in `app/main.js`, `orderKeys` in `core/contactbook.js`, and the chevron sizing in `app.css`.
- Original tests: `test/browser/changedbar.mjs`, `test/browser/chevalign.mjs`, `test/browser/edititem.mjs`, `test/browser/godfold.mjs`; additions to `test/session.test.js`, `test/contactbook.test.js`, `test/browser/godmode.mjs`, `test/browser/contactform.mjs` and `test/browser/links.mjs`.
- Original documentation: `README.org`, `examples/god-mode.org`, `examples/outline.org` and `examples/links.org`.

### 0.17.71 (Back after a link, Guide sections)

- Original code: `hereNow` and `leaveHere(from)` in `app/main.js` record the place before a file opens, so Back returns after a link to a file that was not open; `test/browser/links.mjs` covers it, and `test/browser/commands.mjs` takes its short swipe at the top edge of the agenda.
- Original documentation: `README.org` (new and reorganized sections, from the project's own text and the public vCard and org-vcard descriptions; no source read), `examples/capture.org` (web page sharing).

### 0.17.70 (Outline TODO changes use org-todo)

- Original code: the Outline's state chip, heading sheet and todo command in `app/main.js` now run `todoStep` (the `org-todo` path), and `test/browser/resetboxes.mjs` covers the chip on a non-repeating and a repeating task.

### 0.17.69 (RESET_CHECK_BOXES on any DONE)

- Original code, from the public org-checklist description supplied by the user (prose only; no source read): the reset in `step` of `app/main.js` now runs for any task reaching a done state, and the browser test `test/browser/resetboxes.mjs` covers a non-repeating task.

### 0.17.68 (running lines from the Outline view)
- Original code: `lineSheet` in `app/main.js` (the Outline offers Run block, Edit code, Remove result, Update block and Recalculate table, and Change timestamp and Go to footnote, on the line that was tapped), `test/browser/planedit.mjs`, and the README text.
- Original code, from run 0.1.191 (Emacs 30.1, Org 9.7.11; no source read): `settleSection` and the `hierarchical` option of `toggleCheckbox` in `core/outline-edit.js`, the item sheet's Move, Toggle checkbox and Update cookie and the CLOCK line's Update time in `app/main.js`; `test/togglecookies.test.js`, the fixture `test/fixtures/emacs-toggle-cookies.json` and the added cases of `test/browser/planedit.mjs`; the README text.

### 0.17.113 (the top bar, probes 0.1.260 and 0.1.261)

- Original design, agreed with the maintainer from mockups: the order of the buttons, the Agenda and Commands buttons and their spacing in `index.html`, `app.css` and `app/main.js`. The icons in `index.html` are paths drawn for Serita, not taken from an icon set. Original test: `test/browser/toolbar.mjs`; `test/browser/commands.mjs`, `test/browser/godheld.mjs` and `test/browser/incoming.mjs` look for Commands in the menu.
- Original design, agreed with the maintainer from mockups: Show tabs in Appearance, the *Buffer List* as rows (`app/main.js`, `app.css`, `index.html`, `core/buflist.js`, `app/ui/session.js`, `app/ui/config.js`), the C-x b key of the pad (`app/ui/godmode.js`, `app/ui/godcontrol.js`), the name in the mode line the narrow tool row and the one-line prompts of `app/ui/minibuffer.js`. That a buffer can be marked for both saving and closing is from the Emacs manual (Operating on Several Buffers). Original test: `test/browser/buflist.mjs`; `test/browser/filekeys.mjs` reads the default from the field.
- Written from the answers of conformance 0.1.260 (1,597 cases: agenda keys on an entry, timestamps, captures, refiling, the column view, *Occur*), the Org manual (Agenda dispatcher, Template elements, Using column view, Refile and copy) and the Emacs manual (Other Search Commands): `core/capture.js`, `core/datetree.js`, `core/clock.js`, `core/todo-state.js`, `core/timestamp.js`, `core/refile.js`, `core/init.js`, `core/setting-lisp.js`, `core/columnview.js`, `core/agenda.js`, `core/agenda-keys.js`, `core/elisp.js`, `core/outline-edit.js`, `app/ui/palette.js` and more of `app/main.js`. No Emacs or Org source was read. Original tests: `test/capture-260.test.js` with `test/fixtures/capture-260.json` (our texts, with the results Emacs gave), `test/browser/probe260.mjs`; `test/columnview.test.js` and `test/capture-259.test.js`, `test/browser/emacsviews.mjs` follow.
- Written from the answers of conformance 0.1.261 (2,822 cases: the agenda's undo, filters, limits and chains of keys, inactive timestamps, the *Buffer List*, column view in a file and in the agenda, *Occur*, captures, C-M-h with counts, letters in table formulas), the Org manual (Using column view, References, Template expansion, Using capture) and the Emacs manual (Several Buffers): `core/agenda.js`, `core/agenda-keys.js`, `core/buflist.js`, `core/capture.js`, `core/columnview.js`, `core/defun.js`, `core/edit-rows.js`, `core/init.js`, `core/tblcmd.js`, `core/tblfm.js`, `app/ui/palette.js` and more of `app/main.js`. No Emacs or Org source was read. Original tests: `test/probe-261.test.js` with `test/fixtures/probe-261.json` (our texts, with the results Emacs gave) and `test/browser/probe261.mjs`; `test/browser/columnview.mjs` follows.
- Documentation in our own words for the above: `README.org`, `ROADMAP.org`, `CHANGELOG.org`, `manual/keys.org`, `manual/variables.org` (built into `core/manuals.js`), `examples/capture.org`, `examples/column-view.org`, `examples/config.org`, `examples/editing.org`, `examples/god-mode.org`, `examples/tables.org`; the version in `package.json`, `sw.js` and `app/version.js`.

### 0.17.114 (god-mode through questions, agenda files, query replace, probe 0.1.262)

- Deleted: `layerprobe3.html`, `layerprobe4.html` and `layerprobe5.html`, diagnostic pages that Settings, Debugging, Check layers replaced.
- `test/browser/searchkeys.mjs`: M-c in a search as Emacs answered in conformance 0.1.256 (sk-72) and 0.1.261 (s02796); the expectations before were written by hand.
- `test/browser/scripts.mjs`: asks for the view it needs, since each tab keeps its own view over a reload.
- `core/hilock.js` (new), `test/hilock.test.js` (new): Hi Lock, from the Emacs manual's "Interactive Highlighting" and conformance 0.1.261 (s02780 to s02785); the colors are our own.
- `core/occur.js`: the lines of several files (C-c a /), message from conformance 0.1.260 and 0.1.261 (r00843, s01508).
- `app/ui/find.js`: loose spaces and letters with accents, from the Emacs manual's "Lax Search" and conformance 0.1.261 (s02768 to s02773).
- `app/main.js`, `app/ui/keys.js`, `app/ui/palette.js`, `app/ui/config.js`, `app.css`, `core/setting-lisp.js`, `sw.js`: M-s SPC, ', i, o and h in a search, M-s h outside it, and /, ? and C in the agenda menu; the Agenda commands row in Settings.
- `test/browser/hilight.mjs` (new), `test/fixtures/search-toggles.json` (new): Emacs's answers from conformance 0.1.261. `test/browser/typed.mjs`: sk-31 is a known difference.
- `README.org`, `manual/keys.org`, `manual/variables.org`, `core/manuals.js` (built), `examples/search-replace.org`, `ROADMAP.org`: our own text.
- Hi Lock and C-c a / after conformance 0.1.262 (t00022 to t00049, t00077 to t00153): the order of the files, a pattern asked for twice, C-u M-s h u and the prompts.
- God-mode through sheets and questions (our own design): `app/ui/godcontrol.js`, `app/ui/godmode.js`, `app/ui/keyrouter.js`, `app/main.js`; `test/browser/godstay.mjs` (new), `test/browser/harness.mjs`, `test/browser/godmode.mjs`, `test/browser/godfold.mjs`, `test/browser/emacsviews.mjs`.
- Regions, folds, searches and drawers after conformance 0.1.262 (t00154 to t02107, t02200 to t02760), written from its answers and the Emacs and Org manuals: `core/lists.js`, `core/headmotion.js`, `core/spacekeys.js`, `core/regioncmds.js`, `core/sort-entries.js`, `core/projection.js`, `app/ui/minibuffer.js`, `app/ui/keys.js`, `app/ui/palette.js`, `app/main.js`.
- `core/agenda-write.js` (new), `core/agenda-keys.js`, `core/blocks.js`, `app/ui/session.js`, `app/main.js`, `sw.js`: agenda views written to files and the flagging note, from the Org manual's "Exporting Agenda Views" and conformance 0.1.262 (t00000 to t00021, t00050 to t00076). The question before a file is replaced is our own.
- `test/agenda-write.test.js` (new), `test/fixtures/agenda-write.json` (new), `test/browser/agendawrite.mjs` (new), `test/fixtures/matrix-keys.json` (new): Emacs's answers from conformance 0.1.262, and tests of ours that use them.
- `test/browser/matrix.mjs`: reads both fixtures and opens the drawers a command made before it compares; n04463 is a known difference, which t00760 to t00775 contradict. `test/fixtures/matrix-app.json`: the cursor of n05744, n16251 and n16253 is the same place in the text, counted before the "..." of a fold or past it.
- `test/tools.test.js`: the changed file has another length, so git sees the change within the same second.
- `test/projection.test.js`, `test/outline-heading-commands.test.js`, `test/browser/commands.mjs`, `test/browser/logging.mjs`, `test/browser/emacsviews.mjs`, `test/browser/crawl.mjs`: our own tests, for new drawers that start folded, the new keys and a message of the test browser itself.
- `app/ui/minibuffer.js`, `app/main.js`: questions answered with one key (query replace, Save some buffers) keep the on-screen keyboard (our own design); `test/browser/savesome.mjs` checks it.
- `core/replace.js`, `app/main.js`: the other keys of query replace, from the Emacs manual's "Query Replace" and conformance 0.1.262 (t00546 to t00695); `test/replace.test.js`, `test/browser/replacekeys.mjs` (new): our own tests, with those answers.
- `core/blocks.js`, `app/main.js`: filter presets of a custom agenda command, from the Org manual's "Filtering/limiting agenda items".
- `README.org`, `manual/keys.org`, `manual/variables.org`, `core/manuals.js` (built), `examples/weekly-review.org`, `ROADMAP.org`: our own text.

### 0.17.115 (god-mode in searches and questions, undo, keyboard macros, probe 0.1.263)

- `app.css`: a question is the last line on the screen, right above the on-screen keyboard (our own design); `test/browser/minibuf.mjs` checks it.
- `app/main.js`, `app/ui/find.js`, `app/ui/keys.js`, `app/ui/palette.js`, `core/outline.js`: searches after conformance 0.1.263 (u01462 to u02083): the steps DEL takes back, where the cursor is after a repeat that fails, C-u - C-s, C-u C-s, M-s w, M-s _, M-s . and M-s M-., and what stays open of a folded heading. Written from the probe's answers and the Emacs manual, "Incremental Search".
- `app/main.js`, `app/ui/minibuffer.js`, `app.css`, `index.html`: a button for each key of query replace and the line for editing by hand; the layout is our own, chosen by the owner from mockups.
- `core/blocks.js`, `core/agenda-keys.js`, `app/main.js`: the agenda keys inside custom commands with several blocks, from conformance 0.1.263 (u00859 to u01475) and the Org manual, "Block agenda" and "Commands in the Agenda Buffer".
- `app/main.js`, `app/ui/session.js`, `app/ui/keys.js`, `core/projection.js`, `core/spacekeys.js`: where undo puts the cursor, that undo after another command does the undone steps again, what is one undo step, folds after undo, and RET before blanks, from conformance 0.1.263 (u00000 to u00858) and the Emacs manual, "Undo".
- `test/browser/blockkeys.mjs` (new), `test/fixtures/block-keys.json` (new), `test/fixtures/matrix-undo.json` (new): Emacs's answers from conformance 0.1.263 and a test of ours that uses them. `test/fixtures/matrix-keys.json`: 13 searches have the keys again that Emacs was given. `test/browser/matrix.mjs`, `test/browser/replacekeys.mjs`, `test/browser/godstay.mjs`, `test/projection.test.js`, `test/session.test.js`: tests of ours.
- `app/ui/godcontrol.js`, `app/ui/godmode.js`, `app/ui/godtargets.js`, `app/ui/keyrouter.js`, `app/ui/minibuffer.js`, `app/ui/fieldkeys.js`, `app/main.js`: god-mode in searches and questions, the pad that stays up for them and its space key. The behavior is the owner's own choice, built on the app's existing key handling; god-mode's source was not consulted. So is C-g ending a query replace with "Quit".
- `app/ui/config.js`, `core/init.js`, `app/main.js`, `app.css`, `index.html`: the setting Pad opacity (`serita-god-pad-opacity`), our own design, chosen by the owner from mockups; `test/init.test.js` checks its values.
- `test/browser/godask.mjs` (new), `test/browser/godstay.mjs`, `test/browser/harness.mjs`: our own tests of the two items above.
- `manual/variables.org`, `examples/god-mode.org`, `examples/config.org`: our own words for them.
- `app/main.js`, `app/ui/godcontrol.js`, `app/ui/godtargets.js`, `test/browser/macroask.mjs` (new), `test/example-runs.js`, `examples/editing.org`: a keyboard macro keeps the keys of a search, of query replace and of the other questions. Written from the Emacs manual, "Basic Keyboard Macro" (input to a question is part of the macro), and the Emacs Lisp manual, "Beeping" (a beep ends a running macro); the mechanism is our own.
- `core/edmacro.js`, `app/main.js`, `test/edmacro.test.js`, `test/browser/macroask.mjs`: C-g ends a macro definition, from the Emacs manual, "Basic Keyboard Macro"; the answers to questions are in the text of the *Edit Macro* tab, one key per line as the other keys are (conformance 0.1.164, 0.1.177 and 0.1.183), and how the edited text is read back is our own. No Emacs source was opened.
- `README.org`, `ROADMAP.org`, `manual/keys.org`, `core/manuals.js` (built), `examples/search-replace.org`, `examples/weekly-review.org`: our own words.

### 0.17.116 (keyboard macros, links in the agenda, probe 0.1.266)

- `core/edmacro.js`, `core/replace.js`, `app/main.js`, `app/ui/minibuffer.js`, `app/ui/keyrouter.js`: keyboard macros after Emacs's answers in conformance 0.1.266 (v0000 to v1072): the keys typed at questions are recorded and played as they are, what ends a definition and what is left of it, a search that fails in a macro, undo, how a macro is written and read as text, step-by-step editing, the last keys typed, hand editing in a query replace, M-g g past the end, the cursor after C-c C-t on the space after the stars, and M-RET on the empty line below a table. Letters and the deletions after them are one undo step in a macro (conformance 0.1.263 u00618, u00642). The mechanism is our own; no Emacs source was opened.
- `test/browser/macrokeys.mjs` (new), `test/fixtures/macro-keys.json` (new): 408 of those cases with the state Emacs left, and a test of ours that types them. `test/browser/all.mjs` shares them between the parts of CI. `test/browser/macroask.mjs`, `test/edmacro.test.js`, `test/replace.test.js`: our own tests, brought in line.
- `README.org`, `ROADMAP.org`, `manual/keys.org`, `core/manuals.js` (built): our own words.
- `core/lists.js`: M-RET and M-S-RET with the cursor inside the `::` of a term, and C-c * on a term, after Emacs's answers m03715 (conformance 0.1.257), n01409, n01489, n04966 and n05060 (0.1.258). `test/fixtures/list-terms.json` (new) holds those answers; `test/lists3.test.js` checks them.
- `core/agenda-keys.js`, `app/main.js`, `app/ui/linkcmds.js`, `app/ui/history.js`: C-c C-o in the agenda, from the Org manual (Agenda Commands) and conformance 0.1.260 r00698 to r00700; and the links in the agenda's pane, which open with a tap, our own design. `test/browser/agendalinks.mjs` (new): our own test.
- `test/browser/godask.mjs`: C-x r SPC and C-x C-k SPC with the pad's space key; our own test.
- `examples/weekly-review.org`, `examples/god-mode.org`: our own words.
- `test/tools.test.js`: the files of the throwaway repository are given an old date, so that git always sees a changed file; our own test.
- `test/browser/appearancetable.mjs`: Appearance has five cards with a sample since Pad opacity was added; our own test.

### 0.17.117 (several agendas, undo in the region, probe 0.1.268)

- `app.css`: the same spacing for the bars of the Agenda and the Calendar; our own design. `test/browser/barspacing.mjs` (new): our own test.
- `examples/weekly-review.org`: says to save the file first; our own words.
- `core/undoregion.js` (new), `app/main.js` (undo in the region), `app/ui/session.js`: from the Emacs manual ("Undo") and what Emacs 30.1 did in conformance 0.1.268; our own code. `test/fixtures/matrix-undoregion.json` (new): recorded from Emacs 30.1 on the owner's machine. `test/undoregion.test.js` (new), `test/example-runs.js`: our own tests.
- `core/agenda-keys.js`, `core/agenda-rows.js`, `core/agenda-rules.js`, `app/main.js`, `app/ui/keys.js`, `app/ui/palette.js` (agenda views that stay open, C-u r, C-c a in the agenda): from the Org manual and conformance 0.1.268 ("sticky"); our own code and design. `test/browser/stickyagenda.mjs` (new): our own test. `test/browser/agendaextra.mjs`, `test/browser/emacsviews.mjs`: the new rows.
- `core/lists.js`, `core/timer.js`, `core/outline-edit.js`, `app/main.js` (cursor after a TODO change, `term ::` items, lists to headings, priorities): from conformance 0.1.268; our own code. `test/fixtures/matrix-terms.json` (new): recorded from Emacs 30.1 on the owner's machine. `test/browser/matrix.mjs`: runs the new recordings.
- `core/links.js`: the text of a source block holds no links, from conformance 0.1.268; our own code.
- `sw.js`, `README.org`, `ROADMAP.org`, `manual/keys.org`, `manual/variables.org`, `core/manuals.js` (built from them), `examples/config.org`, `examples/editing.org`, `examples/weekly-review.org`: our own words.

### 0.17.118 (TAB on empty items, empty GitHub repositories, marks and Follow in the agenda, probe 0.1.269)

- `app/main.js` (Views while marking, marks stay with their file, closing the entry's pane leaves Follow on), `README.org`: our own design, code and words. `test/browser/markviews.mjs` (new), `test/browser/agendalinks.mjs`, `test/browser/agendaextra.mjs`: our own tests.
- `core/undoregion.js`, `test/undoregion.test.js`, `test/fixtures/matrix-undoregion.json`: a line cut or put in next to one that begins the same way counts as inside the region, from conformance 0.1.268; our own code and test, and answers recorded from Emacs 30.1 on the owner's machine.
- `core/outline-edit.js`, `app/main.js` (TAB on an empty heading or item, C-u r and C-u g, the message of C-u C-/ with no mark), `core/init.js`, `core/edit-rows.js`: from the Org manual and conformance 0.1.269; our own code. `test/fixtures/matrix-tab.json` (new): recorded from Emacs 30.1 on the owner's machine. `test/browser/matrix.mjs`, `test/cycleempty.test.js` (new), `test/example-runs.js`: our own tests. `README.org`, `manual/keys.org`, `manual/variables.org`, `core/manuals.js`, `examples/config.org`, `examples/editing.org`: our own words.
- `app/storage/github.js` (an empty repository), `test/fake-github.js`, `test/github.test.js`, `test/outline-heading-commands.test.js`: from GitHub's published documentation and an answer the owner saw; our own code and tests.

### 0.17.119 (deep lists, odd levels, all links of an entry)

- `core/flatindent.js` (new), `core/lists.js`, `core/outline-edit.js`, `core/outline.js`, `core/parse.js`, `core/export-common.js`: list items whose indentation is written with tabs, and org-list-indent-offset when TAB moves an item; from the Emacs manual ("Indentation") and conformance 0.1.213 and 0.1.269; our own code. `test/flatindent.test.js` (new): our own test. `test/fixtures/matrix-tab.json`: recorded from Emacs 30.1 on the owner's machine.
- `core/outline.js`, `app/main.js` (`#+STARTUP: odd`), `app/ui/linkcmds.js` (all links of an entry): from the Org manual and conformance 0.1.269; our own code. `test/browser/agendalinks.mjs`: our own test. `sw.js`, `README.org`, `manual/keys.org`, `core/manuals.js`, `examples/links.org`: our own words.
- `ROADMAP.org`, `SPEC.md`: our own words.

### 0.17.120 (security review, passwords in the Keystore, documentation, Outline first)

- Security review: `core/babel.js` and `app/ui/babel.js` (nothing runs before the question; tangling asks before it replaces a file), `core/elisp.js`, `core/tblisp.js`, `core/export-common.js` (names every object has), `core/import-ics.js` (text of an event stays text, with Org's escape character from the Org manual), `core/names.js`, `app/storage/webdav.js`, `app/storage/github.js` (paths stay in the storage's folder), `app/main.js`: our own code. `test/untrusted.test.js`, `test/browser/untrusted.mjs` (new): our own tests.
- Documentation pass: `README.org`, `manual/keys.org`, `manual/babel.org`, `core/manuals.js` (built from them), `SPEC.md`, `ROADMAP.org`: our own words.
- Tokens and passwords in the Android Keystore: `app/ui/secret-store.js` (new), `app/ui/config.js`, `app/main.js`, `sw.js`, `shells/android/app/src/main/java/org/serita/shell/Secrets.kt` (new) and `Bridge.kt`, `shells/android/SHELL_VERSION`, `shells/android/README.md`, `shells/BRIDGE.md`, `shells/selftest.js`: our own code, from Android's public documentation of the Keystore. `test/secret-store.test.js`, `test/browser/shellsecrets.mjs` (new), `test/native-mock.js`, `test/browser/apptrepeat.mjs`, `test/browser/incoming.mjs`, `test/browser/shellversion.mjs`: our own tests.
- Documentation for new users: `examples/first-steps.org` (new), `examples/contents.org`, `examples/guide.org`, `examples/editing.org`, `examples/refile-archive.org`, `examples/logging.org`, `examples/clocking.org`, `examples/capture.org`, `examples/search-replace.org`, `examples/todo-states.org`, `examples/weekly-review.org`, `README.org`, `manual/keys.org`, `core/manuals.js`, `app/main.js` (the order of the samples), `sw.js`: our own words; the names on GitHub's token page are from GitHub's public documentation. `test/browser/firststeps.mjs` (new), `test/browser/sample-guide.mjs`, `test/examples.test.js`: our own tests.
- Outline as the first view, and no light flash at a dark start: `app/look.js` (new), `app/main.js`, `app/ui/session.js`, `index.html`, `manifest.webmanifest`, `sw.js`, `shells/android/app/src/main/res/values/look.xml`, `values-night/look.xml`, `values-v29/look.xml` (new), `shells/android/app/src/main/AndroidManifest.xml`, `MainActivity.kt`, `examples/config.org`: our own code, from Android's public documentation of dark themes in WebView. `test/browser/startlook.mjs` (new), `test/browser/harness.mjs`, `test/browser/columnview.mjs`, `test/browser/images.mjs`, `test/browser/attach.mjs`, `test/browser/blockkeys.mjs` (waits for the result on a slow machine): our own tests.
- The version: `package.json`, `sw.js`, `app/version.js`, `CHANGELOG.org`.

### 0.17.121 (Startup in Debug, where the token is kept, All links, GitHub messages)

- GitHub: what to check when a repository is not found or may not be written, and GitHub's own words in the debug log: `app/storage/github.js`, `README.org`, `core/manuals.js`, `ROADMAP.org`: our own code and words. `test/github.test.js`: our own tests.
- Commands are found by their label typed with spaces: `app/main.js`, our own code.
- Where the token and passwords are kept, shown beside them: `app/ui/secret-store.js`, `app/main.js`; All links with several web pages: `app/ui/linkcmds.js`, `app/interface/browser.js`, `app/interface/native.js`, `shells/android/app/src/main/java/org/serita/shell/Bridge.kt`, `shells/android/SHELL_VERSION`, `shells/android/README.md`, `shells/BRIDGE.md`: our own code and design, agreed with the maintainer from mockups; the browser's new-tab extra is from Android's public documentation. `test/browser/alllinks.mjs` (new), `test/browser/shellsecrets.mjs`, `test/secret-store.test.js`, `test/browser.contract.test.js`, `test/browser/tabsettings.mjs`: our own tests.
- Debug, Show Startup: `app/ui/startup-report.js` (new), `app/ui/secret-store.js`, `app/main.js`, `sw.js`, `shells/selftest.js`, `shells/BRIDGE.md`, `Secrets.kt` and `Bridge.kt`: our own code, asked for by the maintainer; how a key is described is from Android's public documentation. `test/startup-report.test.js`, `test/browser/startupreport.mjs` (new), `test/native-mock.js`, `test/browser/commands.mjs`: our own tests.
- The version: `package.json`, `sw.js`, `app/version.js`, `CHANGELOG.org`.

### 0.17.122 (All links in the Android app)

- All links in the Android app opens the pages together in the default browser: `shells/android/app/src/main/java/org/serita/shell/Bridge.kt`, `MainActivity.kt`, `shells/android/app/src/main/AndroidManifest.xml`, `shells/android/SHELL_VERSION`, `shells/android/README.md`, `shells/BRIDGE.md`, `app/interface/native.js`, `app/interface/browser.js`, `app/ui/linkcmds.js`, `app/main.js`, `app/ui/palette.js`, `manual/keys.org`, `core/manuals.js`: our own code. An outline the maintainer passed on suggested naming the default browser, sending the pages in one go and a short gap; the code is written here against Android's public documentation. `test/native-mock.js`, `test/browser/alllinks.mjs`: our own tests.
- The version: `package.json`, `sw.js`, `app/version.js`, `CHANGELOG.org`.

### 0.17.123 (All links in one call, Startup text)

- All links in the Android app in one call, from what the maintainer saw on a phone; the test command is gone: `shells/android/app/src/main/java/org/serita/shell/Bridge.kt`, `MainActivity.kt`, `shells/android/SHELL_VERSION`, `shells/android/README.md`, `shells/BRIDGE.md`, `app/interface/native.js`, `app/ui/linkcmds.js`, `app/ui/palette.js`, `app/main.js`, `manual/keys.org`, `core/manuals.js`, `README.org`: our own code. `test/native-mock.js`, `test/browser/alllinks.mjs`: our own tests.
- Debug, Show Startup: the names and the time of the init file: `app/ui/startup-report.js`: our own code. `test/startup-report.test.js`, `test/browser/startupreport.mjs`: our own tests.
- The version: `package.json`, `sw.js`, `app/version.js`, `CHANGELOG.org`.

### 0.17.124 (Narrow phones, consistent sheets, faster tests)

- Agenda and Calendar rows without shared columns: `app.css`, `app/main.js`, `core/prefix.js`; attributes that are null are left out: `app/ui/dom.js`: our own code and design, chosen by the maintainer from mockups. `test/browser/agendarows.mjs` (new), `test/browser/commands.mjs`, `test/prefix.test.js`: our own tests.
- Text that was cut or squeezed on a narrow phone (heading tags, dates on the heading sheet, Commands, fonts, Syncing, and smaller ones): `app.css`, `app/main.js`, `app/ui/outline-view.js`, `README.org`, `core/manuals.js`: our own code and design, chosen by the maintainer from mockups. `test/browser/narrow.mjs` (new), `test/browser/layercheck.mjs`: our own tests.
- The same thing done the same way on every sheet (ways back, section titles, the line of a day, names): `app/main.js`, `app/ui/syncing.js`, `core/agenda.js`, `app.css`, `README.org`, `manual/keys.org`, `core/manuals.js`: our own code and design, chosen by the maintainer. `test/browser/wayback.mjs` (new), `test/browser/sheet-consistency.mjs`, `test/browser/menuhelp.mjs`, `test/browser/filecache.mjs`, `test/browser/filekeys.mjs`, `test/browser/app.mjs`: our own tests.
- Six shorter setting names, so that every name is on one line at 360 pixels: `app/main.js`, `README.org`, `manual/variables.org`, `core/manuals.js`; the values of long rows no longer break the name: `app.css`; `test/browser/narrow.mjs`: our own words and code.
- `test/browser/blockkeys.mjs`: the recorded rows are compared without the dots after a time, which the app no longer shows; the recordings are unchanged. Our own test.
- `core/outline-edit.js` (TAB on an empty item with org-list-indent-offset), `core/undoregion.js`, `app/main.js` (undo in the region: only the cursor goes back; the cursor of a second date on a planning line): from conformance 0.1.268 and 0.1.269, our own code. `test/undoregion.test.js`, `test/browser/matrix.mjs`: our own tests. `test/fixtures/matrix-tab.json`, `test/fixtures/matrix-undoregion.json`: more of the answers recorded from Emacs 30.1 on the owner's machine in the same runs.
- `sw.js`: a new version reads its files from the server, not from the browser's cache; our own code.
- `test/browser/all.mjs`, `test/browser/harness.mjs`, `test/browser/crawl.mjs`, `test/browser/app.mjs`, `test/browser/update.mjs`, `test/ci.test.js`: faster browser tests; our own code.
- The Agenda, Calendar and Commands at full height and up to 960 pixels wide, a band on the days in the dark theme, the arrow after long values, and a shorter name for the versions row: `app/main.js`, `app.css`, `test/browser/narrow.mjs`, `test/browser/stickyagenda.mjs`, `test/browser/update.mjs`: our own code and design, chosen by the maintainer.
- The version: `package.json`, `sw.js`, `app/version.js`, `CHANGELOG.org`.

### 0.17.125 (The agenda as pages)

- `test/browser/info.mjs`, `test/browser/shellversion.mjs`: follow the shorter name of the versions row and the arrow after a value; our own tests.
- `core/agenda-print.js` (new), `core/agenda-write.js`, `core/agenda.js` (the place of the title in a line), `core/blocks.js`, `core/init.js`, `app/main.js`, `sw.js`: an agenda view written as HTML, PostScript or PDF, from the Org manual ("Exporting Agenda Views"), the Emacs manual ("PostScript Hardcopy") and the public descriptions of the file formats. The colors, the style sheet, the HTML and the page layout are our own; the names and defaults of the variables count as interfaces. One web search for the manual page also returned a few lines of the source of org-agenda.el and of a patch from 2007 (the declarations of the export settings, and how an old version replaced the style of a page); none of it was used, and later searches were limited to the manuals. `test/agenda-write.test.js`, `test/browser/agendawrite.mjs`: our own tests. `README.org`, `ROADMAP.org`, `manual/keys.org`, `manual/variables.org`, `core/manuals.js`, `examples/weekly-review.org`, `examples/config.org`: our own words; the example of a paper agenda uses the settings that the Org manual names for one.
- Write to file in the agenda's Views sheet and `org-agenda-write` in the Commands list: `app/main.js`, `app/ui/palette.js`, `app.css`, `README.org`, `manual/keys.org`, `core/manuals.js`, `examples/weekly-review.org`, `test/browser/agendawrite.mjs`: our own code, design and words, the layout chosen by the maintainer.
- The version: `package.json`, `sw.js`, `app/version.js`, `CHANGELOG.org`.

### 0.17.126 (Renaming files, time away from the clock, encodings)

- No code: the user manual (README) of org-pwa, given by its author on 2026-12-27, was read once to list the features Serita does not have. None of its wording was copied, and no org-pwa source was read. A feature built from that list is still written from the Org and Emacs manuals and recorded answers.
- `core/coding.js` (new), `app/storage/github.js`, `app/storage/webdav.js`, `app/storage/device.js`, `app/storage/cached.js`, `app/interface/native.js`, `app/ui/session.js`, `app/main.js`, `sw.js`, `shells/android/app/src/main/java/org/serita/shell/Storage.kt`, `shells/android/app/src/main/java/org/serita/shell/Bridge.kt`, `shells/BRIDGE.md`: a file keeps its encoding and line endings, from the Emacs manual ("Recognize Coding", "Text Coding") and the Encoding Standard; our own code. `test/coding.test.js`, `test/browser/encodings.mjs` (new), `test/native-mock.js`, `test/fake-webdav.js`, `test/device.test.js`: our own tests. `README.org`, `core/manuals.js`: our own words.
- Source blocks have the colors of the Text view in the Outline view too: `app/ui/outline-view.js`, `app/ui/inline.js`, `app/main.js`, `app.css`, `test/browser/babel.mjs`: our own code.
- Renaming, moving and copying files: `core/moving.js` (new), `app/main.js`, `app/ui/session.js`, `app/ui/recent.js`, `app/ui/palette.js`, `app/storage/kv-idb.js`, `app/storage/kv-memory.js`, `app/storage/local.js`, `app/storage/cached.js`, `app/storage/crypt.js`, `app/storage/browse.js`, `core/coding.js`, `app/interface/browser.js`, `app/interface/contract.js`, `app/interface/memory.js`, `app/interface/native.js`, `app.css`, `sw.js`: our own code, from the Emacs manual ("Copying and Naming"), the Org manual and conformance 0.1.270; the sheet was chosen by the maintainer from a mockup. `app/storage/github.js`: from GitHub's published REST documentation (Git trees, commits and references). `app/storage/webdav.js`: from RFC 4918 (MOVE). `shells/android/app/src/main/java/org/serita/shell/Storage.kt`, `Bridge.kt`, `shells/BRIDGE.md`: our own code, from the Android documentation of DocumentsContract.
- `test/fixtures/emacs-rename.json` (new): our own cases, recorded from Emacs 30.1 on the owner's machine (conformance 0.1.270). `test/moving.test.js` (new), `test/browser/rename.mjs` (new), `test/fake-github.js`, `test/fake-webdav.js`, `test/native-mock.js`: our own tests and stand-ins. `README.org`, `manual/keys.org`, `manual/variables.org`, `core/manuals.js`, `examples/refile-archive.org`: our own words.
- Time away from the clock and clocks left open: `core/clock-resolve.js` (new), `app/ui/clockaway.js` (new), `core/clock.js`, `core/init.js`, `core/setting-lisp.js`, `app/main.js`, `app/ui/config.js`, `app/ui/keys.js`, `app/ui/palette.js`, `sw.js`: our own code, from the Org manual ("Resolving idle time") and conformance 0.1.271; the sheets were chosen by the maintainer from mockups. `test/fixtures/emacs-clock-away.json` (new): our own cases, recorded from Emacs 30.1 on the owner's machine. `test/clockaway.test.js` (new), `test/browser/clockaway.mjs` (new): our own tests. `README.org`, `manual/keys.org`, `manual/variables.org`, `core/manuals.js`, `examples/clocking.org`: our own words.
- `examples/config.org`, `test/browser/commands.mjs`: the two clock settings; our own words and test. `shells/android/SHELL_VERSION`, `shells/android/README.md`: the version of the Android part.
- The version: `package.json`, `sw.js`, `app/version.js`, `CHANGELOG.org`.

### 0.17.127 (The version in the Menu's heading)
- The heading of the Menu and Settings without version rows: `app/main.js`, `app.css`, `README.org`, `core/manuals.js`: our own code and words; the screens were chosen by the maintainer from mockups.
- `test/browser/shellversion.mjs`, `test/browser/update.mjs`, `test/browser/menuhelp.mjs`, `test/browser/wayback.mjs`, `test/browser/narrow.mjs`: our own tests.
- The version: `package.json`, `sw.js`, `app/version.js`, `CHANGELOG.org`.

### 0.17.128 (Debug in two parts)
- Debug with Logging and Immediate: `app/main.js`, `app.css`, `app/ui/startup-report.js`, `README.org`, `core/manuals.js`, `examples/config.org`: our own code and words; the screens were chosen by the maintainer from mockups.
- `test/browser/commands.mjs`, `test/browser/export.mjs`, `test/browser/layercheck.mjs`, `test/browser/startupreport.mjs`: our own tests.
- The version: `package.json`, `sw.js`, `app/version.js`, `CHANGELOG.org`.

### 0.17.129 (Debug: wrapped lines, no flash)
- Debug, Logging: one fixed description, and a scroll bar when there are more boxes: `app/ui/scrollbar.js` (new), `app/main.js`, `app.css`, `sw.js`, `test/browser/commands.mjs`, `test/browser/startupreport.mjs`: our own code and tests.
- `test/browser/crawl.mjs`: a tab that is already selected is not a dead button; our own test.
- Debug: no flash when Startup is chosen: `app/main.js`, `test/browser/startupreport.mjs`: our own code and test.
- Debug, Wrap lines: `app/main.js`, `app/ui/config.js`, `app.css`, `README.org`, `core/manuals.js`, `examples/config.org`: our own code and words; the screens were chosen by the maintainer from mockups.
- The version: `package.json`, `sw.js`, `app/version.js`, `CHANGELOG.org`.
