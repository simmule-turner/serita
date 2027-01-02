// Screen wiring: toolbar, tabs, editor, mode line, message line, Find, and the bottom panels.
// What happens to buffers and files lives in ui/session.js; this file only draws and listens.

import { createBrowserInterface } from './interface/browser.js';
import { connectBridge } from './interface/bridge.js';
import { createNativeInterface } from './interface/native.js';
import { browserSecrets, shellSecrets } from './ui/secret-store.js';
import { startupReport } from './ui/startup-report.js';
import { MANUALS } from '../core/manuals.js';
import { createSession, ReadOnlyError } from './ui/session.js';
import { moveMarker } from '../core/textchange.js';
import { createConfig } from './ui/config.js';
import { createProviders } from './ui/providers.js';
import { isCaseSensitive, isLoose, looseRegexp, search } from './ui/find.js';
import { createRecent } from './ui/recent.js';
import { children, parentDir } from './storage/browse.js';
import { canonicalName, formatName, insidePath, parseName, LETTER_OF } from '../core/names.js';
import { NetworkUnavailable } from './interface/contract.js';
import { gitDiff, revisionTime } from '../core/gitdiff.js';
import { formatSize } from '../core/bytes.js';
import { withCoding } from '../core/coding.js';
import { attachConfig } from '../core/attach.js';
import { movingWarning } from '../core/moving.js';
import { VERSION } from './version.js';
import { h, kept, sign, signs } from './ui/dom.js';
import { fileTruncates } from '../core/filevars.js';
import { analyze, contents, cycle, showChildren, keepMatch, revealMatch, cycleGlobal, stepFold, diff, ellipsisLines, hiddenLines, reveal, revealContext, withShown, startupFolds, startupIndent, startupLinks, startupOdd, startupLog } from '../core/outline.js';
import { backwardChar, backwardWord, forwardChar, forwardWord, lineEnd as endOfLine, lineStart as startOfLine, moveVertical } from '../core/motion.js';
import { sortEntries } from '../core/sort-entries.js';
import { changeTodoState, loggingOf, notesNeeded, targetFor } from '../core/todo-state.js';
import { cloneSubtree, parseShift } from '../core/clone.js';
import { DEFAULT_TAGS_COLUMN, KEEP_TAGS, recountAbove, changeLevel, newTodoKeyword, cycleTodo, cycleEmptyHeading, cycleEmptyItem, todoTarget, indentItem, insertHeadingAfter, insertHeading, moveItem, moveSubtree, setPriority, setTags, setTitle, stepPriority, resetCheckboxes, checkboxHierarchyFrom, todoStatisticsFrom, updateAncestors, updateStatistics, updateStatisticsAt, toggleCheckbox, updateCookieAt } from '../core/outline-edit.js';
import { parseStringList, formatStringList } from '../core/lisp-list.js';
import { blockedBy, isBlockedEntry } from '../core/dependencies.js';
import { clockIn, clockOut, cancelClock, openClock, inClockedEntry, clockCapture, updateClockLine, parseIntoDrawer, clockMinutes, clockHeading, clockString } from '../core/clock.js';
import { openClocks } from '../core/clock-resolve.js';
import { createClockAway } from './ui/clockaway.js';
import { withScrollbar } from './ui/scrollbar.js';
import { agendaClockReport, dynamicBlocks, updateBlock, updateAllBlocks, clockReport, neededFiles, blockRange } from '../core/clocktable.js';
import { clockDisplay } from '../core/clockdisplay.js';
import { parseFormat as parseDurationFormat, fromMinutes, DEFAULT_FORMAT_TEXT, setUnits as setDurationUnits } from '../core/duration.js';
import { parseTemplates, promptsOf, expand, place, menuAt, templateByKey } from '../core/capture.js';
import { bodyOf, setBody, headerOf, setHeader } from '../core/body.js';
import { MONTH_NAMES, monthGrid, stepMonth, stepTime, weeksOf } from '../core/calendar.js';
import { columnRows, withSums, columnTable, allowedValues, stepValue, editable, setCell, formatText, moveColumn, setAllowed, storeFormat } from '../core/columnview.js';
import { parseArchiveLocation, archiveFinished, archiveSubtree, archiveLocationOf, ARCHIVE_CONTEXT, checkTarget, newChild, archiveToSibling, listTargets, parseRefileSettings, RefileCache, refile, refileMessage, toggleArchiveTag } from '../core/refile.js';
import { isEffort, effortMinutes } from '../core/effort.js';
import { adaptIndentationFrom, deleteProperty, drawerOf, fileDrawerOf, insertPropertyDrawer, pairsIn, propertiesOf, propertyFormatFrom, propertyNames, setProperty } from '../core/properties.js';
import { dropHeading } from '../core/dragheading.js';
import { splitLines } from '../core/parse.js';
import { createOutlineDrag } from './ui/outline-drag.js';
import { armoredOf, cryptHeadings, isEncrypted, plainOf, withDecrypted, withEncrypted, withoutDecrypted } from '../core/crypt.js';
import { PgpError, decryptToText, encryptSymmetric } from '../core/openpgp.js';
import { withCrypt } from './storage/crypt.js';
import { fileCategory, filePriorities, loadSetups, withSetups } from '../core/setupfile.js';
import { DEFAULT_FORMATS, parseAgendaSettings, phoneCells, phoneColumns } from '../core/prefix.js';
import { parseExtraMenu } from '../core/extra-menu.js';
import { cutSubtree, subtreeAt, pasteSubtree } from '../core/subtree.js';
import { completionAt, completeWith } from '../core/complete.js';
import { visibleHeading, sameLevelHeading, upHeading, toggleComment, structureTemplate, STRUCTURE_TEMPLATES } from '../core/headmotion.js';
import { tabRegion } from '../core/indentline.js';
import * as lists from '../core/lists.js';
import { undoInRegion } from '../core/undoregion.js';
import { NONE as NO_ARG, argLabel, argValue, pressDigit, pressU } from '../core/universal.js';
import { defineFunctions, calendarStyle } from '../core/diary.js';
import { agenda, searchView, stuckView, tagsView, todoList, dayHead } from '../core/agenda.js';
import { isSecureUrl } from './storage/secure-url.js';
import { dragEntry, diaryLine, entryTextLines, limitRange } from '../core/agenda-extra.js';
import { moonPhases, phaseLine } from '../core/moon.js';
import { innerEdge, pickEdge, specialEdges } from '../core/lineedge.js';
import { exporterSettings, filesNamed, parseCommands, runCommand as runAgendaCommand, readValue, startOf, withPresets } from '../core/blocks.js';
import { filterActive, filterLabel, noFilter, parseEffort, parseSigned } from '../core/agenda-filter.js';
import { holidayList } from '../core/holidays.js';
import { diffBufferText } from '../core/udiff.js';
import * as rect from '../core/rect.js';
import { diffFaces, nextHunk, prevHunk, nextFile, prevFile, killHunk, killFile } from '../core/diffmode.js';
import { asksEach, startReplace } from '../core/replace.js';
import { sparseTree, dateSparse, deadlineSparse, contextDetail } from '../core/sparse.js';
import { formatCounter, lineStartsIn } from '../core/kmacro.js';
import { formatEdit, parseEdit, parseKeys, keyLine, stepsOf, unitsOf, keysText, singleSteps, joinSteps } from '../core/edmacro.js';
import { bufferListText, sortBuffers, BUFFER_LIST_TITLE } from '../core/buflist.js';
import { tagGroupState } from '../core/taggroups.js';
import { user, formatHeading, timePrefill, addLogEntry, completeRepeat, dropClosed, formatStamp, logLine, planningStamp, removePlanning, replacePlanning, setClosed, insertStamp, parseDate, planningDate, setPlanning, shiftStamp, stampAt, toggleStampType, evaluateRange } from '../core/timestamp.js';
import { createMinibuffer } from './ui/minibuffer.js';
import { complete as dabbrevComplete, expand as dabbrevExpand } from '../core/dabbrev.js';
import { caseWords, headingKill, killLines, killWord, openLine, swapCharsAt, transposeChars, transposeWords, yankText } from '../core/wordedit.js';
import { alignTagsAfterEdit, backToIndentation, deleteBlankLines, deleteBackward, deleteForward, deleteHorizontalSpace, deleteIndentation, joinRegion, justOneSpace, newlineAtPoint, transposeLines, zapToChar, returnAtPoint } from '../core/spacekeys.js';
import { backwardList, backwardSexp, backwardUpList, downList, forwardList, forwardSexp, killSexp, markSexp, transposeElement } from '../core/sexpkeys.js';
import { backwardElement, backwardSentence, forwardElement, forwardSentence } from '../core/motionkeys.js';
import { fillParagraph } from '../core/fill.js';
import { expandTemplate } from '../core/tempo.js';
import { tabKey } from '../core/tabkey.js';
import { createFieldKeys } from './ui/fieldkeys.js';
import { dragElement, dragLine, dragLines, elementAt } from '../core/elements.js';
import { duplicateLine, indentLine, killWholeLines, killWholeLine, lineInfo, lineStart, moveLine } from '../core/lines.js';
import { createKillRing } from '../core/killring.js';
import { tagInheritanceFrom } from '../core/inherit.js';
import { agendaRules, keywordText, shownTags, tagsText, weekStart } from '../core/agenda-rules.js';
import { logSpec } from '../core/agenda-log.js';
import { CONTACT_FIELD_KEYS, CONTACT_KEYS } from '../core/contact-keys.js';
import { INFO_COMMANDS, INFO_KEYS } from '../core/info.js';
import { createLineMarks } from './ui/line-marks.js';
import { createDatePrompt } from './ui/date-prompt.js';
import { scrollDate, scrollOf } from '../core/date-prompt.js';
import { CALENDAR_KEYS, CALENDAR_PAD, dateInMonth, dayOfYear, daysBetween, daysIn, diaryDays, isoDate, isoWeek, isoWeeks, markPop, markSwap, moveDate, sayDayOfYear, sayHolidays, sayIsoDate } from '../core/calendar-keys.js';
import { cellPad, CONTACT_PAD, HEADING_PAD, INFO_PAD, itemPad, keysOfPad, LINE_PADS } from '../core/sheet-pads.js';
import { AGENDA_KEYS, AGENDA_PAD, followFile, entryStamp, followEdit, moveEntryDate } from '../core/agenda-keys.js';
import { propertyInheritanceFrom, valuesFor } from '../core/property-get.js';
import { BLOCK_KEYS, HEADING_KEYS, speedCommand, userKeys } from '../core/speedkeys.js';
import * as table from '../core/table.js';
import { userCompare, sortLisp, resetUserCompare } from '../core/sortfn.js';
import * as tblcmd from '../core/tblcmd.js';
import * as tblexport from '../core/tblexport.js';
import { loadInit, printLisp, settingKey } from '../core/init.js';
import { createAlerts, apptEntries, apptTimes, effortLeft, effortText } from '../core/alerts.js';
import { rowShows, rowLisp, lispRow, rowChips, rowKeys, rowVariables } from '../core/setting-lisp.js';
import { AGENDA_ROWS, rowId } from '../core/agenda-rows.js';
import { FLAG_NOTE, unflag, viewFile } from '../core/agenda-write.js';
import { writeSettings } from '../core/agenda-print.js';
import { EXPORT_ROWS } from '../core/export-rows.js';
import { EDIT_ROWS } from '../core/edit-rows.js';
import { createExportLisp } from '../core/export-lisp.js';
import { agendaLisp, agendaLispFrom } from '../core/agenda-skip.js';
import { createLispFiles, mapsEntries, tryLisp } from '../core/lisp-files.js';
import { exportVars } from '../core/export-vars.js';
import { makeLisp, NeedFile } from '../core/elisp.js';
import { createBabel } from './ui/babel.js';
import * as plot from '../core/plot.js';
import { editSettingsFrom, isOn as settingOn, maySplit } from '../core/editsettings.js';
import { hashComment } from '../core/pyindent.js';
import { occurIn } from '../core/occur.js';
import { HI_FACES, hiPattern, hiRanges, nextFace, phraseRegexp, symbolAt } from '../core/hilock.js';
import { insertDrawer } from '../core/drawer.js';
import { orgLooks, faceClass } from '../core/orgfaces.js';
import { editRange, lineAt, project, toFull, toShown, touchedCut, touchedFold } from '../core/projection.js';
import { renderOutline } from './ui/outline-view.js';
import { createImages } from './ui/images.js';
import { exportHtml, exportSettings as documentExportSettings } from '../core/export-html.js';
import { exportLatex } from '../core/export-latex.js';
import { exportAscii } from '../core/export-ascii.js';
import { exportIcs, ICS_DEFAULTS } from '../core/export-ics.js';
import { exportVcard, importVcf } from '../core/vcard.js';
import { listContacts, findContacts, updateContact, addContact, deleteContact, fieldLabel, FIELD_KEYS, COMMON_KEYS, orderKeys, isContactDate } from '../core/contactbook.js';
import { emacsRegexp } from '../core/regexp.js';
import { parseStrategy } from '../core/agenda-sort.js';
import { createSyncing } from './ui/syncing.js';
import { agendaIcs } from '../core/sync-agenda.js';
import { importIcs } from '../core/import-ics.js';
import { ExportError, editScope, expandDocument } from '../core/export-common.js';
import { exportSlides } from '../core/export-slides.js';
import { configurePriority, cookieOf, parseCode, priorityList, inRange, priorityRange } from '../core/priority.js';
import { DEFAULT_GRID, DEFAULT_NOW, parseTimeGrid } from '../core/timegrid.js';
import { attrWidth, drawWidth, imageName, imageTarget, isImagePath, parseActualWidth, startupImages } from '../core/images.js';
import * as plain from '../core/plaintext.js';
import * as defun from '../core/defun.js';
import { commentOrUncomment, fillRegion, hasCommentSyntax, indentRigidly, orgToggleComment } from '../core/regioncmds.js';
import * as lispMode from '../core/lisp-mode.js';
import { TEXT_KEYS, chordOf, createKeymap } from './ui/keys.js';
import { ORG_ONLY, PALETTE, emacsName } from './ui/palette.js';
import { createInfo } from './ui/info.js';
import { createHistory } from './ui/history.js';
import { createLinkCommands } from './ui/linkcmds.js';
import * as F from '../core/footnote.js';
import * as T from '../core/timer.js';
import { createAttach } from './ui/attach.js';
import { inlineNodes, display as scriptDisplay, coloredPieces } from './ui/inline.js';
import { COLOR_GROUPS, COLOR_NAMES, isHex, savedColors, colorStyle, defaultColor } from './ui/colors.js';
import { blocks as sourceBlocks, languageOf as babelLanguage, blockAt as srcBlockAt, callAt as srcCallAt, sha1 } from '../core/babel.js';
import { fontify } from '../core/lisp-font.js';
import { indentLisp } from '../core/lisp-indent.js';
import { weather, weatherLine, forecastUrl, parseForecast, due as weatherDue, DEFAULT_FORMAT as WEATHER_FORMAT } from '../core/weather.js';
import { where as solarWhere, sunriseSunset, timeString, monthSunTimes, dateLabel, localZone } from '../core/solar.js';
import { findId, displayFormat, radioNames } from '../core/links.js';
import { upElement, downElement, linkFrom, elementLines, blockLines, toggleFixedWidth, toggleOrdered, listToSubtree, shiftClock, changeNumber, visibleText } from '../core/org-moves.js';
import { readForms } from '../core/lisp-read.js';
import { createGodControl } from './ui/godcontrol.js';
import { createKeyRouter } from './ui/keyrouter.js';
import { remapLine } from '../core/linemap.js';
import { differences, compose, defaultPick } from './storage/conflict.js';
import { createFieldTarget, createTextTarget, createOutlineTarget, createInfoTarget } from './ui/godtargets.js';
import { followViewport, keyboardSize } from './ui/viewport.js';
import { partsOfInfo } from '../core/info-file.js';
import { openIdbKv } from './storage/kv-idb.js';
import { createManualStore, manualFrom, textOf } from './ui/manual-store.js';
import { createPromptPlace } from './ui/promptplace.js';
import { askVersion, watchUpdates } from './ui/update.js';
import { exportSettings, importSettings, inspectSettingsFile, settingsFileName, SettingsFileError } from '../core/settings-file.js';

const $ = (id) => document.getElementById(id);
// Sheets stop above the message line, so a message such as "Note stored" stays visible while one is open, and above a question asked from one.
const promptPlace = createPromptPlace({ layer: $('layer'), bar: $('findbar'), list: $('completions'), message: $('message') });

/** Puts the given content in a panel, leaving out anything empty. */
/** Set by the x on a sheet: the sheets that would open next to continue the chain do not. Cleared by the next tap or key. */
let dismissed = false;
for (const ev of ['pointerdown', 'keydown']) document.addEventListener(ev, () => { dismissed = false; }, true);

function put(sheet, ...kids) {
  let all = kept(kids);
  const head = all[0]?.tagName === 'H2' ? h('div', { class: 'head' }, all[0], h('button', { class: 'dismiss', 'aria-label': 'Dismiss', onclick: () => sheet.dismiss?.() }, '×')) : null;
  if (head) all = all.slice(1);
  // The buttons at the bottom stay put; only what is above them scrolls. A row holding just Cancel is left out: the x says the same.
  let row = all[all.length - 1]?.classList?.contains('row') ? all.pop() : null;
  // A sheet with an x needs no Cancel: the x says the same. Without an x, Cancel, when a row has it beside other buttons, is always the first one (the left).
  if (row && head) { for (const c of [...row.children].filter((x) => x.textContent === 'Cancel')) c.remove(); if (!row.children.length) row = null; }
  if (row) { const c = [...row.children].find((x) => x.textContent === 'Cancel'); if (c && row.firstChild !== c) row.prepend(c); }
  // A setting's sheet has [‹ Emacs][Reset][Help][Save]: Help opens the Info entry for the setting
  if (row && head && [...row.children].some((b) => b.textContent === '‹ Emacs') && row.children.length >= 2) {
    const title = head.firstChild.textContent;
    row.insertBefore(h('button', { onclick: () => settingHelp(title) }, 'Help'), row.lastElementChild);
  }
  sheet.replaceChildren(...[head, h('div', { class: 'body' }, ...all), row].filter(Boolean));
  sheet.classList.add('bodied');
  for (const m of sheet.querySelectorAll('.arow > .ameta')) m.parentElement.classList.add('withmeta');
  if (head) sheet.setAttribute('aria-label', head.firstChild.textContent.trim()); // a sheet drawn again later (a listing that arrived) keeps its own name
  for (const b of sheet.querySelectorAll('button')) if (b.textContent === 'Cancel') b.classList.add('cancel');
}

const bridge = await connectBridge(window);
const PLATFORM = { android: 'Android', ios: 'iOS' }[bridge?.info.platform] ?? null; // of the native app; null in a browser
const vault = bridge ? await shellSecrets({ call: bridge.call, store: localStorage, place: bridge.info.platform === 'ios' ? 'keychain' : 'keystore' }) : browserSecrets(localStorage); // the tokens and passwords
const config = createConfig(localStorage, vault);
const { providers, rebuild } = await createProviders({ config, indexedDB, env: window, isOnline: () => navigator.onLine, log: (t) => dlog(t, 'github') });
const app = bridge ? createNativeInterface({ providers, bridge, env: window }) : createBrowserInterface({ providers, env: window });
/** The encodings of the files that are not plain UTF-8, by name. */
const CODINGS_KEY = 'serita.codings';
const codingsKept = { all: () => JSON.parse(localStorage.getItem(CODINGS_KEY) ?? '{}'), get: (name) => codingsKept.all()[name] ?? null, set(name, coding) { const all = codingsKept.all(); if ((all[name] ?? null) === coding) return; if (coding) all[name] = coding; else delete all[name]; localStorage.setItem(CODINGS_KEY, JSON.stringify(all)); } };
app.storage = withCoding(app.storage, { kept: codingsKept, ask: ({ name, coding, chars }) => ask('Encoding', `${shortName(name)} is ${coding}, which has no ${chars.slice(0, 5).join(' ')}${chars.length > 5 ? ' and others' : ''}. Save it as UTF-8?`, [{ label: 'No', value: false }, { label: 'Yes', value: true, primary: true }]) });
app.storage = withCrypt(app.storage, ({ name, encrypting, retry }) => cryptPassphrase(encrypting, { file: name.replace(/^.*[:/]/, ''), retry })); // names ending in .gpg are read decrypted and written encrypted
app.storage = withSetups(app.storage, { report: (what) => setupProblem(what), updated: () => render() }); // a file comes with the #+SETUPFILE: files it names
/** What Emacs says about a setup file it cannot read: once for each, until the settings are read again (C-c C-c on a #+ line). */
const setupSaid = new Set();
function setupProblem(what) { if (!setupSaid.has(what)) { setupSaid.add(what); message(what, true); } }
const session = createSession({ app, openArchived: () => openArchived(), alignTables: () => setting('org-startup-align-all-tables') === 't', onEdit: (b, text) => rememberEdit(b, text) });
const recent = createRecent(localStorage);

const editor = $('editor');
const scroller = $('scroller'); // the one thing that scrolls: the text area, the highlight layer and the cursor-line tint all sit in it, so they move together
let shownId = null;
let previousId = null; // the tab shown before this one: the default of C-x b and C-x k's other buffer
const places = createHistory(); // where Back returns to
let cur = null;        // what the views show now: { id, a (the outline), proj (the Emacs view's projection) }
let pendingSel = null; // where the cursor goes after the next render, in the real text

// ---- The init file's settings: what the init file sets wins over the Settings screens ----------------------------------------------

const INIT_RESULT = 'serita.init';
const INIT_TRUST = 'serita.trust';
const EMPTY_INIT = { settings: {}, report: [], files: [], at: null };
let initResult = localStorage.getItem(INIT_RESULT) === null ? EMPTY_INIT : JSON.parse(localStorage.getItem(INIT_RESULT));
defineFunctions(initResult.functions ?? '');
agendaLispFrom(() => ({ functions: initResult.functions ?? '', forms: initResult.exports ?? '' }));
const settingsNow = () => ({ ...config.settings(), ...initResult.settings });
const setting = (k) => settingsNow()[k];
Object.defineProperties(user, { login: { get: () => setting('user-login-name') ?? '' }, full: { get: () => setting('user-full-name') ?? '' } });
const fromInit = (k) => k in initResult.settings;
calendarStyle.of = () => dateStyle();
tagInheritanceFrom(() => [setting('org-use-tag-inheritance'), setting('org-tags-exclude-from-inheritance')]);
checkboxHierarchyFrom(() => setting('org-checkbox-hierarchical-statistics') !== 'nil');
propertyFormatFrom(() => setting('org-property-format'));
propertyInheritanceFrom(() => setting('org-use-property-inheritance'));
editSettingsFrom((name) => { // #+STARTUP: odd and oddeven of the file in front come before the setting
  const odd = name === 'org-odd-levels-only' ? startupOdd(currentBuffer()?.text ?? '') : null;
  return odd === null ? setting(name) : odd ? 't' : 'nil';
});
table.tableSettingsFrom(() => ({ increment: setting('org-table-copy-increment') === 'nil' ? false : Number(setting('org-table-copy-increment')) || true, fraction: setting('org-table-number-fraction') ? Number(setting('org-table-number-fraction')) : 0.5, jump: setting('org-table-tab-jumps-over-hlines') !== 'nil' }));
adaptIndentationFrom(() => setting('org-adapt-indentation'));
todoStatisticsFrom(() => {
  const v = setting('org-provide-todo-statistics') || 't';
  return { hierarchical: setting('org-hierarchical-todo-statistics') !== 'nil', provide: ['t', 'nil', 'all-headlines'].includes(v) ? v : v.split(/\s+/), column: tagsColumn() };
});
/**
 * What the line format puts before the title of an agenda row: only the parts the entry has, so no entry makes room for another's. On a wide
 * screen they stand before the title, the category as wide as the longest one; on a phone they are a line above it (app.css, .ameta).
 */
function rowParts(cols, e, icons, late) {
  const parts = phoneCells(cols, e, icons).map((t, i) => [cols[i], t]).filter(([c, t]) => (c.spec === 'l' ? t : t.trim()));
  if (!parts.length) return null;
  const level = parts.find(([c]) => c.spec === 'l')?.[1].length ?? 0;
  return h('span', { class: `ameta${level && parts.length === 1 ? ' level' : ''}`, style: `--level:${level}` }, parts.map(([c, t]) => h('span',
    { class: `acol${c.spec === 't' && late ? ' late' : ''}${c.spec === 'l' ? ' level' : ''}`, style: c.spec === 'c' || c.spec === 'i' ? `--width:${c.width}ch` : null }, t)));
}

/** The view a buffer opens in: the one chosen last, the Document view until one is. An empty new buffer opens as text (app/ui/session.js), since the Document view has nothing to tap there. */
const newView = () => (setting('view.mode') === 'text' ? 'text' : 'outline');
/** The view of a buffer: each keeps its own. A source edit buffer and one that is not Org are always drawn as text. */
const viewMode = (id = shownId) => { const b = session?.state().buffers.find((x) => x.id === id); return (b?.view ?? newView()) === 'outline' && !babelUI?.inEdit(id) && (b?.mode ?? 'org') === 'org' ? 'outline' : 'text'; };
/** The major mode of the shown buffer; the Document view and Org's folding belong to Org buffers only. */
const bufferMode = () => session?.state().buffers.find((x) => x.id === shownId)?.mode ?? 'org';
const openArchived = () => setting('org-cycle-open-archived-trees') === 't';
const imageShow = new Map(); // buffer id -> { on, linked }: what C-c C-x C-v chose for that buffer
const imagesOn = (b) => imageShow.get(b.id)?.on ?? startupImages(b.text) ?? setting('org-startup-with-inline-images') === 't';
const remoteImages = () => ['download', 'cache'].includes(setting('org-display-remote-inline-images'));
/** What C-c C-x \ chose for a buffer, until the app is opened again; without it the setting counts. */
const entityDisplay = new Map();
const prettyEntities = () => entityDisplay.get(currentBuffer()?.id) ?? setting('org-pretty-entities') === 't';
const hideMarkers = () => setting('org-hide-emphasis-markers') === 't';
const hideStars = () => setting('org-hide-leading-stars') === 't';
const wrapCells = () => setting('org-table-widget-wrap-columns') !== 'nil'; // on, as in the org-table-widget package
/** The buffers whose tables show row and column numbers (C-c }), for this session only. C-c { is one switch for all buffers, as in Emacs. */
const numbered = new Set();
let formulaDebug = false;
/** The font size of a table in the Document view in pixels, or null for Auto (one pixel under the text size). */
const tableFontSize = () => { const n = Number(setting('org-table-widget-font-size')); return n >= TEXT_SIZES.min && n <= TEXT_SIZES.max ? Math.round(n) : null; };
/** The space above and below the text in each table row, 0 to 16 pixels. */
const tableRowSpacing = () => Math.min(16, Math.max(0, Math.round(Number(setting('org-table-widget-row-spacing'))) || 0));
const zebraRows = () => setting('org-table-widget-zebra-stripe') === 't';
/** The share of the screen width a table may use, from 0.3 to 1; 1 unless set. */
const widthFraction = () => { const f = Number(setting('org-table-widget-max-width-fraction')); return f >= 0.3 && f <= 1 ? f : 1; };
const linkDisplay = new Map(); // buffer id to the person's M-x org-toggle-link-display, kept until the app closes
/** Whether a link shows its description only: the person's toggle, else what #+STARTUP says, else org-link-descriptive. */
const linksDescribed = (b) => linkDisplay.get(b.id) ?? startupLinks(b.text) ?? setting('org-link-descriptive') !== 'nil';
/** The settings that decide how the Emacs view of an Org buffer looks. */
const lookHow = (b) => ({ descriptive: linksDescribed(b), markers: hideMarkers(), source: setting('org-src-fontify-natively') !== 'nil' });
const indentSetting = () => setting('org-startup-indented') === 't';
const indentOverride = new Map(); // buffer id to the person's toggle of org-indent-mode, kept until the app closes
/** org-indent-mode for a buffer: the person's toggle, else what #+STARTUP says, else org-startup-indented. */
const indentOn = (b) => indentOverride.get(b.id) ?? startupIndent(b.text) ?? indentSetting();
const setView = (mode) => { if (shownId !== null) session.setView(shownId, mode, newView()); config.update({ settings: { 'view.mode': mode } }); };
const tabsOn = () => setting('view.tabs') !== 'false';
const toolRowOn = (mode) => (mode === 'text' ? setting('view.toolRowText') !== 'false' : setting('view.toolRowOutline') === 'true');
const THEMES = ['system', 'light', 'dark'];
const theme = () => (THEMES.includes(setting('view.theme')) ? setting('view.theme') : 'system');
const colorMeta = (mode) => { const n = Object.keys(colorsOf(mode)).length; return n === 0 ? 'Default' : `${n} changed`; };
const colorsOf = (mode) => savedColors(setting(`view.colors.${mode}`));
/** Draws the theme and the person's colors (app/look.js), and keeps them for the next start, which needs them before this file has loaded. */
const applyTheme = () => {
  const look = { theme: theme(), css: colorStyle(colorsOf('light'), colorsOf('dark')) };
  globalThis.seritaLook(look.theme, look.css);
  const kept = JSON.stringify(look);
  if (localStorage.getItem('serita.look') !== kept) localStorage.setItem('serita.look', kept);
};
const FONTS = { monospace: 'ui-monospace, Menlo, Consolas, monospace', 'sans-serif': 'system-ui, sans-serif', serif: 'ui-serif, Georgia, serif', system: 'system-ui, sans-serif' };
const fontChoice = () => setting('view.font') ?? 'monospace';
const fontFamily = () => FONTS[fontChoice()] ?? `"${fontChoice().replace(/["\\]/g, '')}", monospace`;
/** How solid the god-mode pad is, 40 to 100 percent. */
const padOpacity = () => { const n = Number(setting('serita-god-pad-opacity') || 100); return Math.min(100, Math.max(40, Math.round(n) || 100)); };
const paragraphSpacing = () => Math.min(32, Math.max(0, Number(setting('view.paragraphSpacing') ?? 10) || 0));
/** A word setting with the quote of a symbol taken off, or `fallback` when it is not set. */
const tabSetting = (k, fallback) => { const v = setting(k); return v === undefined || v === '' ? fallback : String(v).replace(/^'/, ''); };
const fillColumn = () => { const n = Number(setting('fill-column')); return Number.isInteger(n) && n > 0 ? n : 70; };
/** Where tags go when an edit changes a heading: the tags column, or where they are when org-auto-align-tags is nil. */
const tagsColumn = () => (setting('org-auto-align-tags') === 'nil' ? KEEP_TAGS : fixedTagsColumn());
const fixedTagsColumn = () => { const n = Number(setting('org.tagsColumn')); return Number.isInteger(n) && setting('org.tagsColumn') !== undefined && setting('org.tagsColumn') !== '' ? n : DEFAULT_TAGS_COLUMN; };
const debugWraps = () => setting('view.debugWrap') !== 'false'; // on until it is taken away: most lines are wider than a phone
/** The logs there are to record: [kind, label], by label. */
const LOGS = [['export', 'Export'], ['github', 'GitHub'], ['key', 'Keys'], ['sync', 'Sync']];
/** The kinds being recorded: view.debugLog names them, and true stands for all. None until a box is ticked. */
const logsOn = () => { const v = setting('view.debugLog') ?? ''; return v === 'true' ? LOGS.map(([k]) => k) : LOGS.map(([k]) => k).filter((k) => v.split(' ').includes(k)); };
const beepOn = () => setting('view.beep') !== 'false';
const godCardOn = () => setting('view.godCard') !== 'false';
/** org-log-into-drawer: the drawer's name, or null for none. org-log-repeat: on (time) unless set off. */
/** org-log-note-headings: the headings the init file replaced, by kind. */
const customHeadings = () => { try { return JSON.parse(setting('org-log-note-headings') || '{}'); } catch { return {}; } };
const headingFor = (kind, vars) => formatHeading(kind, { ...vars, now: localNow() }, customHeadings());
/** calendar-latitude, calendar-longitude and calendar-location-name for diary-sunrise-sunset. */
const placeForSun = () => { const n = (k) => (setting(k) !== undefined && setting(k) !== '' && Number.isFinite(Number(setting(k))) ? Number(setting(k)) : null); Object.assign(solarWhere, { lat: n('calendar-latitude'), lon: n('calendar-longitude'), name: setting('calendar-location-name') || null, form: setting('calendar-time-display-form') ? readForms(setting('calendar-time-display-form'))[0] : null }); };

/** %%(org-weather): the saved snapshot, the options of org-weather-format and the units. */
const WEATHER_KEY = 'serita.weather.metric'; // forecasts are kept in Celsius and km/h; the older key held whatever units were set
localStorage.removeItem('serita.weather');
navigator.storage?.persist?.().catch(() => {}); // asks the browser not to clear the saved forecast and files when it is short of space
const placeForWeather = () => {
  if (weather.snapshot === null && localStorage.getItem(WEATHER_KEY) !== null) weather.snapshot = JSON.parse(localStorage.getItem(WEATHER_KEY));
  weather.options = { format: setting('org-weather-format') || WEATHER_FORMAT, temperature: setting('org-weather-temperature-unit'), speed: setting('org-weather-speed-unit') };
};

/** How long a forecast request may take before the screen that waits for it goes on without it. */
const FORECAST_TIMEOUT_MS = 8000;

/** Fetches the forecast when it is due (or `force`), as org-weather-refresh-interval says; a failed fetch keeps the saved one. Returns true when a new forecast arrived. */
async function refreshWeather(force = false) {
  placeForWeather();
  placeForSun();
  if (solarWhere.lat === null || solarWhere.lon === null) return false;
  const hours = Number(setting('org-weather-refresh-interval')) || 0;
  if (!force && !weatherDue(weather.snapshot, hours)) return false;
  try {
    const r = await fetch(forecastUrl({ lat: solarWhere.lat, lon: solarWhere.lon }), { signal: AbortSignal.timeout(FORECAST_TIMEOUT_MS) });
    if (!r.ok) throw new Error(`Open-Meteo answered ${r.status}`);
    weather.snapshot = parseForecast(await r.json(), Date.now());
    localStorage.setItem(WEATHER_KEY, JSON.stringify(weather.snapshot));
    syncSoon('calendar').catch(failure); // a new forecast changes today's weather event
    return true;
  } catch (e) { message(`Weather not refreshed: ${e.message}`, true); return false; }
}

/** The place the sun commands look from; says so when the init file has not set calendar-latitude and calendar-longitude. */
function sunPlace() {
  placeForSun();
  if (solarWhere.lat === null || solarWhere.lon === null) { message('Set calendar-latitude and calendar-longitude in the init file', true); return null; }
  return { lat: solarWhere.lat, lon: solarWhere.lon, zone: localZone, place: solarWhere.name };
}

/** M-x sunrise-sunset: today's times in the echo area; with an argument it asks for the date and starts the message with it. */
async function sunriseSunsetCommand() {
  const withDate = arg !== null;
  const o = sunPlace();
  if (!o) return;
  let day = todayDate();
  if (withDate) {
    const st = await askStamp('', false, false, null, '', 'Date');
    if (st === null) return;
    day = new Date(`${/\d{4}-\d\d-\d\d/.exec(st)[0]}T00:00:00Z`);
  }
  const date = { y: day.getUTCFullYear(), m: day.getUTCMonth() + 1, d: day.getUTCDate() };
  message(`${withDate ? `${dateLabel(date, true)}: ` : ''}${sunriseSunset(date, o)}`);
}

/** M-x calendar-sunrise-sunset-month: a line for each day of the month the Calendar shows (this month when it is not open). */
async function sunMonthCommand() {
  const o = sunPlace();
  if (!o) return;
  const t = todayDate();
  const text = monthSunTimes({ y: calendarState.y ?? t.getUTCFullYear(), m: calendarState.m ?? t.getUTCMonth() + 1 }, o);
  const [title, , ...lines] = text.split('\n');
  await showText(title, lines.join('\n').trimEnd(), text);
}
/** A text to read, with Copy (`copied`, when more than what shows is copied). */
function showText(title, text, copied = text) {
  return panel((sheet, close) => put(sheet, h('h2', {}, title),
    h('textarea', { rows: 14, readonly: 'readonly', spellcheck: 'false', 'aria-label': title, class: 'mono' }, text),
    h('div', { class: 'row' },
      h('button', { onclick: () => { app.clipboard.write(copied).then(() => message('Copied'), () => message('Could not copy to the clipboard', true)); } }, 'Copy'),
      h('button', { onclick: () => close(undefined) }, 'Close'))));
}
/** The first moments of the month before a day's month and of the one two after it: the three months around it. */
const monthsAround = (day) => [-1, 2].map((k) => new Date(day.getUTCFullYear(), day.getUTCMonth() + k, 1).getTime());
/** H in the agenda and M-x list-holidays: the holidays of the three months around a day. */
async function holidaysAround(day) {
  const lines = holidayList(day.getUTCFullYear(), day.getUTCMonth() + 1, holidayOpts()).map((x) => `${dateLabel(x, true)}: ${x.name}`);
  if (!lines.length) { message('No holidays in these three months'); return; }
  await showText('Holidays', lines.join('\n'));
}
/** M in the agenda and M-x lunar-phases: the phases of the moon in the three months around a day, on the clock of the device. */
async function moonAround(day) {
  const lines = moonPhases(...monthsAround(day)).map((p) => { const { date, text } = phaseLine(p); return `${dateLabel(date, true)}: ${text}`; });
  await showText('Phases of the moon', lines.join('\n'));
}
/** i in the agenda: asks what kind of diary entry to make for a day, and adds it at the end of the diary file, which stays unsaved. */
async function diaryEntryDialog(day, given = null, quiet = false) {
  if (!diaryFile()) { message('Set the diary file first (Settings, Emacs, Diary)', true); return false; }
  const date = (d) => ({ y: d.getUTCFullYear(), m: d.getUTCMonth() + 1, d: d.getUTCDate() });
  const kind = given ?? await choose(`Diary entry for ${dateLabel(date(day), true)}`, [['d', 'day', 'This day'], ['w', 'weekly', 'Every week'], ['m', 'monthly', 'Every month'], ['y', 'yearly', 'Every year'], ['a', 'anniversary', 'Anniversary'], ['b', 'block', 'Up to another day'], ['c', 'cyclic', 'Every few days']]
    .map(([key, value, label]) => ({ key, value, label, meta: key })));
  if (!kind) return false;
  const o = { style: dateStyle() };
  if (kind === 'block') {
    const got = await askStamp('', false, false, day, '', 'Last day');
    if (got === null) return false;
    o.end = date(new Date(`${/\d{4}-\d\d-\d\d/.exec(got)[0]}T00:00:00Z`));
  }
  if (kind === 'cyclic') {
    const n = await askText({ prompt: 'Repeat every how many days:', title: 'Every few days', ok: 'Next', inputMode: 'numeric' });
    if (!n) return false;
    if (!/^[1-9]\d*$/.test(n.trim())) { message('Expected a number of days', true); return false; }
    o.every = Number(n);
  }
  const text = await askText({ prompt: 'Diary entry:', title: 'Diary entry', ok: 'Add' });
  if (!text?.trim()) return false;
  const line = `${quiet ? '&' : ''}${diaryLine(kind, date(day), text.trim(), o)}`;
  await inFile(diaryFile(), (b) => session.apply(b.id, { text: `${b.text}${b.text && !b.text.endsWith('\n') ? '\n' : ''}${line}\n` }));
  message(`Added to ${shortName(diaryFile())}: ${line}`);
  return true;
}
/** What i and a letter write at the end of the diary from the Calendar, up to where the text goes; `quiet` puts & before it, so the day is not marked. */
async function diaryStart(kind, at, mark, quiet) {
  const o = { style: dateStyle() };
  if (kind === 'block') {
    if (!mark) throw new Error('No mark set in this buffer');
    const [from, to] = [mark, at].sort((a, b) => Date.UTC(a.y, a.m - 1, a.d) - Date.UTC(b.y, b.m - 1, b.d));
    return `${quiet ? '&' : ''}${diaryLine(kind, from, '', { ...o, end: to })}`;
  }
  if (kind === 'cyclic') {
    const n = await askText({ prompt: 'Repeat every how many days (default nil):', title: 'Every few days', inputMode: 'numeric' });
    if (n === undefined) return null;
    if (!/^[1-9]\d*$/.test(n.trim())) throw new Error('Expected a number of days');
    o.every = Number(n);
  }
  return `${quiet ? '&' : ''}${diaryLine(kind, at, '', o)}`;
}
/** Opens the diary file, with `line` begun at its end when there is one, and the cursor after it. */
async function openDiary(line = null) {
  const name = diaryFile();
  let id = session.state().buffers.find((b) => b.name === name)?.id;
  if (id === undefined) { const opened = await openFile(name); if (!opened.ok) throw new Error(`Diary file ‘${name}’ does not exist`); id = opened.id; }
  session.select(id);
  if (line === null) return;
  session.apply(id, (b => ({ text: `${b.text}${b.text && !b.text.endsWith('\n') ? '\n' : ''}${line}` }))(session.state().buffers.find((b) => b.id === id)));
  placeOffset(currentBuffer().text.length);
}
/** Does something in the buffer of a file, opened when it is not, and comes back to the tab that was in front. */
async function inFile(name, fn) {
  const front = session.state().current;
  let id = session.state().buffers.find((b) => b.name === name)?.id;
  if (id === undefined) { const opened = await openFile(name); if (!opened.ok) throw new Error(`${name} does not exist`); id = opened.id; }
  try { return await fn(session.state().buffers.find((b) => b.id === id)); } finally { if (session.state().current !== front && session.state().buffers.some((b) => b.id === front)) session.select(front); }
}
/** The speed keys of a source block, to pick one. */
async function blockKeyHelp() {
  const pick = await choose('Keys of a source block', BLOCK_KEYS.filter(([, , label]) => label).map(([key, command, label]) => ({ key, label, meta: key, value: command })));
  if (pick) runSpeed(pick);
}
const startupOf = (name) => { const b = currentBuffer(); return b ? startupLog(b.text)[name] : undefined; };
const logDrawer = (text, line) => (text !== undefined && propertiesOf(text, line).find(([k]) => k.toUpperCase() === 'LOG_INTO_DRAWER')?.[1]) || (startupOf('org-log-into-drawer') !== undefined ? startupOf('org-log-into-drawer') : setting('org-log-into-drawer')) || null;
const logRepeatMode = () => { const v = startupOf('org-log-repeat') ?? setting('org-log-repeat'); return v === 'nil' ? 'off' : !v || v === 'time' || v === 't' ? 'time' : 'note'; }; // as Emacs: t is time, any other value is note
/** What a change of TODO state logs through the markers of its keywords (WAIT(w@/!)): the new state's enter mark, else the old state's leave mark. */
const stateMark = (marks, from, to) => marks[to]?.enter ?? marks[from]?.leave ?? null;
/** org-log-done, org-log-reschedule and org-log-redeadline: off, a time stamp, or a note. */
const logMode = (name) => { const v = startupOf(name) ?? setting(name); if (['org-log-reschedule', 'org-log-redeadline', 'org-log-refile'].includes(name) && v && v !== 'nil') return v === 'time' ? 'time' : 'note'; return ['time', 'note'].includes(v) ? v : 'off'; }; // as Emacs: reschedule, redeadline and refile take any value but time as note
const logDoneMode = () => { const v = startupOf('org-log-done') ?? setting('org-log-done'); return !v || v === 'nil' ? 'off' : v === 'note' ? 'note' : 'time'; }; // as Emacs: any other value than note records the time
const restoreOn = () => setting('session.restore') !== 'false';
const lineNumbers = () => setting('view.lineNumbers') === 'true';
/** Whether long lines wrap in the Emacs view, buffer by buffer as in Emacs: the person's toggle, else the file's truncate-lines variable, else org-startup-truncated for an Org buffer; other modes wrap. */
const wrapOn = () => {
  const b = session.state().buffers.find((x) => x.id === shownId);
  if (!b || b.words) return true;
  const cuts = fileTruncates(b.text);
  return b.wrap ?? (cuts === undefined ? b.mode !== 'org' || setting('org-startup-truncated') === 'nil' : !cuts);
};
/** visual-line-mode: long lines wrap at words, and C-a, C-e and C-k keep to the line of the screen. */
const wordsOn = () => !!session.state().buffers.find((x) => x.id === shownId)?.words;
const wrapLisp = () => setting('org-startup-truncated') !== 't'; // the text boxes of the Settings screens
const TEXT_SIZES = { min: 6, max: 32, normal: 16 };
const fontSize = () => Math.min(TEXT_SIZES.max, Math.max(TEXT_SIZES.min, Number(setting('view.fontSize')) || TEXT_SIZES.normal));

let commandNumber = 0;
let commandStart = null;
let messageNumber = 0;
function message(text, isError = false) {
  const el = $('message');
  el.textContent = text;
  el.classList.toggle('error', isError);
  if (el.style.marginTop) promptPlace.settle(); // the line was fitted to a longer message: left so until the frame is drawn, the text behind a sheet slips by that much
  messageNumber = commandNumber;
  if (isError) kmFailed(text);
}
// A message stays until the next command or a tap on its line, errors included: the next key, or a tap on a button or the text.
function startCommand(e) {
  commandNumber++;
  // where the command starts, for undo; what is typed in a field or tapped in a panel belongs to the command that asks
  if (!e?.target?.closest?.('input, textarea:not(#editor), .sheet, .scrim')) commandStart = cur && viewMode() === 'text' && currentBuffer() ? { text: currentBuffer().text, at: cursorOffset(), asked: false } : null;
  if (messageNumber < commandNumber && $('message').textContent && !godControl.literal()) message(''); // "literal" stays while it is on
}
document.addEventListener('keydown', (e) => { if (!['Shift', 'Control', 'Alt', 'Meta', 'CapsLock', 'Escape'].includes(e.key)) startCommand(e); }, true);
document.addEventListener('pointerdown', (e) => { if (e.target.closest?.('#message')) message(''); else if (e.target.closest?.('button, #editor, #outline')) startCommand(e); }, true);
// The short tone Emacs gives for an error, a quit or an undefined key. Browsers play sound only after a tap or key press, which has always happened here.
let audio = null;
function beep() {
  kmacro.rang = true;
  if (!beepOn()) return;
  tone();
}
function tone() {
  try {
    audio ??= new AudioContext();
    const osc = audio.createOscillator();
    const gain = audio.createGain();
    osc.frequency.value = 440;
    gain.gain.value = 0.15;
    osc.connect(gain).connect(audio.destination);
    osc.start();
    osc.stop(audio.currentTime + 0.12);
  } catch (e) { console.error(e); }
}
// A change to a read-only buffer stops wherever it is, as in Emacs, and the echo area says so.
const readOnlyStop = (e) => { if (e instanceof ReadOnlyError) { message(e.message, true); return true; } return false; };
// A fixed form like a native application: no pinch-zoom (iOS Safari sends gesture events, desktop browsers zoom on Ctrl+wheel).
for (const g of ['gesturestart', 'gesturechange', 'gestureend']) document.addEventListener(g, (ev) => ev.preventDefault(), { passive: false });
document.addEventListener('wheel', (ev) => { if (ev.ctrlKey) ev.preventDefault(); }, { passive: false });
window.addEventListener('error', (ev) => { if (readOnlyStop(ev.error)) ev.preventDefault(); });
window.addEventListener('unhandledrejection', (ev) => { if (readOnlyStop(ev.reason)) ev.preventDefault(); });
const failure = (e) => message(e?.message ?? String(e), true);

// ---- Panels ---------------------------------------------------------------------------

/**
 * A panel that rises from the bottom over a dimmed screen. `build(sheet, close)` fills it.
 * Resolves with whatever `close` is given; a tap outside, or Escape, closes it with undefined.
 */
/** Where a panel that is drawn again after each change was scrolled to, by name; dropped when the panel is left. */
const scrolls = {};
/** The panel left on the screen, dead to taps and keys, until the one that takes its place is drawn: without it the page behind shows for a moment. */
let leaving = null;
function dropLeaving() {
  const parts = leaving;
  leaving = null;
  for (const x of parts ?? []) x.remove();
}
/** `next(value)` says whether another panel follows when this one closes with that value; this one then stays up until it does. */
function panel(build, { keep = null, next = null } = {}) {
  return new Promise((resolve) => {
    if (dismissed) { resolve(undefined); return; }
    keys.takeKeys();
    const scrim = leaving?.[0] ?? h('div', { class: 'scrim' }); // the shade of a panel that this one takes the place of stays
    let closed = false;
    const sheet = h('div', { class: 'sheet', role: 'dialog', 'aria-modal': 'true', tabindex: '-1' });
    // A sheet with a field takes the focus; when it closes the field that had it comes back, so the keyboard stays as it was.
    const before = document.activeElement;
    const onKey = (e) => { if (e.key === 'Escape' && $('layer').lastElementChild === sheet) { e.stopPropagation(); close(undefined); } };
    // Tab goes round the buttons and fields of the top sheet and never to the page behind it; a sheet that gives Tab a meaning of its own has stopped the key before this.
    const onTab = (e) => {
      if (e.key !== 'Tab' || e.ctrlKey || e.altKey || e.metaKey || e.defaultPrevented || $('layer').lastElementChild !== sheet) return;
      const now = document.activeElement;
      if (now?.closest?.('#findbar, #completions')) return;
      const all = [...sheet.querySelectorAll('button, input, textarea, select, a[href], [tabindex="0"]')].filter((x) => !x.disabled && !x.matches('.keysink, [tabindex="-1"]') && x.getClientRects().length);
      const i = all.indexOf(now);
      const to = e.shiftKey ? (i > 0 ? i - 1 : all.length - 1) : (i + 1) % all.length;
      e.preventDefault();
      all[to]?.focus();
    };
    function close(value) {
      if (closed) return;
      closed = true;
      if (keep) { if (value === undefined) delete scrolls[keep]; else scrolls[keep] = sheet.querySelector('.body')?.scrollTop ?? 0; }
      if (value !== undefined && next?.(value)) {
        leaving = [scrim, sheet];
        if (sheet.contains(document.activeElement)) document.activeElement.blur();
        sheet.inert = true;
      } else { scrim.remove(); sheet.remove(); }
      promptPlace.settle();
      document.removeEventListener('keydown', onKey, true);
      document.removeEventListener('keydown', onTab);
      if (before?.isConnected && /^(INPUT|TEXTAREA|BUTTON)$/.test(before.tagName) && (!document.activeElement || document.activeElement === document.body)) before.focus({ preventScroll: true });
      resolve(value);
    }
    // The x ends the whole chain: the sheets under this one close too, down to an agenda or calendar, which a sheet opened from it does not end.
    sheet.dismiss = () => {
      dismissed = true;
      const open = [...$('layer').querySelectorAll('.sheet')];
      const below = [];
      for (let i = open.indexOf(sheet) - 1; i >= 0 && !open[i].matches('.agenda, .calendar'); i--) below.push(open[i]);
      close(undefined);
      for (const b of below) b.closeSheet?.();
    };
    sheet.closeSheet = () => close(undefined);
    scrim.onclick = () => close(undefined);
    // Pressing a button in a panel leaves focus where it was, so an open keyboard and the cursor stay as they are.
    const keepFocus = (e) => { if (e.target.closest('button')) e.preventDefault(); };
    sheet.addEventListener('pointerdown', keepFocus);
    sheet.addEventListener('mousedown', keepFocus);
    document.addEventListener('keydown', onKey, true);
    document.addEventListener('keydown', onTab);
    if (scrim.isConnected) { leaving[1].replaceWith(sheet); leaving = null; } else $('layer').append(scrim, sheet);
    promptPlace.settle();
    build(sheet, close);
    // With no field in use, so no keyboard to keep, the focus moves into the sheet and a screen reader reads it from its start.
    const behind = promptPlace.waiting() && $('findbar').contains(document.activeElement) && !document.documentElement.classList.contains('keyboard');
    if (behind || (!sheet.contains(document.activeElement) && !/^(INPUT|TEXTAREA)$/.test(document.activeElement?.tagName ?? ''))) sheet.focus({ preventScroll: true });
    // a dialog is named by its heading, so a screen reader says what opened
    sheet.setAttribute('aria-label', sheet.querySelector('h1, h2, h3, .atext')?.textContent.trim() || 'Options');
    if (keep && scrolls[keep]) { const body = sheet.querySelector('.body'); if (body) body.scrollTop = scrolls[keep]; }
  });
}

/** A list of choices. Items are { label, value, meta?, key? }; a `quiet` one has only its key, no row. */
function choose(title, items, { cancel = true, subtitle = null, back = null, buttons = null, cancelInRow = false, beside = [], next = null } = {}) { // `beside`: more buttons after the one that goes back
  return panel((sheet, close) => {
    // A key typed that an item names (item.key) picks it, as in Emacs's capture menu. From a keyboard it is a key press; on the screen keyboard
    // the letter goes to a hidden field that takes the focus from the editor, so an open keyboard stays open and nothing is typed into the text.
    const off = () => document.removeEventListener('keydown', typed, true);
    const pick = (ch) => {
      const it = items.find((x) => x.key === ch);
      if (it) { off(); close(it.value); }
      return !!it;
    };
    const typed = (e) => {
      if (!sheet.isConnected) { off(); return; }
      if (e.ctrlKey || e.metaKey || e.altKey || (e.key.length !== 1 && !(e.key === 'Enter' && !document.activeElement?.closest?.('.sheet button')))) return; // RET on a button that has the focus presses it
      if (pick(e.key)) { e.preventDefault(); e.stopPropagation(); }
    };
    const keyed = items.some((x) => x.key);
    if (keyed) document.addEventListener('keydown', typed, true);
    const keyboardOpen = /^(INPUT|TEXTAREA)$/.test(document.activeElement?.tagName ?? '');
    put(sheet, 
      title ? h('h2', {}, ...[title].flat()) : null,
      subtitle ? h('p', {}, subtitle) : null,
      h('div', { class: 'list' }, items.filter((it) => !it.quiet).map((it) => (it.separator ? h('div', { class: 'sep' }) : it.group ? h('div', { class: 'group' }, it.group) : h('button', { class: `item${it.dim ? ' dim' : ''}${it.node ? ' rev' : ''}${it.chosen ? ' chosen' : ''}`, ...(it.disabled ? { 'aria-disabled': 'true' } : {}), onclick: () => { if (!it.disabled) close(it.value); } },
        ...(it.node ? [it.node] : [h('span', {}, it.label), it.meta ? metaOf(it.meta) : null]))))),
      buttons ? h('div', { class: 'row' }, buttons.map((b) => h('button', { onclick: () => close(b.value) }, b.label)), cancelInRow ? h('button', { onclick: () => close(undefined) }, 'Cancel') : null) : null,
      cancel && !(buttons && cancelInRow) ? h('div', { class: 'row' }, back ? h('button', { onclick: () => close(BACK) }, back) : null, beside.map((b) => h('button', { onclick: () => close(b.value) }, b.label)), h('button', { onclick: () => close(undefined) }, 'Cancel')) : null,
    );
    if (keyed && keyboardOpen) {
      const sink = h('input', { class: 'keysink', 'aria-label': 'Key', autocomplete: 'off', autocapitalize: 'off', autocorrect: 'off', spellcheck: 'false' });
      sink.addEventListener('input', () => { const ch = sink.value.slice(-1); sink.value = ''; if (ch) pick(ch); });
      sheet.append(sink);
      sink.focus({ preventScroll: true });
    }
  }, { next });
}
/** The value at the end of a row. When it is too long for the row it is cut, and an arrow after it stays. */
const metaOf = (text) => (typeof text === 'string' && text.endsWith(' ›') ? h('span', { class: 'meta go' }, h('span', {}, text.slice(0, -2)), h('span', {}, ' ', sign('›'))) : h('span', { class: 'meta' }, ...(typeof text === 'string' && /^›$|✓$/.test(text) ? signs(text) : [text])));
const BACK = Symbol('back');

/** A sheet of one-line fields, [label, value] each, over another sheet; resolves to what they hold. */
function askInSheet(title, fields, help = null) {
  return panel((sheet, close) => {
    const inputs = fields.map(([label, value]) => h('input', { type: 'text', value, 'aria-label': label, autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false' }));
    const done = () => close(inputs.map((x) => x.value));
    for (const x of inputs) x.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); done(); } });
    put(sheet, h('h2', {}, title), help ? h('p', {}, help) : null, ...fields.map(([label], i) => h('div', {}, h('label', {}, label), inputs[i])), h('div', { class: 'row' }, h('button', { class: 'primary', onclick: done }, 'Save')));
    inputs[0].focus();
  });
}

/** A list to pick from by tapping or by typing: the field keeps the items that hold every word typed, RET takes the marked one, and the arrows, C-n and C-p move the mark. `more` stays below the list. The field takes the focus only from another field, so the on-screen keyboard stays as it was; a key pressed on a real keyboard goes to it. */
/** After All links: the web pages that may not have opened, since a browser may allow one new page for a tap. A tap opens one and marks it; the sheet stays. */
function openRestSheet(rows) {
  return panel((sheet) => {
    put(sheet, h('h2', {}, 'Open the other links'), h('div', { class: 'list' }, rows.map((r) => {
      const meta = h('span', { class: 'meta' });
      const row = h('button', { class: 'item', onclick: () => { app.links.open(r.url).catch(failure); mark(); } }, h('span', {}, r.label), meta);
      const mark = () => { row.classList.add('dim'); meta.replaceChildren(...signs('opened ✓')); };
      if (r.opened) mark(); else meta.textContent = r.meta;
      return row;
    })));
  });
}

function chooseTyped(title, items, more = [], { free = false } = {}) { // `free`: RET takes a text that is not in the list, as { typed }
  const typing = /^(INPUT|TEXTAREA)$/.test(document.activeElement?.tagName ?? '');
  return panel((sheet, close) => {
    const input = h('input', { type: 'search', placeholder: 'Search', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', 'aria-label': title });
    const list = h('div', { class: 'list' });
    let shown = [];
    let at = 0;
    const row = (it, on = false) => (it.group ? h('div', { class: 'group' }, it.group) : h('button', { class: `item${on ? ' chosen' : ''}`, onclick: () => close(it.value) }, h('span', {}, it.label), it.meta ? metaOf(it.meta) : null));
    const draw = () => {
      shown = items.filter((it) => matchWords(input.value, it.label));
      at = Math.max(0, Math.min(at, shown.length - 1));
      list.replaceChildren(...(shown.length ? shown.map((it, i) => row(it, i === at)) : [h('p', { class: 'none' }, 'No match')]), ...more.map((it) => row(it)));
      list.querySelector('.chosen')?.scrollIntoView({ block: 'nearest' });
    };
    input.addEventListener('input', () => { at = 0; draw(); });
    sheet.addEventListener('keydown', (e) => {
      const to = e.key === 'ArrowDown' || (e.ctrlKey && e.key === 'n') ? 1 : e.key === 'ArrowUp' || (e.ctrlKey && e.key === 'p') ? -1 : 0;
      if (to) { e.preventDefault(); at += to; draw(); return; }
      if (e.key === 'Enter' && e.target.tagName !== 'BUTTON') { e.preventDefault(); if (shown[at]) close(shown[at].value); else if (free && input.value.trim() !== '') close({ typed: input.value.trim() }); return; }
      if (e.target !== input && e.key.length === 1 && !e.ctrlKey && !e.altKey && !e.metaKey) input.focus();
    });
    put(sheet, h('h2', {}, title), input, list);
    draw();
    if (typing) input.focus();
  });
}

/** A question with buttons. Buttons are { label, value, primary? }; the last one given is not special. */
function ask(title, text, buttons) {
  return panel((sheet, close) => {
    // y and n answer a question of Yes and No
    const yesNo = { y: buttons.find((b) => b.label === 'Yes'), n: buttons.find((b) => b.label === 'No') };
    if (yesNo.y && yesNo.n) {
      const onKeys = (e) => {
        if (!sheet.isConnected) { for (const t of ['keydown', 'beforeinput']) document.removeEventListener(t, onKeys, true); return; }
        const key = e.type === 'keydown' ? e.key : e.data;
        if ($('layer').lastElementChild !== sheet || e.ctrlKey || e.altKey || e.metaKey || !yesNo[key]) return;
        e.preventDefault(); e.stopPropagation(); close(yesNo[key].value);
      };
      for (const t of ['keydown', 'beforeinput']) document.addEventListener(t, onKeys, true);
    }
    put(sheet, h('h2', {}, title), text ? h('p', {}, text) : null,
      h('div', { class: 'row' }, buttons.map((b) => h('button', { class: b.primary ? 'primary' : '', onclick: () => close(b.value) }, b.label))));
  });
}

// ---- Export (C-c C-e) -----------------------------------------------------------------

/** The HTML head setting is a file name when it holds no markup. */
const headIsFile = (v) => v !== '' && !v.includes('<');

/** The text of the HTML head setting: the HTML itself, or the file it names. */
async function htmlHeadText(b) {
  const v = (setting('org-html-head') ?? '').trim();
  if (!headIsFile(v)) return v;
  const name = storageName(b, v);
  const got = name ? await app.storage.read(name).catch(() => null) : null;
  if (!got) throw new Error(`Cannot read the HTML head file ${v}. Settings, Emacs, HTML head`);
  dlog(`read HTML head ${v}`);
  return got.text;
}

function icsOptions() {
  const list = (k, dflt) => { const v = (setting(`org-icalendar-${k}`) ?? '').trim(); return v === '' ? dflt : v === 'nil' ? [] : v.split(/\s+/); };
  const todo = (setting('org-icalendar-include-todo') ?? '').trim();
  const body = (setting('org-icalendar-include-body') ?? '').trim();
  return {
    useScheduled: list('use-scheduled', ICS_DEFAULTS.useScheduled), useDeadline: list('use-deadline', ICS_DEFAULTS.useDeadline),
    includeTodo: todo === '' || todo === 'nil' ? null : todo === 't' ? true : todo,
    includeBody: body === '' || body === 't' ? true : body === 'nil' ? false : Number(body),
    includeSexps: (setting('org-icalendar-include-sexps') ?? '') !== 'nil',
    excludeTags: list('exclude-tags', []),
  };
}

/** A list setting as the Settings screen shows it. */
function icsList(k, dflt) { const v = (setting(`org-icalendar-${k}`) ?? '').trim(); const l = v === '' ? dflt : v === 'nil' ? [] : v.split(/\s+/); return l.length ? l.join(' ') : 'None'; }

/** The agenda files as calendars, one per file, named as the file with .ics. */
async function agendaCalendars() {
  const files = await agendaSources();
  if (!files.length) throw new Error('No agenda files. Settings, Emacs, Agenda files');
  return files.map((f) => ({ name: `${f.name.replace(/\.org$/i, '').replace(/^.*\//, '').replace(/^[a-z]+:/, '')}.ics`, text: exportIcs(f.text, { ...icsOptions(), name: f.name.replace(/\.org$/i, '').replace(/^.*\//, '').replace(/^[a-z]+:/, ''), user: user.full, now: app.clock.now(), timezone: null }) }));
}

/** What the dispatcher remembers between uses, as Emacs does with its last export options. */
const exportChoice = { format: 'html', scope: 'buffer', body: false, visible: false, beside: false, print: false, charset: 'ascii', layout: 'tree', vcard: '3.0' };
const EXPORT_FORMATS = [['html', 'HTML'], ['slides', 'HTML slides'], ['latex', 'LaTeX'], ['ascii', 'Plain text'], ['ics', 'iCalendar (.ics)'], ['ics-agenda', 'iCalendar, agenda files'], ['vcf', 'vCard (.vcf)']];
const CONTACT_LAYOUTS = [['tree', 'Tree'], ['flat', 'Flat']];
const VCARD_VERSIONS = ['3.0', '4.0', '2.1'];
const EXPORT_CHARSETS = [['ascii', 'ASCII'], ['latin1', 'Latin-1'], ['utf-8', 'UTF-8']];
const exportBase = (b) => (b.name ?? b.title ?? 'untitled').replace(/^[a-z]+:/, '').replace(/^.*\//, '').replace(/\.org$/i, '');
/** Files go beside the Org file only on storages that take any file name: GitHub and WebDAV. */
const canSaveBeside = (b) => !!b.name && /^(github|webdav):/.test(b.name);

/** The storage name of a file an include names (already resolved against the including file); null when it is not in the app's own storage. */
function storageName(b, path) {
  if (/^([/~]|[a-z]+:)/i.test(path) || path.startsWith('..')) return null;
  const { provider } = b.name ? parseName(b.name) : { provider: 'local' };
  return formatName(provider, path);
}

/** The reader #+INCLUDE and #+SETUPFILE use: files come only from the app's own storage, relative to the including file. */
async function includeReader(b) {
  const cache = new Map();
  for (let round = 0; round < 10; round++) {
    const missing = new Set();
    const read = (p) => { if (cache.has(p)) return cache.get(p) ?? undefined; missing.add(p); return ''; };
    try { expandDocument(b.text, { readFile: read, base: b.name ? parseName(b.name).path : '' }); } catch (e) { if (!(e instanceof ExportError)) throw e; }
    if (!missing.size) break;
    await Promise.all([...missing].map(async (p) => {
      const name = storageName(b, p);
      let text = null;
      if (name) { try { text = (await app.storage.read(name))?.text ?? null; } catch { text = null; } }
      // A sample document includes the other samples that come with the app.
      if (text === null && !b.name && SAMPLES.some(([f]) => `${f}.org` === p)) { try { const r = await fetch(`examples/${p}`); if (r.ok) text = await r.text(); } catch { text = null; } }
      cache.set(p, text);
      dlog(`read ${p}: ${text === null ? (name ? 'not found' : 'not in the app storage') : 'found'}`);
    }));
  }
  return (p) => cache.get(p) ?? undefined;
}

/** What the app did, for Settings, Debug: the newest 300 lines of each kind (export, key, sync), kept across restarts, and only added to while Record debug log is on. */
const debugLines = JSON.parse(localStorage.getItem('serita.debugLog') ?? '[]');
let debugSaving = null;
const saveDebugLog = () => { clearTimeout(debugSaving); debugSaving = setTimeout(() => localStorage.setItem('serita.debugLog', JSON.stringify(debugLines)), 400); };
function dlog(text, kind = 'export') {
  if (!logsOn().includes(kind)) return;
  const t = new Date();
  debugLines.push({ kind, line: `${t.toTimeString().slice(0, 8)}.${String(t.getMilliseconds()).padStart(3, '0')} ${kind} ${text}` });
  let n = 0;
  for (let i = debugLines.length - 1; i >= 0; i--) if (debugLines[i].kind === kind && ++n > 300) { debugLines.splice(i, 1); break; }
  saveDebugLog();
}

/** Says where an unresolved link is: Org's message names the link but not the line. */
function locateBrokenLink(e, text) {
  const m = /Unable to resolve link: "([^"]*)"/.exec(e.message ?? '');
  if (!m) return e;
  const want = m[1].replace(/^No match for fuzzy expression: /, '');
  const at = text.split('\n').findIndex((l) => l.includes(`[[${want}`) || l.includes(want));
  return new Error(`${e.message.replace(/\n/g, ' ')}${at < 0 ? '' : `, line ${at + 1}`}. #+OPTIONS: broken-links:mark exports it marked.`);
}

/** An export, with the files that the Lisp of its hooks and blocks goes through. */
const runExport = async (b) => runLisp(`${initLisp()}\n${b.text}${babelUI.mapsEntries() ? '\n(org-map-entries)' : ''}`, (files) => exportText(b, files));
async function exportText(b0, reach) {
  let source = await attach.expandLinks(b0.text).catch(() => b0.text);
  if (exportChoice.format === 'ics-agenda') { const files = await agendaCalendars(); return { text: files.map((f) => `${f.name}\n${f.text}`).join('\n'), files, ext: 'ics', type: 'text/calendar' }; }
  // the scope, as lines of the buffer's text
  let subtree = null; let shownLines = null;
  if (exportChoice.scope === 'subtree') {
    const all = source.split('\n');
    subtree = Math.min(kindAtCursor().line, all.length - 1);
    while (subtree >= 0 && !/^\*+[ \t]/.test(all[subtree])) subtree--;
    if (subtree < 0) throw new Error('Not in a subtree');
  }
  if (exportChoice.visible) { const hidden = hiddenLines(analyze(source).foldables, b0.folds); shownLines = new Set(source.split('\n').map((_, i) => i).filter((i) => !hidden.has(i))); }
  const lisp = ['html', 'latex', 'ascii'].includes(exportChoice.format) ? createExportLisp({ functions: initResult.functions ?? '', forms: initResult.exports ?? '' }) : null;
  lisp?.begin(exportChoice.format);
  if (lisp && await tryLisp(reach, [lisp], () => lisp.hasProcessing())) ({ text: source, subtree, visible: shownLines } = await tryLisp(reach, [lisp], () => editScope(source, { subtree, visible: shownLines }, (t) => lisp.beforeProcessing(t))));
  const origin = []; // Babel writes results into a copy of the text: origin[n] is the line of `source` that line n of the copy came from
  const b = { ...b0, text: await babelUI.prepareExport(source, origin, reach) };
  const lines = b.text.split('\n');
  const o = { body: exportChoice.body, user: user.full, report: (what) => dlog(what), readFile: await includeReader(b), base: b.name ? parseName(b.name).path : '', lisp };
  if (subtree !== null) { const n = origin.indexOf(subtree); o.subtree = n < 0 ? Math.min(subtree, origin.length - 1) : n; }
  if (shownLines) {
    let shown = true; // a line Babel wrote in is as visible as the line before it
    o.visible = new Set(lines.map((_, i) => i).filter((i) => { if (origin[i] !== null) shown = shownLines.has(origin[i]); return shown; }));
  }
  if (exportChoice.format === 'ics' || exportChoice.format === 'vcf') {
    let region = lines;
    if (o.subtree !== undefined) { const lvl = /^\*+/.exec(lines[o.subtree])[0].length; let end = lines.length; for (let i = o.subtree + 1; i < lines.length; i++) { const m = /^(\*+)[ \t]/.exec(lines[i]); if (m && m[1].length <= lvl) { end = i; break; } } region = lines.slice(o.subtree, end); }
    const base = o.subtree ?? 0;
    if (o.visible) region = region.filter((_, i) => o.visible.has(base + i));
    const text = region.join('\n');
    if (exportChoice.format === 'vcf') return { text: exportVcard(text, { style: exportChoice.layout, version: exportChoice.vcard }), ext: 'vcf', type: 'text/vcard' };
    return { text: exportIcs(text, { ...icsOptions(), name: exportBase(b), user: user.full, now: app.clock.now(), timezone: null, readFile: o.readFile, base: o.base }), ext: 'ics', type: 'text/calendar' };
  }
  if (exportChoice.format === 'html') {
    const printing = exportChoice.print || documentExportSettings(b.text).print;
    const pagedJs = printing ? await (await fetch('vendor/paged.polyfill.min.js')).text() : undefined;
    const head = await htmlHeadText(b);
    return { text: await tryLisp(reach, [lisp], () => exportHtml(b.text, { ...o, now: app.clock.now(), print: exportChoice.print, pagedJs, head, vars: exportVars(setting) })), ext: 'html', type: 'text/html' };
  }
  if (exportChoice.format === 'latex') return { text: await tryLisp(reach, [lisp], () => exportLatex(b.text, { ...o, now: app.clock.now(), print: exportChoice.print, packages: setting('org-latex-packages-alist') ?? '', vars: exportVars(setting) })), ext: 'tex', type: 'text/x-tex' };
  if (exportChoice.format === 'slides') return { text: exportSlides(b.text, { ...o, user: user.full, now: app.clock.now() }), ext: 'html', type: 'text/html', suffix: '-slides', scripts: true };
  if (exportChoice.format === 'ascii') return { text: await tryLisp(reach, [lisp], () => exportAscii(b.text, { ...o, charset: exportChoice.charset, now: app.clock.now(), vars: exportVars(setting) })), ext: 'txt', type: 'text/plain' };
  throw new Error('Unknown export format');
}

async function exportDispatch() {
  const b = currentBuffer();
  if (!b) return;
  for (;;) {
    const c = exportChoice;
    const pick = await panel((sheet, close) => {
      const row = (label, value, act) => h('button', { class: 'item', onclick: () => close(act) }, h('span', {}, label), metaOf(value));
      put(sheet, h('h2', {}, 'Export'), h('div', { class: 'list' },
        row('Format', `${EXPORT_FORMATS.find((f) => f[0] === c.format)[1]} ›`, 'format'),
        c.format === 'ics-agenda' ? null : row('Scope', c.scope === 'buffer' ? 'Whole buffer' : 'Subtree at cursor', 'scope'),
        c.format === 'slides' || c.format === 'ics' || c.format === 'ics-agenda' || c.format === 'vcf' ? null : row('Body only', c.body ? 'On' : 'Off', 'body'),
        c.format === 'html' ? row('Page numbers for printing', c.print ? 'On' : 'Off', 'print') : null,
        c.format === 'latex' ? row('Print layout', c.print ? 'On' : 'Off', 'print') : null,
        c.format === 'ascii' ? row('Character set', EXPORT_CHARSETS.find((x) => x[0] === c.charset)[1], 'charset') : null,
        c.format === 'vcf' ? row('Contact layout', CONTACT_LAYOUTS.find((x) => x[0] === c.layout)[1], 'layout') : null,
        c.format === 'vcf' ? row('vCard version', c.vcard, 'vcard') : null,
        c.format === 'ics-agenda' ? null : row('Visible part only', c.visible ? 'On' : 'Off', 'visible'),
        canSaveBeside(b) && c.format !== 'ics-agenda' ? row('Save beside the file', c.beside ? 'On' : 'Off', 'beside') : null),
        h('div', { class: 'row' }, h('button', { onclick: () => close(undefined) }, 'Cancel'), h('button', { class: 'primary', onclick: () => close('go') }, 'Export')));
    }, { keep: 'export' });
    if (pick === undefined) return;
    if (pick === 'scope') c.scope = c.scope === 'buffer' ? 'subtree' : 'buffer';
    else if (pick === 'body') c.body = !c.body;
    else if (pick === 'print') c.print = !c.print;
    else if (pick === 'visible') c.visible = !c.visible;
    else if (pick === 'beside') c.beside = !c.beside;
    else if (pick === 'layout') c.layout = c.layout === 'tree' ? 'flat' : 'tree';
    else if (pick === 'vcard') c.vcard = VCARD_VERSIONS[(VCARD_VERSIONS.indexOf(c.vcard) + 1) % VCARD_VERSIONS.length];
    else if (pick === 'charset') c.charset = EXPORT_CHARSETS[(EXPORT_CHARSETS.findIndex((x) => x[0] === c.charset) + 1) % EXPORT_CHARSETS.length][0];
    else if (pick === 'format') { const f = await choose('Format', EXPORT_FORMATS.map(([value, label]) => ({ label, value })), { back: '‹ Export' }); if (f && f !== BACK) c.format = f; }
    else if (pick === 'go') {
      let out;
      // The export runs in one piece and cannot report a percentage; this line says it is working, and the pause lets it be drawn first.
      const started = performance.now();
      message(`Exporting ${b.text.split('\n').length} lines…`);
      dlog(`${EXPORT_FORMATS.find((f) => f[0] === exportChoice.format)[1]}: ${b.name ?? b.title}, ${b.text.split('\n').length} lines, ${b.text.length.toLocaleString('en-US')} characters`);
      await new Promise((r) => setTimeout(r, 30));
      try { out = await runExport(b); } catch (e) { const located = locateBrokenLink(e, b.text); dlog(`failed after ${((performance.now() - started) / 1000).toFixed(1)} s: ${located.message.replace(/\n/g, ' ')}`); failure(located); continue; }
      dlog(`done in ${((performance.now() - started) / 1000).toFixed(1)} s, ${out.text.length.toLocaleString('en-US')} characters`);
      message(`Exported ${out.text.length.toLocaleString('en-US')} characters`);
      const file = out.files ? countOf(out.files.length, 'file', 'files') : `${exportBase(b)}${out.suffix ?? ''}.${out.ext}`;
      const next = await exportPreview(b, out, file);
      if (next !== BACK) return;
    }
  }
}

async function exportPreview(b, out, file) {
  return panel((sheet, close) => {
    // A page is shown as a browser would draw it; LaTeX and other text as it is written.
    const frame = out.ext === 'html' ? h('iframe', { class: 'export-preview', sandbox: out.scripts ? 'allow-scripts' : '', title: file }) : h('pre', { class: 'export-text' }, out.text);
    if (out.ext === 'html') frame.srcdoc = out.text;
    const save = async () => {
      try {
        const name = b.name.replace(/\.org$/i, '') + `${out.suffix ?? ''}.${out.ext}`;
        const r = await app.storage.write(name, out.text);
        if (r.ok === false) throw new Error('Could not save beside the file');
        message(`Saved ${name.replace(/^[a-z]+:/, '')}`);
      } catch (e) { failure(e); }
    };
    const download = async () => {
      try {
        for (const f of out.files ?? [{ name: file, text: out.text }]) {
          if (!await app.files.save(f.name, new Blob([f.text], { type: out.type }))) return;
        }
        message(`Saved ${file}`);
      } catch (e) { failure(e); }
    };
    put(sheet, h('h2', {}, `${EXPORT_FORMATS.find((f) => f[0] === exportChoice.format)[1]} · ${file}`), frame,
      exportChoice.beside && canSaveBeside(b) ? h('p', { class: 'argsaid' }, 'Saving beside the file as well') : null,
      h('div', { class: 'row' },
        h('button', { onclick: () => close(BACK) }, '‹ Back'),
        h('button', { onclick: () => { app.clipboard.write(out.text).then(() => message('Copied'), () => message('Could not copy to the clipboard', true)); } }, 'Copy'),
        h('button', { class: 'primary', onclick: () => { download(); if (exportChoice.beside && canSaveBeside(b)) save(); } }, 'Download')));
  });
}

// ---- Tabs, editor, mode line -------------------------------------------------------------

const currentBuffer = () => session.state().buffers.find((x) => x.id === shownId);

function cursorPosition() {
  const b = currentBuffer();
  if (!cur || !b) return { line: 1, col: 0 };
  const before = b.text.slice(0, toFull(cur.proj, editor.selectionStart));
  const line = before.split('\n').length;
  return { line, col: before.length - (before.lastIndexOf('\n') + 1) };
}

const MODE_LABEL = { org: 'Org', text: 'Text', fundamental: 'Fundamental', 'emacs-lisp': 'ELisp', diff: 'Diff', edmacro: 'Edmacro' };
/** The mode name as Emacs's mode line writes it; ELisp carries /l or /d for lexical or dynamic binding. */
const bufferModeName = (b) => (isBufferList(b) ? 'Buffer Menu' : isOccur(b) ? (occurs.editing ? 'Occur-Edit' : 'Occur') : b.mode === 'emacs-lisp' ? `ELisp${/^[^\n]*-\*-.*lexical-binding:\s*(?!nil)\S/.test(b.text) ? '/l' : '/d'}` : MODE_LABEL[b.mode] ?? 'Org');
const STORAGE_LABEL = { local: 'App storage', device: 'Device', github: 'GitHub', webdav: 'WebDAV' };

/** Where the window is in the text, as Emacs's mode line says it: All, Top, Bot or a percentage. */
function scrollPosition() {
  const max = scroller.scrollHeight - scroller.clientHeight;
  if (max <= 0) return 'All';
  if (scroller.scrollTop <= 0) return 'Top';
  if (scroller.scrollTop >= max - 1) return 'Bot';
  return `${Math.round((100 * scroller.scrollTop) / max)}%`;
}

function renderModeLine() {
  const s = session.state();
  const b = s.buffers.find((x) => x.id === s.current);
  if (!b) { $('modeline').textContent = ''; return; }
  const { line, col } = cursorPosition();
  const at = b.name === null ? null : parseName(b.name);
  const name = at === null ? b.title : `${LETTER_OF[at.provider] ? `${LETTER_OF[at.provider]}:` : ''}${at.path}`;
  const place = b.kind ? info.where(b.kind) : viewMode() === 'outline' ? `Document${narrowed.has(b.id) ? '  Narrow' : ''}` : `${scrollPosition()}  L${line} C${col}${narrowed.has(b.id) ? '  Narrow' : ''}`;
  const base = `${b.readOnly ? (b.dirty ? '%*' : '%%') : (b.dirty ? '**' : '--')}  `;
  const rest = `  (${bufferModeName(b)}${b.words && viewMode() === 'text' ? ' Wrap' : ''})  ${place}${pendingCount > 0 ? `  ${pendingCount} to send` : ''}`;
  const clock = clockModeText();
  const timer = timerModeText();
  $('modeline').replaceChildren(base, h('span', { class: 'buffer-name', role: 'button', title: 'Switch buffer (C-x b)' }, name), rest, ...(clock ? ['  ', h('span', { class: 'clock-string', role: 'button', title: 'Go to the clocked heading' }, clock)] : []),
    ...(timer ? [' ', h('span', { class: 'timer-string', role: 'button', title: 'Stop the timer' }, timer)] : []));
  $('modeline').scrollLeft = 0; // a long line scrolls sideways; a new line starts at its left
  paintBufferList();
}

// The clock string counts up: the mode line is redrawn each minute, and a tap on the string goes to the clocked heading.
setInterval(() => { if (runningClock()) renderModeLine(); }, 60000);
// Pressing the string must not take the focus from the editor (an open keyboard stays open).
$('modeline').addEventListener('mousedown', (e) => { if (e.target.closest?.('.buffer-name, .clock-string, .timer-string')) e.preventDefault(); });
$('modeline').addEventListener('click', (e) => {
  if (e.target.closest?.('.clock-string')) COMMANDS['clock-goto']();
  else if (e.target.closest?.('.buffer-name')) invoke('switch-to-buffer');
  else if (e.target.closest?.('.timer-string')) timerStop(); // a tap stops the timer, as C-c C-x _ does
});

let tabsShown = '';
/** The banner under the tabs: per buffer, what the person is asked about its stored copy; and the stored version each buffer's person chose to keep. */
const staleBars = new Map();
const keptVersion = new Map();

/** What the last drawing showed, to tell that only the folds changed since. */
let foldWatch = null;
/** The marked row of each buffer that is not in front (its line). */
const rowMarks = new Map();
/** Where the cursor (or region) and the scrolling were in each buffer that is not in front: it comes back there, as in Emacs. A buffer not shown before starts at its beginning. */
const spots = new Map();
/**
 * A fold or an unfold shortens the page. Near the end the browser then moves the page up and the heading with it, so the room that is missing is added
 * below the text (and dropped when the view scrolls clear of it, or another buffer or view is shown): the heading stays where it was and the rows below it move.
 */
function holdScroll(el, top) {
  const pad = parseFloat(el.style.getPropertyValue('--fold-pad')) || 0;
  const lost = top - el.scrollTop; // how far the browser moved the page up
  if (lost <= 0.01) return;
  el.style.setProperty('--fold-pad', `${pad + Math.ceil(lost) + 1}px`);
  el.scrollTop = top;
}
for (const el of [scroller, $('outline')]) {
  el.addEventListener('scroll', () => {
    const pad = parseFloat(el.style.getPropertyValue('--fold-pad')) || 0;
    if (pad > 0 && el.scrollTop + el.clientHeight <= el.scrollHeight - pad) el.style.removeProperty('--fold-pad');
  }, { passive: true });
}

function render() {
  occurSync();
  Object.assign(scriptDisplay, { markers: hideMarkers(), entities: prettyEntities(), scripts: prettyEntities() && !['', 'nil'].includes(setting('org-pretty-entities-include-sub-superscripts')), braces: setting('org-use-sub-superscripts') === '{}' || setting('org-use-sub-superscripts') === 'nil' });
  const s = session.state();
  $('tabs').hidden = !tabsOn();
  $('tabs').replaceChildren(...s.buffers.map((b) => h('span', { class: `tab${b.id === s.current ? ' current' : ''}` },
    h('button', { class: 'title', onclick: () => { if (b.id !== shownId) leaveHere(); session.select(b.id); checkChanged(b.id); }, title: b.name ?? b.title }, h('span', { class: 'tname', 'data-name': b.title }, h('span', {}, b.title)), h('span', { class: 'star' }, b.dirty ? ' *' : '')),
    h('button', { 'aria-label': `Close ${b.title}`, onclick: () => closeBuffer(b.id) }, '×'))));
  renderChangeBar();
  const tabKey = `${s.current}\u0000${s.buffers.length}`; // the current buffer's tab is always in view; asking for it makes the browser lay the page out, which is slow on a large file
  if (tabKey !== tabsShown) { tabsShown = tabKey; $('tabs').querySelector('.tab.current')?.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }
  const shown = s.buffers.find((x) => x.id === s.current);
  const mode = viewMode(s.current);
  const scrolling = mode === 'outline' ? $('outline') : scroller;
  const foldsNow = shown ? JSON.stringify(shown.folds) : '';
  const foldOnly = foldWatch !== null && shown && foldWatch.id === shown.id && foldWatch.mode === mode && foldWatch.text === shown.text && foldWatch.folds !== foldsNow;
  const heldTop = scrolling.scrollTop;
  if (!foldOnly && (foldWatch === null || !shown || foldWatch.id !== shown.id || foldWatch.mode !== mode)) { scroller.style.removeProperty('--fold-pad'); $('outline').style.removeProperty('--fold-pad'); }
  // The marked row of the Document view belongs to its buffer and follows the edits of the text.
  if (foldWatch !== null && shown && foldWatch.id === shown.id && foldWatch.text !== shown.text) { const was = foldWatch.text; outlineTarget.remap((l) => remapLine(was, shown.text, l)); }
  else if (foldWatch !== null && foldWatch.id !== shown?.id) { rowMarks.set(foldWatch.id, outlineTarget.mark()); outlineTarget.setMark(shown ? rowMarks.get(shown.id) ?? null : null); }
  foldWatch = shown ? { id: shown.id, mode, text: shown.text, folds: foldsNow } : null;
  const before = cur && cur.id === s.current && editor.value === cur.proj.value
    ? { start: toFull(cur.proj, editor.selectionStart), end: toFull(cur.proj, editor.selectionEnd) } : null;
  const switched = shownId !== s.current;
  if (switched && shownId !== null) {
    previousId = shownId;
    if (cur?.id === shownId && editor.value === cur.proj.value) spots.set(shownId, { start: toFull(cur.proj, editor.selectionStart), end: toFull(cur.proj, editor.selectionEnd), top: ($('outline').hidden ? scroller : $('outline')).scrollTop });
    for (const id of spots.keys()) if (!s.buffers.some((x) => x.id === id)) spots.delete(id);
  }
  const spot = switched ? spots.get(s.current) ?? { start: 0, end: 0, top: 0 } : null;
  shownId = s.current;
  document.documentElement.style.setProperty('--fs', `${fontSize()}px`);
  document.documentElement.style.setProperty('--ff', fontFamily());
  document.documentElement.style.setProperty('--ps', `${paragraphSpacing()}px`);
  document.documentElement.style.setProperty('--pad', String(padOpacity() / 100));
  if (tableFontSize() === null) document.documentElement.style.removeProperty('--tfs'); else document.documentElement.style.setProperty('--tfs', `${tableFontSize()}px`);
  document.documentElement.style.setProperty('--trs', `${tableRowSpacing()}px`);
  applyTheme();
  $('main').classList.toggle('nums', lineNumbers());
  $('main').classList.toggle('nowrap', !wrapOn());
  $('main').classList.toggle('words', wordsOn());
  lineMarks.refresh();
  editor.wrap = wrapOn() ? 'soft' : 'off';
  const special = shown?.kind ?? null; // the *Info* and *Help* tabs are drawn by the Info reader, not the editor
  editor.hidden = mode !== 'text' || special !== null;
  document.body.classList.toggle('textview', !editor.hidden);
  $('outline').hidden = mode !== 'outline' || special !== null;
  $('infopane').hidden = special === null;
  document.body.classList.toggle('infopane', special !== null);
  if (special) $('infopane').replaceChildren(info.element(special));
  $('srcbar').hidden = !(shown && babelUI.inEdit(shown.id));
  for (const id of babelUI.edits()) if (!s.buffers.some((x) => x.id === id)) babelUI.forget(id);
  showBack();
  showExtra();
  godControl.screen.showButton(Boolean(shown));
  // With the god-mode pad shown, tapping the text does not raise the on-screen keyboard; the pad's keyboard button does.
  editor.inputMode = godControl.keyboard.editorInputMode();
  editor.disabled = !shown || special !== null;
  if (special) {
    cur = null;
    editor.value = '';
    $('outline').replaceChildren();
  } else if (shown) {
    const a = shown.mode === 'org' ? analyze(shown.text) : analyze('');
    const proj = project(shown.text, withoutOutsideNarrowing(shown.id, a, hiddenLines(a.foldables, shown.folds)), ellipsisLines(a.foldables, shown.folds), { hideStars: shown.mode === 'org' && hideStars(), indent: shown.mode === 'org' && indentOn(shown), cuts: shown.mode === 'org' ? columnCuts(shown) : null, hides: shown.mode === 'org' && mode === 'text' ? orgLooks(shown.text, lookHow(shown)).map((l) => l.hide) : null });
    cur = { id: shown.id, a, proj };
    if (editor.value !== proj.value || spot) {
      const way = editor.selectionDirection; // the cursor stays at its end of the selection
      if (editor.value !== proj.value) editor.value = proj.value;
      const sel = pendingSel !== null ? { start: pendingSel, end: pendingSel } : before ?? spot;
      if (sel) editor.setSelectionRange(toShown(proj, sel.start), toShown(proj, sel.end), way);
    }
    pendingSel = null;
    if (mode === 'outline') renderOutline($('outline'), { text: shown.text, folds: shown.folds, narrow: narrowRange(shown.id, a), source: sourceLayer(shown.text).rows, tables: { wrap: wrapCells(), zebra: zebraRows(), fraction: widthFraction(), numbers: numbered.has(shown.id), shrunk: (line) => shrunkTables.get(shown.id)?.find((t) => t.at === lineOffset(shown.text, line))?.cols }, on: outlineOn });
  } else {
    cur = null;
    editor.value = '';
    $('outline').replaceChildren();
  }
  renderTools(mode);
  paintOverlay();
  paintOutlineHi();
  paintOutlineHit();
  godControl.paint();
  renderModeLine();
  if (foldOnly) holdScroll(scrolling, heldTop);
  if (spot) scrolling.scrollTop = spot.top;
}

// An edit of the shown text becomes an edit of the real text; a change touching a "..." opens that fold first.
/**
 * Typing in a heading keeps its tags lined up, as in Emacs. While a keyboard is composing a word the text is left alone, since changing it would
 * break the word off; the heading is then lined up when the cursor leaves its line.
 */
let tagsDue = null; // { id, at }: a heading typed in while composing
function tagsAfterTyping(text, pos, e, gone = '') {
  if (bufferMode() === 'org' && /^(?:table-row|table-rule)$/.test(cur.a.nodes[text.slice(0, pos).split('\n').length - 1]?.type ?? '')) { // the bars of a table stay in line
    if (e.inputType === 'insertText' && e.data?.length === 1) return table.typedInField(text, pos);
    if (/^deleteContent(?:Backward|Forward)$/.test(e.inputType ?? '')) return table.deletedInField(text, pos, gone);
    return text;
  }
  if (!/^insert(?:Text|CompositionText)$/.test(e.inputType ?? '') || bufferMode() !== 'org' || !/^\*+ /.test(text.slice(text.lastIndexOf('\n', pos - 1) + 1))) return text;
  if (e.isComposing || e.inputType === 'insertCompositionText') { tagsDue = { id: shownId, at: text.lastIndexOf('\n', pos - 1) + 1 }; return text; }
  return alignTagsAfterEdit(text, pos, tagsColumn());
}
/**
 * What is typed one character after the other is one undo step, up to 21 characters; a line break, a move of the cursor or a command starts a new one, and so
 * do deletions, which join each other (conformance 0.1.263 undo-typed). A word that an on-screen keyboard is still composing stays in its step.
 */
let typingRun = null;
/** The undos in a row: the text the last one left, and how many more of them do again what was undone; null after any other command. */
let undoRow = null;
function joinsTyping(before, after, { added, gone, at, composing }) {
  const kind = added === '' ? 'deleted' : gone === 0 && !added.includes('\n') ? 'typed' : null;
  const run = typingRun?.text === before ? typingRun : null;
  const joins = run !== null && ((composing && run.composing) || (kind !== null && run.kind === kind
    && (kind === 'typed' ? run.at === at - added.length && run.n + added.length <= 21 : (run.at === at || run.at === at + gone) && run.n + gone <= 20)));
  typingRun = kind === null && !composing ? null : { text: after, kind: kind ?? 'typed', at, composing, n: (joins ? run.n : 0) + (added.length || gone) };
  return joins;
}
editor.addEventListener('keydown', (e) => { if (/^(?:Arrow|Page|Home|End)/.test(e.key)) typingRun = undoRow = null; }, true);
editor.addEventListener('pointerdown', () => { typingRun = undoRow = null; }, true);
function alignDueTags() {
  const due = tagsDue;
  if (!due || document.activeElement !== editor || !cur || currentBuffer()?.id !== due.id) return;
  const text = currentBuffer().text; const p = cursorOffset();
  if (text.lastIndexOf('\n', p - 1) + 1 === due.at) return;
  tagsDue = null;
  const next = /^\*+ /.test(text.slice(due.at)) ? alignTagsAfterEdit(text, Math.min(text.length, due.at + 1), tagsColumn()) : text;
  if (next === text) return;
  runEdit(() => ({ text: next }));
  placeOffset(p > due.at ? p + next.length - text.length : p);
}
/** delete-selection-mode nil: what is typed goes in at the cursor and the region stays in the text. */
function keepRegion() { const p = focusPoint(); editor.setSelectionRange(p, p); markOf().active = false; }
// The focus can stay in the text while a sheet is open (the keyboard stays as it was): what is typed then is not for the text behind it.
editor.addEventListener('beforeinput', (e) => { if ($('layer').childElementCount > 0) { e.preventDefault(); e.stopImmediatePropagation(); } });
// Copy and Cut take the text of the file, as M-w and C-w do: a link with its address, a folded heading with what is under it
for (const type of ['copy', 'cut']) editor.addEventListener(type, (e) => {
  if (!cur || editor.selectionStart === editor.selectionEnd || !e.clipboardData) return;
  const real = currentBuffer().text.slice(...editRange(cur.proj, editor.selectionStart, editor.selectionEnd));
  if (real === editor.value.slice(editor.selectionStart, editor.selectionEnd)) return;
  e.preventDefault();
  e.clipboardData.setData('text/plain', real);
  if (type === 'cut') document.execCommand('delete');
});
editor.addEventListener('beforeinput', (e) => { if (!settingOn('delete-selection-mode', true) && editor.selectionStart !== editor.selectionEnd && /^insert/.test(e.inputType ?? '')) keepRegion(); rememberCursor(); });
editor.addEventListener('input', (e) => {
  hit = null;
  lastRepeatable = { self: true };
  lastCycle = null;
  const b = currentBuffer();
  if (!b || !cur) return;
  if (b.readOnly) { const at = editor.selectionStart - (editor.value.length - cur.proj.value.length); editor.value = cur.proj.value; editor.setSelectionRange(at, at); message(`Buffer is read-only: #<buffer ${b.title}>`, true); return; }
  const d = diff(cur.proj.value, editor.value);
  if (touchedCut(cur.proj, d.from, d.to)) { const at = toFull(cur.proj, d.from); expandColumnAt(at); placeOffset(at); return; }
  const open = touchedFold(cur.proj, d.from, d.to, d.insert);
  let [from, until] = editRange(cur.proj, d.from, d.to);
  if (d.from === d.to && b.text[from - 1] === '|' && b.text[from] === ' ' && touchedCut(cur.proj, d.from, d.from + 1)) until = from += 1; // typed at the … of a shrunk column: before its text, not on the bar
  // among equal characters the difference does not say which one was typed or deleted: the cursor does
  const back = d.from + d.insert.length - editor.selectionStart;
  const alike = back > 0 && editor.selectionStart === editor.selectionEnd && /^(.)\1*$/.test(editor.value.slice(editor.selectionStart, d.from + d.insert.length) + (d.insert || b.text.slice(from, from + 1)));
  pendingSel = from + d.insert.length - (alike ? back : 0);
  let typed = b.text.slice(0, from) + d.insert + b.text.slice(until);
  const fresh = fieldFresh?.text === b.text && fieldFresh.at === pendingSel - 1 && e.inputType === 'insertText' && e.data?.length === 1 && e.data !== '|' && setting('org-table-auto-blank-field') !== 'nil' ? table.replacedField(typed, pendingSel) : null;
  fieldFresh = null;
  if (fresh) { typed = fresh.text; pendingSel = fresh.pos; } else typed = tagsAfterTyping(typed, pendingSel, e, b.text.slice(from, until));
  markFollows(b.text, typed);
  asRaw(() => session.setText(b.id, typed, joinsTyping(b.text, typed, { added: d.insert, gone: d.to - d.from, at: pendingSel, composing: e.isComposing || e.inputType === 'insertCompositionText' })));
  if (open !== null) { // the heading shows its text, and what is under it stays folded, as Emacs's reveal leaves it (conformance 0.1.262 t01967, t02010)
    const now = currentBuffer();
    const at = analyze(now.text).foldables; const h = at.find((x) => x.line === open && !x.isDrawer);
    const folds = { ...now.folds }; delete folds[open];
    if (h) for (const x of [...h.children ?? [], ...at.filter((d) => d.isDrawer && d.line > h.line && d.line < h.bodyEnd)]) if (x.end > x.line + 1) folds[x.line] ??= 'all';
    session.setFolds(b.id, folds);
  }
});
editor.addEventListener('click', () => { lastCycle = null; });
document.addEventListener('selectionchange', () => { if (bufferListDrawn !== null) paintBufferList(); if (tagsDue) alignDueTags(); if (document.activeElement === editor && regionForPaint()) paintOverlay(); });
window.addEventListener('resize', () => paintOverlay());
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => render());

// The layer behind the text: line numbers and the search match. It lays out its lines exactly as the editor does.
let hit = null;
const sparseMarks = new Map(); // buffer id to what a sparse tree matched there ({ line, from, to } in the real text), shown in the highlight color until C-c C-c
const marksNow = () => sparseMarks.get(shownId) ?? [];
/** org-src-fontify-natively: for each line of the text that is in a source block, how to draw it ({ line: its class, spans: the colored ranges of an Emacs Lisp line }). */
let sourceLayerMemo = { key: null, layer: null };
function sourceLayer(text) {
  const on = setting('org-src-fontify-natively') !== 'nil';
  const key = `${on}\u0000${text}`;
  if (sourceLayerMemo.key === key) return sourceLayerMemo.layer;
  const rows = new Map();
  let colored = false;
  if (/#\+begin_/i.test(text)) {
    const lines = text.split('\n');
    for (const b of sourceBlocks(text)) {
      rows.set(b.begin, { line: 'tv-blockline' }); rows.set(b.end, { line: 'tv-blockline' });
      const lisp = on && babelLanguage(b.lang) === 'emacs-lisp';
      const spans = lisp ? fontify(lines.slice(b.begin + 1, b.end).join('\n')) : [];
      colored ||= lisp;
      for (let r = b.begin + 1; r < b.end; r++) rows.set(r, { line: 'tv-block', spans: spans[r - b.begin - 1] ?? [] });
    }
    for (let r = 0; r < lines.length; r++) { // every other block has the begin and end line faces; example and export blocks also the block background
      const m = !rows.has(r) && /^[ \t]*#\+begin_(\S+)/i.exec(lines[r]);
      if (!m) continue;
      const end = lines.findIndex((l, n) => n > r && new RegExp(`^[ \\t]*#\\+end_${m[1].replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i').test(l));
      if (end < 0) continue;
      rows.set(r, { line: 'tv-blockline' }); rows.set(end, { line: 'tv-blockline' });
      if (/^(example|export)$/i.test(m[1])) for (let n = r + 1; n < end; n++) rows.set(n, { line: 'tv-block', spans: [] });
      r = end;
    }
  }
  sourceLayerMemo = { key, layer: { rows, colored } };
  return sourceLayerMemo.layer;
}
/** emacs-lisp-mode: every line colored by the Lisp font-lock rules. */
let lispLayerMemo = { text: null, layer: null };
/** The rows of a Diff buffer, each with the class of its face. */
let diffLayerMemo = { text: null, layer: null };
function diffLayer(text) {
  if (diffLayerMemo.text === text) return diffLayerMemo.layer;
  const rows = new Map();
  diffFaces(text).forEach((f, r) => rows.set(r, { line: `df-${f.line}`, spans: f.spans.length ? f.spans : undefined }));
  diffLayerMemo = { text, layer: { rows, colored: false } };
  return diffLayerMemo.layer;
}
/** The keys of a read-only Diff buffer: n, TAB and M-n go to the next hunk, p and M-p to the previous, N and M-N to the next file, P and M-P to the previous, q closes it. True when the key was one of them. */
const DIFF_MOVES = {
  n: [nextHunk, 'No next hunk'], TAB: [nextHunk, 'No next hunk'], 'M-n': [nextHunk, 'No next hunk'],
  p: [prevHunk, 'No previous hunk'], 'M-p': [prevHunk, 'No previous hunk'],
  N: [nextFile, 'No next file'], 'M-N': [nextFile, 'No next file'],
  P: [prevFile, 'No previous file'], 'M-P': [prevFile, 'No previous file'],
};
/** The character a key press stands for when it is quoted: C-a is 1, TAB 9, RET a newline (the text area cannot hold a carriage return), ESC 27, DEL 127; null for a key that is not a character. */
function quotedCode(e) {
  const named = { Tab: 9, Enter: 10, Escape: 27, Backspace: 127 };
  if (e.altKey || e.metaKey) return null;
  if (e.key in named) return named[e.key];
  if ([...e.key].length !== 1) return null;
  if (!e.ctrlKey) return e.key.codePointAt(0);
  const c = e.key.toUpperCase();
  if (/^[@-_]$/.test(c)) return c.charCodeAt(0) - 64;
  if (c === ' ') return 0;
  if (c === '?') return 127;
  return null;
}
/** The *Buffer List*: the tabs it lists in row order, and the rows marked D (delete) or S (save). */
let bufferListIds = [];
let bufferListRows = []; // the buffers as they were when the list was made
function isBufferList(b) { return Boolean(b) && b.title === BUFFER_LIST_TITLE && b.name === null && b.readOnly; }
const bufferListMarks = new Map();
let bufferListLook = { files: false, sort: null, buried: [] }; // T, S and b: files only, the column the rows are sorted by, and the buffers moved to the end
function showBufferList(line = null, from = currentBuffer().id) {
  const { files, sort, buried } = bufferListLook;
  const open = session.state().buffers.filter((b) => (b.title !== BUFFER_LIST_TITLE || b.name !== null) && (!files || b.name !== null));
  const last = (b) => buried.indexOf(b.id);
  const listed = [...open.filter((b) => last(b) < 0), ...open.filter((b) => last(b) >= 0).sort((a, b) => last(a) - last(b))];
  const all = sort ? sortBuffers(listed.map((b) => ({ ...b, size: b.text.length })), from, sort.col, sort.desc) : listed;
  bufferListIds = all.map((b) => b.id);
  bufferListRows = all.map((b) => ({ id: b.id, title: b.title, name: b.name, size: b.text.length, dirty: b.dirty, readOnly: b.readOnly, mode: b.kind ? 'Info' : MODE_LABEL[b.mode] ?? 'Org', from: b.id === from }));
  for (const id of [...bufferListMarks.keys()]) if (!bufferListIds.includes(id)) bufferListMarks.delete(id);
  session.openReadOnly(BUFFER_LIST_TITLE, bufferListText(all.map((b) => ({ id: b.id, title: b.title, name: b.name, size: b.text.length, dirty: b.dirty, readOnly: b.readOnly, mode: b.mode })), from, bufferListMarks), { passing: true });
  render();
  const lines = currentBuffer().text.split('\n');
  const row = Math.min(Math.max(line ?? Math.max(1, bufferListIds.indexOf(from) + 1), 1), Math.max(1, bufferListIds.length));
  const at = toShown(cur.proj, lines.slice(0, row).reduce((n, l) => n + l.length + 1, 0));
  editor.setSelectionRange(at, at); showCaret(at); renderModeLine();
}
let bufferListFrom = null;
/** Goes to the buffer of a row of the list. */
function openListed(id) {
  if (id === undefined) { message('No buffer on this line', true); return; }
  if (!session.state().buffers.some((b) => b.id === id)) { message('That tab is closed; g refreshes the list', true); return; }
  session.select(id);
  render();
}
/** The row of the list the cursor is on; 0 is the line that names the columns. */
const bufferListRow = () => currentBuffer().text.slice(0, cursorOffset()).split('\n').length - 1;
/** The rows of the *Buffer List* on a narrow screen, drawn from the list's text and marks: a tap on a name opens it, s and d mark it. The cursor and the keys stay those of the text. */
let bufferListDrawn = null;
function paintBufferList() {
  const b = currentBuffer();
  const on = isBufferList(b);
  document.body.classList.toggle('buflist', on);
  $('buflist').hidden = !on;
  if (!on) { if (bufferListDrawn !== null) { bufferListDrawn = null; $('buflist').replaceChildren(); } return; }
  const row = bufferListRow();
  const drawn = `${row}\u0000${b.text}`;
  if (drawn === bufferListDrawn) return;
  const moved = bufferListDrawn === null || !bufferListDrawn.startsWith(`${row}\u0000`);
  bufferListDrawn = drawn;
  const top = $('buflist').querySelector('.items')?.scrollTop ?? 0;
  const press = (key) => ({ onclick: () => bufferListKey(key, { preventDefault() {} }) });
  const mark = (r, i, key, name) => {
    const set = (bufferListMarks.get(r.id) ?? '').includes(key.toUpperCase());
    return h('button', { class: `bmark${set ? ' on' : ''}`, 'aria-pressed': String(set), 'aria-label': `${name} ${r.title}`, title: `${name} (${key})`, onclick: () => {
      const left = (bufferListMarks.get(r.id) ?? '').replace(key.toUpperCase(), '') + (set ? '' : key.toUpperCase());
      if (left) bufferListMarks.set(r.id, left); else bufferListMarks.delete(r.id);
      showBufferList(i + 1, bufferListFrom ?? undefined);
    } }, key);
  };
  const place = (r) => { if (r.name === null) return ''; const at = parseName(r.name); return ` · ${STORAGE_LABEL[at.provider] ?? at.provider}${at.path.includes('/') ? `, ${at.path}` : ''}`; };
  const items = h('div', { class: 'items', role: 'list' }, ...bufferListRows.map((r, i) => h('div', { class: `brow${i + 1 === row ? ' cur' : ''}`, role: 'listitem' },
    h('span', { class: 'bcrm' }, `${r.from ? '.' : ''}${r.readOnly ? '%' : ''}`),
    h('button', { class: 'bopen', onclick: () => openListed(r.id) }, h('b', {}, r.title), r.dirty ? ' *' : '', h('small', {}, `${r.mode}, ${r.size.toLocaleString('en-US')}${place(r)}`)),
    r.dirty || (bufferListMarks.get(r.id) ?? '').includes('S') ? mark(r, i, 's', 'Save') : null, mark(r, i, 'd', 'Close'))));
  $('buflist').replaceChildren(items, h('div', { class: 'bbar' }, h('button', { ...press('x'), disabled: bufferListMarks.size === 0 }, 'Do it (x)'), h('button', press('g'), 'Refresh (g)'), h('button', press('q'), 'Quit (q)')));
  items.scrollTop = top;
  if (moved) items.querySelector('.cur')?.scrollIntoView({ block: 'nearest' });
}
// Pressing a row or a button leaves the focus where it is, so an open keyboard stays open.
for (const type of ['pointerdown', 'mousedown']) $('buflist').addEventListener(type, (e) => { if (e.target.closest('button')) e.preventDefault(); });
// On a wide screen the list is text, and a tap on a name opens it, as in Emacs.
editor.addEventListener('click', () => {
  if (!isBufferList(currentBuffer()) || editor.selectionStart !== editor.selectionEnd) return;
  const row = bufferListRow();
  const at = cursorOffset();
  const col = at - (currentBuffer().text.lastIndexOf('\n', at - 1) + 1);
  const r = bufferListRows[row - 1];
  if (r && col >= 4 && col < 4 + r.title.length) openListed(r.id);
});
/** Puts a mark on a buffer of the list: D or > takes the place of the other, S stays beside them. */
function bufferListMark(id, mark) {
  const had = bufferListMarks.get(id) ?? '';
  bufferListMarks.set(id, `${mark === 'S' ? had.replace('S', '') : had.replace(/[D>]/, '')}${mark}`);
}
function bufferListKey(chord, e) {
  const b = currentBuffer();
  if (chord === null || !isBufferList(b) || keymap.pending() !== '') return false;
  const row = bufferListRow();
  const id = bufferListIds[row - 1];
  const stay = (line) => { showBufferList(line, bufferListFrom ?? bufferListIds[0]); return true; };
  const go = (to) => { const at = toShown(cur.proj, currentBuffer().text.split('\n').slice(0, to).reduce((n, l) => n + l.length + 1, 0)); editor.setSelectionRange(at, at); showCaret(at); renderModeLine(); return true; };
  const keys = {
    q: () => { closeBuffer(b.id); return true; },
    g: () => { bufferListMarks.clear(); return stay(row); },
    n: () => (row < bufferListIds.length ? go(row + 1) : (message('End of buffer', true), true)), SPC: () => (row < bufferListIds.length ? go(row + 1) : (message('End of buffer', true), true)),
    p: () => (row > 1 ? go(row - 1) : (message('Beginning of buffer', true), true)),
    Enter: () => { openListed(id); return true; },
    d: () => { if (id !== undefined) { bufferListMark(id, 'D'); showBufferList(Math.min(row + 1, bufferListIds.length), bufferListFrom); } return true; },
    'C-d': () => { if (id !== undefined) { bufferListMark(id, 'D'); showBufferList(Math.max(row - 1, 1), bufferListFrom); } return true; },
    m: () => { if (id !== undefined) { bufferListMark(id, '>'); showBufferList(Math.min(row + 1, bufferListIds.length), bufferListFrom); } return true; },
    s: () => { if (id !== undefined) { bufferListMark(id, 'S'); showBufferList(Math.min(row + 1, bufferListIds.length), bufferListFrom); } return true; },
    u: () => { if (id !== undefined) { bufferListMarks.delete(id); showBufferList(Math.min(row + 1, bufferListIds.length), bufferListFrom); } return true; },
    U: () => { bufferListMarks.clear(); return stay(row); },
    DEL: () => go(Math.max(row - 1, 1)),
    '<': () => go(1), '>': () => go(bufferListIds.length),
    '%': () => { const x = session.state().buffers.find((y) => y.id === id); if (x) session.setReadOnly(id, !x.readOnly); return stay(row); },
    b: () => { if (id !== undefined) { bufferListLook = { ...bufferListLook, buried: [...bufferListLook.buried.filter((x) => x !== id), id] }; stay(row); message('Buffer buried.'); } return true; },
    T: () => { bufferListLook = { ...bufferListLook, files: !bufferListLook.files }; stay(1); message(bufferListLook.files ? 'Showing only file-visiting buffers.' : 'Showing all buffers except internal ones.'); return true; },
    S: () => {
      const text = currentBuffer().text; const at = cursorOffset(); const col = at - (text.lastIndexOf('\n', at - 1) + 1);
      const { sort } = bufferListLook;
      bufferListLook = { ...bufferListLook, sort: { col, desc: sort?.col === col && !sort.desc } };
      stay(row); return stay(Math.max(1, bufferListIds.indexOf(id) + 1));
    },
    x: async () => {
      for (const [mid, m] of [...bufferListMarks]) { if (m.includes('S')) await saveBuffer(mid); }
      for (const [mid, m] of [...bufferListMarks]) { if (m.includes('D')) await closeBuffer(mid); }
      bufferListMarks.clear();
      showBufferList(row, bufferListFrom);
      return true;
    },
  };
  keys.f = keys.e = keys.v = keys.o = keys['1'] = keys['2'] = keys.Enter; keys.k = keys['C-k'] = keys.d;
  const handler = keys[chord === 'Backspace' ? 'DEL' : chord === 'RET' ? 'Enter' : chord === ' ' ? 'SPC' : chord];
  if (!handler) return false;
  e.preventDefault();
  handler();
  return true;
}
function diffKey(chord, e) {
  if (chord === null || bufferMode() !== 'diff' || !currentBuffer().readOnly || keymap.pending() !== '') return false;
  if (chord === 'q') { e.preventDefault(); closeBuffer(currentBuffer().id); return true; }
  if (chord === 'k' || chord === 'K') {
    e.preventDefault();
    const gone = (chord === 'k' ? killHunk : killFile)(currentBuffer().text, cursorOffset());
    if (gone.error) { message(gone.error, true); return true; }
    killRing.kill(gone.killed, { append: false });
    session.openDiff(gone.text);
    render();
    const at = toShown(cur.proj, gone.point);
    editor.setSelectionRange(at, at); showCaret(at); renderModeLine();
    return true;
  }
  const move = DIFF_MOVES[e.shiftKey && (chord === 'M-n' || chord === 'M-p') ? chord.toUpperCase() : chord];
  if (!move) return false;
  e.preventDefault();
  const to = move[0](currentBuffer().text, cursorOffset());
  if (to === null) { message(move[1], true); return true; }
  const p = toShown(cur.proj, to);
  editor.setSelectionRange(p, p); showCaret(p); renderModeLine();
  return true;
}
function lispLayer(text) {
  if (lispLayerMemo.text === text) return lispLayerMemo.layer;
  const rows = new Map();
  fontify(text).forEach((spans, r) => rows.set(r, { line: '', spans }));
  lispLayerMemo = { text, layer: { rows, colored: true } };
  return lispLayerMemo.layer;
}
/** M-x org-clock-display: the totals shown at the ends of headlines, { id, text, rows: Map(real line -> display) }. They go away when the text changes or C-c C-c is pressed. */
let clockShown = null;
const clockActive = () => clockShown !== null && cur && clockShown.id === currentBuffer()?.id && clockShown.text === currentBuffer().text;
let charProbe = null;
/** How many columns of the current font fit across the text area. */
function editorCols() {
  const cs = getComputedStyle(editor);
  charProbe ??= document.createElement('canvas').getContext('2d');
  charProbe.font = `${cs.fontSize} ${cs.fontFamily}`;
  const w = charProbe.measureText('0').width || 8;
  return Math.max(20, Math.floor((editor.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight)) / w));
}
/** The keys and elements of the rows paintOverlay drew last. */
let overlay = { keys: [], nodes: [] };
const lineMarks = createLineMarks({ h, rows: $('hl'), scroller, layer: $('linemarks'), wraps: () => (!cur || editor.hidden ? null : !wrapOn() ? 'off' : wordsOn() ? 'words' : 'chars'),
  cursor: () => { const p = focusPoint(); const v = editor.value; const from = v.lastIndexOf('\n', p - 1) + 1; let row = 0; for (let i = v.indexOf('\n'); i >= 0 && i < from; i = v.indexOf('\n', i + 1)) row++; return { row, col: p - from }; } });
document.addEventListener('selectionchange', () => { if (!wrapOn()) lineMarks.refresh(); });
/** Hi Lock (M-s h): the patterns kept highlighted in each buffer. */
const hiLocks = new Map();
const hiNow = () => hiLocks.get(shownId) ?? [];
/** Puts the face of each range on the text of an element; the ranges count from the start of its text. */
function paintFaces(el, ranges, tag = 'span') {
  const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  const nodes = [];
  for (let n = walker.nextNode(), at = 0; n; at += n.data.length, n = walker.nextNode()) nodes.push([n, at]);
  for (const [n, at] of nodes) {
    const here = ranges.filter((r) => r.from < at + n.data.length && r.to > at);
    if (!here.length) continue;
    const parts = [];
    let pos = 0;
    for (const r of here) {
      const a = Math.max(0, r.from - at); const z = Math.min(n.data.length, r.to - at);
      parts.push(n.data.slice(pos, a), h(tag, { class: tag === 'mark' ? r.face : `hi ${r.face}` }, n.data.slice(a, z)));
      pos = z;
    }
    n.replaceWith(...parts, n.data.slice(pos));
  }
}
let outlineHi = false; // whether the rows of the Document view have faces on them
function paintOutlineHi() {
  const root = $('outline');
  if (outlineHi) { for (const e of [...root.querySelectorAll('span.hi')]) e.replaceWith(...e.childNodes); root.normalize(); }
  outlineHi = hiNow().length > 0 && viewMode() === 'outline';
  if (outlineHi) for (const row of root.querySelectorAll('[data-line]')) if (!row.querySelector('[data-line]')) paintFaces(row, hiRanges(row.textContent, hiNow()));
}
/** After the patterns changed: both views draw them. */
function hiChanged(list) {
  if (list.length) hiLocks.set(shownId, list); else hiLocks.delete(shownId);
  if (viewMode() === 'outline') { paintOutlineHi(); return; }
  overlay = { keys: [], nodes: [] };
  paintOverlay();
}
/** Asks for a face and keeps the pattern highlighted. */
async function hiLight(regexp, how = {}) {
  const dflt = nextFace(hiNow());
  const typed = await askText({ prompt: `Highlight using face (default ${dflt}): `, title: 'Highlight', help: 'The color of the matches.', ok: 'Highlight', future: [dflt], showAll: true, wordComplete: true, complete: (t) => HI_FACES.filter((f) => f.includes(t.toLowerCase())).map((f) => ({ label: f, value: f })) });
  if (typed === undefined) return;
  const face = typed.trim() === '' ? dflt : typed.trim();
  if (!HI_FACES.includes(face)) { message(`No such face: ${face}`, true); beep(); return; }
  hiAdd(regexp, { ...how, face });
}
function hiAdd(regexp, how) {
  try { const p = hiPattern(regexp, how); if (!hiNow().some((x) => x.regexp === p.regexp)) hiChanged([...hiNow(), p]); /* a pattern asked for again keeps its color (conformance 0.1.262 t00103) */ } catch (e) { failure(e); }
}
const HI_ASKS = { regexp: ['Regexp to highlight: ', 'Highlight a regexp', 'An Emacs regexp.'], lines: ['Regexp to highlight line: ', 'Highlight matching lines', 'An Emacs regexp; the whole line of a match is highlighted.'], phrase: ['Phrase to highlight: ', 'Highlight a phrase', 'Spaces match line breaks too, and a small first letter matches a capital.'] };
async function hiAsk(kind) {
  const [prompt, title, help] = HI_ASKS[kind];
  const last = kind === 'phrase' ? null : hiNow().at(-1)?.regexp ?? null;
  const answer = await askText({ prompt: last === null ? prompt : prompt.replace(': ', ` (default ${last}): `), title, help, ok: 'Next', historyKey: 'regexp', future: last === null ? [] : [last] });
  const typed = answer === '' ? last : answer;
  if (!typed) return;
  if (kind === 'phrase') await hiLight(phraseRegexp(typed), { name: typed, fold: false }); else await hiLight(typed, { lines: kind === 'lines' });
}
/** What M-s M-. searches for: the region, else an address, a symbol or an expression at the cursor. */
function thingAt(text, p) {
  if (markOf().active && editor.selectionStart !== editor.selectionEnd) { const start = toFull(cur.proj, editor.selectionStart); return { start, text: text.slice(start, toFull(cur.proj, editor.selectionEnd)) }; }
  const from = text.lastIndexOf('\n', p - 1) + 1;
  const line = text.slice(from).split('\n', 1)[0];
  for (const m of line.matchAll(/\b(?:https?|ftp|mailto|file):[^\s<>\]]+/g)) if (from + m.index <= p && p <= from + m.index + m[0].length) return { start: from + m.index, text: m[0] };
  const s = symbolAt(text, p);
  if (s !== null) return { start: text.lastIndexOf(s, p), text: s };
  if (!/[[({"]/.test(text[p] ?? '')) return null;
  const r = forwardSexp(text, p, 1);
  return r && r.pos > p ? { start: p, text: text.slice(p, r.pos) } : null;
}
/** Starts a forward search that shows the text at `start`; C-g goes back to `p`. */
function findAt(p, start, text, whole = null) {
  startFind(false, false, { whole, first: { start, text: text.toLowerCase() } });
  finding.start = finding.end = p;
}
function findThing(p) { const t = thingAt(currentBuffer().text, p); findAt(p, t.start, t.text); }
/** M-s h .: the symbol at the cursor gets the next color, without a question. */
function hiSymbol() {
  const s = symbolAt(currentBuffer().text, cursorOffset());
  if (s === null) { message('No symbol at point', true); beep(); return; }
  hiAdd(`\\_<${s.replace(/[\\.*+?[^$]/g, '\\$&')}\\_>`, { face: nextFace(hiNow()) });
}
/** M-s h u: takes one pattern away; the last one asked for is the default. C-u takes them all. */
async function hiRemove() {
  const list = hiNow();
  if (arg?.list && list.length) { hiChanged([]); return; }
  if (!list.length) { message('No highlighting to remove', true); beep(); return; }
  const last = list.at(-1).name;
  const typed = await askText({ prompt: `Regexp to unhighlight (default ${last}): `, title: 'Remove highlighting', help: 'The pattern to take away.', ok: 'Remove', future: [last], showAll: true, complete: (t) => [...list].reverse().filter((p) => p.name.includes(t)).map((p) => ({ label: p.name, value: p.name, hint: p.face })) });
  if (typed === undefined) return;
  const name = typed === '' ? last : typed;
  if (!list.some((p) => p.name === name)) { message(`Not highlighted: ${name}`, true); beep(); return; }
  hiChanged(list.filter((p) => p.name !== name));
}
let evenMemo = { key: null, even: true };
/** Whether the bold and italic letters of the text's font are as wide as its plain ones; if not, drawn text would drift from the letters the cursor goes by. */
function evenFont() {
  const root = document.documentElement.style;
  const key = `${root.getPropertyValue('--fs')} ${root.getPropertyValue('--ff')}`;
  if (evenMemo.key === key) return evenMemo.even;
  const c = document.createElement('canvas').getContext('2d');
  const font = getComputedStyle(editor);
  const width = (style) => { c.font = `${style} ${font.fontSize} ${font.fontFamily}`; return c.measureText('The quick brown fox 0123456789 *[]').width; };
  const plain = width('normal');
  evenMemo = { key, even: ['bold', 'italic', 'italic bold'].every((x) => Math.abs(width(x) - plain) < 0.01) };
  return evenMemo.even;
}
/** While a search is on: the other matches in a shown text, as { start, end }. */
let lazyHits = null;
const lookNumbers = new WeakMap();
let lookCount = 0;
/** A number for the look of a line, the same for the same object, to tell whether a row must be drawn again. */
const lookNumber = (look) => { if (!lookNumbers.has(look)) lookNumbers.set(look, ++lookCount); return lookNumbers.get(look); };
/** The pieces of each shown line of a projection, and the lines in the order of their rows. */
function segsByLine(proj) {
  const of = new Map(); const order = [];
  for (const s of proj.segs) { if (of.has(s.line)) of.get(s.line).push(s); else { of.set(s.line, [s]); order.push(s.line); } }
  return { of, order };
}
/** The shown text of the link at a place of the shown text, as { start, end }, or null. */
function linkAt(proj, p) {
  const s = proj.segs.find((x) => x.gap && x.inner && x.textLen > 0 && x.pv <= p && x.pv + x.textLen >= p);
  return s ? { start: s.pv, end: s.pv + s.textLen } : null;
}
/** The runs of a look in the columns of its shown row, which starts at `start`: { from, to, cls }. */
function shownRuns(look, segs, start) {
  const out = [];
  const first = segs[0].full;
  for (const r of look.runs) {
    const cls = faceClass(r.faces);
    if (cls === '') continue;
    for (const s of segs) {
      const a = Math.max(r.from, s.full - first); const z = Math.min(r.to, s.full - first + s.textLen);
      const by = s.pv + s.pre - start - (s.full - first);
      if (z > a) out.push({ from: a + by, to: z + by, cls });
    }
  }
  return out;
}
function paintOverlay() {
  lineMarks.refresh();
  const hl = $('hl');
  const org = bufferMode() === 'org'; // the other modes have no Org markup to draw
  const looks = org && cur && !editor.hidden ? orgLooks(currentBuffer().text, lookHow(currentBuffer())) : null;
  const layer = !cur || editor.hidden || org ? { rows: new Map(), colored: false } : bufferMode() === 'emacs-lisp' ? lispLayer(editor.value) : bufferMode() === 'diff' ? diffLayer(editor.value) : { rows: new Map(), colored: false };
  $('main').classList.toggle('colored', layer.colored || looks !== null); // the drawn text shows and not the field's own
  $('main').classList.toggle('uneven', looks !== null && !evenFont());
  const marked = marksNow();
  const faces = !cur || editor.hidden ? [] : hiRanges(editor.value, hiNow());
  if (!cur || editor.hidden) { hl.replaceChildren(); overlay = { keys: [], nodes: [] }; return; }
  const value = editor.value;
  // Org text: the looks of the real lines, moved to where their characters are in the shown rows
  const segs = looks ? segsByLine(cur.proj) : null;
  const rowLine = (row) => segs.order[row] ?? null;
  const numbered = lineNumbers();
  const clocks = clockActive() ? clockShown.rows : null;
  const rows = value.split('\n');
  const starts = new Array(rows.length);
  const keys = new Array(rows.length);
  const numbers = new Array(rows.length);
  for (let row = 0, at = 0, number = 0; row < rows.length; row++) {
    const text = rows[row];
    starts[row] = at;
    if (numbered) number = at === value.length && number > 0 ? number + 1 : lineAt(cur.proj, at) + 1;
    numbers[row] = number;
    at += text.length + 1;
    const src = layer.rows.get(row);
    const look = looks ? looks[rowLine(row)] : null;
    // Everything a row is drawn from, so a row whose key is unchanged keeps its element.
    const ck = clocks?.get(lineAt(cur.proj, starts[row]))?.display ?? '';
    keys[row] = look?.runs.length || src || numbered || ck ? `${text}\u0001${numbered ? number : ''}\u0001${look ? lookNumber(look) : ''}\u0001${src ? src.line + JSON.stringify(src.spans ?? []) : ''}\u0001${ck}` : text;
  }
  const regionNow = regionForPaint();
  const span = hit ?? regionNow;
  const others = looks && hit && lazyHits ? lazyHits().filter((x) => x.end <= hit.start || x.start >= hit.end) : [];
  const realText = looks ? currentBuffer().text : '';
  const offsets = new Map();
  const lineOffsets = (l) => { if (!offsets.has(l)) offsets.set(l, lineOffset(realText, l)); return offsets.get(l); };
  const rowNode = (row) => {
    const text = rows[row];
    const start = starts[row];
    const at = start + text.length + 1;
    const kids = [text];
    const look = looks ? looks[rowLine(row)] : null;
    if (look?.runs.length) kids.splice(0, 1, ...coloredPieces(text, shownRuns(look, segs.of.get(rowLine(row)), start)));
    if (!look && span && span.start < at && span.end > start) {
      const a = Math.max(span.start, start) - start;
      const z = Math.min(span.end, at - 1) - start;
      kids.splice(0, 1, text.slice(0, a), h('mark', span.region ? { class: 'region' } : {}, text.slice(a, z)), text.slice(z));
    }
    if (!look && !span && marked.length) {
      const real = lineAt(cur.proj, start);
      const here = marked.filter((x) => x.line === real && x.to <= text.length).sort((a, b) => a.from - b.from);
      if (here.length) {
        const out = [];
        let pos = 0;
        for (const x of here) { if (x.from < pos) continue; out.push(text.slice(pos, x.from), h('mark', {}, text.slice(x.from, x.to))); pos = x.to; }
        kids.splice(0, 1, ...out, text.slice(pos));
      }
    }
    const src = layer.rows.get(row);
    if (src?.spans && kids.length === 1 && typeof kids[0] === 'string') {
      kids.splice(0, 1, ...coloredPieces(text, src.spans));
    }
    const total = clocks?.get(lineAt(cur.proj, starts[row]));
    if (total && text.length + 12 <= total.cols) kids.push(h('span', { class: 'clock-total', style: `left:${text.length - 1}ch` }, total.display));
    const el = h('div', { class: src ? `hl-line ${src.line}` : 'hl-line', ...(numbered ? { 'data-n': String(numbers[row]) } : {}) }, ...kids);
    if (look) { // what is found or marked lies over the colors
      const over = [];
      const add = (from, to, face) => { const a = Math.max(from, start) - start; const z = Math.min(to, at - 1) - start; if (z > a) over.push({ from: a, to: z, face }); };
      if (span) add(span.start, span.end, span.region ? 'region' : 'isearch');
      for (const x of others) add(x.start, x.end, 'lazy');
      if (!span && marked.length) for (const x of marked) if (x.line === rowLine(row)) { const from = lineOffsets(x.line); add(toShown(cur.proj, from + x.from), toShown(cur.proj, from + x.to), 'found'); }
      over.sort((a, b) => a.from - b.from);
      if (over.length) paintFaces(el, over.filter((x, i) => i === 0 || x.from >= over[i - 1].to), 'mark');
    }
    const lit = faces.filter((r) => r.from < at && r.to > start);
    if (lit.length) paintFaces(el, lit.map((r) => ({ ...r, from: r.from - start, to: Math.min(r.to, at - 1) - start })));
    return el;
  };
  // Drawing every line of a large file on each key costs seconds; only the rows between the unchanged top and bottom are redrawn.
  // A search highlight or marks need the row's place in the whole text, so they redraw everything.
  const before = overlay;
  const whole = span || marked.length > 0 || faces.length > 0 || before.nodes.length === 0 || before.nodes.length !== hl.children.length;
  let top = 0;
  let bottom = 0;
  if (!whole) {
    while (top < keys.length && top < before.keys.length && keys[top] === before.keys[top]) top++;
    while (bottom < keys.length - top && bottom < before.keys.length - top && keys[keys.length - 1 - bottom] === before.keys[before.keys.length - 1 - bottom]) bottom++;
  }
  const fresh = [];
  for (let row = top; row < keys.length - bottom; row++) fresh.push(rowNode(row));
  if (whole) hl.replaceChildren(...fresh);
  else {
    const anchor = before.nodes[before.nodes.length - bottom] ?? null;
    for (const n of before.nodes.slice(top, before.nodes.length - bottom)) n.remove();
    const frag = document.createDocumentFragment();
    frag.append(...fresh);
    hl.insertBefore(frag, anchor);
  }
  // rows drawn with a highlight are not kept: the next paint draws them all again
  overlay = span || marked.length > 0 ? { keys: [], nodes: [] } : { keys, nodes: whole ? fresh : [...before.nodes.slice(0, top), ...fresh, ...before.nodes.slice(before.nodes.length - bottom)] };
}
for (const ev of ['keyup', 'click', 'select', 'scroll']) editor.addEventListener(ev, renderModeLine);
session.subscribe(render);
config.onChange(() => { setDurationUnits(setting('org-duration-units')); render(); });

// ---- Saving ---------------------------------------------------------------------------------

async function handleSave(r, id) {
  if (r.status === 'saved') {
    const b = session.state().buffers.find((x) => x.id === id);
    recent.add(b.name);
    updatePending().catch(failure);
    message(navigator.onLine ? `Wrote ${b.name}` : `Wrote ${b.name} (offline; it will be sent when you are back online)`);
    return true;
  }
  if (r.status === 'needs-name') return saveAs(id);
  if (r.status === 'conflict') return conflict(r.conflict);
  return false;
}

async function saveBuffer(id) {
  if (babelUI.inEdit(id)) { session.select(id); babelUI.finishEdit(); return true; } // saving a source edit buffer writes the code back to its block
  try { return await handleSave(await session.save(id), id); } catch (e) { failure(e); return false; }
}

/** `back` names the sheet it was opened from; BACK is then given when that is where to go. */
async function saveAs(id, back = null) {
  const b = session.state().buffers.find((x) => x.id === id);
  const picked = await browse({ mode: 'saveas', suggested: b.name ? parseName(b.name).path.replace(/^.*\//, '') : 'untitled.org', current: b.name, back });
  if (picked === BACK) return BACK;
  if (!picked) return false;
  try {
    let r = await session.saveAs(id, picked);
    if (r.status === 'exists') {
      // write-file asks before replacing another file
      const file = picked.replace(/^.*[:/]/, '');
      if (!(await ask('Overwrite', `File ‘${file}’ exists; overwrite?`, [{ label: 'No', value: false }, { label: 'Yes', value: true, primary: true }]))) { message('Canceled'); return false; }
      r = await session.saveAs(id, picked, { overwrite: true });
    }
    return await handleSave(r, id);
  } catch (e) { failure(e); return false; }
}

const folderOfName = (name) => { const { provider, path } = parseName(name); return `${provider}:${path.slice(0, path.lastIndexOf('/') + 1)}`; };
const NO_YES = [{ label: 'No', value: false }, { label: 'Yes', value: true, primary: true }];
/** Whether a folder is there. Only WebDAV and the device have folders of their own; elsewhere one exists as long as a file is in it. */
async function folderThere(folder) {
  const { provider, path } = /:$/.test(folder) ? { provider: folder.slice(0, -1), path: '' } : parseName(folder);
  if (path === '') return true;
  if ((await app.storage.entries(folder, { shallow: true })).length) return true;
  const up = parentDir(path);
  return (await app.storage.entries(`${provider}:${up}`, { shallow: true })).some((e) => e.folder && parseName(e.name).path.replace(/\/$/, '') === path.replace(/\/$/, ''));
}

/**
 * Renames, moves or copies a file. `visited` is rename-visited-file, which never replaces a file; rename-file and copy-file ask. Written from the Emacs manual (Copying and Naming)
 * and conformance 0.1.270. Unlike rename-file, the tab of the file goes along, as with R in Dired: a tab with the old name would bring the old file back at the next save.
 */
async function renameFile(from, { copy = false, visited = false, back = null } = {}) {
  const say = copy ? 'copy' : 'rename';
  const open = session.state().buffers.find((b) => b.name === from) ?? null;
  if (!copy && !app.storage.canMove(from)) { message(`${shortName(from)} was picked on the device; it cannot be renamed from here`, true); return false; }
  const to = await browse({ mode: 'saveas', suggested: shortName(from), current: from, back, title: visited ? 'Rename or move' : copy ? 'Copy file' : 'Rename file', renaming: { from, copy, replace: !visited } });
  if (to === BACK) return BACK;
  if (!to) return false;
  const name = shortName(to);
  try {
    if (!copy && session.state().buffers.some((b) => b.name === to)) { message(`${name} is open in a tab; close it first`, true); return false; }
    const folder = folderOfName(to);
    if (!(await folderThere(folder)) && !(await ask('New folder', `Directory ‘${parseName(folder).path}’ does not exist; create?`, NO_YES))) { message('Canceled'); return false; }
    if (!copy && folder !== folderOfName(from) && !/\.gpg$/i.test(from)) {
      const text = open?.text ?? (await app.storage.read(from))?.text ?? '';
      const warning = movingWarning(text, { tag: attachConfig(setting).autoTag });
      if (warning && !(await ask('Move', `Move ${shortName(from)} to ${parseName(folder).path || providerLabel(parseName(to).provider)}? ${warning}`, NO_YES))) { message('Canceled'); return false; }
    }
    const act = (o) => (copy ? app.storage.copy(from, to, o) : app.storage.move(from, to, o));
    let r = open && !copy && open.version === null ? { ok: false, reason: 'missing' } : await act({});
    if (r.reason === 'exists') {
      if (visited) { message(`File already exists: ${name}`, true); return false; }
      if (!(await ask('Overwrite', `File ${name} already exists; ${say} to it anyway?`, NO_YES))) { message(`File already exists: ${name}`, true); return false; }
      r = await act({ replace: true });
    }
    if (!r.ok && (r.reason !== 'missing' || !open || copy)) { message(r.reason === 'missing' ? `${shortName(from)} does not exist` : `File already exists: ${name}`, true); return false; }
    if (copy) { message(`Copied ${shortName(from)} to ${to}`); const twin = session.state().buffers.find((b) => b.name === to); if (twin) checkChanged(twin.id); return true; }
    const now = session.state().buffers.find((b) => b.name === from); // the tab may have been closed meanwhile
    if (now) session.rename(now.id, to, r.ok ? r : null); // no file yet, or no longer: only the tab gets the new name, as in Emacs
    recent.rename(from, to);
    message(`Renamed ${shortName(from)} to ${folder === folderOfName(from) ? name : to}`);
    await renameInAgenda(from, to);
    return true;
  } catch (e) {
    if (e instanceof NetworkUnavailable) message(`Cannot ${say} it now: the server cannot be reached`, true); else failure(e);
    return false;
  }
}
/** The agenda files list keeps the old name in Emacs, and the next agenda asks to remove it; here the new name is offered at once. */
async function renameInAgenda(from, to) {
  const names = rawAgendaNames();
  if (!names.some((n) => canonicalName(n) === from)) return;
  if (fromInit('org-agenda-files')) { message(`Renamed. The init file still lists ${shortName(from)} in the agenda files; edit it there`, true); return; }
  const label = shortName(from) === shortName(to) ? to : shortName(to);
  if (await ask('Agenda files', `${shortName(from)} is on the agenda files list. Change the list to ${label}?`, NO_YES)) setAgendaFileNames([...new Set(names.map((n) => (canonicalName(n) === from ? to : n)))]);
}
/** Renames the file of the tab. A tab without a file has none to rename. */
async function renameVisited(back = null) {
  const b = currentBuffer();
  if (!b?.name) { message('Buffer is not visiting a file', true); return false; }
  return renameFile(b.name, { visited: true, back });
}
/** rename-file and copy-file: which file first, then its new name. */
async function renamePicked(copy) {
  const from = await browse({ mode: 'open', title: copy ? 'Copy file' : 'Rename file', current: currentBuffer()?.name ?? recent.list()[0] ?? null });
  if (from) await renameFile(from, { copy });
}

async function closeBuffer(id) {
  if (babelUI.inEdit(id)) {
    const b = session.state().buffers.find((x) => x.id === id);
    if (b.dirty && await ask('Abandon the edit?', 'The block keeps its old code.', [{ label: 'Abandon', value: 'abandon', primary: true }, { label: 'Cancel', value: undefined }]) !== 'abandon') return;
    session.select(id); babelUI.abandonEdit(); return;
  }
  const help = id === shownId && session.state().buffers.find((x) => x.id === id)?.kind === 'help';
  if (session.close(id)) { if (edmacro?.id === id) edmacro = null; if (help && places.peek(placeValid)?.kind === 'settings') goBack(); return; } // closing the *Help* of a setting goes back to the setting
  const b = session.state().buffers.find((x) => x.id === id);
  if (b.mode === 'edmacro') { // C-x k RET cancels the edit: the macro stays as it was
    if (await ask(`Kill ${b.title}?`, 'The macro keeps its old keys.', [{ label: 'Kill', value: 'kill', primary: true }, { label: 'Cancel', value: undefined }]) !== 'kill') return;
    session.close(id, { force: true }); edmacro = null; return;
  }
  const answer = await ask(`Save ${b.title}?`, 'It has changes that are not saved.', [
    { label: 'Save', value: 'save', primary: true }, { label: 'Discard', value: 'discard' }, { label: 'Cancel', value: undefined }]);
  if (answer === 'discard') session.close(id, { force: true });
  else if (answer === 'save' && await saveBuffer(id)) session.close(id, { force: true });
}

/** current-time-string: "Wed Dec  9 09:05:12 2026". */
const currentTimeString = (d = new Date()) => `${d.toLocaleDateString('en-US', { weekday: 'short' })} ${d.toLocaleDateString('en-US', { month: 'short' })} ${String(d.getDate()).padStart(2, ' ')} ${d.toTimeString().slice(0, 8)} ${d.getFullYear()}`;

/** The d answer of Save some buffers: the buffer against its file in the reused *Diff* buffer. Returns its id, or null with a message. */
function diffBuffer(id) {
  const b = session.state().buffers.find((x) => x.id === id);
  if (b.name === null) { message('Buffer is not visiting a file', true); return null; }
  const temp = `buffer-content-${Array.from({ length: 6 }, () => 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789'[Math.floor(Math.random() * 62)]).join('')}`;
  return session.openDiff(diffBufferText(b.name, b.title, b.saved, b.text, currentTimeString(), temp));
}

/**
 * C-x v = (vc-diff). Only a file in the GitHub repository has revisions. Without a prefix it shows the saved file against the latest commit; with one it asks for an older
 * and a newer revision (empty: the commit the branch is at, and the saved file). The result is in the read-only *vc-diff* buffer, in the form git prints.
 */
async function vcDiff(historic) {
  const here = currentBuffer();
  if (here.name === null) { message(`No VC backend is responsible for ${here.title}`, true); return; }
  const { provider, path } = parseName(here.name);
  const remote = provider === 'github' ? providers.github : null;
  if (!remote) { message('File is not under version control', true); return; }
  const branch = settingsNow()['github.branch'] || 'main';
  const live = () => session.state().buffers.find((x) => x.id === here.id);
  if (!historic) {
    // vc-buffer-sync asks again while the buffer is still modified
    for (let i = 0; i < 2 && live().text !== live().saved; i++) {
      const yes = await ask('Save', `Buffer ${here.title} modified; save it?`, [{ label: 'No', value: false }, { label: 'Yes', value: true, primary: true }]);
      if (yes === undefined) { message('Quit', true); return; }
      if (yes && !(await saveBuffer(here.id))) return;
    }
  }
  try {
    const rev = (name) => ({ name, ref: name === 'HEAD' ? branch : name });
    let older = { name: 'HEAD', ref: branch, label: 'working revision', known: true };
    let newer = null;
    if (historic) {
      const hist = { log: await remote.commits(path), page: 1 };
      if (!hist.log.length) { message('File is not under version control', true); return; }
      const from = await pickRevision(remote, path, hist, { title: 'Older revision', subtitle: `${path} on ${branch}. A tap picks it.` });
      if (from === undefined) { message('Quit', true); return; }
      if (from === TYPED) {
        const name = await askText({ prompt: 'Older revision: ', title: 'Older revision' });
        if (name === undefined) { message('Quit', true); return; }
        older = name === '' ? { name: 'HEAD', ref: hist.log[0].sha, known: true } : rev(name);
      } else older = { name: from.sha.slice(0, 7), ref: from.sha, known: true };
      const to = await pickRevision(remote, path, hist, { title: 'Newer revision', subtitle: `Against ${older.name}`, first: { label: 'Current source', note: 'the saved file' }, not: older.ref });
      if (to === undefined) { message('Quit', true); return; }
      if (to === TYPED) {
        const name = await askText({ prompt: 'Newer revision: ', title: 'Newer revision' });
        if (name === undefined) { message('Quit', true); return; }
        if (name !== '') newer = rev(name);
      } else if (to !== 'first') newer = { name: to.sha.slice(0, 7), ref: to.sha, known: true };
    }
    for (const r of [older, newer]) {
      if (!r || r.known || r.ref === branch || await remote.commitOf(r.ref) !== null) continue;
      message(`Failed (status 128): git --no-pager ${newer ? 'diff-tree' : 'diff-index'} --exit-code -p ${older.name}${newer ? ` ${newer.name}` : ' '} -- ${path}`, true);
      return;
    }
    const was = (await remote.readAt(path, older.ref))?.text ?? null;
    const now = newer ? (await remote.readAt(path, newer.ref))?.text ?? null : live().saved;
    if (was === now) { message(`No changes between ${older.label ?? older.name} and ${newer ? newer.name : 'workfile'}`); return; }
    message(`Finding changes in ${here.name}...`);
    leaveHere();
    session.openDiff(gitDiff(path, was, now), '*vc-diff*');
  } catch (e) { failure(e); }
}

const MORE = Symbol('more');
const TYPED = Symbol('typed');

/**
 * Asks which version of a GitHub file to compare, by touch: its commits, newest first, each with its date and time, the lines it
 * changed and how long ago, then its short id and the message when Serita did not write it. `hist` ({ log, page }) grows when Show more
 * is tapped. Resolves with a commit, 'first' (the extra row `first` offers), TYPED (a name is to be typed) or undefined.
 */
async function pickRevision(remote, path, hist, { title, subtitle, first = null, not = null }) {
  const line = (head, ...rest) => h('span', { class: 'revrow' }, h('span', { class: 'rev1' }, ...[].concat(head)), h('span', { class: 'rev2' }, ...rest));
  for (;;) {
    const counts = [];
    const items = [];
    if (first) items.push({ node: line(h('span', { class: 'rwhen' }, first.label), h('span', { class: 'rmsg' }, first.note)), value: 'first', chosen: true });
    hist.log.forEach((c, k) => {
      const { when, age } = revisionTime(c.date);
      const span = h('span', { class: 'rcount' });
      counts.push({ c, span });
      const own = c.subject === `Update ${path}` || c.subject === `Create ${path}`;
      items.push({
        node: line([h('span', { class: 'rwhen' }, when), span, h('span', { class: 'rage' }, age)], h('span', { class: 'rsha' }, c.sha.slice(0, 7)), own ? null : h('span', { class: 'rmsg' }, c.subject)),
        value: c, chosen: !first && k === 0, disabled: c.sha === not, dim: c.sha === not,
      });
    });
    if (hist.log.length === hist.page * 30) items.push({ label: 'Show more', dim: true, value: MORE });
    items.push({ label: 'Other revision (branch, tag or sha)…', dim: true, value: TYPED });
    // the changed lines come in after the sheet is up, a few commits at a time
    (async () => {
      for (let k = 0; k < counts.length; k += 6) {
        await Promise.all(counts.slice(k, k + 6).map(async ({ c, span }) => {
          try {
            const n = await remote.changes(c.sha, path);
            if (n && span.isConnected) span.replaceChildren(h('span', { class: 'radd' }, `+${n.added}`), ' ', h('span', { class: 'rdel' }, `−${n.removed}`));
          } catch { /* a count that cannot be read is left out */ }
        }));
      }
    })();
    const r = await choose(title, items, { subtitle });
    if (r !== MORE) return r;
    hist.log = hist.log.concat(await remote.commits(path, { page: ++hist.page }));
  }
}

/**
 * The question of Save some buffers, asked in the minibuffer as Emacs asks it: y saves, n skips, ! saves this and every later one, . saves this one and stops, q stops, d shows the diff in the *Diff* buffer,
 * C-r views the buffer read-only, C-h lists the keys. Every answer is also a button. The buffers stay live while the question is up, so the diff can be scrolled and searched.
 * Resolves with 'yes', 'no', 'all', 'last' (. : save and stop), 'quit', or undefined for C-g; `onDiff` is called for d.
 */
function askSave(b, onDiff) {
  return new Promise((resolve) => {
    const readOnly = b.readOnly;
    let viewing = false;
    let helping = false;
    let mb;
    const ask = `Save ${b.title}?`;
    const unhelp = () => { if (!helping) return; helping = false; mb.setPrompt(ask); mb.input.classList.remove('away'); };
    const done = (v) => { if (viewing) session.setReadOnly(b.id, readOnly); mb.close(); resolve(v); };
    const press = (key) => {
      if (key !== 'C-h') unhelp();
      if (key === 'y') done('yes');
      else if (key === 'n') done('no');
      else if (key === '!') done('all');
      else if (key === '.') done('last');
      else if (key === 'q') done('quit');
      else if (key === 'd') onDiff();
      else if (key === 'C-r') { viewing = true; session.setReadOnly(b.id, true); session.select(b.id); }
      else if (key === 'C-h') { helping = true; mb.setPrompt('y save, n skip, ! save all, . save this and stop, q stop, d diff, C-r view the buffer, C-h this help'); mb.input.classList.add('away'); /* out of sight, but it keeps the focus and with it the on-screen keyboard */ }
    };
    const take = (typed) => { const key = { Y: 'y', N: 'n', '?': 'C-h' }[typed] ?? typed; if (['y', 'n', '!', '.', 'q', 'd', 'C-h'].includes(key)) press(key); };
    const keys = [['y', 'y'], ['n', 'n'], ['!', '!'], ['.', '.'], ['q', 'q'], ['d', 'd'], ['C-r', 'C-r'], ['C-h', 'C-h']];
    mb = mini.open({
      stack: true,
      prompt: ask,
      buttons: keys.map(([label, key]) => ({ label, aria: `Answer ${label}`, key, onclick: () => press(key) })),
      onChar: (c) => take(c),
      onKey(e) {
        e.preventDefault();
        if (e.key === 'Escape' || (e.ctrlKey && e.key === 'g')) { e.stopPropagation(); done(undefined); return true; }
        if (e.ctrlKey && !e.altKey && !e.metaKey) { if (e.key === 'r' || e.key === 'h') press(`C-${e.key}`); return true; }
        take(e.key);
        return true;
      },
    });
  });
}

async function saveSomeBuffers() {
  const ids = session.unsavedIds();
  if (ids.length === 0) { message('(No files need saving)'); return; }
  const start = session.state().current;
  const back = () => { if (session.state().current !== start && session.state().buffers.some((x) => x.id === start)) session.select(start); }; // the question ends on the tab it began on
  let all = false;
  for (const id of ids) {
    let last = false;
    if (!all) {
      const b = session.state().buffers.find((x) => x.id === id);
      const answer = await kmAnswer(() => askSave(b, () => diffBuffer(id))) ?? 'quit';
      if (answer === 'quit') { back(); return; }
      if (answer === 'no') continue;
      all = answer === 'all';
      last = answer === 'last';
    }
    if (!await saveBuffer(id)) { back(); return; }
    if (last) { back(); return; }
  }
  back();
}

// ---- Conflict ------------------------------------------------------------------------------------

/**
 * Asks how to settle a clash between your copy and the server's.
 * Returns 'mine', 'theirs', { merged: text }, or undefined to decide later. Merge opens the sheet where every difference is settled.
 * @param {{ name: string, theirsGone: boolean, mineGone: boolean, offline: boolean, texts: { base: string, mine: string, theirs: string } }} o
 */
async function askClash({ name, theirsGone, mineGone, offline, texts }) {
  for (;;) {
    const r = await panel((sheet, close) => {
      put(sheet,
        h('h2', {}, `${name.replace(/^.*[/:]/, '')} changed on the server`),
        h('p', {}, theirsGone ? 'The file was deleted on the server since you opened it.'
          : mineGone ? 'You deleted this file while offline, but it changed on the server.'
            : offline ? 'Someone saved a newer copy while you were offline.' : 'Someone saved a newer copy since you opened it.'),
        h('div', { class: 'row' },
          theirsGone || mineGone ? null : h('button', { onclick: () => close('merge') }, 'Merge'),
          mineGone ? null : h('button', { onclick: () => close('mine') }, 'Keep mine'),
          theirsGone ? null : h('button', { onclick: () => close('theirs') }, 'Use theirs'),
          h('button', { onclick: () => close(undefined) }, 'Cancel')));
    });
    if (r !== 'merge') return r;
    const merged = await mergeTexts(name, texts);
    if (merged !== undefined) return { merged };
  }
}

/** The merge of three texts: the sheet where each difference is settled, or the text itself when nothing differs. Undefined when the sheet is closed. */
async function mergeTexts(name, { base, mine, theirs }) {
  const segments = differences(base ?? '', mine, theirs);
  if (!segments.some((x) => x.type === 'change')) return mine;
  return mergeSheet(name, segments);
}

/**
 * The merge sheet: every difference with a box for each side. A ticked side is in the result and an unticked one is left out (in a conflict both can be
 * ticked, and the result has mine first; with neither the text before both stays). All mine and All theirs tick for the two whole texts.
 * Resolves with the merged text, or undefined when the sheet is closed.
 */
function mergeSheet(name, segments) {
  const changes = segments.filter((x) => x.type === 'change');
  const picks = changes.map(defaultPick);
  return panel((sheet, close) => {
    const boxes = [];
    const sync = () => { for (const { el, i, side } of boxes) { const on = picks[i][side]; el.classList.toggle('on', on); el.replaceChildren(...(on ? [sign('✓')] : [])); el.setAttribute('aria-checked', String(on)); el.closest('.mside').classList.toggle('off', !on); } };
    const show = (lines) => (lines.length ? lines.join('').replace(/\n$/, '') : '(nothing)');
    const side = (i, which, label, lines) => {
      const el = h('button', { class: 'mbox', role: 'checkbox', 'aria-label': `Include ${label.toLowerCase()}` });
      boxes.push({ el, i, side: which });
      // the whole row is the target: the box inside it is only where the state shows
      return h('div', { class: 'mside pick', onclick: () => { picks[i][which] = !picks[i][which]; sync(); } }, h('span', { class: 'ml' }, label), h('pre', {}, show(lines)), el);
    };
    let n = 0;
    const kinds = { conflict: 'Conflict: both changed it', theirs: 'Theirs only', mine: 'Mine only' };
    const items = segments.map((x) => {
      if (x.type === 'text') return h('p', { class: 'mctx' }, `${x.lines.length} ${x.lines.length === 1 ? 'line' : 'lines'} the same`);
      const i = n++;
      return h('div', { class: 'mcard' }, h('div', { class: 'mhead' }, h('span', {}, `${i + 1} · ${kinds[x.kind]}`), h('span', {}, `line ${x.line}`)),
        x.kind === 'theirs' && x.base.length ? h('div', { class: 'mside was' }, h('span', { class: 'ml' }, 'Was'), h('pre', {}, show(x.base))) : null,
        x.kind === 'mine' && x.base.length ? h('div', { class: 'mside was' }, h('span', { class: 'ml' }, 'Was'), h('pre', {}, show(x.base))) : null,
        x.kind !== 'theirs' ? side(i, 'mine', 'Mine', x.mine) : null, x.kind !== 'mine' ? side(i, 'theirs', 'Theirs', x.theirs) : null);
    });
    const all = (mine) => () => { changes.forEach((c, i) => { picks[i] = mine ? { mine: true, theirs: false } : { mine: false, theirs: true }; }); sync(); };
    put(sheet, h('h2', {}, `Merge ${name.replace(/^.*[/:]/, '')}`),
      h('p', { class: 'mnote' }, `${changes.length} ${changes.length === 1 ? 'difference' : 'differences'}. Ticked text is in the result; unticked is left out.`), ...items,
      h('div', { class: 'row' }, h('button', { onclick: all(true) }, 'All mine'), h('button', { onclick: all(false) }, 'All theirs'),
        h('button', { class: 'primary', onclick: () => close(compose(segments, (i) => picks[i])) }, 'Apply')));
    sync();
  }, { keep: 'merge' });
}

/** A save met a newer stored copy: the banner under the tabs asks what to do; nothing is written or loaded until a button is pressed. */
async function conflict(c) {
  staleBars.set(c.id, { kind: 'save', conflict: c });
  renderChangeBar();
  return false;
}

// ---- Saves that were queued offline and clashed ---------------------------------------------------

let pendingCount = 0;

async function updatePending() {
  let n = 0;
  for (const p of ['github', 'webdav']) if (providers[p]) n += (await providers[p].pending()).length;
  pendingCount = n;
  renderModeLine();
}

async function settleQueued(p, clash) {
  const name = `${p}:${clash.path}`;
  const choice = await askClash({
    name, theirsGone: clash.theirs === null, mineGone: clash.mine === null, offline: true,
    texts: { base: clash.base ?? '', mine: clash.mine, theirs: clash.theirs },
  });
  if (choice === undefined) return false;
  if (choice === 'theirs') await providers[p].discard(clash.path);
  else {
    const r = await providers[p].resolve(clash.path, choice === 'mine' ? clash.mine : choice.merged, clash.theirsVersion);
    if (!r.ok) { message(`${name} changed on the server again; try once more`, true); return false; }
  }
  await session.refresh(name);
  message(`Settled ${name}`);
  return true;
}

async function clashList(found) {
  let left = found;
  while (left.length > 0) {
    const pick = await panel((sheet, close) => {
      put(sheet, h('h2', {}, 'Saves that could not be sent'),
        h('p', {}, 'These files changed on the server while you were offline. Choose one to settle it.'),
        h('div', { class: 'list' }, left.map((x) => h('button', { class: 'item', onclick: () => close(x) },
          h('span', {}, recentLabel(`${x.p}:${x.clash.path}`)), h('span', { class: 'meta' }, x.clash.theirs === null ? 'deleted' : 'changed')))),
        h('div', { class: 'row' }, h('button', { onclick: () => close(undefined) }, 'Decide later')));
    });
    if (!pick) return;
    if (await settleQueued(pick.p, pick.clash)) left = left.filter((x) => x !== pick);
  }
}

// ---- File browser (Open and Save as) -------------------------------------------------------------

/** The storage the Open and Save as sheets last switched to. */
const LAST_STORAGE = 'serita.lastStorage';
function providerLabel(p) { return { local: 'App storage', device: 'Device files', github: 'GitHub', webdav: 'WebDAV' }[p]; }

/** @returns {Promise<string|undefined>} the chosen storage name */
function browse({ mode, suggested = '', current = null, title = mode === 'open' ? 'Open' : 'Save as', back = null, hint = null, renaming = null, storage: start = null }) { // `storage`: the storage to begin with
  // `renaming` ({ from, copy, replace }) makes Save as the sheet that names a file which is there already: `from` is its name now, `copy` leaves it there, and `replace` allows a name that is taken.
  // Save as keeps the storage of the file it is saving; otherwise the storage chosen last is offered again
  const wanted = start ?? (mode === 'saveas' && current ? parseName(current).provider : localStorage.getItem(LAST_STORAGE) ?? 'local');
  const usable = wanted in providers;
  let provider = usable ? wanted : 'local';
  /** A device file can be named only inside a folder that was chosen, so there the folders are listed instead of the device's own dialog. */
  const byDialog = () => provider === 'device' && !renaming;
  let dir = current && usable && parseName(current).provider === provider ? parseName(current).path.replace(/[^/]*$/, '') : '';
  return panel((sheet, close) => {
    let listing = { folders: [], files: [] };
    let loadError = null;
    const nameInput = mode === 'saveas' ? h('input', { value: suggested, autocomplete: 'off', autocapitalize: 'off', autocorrect: 'off', spellcheck: 'false', 'aria-label': 'File name', oninput: () => update() }) : null;
    const ok = h('button', { class: 'primary' });
    const exists = h('p', { class: 'tag', hidden: '' });
    // The parts a listing changes are filled in place: the name field stays on the page, so a listing that arrives while a name is typed keeps the keyboard and the text.
    const storage = h('span'), where = h('div', { class: 'path' }), problem = h('p', { class: 'tag', hidden: '' }), entries = h('div', { class: 'list' });
    let drawnFor = null;
    // Typing only updates the notice and the button; drawing the sheet again would take the keyboard away.
    function update() {
      const typed = nameInput?.value.trim() ?? '';
      const there = listing.files.find((f) => f.name === typed);
      exists.hidden = !there;
      const size = !there || there.size === null ? '' : ` (${formatSize(there.size)})`;
      exists.textContent = there ? `${there.name} exists${size}. Saving replaces it.` : '';
      if (mode === 'saveas') ok.textContent = there ? 'Replace' : 'Save';
      if (!renaming) return;
      const to = target();
      const taken = there && to !== renaming.from;
      exists.hidden = !taken;
      exists.textContent = !taken ? '' : renaming.replace ? `${there.name} exists${size}. ${renaming.copy ? 'Copying' : 'Renaming'} replaces it.` : `${there.name} already exists${size}.`;
      ok.textContent = taken && renaming.replace ? 'Replace' : renaming.copy ? 'Copy' : folderOfName(to ?? `${provider}:${dir}x`) === folderOfName(renaming.from) ? 'Rename' : 'Move';
      ok.disabled = to === null || to === renaming.from || (Boolean(taken) && !renaming.replace) || !(renaming.copy && provider !== 'device' ? true : app.storage.canMove(to));
    }
    /** The name the sheet stands for: a folder, with its slash or as it is listed, takes the file under the name it has. Null when nothing is typed or the path leads out of the storage. */
    function target() {
      const typed = nameInput.value.trim();
      if (typed === '') return null;
      const folder = typed.endsWith('/') || listing.folders.includes(typed);
      try { return `${provider}:${insidePath(`${dir}${typed.replace(/\/+$/, '')}${folder ? `/${shortName(renaming.from)}` : ''}`)}`; } catch { return null; }
    }

    async function load() {
      if (byDialog()) { listing = { folders: [], files: [] }; loadError = null; draw(); return; }
      try {
        const all = await app.storage.entries(`${provider}:${dir}`, { shallow: true });
        listing = children(all.map((e) => ({ path: parseName(e.name).path, size: e.size, folder: e.folder })), dir);
        loadError = null;
      } catch (e) { listing = { folders: [], files: [] }; loadError = e.message; }
      draw();
    }
    async function change() {
      const items = ['local', 'device', 'github', 'webdav'].filter((p) => !renaming || p !== 'device' || bridge).map((p) => ({
        value: p, label: providerLabel(p), meta: p === 'device' ? (renaming ? '' : 'picker') : p in providers ? '' : 'set up' }));
      const p = await choose('Storage', items);
      if (!p) return;
      localStorage.setItem(LAST_STORAGE, p);
      if (!(p in providers)) { await setup(p); if (!(p in providers)) return; }
      provider = p; dir = ''; load();
    }
    function draw() {
      storage.textContent = `Storage: ${providerLabel(provider)}`;
      where.textContent = `${provider}:${dir}`;
      problem.hidden = !loadError;
      problem.textContent = loadError ?? '';
      entries.replaceChildren(...[
        dir ? h('button', { class: 'item', onclick: () => { dir = parentDir(dir); load(); } }, h('span', {}, 'Up'), h('span', { class: 'meta' }, '..')) : null,
        ...listing.folders.map((f) => h('button', { class: 'item', onclick: () => { dir += `${f}/`; load(); } }, h('span', {}, `${f}/`), h('span', { class: 'meta' }, 'folder'))),
        ...listing.files.map((f) => h('button', { class: 'item', onclick: () => {
          if (mode === 'open') close(`${provider}:${dir}${f.name}`);
          else { nameInput.value = f.name; draw(); }
        } }, h('span', {}, f.name), h('span', { class: 'meta' }, formatSize(f.size))))].filter(Boolean));
      const kind = byDialog() ? 'device' : 'listed';
      if (drawnFor !== kind) { drawnFor = kind; layout(); }
      update();
    }
    function layout() {
      put(sheet, 
        h('h2', {}, title),
        renaming ? h('p', { class: 'hint' }, `From ${renaming.from}`) : null,
        h('div', { class: 'list' }, h('button', { class: 'item', onclick: change }, storage, h('span', { class: 'meta' }, 'Change'))),
        byDialog() ? (mode === 'open'
          ? h('div', { class: 'list' }, h('button', { class: 'item', onclick: async () => { try { const path = await providers.device.pickOpen(); if (path) close(`device:${path}`); } catch (e) { loadError = e.message; draw(); } } }, h('span', {}, 'Choose a file…'), h('span', { class: 'meta' }, 'dialog')))
          : h('p', {}, 'A file dialog opens when you tap Save.')) : where,
        problem,
        entries,
        nameInput,
        hint ? h('p', { class: 'hint' }, hint) : null,
        exists,
        h('div', { class: 'row' }, back ? h('button', { onclick: () => close(BACK) }, back) : null, h('button', { onclick: () => close(undefined) }, 'Cancel'),
          mode === 'saveas' ? Object.assign(ok, { onclick: async () => {
            const typed = nameInput.value.trim();
            if (!typed) return;
            if (renaming) { close(target()); return; }
            if (provider !== 'device') { close(`${provider}:${dir}${typed}`); return; }
            try { const path = await providers.device.pickSave(typed); if (path) close(`device:${path}`); } catch (e) { loadError = e.message; draw(); }
          } }) : null));
    }
    load();
  });
}

// ---- Sample documents -----------------------------------------------------------------------------

const SAMPLES = [
  ['first-steps', 'First steps', 'Start here'], ['contents', 'Examples contents', 'Every example, linked'], ['guide', 'Examples guide', 'All in one document'],
  ['weekly-review', 'Weekly review', 'Agenda for a week'], ['habits', 'Habits', 'Habit graph in the agenda'], ['outline', 'Outline and folding', 'TAB, S-TAB'], ['dates', 'Dates and repeaters', 'Schedule, deadline'],
  ['alerts', 'Alerts', 'Timer, appointments, effort'], ['clocking', 'Clocking and effort', 'Clock in, out'], ['project', 'A project with clocking', 'Tasks and time'], ['capture', 'Capture', 'Templates and a target'],
  ['refile-archive', 'Refile and archive', 'Move and archive'], ['search-replace', 'Find and replace', 'C-s, M-%'],
  ['diary', 'Diary entries', 'Dates and sexps'], ['read-only', 'Read-only buffer', 'buffer-read-only, C-x C-q'], ['attachments', 'Attachments', 'C-c C-a, attachment: links'], ['contacts', 'Contacts and birthdays', 'BIRTHDAY property'], ['crypt', 'Encrypted entries', 'org-encrypt-entry, .gpg files'], ['agenda-birthdays', 'Agenda with birthdays', 'org-contacts-anniversaries'], ['links', 'Links, footnotes and emphasis', 'C-c C-o, C-c C-l, C-c C-x f'], ['logging', 'Logging and notes', 'STARTUP log words, headings'], ['tables', 'Tables', 'Align, sort, edit'], ['babel', 'Source blocks (Babel)', 'C-c C-c, :var, :results, tangle'], ['config', 'Settings example', 'Every setting'], ['export', 'Export', 'HTML, LaTeX, plain text'], ['slides', 'HTML slides', 'One deck from one file'], ['info', 'Info reader', 'C-h i, manuals'], ['god-mode', 'God-mode', 'Esc, c t, g x'],
  ['todo-states', 'TODO state changes', 'What C-c C-t writes'], ['cookies', 'Progress cookies', '[2/4], [50%]'], ['clock-tables', 'Clock tables', 'Time in a table'], ['column-view', 'Column view', 'C-c C-x C-c'],
  ['match-queries', 'Match queries', 'C-c / m'], ['capture-datetree', 'Capture into a date tree', 'Year, month, day'], ['icalendar', 'Calendar export', 'Dates as .ics'], ['archiving', 'What archiving writes', 'C-c C-x C-a'],
  ['editing', 'Editing cookbook', 'Headings, lists, tables'], ['vcards', 'Contacts as vCards', 'Export, flat and tree'], ['holidays', 'Holidays', 'A month of holidays'], ['plots', 'Plotting a table', 'C-c " g'],
];

/** First steps and the contents, then the other examples by file name, then the guide, which holds them all. */
function sampleOrder() {
  const first = ['first-steps', 'contents'];
  const find = (f) => SAMPLES.find(([n]) => n === f);
  return [...first.map(find), ...SAMPLES.filter(([n]) => !first.includes(n) && n !== 'guide').sort((a, b) => (`${a[0]}.org` < `${b[0]}.org` ? -1 : 1)), find('guide')];
}

/** The list of examples. Returns the chosen file, BACK for the sheet that `back` names, or undefined; at the first start there is none, and it offers an empty file. */
function askSample(back = null) {
  return panel((sheet, close) => {
    put(sheet, h('h2', {}, 'Sample documents'),
      h('p', {}, 'Open one to try Serita. It opens as a new tab and is saved only if you save it.'),
      h('div', { class: 'list' }, sampleOrder().map(([file, label, hint], i) => h('button', { class: i === 2 ? 'item sample-first' : 'item', onclick: () => close(file) }, h('span', {}, `${file}.org`), metaOf(`${i < 2 || file === 'guide' ? hint : label} ›`)))),
      h('div', { class: 'row' }, back ? h('button', { onclick: () => close(BACK) }, back) : h('button', { onclick: () => close(undefined) }, 'Start empty')));
  });
}

/** Opens an example as a new, unsaved tab, or goes to its tab when it is already open, as Emacs does with a file it is visiting. */
async function openSample(file) {
  const open = session.state().buffers.find((b) => b.name === null && !b.kind && b.title === `${file}.org`);
  if (open) { session.select(open.id); return; }
  try {
    const r = await fetch(`examples/${file}.org`);
    if (!r.ok) throw new Error(`Could not load ${file}.org`);
    session.newScratch(`${file}.org`, await r.text());
  } catch (e) { failure(e); }
}

async function openSamples() {
  const file = await askSample('‹ Files');
  if (file === BACK) await filesMenu();
  else if (file) await openSample(file);
}

// ---- Find ------------------------------------------------------------------------------------------

let finding = null;
let lastSearch = '';
const fieldKeys = createFieldKeys({ killRing: { kill: (...a) => killRing.kill(...a), get: (...a) => killRing.get(...a), size: () => killRing.size() }, say: (text) => message(text), beep: () => beep() });
const mini = createMinibuffer({ onOpen: () => { keys.askKeys(); promptPlace.asked(); }, watch: (input, q) => kmWatch(input, q), tapped: (k) => kmTapped(k), root: $('findbar'), list: $('completions'), bell: () => beep(), fieldKeys, restoreFocus: () => { if (viewMode() === 'text') editor.focus({ preventScroll: true }); }, notify: (t, e) => kmQuietly(() => message(t, e)) });

/** Query replace. Emacs view: Emacs's own keys (y SPC n DEL ! . q RET ^), with a button for each on a touch screen. */
async function queryReplace(regexp = false, preset = null) {
  if (finding || shownId === null) return;
  const given = arg;
  if (viewMode() === 'outline') setView('text');
  const region = markOf().active ? regionPM() : null; // with a region only what is in it
  const back = given !== null && given.num < 0; // C-u -: backward; any other argument: whole words only
  const words = given !== null && !back;
  const lead = `${regexp ? 'Query replace regexp' : 'Query replace'}${back ? ' backward' : ''}${words ? ' word' : ''}${region ? ' in region' : ''}`;
  const from = preset ?? await kmAnswer(() => mini.ask({ prompt: `${lead}:`, historyKey: 'replace-from' }));
  if (from === undefined || from === '') return;
  const to = await kmAnswer(() => mini.ask({ prompt: `${lead} ${from} with:`, historyKey: 'replace-from' })); // both texts have one history, as in Emacs
  if (to === undefined) return;
  let s;
  const begin = region ? (back ? Math.max : Math.min)(region.point, region.mark) : cursorOffset();
  try { s = startReplace(currentBuffer().text, { from, to, regexp, words, back, at: region ? Math.min(region.point, region.mark) : begin, end: region ? Math.max(region.point, region.mark) : null }); } catch (e) { failure(e); return; }
  if (region) markOf().active = false;
  pushMark(begin); // C-x C-x goes back to where the replacement began (conformance 0.1.262 t00546 to t00695)
  const b0 = currentBuffer();
  if (occurs) occurs.refused = null;
  let mb = null;
  const finish = () => {
    mb?.close();
    if (occurs?.refused && isOccur(currentBuffer())) message(occurs.refused, true); // the title or a line number was in it: nothing was replaced
    else if (s.count === 0 && !s.match) message(`No match for ${from}`);
    else message(`Replaced ${s.count} occurrence${s.count === 1 ? '' : 's'}`);
    hit = null;
    paintOverlay();
  };
  let peeked = null; // the folds without what the match shown now opened: those close again when the replacement goes on (conformance 0.1.253 fo-*)
  let ended = null; // where the match that was answered ended
  const sync = () => {
    const b = currentBuffer();
    if (peeked) session.setFolds(b.id, peeked);
    if (b.text !== s.text) { session.apply(b.id, { text: s.text }); if (ended !== null) keepCursor(b.text, ended); } // undo goes after the first match it brings back
    ended = null;
    peeked = currentBuffer().folds;
    const at = s.done ? s.point : s.match.start;
    const opened = revealMatch(cur.a.foldables, peeked, s.text.slice(0, at).split('\n').length - 1);
    if (JSON.stringify(opened) !== JSON.stringify(peeked)) session.setFolds(b.id, opened);
    if (s.done) { finish(); placeOffset(s.point); return; }
    mb.setPrompt(asking());
    const start = toShown(cur.proj, s.match.start);
    editor.setSelectionRange(start, start);
    showCaret(start);
    hit = { start, end: start + (s.match.end - s.match.start) };
    paintOverlay();
    renderModeLine();
    if (s.say) message(s.say);
  };
  const asking = () => `Query replacing ${from} with ${s.shown}: (? for help)`;
  /** Asks for the replacement of the match shown, then goes on with `done(text)`; C-g leaves the match as it is. */
  const askText_ = async (exact, value, done) => {
    const t = await kmAnswer(() => mini.ask({ prompt: `Edit replacement string${exact ? ' (exact case)' : ''}: `, value }));
    if (t !== undefined) try { done(t); } catch (e) { failure(e); }
    if (!s.done) show();
    sync();
  };
  const TAKES = ['y', ' ', '!', '.', ','];
  const press = (key) => {
    if (key === 'e' || key === 'E') { askText_(key === 'E', s.to, (t) => s.edit(t, key === 'E')); return; }
    if (regexp && TAKES.includes(key) && asksEach(s.to)) { askText_(false, s.to.replaceAll('\\?', ''), (t) => s.replaceWith(t, key === '!' ? 'y' : key)); return; } // \? asks at each match
    ended = s.match?.end ?? null;
    try { s.answer(key); } catch (e) { s.answer('q'); sync(); failure(e); return; }
    sync();
  };
  /** The person edits the text until C-M-c, which goes on from the cursor, or C-], which ends the replacement. C-w deletes the match first. */
  const byHand = async (cut) => {
    if (cut) s.cut();
    const { start } = s.match;
    if (currentBuffer().text !== s.text) session.apply(b0.id, { text: s.text });
    mb.close();
    hit = null;
    paintOverlay();
    placeOffset(start);
    const go = await innerEdit({ note: '', keep: true, bar: { text: `Editing by hand. Then go on replacing ${from} with ${s.shown}?`, go: 'Go on (C-M-c)', stop: 'End (C-])' } });
    if (!go || currentBuffer()?.id !== b0.id) return;
    s.resume(currentBuffer().text);
    peeked = null;
    if (!s.done) show();
    sync();
  };
  /** Any other key ends the replacement and then does what it does in the text. */
  const leave = (e) => {
    kmPassOn(); // it is recorded where it runs
    s.answer('q');
    sync();
    if (e.ctrlKey && !e.altKey && /^[cxv]$/.test(e.key) && (godControl.on() || kmacro.replaying > 0)) { runChord(`C-${e.key}`, { preventDefault() {} }, true); return; } // as at the end of a search
    const typed = [...e.key].length === 1 && !e.ctrlKey && !e.altKey && !e.metaKey;
    const free = editor.dispatchEvent(new KeyboardEvent('keydown', { key: e.key, code: e.code, ctrlKey: e.ctrlKey, altKey: e.altKey, metaKey: e.metaKey, shiftKey: e.shiftKey, bubbles: true, cancelable: true }));
    if (free && typed) document.execCommand('insertText', false, e.key);
  };
  const HELP = 'y or SPC replaces, n or DEL skips, ! replaces the rest, . replaces this one and stops, , replaces and stays, e edits the replacement (E keeps its case), ^ goes back, u undoes the last one, U all; C-w deletes the match and C-r keeps it while you edit until C-M-c; q or RET stops';
  const KEYS = ['y', 'n', '!', '.', '^', 'q', '?', ',', 'u', 'U', 'e', 'E', 'C-w', 'C-r']; // the buttons, two rows of seven
  /** Answers with a key of the question; false when it is none. */
  const take = (key) => {
    if (key === '?') message(HELP);
    else if ([...TAKES, 'n', 'Backspace', 'q', 'Enter', '^', 'e', 'E', 'u', 'U'].includes(key)) press(key);
    else return false;
    return true;
  };
  const show = () => {
    mb = mini.open({
      stack: true,
      rows: true,
      onChar: (c) => { if (!take(c)) leave({ key: c }); },
      prompt: asking(),
      buttons: KEYS.map((key) => ({ label: key, aria: `Answer ${key}`, key, onclick: () => { if (key.startsWith('C-')) byHand(key === 'C-w'); else take(key); } })),
      onKey(e) {
        if (MODIFIER_KEYS.includes(e.key)) return true;
        e.preventDefault();
        e.stopPropagation();
        const key = e.key === 'Delete' ? 'Backspace' : e.key;
        const plain = !e.ctrlKey && !e.altKey && !e.metaKey;
        if (e.key === 'Escape' || (e.ctrlKey && e.key === 'g')) { s.answer('q'); sync(); kmBreak(); message('Quit'); beep(); return true; }
        if (e.ctrlKey && !e.altKey && (e.key === 'w' || e.key === 'r')) { byHand(e.key === 'w'); return true; }
        if (e.ctrlKey && !e.altKey && e.key === 'l') { COMMANDS['recenter-top-bottom'](); return true; }
        if (!(plain && take(key))) leave(e);
        return true;
      },
    });
    mb.leave = () => { s.answer('q'); sync(); };
    kmLive(mb, mb.leave);
  };
  if (s.done) { finish(); return; }
  show();
  sync();
}

/** What org-show-context-detail asks to show around the matches of a sparse tree. */
const sparseDetail = (kind) => contextDetail(setting('org-show-context-detail'), kind);
/** The prefix argument, for a function that has an `arg` of its own. */
const arg_ = () => arg;
/** The part of a narrowed buffer that a sparse tree works on, and the folds that stay outside it. */
const treePart = (b) => ({ within: narrowRange(b.id, cur.a), folds: b.folds });
/** Where the cursor goes after a sparse tree by text, TODO keyword or date: after the stars and one space of the first heading, or the start of a file with none (conformance 0.1.252 sp-*, 0.1.253 sc-*). */
const sparseStart = (b) => { const w = narrowRange(b.id, cur.a); const hd = cur.a.heads.find((x) => !w || x.line >= w.from); return hd ? lineOffset(b.text, hd.line) + hd.level + 1 : 0; };
/** A sparse tree (C-c / r, t, T): everything folds to the top level except the matches and the headings above them. */
async function sparse(kind, preset) {
  if (finding || shownId === null) return;
  const more = kind === 'regexp' && arg_() !== null; // C-u C-c / r adds to the tree that is there
  let arg = preset ?? '';
  if (kind === 'property') { // C-c / p: asks for a property and a value, then matches Property="value" (a value in braces is a regexp; run 0.1.188)
    const prop = await askText({ prompt: 'Property:', title: 'Show entries with a property', help: 'The name of the property, such as Effort or STYLE.', ok: 'Next' });
    if (prop === undefined || prop === '') return;
    const value = await askText({ prompt: 'Value:', title: `Show entries with ${prop}`, help: 'The value the property must have; {regexp} in braces matches a regexp. Empty finds entries without the property.', ok: 'Show' });
    if (value === undefined) return;
    return sparse('match', value.startsWith('{') ? `${prop}=${value}` : `${prop}="${value}"`);
  }
  if (kind !== 'todo' && preset === undefined) {
    const ask = {
      regexp: { prompt: 'Regexp:', title: 'Show matching lines', help: 'Shows the lines that match an Emacs regexp, and the headings above them.' },
      match: { prompt: 'Match:', title: 'Show matching headings', help: 'Tags such as work+urgent-home, work|home or {regexp}, then / and TODO keywords, or Effort="5h", PRIORITY="A" and LEVEL=2.' },
      'todo-keyword': { prompt: 'Keyword (or KWD1|KWD2|...):', title: 'Show entries with a TODO keyword', help: 'One or more keywords, separated by |.' },
    }[kind];
    arg = await askText({ ...ask, ok: 'Show' });
    if (arg === undefined || false) return;
  }
  const b = currentBuffer();
  let r;
  try { r = sparseTree(b.text, cur.a, { kind, arg, caseFold: ({ nil: false, smart: 'smart' })[setting('org-occur-case-fold-search')] ?? true, detail: sparseDetail(kind === 'match' ? 'tags-tree' : 'occur-tree'), base: more ? b.folds : null, ...treePart(b) }); } catch (e) { failure(e); return; }
  const at = cursorOffset();
  session.setFolds(b.id, r.folds);
  sparseMarks.set(shownId, more ? [...marksNow(), ...r.ranges].sort((x, y) => x.line - y.line || x.from - y.from) : r.ranges);
  hit = null;
  if (viewMode() === 'text') placeOffset(kind === 'match' ? at : sparseStart(b)); // after a match of tags and properties the cursor stays on its text; if that is folded away it lands on the heading above
  paintOverlay();
  if (kind === 'match') return;
  message(kind === 'regexp' ? (r.lines.length ? `${r.lines.length} match${r.lines.length === 1 ? '' : 'es'}` : `No matches for ${arg}`) : `${r.lines.length} TODO ${r.lines.length === 1 ? 'entry' : 'entries'} found`);
}

/** M-g n and M-g p: to a later or earlier match of the sparse tree that is showing. */
function gotoSparseMatch(n) {
  const text = currentBuffer().text;
  const spots = marksNow().map((m) => lineOffset(text, m.line) + m.from);
  const p = cursorOffset();
  const next = n > 0 ? spots.filter((x) => x > p)[n - 1] : spots.filter((x) => x < p).at(n);
  if (next === undefined) { message('No more matches', true); beep(); return; }
  placeOffset(next);
}

/** C-c / d: the unfinished entries with a deadline that is past due or within 14 days. */
function sparseDeadlines() {
  if (finding || shownId === null) return;
  const days = arg?.num ?? (arg?.list ? 100000 : 14); // C-u alone: Emacs says 100000 days and shows every deadline (v0.1.90 dw-cu)
  const t = todayDate();
  const b = currentBuffer();
  const r = deadlineSparse(b.text, cur.a, { days, today: t.toISOString().slice(0, 10), detail: sparseDetail('occur-tree'), ...treePart(b) });
  const at = cursorOffset();
  session.setFolds(b.id, r.folds);
  sparseMarks.delete(shownId);
  hit = null;
  if (viewMode() === 'text') placeOffset(sparseStart(b));
  paintOverlay();
  message(`${r.count} deadlines past-due or due within ${days} days`);
}

/** The date type C-c / c cycles through for the next b, a or D (org-sparse-tree-default-date-type's choices). */
const SPARSE_TYPES = [null, 'all', 'scheduled', 'deadline'];
const SPARSE_LABELS = { '': 'scheduled/deadline', all: 'all timestamps', scheduled: 'only scheduled', deadline: 'only deadline' };
let sparseType = null;

/** A sparse tree of the entries whose SCHEDULED or DEADLINE date is before, after or between dates (C-c / b, a, D). */
async function sparseDates(mode) {
  if (finding || shownId === null) return;
  const type = sparseType;
  const iso = async (label) => { const st = await askStamp('', false, false, null, '', label); return st === null ? null : /\d{4}-\d\d-\d\d/.exec(st)[0]; };
  const from = await iso(mode === 'before' ? 'Before date' : mode === 'after' ? 'After date' : 'Start date');
  if (from === null) return;
  const to = mode === 'between' ? await iso('End date') : null;
  if (mode === 'between' && to === null) return;
  const b = currentBuffer();
  const r = dateSparse(b.text, cur.a, { mode, from, to, type, detail: sparseDetail('occur-tree'), ...treePart(b) });
  const at = cursorOffset();
  session.setFolds(b.id, r.folds);
  sparseMarks.delete(shownId);
  hit = null;
  if (viewMode() === 'text') placeOffset(sparseStart(b));
  paintOverlay();
  message(`${r.count} entries ${mode === 'between' ? `between ${from} and ${to}` : `${mode} ${from}`}`);
}

/** The match Find shows in the Document view, which has no cursor: its words are marked in the row. */
let outlineHit = null;
function paintOutlineHit() {
  const root = $('outline');
  for (const e of [...root.querySelectorAll('mark.find')]) e.replaceWith(...e.childNodes);
  root.normalize();
  if (!outlineHit || viewMode() !== 'outline') return;
  const text = currentBuffer().text;
  const line = text.slice(0, outlineHit.start).split('\n').length - 1;
  const row = root.querySelector(`[data-line="${line}"]`);
  if (!row) return;
  const lineStart = text.lastIndexOf('\n', outlineHit.start - 1) + 1;
  const word = text.slice(outlineHit.start, Math.min(outlineHit.end, text.indexOf('\n', outlineHit.start) < 0 ? text.length : text.indexOf('\n', outlineHit.start)));
  let nth = 0;
  for (let i = text.indexOf(word, lineStart + Number(row.dataset.skip ?? 0)); i >= 0 && i < outlineHit.start; i = text.indexOf(word, i + 1)) nth++;
  const walker = document.createTreeWalker(row, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(), seen = 0; node; node = walker.nextNode()) {
    for (let i = node.data.indexOf(word); i >= 0 && word !== ''; i = node.data.indexOf(word, i + 1)) {
      if (seen++ !== nth) continue;
      const r = document.createRange();
      r.setStart(node, i); r.setEnd(node, i + word.length);
      const mark = h('mark', { class: 'find' });
      r.surroundContents(mark);
      mark.scrollIntoView({ block: 'center' });
      return;
    }
  }
  row.scrollIntoView({ block: 'center' });
}

/** How a line break shows in the search field, which has one line. */
const LINE_BREAK = '␊';
/** The regexp for whole words or a whole symbol: the words of the text with anything but words between them. `lax` leaves the end of the last one open. */
function wholePattern(q, kind, lax) {
  const quote = (x) => x.replace(/[\\.*+?[^$]/g, '\\$&');
  if (kind === 'symbol') return `\\_<${quote(q)}${lax ? '' : '\\_>'}`;
  return `\\<${q.split(/[^\p{L}\p{N}]+/u).filter(Boolean).join('\\W+')}${lax ? '' : '\\>'}`;
}

/** The keys after M-s in a search, for the card of next keys. */
const SEARCH_KEYS = Object.fromEntries([['SPC', 'spaces'], ["'", 'accents'], ['i', 'invisible'], ['o', 'occur'], ['C-e', 'line'], ['c', 'case'], ['r', 'regexp'], ['w', 'word'], ['_', 'symbol'], ['M->', 'last'], ['M-<', 'first'], ['.', 'symbol-at-point'], ['M-.', 'thing-at-point'], ...['r', 'l', 'p', '.', 'u'].map((k) => [`h ${k}`, `highlight ${k}`])].map(([k, what]) => [`M-s ${k}`, `Search: ${what}`]));
/** `whole` is 'word' or 'symbol'; `first` is the text to start with and where it stands: the search shows that match at once. */
function startFind(backward = false, regexp = false, { whole: asked = null, first = null } = {}) {
  if (finding || shownId === null) return;
  const inOutline = viewMode() === 'outline'; // Find stays in the Document view, which has no cursor: it starts at the top of the buffer
  let virtual = { start: 0, end: 0 };
  finding = inOutline ? { ...virtual, folds: currentBuffer().folds } : { start: toFull(cur.proj, editor.selectionStart), end: toFull(cur.proj, editor.selectionEnd), folds: currentBuffer().folds };
  let mb;
  let dir = backward;
  let kind = asked; // 'word' or 'symbol': whole words (M-s w) or whole symbols (M-s _)
  let editing = false; // M-e, M-p, M-n: the text is being edited, and RET goes on searching
  let oneShot = false; // RET with nothing typed: the text is typed first, and RET searches once
  // The prompt as Emacs words it: I-search:, Regexp I-search:, Failing regexp I-search backward:, Wrapped I-search:
  const name = (lead = '') => `${[lead, regexp ? 'regexp' : kind ?? '', oneShot ? 'search' : 'I-search', dir ? 'backward' : ''].filter(Boolean).join(' ').replace(/^./, (c) => c.toUpperCase())}:`;
  const input = () => mb.input;
  // The other matches around the one shown, in more text than a screen holds; as in Emacs, not in the whole file at once
  const allNear = (text, { q, how }, found) => {
    const from = text.lastIndexOf('\n', Math.max(0, found.start - 8000)) + 1;
    const part = text.slice(from, found.end + 8000);
    const list = [];
    for (let at = 0; list.length < 500;) {
      const x = search(part, q, { ...how, backward: false, from: at, wrap: false });
      if (!x || x.end === x.start) break;
      list.push({ start: x.start + from, end: x.end + from });
      at = x.end;
    }
    return list;
  };
  const show = (found) => {
    const b = currentBuffer();
    const opened = revealMatch(cur.a.foldables, finding.folds, b.text.slice(0, found.start).split('\n').length - 1);
    if (JSON.stringify(opened) !== JSON.stringify(b.folds)) session.setFolds(b.id, opened);
    if (inOutline) { virtual = { start: found.start, end: found.end }; outlineHit = virtual; paintOutlineHit(); renderModeLine(); return; }
    const start = toShown(cur.proj, found.start);
    const m = { start, end: toShown(cur.proj, found.end) };
    editor.setSelectionRange(m.start, m.end);
    showCaret(m.start);
    hit = m.end > m.start ? m : linkAt(cur.proj, m.start) ?? m; // found in the hidden address of a link: the link's text shows it
    lazyHits = () => (sought ? allNear(currentBuffer().text, sought, found).map((x) => ({ start: toShown(cur.proj, x.start), end: toShown(cur.proj, x.end) })).filter((x) => x.end > x.start) : []);
    paintOverlay();
    renderModeLine();
  };
  // As in Emacs, a search that runs out of matches fails first; asking again in the same direction goes on from the other end.
  let failing = false;
  let retry = false; // what is searched for was changed while it failed: the next C-s looks again from here before it wraps (conformance 0.1.261 s02770)
  let lax = true; // M-s SPC: a space in the text matches any run of spaces and tabs
  let folding = false; // M-s ': a letter matches the same letter with an accent
  let visibleOnly = false; // M-s i: text that is folded away is passed over
  let exact = null; // M-c: true when case counts, false when it does not, null to go by the text typed
  let current = null; // the match shown now; typing goes on from it
  let currentQuery = ''; // the text that found it
  let pt = null; // where the cursor is: after the last match, or before it when that search went backward; what fails leaves it there (conformance 0.1.263)
  let afresh = false; // M-p or M-n found no earlier search: the next C-s or C-r searches from where the search began
  let edited = false; // the text edited with M-e was not found: C-s and C-r then go on from the end of the buffer
  let repeated = false; // C-s or C-r went on from a match
  const origin = inOutline ? 0 : toFull(cur.proj, editor.selectionStart);
  const plainQuery = () => input().value.replaceAll(LINE_BREAK, '\n');
  /** Looks for the text; whether it was found. `partial`: the last word or symbol may be a part of one, while it is typed. */
  let sought = null; // what the shown match was looked for with
  const go = (backward, from, wrap = false, partial = false, limit = Infinity) => {
    const q = plainQuery();
    if (q === '') { mb.setPrompt(name()); return false; }
    let m;
    const how = kind === null ? { backward, regexp, exact, lax, folding } : { backward, regexp: true, exact: exact ?? isCaseSensitive(q) };
    const text = currentBuffer().text;
    const folded = visibleOnly ? hiddenLines(cur.a.foldables, currentBuffer().folds) : null; // what an earlier match opened is visible
    const seen = (x) => !folded?.has(text.slice(0, x.start).split('\n').length - 1);
    const look = (at, round) => search(text, kind === null ? q : wholePattern(q, kind, partial), { ...how, from: at, wrap: round, limit });
    try {
      m = look(from, wrap);
      for (let turned = !!m?.wrapped; m && !seen(m);) { m = look(backward ? m.start : m.end, wrap && !turned); if (m && turned) m.wrapped = true; else turned = !!m?.wrapped; }
    } catch { m = null; }
    if (!m) { failing = true; mb.setPrompt(name('failing'), true); beep(); return false; }
    failing = false;
    current = m;
    pt = backward ? m.start : m.end;
    sought = { q: kind === null ? q : wholePattern(q, kind, partial), how };
    currentQuery = input().value;
    mb.setPrompt(m.wrapped ? name('wrapped') : name());
    show(m);
    return true;
  };
  // Every step of the search is kept, so DEL takes the last one back: a letter, a C-s, what C-w added (conformance 0.1.256 sk-12 to sk-15).
  const steps = [];
  const now = () => ({ value: input().value, dir, regexp, kind, exact, lax, folding, visibleOnly, current, currentQuery, failing, retry, pt });
  let stable = null;
  const step1 = (f) => { steps.push(stable); f(); stable = now(); };
  const toggle = (f) => { f(); stable = now(); }; // a key that changes how is searched is no step of its own: DEL takes the letter before it
  const undoStep = (s = steps.pop()) => {
    ({ dir, regexp, kind, exact, lax, folding, visibleOnly, current, currentQuery, failing, retry, pt } = s);
    input().value = s.value;
    stable = s;
    if (current) show(current);
    else { session.setFolds(shownId, finding.folds); editor.setSelectionRange(toShown(cur.proj, finding.start), toShown(cur.proj, finding.end)); hit = null; paintOverlay(); }
    mb.setPrompt(name(failing ? 'failing' : ''), failing);
  };
  const end = (restore) => {
    if (restore) {
      if (JSON.stringify(currentBuffer().folds) !== JSON.stringify(finding.folds)) session.setFolds(shownId, finding.folds);
      if (!inOutline) editor.setSelectionRange(toShown(cur.proj, finding.start), toShown(cur.proj, finding.end));
    }
    const point = !restore && !inOutline && current ? pt : null; // nothing is selected
    if (!restore && current) {
      const b = currentBuffer();
      const kept = keepMatch(cur.a.foldables, finding.folds, b.text.slice(0, current.start).split('\n').length - 1);
      if (JSON.stringify(kept) !== JSON.stringify(b.folds)) session.setFolds(b.id, kept);
    }
    outlineHit = null;
    if (inOutline) paintOutlineHit();
    if (!inOutline && !restore && toFull(cur.proj, editor.selectionStart) !== finding.start) { places.push({ kind: 'place', id: shownId, offset: finding.start }); showBack(); }
    const from = finding.start;
    if (!restore) { mb.remember(currentQuery); if (input().value !== '') lastSearch = input().value; }
    finding = null;
    lazyHits = null;
    hit = null;
    paintOverlay();
    mb.close();
    if (point !== null) placeOffset(point);
    if (point !== null && point !== from) { pushMark(from); message('Mark saved where search started'); } else message('');
    renderModeLine();
  };
  const selStart = () => (inOutline ? virtual.start : toFull(cur.proj, editor.selectionStart));
  const selEnd = () => (inOutline ? virtual.end : toFull(cur.proj, editor.selectionEnd));
  // C-s, C-r and the buttons go to the next or previous match; the prompt names the direction last used.
  const step = (back) => {
    if (input().value === '' && lastSearch !== '') { input().value = lastSearch; dir = back; mb.setPrompt(name()); return go(back, pt ?? origin); }
    const turned = back !== dir;
    dir = back;
    mb.setPrompt(name());
    const wraps = failing && (!turned || edited) && !retry;
    retry = false;
    edited = false;
    repeated = true;
    return go(back, pt ?? origin, wraps);
  };
  /** C-s and C-r with a number: that many matches on, or that many back while the direction stays. */
  const stepBy = (back, n) => step1(() => {
    if (afresh) { afresh = false; dir = back; go(back, origin); return; }
    if (n > 0) { for (let i = 0; i < n && step(back); i++); return; }
    // The other way; a search that went that way already and failed goes on from the other end. The direction is `back` again after it
    const wraps = failing && dir !== back && !retry;
    retry = false;
    repeated = true;
    let found = true;
    for (let i = 0; i > n && found; i--) found = go(!back, back ? selEnd() : selStart(), i === 0 && wraps);
    dir = back;
    if (found) pt = dir ? current.start : current.end; else go(back, current?.start ?? origin);
    failing = false;
    mb.setPrompt(name());
  });
  /** Adds text of the buffer after the match to what is searched for (C-w, C-M-w, C-M-y, M-s C-e), n times; it is made lowercase while case does not count. */
  const add = (more, n = 1) => {
    const text = currentBuffer().text;
    let p = current ? (dir ? current.end : pt) : origin;
    let t = '';
    for (let i = 0; i < n; i++) { const x = more(text, p); t += x; p += x.length; }
    const q = input().value;
    const counts = exact ?? /[A-Z]/.test(q);
    if (regexp) t = t.replace(/[\\.*+?[^$]/g, '\\$&'); // text of the buffer stands for itself
    input().value = q + (counts ? t : t.toLowerCase()).replaceAll('\n', LINE_BREAK);
    input().dispatchEvent(new Event('input', { bubbles: true }));
  };
  const oneChar = (t, p) => (p < t.length ? String.fromCodePoint(t.codePointAt(p)) : '');
  /** A word (or a symbol) with what stands before it when it begins at the next character or the one after, else one character. */
  const wordOrChar = (inWord) => (t, p) => {
    const one = oneChar(t, p);
    const at = inWord.test(one) ? p : inWord.test(oneChar(t, p + one.length)) ? p + one.length : -1;
    if (at < 0) return one;
    let e = at;
    for (let c = oneChar(t, e); c !== '' && inWord.test(c); c = oneChar(t, e)) e += c.length;
    return t.slice(p, e);
  };
  const lineAfter = (t, p) => { const at = t[p] === '\n' ? p + 1 : p; const e = t.indexOf('\n', at); return t.slice(p, e < 0 ? t.length : e); };
  const whole = (k) => toggle(() => { kind = kind === k ? null : k; regexp = false; retry = failing; failing = false; mb.setPrompt(name()); }); // the match shown stays (conformance 0.1.262 t00388, t00422)
  const farthest = (last) => { step1(() => {}); step1(() => { if (go(last, last ? currentBuffer().text.length : 0)) pt = dir ? current.start : current.end; }); };
  /** C-M-d: takes the last n characters of the text away, whatever step they came with, and looks again from the start of the match. */
  const shorten = (n) => step1(() => {
    input().value = [...input().value].slice(0, -n).join('');
    if (input().value === '') { failing = false; mb.setPrompt(name()); return; }
    go(dir, current ? (dir ? current.end : current.start) : origin);
  });
  /** C-M-z: adds the text up to a character that is asked for. */
  const upTo = (c) => {
    const text = currentBuffer().text; const p = current?.end ?? origin; const at = text.indexOf(c, p + 1);
    if (at < 0) { message(`‘${c}’ not found`, true); beep(); return; }
    add(() => text.slice(p, at));
  };
  /** M-s M-.: ends this search and starts one for what is at the cursor. */
  const atPoint = () => {
    const p = pt ?? origin;
    if (thingAt(currentBuffer().text, p) === null) { message('No thing at point', true); beep(); return; }
    end(false);
    findThing(p);
  };
  /** RET after M-e or M-p: goes on searching for the edited text; C-s and C-r look for a text that stayed the same from where the search began. */
  const resume = (key, back = dir) => { editing = false; dir = back; if (key === 'RET' && input().value === stable.value) { mb.setPrompt(name()); return; } const same = input().value === stable.value; step1(() => { edited = !go(dir, same ? origin : dir ? selStart() : selEnd()); }); };
  const once = () => {
    const q = input().value;
    if (q !== '' && !go(dir, origin)) { const said = name('failing').slice(0, -1); mb.remember(q); end(true); message(`${said}: ${q}`, true); return; }
    end(false);
  };
  /** M-TAB: completes the text from the earlier searches that begin with it. */
  const completeIt = () => {
    const q = input().value;
    const all = [...new Set(mb.past())].filter((x) => x.startsWith(q));
    if (!all.length) { message('No earlier search begins with this', true); beep(); return; }
    let common = all[0];
    for (const x of all) { let k = 0; while (k < common.length && common[k] === x[k]) k++; common = common.slice(0, k); }
    if (common === q) { message(all.length > 1 ? all.slice(0, 6).join(', ') : 'Sole completion'); return; }
    input().value = common;
    input().dispatchEvent(new Event('input', { bubbles: true }));
  };
  const cases = () => toggle(() => { retry = failing; exact = !(exact ?? /[A-Z]/.test(input().value)); message(exact ? 'Case counts' : 'Case does not count'); }); // the match shown stays: the next C-s goes by it (conformance 0.1.261)
  // The match shown stays, as with M-c
  const spaces = () => toggle(() => { retry = failing; lax = !lax; message(lax ? 'Match spaces loosely' : 'Match spaces literally'); });
  const accents = () => toggle(() => { retry = failing; folding = !folding; message(folding ? 'Match letters with accents too' : 'Match letters as typed'); });
  const invisible = () => toggle(() => { retry = failing; visibleOnly = !visibleOnly; message(visibleOnly ? 'Match visible text' : 'Match invisible text'); });
  /** What was searched for, as a regexp for the commands that go on with it. */
  const asPattern = () => {
    const q = plainQuery();
    const loose = { lax, folding };
    return { q, regexp: regexp ? q : kind ? wholePattern(q, kind) : isLoose(q, loose) ? looseRegexp(q, currentBuffer().text, loose) : q.replace(/[\\.*+?[^$]/g, '\\$&'), fold: !(exact ?? isCaseSensitive(q)) };
  };
  const listIt = () => { const p = asPattern(); if (p.q === '') { message('Nothing to list', true); beep(); return; } end(false); occurList([shownId], p.regexp, { name: p.q, fold: p.fold }); };
  const lightIt = (lines = false) => { const p = asPattern(); if (p.q === '') { message('Nothing to highlight', true); beep(); return; } end(false); hiLight(p.regexp, { fold: p.fold, lines }).catch(failure); };
  const switchRegexp = () => toggle(() => { regexp = !regexp; kind = null; failing = false; mb.setPrompt(name()); go(dir, dir ? selEnd() : selStart()); retry = failing; });
  const replaceIt = (rx) => { const q = plainQuery(); const at = current?.start ?? origin; end(false); placeOffset(at); queryReplace(rx, q === '' ? null : q); };
  let until = false; // C-M-z was typed, and the next key is the character
  let afterMs = null; // the keys after an M-s (or an M-s h), while the next key is to come
  const WORD = /^[\p{L}\p{N}]/u;
  const SYMBOL = /^[\p{L}\p{N}_-]/u;
  // The keys of the search; each is given the number typed before it (1 when there is none)
  const OWN = { 'C-w': (n) => add(wordOrChar(WORD), n), 'C-M-w': (n) => add(wordOrChar(SYMBOL), n), 'C-M-y': (n) => add(oneChar, n), 'C-j': () => add(() => '\n'),
    'C-s': (n) => stepBy(false, n), 'C-r': (n) => stepBy(true, n), 'M-c': cases, 'M-r': switchRegexp, 'M-e': () => { editing = true; }, 'M-s': () => { afterMs = AFTER_MS; message('M-s-'); },
    'C-M-d': shorten, 'C-M-z': () => { afterMs = null; until = true; message('Yank until character: '); },
    'M-TAB': completeIt, 'C-M-i': completeIt, 'M-%': () => replaceIt(false), 'C-M-%': () => replaceIt(true) };
  const HI = { r: () => lightIt(), '.': () => { end(false); hiSymbol(); }, u: () => { end(false); hiRemove().catch(failure); }, l: () => lightIt(true), p: () => { end(false); hiAsk('phrase').catch(failure); } };
  const AFTER_MS = { SPC: spaces, "'": accents, i: invisible, o: listIt, h: () => { afterMs = HI; message('M-s h-'); }, 'C-e': () => add(lineAfter), c: cases, r: switchRegexp, w: () => whole('word'), _: () => whole('symbol'), 'M->': () => farthest(true), 'M-<': () => farthest(false), 'M-.': atPoint };
  // In Emacs a key that means nothing to the search ends it and then does what it always does. These stay with the field: repeating, leaving, quoting, yanking and the search history.
  const FIELD = new Set(['C-M-s', 'C-M-r', 'C-g', 'RET', 'ESC', 'DEL', 'M-DEL', 'C-q', 'C-u', 'C-y', 'M-y', 'M-n', 'M-p', 'C-h']);
  const MOVES = { '<up>': 'C-p', '<down>': 'C-n', '<left>': 'C-b', '<right>': 'C-f' };
  const EDGES = { Home: 'C-a', End: 'C-e', PageDown: 'C-v', PageUp: 'M-v' };
  const before = (e) => {
    if (inOutline || e.isComposing || (e.metaKey && !e.altKey) || MODIFIER_KEYS.includes(e.key) || fieldKeys.quoting(input())) return false;
    const typed = chordOf({ key: e.key, ctrl: e.ctrlKey, meta: e.altKey, shift: e.shiftKey });
    if (until) { until = false; message(''); if (typed === null) upTo(e.key); else if (typed === 'SPC') upTo(' '); else { message(`‘${typed}’ not found`, true); beep(); } return true; }
    if (afterMs) {
      const keys = afterMs;
      afterMs = null;
      const f = keys[typed ?? (e.key === ' ' ? 'SPC' : e.key)];
      if (f) { message(''); f(); } else { kmBreak(null, keys === HI ? 2 : 1); end(false); message(`M-s ${keys === HI ? 'h ' : ''}${typed ?? e.key} is undefined`, true); beep(); } // and the search is over (conformance 0.1.266 v0196)
      return true;
    }
    if (editing) { // the field has its keys to itself; RET, C-s and C-r go on searching, and C-f at the end takes the next character of the text
      if (typed === 'RET') resume(typed); else if (typed === 'C-s' || typed === 'C-r') resume(typed, typed === 'C-r');
      else if (typed === 'C-f' && input().selectionStart === input().value.length) add(oneChar);
      else return false;
      return true;
    }
    if (oneShot) { if (typed !== 'RET') return false; once(); return true; }
    if (typed === 'RET' && input().value === '') { oneShot = true; mb.setPrompt(name()); return true; }
    if (typed === 'M-p' || typed === 'M-n') { editing = mb.past().length > 0; afresh = !editing; return false; }
    const chord = typed === null ? (e.ctrlKey || e.altKey || e.shiftKey ? null : EDGES[e.key] ?? null) : MOVES[typed] ?? typed;
    if (chord === null || FIELD.has(chord) || (/^C-[cxv]$/.test(chord) && e.key.length === 1 && !godControl.on() && kmacro.replaying === 0)) return false; // without god-mode a held Ctrl+C, Ctrl+X and Ctrl+V copy, cut and paste, as in the text
    if (OWN[chord]) { const a = fieldKeys.takeArg(input()); OWN[chord](a?.list ?? a?.num ?? 1); return true; }
    if (!Object.keys(KEYS_LIVE).some((k) => k === chord || k.startsWith(`${chord} `))) return false;
    const a = fieldKeys.takeArg(input());
    kmPassOn(); // it is recorded where it runs
    end(false);
    if (a) argState = a.list ? { u: Math.round(Math.log(a.list) / Math.log(4)), digits: '' } : { u: 0, digits: String(a.num) };
    if (/^C-[cxv]$/.test(chord)) { runChord(chord, { preventDefault() {} }, true); return true; } // the prefixes and scrolling, which the text leaves to the browser
    const ctrl = /(?:^|-)C-/.test(chord); const meta = /(?:^|-)M-/.test(chord);
    const key = chord === typed ? e.key : chord.at(-1);
    editor.dispatchEvent(new KeyboardEvent('keydown', { key, ctrlKey: ctrl, altKey: meta, shiftKey: chord === typed && e.shiftKey, bubbles: true, cancelable: true }));
    return true;
  };
  mb = mini.open({
    prompt: name(),
    label: 'Search',
    god: { keys: SEARCH_KEYS, pending: () => (afterMs === null ? '' : afterMs === HI ? 'M-s h' : 'M-s'), raw: () => until },
    historyKey: 'search',
    before,
    onInput: () => {
      if (editing || oneShot) return;
      const q = plainQuery();
      if (failing && !retry && !regexp && !kind && q.length > stable.value.length && q.startsWith(stable.value.replaceAll(LINE_BREAK, '\n'))) { step1(() => {}); mb.setPrompt(name('failing'), true); beep(); return; } // more of what is not there is not looked for
      const loose = !regexp && !kind && isLoose(q, { lax, folding });
      const limit = dir ? Math.min(repeated ? Infinity : origin, loose && current ? current.start + q.length : Infinity) : Infinity;
      step1(() => { if (go(dir, dir ? (current ? (regexp || kind || loose ? current.start + 1 : Math.min(limit, current.start + q.length)) : origin) : (current ? current.start : origin), false, true, regexp || kind ? Infinity : limit) || input().value !== '') return; failing = false; });
    },
    onKey(e) {
      if (e.key === 'Enter') { e.preventDefault(); if (oneShot) once(); else end(false); return true; }
      if (e.ctrlKey && e.key === 'g' && failing && !retry) { // the first C-g goes back to the last step that found something and the search goes on
        e.preventDefault(); e.stopPropagation();
        let s = steps.pop();
        while (s.failing && steps.length) s = steps.pop();
        undoStep(s);
        kmBreak(); // it ends the definition of a macro all the same (conformance 0.1.266 v0099)
        return true;
      }
      if (e.key === 'Escape' || (e.ctrlKey && e.key === 'g')) { e.preventDefault(); e.stopPropagation(); end(true); kmBreak('Quit'); return true; }
      if (e.ctrlKey && (e.key === 's' || e.key === 'r')) { e.preventDefault(); stepBy(e.key === 'r', 1); return true; }
      if (e.altKey && e.key === 'r') { e.preventDefault(); switchRegexp(); return true; }
      return false;
    },
    buttons: [
      { label: '▲', aria: 'Previous match', key: 'C-r', onclick: () => stepBy(true, 1) },
      { label: '▼', aria: 'Next match', key: 'C-s', onclick: () => stepBy(false, 1) },
      { label: '✕', aria: 'Cancel search', key: 'C-g', onclick: () => { end(true); kmBreak('Quit'); } },
    ],
  });
  input().dataset.search = '';
  mb.leave = () => end(false);
  kmLive(mb, (rang) => {
    if (rang && failing && !dir && current && input().value !== currentQuery) pt = current.start; // a macro that stops because more of the text is not found leaves the cursor before what was (conformance 0.1.266 v0016)
    end(false);
  });
  if (first) {
    input().value = first.text;
    current = { start: first.start, end: first.start + first.text.length };
    pt = current.end;
    currentQuery = first.text;
    show(current);
  }
  stable = now();
  input().addEventListener('beforeinput', (e) => {
    const n = input().value.length;
    if (inOutline || e.inputType !== 'deleteContentBackward' || !e.cancelable || e.isComposing || editing || oneShot || !steps.length || input().selectionStart !== n || input().selectionEnd !== n) return;
    e.preventDefault();
    undoStep();
  });
}

// ---- Setup, settings, export and import --------------------------------------------------------------

const FIELDS = {
  github: { title: 'GitHub', fields: [['github.owner', 'Owner', false], ['github.repo', 'Repository', false], ['github.branch', 'Branch (main if empty)', false]], secret: ['github.token', 'Access token'] },
  webdav: { title: 'WebDAV', fields: [['webdav.url', 'Server address', false], ['webdav.username', 'User name', false]], secret: ['webdav.password', 'Password'] },
};

/** What each place for the token and passwords means, under the field that names it. */
const SECRETS_NOTE = {
  keystore: 'Encrypted with a key that only this phone holds.',
  keychain: 'Encrypted with a key that only this phone holds.',
  'private storage': 'Not encrypted yet. Serita tries again to move it to the phone\'s secure storage when it next starts.',
  'browser storage': 'Stored in this browser, on this device only.',
};

async function setup(p) {
  const def = FIELDS[p];
  const cur = config.settings();
  const hasSecret = !!config.secrets()[def.secret[0]];
  await panel((sheet, close) => {
    const inputs = def.fields.map(([key, label]) => [key, h('input', { value: cur[key] ?? '', autocapitalize: 'off', spellcheck: 'false', 'aria-label': label })]);
    const secret = h('input', { type: 'password', placeholder: hasSecret ? 'Unchanged' : '', autocomplete: 'off', 'aria-label': def.secret[1] });
    put(sheet, h('h2', {}, def.title),
      ...inputs.map(([key, input], i) => h('div', {}, h('label', {}, def.fields[i][1]), input)),
      h('div', {}, h('label', {}, def.secret[1]), secret, h('p', { class: 'kept' }, SECRETS_NOTE[vault.where()])),
      h('div', { class: 'row' },
        h('button', { onclick: () => close(undefined) }, '‹ Settings'),
        h('button', { class: 'danger', onclick: async () => {
          if (!(await ask(`Reset ${def.title}?`, `The ${def.title} settings and the saved ${def.secret[1].toLowerCase()} are removed.`, [{ label: 'Cancel', value: false }, { label: 'Reset', value: true, primary: true }]))) return;
          config.update({ settings: Object.fromEntries(def.fields.map(([k]) => [k, ''])), secrets: { [def.secret[0]]: '' } });
          try { await config.stored(); await rebuild(); await updatePending(); message(`${def.title} reset`); } catch (e) { failure(e); }
          close(true);
        } }, 'Reset'),
        h('button', { class: 'primary', onclick: async () => {
          // A token never has spaces or line breaks; they come from copying, and the browser refuses to send them.
          const secretValue = p === 'github' ? secret.value.trim() : secret.value;
          if (p === 'github' && /[^\x21-\x7e]/.test(secretValue)) { message('The token has characters a GitHub token never contains; paste it again', true); return; }
          if (p === 'webdav') { const u = inputs.find(([k]) => k === 'webdav.url')[1].value.trim(); if (u !== '' && !isSecureUrl(u)) { message('Server address must start with https://', true); return; } }
          config.update({ settings: Object.fromEntries(inputs.map(([k, i]) => [k, i.value.trim()])), secrets: secretValue ? { [def.secret[0]]: secretValue } : {} });
          try { await rebuild(); await updatePending(); await config.stored(); message(config[`${p}Ready`]() ? `${def.title} set up` : `${def.title} needs every field before it can be used`); } catch (e) { failure(e); }
          close(true);
        } }, 'Save')));
  });
}

/** Settings, Syncing: the calendar and the address book kept on a CalDAV and a CardDAV server. */
const syncing = createSyncing({
  config, store: localStorage, now: () => app.clock.now(), log: (t) => dlog(t, 'sync'),
  texts: {
    calendar: async () => [await agendaCalendarText()],
    contacts: async () => (await contactSources()).map((f) => exportVcard(f.text, { style: exportChoice.layout, version: '3.0' })),
  },
});

/** The calendar to send: the agenda over the Syncing window, with the agenda's own settings (diary, holidays, birthdays, weather and sun). */
async function agendaCalendarText() {
  const files = await agendaSources();
  if (!files.length) return '';
  await refreshWeather();
  const diary = await diaryData();
  placeForSun();
  placeForWeather();
  const { back, ahead } = syncing.settings();
  const today = todayDate();
  const view = agenda(files, { start: new Date(today.getTime() - back * 86400000), span: back + 1 + ahead, today, now: localClock(), timeGrid: false, filter: null, prefix: prefixOpts(), diary, holidays: holidaysInAgenda() ? holidayOpts() : null, contacts: contactOpts() });
  const ics = icsOptions();
  const alarm = Number(setting('appt-message-warning-time') ?? 12);
  return agendaIcs(view, files, { now: app.clock.now(), alarm: Number.isFinite(alarm) ? alarm : 12, includeBody: ics.includeBody, excludeTags: ics.excludeTags, name: 'Serita agenda' });
}

async function contactSources() {
  const files = [];
  for (const name of contactNames()) {
    const open = session.state().buffers.find((b) => b.name === name);
    if (open) { files.push({ name, text: open.text }); continue; }
    const r = await readSaved(name).catch(() => null);
    if (r) files.push({ name, text: r.text });
  }
  return files;
}

function syncSummary() {
  const s = syncing.settings();
  const on = [s.calendar && 'Calendar', s.contacts && 'Contacts'].filter(Boolean);
  return on.length ? on.join(', ') : 'Not set up';
}

let syncRunning = false;
let calendarDay = null; // the day the calendar was last offered to the server: what is shown for "today" (weather, sun, a today-p diary line) is that day's
/** Syncs without asking: at launch (both), when a new forecast arrives, and when the day changes while the app stays open or is resumed (the calendar). A refused login stops it until the settings change. */
async function syncSoon(only = null) {
  const s = syncing.settings();
  if (syncRunning || syncing.stopped() || (!s.calendar && !s.contacts)) return;
  syncRunning = true;
  if (only !== 'contacts') calendarDay = todayDate().getTime();
  try {
    const r = await syncing.sync({ only });
    const bad = Object.values(r).find((x) => x?.error);
    if (bad) message(`Syncing: ${bad.error}`, true);
    else { const n = Object.values(r).reduce((a, x) => a + (x?.refused?.length ?? 0), 0); if (n) message(`Syncing: the server refused ${n} ${n === 1 ? 'object' : 'objects'}; see Settings, Syncing`, true); }
  } finally { syncRunning = false; }
}

async function syncingSheet() {
  const s = syncing.settings();
  const hasPassword = !!config.secrets()['sync.password'];
  let useWebdav = s.useWebdav;
  const field = (label, value, extra = {}) => h('input', { value, autocapitalize: 'off', spellcheck: 'false', autocomplete: 'off', 'aria-label': label, ...extra });
  const cal = field('Calendar address (CalDAV)', s.calendar, { placeholder: 'https://example.com/me/calendar/' });
  const con = field('Contacts address (CardDAV)', s.contacts, { placeholder: 'https://example.com/me/contacts/' });
  const back = field('Days back', String(s.back), { inputmode: 'numeric' });
  const ahead = field('Days ahead', String(s.ahead), { inputmode: 'numeric' });
  const user = field('User name', config.settings()['sync.username'] ?? '');
  const pass = field('Password', '', { type: 'password', placeholder: hasPassword ? 'Unchanged' : '' });
  const days = (input, label) => { const v = input.value.trim(); if (v !== '' && !/^\d+$/.test(v)) throw new Error(`${label} must be a whole number of days`); return v; };
  const save = () => {
    const window = { 'sync.back': days(back, 'Days back'), 'sync.ahead': days(ahead, 'Days ahead') };
    for (const [input, label] of [[cal, 'Calendar address'], [con, 'Contacts address']]) { const u = input.value.trim(); if (u !== '' && !isSecureUrl(u)) throw new Error(`${label} must start with https://`); }
    config.update({
      settings: { ...window, 'sync.calendar': cal.value.trim(), 'sync.contacts': con.value.trim(), 'sync.webdav': String(useWebdav), 'sync.username': user.value.trim() },
      secrets: pass.value ? { 'sync.password': pass.value } : {},
    });
    syncing.resume();
  };
  await panel((sheet, close) => {
    const login = h('div', { class: 'login' }, h('div', {}, h('label', {}, 'User name'), user), h('div', {}, h('label', {}, 'Password'), pass), h('p', { class: 'kept' }, SECRETS_NOTE[vault.where()]));
    const box = h('button', { class: 'item check sync', role: 'checkbox', onclick: () => { useWebdav = !useWebdav; draw(); } });
    const draw = () => {
      box.setAttribute('aria-checked', String(useWebdav));
      box.replaceChildren(tickBox(useWebdav), h('span', {}, 'Use WebDAV credentials'));
      login.classList.toggle('off', useWebdav); for (const f of [user, pass]) f.disabled = useWebdav; // dimmed and not gone, so what is under them stays
      for (const kind of ['calendar', 'contacts']) status[kind].textContent = busy ? 'syncing…' : syncing.line(kind);
    };
    const chosen = { calendar: true, contacts: true };
    const status = { calendar: h('span', { class: 'syncstatus' }), contacts: h('span', { class: 'syncstatus' }) };
    let busy = false;
    const pick = (kind, label) => {
      const b = h('button', { class: 'item check sync', role: 'checkbox', onclick: () => { chosen[kind] = !chosen[kind]; mark(); } });
      const mark = () => { b.setAttribute('aria-checked', String(chosen[kind])); b.replaceChildren(tickBox(chosen[kind]), h('span', { class: 'kind' }, label), status[kind]); };
      mark();
      return b;
    };
    const run = async (opts) => {
      if (!chosen.calendar && !chosen.contacts) { message('Tick Calendar or Contacts', true); return; }
      if (!(chosen.calendar && chosen.contacts)) opts = { ...opts, only: chosen.calendar ? 'calendar' : 'contacts' };
      try { save(); } catch (e) { message(e.message, true); return; }
      busy = true; draw();
      try { await syncing.sync(opts); } catch (e) { failure(e); }
      busy = false; draw();
    };
    draw();
    put(sheet, h('h2', {}, 'Syncing'),
      h('div', {}, h('label', {}, 'Calendar address (CalDAV)'), cal),
      h('div', {}, h('label', {}, 'Contacts address (CardDAV)'), con),
      h('div', { class: 'login' }, h('div', {}, h('label', {}, 'Days back'), back), h('div', {}, h('label', {}, 'Days ahead'), ahead)),
      box, login, pick('calendar', 'Calendar'), pick('contacts', 'Contacts'),
      h('div', { class: 'row rebuild' }, h('button', { onclick: () => run({}) }, 'Sync'), h('button', { onclick: () => run({ rebuild: true }) }, 'Rebuild')),
      h('div', { class: 'row' },
        h('button', { onclick: () => close(undefined) }, '‹ Settings'),
        h('button', { class: 'danger', onclick: async () => {
          if (!(await ask('Reset Syncing?', 'The addresses and the saved login are removed. Items already on the server stay until you sync again.', [{ label: 'Cancel', value: false }, { label: 'Reset', value: true, primary: true }]))) return;
          config.update({ settings: { 'sync.calendar': '', 'sync.contacts': '', 'sync.webdav': '', 'sync.username': '', 'sync.back': '', 'sync.ahead': '' }, secrets: { 'sync.password': '' } });
          try { await config.stored(); message('Syncing reset'); } catch (e) { failure(e); }
          close(true);
        } }, 'Reset'),
        h('button', { class: 'primary', onclick: async () => { try { save(); } catch (e) { message(e.message, true); return; } try { await config.stored(); message('Syncing saved'); } catch (e) { failure(e); } close(true); } }, 'Save')));
  });
}

function summary(p) {
  return (p === 'github' ? config.githubReady() : config.webdavReady()) ? 'Configured' : 'Not set up';
}

async function settings() {
  await dropParked();
  let query = '';
  let note = '';
  for (;;) {
    const what = await panel((sheet, close) => {
      const normal = h('div', { class: 'list' },
        h('button', { class: 'item', onclick: () => close('appearance') }, h('span', {}, 'Appearance'), metaOf(`${theme()[0].toUpperCase()}${theme().slice(1)}, ${fontSize()}px ›`)),
        h('button', { class: 'item', onclick: () => close('debugging') }, h('span', {}, 'Debug'), metaOf('›')),
        h('button', { class: 'item', onclick: () => close('emacs-settings') }, h('span', {}, 'Emacs'), metaOf(`${EMACS_ROWS.length} settings ›`)),
        h('button', { class: 'item', onclick: () => close('github') }, h('span', {}, 'GitHub'), metaOf(`${summary('github')} ›`)),
        h('button', { class: 'item', onclick: () => close('webdav') }, h('span', {}, 'WebDAV'), metaOf(`${summary('webdav')} ›`)),
        h('button', { class: 'item', onclick: () => close('syncing') }, h('span', {}, 'Syncing'), metaOf(`${syncSummary()} ›`)),
        h('div', { class: 'item' }, h('span', {}, 'Settings file'),
          h('span', { class: 'btns' }, h('button', { onclick: () => close('export') }, 'Export'), h('button', { onclick: () => close('import') }, 'Import'))),
        h('p', { class: 'note' }, `Tokens and passwords: [${vault.where()}]`));
      const found = h('div', { class: 'list' });
      const index = settingsIndex();
      const fill = () => {
        const on = searchWords(query).length > 0;
        normal.hidden = on; found.hidden = !on;
        found.replaceChildren();
        if (!on) return;
        let last = '';
        for (const r of index.filter((x) => rowAnswers(x, query))) {
          if (r.where !== last) { found.append(h('div', { class: 'sec' }, r.where)); last = r.where; }
          found.append(h('button', { class: 'item', onclick: () => close({ run: r.run }) }, h('span', {}, r.label), metaOf(r.meta ? `${r.meta} ›` : '›')));
        }
        if (!found.children.length) found.append(h('p', { class: 'none' }, 'No setting matches.'));
      };
      const input = h('input', { type: 'search', value: query, placeholder: 'Search settings', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', 'aria-label': 'Search settings' });
      input.addEventListener('input', () => { query = input.value; fill(); });
      fill();
      put(sheet, h('h2', {}, 'Settings'), note ? h('p', {}, note) : null, input, normal, found);
    }, { keep: 'settings' });
    note = '';
    if (what?.run) { const r = await what.run(); if (r === 'closed') return; if (typeof r === 'string') note = r; continue; }
    if (what === undefined) return;
    if (what === 'github' || what === 'webdav') await setup(what);
    else if (what === 'syncing') await syncingSheet();
    else if (what === 'emacs-settings') { if (await emacsSettings() === 'closed') return; }
    else if (what === 'appearance') await appearance();
    else if (what === 'debugging') await debugging('Settings');
    else if (what === 'export') { if ((await exportDialog()) !== BACK) return; }
    else { $('import-file').click(); return; }
  }
}

/** Settings, Emacs: [section, key, label, what the row shows, other words that find it]. Search matches the label, the Emacs variable and those words. */
const yesNo = (on) => (on ? 'On' : 'Off');
const modeName = (name) => ({ off: 'Off', time: 'Time', note: 'Note' }[name === 'org-log-done' ? logDoneMode() : logMode(name)]);
const countOf = (n, one, many) => `${n} ${n === 1 ? one : many}`;
const ATTACH_SETTINGS = [
  // [key, label, variable, kind, choices or help, words]
  ['attach-archive', 'Archive deletes attachments', 'org-attach-archive-delete', 'choice', [['nil', 'No', 'the files stay'], ['t', 'Yes', 'the files go with the entry'], ['query', 'Ask', 'asks each time']], 'archive delete'],
  ['attach-tag', 'Attachment tag', 'org-attach-auto-tag', 'line', 'The tag a heading gets when it has attachments. nil adds none.', 'ATTACH auto tag'],
  ['attach-folder', 'Attachment folder', 'org-attach-id-dir', 'line', 'Where the folders named from IDs go, relative to the file. The default is data/.', 'data id directory'],
  ['attach-layouts', 'Attachment folder layouts', 'org-attach-id-to-path-function-list', 'line', 'How an ID becomes a folder, tried in order: uuid (8d/e8ca1c-…), ts (first six characters, then the rest), fallback (__/X/ID) and prefix-id (8d/8de8ca1c-…, the org-pwa layout). New folders use the first. In the init file the symbols are org-attach-id-uuid-folder-format, org-attach-id-ts-folder-format, org-attach-id-fallback-folder-format and serita-attach-id-prefix-folder-format.', 'uuid id path'],
  ['attach-inherit', 'Inherit folder from parents', 'org-attach-use-inheritance', 'choice', [['selective', 'Selective', 'only what Property inheritance names'], ['t', 'Always', 'the nearest parent with an ID or DIR'], ['nil', 'Never', 'only the heading itself']], 'parent heading'],
  ['attach-method', 'Attach method', 'org-attach-method', 'choice', [['cp', 'Copy', 'the original stays'], ['mv', 'Move', 'you delete the original']], 'copy move'],
  ['attach-relative', 'Relative DIR', 'org-attach-dir-relative', 'toggle', null, 'directory path'],
  ['attach-new', 'New attachment folder', 'org-attach-preferred-new-method', 'choice', [['id', 'By ID', 'a folder named from the ID'], ['dir', 'By DIR', 'asks for a folder'], ['ask', 'Ask', 'asks which'], ['nil', 'None', 'attaching needs an ID or DIR']], 'id dir'],
  ['attach-expert', 'Attach prompt without menu', 'org-attach-expert', 'toggle', null, 'expert dispatcher'],
  ['attach-link', 'Store link when attaching', 'org-attach-store-link-p', 'choice', [['nil', 'No', ''], ['t', 'Yes', 'an attachment: link'], ['file', 'File', 'a file: link'], ['attached', 'Attached', 'an attachment: link']], 'link stored'],
  ['attach-warn', 'Warn above (MB)', 'attach.warnMb', 'line', 'A file this large asks before it is attached. The default is 20.', 'size limit'],
  ['attach-max', 'Refuse above (MB)', 'attach.maxMb', 'line', 'A file this large is not attached. GitHub allows 100 MB; the default is 95.', 'size limit'],
];
const ATTACH_DEFAULT = { 'org-attach-archive-delete': 'nil', 'org-attach-use-inheritance': 'selective', 'org-attach-method': 'cp', 'org-attach-preferred-new-method': 'id', 'org-attach-store-link-p': 'attached' };

const EMACS_ROWS = [
  ...[...AGENDA_ROWS, ...EXPORT_ROWS, ...EDIT_ROWS].map(([section, label, name, , , words]) => [section, rowId(name), label, () => rowShows(rowId(name), (k) => settingsNow()[k]), words]),
  ['Babel', 'babel-confirm', 'Ask before running code', () => (setting('org-confirm-babel-evaluate') === 'nil' ? 'Run' : 'Ask'), 'babel evaluate confirm eval code block'],
  ['Babel', 'babel-fontify', 'Highlight source blocks', () => yesNo(setting('org-src-fontify-natively') !== 'nil'), 'babel source code color font lock fontify'],
  ['Keys and editing', 'new-blank', 'New heading blank lines', () => ({ t: 'Always', nil: 'Never', auto: 'Only if above has one' }[blankHeading()]), 'org-blank-before-new-entry empty line M-RET'],
  ['Keys and editing', 'new-respect', 'New heading after subtree', () => yesNo(respectContent()), 'org-insert-heading-respect-content M-RET'],
  ['Keys and editing', 'yank-folded', 'Fold a pasted subtree', () => yesNo(setting('org-yank-folded-subtrees') !== 'nil'), 'yank paste folded subtrees kill'],
  ['Babel', 'babel-tab', 'TAB works as in the language', () => yesNo(setting('org-src-tab-acts-natively') !== 'nil'), 'babel source code tab indent natively'],
  ...ATTACH_SETTINGS.map(([key, label, variable, kind, opts, words]) => ['Attachments', key, label, () => {
    const v = setting(variable);
    if (kind === 'toggle') return yesNo(v === 't');
    if (kind === 'choice') return (opts.find((o) => o[0] === (v || ATTACH_DEFAULT[variable]))?.[1]) ?? v;
    return v || ({ 'org-attach-id-dir': 'data/', 'org-attach-auto-tag': 'ATTACH', 'org-attach-id-to-path-function-list': 'uuid ts fallback', 'attach.warnMb': '20', 'attach.maxMb': '95' }[variable]);
  }, words]),
  ['Tasks and logging', 'duration-units', 'Duration units', () => peek('duration-units'), 'days hours minutes working day'],
  ['Tasks and logging', 'duration', 'Duration format', () => peek('duration'), 'clock time hours minutes clocktable'],
  ['Tasks and logging', 'fast-todo', 'Fast state selection', () => (fastTodoOn() ? 'When keys exist' : 'Never'), 'letter keys keyword todo'],
  ['Tasks and logging', 'log-done', 'When a task is done', () => modeName('org-log-done'), 'closed timestamp note'],
  ['Tasks and logging', 'log-reschedule', 'When rescheduled', () => modeName('org-log-reschedule'), 'scheduled log note'],
  ['Tasks and logging', 'log-redeadline', 'When a deadline changes', () => modeName('org-log-redeadline'), 'deadline log note'],
  ['Tasks and logging', 'log-refile', 'When refiled', () => modeName('org-log-refile'), 'refile move log note'],
  ['Tasks and logging', 'log-repeat', 'Log repeats', () => ({ time: 'Time', note: 'Note', off: 'Off' }[logRepeatMode()]), 'repeating habit'],
  ['Tasks and logging', 'clock-drawer', 'Clock lines go in', () => setting('org-clock-into-drawer') || 'LOGBOOK', 'clock drawer logbook'],
  ['Tasks and logging', 'clock-display', 'Clock shown in', () => ({ '': 'Mode line', 'mode-line': 'Mode line', 'frame-title': 'Frame title', both: 'Both', nil: 'Nothing' }[setting('org-clock-clocked-in-display') || ''] ?? 'Mode line'), 'clock string mode line frame title'],
  ['Tasks and logging', 'clock-open', 'Ask about open clocks', () => ({ t: 'Always', nil: 'Never' }[setting('org-clock-auto-clock-resolution')] ?? 'If none runs'), 'clock left open dangling resolve clock in'],
  ['Tasks and logging', 'clock-idle', 'Clock idle minutes', () => { const v = setting('org-clock-idle-time') || 'nil'; return v === 'nil' ? 'Off' : v; }, 'clock idle time away resolve'],
  ['Tasks and logging', 'clock-goto-recent', 'Clock go-to finds the last task', () => yesNo(setting('org-clock-goto-may-find-recent-task') !== 'nil'), 'goto recent clock task'],
  ['Tasks and logging', 'clock-in-state', 'Clock in changes state to', () => setting('org-clock-in-switch-to-state') || 'nil', 'clock todo keyword started'],
  ['Tasks and logging', 'clock-out-state', 'Clock out changes state to', () => setting('org-clock-out-switch-to-state') || 'nil', 'clock todo keyword done'],
  ['Tasks and logging', 'clock-string-limit', 'Clock string length', () => (Number(setting('org-clock-string-limit')) > 0 ? setting('org-clock-string-limit') : 'No limit'), 'clock string limit characters'],
  ['Tasks and logging', 'clock-total', 'Clock total shown', () => ({ '': 'Auto', auto: 'Auto', all: 'All', current: 'Current', repeat: 'Repeat', today: 'Today', nil: 'Nothing' }[setting('org-clock-mode-line-total') || ''] ?? 'Auto'), 'clock mode line time shown'],
  ['Keys and editing', 'crypt-reuse', 'Reuse the passphrase', () => yesNo(setting('epa-file-cache-passphrase-for-symmetric-encryption') === 't'), 'encrypt decrypt password crypt gpg cache'],
  ['Tasks and logging', 'clock-when-done', 'Clock out when done', () => yesNo(setting('org-clock-out-when-done') !== 'nil'), 'clock out done state'],
  ['Tasks and logging', 'checkbox-statistics', 'Count direct checkboxes', () => yesNo(setting('org-checkbox-hierarchical-statistics') !== 'nil'), 'checkbox statistics cookie count hierarchical nested'],
  ['Alerts', 'alert-appt', 'Appointments', () => yesNo(setting('appt-active') === 't'), 'appointment reminders appt activate notification'],
  ['Alerts', 'alert-clock-sound', 'Clock sound', () => (setting('org-clock-sound') === 't' ? 'Beep' : 'Off'), 'org-clock-sound timer effort beep sound'],
  ['Alerts', 'alert-interval', 'Repeat interval', () => setting('appt-display-interval') || '3', 'appt-display-interval appointment minutes again repeat'],
  ['Alerts', 'alert-sound', 'Sound', () => (setting('appt-audible') === 'nil' ? 'Off' : 'Beep'), 'appt-audible appointment beep sound'],
  ['Alerts', 'alert-warning', 'Warning minutes', () => setting('appt-message-warning-time') || '12', 'appt-message-warning-time appointment minutes before'],
  ['Tasks and logging', 'timer-default', 'Default countdown time', () => setting('org-timer-default-timer') || '0', 'timer countdown default minutes set timer'],
  ['Tasks and logging', 'todo-statistics', 'Count direct subtasks', () => yesNo(setting('org-hierarchical-todo-statistics') !== 'nil'), 'todo statistics cookie count hierarchical nested subtasks'],
  ['Tasks and logging', 'todo-provide', 'Task cookies count', () => ({ nil: 'Off', 'all-headlines': 'All headings', t: 'Tasks' })[setting('org-provide-todo-statistics') || 't'] ?? setting('org-provide-todo-statistics'), 'todo statistics cookie provide count headings keywords state change'],
  ['Tasks and logging', 'todo-checkbox-dependencies', 'Open boxes block finishing', () => yesNo(setting('org-enforce-todo-checkbox-dependencies') === 't'), 'checkbox dependencies unchecked done'],
  ['Tasks and logging', 'todo-dependencies', 'Open subtasks block finishing', () => yesNo(setting('org-enforce-todo-dependencies') === 't'), 'todo dependencies children ordered noblocking done'],
  ['Tasks and logging', 'clock-zero', 'Remove clocks of no time', () => yesNo(setting('org-clock-out-remove-zero-time-clocks') === 't'), 'zero clock remove'],
  ['Tasks and logging', 'log-clock-out', 'Note when a clock stops', () => yesNo(setting('org-log-note-clock-out') === 't'), 'clock out note'],
  ['Tasks and logging', 'log-drawer', 'Log into drawer', () => logDrawer() ?? 'Off', 'logbook'],
  ['Agenda and calendar', 'tag-inherit', 'Tag inheritance', () => setting('org-use-tag-inheritance') || 'Always', 'tags parent match inherit'],
  ['Agenda and calendar', 'tag-inherit-exclude', 'Tags that are not inherited', () => (setting('org-tags-exclude-from-inheritance') || 'None'), 'tags parent match inherit'],
  ['Agenda and calendar', 'agenda-files', 'Agenda files', () => 'None', ''],
  ['Agenda and calendar', 'agenda-commands', 'Agenda commands', () => peek('agenda-commands'), 'custom commands views blocks menu dispatcher'],
  ['Agenda and calendar', 'time-grid', 'Agenda time grid', () => yesNo(timeGridOn()), ''],
  ['Agenda and calendar', 'agenda-prefix', 'Agenda line format', () => peek('agenda-prefix'), 'prefix category'],
  ['Agenda and calendar', 'agenda-sorting', 'Agenda sorting', () => peek('agenda-sorting'), 'order priority time category tag alpha urgency'],
  ['Agenda and calendar', 'habit-column', 'Habit graph column', () => String(habitInt('org-habit-graph-column', 40)), 'habit graph'],
  ['Agenda and calendar', 'habit-preceding', 'Habit days before today', () => String(habitInt('org-habit-preceding-days', 21)), 'habit graph'],
  ['Agenda and calendar', 'habit-following', 'Habit days after today', () => String(habitInt('org-habit-following-days', 7)), 'habit graph'],
  ['Agenda and calendar', 'habit-show', 'Show habits', () => yesNo(setting('org-habit-show-habits') !== 'nil'), 'habit graph'],
  ['Agenda and calendar', 'habit-today-only', 'Habits only on today', () => yesNo(setting('org-habit-show-habits-only-for-today') !== 'nil'), 'habit graph'],
  ['Agenda and calendar', 'habit-all-today', 'Show all habits today', () => yesNo(setting('org-habit-show-all-today') !== 'nil'), 'habit graph'],
  ['Agenda and calendar', 'habit-green', 'Done days always green', () => yesNo(setting('org-habit-show-done-always-green') !== 'nil'), 'habit graph'],
  ['Agenda and calendar', 'habit-today-glyph', 'Habit today glyph', () => peek('habit-today-glyph'), 'habit graph'],
  ['Agenda and calendar', 'habit-done-glyph', 'Habit done glyph', () => peek('habit-done-glyph'), 'habit graph'],
  ['Agenda and calendar', 'habit-past-days', 'Habit scheduled past days', () => peek('habit-past-days'), 'habit graph'],
  ['Agenda and calendar', 'agenda-user-cmp', 'User-defined sort function', () => peek('agenda-user-cmp'), 'user-defined-up user-defined-down lambda'],
  ['Agenda and calendar', 'agenda-tags-column', 'Agenda tag column', () => (agendaTagsColumn() === null ? 'auto (79)' : String(agendaTagsColumn())), 'tags align org-agenda-tags-column'],
  ['Agenda and calendar', 'modules', 'Org modules', () => (modulesList().includes('org-habit') ? 'org-habit and others' : 'Org defaults'), 'org-habit habits'],
  ['Agenda and calendar', 'time-grid-spec', 'Time grid layout', () => peek('time-grid-spec'), 'hours daily weekly today require-timed remove-match'],
  ['Agenda and calendar', 'grid-now', 'Current time in grid', () => yesNo(setting('org-agenda-show-current-time-in-grid') !== 'nil'), 'now line'],
  ['Agenda and calendar', 'grid-now-text', 'Current time text', () => setting('org-agenda-current-time-string') || DEFAULT_NOW, 'now line'],
  ['Agenda and calendar', 'notime-late', 'No time sorts late', () => yesNo(setting('org-sort-agenda-notime-is-late') !== 'nil'), 'untimed time-up'],
  ['Agenda and calendar', 'noeffort-high', 'No effort sorts high', () => yesNo(setting('org-sort-agenda-noeffort-is-high') !== 'nil'), 'effort-up'],
  ['Agenda and calendar', 'priority-highest', 'Highest priority', () => peek('priority-highest'), 'org-priority'],
  ['Agenda and calendar', 'priority-lowest', 'Lowest priority', () => peek('priority-lowest'), 'org-priority'],
  ['Agenda and calendar', 'priority-default', 'Default priority', () => peek('priority-default'), 'org-priority'],
  ['Agenda and calendar', 'date-style', 'Date style', () => ({ american: 'American', european: 'European', iso: 'ISO' }[dateStyle()]), 'month day order'],
  ['Agenda and calendar', 'diary-file', 'Diary file', () => diaryFile() || 'None', 'sexp'],
  ['Agenda and calendar', 'diary-on', 'Diary in the agenda', () => yesNo(diaryOn()), ''],
  ['Agenda and calendar', 'holidays', 'Holidays', () => (holidayKinds().length ? holidayKinds().map((k) => HOLIDAY_KINDS.find((x) => x[0] === k)?.[1] ?? k).join(', ') : 'None'), 'calendar'],
  ['Agenda and calendar', 'holidays-agenda', 'Holidays in the agenda', () => yesNo(holidaysInAgenda()), ''],
  ['Agenda and calendar', 'holidays-local', 'Local holidays', () => peek('holidays-local'), ''],
  ['Agenda and calendar', 'contacts-files', 'Contacts files', () => 'None', 'people'],
  ['Agenda and calendar', 'contact-photos', 'Contact photos', () => yesNo(contactPhotos()), 'picture avatar image'],
  ['Agenda and calendar', 'search-extra', 'Search extra files', () => 'None', 'search extra files archives'],
  ['Agenda and calendar', 'search-context', 'Search shows body lines', () => yesNo(searchContext()), 'search context lines match'],
  ['Agenda and calendar', 'birthday-format', 'Birthday text', () => setting('org-contacts-birthday-format') || DEFAULT_BIRTHDAY, 'anniversary %l %Y'],
  ['Agenda and calendar', 'birthday-property', 'Birthday property', () => contactProperty(), 'anniversary'],
  ['Capture, refile and archive', 'capture-templates', 'Capture templates', () => peek('capture-templates'), 'org-capture'],
  ['Capture, refile and archive', 'refile', 'Refile targets', () => peek('refile'), 'move'],
  ['Capture, refile and archive', 'refile-new', 'Refile new headings', () => ({ nil: 'Not allowed', confirm: 'Ask', t: 'Allowed' }[refileNew()]), 'create parent'],
  ['Capture, refile and archive', 'archive', 'Archive location', () => archiveLocation(), ''],
  ['Capture, refile and archive', 'archive-reversed', 'Archive newest first', () => yesNo(archiveReversed()), 'reverse order'],
  ['Capture, refile and archive', 'archive-itags', 'Archive inherited tags', () => ({ nil: 'No', t: 'Always', infile: 'In same file' }[archiveInheritedTags()] ?? archiveInheritedTags()), ''],
  ['Capture, refile and archive', 'archive-done', 'Archive marks done', () => (archiveMarkDone() === null ? 'Off' : archiveMarkDone() === true ? 'On' : archiveMarkDone()), ''],
  ['Capture, refile and archive', 'archive-context', 'Archive saves', () => (archiveContext().length ? archiveContext().join(' ') : 'Nothing'), 'context'],
  ['Capture, refile and archive', 'cycle-archived', 'Cycle archived trees', () => yesNo(openArchived()), 'archive tab folded'],
  ['Export', 'html-head', 'HTML head', () => peek('html-head'), 'style script paged print pdf'],
  ['Export', 'latex-packages', 'LaTeX packages', () => peek('latex-packages'), 'usepackage ragged2e justify ragged tex'],
  ['iCalendar', 'ics-body', 'Include text', () => ({ '': 'All', t: 'All', nil: 'None' }[setting('org-icalendar-include-body') ?? ''] ?? `${setting('org-icalendar-include-body')} characters`), 'description body'],
  ['iCalendar', 'ics-deadline', 'Deadlines', () => icsList('use-deadline', ICS_DEFAULTS.useDeadline), 'org-icalendar-use-deadline due event'],
  ['iCalendar', 'ics-exclude', 'Excluded tags', () => icsList('exclude-tags', []) || 'None', 'exclude'],
  ['iCalendar', 'ics-scheduled', 'Scheduled dates', () => icsList('use-scheduled', ICS_DEFAULTS.useScheduled), 'start event'],
  ['iCalendar', 'ics-sexps', 'Diary sexps', () => yesNo(icsOptions().includeSexps), 'anniversary'],
  ['iCalendar', 'ics-todo', 'Tasks', () => ({ '': 'None', t: 'Open', all: 'All', unblocked: 'Unblocked' }[setting('org-icalendar-include-todo') || ''] ?? 'None'), 'todo vtodo'],
  ['Links and footnotes', 'link-abbrev', 'Link abbreviations', () => peek('link-abbrev'), ''],
  ['Links and footnotes', 'link-search', 'Link text search', () => ({ '': 'Ask to create', t: 'Exact headline', nil: 'Any text' }[setting('org-link-search-must-match-exact-headline') || '']), ''],
  ['Links and footnotes', 'link-keep', 'Keep stored links', () => yesNo(setting('org-link-keep-stored-after-insertion') === 't'), ''],
  ['Links and footnotes', 'link-id', 'Store links by ID', () => ({ '': 'Off', t: 'Create if missing', 'use-existing': 'Existing only' }[setting('org-id-link-to-org-use-id') || ''] ?? 'Off'), 'property'],
  ['Links and footnotes', 'fn-label', 'Footnote labels', () => ({ '': 'Numbers', confirm: 'Ask', nil: 'Always ask', anonymous: 'Anonymous', random: 'Random' }[setting('org-footnote-auto-label') || ''] ?? 'Numbers'), ''],
  ['Links and footnotes', 'fn-section', 'Footnote section', () => (setting('org-footnote-section') === 'nil' ? 'None' : (setting('org-footnote-section') || 'Footnotes')), ''],
  ['Links and footnotes', 'fn-inline', 'Define footnotes inline', () => yesNo(setting('org-footnote-define-inline') === 't'), ''],
  ['Links and footnotes', 'fn-adjust', 'Renumber footnotes', () => yesNo(setting('org-footnote-auto-adjust') === 't'), ''],
  ['Keys and editing', 'shift-select', 'Shift-selection', () => ({ t: 'On', always: 'Always' }[tabSetting('org-support-shift-select', 'nil')] ?? 'Off'), 'S-left S-right shift arrow'],
  ['Keys and editing', 'god-card', 'Card of next keys', () => yesNo(godCardOn()), 'god-mode which-key list of keys that can follow'],
  ['Keys and editing', 'beep', 'Beep on errors', () => yesNo(beepOn()), 'sound'],
  ['Keys and editing', 'markers', 'Hide emphasis markers', () => yesNo(hideMarkers()), 'bold italic underline code verbatim asterisk slash markup'],
  ['Keys and editing', 'stars', 'Hide leading stars', () => yesNo(hideStars()), 'headings'],
  ['Keys and editing', 'link-descriptive', 'Links show descriptions', () => yesNo(setting('org-link-descriptive') !== 'nil'), 'brackets address literal descriptive'],
  ['Keys and editing', 'indented', 'Indent files on open', () => yesNo(indentSetting()), 'org-indent-mode'],
  ['Keys and editing', 'tags-column', 'Tag column', () => String(tagsColumn()), 'tags align'],
  ['Keys and editing', 'adapt-indent', 'Indent text under headlines', () => ({ nil: 'Off', t: 'On', 'headline-data': 'Headline data' }[tabSetting('org-adapt-indentation', 'nil')] ?? 'Off'), 'org-adapt-indentation tab indent line'],
  ['Keys and editing', 'cycle-emulate', 'TAB in text', () => ({ t: 'Indent', nil: 'Cycle', white: 'Indent blank lines', whitestart: 'Indent in blanks' }[tabSetting('org-cycle-emulate-tab', 't')] ?? 'Indent'), 'org-cycle-emulate-tab tab fold cycle'],
  ['Keys and editing', 'tab-indent', 'TAB indents', () => ({ nil: 'TAB character', complete: 'Indent, then complete' }[tabSetting('tab-always-indent', 't')] ?? 'Indent'), 'tab-always-indent insert tab character'],
  ['Keys and editing', 'fill-column', 'Fill column', () => String(fillColumn()), 'M-q wrap paragraph width'],
  ['Startup', 'align-tables', 'Align tables', () => yesNo(setting('org-startup-align-all-tables') === 't'), 'table columns line up align startup'],
  ['Startup', 'inline-images', 'Show inline images', () => yesNo(setting('org-startup-with-inline-images') === 't'), 'picture image png jpg'],
  ['Startup', 'image-width', 'Image width', () => setting('org-image-actual-width') || 'Fit to screen', 'picture size attr_org'],
  ['Startup', 'remote-images', 'Fetch remote images', () => (remoteImages() ? 'On' : 'Off'), 'http https download'],
  ['Startup', 'restore', 'Restore open files on start', () => yesNo(restoreOn()), 'session reopen'],
  ['Startup', 'truncated', 'Truncate long lines', () => yesNo(setting('org-startup-truncated') !== 'nil'), 'wrap long lines cut line wrapping'],
  ['Startup', 'init-file', 'Init file', () => initName() || 'None', 'init.el elisp lisp']]
  .sort((a, b) => a[0].localeCompare(b[0]) || a[2].localeCompare(b[2])); // by section, then by label

/** The setting each row of Settings, Emacs, changes; a row whose setting the init file sets cannot be changed there. */
const LOCK = { 'fast-todo': 'org-use-fast-todo-selection', 'new-blank': 'org-blank-before-new-entry', 'new-respect': 'org-insert-heading-respect-content', 'adapt-indent': 'org-adapt-indentation', 'cycle-emulate': 'org-cycle-emulate-tab', 'tab-indent': 'tab-always-indent', 'fill-column': 'fill-column', 'babel-confirm': 'org-confirm-babel-evaluate', 'babel-fontify': 'org-src-fontify-natively', 'babel-tab': 'org-src-tab-acts-natively', 'yank-folded': 'org-yank-folded-subtrees', 'attach-archive': 'org-attach-archive-delete', 'attach-tag': 'org-attach-auto-tag', 'attach-folder': 'org-attach-id-dir', 'attach-layouts': 'org-attach-id-to-path-function-list', 'attach-inherit': 'org-attach-use-inheritance', 'attach-method': 'org-attach-method', 'attach-relative': 'org-attach-dir-relative', 'attach-new': 'org-attach-preferred-new-method', 'attach-expert': 'org-attach-expert', 'attach-link': 'org-attach-store-link-p', 'ics-body': 'org-icalendar-include-body', 'ics-deadline': 'org-icalendar-use-deadline', 'ics-exclude': 'org-icalendar-exclude-tags', 'ics-scheduled': 'org-icalendar-use-scheduled', 'ics-sexps': 'org-icalendar-include-sexps', 'ics-todo': 'org-icalendar-include-todo', 'agenda-files': 'org-agenda-files', 'search-extra': 'org-agenda-text-search-extra-files', duration: 'org-duration-format', 'tag-inherit': 'org-use-tag-inheritance', 'tag-inherit-exclude': 'org-tags-exclude-from-inheritance', 'archive-reversed': 'org-archive-reversed-order', 'archive-itags': 'org-archive-subtree-add-inherited-tags', archive: 'org-archive-location', 'archive-done': 'org-archive-mark-done', 'archive-context': 'org-archive-save-context-info', 'time-grid': 'org-agenda-use-time-grid',
  'agenda-commands': 'org-agenda-custom-commands', 'capture-templates': 'org-capture-templates', 'contacts-files': 'org-contacts-files', 'birthday-property': 'org-contacts-birthday-property', 'birthday-format': 'org-contacts-birthday-format', 'date-style': 'calendar-date-style', 'diary-file': 'diary-file', 'diary-on': 'org-agenda-include-diary',
  markers: 'org-hide-emphasis-markers', stars: 'org-hide-leading-stars', 'link-descriptive': 'org-link-descriptive', indented: 'org-startup-indented', holidays: 'calendar-holidays', 'holidays-agenda': 'diary-show-holidays-flag', 'holidays-local': 'holiday-local-holidays', 'latex-packages': 'org-latex-packages-alist', 'log-drawer': 'org-log-into-drawer',
  'todo-dependencies': 'org-enforce-todo-dependencies', 'todo-checkbox-dependencies': 'org-enforce-todo-checkbox-dependencies', 'checkbox-statistics': 'org-checkbox-hierarchical-statistics', 'todo-statistics': 'org-hierarchical-todo-statistics', 'alert-appt': 'appt-active', 'alert-clock-sound': 'org-clock-sound', 'alert-sound': 'appt-audible', 'alert-warning': 'appt-message-warning-time', 'alert-interval': 'appt-display-interval', 'timer-default': 'org-timer-default-timer', 'todo-provide': 'org-provide-todo-statistics', 'clock-drawer': 'org-clock-into-drawer', 'clock-display': 'org-clock-clocked-in-display', 'clock-goto-recent': 'org-clock-goto-may-find-recent-task', 'clock-string-limit': 'org-clock-string-limit', 'clock-zero': 'org-clock-out-remove-zero-time-clocks', 'clock-in-state': 'org-clock-in-switch-to-state', 'clock-out-state': 'org-clock-out-switch-to-state', 'clock-when-done': 'org-clock-out-when-done', 'clock-idle': 'org-clock-idle-time', 'clock-open': 'org-clock-auto-clock-resolution', 'crypt-reuse': 'epa-file-cache-passphrase-for-symmetric-encryption', 'clock-total': 'org-clock-mode-line-total', 'duration-units': 'org-duration-units', 'log-done': 'org-log-done', 'log-reschedule': 'org-log-reschedule', 'log-redeadline': 'org-log-redeadline', 'log-refile': 'org-log-refile', 'log-clock-out': 'org-log-note-clock-out', 'shift-select': 'org-support-shift-select',
  'log-repeat': 'org-log-repeat', 'link-abbrev': 'org-link-abbrev-alist', 'agenda-sorting': 'org-agenda-sorting-strategy', 'agenda-tags-column': 'org-agenda-tags-column', 'agenda-user-cmp': 'org-agenda-cmp-user-defined', 'habit-column': 'org-habit-graph-column', 'habit-preceding': 'org-habit-preceding-days', 'habit-following': 'org-habit-following-days', 'habit-show': 'org-habit-show-habits', 'habit-today-only': 'org-habit-show-habits-only-for-today', 'habit-all-today': 'org-habit-show-all-today', 'habit-green': 'org-habit-show-done-always-green', 'habit-today-glyph': 'org-habit-today-glyph', 'habit-done-glyph': 'org-habit-completed-glyph', 'habit-past-days': 'org-habit-scheduled-past-days', 'modules': 'org-modules', 'time-grid-spec': 'org-agenda-time-grid', 'grid-now': 'org-agenda-show-current-time-in-grid', 'grid-now-text': 'org-agenda-current-time-string', 'notime-late': 'org-sort-agenda-notime-is-late', 'noeffort-high': 'org-sort-agenda-noeffort-is-high', 'priority-highest': 'org-priority-highest', 'priority-lowest': 'org-priority-lowest', 'priority-default': 'org-priority-default', 'link-search': 'org-link-search-must-match-exact-headline', 'link-keep': 'org-link-keep-stored-after-insertion', 'contact-photos': 'serita-contact-photos', 'search-context': 'serita-agenda-search-context', 'cycle-archived': 'org-cycle-open-archived-trees', 'align-tables': 'org-startup-align-all-tables', truncated: 'org-startup-truncated', 'inline-images': 'org-startup-with-inline-images', 'image-width': 'org-image-actual-width', 'remote-images': 'org-display-remote-inline-images', 'link-id': 'org-id-link-to-org-use-id', 'fn-label': 'org-footnote-auto-label', 'fn-section': 'org-footnote-section', 'fn-inline': 'org-footnote-define-inline', 'fn-adjust': 'org-footnote-auto-adjust', 'agenda-prefix': 'org-agenda-prefix-settings', refile: 'org-refile-settings', 'refile-new': 'org-refile-allow-creating-parent-nodes', 'tags-column': 'org.tagsColumn', 'html-head': 'org-html-head' };
for (const [, , name] of [...AGENDA_ROWS, ...EXPORT_ROWS, ...EDIT_ROWS]) LOCK[rowId(name)] = name;

/** The Emacs variables a row sets, where more than the one the init file locks (or none of its own key) apply. */
const NAMES = { 'tags-column': 'org-tags-column', 'agenda-prefix': 'org-agenda-prefix-format org-agenda-category-icon-alist', refile: 'org-refile-targets org-refile-use-outline-path org-reverse-note-order org-refile-keep org-refile-use-cache',
  holidays: 'calendar-holidays holiday-general-holidays holiday-christian-holidays holiday-hebrew-holidays holiday-islamic-holidays holiday-bahai-holidays holiday-oriental-holidays holiday-solar-holidays calendar-christian-all-holidays-flag calendar-hebrew-all-holidays-flag calendar-islamic-all-holidays-flag calendar-bahai-all-holidays-flag calendar-chinese-all-holidays-flag', 'init-file': 'serita-init-file' };
const emacsNames = (key) => NAMES[key] ?? LOCK[key] ?? '';

/** The entries of a row whose value is a list; the row shows the first and how many more, and the init file view shows each on its own line. */
const ENTRIES = {
  'agenda-files': () => rawAgendaNames(),
  'search-extra': () => searchExtraWords(),
  'contacts-files': () => contactFiles(),
  holidays: () => holidayKinds().map((k) => HOLIDAY_KINDS.find((x) => x[0] === k)?.[1] ?? k),
  'archive-context': () => archiveContext(),
  'ics-deadline': () => icsList('use-deadline', ICS_DEFAULTS.useDeadline).split(' '),
  'ics-exclude': () => icsList('exclude-tags', []).split(' '),
  'ics-scheduled': () => icsList('use-scheduled', ICS_DEFAULTS.useScheduled).split(' '),
  'tag-inherit-exclude': () => (setting('org-tags-exclude-from-inheritance') || '').split(/\s+/).filter(Boolean),
};
const rowEntries = (key, meta) => { const l = ENTRIES[key]?.() ?? []; return l.length && !(l.length === 1 && (l[0] === 'None' || l[0] === '')) ? l : [meta]; };
const ellipsize = (t, n = 26) => (t.length > n ? `${t.slice(0, n - 1)}…` : t);
/** What a row shows: its first entry, +N for the rest, and a long value cut short. */
const shownValue = (key, meta) => { const l = rowEntries(key, meta); return `${ellipsize(String(l[0]))}${l.length > 1 ? ` +${l.length - 1}` : ''}`; };

/** Whether a search answers a row: every word typed is part of its label, section, Emacs variables or other words; - and _ count as spaces. */
const searchWords = (q) => q.toLowerCase().replace(/[-_]/g, ' ').split(/\s+/).filter(Boolean);
const rowAnswers = (r, q) => { const hay = `${r.label} ${r.where} ${r.names} ${r.words}`.toLowerCase().replace(/[-_]/g, ' '); return searchWords(q).every((w) => hay.includes(w)); };

/** Everything the search at the top of Settings finds. `run` is what tapping the result does. */
function settingsIndex() {
  const cap = (x) => `${x[0].toUpperCase()}${x.slice(1)}`;
  const onOff = (b) => (b ? 'On' : 'Off');
  const rows = EMACS_ROWS.map(([sec, key, label, meta, words]) => ({ where: `Emacs · ${sec}`, label, meta: `${shownValue(key, meta())}${fromInit(LOCK[key]) ? ' (init file)' : ''}`, names: emacsNames(key), words, run: () => emacsAction(key) }));
  const look = (label, meta, words) => ({ where: 'Appearance', label, meta, names: '', words, run: () => appearance() });
  const appearanceRows = [['tabs', 'Show tabs', onOff(tabsOn()), 'hide tab bar row buffers', 'view.tabs'], ['tools-text', 'Tool row in the Emacs view', onOff(toolRowOn('text')), 'buttons undo redo', 'view.toolRowText'], ['tools-outline', 'Tool row in the Document view', onOff(toolRowOn('outline')), 'buttons undo redo', 'view.toolRowOutline'],
    ['table-wrap', 'Wrap table cells', onOff(wrapCells()), 'grid', 'org-table-widget-wrap-columns'], ['table-width', 'Table width', `${Math.round(widthFraction() * 100)}%`, 'grid', 'org-table-widget-max-width-fraction'],
    ['table-zebra', 'Stripe table rows', onOff(zebraRows()), 'grid zebra', 'org-table-widget-zebra-stripe'], ['pretty', 'Show scripts and entities', onOff(prettyEntities()), 'subscript superscript entity alpha', 'org-pretty-entities'], ['scripts', 'Scripts', setting('org-use-sub-superscripts') === '{}' ? 'Braces only' : 'All', 'subscript superscript braces underscore', 'org-use-sub-superscripts']].map(([key, label, meta, words, names]) => ({ where: 'Appearance · ' + (key.startsWith('t') && !key.startsWith('table') ? 'Tabs and tool rows' : ['pretty', 'scripts'].includes(key) ? 'Text' : 'Tables'), label, meta, names, words, run: () => appearanceRow(key) }));
  const accounts = ['github', 'webdav'].flatMap((p) => [...FIELDS[p].fields.map(([, label]) => label.replace(/ \(.*\)$/, '')), FIELDS[p].secret[1]].map((label) => ({ where: FIELDS[p].title, label, meta: summary(p), names: '', words: p === 'github' ? 'repo repository branch owner storage' : 'url server storage', run: () => setup(p) })));
  return [...accounts, ...rows, look('Theme', cap(theme()), 'dark light system color'), look('Font', fontChoice(), 'monospace serif typeface'), look('Font size', `${fontSize()}px`, 'text size'), look('Paragraph spacing', `${paragraphSpacing()}px`, 'gap'), look('Pad opacity', `${padOpacity()}%`, 'god-mode transparency transparent see-through serita-god-pad-opacity'), look('Table font size', tableFontSize() === null ? 'Auto' : `${tableFontSize()}px`, 'grid size org-table-widget-font-size'), look('Table row spacing', `${tableRowSpacing()}px`, 'grid padding org-table-widget-row-spacing'), ...appearanceRows,
    { where: 'Debug', label: 'Debug log', meta: LOGS.filter(([k]) => logsOn().includes(k)).map(([, label]) => label).join(', ') || 'Off', names: '', words: 'keyboard keys key events export sync record', run: () => debugging('Settings') },
    { where: 'Settings file', label: 'Export settings', meta: '', names: '', words: 'save backup', run: async () => ((await exportDialog()) === BACK ? undefined : 'closed') },
    { where: 'Settings file', label: 'Import settings', meta: '', names: '', words: 'load restore', run: async () => { $('import-file').click(); return 'closed'; } }];
}

/** The commands the search in Settings, Emacs finds, by label or Emacs name: one row for each name M-x takes in this view. */
const commandsAnswering = (q) => PALETTE.filter((e, i) => (e.outline || viewMode() === 'text') && PALETTE.findIndex((x) => x.name === e.name) === i && rowAnswers({ label: e.label, where: '', names: e.name, words: e.key }, q)).sort((a, b) => a.label.localeCompare(b.label));

/** Settings, Emacs: the settings that are Emacs's own, in sections, and a search over them and the commands of M-x. Returns 'closed' after running a command. */
async function emacsSettings() {
  let note = '';
  let query = '';
  for (;;) {
    const what = await panel((sheet, close) => {
      const list = h('div', { class: 'list' });
      const fill = () => {
        const on = searchWords(query).length > 0;
        list.replaceChildren();
        let last = '';
        for (const row of EMACS_ROWS) {
          if (on && !rowAnswers({ label: row[2], where: row[0], names: emacsNames(row[1]), words: row[4] }, query)) continue;
          if (row[0] !== last) { list.append(h('div', { class: 'sec' }, on ? `Settings, ${row[0]}` : row[0])); last = row[0]; }
          list.append(h('button', { class: 'item', onclick: () => close(row[1]) }, h('span', {}, row[2], fromInit(LOCK[row[1]]) ? h('small', { class: 'tag-init' }, ' init file') : null), metaOf(`${shownValue(row[1], row[3]())} ›`)));
        }
        const commands = on ? commandsAnswering(query) : [];
        if (commands.length) list.append(h('div', { class: 'sec' }, 'Commands'), ...commands.map((e) => h('button', { class: 'item', onclick: () => close({ command: e.command }) }, h('span', {}, e.label, h('small', { class: 'cmdname' }, e.name)), metaOf('M-x ›'))));
        if (!list.children.length) list.append(h('p', { class: 'none' }, 'No setting or command matches.'));
      };
      const input = h('input', { type: 'search', value: query, placeholder: 'Search settings and commands', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', 'aria-label': 'Search settings and commands' });
      input.addEventListener('input', () => { query = input.value; fill(); });
      fill();
      put(sheet, h('h2', {}, 'Emacs'), note ? h('p', {}, note) : null, input, list,
        h('div', { class: 'row' }, h('button', { onclick: () => close(undefined) }, '‹ Settings')));
    }, { keep: 'emacs' });
    if (what === undefined) return undefined;
    if (what.command) { await runCommand(what.command); return 'closed'; }
    note = await emacsAction(what);
  }
}

/** Changes the setting of one Emacs row: the init file's Lisp for it in a text box, or the file dialog for the init file itself. */
let settingShown = null; // the row whose sheet is open, for its Help: labels such as Image width stand in more than one section
async function emacsAction(what) {
  settingShown = what;
  $('message').textContent = '';
  if (what === 'init-file') await initFileDialog();
  else if (PLAIN[what]) await plainScreen(what);
  else await lispScreen(what);
  return $('message').classList.contains('error') ? '' : $('message').textContent;
}

/** The text of a setting that holds forms when none is stored: Emacs's own default. */
const LISP_DEFAULTS = () => ({ 'org-refile-settings': '(setq org-refile-targets nil)', 'org-agenda-prefix-settings': DEFAULT_PREFIX, 'org-capture-templates': DEFAULT_TEMPLATES, 'org-agenda-custom-commands': DEFAULT_COMMANDS });
const rowText = (row) => rowLisp(row, (k) => settingsNow()[k], LISP_DEFAULTS());
/** What a row shows of a value too long for it: the Lisp on one line. */
const peek = (row) => rowText(row).replace(/\s+/g, ' ');

/** Settings, Emacs, one row: its Lisp as an init file holds it, read-only when the init file sets it; On/Off and choices have chips that rewrite it. */
async function lispScreen(row) {
  const label = EMACS_ROWS.find((r) => r[1] === row)[2];
  const locked = rowKeys(row, settingKey).some(fromInit);
  const chips = locked ? null : rowChips(row);
  let text = rowText(row);
  let error = '';
  for (;;) {
    const out = await panel((sheet, close) => {
      const box = h('textarea', { class: 'lisp', wrap: wrapLisp() ? 'soft' : 'off', rows: '12', spellcheck: 'false', autocapitalize: 'off', autocomplete: 'off', 'aria-label': label });
      box.value = indentLisp(text); box.readOnly = locked; // shown indented as Emacs Lisp is, with spaces only
      const form = (lisp) => `(setq ${rowVariables(row)[0]} ${lisp})`;
      const chipRow = chips ? h('div', { class: 'chips' }, ...chips.map(([lisp, name]) => h('button', { class: box.value === form(lisp) ? 'chip on' : 'chip', onclick: (e) => { box.value = form(lisp); for (const b of e.target.parentNode.children) b.classList.toggle('on', b === e.target); } }, name))) : null;
      put(sheet, h('h2', {}, label), locked ? h('p', {}, 'Set by the init file. Read-only.') : null, error ? h('p', { class: 'error' }, error) : null, chipRow, box,
        locked
          ? h('div', { class: 'row' }, h('button', { onclick: () => close(undefined) }, '‹ Emacs'), h('button', { onclick: () => { app.clipboard.write(box.value).then(() => message('Copied'), () => message('Could not copy to the clipboard', true)); } }, 'Copy'))
          : h('div', { class: 'row' }, h('button', { onclick: () => close(undefined) }, '‹ Emacs'), h('button', { onclick: () => close(RESET) }, 'Reset'), h('button', { class: 'primary', onclick: () => close(box.value) }, 'Save')));
      box.focus();
    });
    if (out === undefined || locked) return;
    const keys = rowKeys(row, settingKey);
    if (out === RESET) { config.update({ settings: Object.fromEntries(keys.map((k) => [k, ''])) }); message(`${label} reset`); return; }
    const r = await lispRow(row, out, LISP_DEFAULTS());
    if (r.error) { text = out; error = r.error; continue; }
    config.update({ settings: r.set });
    message(`${label} saved`);
    return;
  }
}

/** The rows with no Emacs variable: a setting of Serita's own, shown as its settings-file key and value. */
const PLAIN = { beep: ['view.beep', 'bool', () => beepOn()], 'god-card': ['view.godCard', 'bool', () => godCardOn()], restore: ['session.restore', 'bool', () => restoreOn()],
  'attach-warn': ['attach.warnMb', 'mb', () => setting('attach.warnMb') || '20'], 'attach-max': ['attach.maxMb', 'mb', () => setting('attach.maxMb') || '95'] };
async function plainScreen(row) {
  const [key, kind, now] = PLAIN[row];
  const label = EMACS_ROWS.find((r) => r[1] === row)[2];
  let text = `${key}: ${now()}`;
  let error = '';
  for (;;) {
    const out = await panel((sheet, close) => {
      const box = h('textarea', { class: 'lisp', wrap: wrapLisp() ? 'soft' : 'off', rows: '2', spellcheck: 'false', autocapitalize: 'off', autocomplete: 'off', 'aria-label': label });
      box.value = text;
      const chipRow = kind === 'bool' ? h('div', { class: 'chips' }, ...[['true', 'On'], ['false', 'Off']].map(([v, name]) => h('button', { class: box.value === `${key}: ${v}` ? 'chip on' : 'chip', onclick: (e) => { box.value = `${key}: ${v}`; for (const b of e.target.parentNode.children) b.classList.toggle('on', b === e.target); } }, name))) : null;
      put(sheet, h('h2', {}, label), error ? h('p', { class: 'error' }, error) : null, chipRow, box,
        h('div', { class: 'row' }, h('button', { onclick: () => close(undefined) }, '‹ Emacs'), h('button', { onclick: () => close(RESET) }, 'Reset'), h('button', { class: 'primary', onclick: () => close(box.value) }, 'Save')));
      box.focus();
    });
    if (out === undefined) return;
    if (out === RESET) { config.update({ settings: { [key]: '' } }); message(`${label} reset`); return; }
    const m = new RegExp(`^\\s*${key.replace('.', '\\.')}:\\s*(\\S+)\\s*$`).exec(out);
    const v = m?.[1];
    if (!m || (kind === 'bool' ? !['true', 'false'].includes(v) : !(Number(v) > 0))) { text = out; error = kind === 'bool' ? `Write ${key}: true or ${key}: false` : `Write ${key}: followed by a number of megabytes above 0`; continue; }
    config.update({ settings: { [key]: kind === 'bool' ? v : String(Number(v)) } });
    message(`${label} saved`);
    return;
  }
}

/** What a Reset button closes its panel with. */
const RESET = Symbol('reset');

async function tableWidthDialog() {
  const value = await panel((sheet, close) => {
    const input = h('input', { value: String(Math.round(widthFraction() * 100)), inputmode: 'numeric', autocomplete: 'off', 'aria-label': 'Table width in percent' });
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); close(input.value); } });
    put(sheet, h('h2', {}, 'Table width'),
      h('p', {}, 'The share of the screen width, from 30 to 100 percent, that a table in the Document view may use before it scrolls sideways or, with Wrap table cells on, wraps. The default is 100.'),
      input,
      h('div', { class: 'row' }, h('button', { onclick: () => close(undefined) }, '‹ Appearance'), h('button', { onclick: () => close(RESET) }, 'Reset'), h('button', { class: 'primary', onclick: () => close(input.value) }, 'Set')));
    input.focus();
  });
  if (value === undefined) return;
  if (value === RESET) { config.update({ settings: { 'org-table-widget-max-width-fraction': '' } }); message('Table width is 100%'); return; }
  const n = Number(value.trim());
  if (!/^\d+$/.test(value.trim()) || n < 30 || n > 100) { message('Enter a number from 30 to 100', true); return; }
  config.update({ settings: { 'org-table-widget-max-width-fraction': String(n / 100) } });
}

/** Settings, Appearance, Light colors or Dark colors: each color with a picker and its hex value. Save keeps only the colors that differ from the default. */
async function colorsDialog(mode) {
  const title = mode === 'dark' ? 'Dark colors' : 'Light colors';
  const saved = colorsOf(mode);
  const values = Object.fromEntries(COLOR_NAMES.map((name) => [name, saved[name] ?? defaultColor(mode, name)]));
  const result = await panel((sheet, close) => {
    const row = ({ name, label: word, about, paint = true }) => {
      const label = name.startsWith('--ev-') ? `Emacs view ${word}` : word; // the Document group has some of the same names
      const picker = h('input', { type: 'color', value: values[name], 'aria-label': `${label} picker` });
      const text = h('input', { value: values[name], autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', 'aria-label': `${label} as #rrggbb`, class: 'hex' });
      const shown = h('span', { class: 'colorname' }, word);
      const show = () => { if (paint) shown.style.color = values[name]; };
      show();
      picker.addEventListener('input', () => { values[name] = picker.value; text.value = picker.value; show(); });
      text.addEventListener('input', () => { if (isHex(text.value.trim())) { values[name] = text.value.trim().toLowerCase(); picker.value = values[name]; show(); } });
      return h('div', { class: 'colorrow' }, h('span', { class: 'cwhat' }, shown, h('span', { class: 'cabout' }, about)), text, picker);
    };
    const group = (g) => {
      if (!g.more.length) return [h('div', { class: 'sec' }, g.title), ...g.rows.map(row)];
      const more = h('button', { class: 'item', onclick: () => more.replaceWith(...g.more.map(row)) }, h('span', {}, `More ${g.title === 'App' ? 'app' : 'code'} colors`), h('span', { class: 'meta' }, `${g.more.length} ›`));
      return [h('div', { class: 'sec' }, g.title), ...g.rows.map(row), more];
    };
    put(sheet, h('h2', {}, title), h('div', { class: `list colors ${mode}` }, ...COLOR_GROUPS.flatMap(group)),
      h('div', { class: 'row' }, h('button', { onclick: () => close(undefined) }, '‹ Appearance'), h('button', { onclick: () => close(RESET) }, 'Reset'), h('button', { class: 'primary', onclick: () => close(values) }, 'Save')));
  });
  if (result === undefined) return;
  const key = `view.colors.${mode}`;
  if (result === RESET) { config.update({ settings: { [key]: '' } }); message(`${title} are the defaults`); return; }
  const changed = Object.fromEntries(COLOR_NAMES.filter((name) => result[name].toLowerCase() !== defaultColor(mode, name).toLowerCase()).map((name) => [name, result[name].toLowerCase()]));
  config.update({ settings: { [key]: Object.keys(changed).length ? JSON.stringify(changed) : '' } });
}

/** The rows of Appearance that are a toggle or a dialog; true when `what` is one of them. */
async function appearanceRow(what) {
  if (what === 'tabs') config.update({ settings: { 'view.tabs': String(!tabsOn()) } });
  else if (what === 'tools-text') config.update({ settings: { 'view.toolRowText': String(!toolRowOn('text')) } });
  else if (what === 'tools-outline') config.update({ settings: { 'view.toolRowOutline': String(!toolRowOn('outline')) } });
  else if (what === 'table-wrap') config.update({ settings: { 'org-table-widget-wrap-columns': wrapCells() ? 'nil' : 't' } });
  else if (what === 'table-zebra') config.update({ settings: { 'org-table-widget-zebra-stripe': zebraRows() ? '' : 't' } });
  else if (what === 'table-width') await tableWidthDialog();
  else if (what === 'colors-light' || what === 'colors-dark') await colorsDialog(what.slice(7));
  else if (what === 'pretty') config.update({ settings: { 'org-pretty-entities': prettyEntities() ? '' : 't' } });
  else if (what === 'scripts') config.update({ settings: { 'org-use-sub-superscripts': setting('org-use-sub-superscripts') === '{}' ? 't' : '{}' } });
  else return false;
  return true;
}

/** A two-row table drawn with the Document view's own table styles, so a size or spacing change shows as it will look. */
const tableSample = () => {
  const cell = (t) => h('td', {}, h('button', { class: 'cell', tabindex: '-1', 'aria-hidden': 'true' }, t));
  return h('div', { class: 'sample' }, h('div', { class: 'ol-table' }, h('table', {}, h('tbody', {}, h('tr', {}, cell('Item'), cell('Qty')), h('tr', {}, cell('Milk'), cell('2'))))));
};

/** Lines of text with the pad over them. */
const padSample = () => { const pad = $('godpad').cloneNode(true); pad.removeAttribute('id'); pad.removeAttribute('style'); pad.hidden = false; pad.className = 'padview'; pad.inert = true; return h('div', { class: 'sample pad', 'aria-hidden': 'true' }, ...['* TODO Plan the review', 'Text behind the pad shows through', 'it when it is less than solid, so', 'you can read on while the pad is', 'up. Drag it by its grip.'].map((t) => h('div', { class: 'ol-line' }, t)), pad); };

/** The Appearance screen: theme, font, text size, paragraph spacing, tool rows and tables. Each change shows at once. */
async function appearance() {
  const FONT_NAMES = [['monospace', 'Monospace'], ['sans-serif', 'Sans-serif'], ['serif', 'Serif'], ['system', 'System']];
  for (;;) {
    const what = await panel((sheet, close) => {
      const choice = (label, on, value) => h('button', { class: `opt${on ? ' on' : ''}`, 'aria-pressed': String(on), onclick: () => close(value) }, label);
      const step = (label, value, down, up) => h('div', { class: 'stepper' },
        h('button', { 'aria-label': `${label} smaller`, onclick: () => close(down) }, '−'), h('span', {}, value), h('button', { 'aria-label': `${label} larger`, onclick: () => close(up) }, '+'));
      const row = (key, label, meta) => h('button', { class: 'item', onclick: () => close(key) }, h('span', {}, label), metaOf(`${meta} ›`));
      const custom = !FONT_NAMES.some(([k]) => k === fontChoice());
      put(sheet, h('h2', {}, 'Appearance'),
        h('div', { class: 'card' }, h('div', { class: 'cap' }, 'Theme'),
          h('div', { class: 'seg' }, ...THEMES.map((t) => choice(t[0].toUpperCase() + t.slice(1), theme() === t, `theme:${t}`)))),
        h('div', { class: 'card' }, h('div', { class: 'cap' }, 'Font'),
          h('div', { class: 'seg fonts' }, ...FONT_NAMES.map(([k, n]) => choice(n, fontChoice() === k, `font:${k}`)), choice(custom ? fontChoice() : 'Other…', custom, 'font-other')),
          h('p', {}, 'With a font that is not monospace, columns such as the tag column do not line up on screen.')),
        h('div', { class: 'card' }, h('div', { class: 'cap' }, 'Font size'), step('Font size', `${fontSize()}px`, 'size:-1', 'size:1'), h('p', {}, '6 to 32. The A− and A+ buttons change the same size.'),
          h('div', { class: 'sample' }, h('div', { class: 'ol-head' }, h('span', { class: 'title' }, '* TODO Plan the review')), h('div', { class: 'ol-line' }, 'Body text at this size.'))),
        h('div', { class: 'card' }, h('div', { class: 'cap' }, 'Paragraph spacing'), step('Paragraph spacing', `${paragraphSpacing()}px`, 'space:-1', 'space:1'), h('p', {}, 'The gap between paragraphs in the Document view, 0 to 32.'),
          h('div', { class: 'sample' }, h('div', { class: 'ol-line' }, 'First paragraph of a note.'), h('div', { class: 'ol-line blank' }), h('div', { class: 'ol-line' }, 'Second paragraph.'))),
        h('div', { class: 'card' }, h('div', { class: 'cap' }, 'Pad opacity'), step('Pad opacity', `${padOpacity()}%`, 'pad:-10', 'pad:10'), h('p', {}, 'How solid the god-mode pad is, 40 to 100%.'), padSample()),
        h('div', { class: 'sec' }, 'Text'),
        h('div', { class: 'list' }, row('pretty', 'Show scripts and entities', prettyEntities() ? 'On' : 'Off'), row('scripts', 'Scripts', setting('org-use-sub-superscripts') === '{}' ? 'Braces only' : 'All')),
        h('div', { class: 'sec' }, 'Tabs and tool rows'),
        h('div', { class: 'list' }, row('tabs', 'Show tabs', tabsOn() ? 'On' : 'Off'), row('tools-text', 'Tool row in the Emacs view', toolRowOn('text') ? 'On' : 'Off'), row('tools-outline', 'Tool row in the Document view', toolRowOn('outline') ? 'On' : 'Off')),
        h('div', { class: 'sec' }, 'Tables'),
        h('div', { class: 'card' }, h('div', { class: 'cap' }, 'Table font size'), step('Table font size', tableFontSize() === null ? 'Auto' : `${tableFontSize()}px`, 'tsize:-1', 'tsize:1'), h('p', {}, 'Auto is one pixel under the text size. 6 to 32.'), tableSample()),
        h('div', { class: 'card' }, h('div', { class: 'cap' }, 'Table row spacing'), step('Table row spacing', `${tableRowSpacing()}px`, 'tspace:-1', 'tspace:1'), h('p', {}, 'The space above and below the text in each table row, 0 to 16.'), tableSample()),
        h('div', { class: 'list' }, row('table-wrap', 'Wrap table cells', wrapCells() ? 'On' : 'Off'), row('table-width', 'Table width', `${Math.round(widthFraction() * 100)}%`), row('table-zebra', 'Stripe table rows', zebraRows() ? 'On' : 'Off')),
        h('div', { class: 'sec' }, 'Colors'),
        h('div', { class: 'list' }, row('colors-dark', 'Dark colors', colorMeta('dark')), row('colors-light', 'Light colors', colorMeta('light'))),
        h('div', { class: 'row' }, h('button', { onclick: () => close(undefined) }, '‹ Settings')));
    }, { keep: 'appearance' });
    if (what === undefined) return;
    const [kind, arg] = what.split(':');
    if (await appearanceRow(what)) continue;
    if (kind === 'theme') config.update({ settings: { 'view.theme': arg } });
    else if (kind === 'font') config.update({ settings: { 'view.font': arg } });
    else if (kind === 'size') setTextSize(Number(arg));
    else if (kind === 'tsize') { const now = tableFontSize() ?? Math.max(TEXT_SIZES.min, fontSize() - 1); config.update({ settings: { 'org-table-widget-font-size': String(Math.min(TEXT_SIZES.max, Math.max(TEXT_SIZES.min, now + Number(arg)))) } }); }
    else if (kind === 'tspace') config.update({ settings: { 'org-table-widget-row-spacing': String(Math.min(16, Math.max(0, tableRowSpacing() + Number(arg)))) } });
    else if (kind === 'pad' && fromInit('serita-god-pad-opacity')) message('Pad opacity is set by the init file; edit it there', true);
    else if (kind === 'pad') config.update({ settings: { 'serita-god-pad-opacity': String(Math.min(100, Math.max(40, padOpacity() + Number(arg)))) } });
    else if (kind === 'space') config.update({ settings: { 'view.paragraphSpacing': String(Math.min(32, Math.max(0, paragraphSpacing() + Number(arg)))) } });
    else if (what === 'font-other') {
      const name = await panel((sheet, close) => {
        const input = h('input', { value: custom0(), autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', 'aria-label': 'Font name' });
        input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); close(input.value); } });
        put(sheet, h('h2', {}, 'Font name'), h('p', {}, 'The name of a font installed on this device, for example Cascadia Code.'), input,
          h('div', { class: 'row' }, h('button', { onclick: () => close(undefined) }, 'Cancel'), h('button', { class: 'primary', onclick: () => close(input.value) }, 'Use')));
        input.focus();
      });
      if (name !== undefined && name.trim() !== '') config.update({ settings: { 'view.font': name.trim() } });
    }
  }
}
const custom0 = () => (['monospace', 'sans-serif', 'serif', 'system'].includes(fontChoice()) ? '' : fontChoice());

/** The menu's Import: a calendar or contacts file becomes a new buffer of Org text. Returns true when a buffer was made. */
async function importData() {
  try { return await importing(); } finally { dropLeaving(); }
}
async function importing() {
  for (;;) {
    const kind = await choose('Import', [{ label: 'iCalendar (.ics)', value: 'ics' }, { label: 'vCard (.vcf)', value: 'vcf' }], { next: () => true }); // stays under the phone's file picker, and is there when nothing is picked
    if (!kind) return false;
    let style = 'tree';
    if (kind === 'vcf') {
      const l = await choose('Contact layout', CONTACT_LAYOUTS.map(([value, label]) => ({ label, value })), { back: '‹ Import' });
      if (!l) return false;
      if (l === BACK) continue;
      style = l;
    }
    const file = await new Promise((resolve) => {
      const input = h('input', { type: 'file', accept: kind === 'ics' ? '.ics,text/calendar' : '.vcf,text/vcard', hidden: 'hidden' });
      input.addEventListener('change', () => { resolve(input.files[0] ?? null); input.remove(); });
      input.addEventListener('cancel', () => { resolve(null); input.remove(); });
      document.body.append(input); input.click();
    });
    if (!file) continue;
    try {
      const text = kind === 'ics' ? importIcs(await file.text()) : importVcf(await file.text(), { style });
      const count = (text.match(/^\* /gm) ?? []).length;
      if (!count) { message(`${file.name} has no entries`, true); continue; }
      session.newScratch(file.name.replace(/\.[^.]*$/, '') + '.org', text);
      message(`Imported ${countOf(count, 'entry', 'entries')}`);
      return true;
    } catch (e) { failure(e); }
  }
}

async function exportDialog() { // BACK: to Settings
  const pass = await panel((sheet, close) => {
    const input = h('input', { type: 'password', placeholder: 'Leave empty for none', autocomplete: 'new-password', 'aria-label': 'Passphrase' });
    put(sheet, h('h2', {}, 'Export settings'),
      h('p', {}, 'Saves an Org file to your downloads. It includes your tokens and passwords.'),
      h('div', {}, h('label', {}, 'Passphrase (optional)'), input),
      h('p', {}, 'Without a passphrase, the secrets are written in plain text. Keep the file private.'),
      h('div', { class: 'row' }, h('button', { onclick: () => close(BACK) }, '‹ Settings'), h('button', { class: 'primary', onclick: () => close(input.value) }, 'Export')));
  });
  if (pass === undefined || pass === BACK) return pass;
  try {
    const d = app.clock.now();
    const date = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const text = await exportSettings({ settings: settingsNow(), secrets: config.secrets(), passphrase: pass, date });
    if (await app.files.save(settingsFileName(date), new Blob([text], { type: 'text/plain' }))) message(`Exported ${settingsFileName(date)}`);
  } catch (e) { failure(e); }
}

$('import-file').addEventListener('change', async (ev) => {
  const file = ev.target.files[0];
  ev.target.value = '';
  if (!file) return;
  try {
    const text = await file.text();
    const info = inspectSettingsFile(text);
    const result = await panel((sheet, close) => {
      const input = info.encrypted ? h('input', { type: 'password', autocomplete: 'off', placeholder: 'Passphrase used for export', 'aria-label': 'Passphrase' }) : null;
      const err = h('p', { class: 'tag' });
      put(sheet, h('h2', {}, 'Import settings'),
        h('p', {}, `${file.name}: ${Object.keys(info.settings).length} settings, ${info.encrypted ? 'encrypted secrets' : `${info.secretCount} secrets`}.`),
        input ? h('div', {}, h('label', {}, 'Passphrase'), input) : null,
        h('p', {}, 'Importing replaces your current settings on this device.'), err,
        h('div', { class: 'row' }, h('button', { onclick: () => close(undefined) }, 'Cancel'),
          h('button', { class: 'primary', onclick: async () => {
            try { close(await importSettings(text, { passphrase: input?.value })); }
            catch (e) { if (e instanceof SettingsFileError) err.textContent = e.message; else { close(undefined); failure(e); } }
          } }, 'Import')));
    });
    if (!result) return;
    config.replaceAll(result);
    await rebuild();
    await updatePending();
    await config.stored();
    message(`Settings imported (${Object.keys(result.settings).length + Object.keys(result.secrets).length})`);
  } catch (e) { failure(e); }
});

// ---- Toolbar -------------------------------------------------------------------------------------------

async function openNamed(name) {
  try {
    const r = await openFile(name);
    if (r.ok) recent.add(name); else message(`${name} does not exist`, true);
  } catch (e) { failure(e); }
}

const recentLabel = (name) => `${parseName(name).path} (${STORAGE_LABEL[parseName(name).provider]})`;

/** One row of a list with a check box before the label. */
/** The check box of a row that is a button. */
const tickBox = (on) => h('span', { class: `cb${on ? ' on' : ''}`, 'aria-hidden': 'true' }, on ? sign('✓') : null);
const pickRow = (on, label, meta, toggle) => h('button', { class: 'item', role: 'checkbox', 'aria-checked': String(on), onclick: toggle }, h('span', { class: 'cbl' }, tickBox(on), h('span', { class: 'cbname' }, label)), meta ? h('span', { class: 'meta' }, meta) : null);

/** Recents: pick names to take off the list of recently opened files. The files are not touched. Resolves 'back' to return to the Files sheet. */
function recentsPanel() {
  const chosen = new Set();
  return panel((sheet, close) => {
    const draw = () => {
      const names = recent.list();
      for (const n of [...chosen]) if (!names.includes(n)) chosen.delete(n);
      put(sheet, h('h2', {}, 'Recents'),
        names.length ? h('div', { class: 'list' }, names.map((n) => pickRow(chosen.has(n), recentLabel(n), '', () => { if (chosen.has(n)) chosen.delete(n); else chosen.add(n); draw(); })))
          : h('p', {}, 'No recently opened files.'),
        h('p', { class: 'meta' }, `${chosen.size} selected. Removing only takes names off this list; the files stay where they are.`),
        h('div', { class: 'row' }, h('button', { onclick: () => close('back') }, '‹ Files'),
          h('button', { disabled: !names.length, onclick: () => { if (chosen.size === names.length) chosen.clear(); else for (const n of names) chosen.add(n); draw(); } }, 'Select all'),
          h('button', { disabled: !chosen.size, onclick: () => { for (const n of chosen) recent.remove(n); close('back'); } }, 'Remove')));
    };
    draw();
  });
}

/** The saved copies of GitHub and WebDAV files on this device. */
async function savedCopies() {
  const out = [];
  for (const p of ['github', 'webdav']) {
    if (!providers[p]?.saved) continue;
    try { for (const c of await providers[p].saved()) out.push({ ...c, provider: p, name: formatName(p, c.path) }); } catch { /* a cache that cannot be read lists nothing */ }
  }
  return out;
}

/** Cache: pick saved copies to clear. Resolves 'back' to return to the Files sheet. */
async function cachePanel() {
  for (;;) {
    const copies = await savedCopies();
    const kept = new Set(offlineFiles());
    const chosen = new Set();
    const r = await panel((sheet, close) => {
      const draw = () => {
        const bytes = copies.filter((c) => chosen.has(c.name)).reduce((n, c) => n + (c.size ?? 0), 0);
        put(sheet, h('h2', {}, 'Cache'),
          copies.length ? h('div', { class: 'list' }, copies.map((c) => pickRow(chosen.has(c.name), `${c.name.replace(/^[a-z]+:/, '')}${c.unsent ? ' (unsent changes)' : ''}${kept.has(c.name) ? ' (kept offline)' : ''}`,
            `${STORAGE_LABEL[c.provider]}${c.size === null ? '' : `, ${formatSize(c.size)}`}`,
            () => { if (chosen.has(c.name)) chosen.delete(c.name); else chosen.add(c.name); draw(); })))
            : h('p', {}, 'No saved copies on this device.'),
          h('p', { class: 'meta' }, `${chosen.size} selected${chosen.size ? `, ${formatSize(bytes)}` : ''}. Device files keep no copies.`),
          h('div', { class: 'row' }, h('button', { onclick: () => close('back') }, '‹ Files'),
            h('button', { disabled: !copies.some((c) => !c.unsent), onclick: () => { const safe = copies.filter((c) => !c.unsent); if (safe.every((c) => chosen.has(c.name))) chosen.clear(); else for (const c of safe) chosen.add(c.name); draw(); } }, 'Select all'),
            h('button', { disabled: !chosen.size, onclick: () => { if (chosen.size) close([...chosen]); } }, 'Clear')));
      };
      draw();
    });
    if (!Array.isArray(r)) return r;
    const picked = copies.filter((c) => r.includes(c.name));
    const unsent = picked.filter((c) => c.unsent);
    const off = picked.filter((c) => kept.has(c.name));
    const bytes = picked.reduce((n, c) => n + (c.size ?? 0), 0);
    const ok = await panel((sheet, close) => put(sheet, h('h2', {}, 'Clear saved copies'),
      h('p', {}, `Remove ${picked.length} saved ${picked.length === 1 ? 'copy' : 'copies'} (${formatSize(bytes)}) from this device? The files stay in GitHub and WebDAV and open again with a connection.`),
      ...off.map((c) => h('p', { class: 'meta' }, `${c.name.replace(/^[a-z]+:/, '')} is kept offline and will not open without a connection until you fetch it again.`)),
      ...unsent.map((c) => h('p', { class: 'warn' }, `${c.name.replace(/^[a-z]+:/, '')} has changes that were not sent to the server; they are lost.`)),
      h('div', { class: 'row' }, h('button', { onclick: () => close('back') }, '‹ Cache'), h('button', { onclick: () => close('clear') }, 'Clear'))));
    if (ok === 'back') continue;
    if (ok !== 'clear') return undefined;
    for (const p of ['github', 'webdav']) await providers[p]?.forget?.(picked.filter((c) => c.provider === p).map((c) => c.path));
    message(`Cleared ${picked.length} saved ${picked.length === 1 ? 'copy' : 'copies'}`);
    return 'back';
  }
}

async function filesMenu() {
  const hasCopies = (await savedCopies()).length > 0;
  const what = await panel((sheet, close) => {
    const row = (label, value, dim) => h('button', { class: `item${dim ? ' dim' : ''}`, disabled: !!dim, onclick: () => close(value) }, h('span', {}, label));
    const draw = () => {
      const s = session.state();
      const current = s.buffers.find((x) => x.id === s.current)?.name;
      const open = new Set(s.buffers.map((x) => x.name));
      const names = recent.list();
      put(sheet, h('h2', {}, 'Files'),
        h('div', { class: 'list' }, row('New', 'new'), row('Open', 'open'), row('Save', 'save'), row('Save as', 'saveas'),
          row('Rename or move', 'rename', !current || !app.storage.canMove(current)),
          row('Save some buffers', 'some', session.unsavedIds().length === 0), row('Sample documents', 'samples')),
        names.length ? h('p', {}, 'Recently opened (long-press an entry to remove it from this list; the file is not deleted)') : null,
        names.length ? h('div', { class: 'list recent' }, names.map((n) => {
          let timer = null;
          let held = false;
          const stop = () => { clearTimeout(timer); timer = null; };
          return h('button', {
            class: `item${n === current ? ' current' : ''}`,
            onpointerdown: () => { held = false; timer = setTimeout(() => { held = true; recent.remove(n); draw(); }, 600); },
            onpointerup: stop, onpointerleave: stop, onpointercancel: stop,
            oncontextmenu: (e) => e.preventDefault(),
            onclick: () => { if (!held) close({ recent: n }); },
          }, h('span', {}, recentLabel(n)), h('span', { class: 'meta' }, n === current ? 'current' : open.has(n) ? 'open' : ''));
        })) : null,
        h('div', { class: 'row' }, h('button', { disabled: !names.length, onclick: () => close('recents') }, 'Recents'), h('button', { disabled: !hasCopies, onclick: () => close('cache') }, 'Cache'),
          h('button', { onclick: () => close(undefined) }, 'Cancel')));
    };
    draw();
  });
  if (what === undefined) return;
  if (what === 'recents') { if ((await recentsPanel()) === 'back') await filesMenu(); return; }
  if (what === 'cache') { if ((await cachePanel()) === 'back') await filesMenu(); return; }
  if (what.recent) await openNamed(what.recent);
  else if (what === 'new') session.newScratch();
  else if (what === 'samples') await openSamples();
  else if (what === 'open') {
    // Opens where the current file is, or where the last opened or saved file was.
    const name = await browse({ mode: 'open', current: currentBuffer()?.name ?? recent.list()[0] ?? null, back: '‹ Files' });
    if (name === BACK) await filesMenu();
    else if (name) await openNamed(name);
  } else if (what === 'save') { if (shownId !== null) await saveBuffer(shownId); }
  else if (what === 'saveas') { if (shownId !== null && (await saveAs(shownId, '‹ Files')) === BACK) await filesMenu(); }
  else if (what === 'rename') { if ((await renameVisited('‹ Files')) === BACK) await filesMenu(); }
  else if (what === 'some') await saveSomeBuffers();
}

// As in Emacs, another command ends a search where it stands, and a query replace too: here a tap on the toolbar, a tab or an edit tool.
for (const id of ['toolbar', 'tabs', 'tools']) $(id).addEventListener('click', (e) => { const b = e.target.closest('button, .tab'); if (b && b.id !== 'btn-find') mini.active()?.leave?.(); }, true);
$('btn-files').addEventListener('click', filesMenu);
$('btn-save').addEventListener('click', () => { if (shownId !== null) saveBuffer(shownId); });
// The source edit bar: its buttons leave the focus where it is, so an open keyboard stays open.
$('srcbar').addEventListener('pointerdown', (e) => { if (e.target.closest('button')) e.preventDefault(); });
$('srcbar').addEventListener('mousedown', (e) => { if (e.target.closest('button')) e.preventDefault(); });
$('src-save').addEventListener('click', () => COMMANDS['edit-special']());
$('src-abort').addEventListener('click', () => COMMANDS['src-edit-abort']());
$('btn-agenda').addEventListener('click', () => customAgenda());
$('btn-commands').addEventListener('click', () => commandPalette());
$('btn-find').addEventListener('click', () => { const kind = currentBuffer()?.kind; if (kind) { info.search(kind); return; } if (!finding) kmPush({ k: 'cmd', name: 'isearch-forward' }); startFind(); });
$('btn-view').addEventListener('click', async () => {
  const what = await choose('View', [{ label: 'Agenda', value: 'agenda' }, { label: 'Calendar', value: 'calendar' }, { label: 'Contacts', value: 'contacts' }, ...['outline', 'text'].map((v) => ({ label: v === 'outline' ? 'Document' : 'Emacs', meta: viewMode() === v ? 'current' : null, value: v }))]);
  if (what === 'agenda') await agendaScreen();
  else if (what === 'calendar') await calendarScreen();
  else if (what === 'contacts') await contactsScreen();
  else if (what) setView(what);
});
const SPECIAL_TITLES = { info: '*Info*', help: '*Help*' };
const babelUI = createBabel({ runLisp, h, panel, put, message, failure, session, currentBuffer, setting, cursorOffset: () => cursorOffset(),
  baseName: (b) => (b.name ?? b.title).replace(/^[a-z]+:/, '').replace(/^.*\//, ''),
  targetName: async (b, file) => { if (!b.name) throw new Error('Save the buffer to a file before tangling'); const { provider, path } = parseName(b.name); return formatName(provider, (path.includes('/') || provider !== 'device' ? path.slice(0, path.lastIndexOf('/') + 1) : await tangleFolder(path)) + file); },
  read: (name) => app.storage.read(name),
  writeTangled: (outs) => writeTangled(outs),
  write: async (name, text) => { const there = await app.storage.read(name); return app.storage.write(name, text, there ? { baseVersion: there.version } : undefined); }, // detangling: the code goes back into its source file
  askText: (o) => askText(o), placeOffset: (p) => placeOffset(p), placeLine: (n) => placeCursor(n), showText: (title, text) => showText(title, text), fullName: (n) => fileNameOf(n),
  region: () => regionSpan() });
const info = createInfo({ h, panel, put, swipe: (f, skip) => sidewaysSwipe(f, skip), moved: () => renderModeLine(), asking: () => mini.active() !== null, message,
  manuals: { ...createManualStore(() => openIdbKv({ indexedDB: window.indexedDB, name: 'serita-manuals' })), from: manualFrom }, chooseManual: () => chooseManual(),
  confirm: (title, text, yes) => ask(title, text, [{ label: 'Cancel', value: false }, { label: yes, value: true }]).then(Boolean),
  show: (kind) => { if (!settingHelped) leaveHere(); session.openSpecial(kind, SPECIAL_TITLES[kind]); },
  isShown: (kind) => currentBuffer()?.kind === kind,
  toSetting: () => { if (places.peek(placeValid)?.kind !== 'settings') return false; goBack(); return true; },
  keyPad: (press) => keyPad('info', INFO_PAD, { press }), godOn: () => godControl.on(), kill: (text) => killRing.kill(text), palette: () => { invoke('execute-command').catch(failure); },
  closeTab: (kind) => { const b = session.state().buffers.find((x) => x.kind === kind); if (b) closeBuffer(b.id); },
  run: async (name) => { const e = PALETTE.find((x) => x.name === name); if (e) await invoke(e.command); },
  openExample: (name) => openSample(name) });

/** The files of a manual to add to Info, as [name, text] pairs: null for the sheet before, undefined to leave. A manual in parts needs all of them, from the device or from the same folder. */
async function chooseManual() {
  for (;;) {
    const from = await panel((sheet, close) => put(sheet, h('h2', {}, 'Add a manual'),
      h('p', {}, 'An Info file (.info or .info.gz) or an Org file. It is copied into Serita and opens offline.'),
      h('div', { class: 'list' }, ...['device', 'local', 'github', 'webdav'].filter((p) => p === 'device' || p in providers).sort((a, b) => providerLabel(a).localeCompare(providerLabel(b)))
        .map((p) => h('button', { class: 'item', onclick: () => close(p) }, h('span', {}, providerLabel(p)), h('span', { class: 'meta' }, '›')))),
      h('div', { class: 'row' }, h('button', { onclick: () => close(BACK) }, '‹ Manuals'))));
    if (from === undefined) return undefined;
    if (from === BACK) return null;
    try {
      if (from === 'device') {
        const picked = await new Promise((resolve) => {
          const input = h('input', { type: 'file', multiple: 'multiple', hidden: 'hidden' });
          input.addEventListener('change', () => { resolve([...input.files]); input.remove(); });
          input.addEventListener('cancel', () => { resolve([]); input.remove(); });
          document.body.append(input); input.click();
        });
        if (!picked.length) continue;
        return await Promise.all(picked.map(async (f) => [f.name, await textOf(f.name, f)]));
      }
      const name = await browse({ mode: 'open', title: 'Add a manual', storage: from, back: '‹ Add a manual' });
      if (name === undefined) return undefined;
      if (name === BACK) continue;
      const read = async (n) => {
        const blob = await app.storage.readBytes(n);
        if (blob) return textOf(n, blob);
        const r = await app.storage.read(n);
        if (!r) throw new Error(`${n} does not exist`);
        return r.text;
      };
      const text = await read(name);
      const folder = name.slice(0, name.length - shortName(name).length);
      const gz = /\.gz$/i.test(name) ? '.gz' : '';
      return [[shortName(name), text], ...await Promise.all(partsOfInfo(text).map(async (p) => [p, await read(`${folder}${p}${gz}`)]))];
    } catch (e) { failure(e); }
  }
}

/** Opens the Info reader (at a node, or at the entry of a command or setting) and carries out what a link in it asks: running a command or opening an example. */
async function openInfo(at = null) {
  info.open(at);
}

/** The Help button of a setting's sheet: the Info entry for its Emacs variables, or else for its label. */
function settingHelp(title) {
  const row = EMACS_ROWS.find((r) => r[1] === settingShown);
  const from = hereNow() ?? { id: shownId, offset: 0 };
  settingHelped = true;
  const there = info.open({ help: [...(row ? emacsNames(row[1]).split(/\s+/).filter(Boolean) : []), title], setting: true });
  settingHelped = false;
  if (there) parkSheets(from);
}
let settingHelped = false; // *Help* is opening from the sheet of a setting

/** The sheets a setting's Help put away. They wait as they are, with what is typed in them, for Back to bring them up again. */
let parked = null;
function parkSheets(from) {
  const focus = document.activeElement?.closest?.('#layer') ? document.activeElement : null;
  parked = { focus, scrolled: [...$('layer').querySelectorAll('*')].filter((e) => e.scrollTop || e.scrollLeft).map((e) => [e, e.scrollTop, e.scrollLeft]) };
  $('parked').replaceChildren(...$('layer').childNodes);
  places.push({ kind: 'settings', id: from.id, offset: from.offset, of: parked });
  showBack();
}
/** Brings the sheets back over the tab they were opened from. */
function unpark(e) {
  const { focus, scrolled } = parked;
  parked = null;
  if (session.state().buffers.some((b) => b.id === e.id)) { session.select(e.id); if (cur) placeAt(Math.min(e.offset, currentBuffer().text.length)); }
  $('layer').append(...$('parked').childNodes);
  for (const [el, top, left] of scrolled) { el.scrollTop = top; el.scrollLeft = left; }
  (focus ?? $('layer').lastElementChild).focus({ preventScroll: true });
}
/** Settings opens anew: the sheets put away are closed, unsaved, as with their x. */
async function dropParked() {
  if (!parked) return;
  parked = null;
  $('parked').querySelector('.sheet:last-child')?.dismiss();
  await new Promise((done) => { setTimeout(done); });
  dismissed = false;
}

/** The heading of the Menu: the app and its version, and in the native app the version of its native part after it. */
function versionTitle() {
  if (!bridge) return `Serita ${VERSION}`;
  const [web, shell] = bridge.info.version.split('+shell.');
  return [`Serita ${web} `, shell ? h('span', { class: 'part' }, `${PLATFORM} ${shell}`) : null];
}

/** The Menu button; Commands also has a button of its own. Capture is C-c c or the Commands palette. */
async function builtinMenu() {
  const held = holdGod();
  const what = await choose(versionTitle(), [
    waiting ? { label: 'Restart to update', meta: `${VERSION} to ${waiting.version}`, value: 'restart' } : null,
    { label: 'Commands', value: 'commands' },
    { label: 'Export', value: 'export' },
    { label: 'Import', value: 'import' },
    { label: 'Settings', value: 'settings' },
    { label: 'Info', value: 'info', meta: 'C-h i' }].filter(Boolean), { buttons: [{ label: 'Help', value: 'help' }, { label: 'Debug', value: 'debugging' }], cancelInRow: true });
  if (what === 'restart') restart();
  else if (what === 'commands') await commandPalette(held);
  else if (what === 'export') await (held?.head != null ? withFocus({ line: outlineTarget.headingAbove(held.head) }, () => exportDispatch()) : exportDispatch());
  else if (what === 'import') await importData();
  else if (what === 'settings') await settings();
  else if (what === 'info') await openInfo();
  else if (what === 'help') await openHelp();
  else if (what === 'debugging') await debugging();
}

/** The Help button of the Menu: README.org in a read-only tab, or that tab when it is already open. */
async function openHelp() {
  const open = session.state().buffers.find((b) => b.kind === null && b.title === 'README.org' && b.readOnly);
  if (open) { session.select(open.id); return; }
  try {
    const r = await fetch('README.org');
    if (!r.ok) throw new Error('Could not load README.org');
    session.setReadOnly(session.newScratch('README.org', await r.text()), true);
  } catch (e) { failure(e); }
}

// ---- The extra menu (an easy-menu-define form in the init file) ---------------------------------------------------------------

/** The functions the init file defines, in front of a setting's own text, so a template or a menu can call them without each setting carrying a copy. */
const withInitFunctions = (text) => (initResult.functions ? `${initResult.functions}\n\n${text}` : text);

let extraMenuMemo = { text: null };
function extraMenu() {
  const text = settingsNow()['serita-extra-menu'] ?? '';
  if (!text) return null;
  if (extraMenuMemo.text !== text) { try { extraMenuMemo = { text, ...parseExtraMenu(withInitFunctions(text)) }; } catch (e) { extraMenuMemo = { text, error: e }; } }
  return extraMenuMemo;
}

/** :enable and :visible: t, nil and (use-region-p) are known; any other condition is reported when the row is used. */
function menuCondition(c) {
  if (c === true) return true;
  if (c === null) return false;
  if (Array.isArray(c) && c.length === 1 && c[0]?.sym === 'use-region-p') return viewMode() === 'text' && editor.selectionStart !== editor.selectionEnd;
  return undefined;
}

/** The sheet for one level of the extra menu: its rows, separators and submenus. Returns what was chosen: a row, a submenu or undefined. */
function menuLevel(title, rows) {
  const items = [];
  for (const r of rows) {
    if (r.kind === 'separator') { if (items.length && !items[items.length - 1].separator) items.push({ separator: true }); }
    else if (r.kind === 'label') items.push({ group: r.label });
    else {
      if (menuCondition(r.visible) === false) continue;
      const off = menuCondition(r.enable) === false;
      items.push({ label: r.label, meta: r.kind === 'submenu' ? '›' : r.help ?? undefined, dim: off, value: r });
    }
  }
  while (items.length && items[items.length - 1].separator) items.pop();
  return choose(title, items, { back: title ? '‹ Back' : null });
}

/** Runs a row's callback: a command by its Emacs name, or a form such as (org-capture nil "j"), or a function the init file defines. */
async function runMenuCallback(row, menu) {
  const cb = row.callback;
  if (menuCondition(row.enable) === undefined) { message(`Not supported: ${printLisp(row.enable)}`, true); return; }
  if (menuCondition(row.enable) === false) { message(`${row.label} is not available here`); return; }
  const head = Array.isArray(cb) ? cb[0]?.sym : cb?.sym;
  if (!head) { message(`${row.label} has no command`, true); return; }
  const args = Array.isArray(cb) ? cb.slice(1) : [];
  try {
    if (head === 'org-capture') { const k = args[1]; if (typeof k === 'string') await capture(k); else await capture(); }
    else if (head === 'org-agenda' || head === 'org-agenda-list') await agendaScreen();
    else if (head === 'calendar') await calendarScreen();
    else if (head === 'execute-extended-command') await commandPalette();
    else if ((head === 'load-file' || head === 'load') && args[0]?.sym === 'user-init-file') await runInit();
    else if (!Array.isArray(cb) && PALETTE.some((e) => e.name === head)) await invoke(PALETTE.find((e) => e.name === head).command);
    else if (Array.isArray(cb) || menu.lisp.has(head)) {
      // A form or a function of the init file runs in the Lisp; find-file asks for the files it opens, which are read and the form run again.
      const form = Array.isArray(cb) ? cb : [{ sym: head }];
      const files = new Map();
      for (let tries = 0; ; tries++) {
        const run = makeLisp(menu.forms, { files });
        try {
          const r = run.run(form);
          if (r.file) await visitOffset(r.file, r.point - 1);
          return;
        } catch (e) {
          if (!(e instanceof NeedFile) || tries > 20) throw e;
          // the file as it is open, with edits not yet saved, so the line found is the line shown
          const open = session.state().buffers.find((b) => bufferName(b) === e.file);
          const f = open ?? (await app.storage.read(e.file));
          if (!f) throw new Error(`${e.file} does not exist`);
          files.set(e.file, f.text);
        }
      }
    } else message(`Not supported: ${head}`, true);
  } catch (e) { failure(e); }
}

/** Opens a file and puts the cursor at an offset in it, as find-file and goto-char do. */
async function visitOffset(name, offset) {
  const text = (session.state().buffers.find((b) => bufferName(b) === name)?.text) ?? (await app.storage.read(name))?.text ?? '';
  const line = text.slice(0, offset).split('\n').length - 1;
  await visitLine(name, line);
}

$('toolbar').addEventListener('mousedown', (e) => { if (e.target.closest('button')) e.preventDefault(); }); // an open keyboard and the cursor stay as they are
$('btn-menu').addEventListener('click', () => builtinMenu());

/** The floating Extra button, at the right as Back is at the left, is there when the init file defines a menu. */
function showExtra() {
  const x = extraMenu();
  $('extra').hidden = !x?.items;
}
$('extra').addEventListener('mousedown', (e) => e.preventDefault()); // an open keyboard and the cursor stay as they are
$('extra').addEventListener('click', async () => {
  const x = extraMenu();
  if (x?.error) message(`Extra menu: ${x.error.message}`, true);
  if (!x?.items) return;
  const trail = [];
  for (;;) {
    const level = trail.length ? trail[trail.length - 1] : null;
    const pick = await menuLevel(level?.label ?? null, level ? level.items : x.items);
    if (pick === BACK) { trail.pop(); continue; }
    if (pick === undefined) return;
    if (pick.kind === 'submenu') { trail.push(pick); continue; }
    await runMenuCallback(pick, x);
    return;
  }
});

// ---- Capture ------------------------------------------------------------------------------------

/** org-capture-templates as the text of its init.el form; Emacs's own template when none is set. */
const DEFAULT_TEMPLATES = '(setq org-capture-templates \'(("t" "Task" entry (file+headline ".notes" "Tasks") "* TODO %?\\n  %u\\n  %a")))';
const captureText = () => settingsNow()['org-capture-templates'] || DEFAULT_TEMPLATES;
const captureTemplates = () => parseTemplates(withInitFunctions(captureText()));

/** The multi-line field of the capture screen, with the caret where %? was. */
function askCapture(title, target, initial, caret) {
  return panel((sheet, close) => {
    const input = h('textarea', { rows: '10', autocapitalize: 'off', spellcheck: 'false', 'aria-label': 'Capture' });
    input.value = initial;
    put(sheet, h('h2', {}, title), h('p', {}, target), input,
      h('div', { class: 'row' }, h('button', { onclick: () => close(undefined) }, 'Cancel'), h('button', { class: 'primary', onclick: () => close({ text: input.value }) }, 'Save')));
    // C-c C-c files the entry, C-u C-c C-c goes to it as well, C-c C-k cancels
    let typed = '';
    input.addEventListener('keydown', (ev) => {
      if (MODIFIER_KEYS.includes(ev.key)) return;
      const chord = chordOf({ key: ev.key, ctrl: ev.ctrlKey, meta: ev.altKey || ev.metaKey, shift: ev.shiftKey }) ?? ev.key;
      const seq = `${typed}${chord}`;
      if (!['C-u', 'C-c', 'C-u C-c', 'C-c C-c', 'C-c C-k', 'C-u C-c C-c'].includes(seq)) { typed = ''; return; }
      ev.preventDefault(); ev.stopPropagation();
      if (seq === 'C-c C-k') close(undefined); else if (seq.endsWith('C-c C-c')) close({ text: input.value, jump: seq.startsWith('C-u') }); else typed = `${seq} `;
    });
    input.focus();
    input.setSelectionRange(caret, caret);
  });
}

/** Runs Lisp of a capture template: its %(...), its target's function or its :prepare-finalize. */
const captureRun = async (tpl, f, onChanged) => runLisp(withInitFunctions(captureText()), (files) => tryLisp(files, [tpl.lisp], f), onChanged);

/** What the menu and the sheet of a capture say a template files into. */
const targetName = (t) => t.file ?? { here: 'at the cursor', clock: 'the clocked entry', id: `ID ${t.id}`, function: typeof t.fn === 'string' ? t.fn : 'where a function puts it' }[t.via ?? t.kind];
/** Where a target with no file of its own is now: the buffer, and the line or the cursor. */
async function liveTarget(tpl) {
  const { kind, via, id, fn } = tpl.target;
  if (kind === 'here') { const b = currentBuffer(); const pos = hereNow()?.offset ?? 0; const end = b.text.indexOf('\n', pos); return { buffer: b, pos: viewMode() === 'text' ? pos : end < 0 ? b.text.length : end }; } // in the Document view: after the row
  if (via === 'clock') { const c = runningClock(); if (!c) throw new Error('No running clock that could be used as capture target'); return { buffer: c.buffer, line: c.headLine }; }
  if (via === 'id') {
    for (const b of session.state().buffers) { const line = findId(b.text, id); if (line !== null) return { buffer: b, line }; }
    await loadAgendaFolders();
    for (const n of agendaFileNames()) { const f = await app.storage.read(n).catch(() => null); const line = f ? findId(f.text, id) : null; if (line !== null) return { buffer: await bufferFor(n), line }; }
    throw new Error(`Cannot find target ID "${id}"`);
  }
  const b = currentBuffer();
  const r = await captureRun(tpl, () => tpl.lisp.call(fn, b.text, cursorOffset() + 1, { name: bufferName(b), file: b.name }));
  const to = r.file ? await bufferFor(r.file) : b;
  if (!to) throw new Error(`${r.file} does not exist`);
  return { buffer: to, line: r.text.slice(0, r.point - 1).split('\n').length - 1 };
}

/** The buffer of a template's target file, opened or made when there is none. */
async function targetBuffer(tpl) {
  const at = parseName(tpl.target.file);
  const name = formatName(at.provider, at.path); // "inbox.org" and "local:inbox.org" are one file, in one tab
  const open = session.state().buffers.find((b) => b.name === name);
  if (open) return open;
  const opened = await openFile(name);
  const id = opened.ok ? opened.id : session.createFile(name, '');
  return session.state().buffers.find((b) => b.id === id);
}
/** Files the captured text into its target file, opening the file when it is not open. */
async function fileCapture(tpl, captured, unchanged = false, date = localNow(), live = null) {
  const buffer = live ? session.state().buffers.find((b) => b.id === live.buffer.id) : await targetBuffer(tpl);
  const name = bufferName(buffer);
  let also = [];
  const r = await captureRun(tpl, () => place(buffer.text, tpl, captured, { tagsColumn: tagsColumn(), unchanged, date, file: name, line: live?.line, pos: live?.pos }), (names) => { also = names; });
  if (tpl.target.kind === 'here') { session.apply(buffer.id, { text: r.text }); if (viewMode() === 'text' && currentBuffer().id === buffer.id) { const row = buffer.text.slice(0, live.pos).split('\n'); placeOffset(Math.min(lineOffset(r.text, row.length - 1) + row.at(-1).length, r.text.length)); } } else applyFollowing(buffer.id, r.text);
  message(`Captured to ${tpl.target.file ?? shortName(name)}${also.length ? `; changed, not saved: ${also.join(', ')}` : ''}`);
  return { id: buffer.id, line: r.line, clockLine: r.clockLine, delta: r.text.split('\n').length - buffer.text.split('\n').length };
}

/** C-c c: choose a template, answer its questions, edit the text, and file it. */
let lastCapture = null; // { name, line } of the entry captured last
async function lastCaptured() {
  if (!lastCapture) { message('Invalid bookmark org-capture-last-stored', true); return; }
  if (await visitLine(lastCapture.name, lastCapture.line)) message('This is the last note stored by a capture process');
}
/** C-u C-c c: the heading a template files under, or its file. */
async function captureGoto(tpl) {
  if (tpl.target.kind === 'here') return;
  const live = tpl.target.file === undefined ? await liveTarget(tpl) : null;
  const buffer = live?.buffer ?? await targetBuffer(tpl);
  const r = await captureRun(tpl, () => place(buffer.text, tpl, '', { date: localNow(), file: bufferName(buffer), line: live?.line, only: 'target' }));
  if (r.text !== buffer.text) session.apply(buffer.id, { text: r.text }); // the day of a date tree is made
  if (r.line !== null) await visitLine(bufferName(buffer), r.line); else { leaveHere(); session.select(buffer.id); }
}
async function capture(keys, initial, how = null) {
  try {
    const templates = captureTemplates();
    const tpl = keys === undefined ? await pickTemplate(templates) : templateByKey(templates, keys);
    if (keys !== undefined && !tpl) { message(`No capture template \`${keys}'`, true); return; }
    if (tpl && how === 'goto') await captureGoto(tpl);
    else if (tpl) await runCapture(how === 'here' ? { ...tpl, target: { kind: 'here' } } : tpl, initial);
  } catch (e) { failure(e); }
}

/** The capture menu: one level at a time, a key typed picks an entry, and a group opens the entries under its key. */
async function pickTemplate(templates) {
  let prefix = '';
  for (;;) {
    const items = menuAt(templates, prefix).map((m) => ({ label: `${m.key}  ${m.description}${m.group ? '...' : ''}`, key: m.key.slice(-1), meta: m.group ? '›' : `${targetName(m.template.target)} ›`, value: m }));
    const m = await choose(prefix ? `Capture ${prefix}` : 'Capture', items, { back: prefix ? '‹ Back' : null });
    if (m === BACK) { prefix = prefix.slice(0, -1); continue; }
    if (!m) return undefined;
    if (m.group) { prefix = m.key; continue; }
    return m.template;
  }
}

/** Answers the template's questions, lets you edit the text, and files it. */
async function runCapture(tpl, initial) {
  const live = tpl.target.file === undefined ? await liveTarget(tpl) : null;
  const answers = [];
  for (const q of promptsOf(tpl.template)) {
    const a = q.date ? await askStamp(q.prompt, q.date.active, false, null, '', '', q.date.time ? localNow().toISOString().slice(11, 16) : null) : q.choices.length ? await choose(q.prompt, q.choices.map((c) => ({ label: c, value: c }))) : await askText({ prompt: `${q.prompt}:`, title: q.prompt, value: q.default, ok: 'OK' });
    if (a === undefined || a === null) return;
    answers.push(a);
  }
  // A date tree with +prompt, or :time-prompt, asks for the date (and time) the capture is for; it also fills %t and the like
  let when = localNow();
  if (tpl.target.kind === 'datetree' && (tpl.target.prompt || tpl.opts.timePrompt)) {
    const stamp = await askStamp('Date for tree entry', false);
    if (!stamp) return;
    const m = /(\d{4})-(\d\d)-(\d\d)(?: [^\d\]]+)?(?: (\d\d):(\d\d))?/.exec(stamp);
    when = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], m[4] ? +m[4] : when.getUTCHours(), m[5] ? +m[5] : when.getUTCMinutes()));
  }
  const b = currentBuffer();
  const hd = b ? enclosingHead() : null;
  const above = b ? b.text.split('\n')[kindAtCursor().line] ?? '' : '';
  const link = b?.name ? (hd ? `[[file:${b.name}::*${hd.title}][${hd.title}]]` : above.trim() ? `[[file:${b.name}::${above.trim()}]]` : `[[file:${b.name}]]`) : '';
  const sel = initial ?? (viewMode() === 'text' && editor.selectionStart !== editor.selectionEnd ? b.text.slice(...editRange(cur.proj, editor.selectionStart, editor.selectionEnd)) : '');
  const files = new Map(); // %[file] reads files of the app's own storage
  for (const m of tpl.template.matchAll(/%\[([^\]]*)\]/g)) {
    const name = storageName(b ?? { name: '' }, m[1]);
    try { files.set(m[1], name ? (await app.storage.read(name))?.text ?? null : null); } catch { files.set(m[1], null); }
  }
  const run = runningClock();
  const runHead = run ? analyze(run.buffer.text).heads.find((x) => x.line === run.headLine) : null;
  const clocked = runHead ? { title: runHead.title, link: `[[file:${run.buffer.name ?? ''}::*${runHead.title}][${runHead.title}]]` } : null;
  const e = await captureRun(tpl, () => expand(tpl.template, { answers, now: when, link, selection: sel, clipboard: killRing.get() ?? '', file: b?.name ?? '', clocked, lisp: tpl.lisp, files }));
  const where = tpl.target.path?.length ? `${tpl.target.file} › ${tpl.target.path.join(' › ')}` : targetName(tpl.target);
  // :clock-in starts when the capture does and stops any running clock; an aborted capture leaves that clock stopped
  const started = localNow();
  let interrupted = null;
  if (tpl.opts.clockIn) { const c = runningClock(); if (c) { interrupted = { id: c.buffer.id, headLine: c.headLine }; stopClock(c, started); } }
  const done = tpl.opts.immediate ? { text: e.text } : await askCapture(`Capture: ${tpl.description}`, where, e.text, e.caret);
  if (done === undefined) return;
  const captured = done.text;
  const filed = await fileCapture(tpl, tpl.opts.prepare ? (await captureRun(tpl, () => tpl.lisp.call(tpl.opts.prepare, captured))).text : captured, captured === e.text, when, live);
  lastCapture = { name: bufferName(session.state().buffers.find((x) => x.id === filed.id)), line: filed.line + (tpl.opts.before ?? 0) };
  if (tpl.opts.jump || done.jump) { if (filed.id !== shownId) { leaveHere(); session.select(filed.id); } placeOffset(lineOffset(session.state().buffers.find((x) => x.id === filed.id).text, filed.line + (tpl.opts.before ?? 0))); } // :jump-to-captured
  if (!tpl.opts.clockIn || filed.clockLine === null) return;
  const buf = session.state().buffers.find((x) => x.id === filed.id);
  const linesOf = (t) => t.split('\n').length;
  const after = clockCapture(buf.text, filed.clockLine, started, localNow(), tpl.opts.clockKeep, clockDrawer(buf.text, filed.clockLine), clockRemoveZero());
  session.apply(buf.id, { text: after.text });
  if (tpl.opts.clockKeep) clockAway.started(started);
  if (!tpl.opts.clockKeep && tpl.opts.clockResume && interrupted) {
    // the interrupted clock's heading may have moved down by what the capture added above it
    let at = interrupted.headLine;
    if (interrupted.id === filed.id) { if (filed.line <= at) at += filed.delta; if (filed.clockLine < at) at += linesOf(after.text) - linesOf(buf.text); }
    const target = session.state().buffers.find((x) => x.id === interrupted.id);
    const resumed = localNow();
    const r = clockIn(target.text, at, resumed, clockDrawer(target.text, at));
    session.apply(target.id, { text: r.text });
    clockAway.started(resumed);
  }
}

// ---- Refile and archive -------------------------------------------------------------------------

const DEFAULT_REFILE = '(setq org-refile-targets \'((nil :level . 1)))'; // what Emacs uses when org-refile-targets is nil
const refileCache = new RefileCache();
/** org-agenda-sorting-strategy from its setting (Lisp text), or null for Org's own order; text that is not a strategy is an error the agenda shows. */
const sortingStrategy = () => {
  const strategy = parseStrategy(setting('org-agenda-sorting-strategy') || '');
  const userFn = (setting('org-agenda-cmp-user-defined') ?? '').trim();
  if (strategy && userFn && userFn !== 'nil') strategy.user = userCompare(userFn, initResult.functions ?? '');
  if (strategy) strategy.late = { time: setting('org-sort-agenda-notime-is-late') !== 'nil', effort: setting('org-sort-agenda-noeffort-is-high') !== 'nil' };
  return strategy;
};
/** The priority range from the settings, in force for the agenda and for stepping a priority. */
function applyPriorityRange() {
  const code = (name) => { try { return parseCode(setting(name) || ''); } catch { return null; } };
  const own = filePriorities(currentBuffer()?.text ?? '')?.map((w) => parseCode(w)); // #+PRIORITIES: of the file wins
  configurePriority(own ? { highest: own[0], lowest: own[1], def: own[2] } : { highest: code('org-priority-highest'), lowest: code('org-priority-lowest'), def: code('org-priority-default') });
}
/** The agenda's time grid options from the settings. */
/** The Org modules turned on (org-modules). */
/** A whole-number habit setting, or its default. */
const habitInt = (name, def) => { const n = Number.parseInt(setting(name) ?? '', 10); return Number.isFinite(n) ? n : def; };
const glyphOf = (name, def) => { const t = (setting(name) ?? '').trim(); const m = /^\?(.)$/su.exec(t); return m ? m[1] : /^\d+$/.test(t) ? String.fromCodePoint(+t) : def; };
const modulesList = () => (setting('org-modules') ?? '').split(/\s+/).filter((x) => x && x !== 'nil');
function gridOptions() {
  let grid = null;
  try { grid = parseTimeGrid(setting('org-agenda-time-grid') || ''); } catch { grid = null; }
  const on = (name, def) => { const v = setting(name); return v === undefined || v === '' ? def : v !== 'nil'; };
  const pd = Number.parseInt(setting('org-habit-scheduled-past-days') ?? '', 10);
  const habits = modulesList().includes('org-habit') ? { show: on('org-habit-show-habits', true), onlyToday: on('org-habit-show-habits-only-for-today', true), allToday: on('org-habit-show-all-today', false), alwaysGreen: on('org-habit-show-done-always-green', false), column: habitInt('org-habit-graph-column', 40), preceding: habitInt('org-habit-preceding-days', 21), following: habitInt('org-habit-following-days', 7), todayGlyph: glyphOf('org-habit-today-glyph', '!'), doneGlyph: glyphOf('org-habit-completed-glyph', '*'), pastDays: Number.isFinite(pd) ? pd : null } : false;
  return { habits, grid: grid ?? DEFAULT_GRID, nowShown: setting('org-agenda-show-current-time-in-grid') !== 'nil', nowText: setting('org-agenda-current-time-string') || DEFAULT_NOW };
}
/** The agenda variables of core/agenda-rules.js as they are set now. */
const rulesNow = () => agendaRules((name) => setting(name));
const prefixText = () => settingsNow()['org-agenda-prefix-settings'] ?? '';
const DEFAULT_PREFIX = `(setq org-agenda-prefix-format\n      '((agenda . "${DEFAULT_FORMATS.agenda}")\n        (todo . "${DEFAULT_FORMATS.todo}")\n        (tags . "${DEFAULT_FORMATS.tags}")\n        (search . "${DEFAULT_FORMATS.search}")))\n(setq org-agenda-category-icon-alist nil)`;
const agendaTagsColumn = () => { const n = Number.parseInt(setting('org-agenda-tags-column') ?? '', 10); return Number.isFinite(n) ? n : null; };
const prefixOpts = () => { let p; try { p = parseAgendaSettings(prefixText() || DEFAULT_PREFIX); } catch { p = parseAgendaSettings(DEFAULT_PREFIX); } return { ...p, tagsColumn: agendaTagsColumn(), rules: rulesNow() }; };
const refileText = () => settingsNow()['org-refile-settings'] ?? '';
/** org-archive-mark-done: null (nil), true (t) or a keyword. org-archive-save-context-info: the names saved. */
const archiveMarkDone = () => { const v = setting('org-archive-mark-done'); return !v || v === 'nil' ? null : v === 't' ? true : v; };
const blankHeading = () => { const v = setting('org-blank-before-new-entry'); return v === 't' || v === 'nil' ? v : 'auto'; };
const respectContent = () => setting('org-insert-heading-respect-content') === 't';
const archiveReversed = () => setting('org-archive-reversed-order') === 't';
const archiveInheritedTags = () => setting('org-archive-subtree-add-inherited-tags') || 'infile';
const archiveContext = () => { const v = setting('org-archive-save-context-info'); return !v ? ARCHIVE_CONTEXT : v === 'nil' ? [] : v.split(/\s+/); };
const refileNew = () => setting('org-refile-allow-creating-parent-nodes') || 'nil';
const diaryOn = () => setting('org-agenda-include-diary') === 't';
const diaryFile = () => { const v = setting('diary-file') || ''; if (!v) return ''; const p = parseName(v); return formatName(p.provider, p.path); };
const dateStyle = () => ({ european: 'european', iso: 'iso' }[setting('calendar-date-style')] ?? 'american');
const HOLIDAY_KINDS = [['general', 'General'], ['christian', 'Christian'], ['hebrew', 'Hebrew'], ['islamic', 'Islamic'], ['bahai', 'Bahá’í'], ['chinese', 'Chinese'], ['solar', 'Solar']];
/** The words of the holiday setting: the kinds that are on, and `all-hebrew` and so on for the kinds whose full list is wanted. Unset is every kind and no full lists. */
const holidayWords = () => { const v = setting('calendar-holidays'); return v === undefined || v === '' ? HOLIDAY_KINDS.map((k) => k[0]) : v === 'nil' ? [] : v.split(/\s+/); };
const holidayKinds = () => holidayWords().filter((w) => !w.startsWith('all-'));
const holidayFull = () => holidayWords().filter((w) => w.startsWith('all-')).map((w) => w.slice(4));
/** The files org-contacts reads: the contacts files, or every agenda file when none is named (as org-contacts-files nil does). */
const contactNames = () => (contactFiles().length ? contactFiles() : agendaFileNames());
const contactFiles = () => (setting('org-contacts-files') || '').split(/\s+/).filter(Boolean).map((n) => { const p = parseName(n); return formatName(p.provider, p.path); });
const contactProperty = () => setting('org-contacts-birthday-property') || 'BIRTHDAY';
let contactTexts = []; // the text of the contacts files the last agenda or calendar read
const DEFAULT_BIRTHDAY = 'Birthday: %l (%Y)';
const contactOpts = () => (contactTexts.length ? { texts: contactTexts, property: contactProperty(), format: setting('org-contacts-birthday-format') || DEFAULT_BIRTHDAY } : null);
const holidaysInAgenda = () => setting('diary-show-holidays-flag') !== 'nil';
const localHolidays = () => setting('holiday-local-holidays') || '';
const holidayOpts = () => ({ which: holidayKinds(), localText: localHolidays(), all: holidayFull() });
let diaryText = null; // { name, text, style } of the diary the last agenda or calendar read
const timeGridOn = () => setting('org-agenda-use-time-grid') !== 'nil';
const archiveLocation = () => settingsNow()['org-archive-location'] || '%s_archive::';
const bufferName = (b) => b.name ?? b.title;

/** The text of a file that may be a refile or archive target: its open buffer, or the file opened. */
async function bufferFor(name) {
  let b = session.state().buffers.find((x) => x.name === name);
  if (!b) {
    const opened = await openFile(name);
    if (!opened.ok) return null;
    b = session.state().buffers.find((x) => x.id === opened.id);
  }
  return b;
}

/** C-c C-w (C-c M-w keeps the original): choose where the heading and its subtree go. */
let lastRefile = null;

/** Takes the buffer shown to the line of a heading, as visiting it does; the view stays as it is, and in the Document view the heading is scrolled into view. */
async function visitLine(name, line) {
  const here = currentBuffer();
  const from = hereNow();
  const x = bufferName(here) === name ? here : await bufferFor(name);
  if (!x) { failure(new Error(`${name} does not exist`)); return false; }
  leaveHere(from);
  session.select(x.id);
  const outline = viewMode() === 'outline';
  // as Emacs does when it goes to a refile target: the folds that hide it open
  const b = currentBuffer();
  const opened = reveal(analyze(b.text).foldables, b.folds, Math.max(0, line), { entry: true });
  if (JSON.stringify(opened) !== JSON.stringify(b.folds)) session.setFolds(b.id, opened);
  placeCursor(Math.max(0, line));
  // The Document view stays: its row for the heading is brought into view
  if (outline) {
    await new Promise((r) => setTimeout(r, 0));
    $('outline').querySelector(`.ol-head[data-line="${Math.max(0, line)}"]`)?.scrollIntoView({ block: 'center' });
  }
  return true;
}

/** C-c C-M-w: the subtree goes to the other end of the target than org-reverse-note-order says. */
let refileOther = false;
async function refileHere(copy0 = false, hd0 = enclosingHead()) {
  const a = arg;
  await loadAgendaFolders();
  // C-0 and C-u C-u C-u clear the cache; C-u C-u goes to where the last refile put its subtree; C-u only visits the target; 3 keeps the entry
  if (!copy0 && (a?.num === 0 || a?.list === 64)) { refileCache.clear(); message('Refile cache has been cleared'); return; }
  if (!copy0 && a?.list === 16) {
    if (!lastRefile) { message('Invalid bookmark org-refile-last-stored', true); return; }
    if (await visitLine(lastRefile.file, lastRefile.line)) message('This is the location of the last refile');
    return;
  }
  // C-u visits a target (prompt Goto); any other number but 0 and 3 does too, with the refile prompt
  const goto = !copy0 && (a?.list === 4 || (a?.num !== undefined && a.num !== 3));
  const copy = copy0 || a?.num === 3;
  let hd = hd0;
  if (!hd && !goto) { if (viewMode() === 'text' && !sheetFocus) message(`Before first headline at position ${cursorOffset() + 1} in buffer ${currentBuffer().title}`, true); else message(hd0 === null ? 'Tap a heading, then Refile' : 'Not at a heading'); return; }
  try {
    const settings = parseRefileSettings(refileText() || DEFAULT_REFILE);
    const keep = copy || settings.keep; // org-refile-keep: every refile leaves the entry where it was
    let b = currentBuffer();
    const cname = bufferName(b);
    const names = new Set([cname]);
    for (const t of settings.targets) for (const n of t.files === 'agenda' ? agendaFileNames() : t.files ?? []) names.add(n);
    const files = [];
    for (const n of names) { const x = n === cname ? b : await bufferFor(n); if (x) files.push({ name: n, text: x.text, id: x.id }); }
    const targets = refileCache.get(settings, cname, () => listTargets(files, settings, { current: cname, agenda: agendaFileNames() }));
    if (!targets.length) { message('No refile targets', true); return; }
    const rows = targets.map((x) => ({ label: x.label, meta: files.length > 1 ? x.file : null, value: x }));
    const name = hd ? linkText(hd.title) : '';
    const title = goto && a?.list === 4 ? 'Goto' : `${copy0 ? 'Copy' : copy ? 'Refile (and keep)' : 'Refile'} subtree "${name}" to`;
    let t = await chooseTyped(title, rows, goto || refileNew() === 'nil' ? [] : [{ group: 'New' }, { label: 'New heading under…', value: 'new' }], { free: !goto && refileNew() !== 'nil' });
    if (!t) return;
    if (goto) { await visitLine(t.file, t.line); return; }
    let child = null; // typed as Parent/New heading
    if (t.typed !== undefined) {
      const cut = t.typed.lastIndexOf('/');
      const parent = cut > 0 ? targets.find((x) => x.label === t.typed.slice(0, cut) && x.line >= 0) : null;
      if (!parent || t.typed.slice(cut + 1).trim() === '') { message('Invalid target location', true); return; }
      child = { parent, title: t.typed.slice(cut + 1) }; t = 'new';
    }
    if (t === 'new') {
      // org-refile-allow-creating-parent-nodes: the new heading is made first, at the end of the parent's subtree
      const parent = child?.parent ?? await chooseTyped('New heading under', rows.filter((x) => x.value.line >= 0));
      if (!parent) return;
      const title = child?.title ?? await askTitle('New heading', '', files.find((f) => f.name === parent.file).text);
      if (title === undefined || title.trim() === '') return;
      if (refileNew() === 'confirm' && !(await ask('New heading', `Create new node "${title.trim()}"?`, [{ label: 'No', value: false }, { label: 'Yes', value: true, primary: true }]))) return;
      const home = files.find((f) => f.name === parent.file);
      const made = withNotes(newChild(home.text, parent, title.trim()));
      session.apply(home.id, { text: made.text });
      t = { label: `${parent.label}/${title.trim()}`, file: parent.file, line: made.line, level: parent.level + 1 };
      if (home.id === b.id) { const grew = made.text.split('\n').length - home.text.split('\n').length; if (made.line <= hd.line) hd = { ...hd, line: hd.line + grew, end: hd.end + grew }; b = currentBuffer(); }
      home.text = made.text;
    }
    const same = t.file === cname;
    if (settings.cache && t !== 'new') checkTarget(t, (files.find((f) => f.name === t.file) ?? b).text);
    const other = same ? null : files.find((f) => f.name === t.file);
    const reverse = Boolean(settings.reverse) !== refileOther;
    const r = refile(b.text, hd.line, t, { otherText: other?.text ?? null, reverse, copy: keep, column: tagsColumn() });
    // org-log-refile: the moved heading gets a Refiled on line (and a note, when asked for); cancelling the note logs nothing
    const mode = logMode('org-log-refile');
    if (mode !== 'off') {
      const asked = mode === 'note' ? await askNote('', '', 'Insert note for refiling.') : undefined;
      if (!(mode === 'note' && asked === null)) {
        const into = other ? 'otherText' : 'text';
        r[into] = addLogEntry(r[into], r.placed, { heading: headingFor('refile'), note: typeof asked === 'string' ? asked : undefined, drawer: logDrawer(r[into], r.placed), bare: true, pastBlank: true });
      }
    }
    // a copy leaves the cursor on its text; after a move it is where the subtree was
    const size = r.text.split('\n').length - b.text.split('\n').length;
    if (keep) applyFollowing(b.id, r.text);
    else {
      session.apply(b.id, { text: r.text });
      if (viewMode() === 'text' && !sheetFocus && currentBuffer().id === b.id) {
        const moved = hd.end - hd.line;
        let inside = false; if (!reverse) for (let p = hd.parent; p; p = p.parent) inside ||= p.line === t.line;
        const above = same && (r.placed < hd.line || (r.placed === hd.line && !inside)); // the last entry of the target goes back to its own place
        placeOffset(lineOffset(r.text, above ? hd.line + moved + Math.max(0, size) : hd.line));
      }
    }
    if (other) session.apply(other.id, { text: r.otherText });
    lastRefile = { file: t.file, line: r.placed };
    message(refileMessage(t, t.file, copy0 ? 'copy' : copy ? 'keep' : null));
  } catch (e) { failure(e); }
}

/** C-c C-x C-a: the subtree goes to the archive location, with where it came from kept in properties. */
async function archiveHere(hd = enclosingHead()) {
  const a = arg;
  if (!hd) { message('Not at a heading'); return; }
  if (a?.list === 16) return; // C-u C-u archives nothing
  try {
    await attach.beforeArchive(hd.line);
    const b = currentBuffer();
    const cname = bufferName(b);
    const loc = archiveLocationOf(b.text, hd.line, archiveLocation());
    if (b.name === null && loc.slice(0, loc.indexOf('::')).includes('%s')) { message('No file associated to buffer', true); return; }
    const file = loc.slice(0, loc.indexOf('::')).replace('%s', cname);
    const ab = file && file !== cname ? await (async () => { const x = session.state().buffers.find((y) => y.name === file); if (x) return x; const o = await openFile(file); return o.ok ? session.state().buffers.find((y) => y.id === o.id) : null; })() : null;
    const category = fileCategory(b.text) ?? cname.replace(/^.*\//, '').replace(/\.[^.]*$/, '');
    // C-u: the finished entries below the heading, not the heading itself
    const r = await (a?.list === 4 ? archiveFinished : archiveSubtree)(b.text, hd.line, { confirm: async (prompt) => (await ask('Confirm', prompt, [{ label: 'No', value: false }, { label: 'Yes', value: true, primary: true }])) === true, fileName: cname, category, location: loc, now: localNow(), archiveText: ab?.text ?? null, column: tagsColumn(), markDone: archiveMarkDone(), contextInfo: archiveContext(), reverse: archiveReversed(), inheritTags: archiveInheritedTags() });
    session.apply(b.id, { text: r.text });
    if (r.archive) {
      if (ab) session.apply(ab.id, { text: r.archive.text });
      else { session.createFile(r.archive.file, r.archive.text); session.select(b.id); }
    }
    if (a?.list === 4) message(`${r.count} trees archived`);
    else if (r.message) message(r.message);
  } catch (e) { failure(e); }
}

/** Puts a text that a command took away on the kill ring, as C-w does. */
function killText(text) {
  killRing.kill(text);
  app.clipboard.write(text).catch(() => {});
}

function archiveSibling(hd = enclosingHead()) {
  if (!hd) { noHeadingBack(); return; }
  let done = null;
  const r = runEdit((t) => { done = archiveToSibling(t, hd.line, { now: localNow(), column: tagsColumn(), heading: setting('org-archive-sibling-heading') || 'Archive' }); return { text: done.text }; });
  if (!r) return;
  killText(done.killed);
  const b = currentBuffer();
  session.setFolds(b.id, { ...b.folds, [done.archive]: 'all' }); // the archive is closed, and the cursor where the entry was
  if (!sheetFocus && viewMode() === 'text') placeOffset(lineOffset(b.text, hd.line));
}

/** C-u C-c C-x a: asks for each subtree with no open TODO whether it gets the ARCHIVE tag: on a heading those right below it, elsewhere the first-level ones (Org manual, "Internal archiving"). */
async function archiveTagBelow() {
  const hd = enclosingHead();
  const own = hd && lineAt(cur.proj, focusPoint()) === hd.line ? hd : null;
  const a = analyze(currentBuffer().text);
  const open = new Set(a.todo.open);
  const lines = a.heads.filter((x) => (own ? x.parent?.line === own.line : x.level === 1) && !a.heads.some((y) => y.line >= x.line && y.line < x.end && open.has(y.todo))).map((x) => x.line);
  let count = 0;
  for (const line of lines) {
    const text = currentBuffer().text;
    placeOffset(lineOffset(text, line));
    const h = analyze(text).heads.find((x) => x.line === line);
    if (h.tags.includes('ARCHIVE') || (await ask('Confirm', `Set ARCHIVE tag on “${h.title}”? (no open TODO items)`, [{ label: 'No', value: false }, { label: 'Yes', value: true, primary: true }])) !== true) continue;
    archiveTag(cur.a.heads.find((x) => x.line === line));
    count++;
  }
  message(`${count} trees archived`);
}
function archiveTag(hd = enclosingHead()) {
  if (!hd) { beforeFirstHeadline(); return; }
  const on = !hd.tags.includes('ARCHIVE');
  const at = !sheetFocus && viewMode() === 'text' ? lineAt(cur.proj, focusPoint()) : null;
  const m = runEdit((t) => toggleArchiveTag(t, hd.line, tagsColumn()));
  if (!m) return;
  if (on && !openArchived()) { // an archived tree closes; the cursor stays on its heading
    const b = currentBuffer();
    session.setFolds(b.id, { ...Object.fromEntries(Object.entries(b.folds).filter(([k]) => Number(k) <= hd.line || Number(k) >= hd.end)), ...(hd.end > hd.line + 1 ? { [hd.line]: 'all' } : {}) });
    if (at !== null) { const s = lineOffset(b.text, hd.line); placeOffset(at === hd.line ? s : s + b.text.slice(s).split('\n', 1)[0].length); }
  }
  message(m.message);
}

// ---- The agenda ---------------------------------------------------------------------------------

const agendaState = { log: null, report: false, over: {}, diary: null, grid: null, row: null, scroll: 0, only: null, within: null, entryText: null, follow: false, peek: null, archives: null, kind: 'agenda', span: 'week', anchor: null, match: '', words: '', keyword: null, filter: noFilter(), marking: false, marked: new Set() };
const entryKey = (e) => `${e.file}:${e.line}`;
const weekOfDay = (d) => weekStart(d, rulesNow()); // org-agenda-start-on-weekday
/** The category Org gives a file: its name without the folder and the extension. */
const categoryOfName = (name) => parseName(name).path.replace(/^.*\//, '').replace(/\.[^.]*$/, '');

/** org-agenda-files: storage names, kept as the Lisp list that init.el would set. */
const rawAgendaNames = () => parseStringList(settingsNow()['org-agenda-files'] ?? '()');
/** A name ending in / is a folder: it stands for the .org files directly inside it (Emacs: names that match \`[^.].*\.org\', no subfolders). */
const isFolderName = (n) => n.endsWith('/');
const folderFiles = new Map();
const agendaFileNames = () => [...new Set(rawAgendaNames().flatMap((n) => (isFolderName(n) ? folderFiles.get(n) ?? [] : [n])))];
/** Lists each folder on the agenda files list; call before the files are read. */
async function loadAgendaFolders() {
  for (const n of rawAgendaNames().filter(isFolderName)) {
    try {
      const p = parseName(n);
      const all = await app.storage.entries(n, { shallow: true });
      folderFiles.set(n, all.filter((e) => !e.folder && /^[^.][^/]*\.org$/.test(parseName(e.name).path.slice(p.path.length))).map((e) => e.name).sort());
    } catch (e) { folderFiles.set(n, []); message(`Cannot list ${n} (${e.message})`, true); }
  }
}
const setAgendaFileNames = (names) => { if (fromInit('org-agenda-files')) { message('Agenda files are set by the init file; edit it there', true); return; } config.update({ settings: { 'org-agenda-files': formatStringList(names) } }); };

/** C-' and C-,: org-cycle-agenda-files. From an agenda file it visits the next one on the list; from any other buffer, or from the last one, the first. */
async function cycleAgendaFiles() {
  const files = agendaFileNames();
  if (files.length === 0) { message('No agenda files', true); return; }
  const here = currentBuffer().name;
  let rest = [...files];
  if (here !== null) for (let f = rest.shift(); f !== undefined && f !== here; f = rest.shift());
  await visitFile((rest.length ? rest : files)[0]);
}

/** Puts a file first on the list (Emacs: org-agenda-file-to-front). */
function addAgendaFile(name) {
  setAgendaFileNames([name, ...rawAgendaNames().filter((n) => n !== name)]);
}

/** The files the agenda covers: those on the list, taking the text of an open one from its tab. */
/** A file's saved copy at once; storage is asked afterward so the next read is current. */
function readSaved(name) {
  const r = app.storage.read(name, { cached: true });
  r.then(() => app.storage.read(name)).catch(() => {});
  return r;
}
/** The text of a file for the agenda: the open tab's, or the saved copy; null when it does not exist. */
async function agendaText(name) {
  const open = session.state().buffers.find((b) => b.name === name);
  if (open) return { id: open.id, text: open.text };
  const r = await readSaved(name);
  return r ? { id: null, text: r.text } : null;
}
/** The archive file of each file, as org-archive-location names it; none for a file that archives into itself. */
const archiveNamesOf = (names) => [...new Set(names.map((n) => { try { const f = parseArchiveLocation(archiveLocation(), n).file; return f && f !== n ? f : null; } catch { return null; } }).filter(Boolean))];
/** The files that org-map-entries in this Lisp can go through, read when it asks for them. Null when it calls no org-map-entries. */
async function lispFilesFor(code, { readOnly = false } = {}) {
  if (!mapsEntries(code)) return null;
  await loadAgendaFolders();
  return createLispFiles({ agenda: agendaFileNames(), read: async (name) => (await agendaText(name))?.text ?? null, archiveOf: (n) => archiveNamesOf([n])[0] ?? null, readOnly });
}
let lispTurn = Promise.resolve(); // one run at a time has the files
/** Runs Lisp that can go through other files with org-map-entries: `run` gets the files, for tryLisp, or null. The files it changed open as changed buffers, saved as any other; when it fails nothing changes. */
function runLisp(code, run, onChanged = (names) => message(`Changed, not saved: ${names.join(', ')}`)) {
  if (!mapsEntries(code)) return run(null);
  const turn = lispTurn.then(async () => {
    const files = await lispFilesFor(code);
    const r = await run(files);
    const changes = files.changes();
    const open = [];
    const front = session.state().current;
    const back = () => { if (session.state().current !== front && session.state().buffers.some((b) => b.id === front)) session.select(front); }; // opening a file shows it; the buffer in use stays in front, as in Emacs
    try { for (const c of changes) {
      const b = await bufferFor(c.name);
      if (!b) throw new Error(`${c.name} does not exist`);
      if (b.readOnly) throw new Error(`${c.name} is read-only`);
      if (b.text !== c.before) throw new Error(`${c.name} changed while the Lisp ran; run it again`);
      open.push(b.id);
    } } finally { back(); }
    changes.forEach((c, i) => session.apply(open[i], { text: c.text })); // all of them or none
    return { r, changed: changes.map((c) => c.name) };
  });
  lispTurn = turn.catch(() => {});
  return turn.then(({ r, changed }) => { if (changed.length) onChanged(changed); return r; });
}
const initLisp = () => `${initResult.functions ?? ''}\n${initResult.exports ?? ''}\n${initResult.alerts ?? ''}`;
/** Runs the functions of a hook of the init file. */
const alertHook = (name, label) => { Promise.resolve(runLisp(initLisp(), (files) => tryLisp(files, [alertsNow()], () => alertsNow().hook(name, label)))).catch(failure); };
/** org-agenda-text-search-extra-files: the files a search reads besides the agenda files; the word agenda-archives stands for their archive files. */
const searchExtraWords = () => (setting('org-agenda-text-search-extra-files') || '').split(/\s+/).filter(Boolean);
async function searchExtraSources(files) {
  const names = searchExtraWords().flatMap((w) => (w === 'agenda-archives' ? archiveNamesOf(files.map((f) => f.name)) : [(() => { const p = parseName(w); return formatName(p.provider, p.path); })()]));
  return alsoRead(names, files);
}
/** The files of these names that are not among `files`. */
async function alsoRead(names, files) {
  const have = new Set(files.map((f) => f.name));
  const out = [];
  for (const name of new Set(names)) {
    if (have.has(name)) continue;
    const t = await agendaText(name).catch((e) => { throw new Error(`Cannot read ${name} (${e.message})`); });
    if (!t) throw new Error(`Non-existent agenda file ${name}`);
    out.push({ id: t.id, name, category: categoryOfName(name), text: t.text });
  }
  return out;
}
/** A file on the agenda files list that does not exist: Emacs asks to remove it from the list or to abort the agenda. */
async function missingAgendaFile(name) {
  const choice = await ask('Agenda files', `Non-existent agenda file ${name}.  [R]emove from list or [A]bort?`, [{ label: 'Abort', value: 'a' }, { label: 'Remove from list', value: 'r', primary: true }]);
  if (choice !== 'r') throw Object.assign(new Error('Abort'), { abort: true });
  setAgendaFileNames(rawAgendaNames().filter((n) => n !== name));
  message(`Removed from Org Agenda list: ${name}`);
}
async function agendaSources(withArchives = false, prompt = false) {
  await loadAgendaFolders();
  const files = [];
  const unread = [];
  for (const name of agendaFileNames()) {
    const open = session.state().buffers.find((b) => b.name === name);
    if (open) { files.push({ id: open.id, name, category: categoryOfName(name), text: open.text }); continue; }
    try {
      const r = await readSaved(name);
      if (r) files.push({ id: null, name, category: categoryOfName(name), text: r.text });
      else if (prompt) await missingAgendaFile(name);
      else unread.push(`${name} (not found)`);
    } catch (e) { if (e.abort) throw e; unread.push(`${name} (${e.message})`); }
  }
  if (unread.length) message(`Cannot read ${unread.join(', ')}`, true);
  if (withArchives) {
    // org-agenda-archives-mode t: the archive file of each agenda file, when there is one
    for (const name of archiveNamesOf(files.map((f) => f.name))) {
      if (files.some((f) => f.name === name)) continue;
      try { const t = await agendaText(name); if (t) files.push({ id: t.id, name, category: categoryOfName(name), text: t.text }); } catch { /* an archive file that cannot be read is left out */ }
    }
  }
  return files;
}
/** The diary file's text when the agenda includes the diary: { name, text, style }, or null. */
async function diaryData(wanted = diaryOn()) {
  contactTexts = [];
  for (const name of contactNames()) {
    const open = session.state().buffers.find((b) => b.name === name);
    try {
      const r = open ? { text: open.text } : await readSaved(name);
      if (r) contactTexts.push(r.text); else message(`Cannot read ${name} (not found)`, true);
    } catch (e) { message(`Cannot read ${name} (${e.message})`, true); }
  }
  diaryText = null;
  if (!wanted || !diaryFile()) return null;
  const open = session.state().buffers.find((b) => b.name === diaryFile());
  try {
    const r = open ? { text: open.text } : await readSaved(diaryFile());
    if (!r) { message(`Cannot read ${diaryFile()} (not found)`, true); return null; }
    diaryText = { name: diaryFile(), text: r.text, style: dateStyle() };
  } catch (e) { message(`Cannot read ${diaryFile()} (${e.message})`, true); }
  return diaryText;
}
const SPANS = [['day', 'Day'], ['week', 'Week'], ['fortnight', '2 weeks'], ['month', 'Month'], ['year', 'Year']];
const weekly = (span) => span === 'week' || span === 'fortnight';

/** Moves the agenda's start by one span, forward or back. */
/** The agenda goes to the span that holds today (Emacs: .). */
/** `place` holds the span and the first day: the agenda's own, or those of a block. */
function agendaToday(place = agendaState) {
  const t = todayDate();
  place.anchor = place.span === 'month' ? new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth(), 1)) : t;
}

function agendaMove(dir, place = agendaState) {
  const a = place.anchor;
  const sp = place.span;
  place.anchor = sp === 'day' || typeof sp === 'number' ? new Date(a.getTime() + dir * (typeof sp === 'number' ? sp : 1) * 86400000)
    : sp === 'month' ? new Date(Date.UTC(a.getUTCFullYear(), a.getUTCMonth() + dir, 1))
    : sp === 'year' ? new Date(Date.UTC(a.getUTCFullYear() + dir, 0, 1)) : new Date(a.getTime() + dir * (sp === 'fortnight' ? 14 : 7) * 86400000);
}

/**
 * The views that are kept (org-agenda-sticky), by their key: { key, st, view, scope, shown, files, diary, limited, built }. `st` is the agenda's state in that view and
 * `built` the time it was made. As in Emacs a view is made once, and shows as it was until it is refreshed or closed (conformance 0.1.268 sticky).
 */
const keptViews = new Map();
/** The view on the screen, and the keys of the ones it was opened from: q goes back through them. */
let frontView = null;
let viewTrail = [];
let menuTrail = null; // while the agenda menu is open over a view: the trail a view opened from it gets
let stickyHere = null; // turned on or off by hand when the init file has the setting: until the app starts again, as in Emacs
const sticky = () => stickyHere ?? !!rulesNow()['org-agenda-sticky'];
/** What tells one view from another: its key in the agenda menu, and what a search looks for. */
const viewKey = (st) => (st.kind === 'blocks' ? (st.command.key ? `c:${st.command.key}` : st.key ?? 'a') : { agenda: 'a', todo: `t:${st.keyword ?? ''}`, tags: `${st.todoOnly ? 'M' : 'm'}:${st.match}`, search: `${st.todoOnly ? 'S' : 's'}:${st.words}`, stuck: '#' }[st.kind]);
/** The name of a kept view in the Open views list. */
const viewName = (v) => (v.st.kind === 'blocks' ? v.st.command.description || v.st.command.key : { agenda: v.view.title.replace(/:\s*$/, ''), todo: v.st.keyword ? `TODO list: ${v.st.keyword}` : 'TODO list', tags: `Tags: ${v.st.match}`, search: `Search: ${v.st.words}`, stuck: 'Stuck projects' }[v.st.kind]);
/** The agenda's state as a kept view holds it: all but the limit, which is for every view made from now on. */
const viewState = () => { const { only, within, once, ...st } = agendaState; return { ...st, marked: new Set(st.marked) }; };
/** A view that is not open yet starts as the settings say. */
function freshView() {
  Object.assign(agendaState, { filter: noFilter(), marking: false, marked: new Set(), row: null, scroll: 0, peek: null, over: {}, diary: null, grid: null, archives: null, keyword: null, todoOnly: false, key: null });
  agendaStart();
}
/** Keeps views open from now on, or no longer; the ones that were kept are closed, and the view on the screen stays. */
function toggleSticky() {
  const on = !sticky();
  if (fromInit('org-agenda-sticky')) stickyHere = on; else config.update({ settings: { 'org-agenda-sticky': on ? 't' : 'nil' } });
  keptViews.clear(); viewTrail = [];
  if (menuTrail) menuTrail = [];
  if (on && frontView) keptViews.set(frontView.key, frontView);
  message(`Sticky agenda ${on ? 'enabled' : 'disabled'}`);
}
/** Opens a view from outside the agenda: the kept one of that key, or a new one. */
async function openView(want, again = true) {
  viewTrail = menuTrail ?? [];
  menuTrail = null;
  if (sticky()) {
    const key = viewKey({ ...agendaState, ...want });
    viewTrail = viewTrail.filter((k) => k !== key);
    if (again && keptViews.has(key)) {
      if (agendaState.once) liftLimit(); // a kept view stays as it was made, whatever the limit of this command
      agendaState.key = key;
      message('Sticky Agenda buffer, use ‘r’ to refresh');
      await agendaScreen();
      return;
    }
    keptViews.delete(key);
    freshView();
  }
  Object.assign(agendaState, want);
  await agendaScreen(null, { made: true });
}
/** The entries of a kept view in step with the files as they are now. False when an entry is gone, so that the view has to be made again. */
async function followKept(v) {
  const entries = v.view.days ? v.view.days.flatMap((d) => d.entries) : v.view.entries;
  for (const [i, f] of v.shown.entries()) {
    const now = await agendaText(f.name).catch(() => null);
    if (!now) return false;
    const mine = entries.filter((e) => e.file === i);
    const marked = mine.filter((e) => agendaState.marked.has(entryKey(e)));
    const peeked = mine.find((e) => entryKey(e) === agendaState.peek);
    marked.forEach((e) => agendaState.marked.delete(entryKey(e)));
    if (!followFile(mine, f.text, now.text)) return false;
    marked.forEach((e) => agendaState.marked.add(entryKey(e)));
    if (peeked) agendaState.peek = entryKey(peeked);
    f.text = now.text; f.id = now.id;
  }
  return true;
}
/** Puts a kept view's state in place; gives the view when it can show as it was, or null when it has to be made again. */
async function takeKept(key) {
  const v = keptViews.get(key);
  Object.assign(agendaState, v.st, { key, marked: new Set(v.st.marked) });
  if (await followKept(v)) return v;
  agendaState.marked.clear(); agendaState.peek = null;
  return null;
}
/** Views, Open views: what to do, BACK for Views, or undefined when it is closed. */
async function openViewsGroup() {
  for (;;) {
    const views = [...keptViews.values()];
    const what = await choose('Open views', [{ label: 'Keep views open', meta: yesNo(sticky()), value: 'sticky' }, ...(views.length ? [{ group: 'Tap one to show it' }] : []),
      ...views.map((v) => ({ label: viewName(v), meta: `${v.built}${v === frontView ? ' ✓' : ''}`, value: { open: v.key } }))], { cancel: false, buttons: [{ label: '‹ Views', value: BACK }, { label: 'Close', value: { closeView: true } }, { label: 'Refresh', value: { again: true } }] });
    if (what !== 'sticky') return what;
    toggleSticky();
  }
}

/** Opens the agenda at a view; the tags and search views ask first. */
async function openAgenda(kind, { todoOnly = false, keyword = null, match = null } = {}) {
  const again = arg === null; // with an argument the view is made again
  try { startLimit(); } catch (e) { failure(e); return; }
  const want = { kind, todoOnly, keyword };
  if (match !== null) want.match = match;
  else if (kind === 'tags' || kind === 'search') {
    const text = await askViewText(kind);
    if (text === undefined || text === '') return;
    if (kind === 'tags') want.match = text; else want.words = text;
  }
  await openView(want, again);
}

/**
 * Listeners for a mostly sideways swipe: left asks for 1 (later), right for -1 (earlier). Returns the properties to put on the element.
 * A finger is read from touch events, not pointer events: iOS Safari cancels a pointer as soon as the panel starts to scroll, which a few pixels of
 * vertical drift do on a panel taller than the screen (the Calendar), and the swipe is lost; touch events go on to the end of the gesture.
 * A mouse or a pen still uses pointer events.
 */
function sidewaysSwipe(onSwipe, skip = () => false) { // `skip(element)`: a swipe that starts there is not one
  let from = null;
  const end = (x, y) => {
    if (!from) return;
    const dx = x - from.x;
    const dy = y - from.y;
    from = null;
    if (Math.abs(dx) >= 60 && Math.abs(dx) > 1.5 * Math.abs(dy)) onSwipe(dx < 0 ? 1 : -1);
  };
  return {
    onpointerdown: (e) => { if (e.pointerType !== 'touch') from = skip(e.target) ? null : { x: e.clientX, y: e.clientY }; },
    onpointercancel: (e) => { if (e.pointerType !== 'touch') from = null; },
    onpointerup: (e) => { if (e.pointerType !== 'touch') end(e.clientX, e.clientY); },
    ontouchstart: (e) => { from = e.touches.length === 1 && !skip(e.target) ? { x: e.touches[0].clientX, y: e.touches[0].clientY } : null; },
    // A mostly sideways drag is the swipe, so the page must not pan with the finger (iOS pans the whole screen otherwise): cancel it once it is clearly sideways.
    ontouchmove: (e) => {
      if (!from || e.touches.length !== 1) return;
      const dx = e.touches[0].clientX - from.x;
      const dy = e.touches[0].clientY - from.y;
      if (Math.abs(dx) > 8 && Math.abs(dx) > 1.5 * Math.abs(dy) && e.cancelable) e.preventDefault();
    },
    ontouchend: (e) => { const t = e.changedTouches[0]; end(t.clientX, t.clientY); },
    ontouchcancel: () => { from = null; },
  };
}

/** A file name as the tabs show it: without the storage prefix and folders. */
const shortName = (name) => name.replace(/^[a-z]+:/, '').replace(/^.*\//, '');

/** The files a restricted agenda covers: just the file picked in Views (any open file, even one off the agenda files list), else all of them. */
function restricted(st, files) {
  const scope = scopeOf(st, files);
  for (const f of files) delete f.within;
  if (st.only && st.within) {
    const range = st.within.range ?? limitRange(scope[0].text, st.within);
    if (range) scope[0].within = range; else { liftLimit(); message('The heading the agenda was limited to is gone; it covers all agenda files again', true); return files; }
  }
  return scope;
}
const liftLimit = () => { agendaState.only = null; agendaState.within = null; agendaState.once = false; };
/** The part of the files the agenda is limited to, as its button names it. */
const limitName = (st) => (st.within ? st.within.title : shortName(st.only));
/** C-c C-x <: the agenda covers only the subtree at the cursor, or with an argument only this file, until C-c C-x >. */
function limitAgenda() {
  const b = currentBuffer();
  if (!b?.name) { message('Save the buffer to a file first', true); return; }
  const whole = arg !== null;
  const head = whole ? null : enclosingHead();
  if (!whole && !head) { message('Before the first heading', true); return; }
  const title = head && analyze(b.text).heads.find((x) => x.line === head.line).title;
  if (agendaState.only === b.name && !agendaState.once && (agendaState.within?.line ?? null) === (head?.line ?? null)) { liftLimit(); message('The agenda covers all agenda files again'); return; } // the same place again (conformance 0.1.261)
  agendaState.only = b.name; agendaState.once = false;
  agendaState.within = head ? { line: head.line, title } : null;
  message(`The agenda is limited to ${limitName(agendaState)}`);
}
function scopeOf(st, files) {
  if (!st.only) return files;
  const known = files.find((f) => f.name === st.only);
  if (known) return [known];
  const open = session.state().buffers.find((b) => b.name === st.only);
  return open ? [{ id: open.id, name: open.name, category: categoryOfName(open.name), text: open.text }] : files;
}

/** Log entries on a phone row: the time spent or the new state goes before the heading, so the label column stays as narrow as the others. */
const LOGGED = new Set(['closed', 'clock', 'state']);
const loggedPart = (e) => (LOGGED.has(e.kind) ? /^(Clocked:|State:) +(\(.*\))$/.exec(e.label) : null);
const slimLabel = (e) => { const m = loggedPart(e); return m ? { ...e, label: m[1] } : e; };

/** What every view takes from the settings: the rules, today, and whether archived trees show. */
const ruled = (st) => { const rules = { ...rulesNow(), ...st.over }; return { rules, today: todayDate(), archived: st.archives !== null || !rules['org-agenda-skip-archived-trees'] }; };

/** Log mode's choices: what is closed and clocked, state changes too, or only the log. */
const LOG_VALUES = { off: null, on: true, all: ['closed', 'clock', 'state'], only: 'only' };
const LOG_CHOICES = [['off', 'Off'], ['on', 'On'], ['all', 'On, with state changes'], ['only', 'Log only']];
const logLabel = (v) => (v === null ? 'Off' : v === 'only' ? 'Log only' : v === 'clockcheck' ? 'Clocks only' : Array.isArray(v) && v.includes('state') ? 'On, with state changes' : 'On');

/** What a file's archives, the clock report, the entry text, Follow and log mode are, with the changes of `set` over the agenda's own. */
const ARCHIVE_CHOICES = [['none', 'None'], ['trees', 'Archived trees'], ['all', 'Trees and archive files']];
const shownNames = (now) => [now.archives && 'Archives', now.report && 'Clock report', now.entryText !== null && 'Entry text', now.follow && 'Follow', now.log !== null && 'Log mode'].filter(Boolean);
/** The limits of org-agenda-max-* in force, as the Limit row shows them. */
const limitText = (rules) => [['entries', 'entries'], ['todos', 'TODO entries'], ['tags', 'tagged'], ['effort', 'min effort']].filter(([n]) => rules[`org-agenda-max-${n}`] !== null)
  .map(([n, word]) => { const v = rules[`org-agenda-max-${n}`]; return typeof v === 'number' ? `${Math.abs(v)} ${word}` : `By view: ${word}`; }).join(', ');

/**
 * The Views sheet over the agenda. Gives what to change, or undefined for nothing: `set` holds agenda settings, and one of kind (with match or words),
 * append, only, within or lift says what else. `entry` is the highlighted one, `files` the files it is in; `write` asks for a file and writes the view to it, and gives BACK to come back here.
 */
async function pickView(entry, files, write) {
  const here = session.state().buffers.find((b) => b.id === session.state().current)?.name ?? null;
  const set = {};
  const now = () => ({ ...agendaState, ...(agendaState.kind === 'blocks' ? { log: agendaState.custom.log, report: agendaState.custom.report ?? false } : {}), ...set });
  const done = (more = {}) => (Object.keys(set).length ? { ...more, set } : Object.keys(more).length ? more : undefined);
  for (;;) {
    const on = shownNames(now());
    const limits = [agendaState.only ? limitName(agendaState) : '', limitText({ ...rulesNow(), ...now().over })].filter(Boolean);
    const kind = await choose('Views', [{ label: 'Agenda', value: 'agenda' }, { label: 'TODO list', value: 'todo' }, { label: 'Tags', value: 'tags' }, { label: 'Search', value: 'search' }, { label: 'Stuck projects', value: 'stuck' },
      { label: 'Add a view below', meta: '›', value: 'append' }, { label: 'Show', meta: `${on.length > 2 ? `${on.length} on` : on.join(', ') || 'Nothing more'} ›`, value: 'show' }, { label: 'Limit', meta: `${limits.length > 1 ? `${limits.length} on` : limits[0] ?? 'None'} ›`, value: 'limit' }, { label: 'Open views', meta: `${sticky() ? keptViews.size : 'Off'} ›`, value: 'views' }], { back: '‹ Agenda', beside: [{ label: 'Write to file', value: 'write' }] });
    if (!kind || kind === BACK) return done();
    if (kind === 'write') {
      if (Object.keys(set).length) { writeNext = true; return done(); } // the view is drawn with what was changed here, and then written
      if ((await write()) === BACK) continue;
      return done();
    }
    if (kind === 'views') { const what = await openViewsGroup(); if (what === BACK) continue; return done(what); }
    if (kind === 'append') { const next = await pickBlock(); if (next) return done({ append: next }); continue; }
    if (kind === 'show') { if (!(await showGroup(set, now))) return done(); continue; }
    if (kind === 'limit') { const got = await limitGroup(set, now, here, entry, files); if (got === BACK) continue; return done(got); }
    if (kind !== 'tags' && kind !== 'search') return done({ kind });
    const text = await askViewText(kind);
    if (text === undefined || text === '') return done();
    return done(kind === 'tags' ? { kind, match: text } : { kind, words: text });
  }
}
/** Views, Show: each change goes into `set`, and the group stays open. True when Views comes next. */
async function showGroup(set, now) {
  for (;;) {
    const st = now();
    const what = await choose('Show', [{ label: 'Archived entries', meta: ARCHIVE_CHOICES.find(([v]) => v === (st.archives ?? 'none'))[1], value: 'archives' }, { label: 'Clock report', meta: yesNo(st.report), value: 'report' },
      { label: 'Entry text', meta: yesNo(st.entryText !== null), value: 'entryText' }, { label: 'Follow', meta: yesNo(st.follow), value: 'follow' }, { label: 'Log mode', meta: logLabel(st.log), value: 'log' }], { back: '‹ Views' });
    if (what === BACK) return true;
    if (!what) return false;
    if (what === 'report' || what === 'follow') set[what] = !st[what];
    else if (what === 'entryText') set.entryText = st.entryText === null ? rulesNow()['org-agenda-entry-text-maxlines'] : null;
    else {
      const [title, list, current] = what === 'archives' ? ['Archived entries', ARCHIVE_CHOICES, ARCHIVE_CHOICES.find(([v]) => v === (st.archives ?? 'none'))[1]] : ['Log mode', LOG_CHOICES, logLabel(st.log)];
      const pick = await choose(title, list.map(([value, label]) => ({ value, label, meta: label === current ? '✓' : '' })), { back: '‹ Show' });
      if (!pick) return false;
      if (pick !== BACK) set[what] = what === 'log' ? LOG_VALUES[pick] : pick === 'none' ? null : pick;
    }
  }
}
/** Views, Limit: the files, the subtree and how many entries. Gives what to limit to, BACK for Views, or {} when it is closed. */
async function limitGroup(set, now, here, entry, files) {
  for (;;) {
    const mine = here && !here.startsWith('*');
    const what = await choose('Limit', [agendaState.only ? { label: 'All agenda files', value: 'lift' } : null, { label: 'Only this file', meta: mine ? shortName(here) : '', value: 'only', disabled: !mine },
      { label: 'Only the highlighted subtree', value: 'within', disabled: !(entry?.file >= 0) }, { label: 'Show at most', meta: limitText({ ...rulesNow(), ...now().over }) || 'No limit', value: 'most' }].filter(Boolean), { back: '‹ Views' });
    if (what === BACK) return BACK;
    if (!what) return {};
    if (what === 'lift') return { lift: true };
    if (what === 'only') return { only: here };
    if (what === 'within') return { within: entry };
    const over = await askLimit(now().over);
    if (over) set.over = over;
  }
}
/** Asks which limit to set and to what: the changed settings, or undefined. */
async function askLimit(over) {
  const what = await choose('Show at most', [['e', 'entries', 'Entries'], ['t', 'todos', 'TODO entries'], ['T', 'tags', 'Tagged entries'], ['E', 'effort', 'Minutes of effort']].map(([key, value, label]) => ({ key, value, label, meta: key })));
  if (!what) return undefined;
  const typed = await askText({ prompt: what === 'effort' ? 'How many minutes:' : 'How many:', title: 'Show at most', ok: 'Show', inputMode: 'numeric', help: 'Empty removes the limit.' });
  if (typed === undefined || typed === null) return undefined;
  if (typed.trim() && !/^\d+$/.test(typed.trim())) { message('Expected a number', true); return undefined; }
  return { ...over, [`org-agenda-max-${what}`]: typed.trim() ? Number(typed) : null };
}
/** Limits the agenda to the subtree of an entry. */
function limitToEntry(st, files, e) {
  st.only = files[e.file].name;
  st.within = { line: e.line, title: analyze(files[e.file].text).heads.find((x) => x.line === e.line)?.title };
  message(`The agenda is limited to ${limitName(st)}`);
}
/** Puts a view under the one in use: both become the blocks of one agenda. */
function appendBlock(st, next) {
  st.command = { key: '', description: 'Block agenda', settings: st.kind === 'blocks' ? st.command.settings : new Map(), blocks: [...(st.kind === 'blocks' ? st.command.blocks : [blockNow(st)]), next] };
  if (st.kind !== 'blocks') { st.custom = newCustom(); st.custom.log = st.log; }
  st.kind = 'blocks';
}
/**
 * What the keys changed in a view of blocks: `at` is the block the cursor is in while no entry is highlighted, `places` where an agenda block was moved to
 * ({ span, anchor } by its number), and the modes that count for every agenda block (null: as the settings say).
 */
const newCustom = () => ({ at: 0, places: new Map(), log: rulesNow()['org-agenda-start-with-log-mode'], logged: false, report: null, grid: null, diary: null });
/** What the entries of a block are called in messages. */
const BLOCK_KINDS = { agenda: 'agenda', todo: 'todo', alltodo: 'todo', search: 'search' };
/** The view in use as a block of a custom command. */
const blockNow = (st) => ({
  type: { agenda: 'agenda', todo: st.keyword ? 'todo' : 'alltodo', tags: 'tags', search: 'search', stuck: 'stuck' }[st.kind],
  arg: { todo: st.keyword ?? '', tags: st.match, search: st.words }[st.kind] ?? '',
  settings: new Map(st.kind === 'agenda' ? [['org-agenda-span', typeof st.span === 'number' ? st.span : { sym: st.span }], ['org-agenda-start-day', isoOf(st.anchor)], ['org-agenda-start-with-clockreport-mode', st.report || null]] : []),
});
/** A in the agenda: the view to add below, as a block. */
async function pickBlock() {
  const type = await choose('Add a view below', [['a', 'agenda', 'Agenda'], ['t', 'alltodo', 'TODO list'], ['m', 'tags', 'Tags'], ['s', 'search', 'Search'], ['#', 'stuck', 'Stuck projects']].map(([key, value, label]) => ({ key, value, label, meta: key })));
  if (!type) return undefined;
  const arg = type === 'tags' || type === 'search' ? await askViewText(type) : '';
  return arg === undefined || arg === null || (arg === '' && ['tags', 'search'].includes(type)) ? undefined : { type, arg, settings: new Map() };
}
const askViewText = (kind, value = '') => askText({ value, prompt: kind === 'tags' ? 'Match:' : 'Search words:', title: kind === 'tags' ? 'Show headings by tag' : 'Search headings', help: kind === 'tags' ? 'Tags such as work+urgent or work|home, then / and TODO keywords.' : 'Words that must all appear in a heading and its text.', ok: 'Show' });

/** The agenda over the agenda files: a full screen of rows for the dates, the TODO list, tags or a search. Tapping a row goes to that heading. */
const fileNameOf = (name) => { const p = parseName(name); return formatName(p.provider, p.path); };
/** The files that only the org-agenda-files of a command's blocks name. */
const blockSources = (command, scope) => alsoRead(filesNamed(command).map(fileNameOf), scope);

/** The blocks of the custom agenda command in use, drawn as one view whose entries are those of every block. */
function blocksView(scope, st, extra = [], diary = null) {
  const day = todayDate();
  const sep = settingsNow()['org-agenda-block-separator'];
  const c = st.custom;
  const out = runAgendaCommand(st.command, {
    places: c.places, modes: { grid: c.grid, report: c.report, log: c.logged },
    files: scope, extra, restricted: !!st.only, nameOf: fileNameOf, today: day, now: localClock(), stuck: stuckSpec(), log: c.log,
    agendaOpts: { ...ruled(st), log: logSpec(c.log, rulesNow()), sorting: sortingStrategy(), span: st.span, today: day, now: localClock(), timeGrid: timeGridOn(), ...gridOptions(), filter: withPresets(st.filter, st.command), prefix: prefixOpts(), diary: c.diary === false ? null : diary, holidays: (c.diary ?? true) && holidaysInAgenda() ? holidayOpts() : null, contacts: contactOpts() },
    compact: settingsNow()['org-agenda-compact-blocks'] === 't',
    separator: sep === undefined ? undefined : readValue(sep),
  });
  const entries = out.blocks.flatMap((b) => (b.view.days ? b.view.days.flatMap((d) => d.entries) : b.view.entries));
  return { title: st.command.description, entries, blocks: out.blocks, text: out.text };
}

/** org-stuck-projects from the init file (undefined: Emacs's default). */
const stuckSpec = () => (settingsNow()['org-stuck-projects'] ? readForms(settingsNow()['org-stuck-projects'])[0] : undefined);

/** Asks which custom agenda command to run, by its key, and opens it. */
async function customAgenda() {
  let own;
  try { own = customCommands(); } catch (e) { failure(e); return; }
  const taken = new Set(own.map((c) => c.key));
  for (;;) {
  const pick = await choose('Agenda', [
    ...AGENDA_MENU.filter(([key]) => !taken.has(key)).map(([key, label, command]) => ({ key, label, meta: key, value: { command } })),
    ...(taken.has('*') ? [] : [{ key: '*', label: 'Keep views open', meta: `${yesNo(sticky())}  *`, value: { sticky: true } }]),
    ...(own.length ? [{ group: 'Your commands' }] : []),
    ...own.map((c) => ({ key: c.key, label: c.description || c.key, meta: c.key, value: { own: c } })),
    { group: 'Limit the next view' }, { key: '<', label: ['To this file', 'To this subtree or region', 'To nothing'][nextLimit], meta: '<', value: { limit: (nextLimit + 1) % 3 } },
    ...(agendaState.only ? [{ key: '>', label: `End the limit to ${limitName(agendaState)}`, meta: '>', value: { lift: true } }] : [])]);
  if (!pick) { nextLimit = 0; return; }
  if (pick.limit !== undefined) { nextLimit = pick.limit; continue; }
  if (pick.lift) { liftLimit(); continue; }
  if (pick.sticky) { toggleSticky(); continue; }
  if (pick.own) await runCustomAgenda(pick.own); else await COMMANDS[pick.command]();
  return true;
  }
}
/** < in the agenda menu: 1 limits the next agenda command to the file in front, 2 to its region or the subtree at the cursor. The limit ends with that command. */
let nextLimit = 0;
/** Before an agenda command starts: the limit its key asked for, or the end of the one that the command before had. */
function startLimit() {
  const n = nextLimit;
  nextLimit = 0;
  if (!n) { if (agendaState.once) liftLimit(); return; }
  const b = currentBuffer();
  if (!b?.name) throw new Error('Save the buffer to a file first');
  liftLimit();
  if (n === 2) {
    const region = viewMode() === 'text' && editor.selectionStart !== editor.selectionEnd ? [editor.selectionStart, editor.selectionEnd].map((p, i) => { const at = toFull(cur.proj, p); return b.text.slice(0, i && b.text[at - 1] === '\n' ? at - 1 : at).split('\n').length - 1; }) : null; // a line the region only reaches the start of is not in it
    const head = region ? null : enclosingHead();
    if (!region && !head) throw new Error('Before the first heading');
    agendaState.within = region ? { title: 'Region', range: { from: region[0], to: region[1] + 1 } } : { line: head.line, title: analyze(b.text).heads.find((x) => x.line === head.line).title };
  }
  agendaState.only = b.name;
  agendaState.once = true;
}
/** The views of the agenda menu (M-x org-agenda), in Emacs's order: [key, label, command]. */
const AGENDA_MENU = [['a', 'Week or day', 'agenda'], ['t', 'TODO list', 'agenda-todo'], ['T', 'TODO list, one keyword', 'agenda-todo-keyword'], ['m', 'Match tags', 'agenda-tags'], ['M', 'Match tags, TODO only', 'agenda-tags-todo'],
  ['s', 'Search', 'agenda-search'], ['S', 'Search, TODO only', 'agenda-search-todo'], ['/', 'Lines matching a regexp', 'agenda-occur'], ['?', 'Flagged entries', 'agenda-flagged'], ['#', 'Stuck projects', 'agenda-stuck'], ['C', 'Set up your commands', 'agenda-configure'], ['e', 'Write views to files', 'agenda-store']];
/** The commands of org-agenda-custom-commands; when it is not set, Emacs's own one: n, the agenda and the TODO list. */
const DEFAULT_COMMANDS = '(setq org-agenda-custom-commands \'(("n" "Agenda and TODO list" ((agenda "") (alltodo "")))))';
const customCommands = () => parseCommands(settingsNow()['org-agenda-custom-commands'] || DEFAULT_COMMANDS);
async function runCustomAgenda(command) {
  try { startLimit(); } catch (e) { failure(e); return; }
  agendaState.row = null;
  await openView({ command, kind: 'blocks', custom: newCustom(), todoOnly: false }, arg === null);
}
/** What the echo area says after a view went to a file. */
const wroteView = { org: 'Org file written to', ics: 'iCalendar file written to', text: 'Plain text written to', html: 'HTML written to', ps: 'PostScript written to', pdf: 'PDF written to' };
/** Says what was written, and when a printed page has no letter for some of the characters. */
const sayWrote = (o) => message(`${wroteView[o.as]} ${o.name}${o.lost ? `; ? stands for ${countOf(o.lost, 'character', 'characters')} its fonts do not have` : ''}`);
/** What counts when a view is written: the variables, org-agenda-exporter-settings, and the settings of the command that made the view. */
const writing = (command = null) => { const s = settingsNow(); return { settings: writeSettings((n) => s[n], exporterSettings(s['org-agenda-exporter-settings']), command?.settings), date: agendaMade() }; };
const agendaMade = () => { const t = app.clock.now(); const two = (n) => String(n).padStart(2, '0'); return `${t.getFullYear()}-${two(t.getMonth() + 1)}-${two(t.getDate())} ${two(t.getHours())}:${two(t.getMinutes())}`; };
/** What the last tangling wrote to a file, by its name: a file that still holds that is replaced without a question. */
const TANGLED = 'serita.tangled';
/** Writes tangled files: [{ file, name, text }]. One question comes first when some of them exist and hold something else than the last tangling wrote. Returns whether they were written. */
async function writeTangled(outs) {
  const known = JSON.parse(localStorage.getItem(TANGLED) ?? '{}');
  for (const o of outs) o.there = await app.storage.read(o.name);
  const others = outs.filter((o) => o.there && o.there.text !== o.text && known[o.name] !== sha1(o.there.text)).map((o) => `‘${shortName(o.name)}’`);
  if (others.length && !(await ask('Overwrite', `${others.length > 1 ? 'Files' : 'File'} ${others.join(', ')} ${others.length > 1 ? 'exist' : 'exists'}; overwrite?`, [{ label: 'No', value: false }, { label: 'Yes', value: true, primary: true }]))) return false;
  for (const o of outs) {
    const r = await app.storage.write(o.name, o.text, o.there ? { baseVersion: o.there.version } : undefined);
    if (r?.ok === false) throw new Error(`Could not write ${o.file}`);
    delete known[o.name]; known[o.name] = sha1(o.text); // the newest last
  }
  localStorage.setItem(TANGLED, JSON.stringify(Object.fromEntries(Object.entries(known).slice(-200))));
  return true;
}
/** Writes views to files, after one question when some of them exist: [{ name, text, as }]. Returns whether they were written. */
async function writeViews(outs) {
  const there = [];
  for (const o of outs) { o.status = (await session.put(o.name, o.text)).status; if (o.status === 'exists') there.push(o); }
  for (const o of outs) if (o.status === 'saved') sayWrote(o);
  if (!there.length) return true;
  const names = there.map((o) => `‘${shortName(o.name)}’`).join(', ');
  if (!(await ask('Overwrite', `${there.length > 1 ? 'Files' : 'File'} ${names} ${there.length > 1 ? 'exist' : 'exists'}; overwrite?`, [{ label: 'No', value: false }, { label: 'Yes', value: true, primary: true }]))) { message('Canceled'); return false; }
  for (const o of there) { if ((await session.put(o.name, o.text, { overwrite: true })).status !== 'saved') throw new Error(`${o.name} changed while it was written; it was left alone`); sayWrote(o); }
  return true;
}
/** C-c a e: the views of the custom commands that name files are written to those files. */
async function storeAgendaViews() {
  try {
    // the settings for writing count under those of each command
    const under = exporterSettings(settingsNow()['org-agenda-exporter-settings']);
    const own = customCommands().filter((c) => c.files.length).map((c) => ({ ...c, settings: new Map([...under, ...c.settings]) }));
    if (!own.length) { message('No agenda command names a file to write'); return; }
    if (agendaState.anchor === null) agendaStart();
    const files = await agendaSources(false, true);
    const diary = await diaryData();
    const outs = []; let refused = null;
    for (const command of own) {
      const st = { ...agendaState, kind: 'blocks', custom: newCustom(), command, only: null, within: null, filter: noFilter() };
      const extra = await blockSources(command, files);
      const reach = await lispFilesFor(agendaCode(), { readOnly: true });
      const view = await tryLisp(reach, [agendaLisp, sortLisp], () => blocksView(files, st, extra, diary));
      for (const f of command.files) try { outs.push({ name: fileNameOf(f), ...viewFile(f, { files: [...files, ...extra], view, ics: icsOptions(), ...writing(command) }) }); } catch (e) { refused = e; }
    }
    await writeViews(outs);
    if (refused) throw refused;
  } catch (e) { failure(e); }
}
/** C-c a and the key of a custom command runs it, before any view of that key: the command, or true while more of a longer key is to come. */
function customAgendaKey(seq) {
  if (!seq.startsWith('C-c a ')) return null;
  let typed = seq.slice(6).split(' ').join('');
  // < and > come before the key of the view: C-c a < a
  const limit = /^(<+|>)(.*)$/.exec(typed);
  if (limit) {
    if (limit[2] === '') return true;
    if (limit[2] === 'q') return 'quit';
    const base = customAgendaKey(`C-c a ${limit[2].split('').join(' ')}`) ?? AGENDA_MENU.find(([key]) => key === limit[2])?.[2] ?? null;
    if (base === null || base === true) return base;
    const run = `agenda-limited ${typed}`;
    COMMANDS[run] = () => { if (limit[1] === '>') liftLimit(); else nextLimit = limit[1].length % 3; return COMMANDS[base](); };
    return run;
  }
  let own;
  try { own = customCommands(); } catch { return null; } // the menu says what is wrong with them
  const c = own.find((x) => x.key === typed);
  if (!c) return own.some((x) => x.key.startsWith(typed)) ? true : null;
  const name = `agenda-custom ${typed}`;
  COMMANDS[name] = () => runCustomAgenda(customCommands().find((x) => x.key === typed));
  return name;
}
/** C-c a T: the TODO list of one keyword. */
const askKeyword = (files) => {
  const words = [...new Set(files.flatMap((f) => { const a = analyze(f.text); return [...a.todo.open, ...a.todo.done]; }))];
  return choose('TODO keyword', words.map((w) => ({ label: w, value: w })));
};
/** C-u r and C-u g: ask anew for what the view looks for, then make it again; a view of one keyword keeps it. False when a question gets no answer (conformance 0.1.269 again). */
async function askAgain(st, files) {
  if (st.kind === 'todo') { if (st.keyword) return true; const k = await askKeyword(files); if (!k) return false; st.keyword = k; return true; }
  if (st.kind === 'tags') { const m = await askViewText('tags', st.match); if (!m) return false; st.match = m; return true; }
  if (st.kind === 'search') { const w = await askViewText('search', st.words); if (!w) return false; st.words = w; return true; }
  if (st.kind !== 'blocks') return true;
  const blocks = [];
  for (const b of st.command.blocks) {
    const arg = b.type === 'alltodo' || (b.type === 'todo' && !b.arg) ? await askKeyword(files) : /^tags/.test(b.type) ? await askViewText('tags', b.arg) : b.type === 'search' ? await askViewText('search', b.arg) : b.arg;
    if (arg === undefined || (arg === '' && b.arg !== '')) return false;
    blocks.push({ ...b, arg, type: b.type === 'alltodo' ? 'todo' : b.type });
  }
  st.command = { ...st.command, blocks };
  return true;
}
async function agendaOneKeyword() {
  let files;
  try { files = await agendaSources(false, true); } catch (e) { failure(e); return; }
  const keyword = await askKeyword(files);
  if (keyword) await openAgenda('todo', { keyword });
}

/** The agenda as the settings open it: org-agenda-span, org-agenda-start-day and org-agenda-start-with-log-mode. */
function agendaStart() {
  const rules = rulesNow();
  agendaState.span = rules['org-agenda-span'];
  agendaState.log = rules['org-agenda-start-with-log-mode'];
  agendaState.report = !!rules['org-agenda-start-with-clockreport-mode'];
  agendaState.follow = !!rules['org-agenda-start-with-follow-mode'];
  agendaState.entryText = rules['org-agenda-start-with-entry-text-mode'] ? rules['org-agenda-entry-text-maxlines'] : null;
  let day = todayDate();
  try { day = startOf(rules['org-agenda-start-day'], day) ?? day; } catch (e) { failure(e); }
  agendaState.anchor = weekly(agendaState.span) ? weekOfDay(day) : day;
}

/** The clock report under the agenda (org-agenda-clockreport-mode) as rows: the total, then each file and its headings; tapping a heading goes there. */
function clockReportRows(files, view, close, rules = rulesNow()) {
  const from = view.days[0]?.date ?? agendaState.anchor;
  const to = new Date((view.days.at(-1)?.date ?? from).getTime() + 86400000);
  let lines;
  try { lines = agendaClockReport(files, from, to, rules['org-agenda-clockreport-parameter-plist'], localNow(), durationFormat()); } catch (e) { return [h('div', { class: 'aday' }, 'Clock report'), h('p', { class: 'aempty' }, e.message)]; }
  const cells = (l) => l.split('|').slice(1, -1).map((c) => c.trim());
  const plain = (c) => c.replace(/\[\[[^\]]*\]\[([^\]]*)\]\]/g, '$1').replace(/^\*(.*)\*$/, '$1').replace(/^ALL \*(.*)\*$/, 'ALL $1').replace(/^\\_\s*/, '');
  let file = -1;
  return [h('div', { class: 'aday', role: 'heading', 'aria-level': '3' }, 'Clock report'), ...lines.filter((l) => !l.startsWith('|-')).slice(1).map((l) => {
    const [name, ...rest] = cells(l);
    if (name) file = files.findIndex((f) => f.name === name);
    const time = rest.findLast((c) => c !== '') ?? '';
    const title = rest.find((c) => c !== '') ?? '';
    const deep = /^\\_/.test(title);
    const goal = !name && file >= 0 ? analyze(files[file].text).heads.find((x) => x.title === plain(title)) : null;
    const inside = [h('span', { class: 'rname' }, name ? shortName(name) : plain(title)), h('span', { class: 'rtime' }, plain(time))];
    return goal ? h('button', { class: `rrow${deep ? ' deep' : ''}`, onclick: () => close({ jump: { file, line: goal.line } }) }, ...inside) : h('div', { class: 'rrow total' }, ...inside);
  })];
}

/** Runs a command of the app on an agenda entry, in the entry's own file, and comes back to the tab that was in front. */
async function onEntry(files, e, fn, stay = () => false) {
  const f = files[e.file];
  const front = session.state().current;
  let id = session.state().buffers.find((b) => b.name === f.name)?.id ?? f.id;
  if (id === null || id === undefined) { const opened = await openFile(f.name); if (!opened.ok) throw new Error(`${f.name} does not exist`); id = opened.id; }
  if (session.state().current !== id) session.select(id);
  try { return await withFocus({ line: e.line }, fn); } finally { if (!stay() && session.state().current !== front && session.state().buffers.some((b) => b.id === front)) session.select(front); }
}

/** C-c C-o in the agenda, or a tap on the link `at` in its pane: opens a link of the entry. True when it led to a place in a file, which is in front then; Back returns to the agenda. */
async function openEntryLink(files, e, at = { line: e.line, col: 0 }) {
  const from = hereNow();
  const n = places.size();
  let went = false;
  await onEntry(files, e, async () => { const id = session.state().current; went = await links.openInEntry(at.line, at.col) || session.state().current !== id; }, () => went);
  if (went) { places.cut(n); leaveHere(from); places.push({ kind: 'agenda' }); showBack(); }
  return went;
}

/** After a change made from the agenda: the view with its lines in step (as Emacs changes them in place), or a new view when entries came or went. */
function afterChange({ st, files, view, entries }, structural = false) {
  let whole = !structural;
  files.forEach((f, i) => {
    const b = session.state().buffers.find((x) => x.name === f.name);
    if (!b) return;
    f.id = b.id;
    if (b.text === f.text) return;
    const mine = entries.filter((e) => e.file === i);
    const marked = mine.filter((e) => st.marked.has(entryKey(e)));
    marked.forEach((e) => st.marked.delete(entryKey(e)));
    const kept = whole ? followEdit(mine, f.text, b.text) : null;
    if (kept) marked.forEach((e) => st.marked.add(entryKey(e))); else whole = false;
    f.text = b.text;
  });
  return whole ? { held: view } : { keepRow: true };
}

/** The kinds of line whose text is not read for links in the agenda's pane. */
const NO_LINKS = new Set(['block-begin', 'block-line', 'block-end', 'comment', 'fixed-width']);

/** The pane under the agenda that shows an entry, with everything below its heading, as its file has it (SPC and F). A link shows its description, and `open(entry, { line, col })` is called when it is tapped. */
function agendaPane(st, files, open) {
  const name = h('span', { class: 'apeekname' });
  const text = h('pre', { class: 'mono', tabindex: '0', 'aria-label': 'The entry in its file' });
  const el = h('div', { class: 'apeek', role: 'region', 'aria-label': 'Entry', hidden: true }, h('div', { class: 'apeekhead' }, name, h('button', { class: 'dismiss', 'aria-label': 'Close the entry', onclick: () => pane.close() }, '×')), text);
  const pane = {
    el,
    /** The note of a flagged entry, in place of the entry. */
    note(text_) { st.peek = null; name.textContent = 'Flagging note'; text.textContent = text_; el.hidden = false; text.scrollTop = 0; },
    show(e) {
      const f = files[e.file];
      const { heads, nodes } = analyze(f.text);
      const hd = heads.find((x) => x.line === e.line);
      st.peek = entryKey(e);
      name.textContent = shortName(f.name);
      const lines = f.text.split('\n').slice(e.line, hd ? hd.end : e.line + 1).join('\n').trimEnd().split('\n');
      text.replaceChildren(...lines.flatMap((l, i) => [i ? '\n' : '', ...(NO_LINKS.has(nodes[e.line + i]?.type) ? [l] : inlineNodes(l, (col) => open(e, { line: e.line + i, col }), 0, []))]));
      el.hidden = false;
      text.scrollTop = 0;
    },
    scroll(dir) { if (el.hidden) throw new Error('No entry is shown'); text.scrollTop += dir * Math.max(20, text.clientHeight - 20); },
    close() { st.peek = null; el.hidden = true; },
  };
  return pane;
}

/** The done state a repeating task was given last, before it opened again; null after any other change of state. The agenda shows it on the line until it is made again. */
let finishedState = null;
/** What a key does in the agenda: returns what the agenda does next, or nothing when it stays as it is. */
/** After a bulk action: the lines follow the change and stay, as after one key; entries that left their place make a new view. */
function afterBulk(ctx, { what, finished, last }) {
  const kept = [...ctx.st.marked]; // the bulk action set them by the lines as they are now
  const next = afterChange(ctx, ['archive', 'sibling', 'refile', 'function'].includes(what));
  ctx.st.marked.clear(); for (const k of kept) ctx.st.marked.add(k);
  if (next.held) for (const [e, state] of finished) if (onDay(ctx.view, e)) showFinished(e, state);
  ctx.st.marking = ctx.st.marking && ctx.st.marked.size > 0;
  if (next.held && last) ctx.st.row = Math.max(0, ctx.entries.indexOf(last)); // the cursor is on the entry that comes last in the files, the last one acted on
  return next;
}
/** Whether an entry's row belongs to a day: only there the state a repeating task was given stays on its row (conformance 0.1.260, 0.1.261). */
const daysOf = (view) => view.days ?? view.blocks?.flatMap((b) => b.view.days ?? []) ?? [];
const onDay = (view, e) => daysOf(view).some((d) => d.entries.includes(e));
function showFinished(e, state) { e.todo = state; e.done = true; e.text = [state, e.priority ? `[#${e.priority}]` : null, e.title].filter(Boolean).join(' '); }
const entriesOf = (view) => (view.days ? view.days.flatMap((d) => d.entries) : view.entries);
async function agendaKey(name, ctx) {
  const { st, files, view, entries, show, pane } = ctx;
  const a = argValue(argState);
  const n = a?.num ?? 1;
  // In a view of blocks a key is for the block the cursor is in
  if (st.kind === 'blocks' && st.row !== null) st.custom.at = Math.max(0, view.blocks.findIndex((b) => entriesOf(b.view).includes(entries[st.row])));
  const block = st.kind === 'blocks' ? view.blocks[st.custom.at] : null;
  const days = block ? block.view.days : view.days;
  const place = st.kind !== 'blocks' ? st : block.view.days ? st.custom.places.get(st.custom.at) ?? { span: { 1: 'day', 14: 'fortnight' }[block.span] ?? block.span, anchor: block.start } : null;
  const modes = st.kind === 'blocks' ? st.custom : st;
  const kind = block ? BLOCK_KINDS[block.kind] ?? 'tags' : { todo: 'todo', tags: 'tags', search: 'search', stuck: 'tags' }[st.kind] ?? 'agenda';
  const dated = () => { if (kind !== 'agenda') throw new Error(`Not allowed in ’${kind}’-type agenda buffer or component`); };
  const here = () => { const e = st.row === null ? null : entries[st.row]; if (!e || e.file < 0) throw new Error('Command not allowed in this line'); return e; };
  const own = () => { const e = here(); if (!analyze(files[e.file].text).heads.some((x) => x.line === e.line)) throw new Error('Command not allowed in this line'); return e; };
  const pointed = () => { try { return own(); } catch { throw new Error('Nothing to mark at point'); } };
  if (name !== 'flag-note') st.flagAsked = null;
  const move = (to) => { if (entries.length) show(Math.max(0, Math.min(entries.length - 1, to))); };
  const mark = (e, on) => { if (on) st.marked.add(entryKey(e)); else st.marked.delete(entryKey(e)); st.marking = st.marked.size > 0; };
  const marks = () => message(`${st.marked.size} entries marked for bulk action`);
  const filter = async (which) => ((await agendaFilterDialog(st, view, which)) ? { refresh: true } : undefined);
  const said = (what, on) => message(`${what} turned ${on ? 'on' : 'off'}`);
  if (name.startsWith('run:') || name.startsWith('take:')) {
    const [how, command] = name.split(':');
    const e = own();
    finishedState = null;
    await onEntry(files, e, () => invoke(command));
    const next = afterChange(ctx, how === 'take');
    if (command === 'todo' && finishedState && next.held && onDay(view, e)) showFinished(e, finishedState);
    return next;
  }
  if (name.startsWith('plain:')) { await invoke(name.slice(6)); return afterChange(ctx); }
  if (name.startsWith('span:')) {
    dated();
    const span = name === 'span:reset' ? rulesNow()['org-agenda-span'] : name.slice(5);
    if (place.span === span) throw new Error(`Viewing span is already "${span}"`);
    if (span === 'year' && !(await ask('Year', 'Are you sure you want to compute the agenda for an entire year?', [{ label: 'No', value: false }, { label: 'Yes', value: true, primary: true }]))) return undefined;
    message(`Switched to ${span} view`);
    return { span, from: st.row === null ? null : entries[st.row], place, days };
  }
  const first = block ? Math.max(0, entries.indexOf(view.blocks.slice(st.custom.at).flatMap((b) => entriesOf(b.view))[0])) : 0;
  const today = days ? Math.max(entries.findIndex((e) => days.find((d) => d.today)?.entries.includes(e)), first) : first;
  switch (name) {
    case 'nothing': return undefined;
    case 'next': move(st.row === null ? Math.max(0, today) + n - 1 : st.row + n); return undefined;
    case 'previous': case 'previous-entry': if (name === 'previous' && st.row === null && !view.days) throw new Error('Beginning of buffer'); move(st.row === null ? Math.max(0, today) : st.row - n); return undefined;
    case 'next-date': case 'previous-date': {
      dated();
      const firsts = days.filter((d) => d.entries.length).map((d) => entries.indexOf(d.rows.find((r) => r.entry).entry));
      const from = st.row ?? Math.max(0, today);
      const to = name === 'next-date' ? firsts.find((x) => x > from) : firsts.filter((x) => x < from).at(-1);
      if (to === undefined) throw new Error(`No ${name === 'next-date' ? 'next date after' : 'previous date before'} this line in this buffer`);
      show(to); return undefined;
    }
    case 'visit': case 'goto': return { jump: { ...here(), to: name } };
    case 'open-link': return (await openEntryLink(files, own())) ? { left: true } : afterChange(ctx);
    case 'raise': case 'lower': {
      const e = own();
      await onEntry(files, e, () => { applyPriorityRange(); if (runEdit((t) => stepPriorityHere(t, e.line, name === 'raise' ? -1 : 1))) sayPriority(e.line); });
      return afterChange(ctx);
    }
    case 'show-tags': { const e = here(); message(e.itags.length ? `Tags are :${[...new Set([...e.itags, ...e.tags])].join(':')}:` : 'No tags associated with this line'); return undefined; }
    case 'later': case 'earlier': {
      dated();
      const e = own(); let stamp;
      const unit = a?.list === 4 ? 'hour' : a?.list === 16 ? 'minute' : 'day';
      await onEntry(files, e, () => { const x = moveEntryDate(currentBuffer().text, e, name === 'later' ? 1 : -1, { today: todayDate(), count: Math.abs(n), unit, step: roundingMinutes() }); stamp = x.stamp; runEdit(() => ({ text: x.text })); });
      message(`Time stamp changed to ${stamp}`);
      return afterChange(ctx);
    }
    case 'date': {
      dated();
      const e = own();
      if (e.kind === 'scheduled' || e.kind === 'deadline') {
        const was = entryStamp(files[e.file].text, e)?.stamp;
        await onEntry(files, e, () => invoke(e.kind === 'scheduled' ? 'schedule' : 'deadline'));
        const next = afterChange(ctx);
        const now = next.held ? entryStamp(files[e.file].text, e)?.stamp : null;
        if (now && now !== was) message(`Time stamp changed to ${now}`);
        return next;
      }
      const at = entryStamp(files[e.file].text, e);
      if (!at) throw new Error('Cannot find time stamp');
      const got = await askStamp('', true, false, e.ts, timePrefill(at.stamp));
      if (got === null) return undefined;
      await onEntry(files, e, () => runEdit((t) => ({ text: t.slice(0, at.at) + got + t.slice(at.at + at.stamp.length) })));
      message(`Time stamp changed to ${got}`);
      return afterChange(ctx);
    }
    case 'undo': { // the row goes to the entry that changed back
      const back = undoAgenda();
      const next = afterChange(ctx);
      const file = files.findIndex((f) => f.name === back.name);
      const head = file < 0 ? null : analyze(files[file].text).heads.filter((x) => x.line <= back.line).pop();
      if (!next.held) return { reload: true, to: head ? { key: `${file}:${head.line}` } : null };
      const at = head ? entries.findIndex((e) => e.file === file && e.line === head.line) : -1;
      if (at >= 0 && entryKey(entries[st.row] ?? {}) !== entryKey(entries[at])) st.row = at;
      return next;
    }
    case 'clock-out': case 'clock-cancel': case 'save': {
      if (name === 'clock-out' && !runningClock()) throw new Error('No running clock');
      await invoke(name === 'save' ? 'save-some-buffers' : name);
      return afterChange(ctx);
    }
    case 'clock-goto': case 'capture': case 'sun': {
      if (name === 'sun') { await sunriseSunsetCommand(); return undefined; }
      if (name === 'clock-goto') { // to the line of the clocked entry when the agenda shows it, else to the entry in its file
        const c = runningClock();
        if (!c) throw new Error('No active clock');
        const at = entries.findIndex((e) => e.file >= 0 && files[e.file].name === c.buffer.name && e.line === c.headLine);
        if (at >= 0) { show(at); return undefined; }
        return { command: 'clock-goto' };
      }
      await invoke('capture');
      return { reload: true, keepRow: true };
    }
    case 'archive-ask': {
      const e = own();
      if (!(await ask('Archive', 'Archive this subtree or entry?', [{ label: 'No', value: false }, { label: 'Yes', value: true, primary: true }]))) return undefined;
      await onEntry(files, e, () => invoke('archive-subtree'));
      return afterChange(ctx, true);
    }
    case 'kill': {
      const e = own(); const t = files[e.file].text;
      const hd = analyze(t).heads.find((x) => x.line === e.line);
      const size = hd.end - hd.line - (hd.end >= t.split('\n').length && t.endsWith('\n') ? 1 : 0);
      if (size > 1 && !(await ask('Delete entry', `Delete entry with ${size} lines in “${shortName(files[e.file].name)}”?`, [{ label: 'No', value: false }, { label: 'Yes', value: true, primary: true }]))) return undefined;
      await onEntry(files, e, () => subtreeKill(true, e.line));
      return afterChange(ctx, true);
    }
    case 'mark': { const e = pointed(); mark(e, true); marks(); st.row = Math.min(st.row + 1, entries.length - 1); return { held: view }; }
    case 'mark-toggle': { const e = pointed(); mark(e, !st.marked.has(entryKey(e))); marks(); st.row = Math.min(st.row + 1, entries.length - 1); return { held: view }; }
    case 'unmark': {
      const e = st.row === null ? null : entries[st.row]; const had = e && st.marked.has(entryKey(e));
      if (!had) { message('No entry to unmark here'); return undefined; }
      mark(e, false); marks(); st.row = Math.min(st.row + 1, entries.length - 1); return { held: view };
    }
    case 'unmark-all': if (!st.marked.size) { message('No entry to unmark'); return undefined; } st.marked.clear(); st.marking = false; return { held: view };
    case 'mark-all': case 'mark-toggle-all': for (const e of entries) if (e.file >= 0 && e.kind !== 'sexp') mark(e, name === 'mark-all' || !st.marked.has(entryKey(e))); marks(); return { held: view };
    case 'mark-regexp': {
      const typed = await askText({ prompt: 'Mark entries matching regexp:', title: 'Mark by regexp', ok: 'Mark' });
      if (!typed) return undefined;
      const re = emacsRegexp(typed, true);
      let hits = 0;
      for (const e of entries) { re.lastIndex = 0; if (e.file >= 0 && e.kind !== 'sexp' && re.test(e.text)) { mark(e, true); hits++; } }
      if (!hits) { message('No entry matching this regexp'); return undefined; }
      marks(); return { held: view };
    }
    case 'bulk': {
      if (!st.marked.size) mark(pointed(), true);
      const did = await bulkAction(st, files, view, a?.list ?? null);
      return did ? afterBulk(ctx, did) : { held: view };
    }
    case 'drag-up': case 'drag-down': {
      const e = st.row === null ? null : entries[st.row];
      if (!e || dragEntry(view, e, name === 'drag-down' ? n : -n) !== true) throw new Error(`Cannot move line ${name === 'drag-down' ? 'forward' : 'backward'}`);
      st.row += name === 'drag-down' ? n : -n;
      return { held: view };
    }
    case 'peek': { const e = here(); if (st.peek === entryKey(e)) pane.scroll(1); else pane.show(e); return undefined; }
    case 'recenter': pane.show(here()); return undefined;
    case 'peek-back': pane.scroll(-1); return undefined;
    case 'peek-close': pane.close(); return undefined;
    case 'write': {
      const name_ = await browse({ mode: 'saveas', title: 'Write agenda to file', suggested: 'agenda.txt', back: ctx.from ?? null, hint: 'The name sets the format: .html, .pdf, .ps, .org, .ics; any other name gets plain text.' });
      if (name_ === BACK) return BACK;
      if (!name_) return undefined;
      await writeViews([{ name: name_, ...viewFile(name_, { files, view, kind, prefix: prefixOpts(), ics: icsOptions(), ...writing(st.kind === 'blocks' ? st.command : null) }) }]);
      return undefined;
    }
    case 'flag-note': { // the note of a flagged entry; a second ? on the same line takes the flag and the note away
      const e = st.row === null ? null : entries[st.row];
      if (!e || e.file < 0) throw new Error('No linked entry at point');
      if (st.flagAsked === entryKey(e)) {
        if (!(await ask('Flagged entry', 'Unflag and remove any flagging note?', [{ label: 'No', value: false }, { label: 'Yes', value: true, primary: true }]))) return undefined;
        await onEntry(files, e, () => runEdit((t) => ({ text: unflag(t, e.line, (x, l, tags) => setTags(x, l, tags, tagsColumn())) })));
        pane.close();
        message('Entry unflagged');
        return afterChange(ctx);
      }
      st.flagAsked = entryKey(e);
      const text = files[e.file].text;
      const note = propertiesOf(text, e.line).find(([k]) => k.toUpperCase() === FLAG_NOTE)?.[1];
      if (!note) throw new Error('No flagging note');
      killText(note);
      pane.note(note.replace(/\\n/g, '\n'));
      message('Flagging note pushed to kill ring.  Press ‘?’ again to remove tag and note');
      return undefined;
    }
    case 'follow': {
      st.follow = !st.follow;
      message(`Follow mode is ${st.follow ? 'on' : 'off'}`);
      const e = st.row === null ? null : entries[st.row];
      if (st.follow && e?.file >= 0) pane.show(e);
      return undefined;
    }
    case 'entry-text': {
      const on = a?.num !== undefined ? a.num > 0 : st.entryText === null;
      st.entryText = !on ? null : a?.num ?? ruled(st).rules['org-agenda-entry-text-maxlines'];
      message(on ? `Entry text mode is on (maximum number of lines is ${st.entryText})` : 'Entry text mode is off');
      return { held: view };
    }
    case 'holidays': case 'moon': case 'diary-entry': {
      if (name === 'moon') dated();
      const day = days?.find((d) => d.entries.includes(entries[st.row]))?.date ?? todayDate();
      if (name === 'holidays') { await holidaysAround(day); return undefined; }
      if (name === 'moon') { await moonAround(day); return undefined; }
      return (await diaryEntryDialog(day)) ? { reload: true, keepRow: true } : undefined;
    }
    case 'limit': {
      if (a?.list) { st.over = { ...st.over }; for (const v of ['entries', 'todos', 'tags', 'effort']) st.over[`org-agenda-max-${v}`] = null; return { refresh: true }; }
      const over = await askLimit(st.over);
      if (!over) return undefined;
      st.over = over; return { refresh: true };
    }
    case 'restrict': {
      const e = own();
      if (a?.list) { st.only = files[e.file].name; st.within = null; message(`The agenda is limited to ${limitName(st)}`); } else limitToEntry(st, files, e);
      return { refresh: true };
    }
    case 'unrestrict': if (!st.only) throw new Error('The agenda is not limited'); message('The agenda covers all agenda files again'); return { lift: true };
    case 'append': {
      const next = await pickBlock();
      if (!next) return undefined;
      appendBlock(st, next);
      return { refresh: true };
    }
    case 'filter': return filter(null);
    case 'filter-tag': return filter('tags');
    case 'filter-effort': return filter('effort');
    case 'filter-regexp': return filter('regexp');
    case 'filter-clear': st.filter = noFilter(); message('All agenda filters removed'); return { refresh: true };
    case 'filter-category': {
      if (st.filter.category.length) { st.filter = { ...st.filter, category: [] }; return { refresh: true }; }
      const e = st.row === null ? null : entries[st.row];
      if (!e) throw new Error('No category at point');
      st.filter = { ...st.filter, category: [{ sign: a?.list ? '-' : '+', value: e.category }] }; return { refresh: true };
    }
    case 'filter-top': {
      if (st.filter.top) { st.filter = { ...st.filter, top: null }; return { refresh: true }; }
      const e = st.row === null ? null : entries[st.row];
      if (!e?.top) throw new Error('No top-level headline at point');
      st.filter = { ...st.filter, top: { file: e.file, line: e.top.line, title: e.top.title, strip: !!a?.list } }; return { refresh: true };
    }
    case 'later-dates': dated(); return { dates: n, place };
    case 'earlier-dates': dated(); return { dates: -n, place };
    case 'today': {
      dated();
      const now = days.find((d) => d.today);
      if (!now) return { today: true, place };
      st.row = now.entries.length ? entries.indexOf(now.rows.find((r) => r.entry).entry) : null; // today is there: nothing moves but the cursor
      return { held: view };
    }
    case 'goto-date': {
      dated();
      const got = await askStamp('', true, false, todayDate());
      if (got === null) return undefined;
      const [y, m, d] = /(\d{4})-(\d\d)-(\d\d)/.exec(got).slice(1).map(Number);
      place.anchor = new Date(Date.UTC(y, m - 1, d));
      if (weekly(place.span)) place.anchor = weekOfDay(place.anchor);
      return { dates: 0, place, moved: true };
    }
    case 'log': case 'log-all': case 'clock-check': {
      dated();
      const only = a?.list === 16; const all = name === 'log-all' || a?.list === 4;
      modes.log = name === 'clock-check' ? (modes.log === 'clockcheck' ? null : 'clockcheck') : only ? 'only' : all ? LOG_VALUES.all : modes.log === null ? true : null;
      modes.logged = true;
      message(`Log mode is ${modes.log === null ? 'off' : 'on'}`); return { refresh: true };
    }
    case 'report': dated(); modes.report = !(modes.report ?? block.report); message(`Clocktable mode is ${modes.report ? 'on' : 'off'}`); return { refresh: true };
    case 'diary': dated(); modes.diary = !(modes.diary ?? (diaryOn() || holidaysInAgenda())); said('Diary inclusion', modes.diary); return { reload: true };
    case 'grid': dated(); modes.grid = !(modes.grid ?? timeGridOn()); said('Time-grid', modes.grid); return { refresh: true };
    case 'inactive': { dated(); const v = 'org-agenda-include-inactive-timestamps'; const on = !ruled(st).rules[v]; st.over = { ...st.over, [v]: on ? true : null }; message(on ? 'Display now includes inactive timestamps as well' : 'Display does not include inactive timestamps'); return { refresh: true }; }
    case 'deadlines': { dated(); const v = 'org-agenda-include-deadlines'; const on = !ruled(st).rules[v]; st.over = { ...st.over, [v]: on ? true : null }; said('Deadlines inclusion', on); return { refresh: true }; }
    case 'query:+': case 'query:-': case 'query:+{}': case 'query:-{}': {
      // [ ] { } add a word or a regexp to a search; in the agenda each of them turns the inactive timestamps on or off
      if (kind === 'agenda') return agendaKey('inactive', ctx);
      if (st.kind !== 'search') throw new Error(`Cannot manipulate query for ${kind}-type agenda buffers`);
      const words = await askViewText('search', `${st.words}${st.words === '' ? '' : ' '}${name.slice(6)}`);
      if (words === undefined || words.trim() === '') return undefined;
      st.words = words; return { refresh: true };
    }
    case 'archived-trees': return { view: { set: { archives: st.archives === 'trees' ? null : 'trees' } } };
    case 'archive-files': return { view: { set: { archives: st.archives === 'all' ? null : 'all' } } };
    case 'refresh-all': case 'refresh': {
      if (name === 'refresh-all' && block) st.custom.places.clear(); // g makes the view as the command says; r keeps the blocks where they were moved to
      if (st.kind === 'todo' && a?.num !== undefined) {
        const words = [...new Set(files.flatMap((f) => { const x = analyze(f.text); return [...x.todo.open, ...x.todo.done]; }))].reverse();
        if (a.num > words.length) throw new Error('No such TODO keyword');
        st.keyword = a.num === 0 ? null : words[a.num - 1];
      }
      if (a?.list && !(await askAgain(st, files))) return undefined;
      return { reload: true, keepRow: true };
    }
    case 'columns': await agendaColumns(files, entries, st, view); return afterChange(ctx);
    case 'calendar': return { calendar: true };
    case 'menu': return { menu: true };
    case 'quit': return { quit: true };
    case 'close-view': return { quit: true, drop: true };
    default: throw new Error(`${name} is not a command of the agenda`);
  }
}

/**
 * The agenda's own undo, as in Emacs: what its keys and bulk actions changed, the newest step last. A step holds each file it changed, with the text before and after;
 * edits made in the files themselves are not in it, and a file that was edited since is left alone. Undos in a row go further back; after any other key
 * the undo is itself the newest step, so that undo does the change again (conformance 0.1.261).
 */
const agendaSteps = [];
let undoAt = null; // where a row of undos has come to; null after another key
async function agendaStep(files, act) {
  undoAt = null;
  const before = new Map(files.map((f) => [f.name, f.text]));
  for (const b of session.state().buffers) if (b.name !== null) before.set(b.name, b.text);
  try { return await act(); } finally {
    const step = session.state().buffers.filter((b) => b.name !== null && (before.get(b.name) ?? b.saved) !== b.text).map((b) => ({ name: b.name, before: before.get(b.name) ?? b.saved, after: b.text }));
    if (step.length) { agendaSteps.push(step); if (agendaSteps.length > 100) agendaSteps.shift(); }
  }
}
function undoAgenda() {
  const at = (undoAt ?? agendaSteps.length) - 1;
  const step = agendaSteps[at];
  if (!step) throw new Error('No further undo information');
  const open = step.map((x) => ({ ...x, buffer: session.state().buffers.find((b) => b.name === x.name) }));
  const other = open.find((x) => x.buffer?.text !== x.after);
  if (other) throw new Error(`${shortName(other.name)} was ${other.buffer ? 'edited since' : 'closed'}; undo it there`);
  for (const x of open) session.apply(x.buffer.id, { text: x.before });
  agendaSteps.push(Object.assign(step.map((x) => ({ name: x.name, before: x.after, after: x.before })), { redo: !step.redo }));
  undoAt = at;
  message(step.redo ? 'Redo' : 'Undo');
  const now = step[0].before.split('\n'), was = step[0].after.split('\n');
  return { name: step[0].name, line: Math.max(0, now.findIndex((l, i) => l !== was[i])) };
}

/** The Lisp that may run while a view is made. */
const agendaCode = () => [initLisp(), setting('org-agenda-skip-function-global'), setting('org-agenda-custom-commands')].join('\n');
/** `loaded`: the files, when the caller has them. `made`: the view is made new even when it is kept. */
let writeNext = false; // the view asks for a file to be written to as soon as it is on the screen
let touched = false; // a key of the panel is doing its work: what it asks is a sheet to tap, since the echo area would need a keyboard
/** Whether a question goes to the echo area, as in Emacs, and not to a sheet. */
const promptsBelow = () => viewMode() === 'text' && !touched;
const padShown = Object.fromEntries(['agenda', 'calendar', 'contacts', 'info'].map((x) => [x, { open: false, page: 0 }]));
/**
 * The keys a finger can press under the agenda and the Calendar: a handle above the bottom row that slides them out (a swipe up or down on it or on the row, or a
 * tap) and pages of them, turned by a sideways swipe. `which` names the screen, `press` runs a chord, `able` tells whether a key can be used, and `opened` hears of
 * a change. Returns the parts and what the bottom row takes for its swipe.
 */
function keyPad(which, pages, { press, busy = () => false, able = () => true, opened = () => {}, fixed = null }) {
  const shown = fixed ?? padShown[which];
  const pad = h('div', { class: 'keypad', role: 'group', 'aria-label': 'Keys' });
  const grab = h('button', { class: 'grab', onclick: () => turn(!shown.open) }, h('i', {}));
  const tap = async (k) => {
    if (busy()) return;
    if (fixed) { press(k); return; }
    touched = true;
    try { if (k.run) await invoke(k.run); else for (const chord of k.key.split(' ')) await press(chord); } finally { touched = false; }
  };
  const draw = () => {
    grab.setAttribute('aria-label', shown.open ? 'Hide the keys' : 'Show the keys');
    grab.setAttribute('aria-expanded', String(shown.open));
    pad.hidden = !shown.open;
    if (which === 'info') document.body.classList.toggle('infokeys', shown.open);
    const most = Math.max(...pages.map((p) => p.length)); // a page with fewer rows keeps the height of the others, so nothing moves from page to page
    pad.replaceChildren(...[...pages[shown.page], ...Array(most - pages[shown.page].length).fill([])].map((row) => h('div', { class: row.length ? 'keys' : 'keys blank' }, ...[...row, ...Array(Math.max(0, 4 - row.length)).fill(null)].map((k) => (k ? h('button', { disabled: able(k) ? null : 'disabled', 'aria-label': k.name ?? `${k.label.replace(/[‹›…↑↓]/g, '').trim()} ${k.key}`, ...(k.name && k.key !== '✎' ? { 'aria-description': k.key } : {}), onclick: () => tap(k) },
      h('b', { class: k.key.includes('<') || k.key.length < 9 ? null : k.key.length > 9 ? 'long' : 'mid' }, ...signs(k.key.replace('<left>', '←').replace('<right>', '→').replace('<up>', '↑').replace('<down>', '↓'))), h('small', {}, ...signs(k.label))) : h('span', {}))))),
    ...(pages.length > 1 ? [h('button', { class: 'dots', 'aria-label': `More keys, page ${shown.page + 1} of ${pages.length}`, onclick: () => flip(1) }, ...pages.map((p, i) => h('i', { class: i === shown.page ? 'on' : '' })))] : []));
  };
  const turn = (open) => { if (open === shown.open) return; shown.open = open; draw(); opened(open); };
  const flip = (dir) => { shown.page = (shown.page + dir + pages.length) % pages.length; draw(); };
  let from = null;
  const swipe = {
    ontouchstart: (e) => { from = e.touches.length === 1 ? { x: e.touches[0].clientX, y: e.touches[0].clientY } : null; },
    ontouchmove: (e) => { if (!from) return; const x = Math.abs(e.touches[0].clientX - from.x), y = Math.abs(e.touches[0].clientY - from.y); if (Math.hypot(x, y) > 8 && !(fixed && y > x) && e.cancelable) e.preventDefault(); }, // in a sheet of buttons a move up or down scrolls
    ontouchcancel: () => { from = null; },
    ontouchend: (e) => {
      if (!from) return;
      const dx = e.changedTouches[0].clientX - from.x; const dy = e.changedTouches[0].clientY - from.y;
      from = null;
      if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) return;
      if (e.cancelable) e.preventDefault(); // the button under the finger is not pressed
      if (Math.abs(dy) > Math.abs(dx)) { if (!fixed) turn(dy < 0); } else if (shown.open && pages.length > 1) flip(dx < 0 ? 1 : -1);
    },
  };
  for (const el of [grab, pad]) for (const [name, fn] of Object.entries(swipe)) el.addEventListener(name.slice(2), fn, { passive: false });
  draw();
  return { parts: fixed ? [pad] : [grab, pad], swipe, open: () => shown.open, draw };
}
/**
 * A sheet of buttons in rows of four, each with its key: closes with the `value` of the one tapped, or whose key was typed. `head` goes above the buttons,
 * `note` is a line under the title; `at` holds the page, for a sheet that comes back.
 */
function padSheet(title, pages, { head = null, note = null, able, at = { page: 0 } } = {}) {
  const table = keysOfPad(pages);
  const map = createKeymap(table);
  let off = null;
  return panel((sheet, close) => {
    const press = (chord) => {
      const got = map.press(chord);
      if (got.kind === 'run') { const it = pages.flat(2).find((x) => x.value === got.command); if (able && !able(it)) beep(); else close(got.command); } else { message(got.echo ?? `${chord} is undefined`, got.kind === 'none'); if (got.kind === 'none') beep(); }
    };
    off = sheetKeys({ onTop: () => sheet.isConnected && $('layer').lastElementChild === sheet, table, map, busy: () => false, press, pass: ['Tab'] });
    at.open = true;
    sheet.classList.add('pads');
    put(sheet, h('h2', {}, title), note ? h('p', { class: 'note' }, note) : null, head);
    const body = sheet.querySelector('.body');
    if (!body.childElementCount) body.remove();
    sheet.append(...keyPad(null, pages, { press: (k) => close(k.value), able, fixed: at }).parts); // under what scrolls, so the buttons always show
  }).then((v) => { off?.(); return v; });
}

/**
 * The Emacs keys of a full-screen sheet, the agenda's or the Calendar's: `table` has the keys, `map` is the keymap made of it, `press` runs one, and
 * `before` hears each key first. C-u and digits are the argument of the key after them. Returns what stops listening.
 */
function sheetKeys({ onTop, table, map, busy, press, before = () => {}, pass = [] }) { // `pass`: keys the sheet leaves to the browser
  const take = (typed) => {
    const chord = typed === ' ' ? 'SPC' : typed;
    if (map.pending() === '' && (chord === 'C-u' || /^\d$/.test(chord))) { invoke(chord === 'C-u' ? 'universal-argument' : `argument-${chord}`); return; }
    press(chord);
  };
  const onKeys = (e) => {
    const typed = e.type === 'beforeinput';
    if (!onTop() || (e.target?.closest?.('input, textarea, [contenteditable]') && e.target.id !== 'editor')) return; // a field being typed in keeps its letters (the editor behind the sheet is not one)
    if (typed) { if (e.target.id !== 'editor') return; e.preventDefault(); e.stopPropagation(); if (e.data?.length === 1 && !busy()) take(chordOf({ key: e.data }) ?? e.data); return; }
    if (MODIFIER_KEYS.includes(e.key) || SOFT_KEYS.includes(e.key) || e.key === 'Escape' || pass.includes(e.key)) return;
    if (e.target?.closest?.('button') && ['Enter', ' ', 'Tab'].includes(e.key)) return; // a button that has the focus is pressed
    const paging = { PageDown: '<next>', PageUp: '<prior>' }[e.key];
    const chord = chordOf({ key: e.key, ctrl: e.ctrlKey, meta: e.altKey || e.metaKey, shift: e.shiftKey }) ?? (e.key.length === 1 ? e.key : table[paging] ? paging : null);
    if (!chord) return;
    before(chord);
    if ((e.ctrlKey || e.metaKey || e.altKey) && map.pending() === '' && chord !== 'C-u' && !Object.keys(table).some((k) => k === chord || k.startsWith(`${chord} `))) return; // the browser's own keys
    e.preventDefault(); e.stopPropagation();
    if (!busy()) take(chord);
  };
  for (const t of ['keydown', 'beforeinput']) document.addEventListener(t, onKeys, true);
  return () => { for (const t of ['keydown', 'beforeinput']) document.removeEventListener(t, onKeys, true); };
}

async function agendaScreen(loaded = null, { made = false } = {}) {
  if (agendaState.anchor === null) agendaStart();
  // A saved forecast shows at once and is refreshed behind the screen when it is due; only the first time, with nothing saved, does the screen wait.
  placeForWeather();
  let refreshing = weather.snapshot === null ? (await refreshWeather(), null) : refreshWeather();
  let files = loaded?.files;
  const here = agendaState.key ?? viewKey(agendaState);
  let front = !loaded && !made && sticky() && keptViews.has(here) ? await takeKept(here) : null; // the view on the screen, with the files its entries count in
  files ??= front?.files;
  try { files ??= await agendaSources(agendaState.archives === 'all', true); } catch (e) { failure(e); return; }
  let diary = loaded?.diary ?? front?.diary ?? await diaryData();
  let stays = null; // the highlighted entry before the view was made again: it is highlighted again when it is still there
  let held = null; // the view kept as it was after a key changed an entry: its lines follow the change, and r makes the view again
  if (front) held = front.view;
  let back = front !== null; // a kept view comes back at the place it was left
  /** Puts another kept view on the screen in place of this one. */
  const show = async (key) => {
    front = await takeKept(key);
    if (front) { files = front.files; diary = front.diary; held = front.view; back = true; } else files = await agendaSources(agendaState.archives === 'all', true);
  };
  const keymapHere = createKeymap(AGENDA_KEYS);
  try {
  for (;;) {
    const st = agendaState;
    dismissed = false; // an [x] on a sheet opened from the agenda ends that sheet's chain, not the agenda
    placeForSun();
    placeForWeather();
    let view = held;
    held = null;
    applyPriorityRange();
    if (!view || front?.view !== view) front = null;
    const scope = front ? front.scope : restricted(st, files);
    let extraFiles = [];
    if (front) extraFiles = front.shown.slice(scope.length); else if (st.kind === 'search' && !st.only) { try { extraFiles = await searchExtraSources(scope); } catch (e) { failure(e); st.kind = 'agenda'; return; } }
    if (!front && st.kind === 'blocks' && !st.only) { try { extraFiles = await blockSources(st.command, scope); } catch (e) { failure(e); st.kind = 'agenda'; return; } }
    const shownFiles = [...scope, ...extraFiles]; // the files the entries count in
    const names = shownFiles.map((f) => f.name);
    if (st.marked.size && st.markedIn && st.markedIn.join('\n') !== names.join('\n')) { // the files changed, so a mark goes to the new number of its file; one in a file that is not shown ends
      const now = (k) => { const [i, line] = k.split(':'); const at = names.indexOf(st.markedIn[i]); return at < 0 ? [] : [`${at}:${line}`]; };
      st.marked = new Set([...st.marked].flatMap(now));
    }
    st.markedIn = names;
    if (!view) try {
      const reach = await lispFilesFor(agendaCode(), { readOnly: true });
      view = await tryLisp(reach, [agendaLisp, sortLisp], () => st.kind === 'blocks' ? blocksView(scope, st, extraFiles, diary) : st.kind === 'todo' ? todoList(scope, { ...ruled(st), keyword: st.keyword, filter: st.filter, prefix: prefixOpts(), sorting: sortingStrategy() }) : st.kind === 'stuck' ? stuckView(scope, { ...ruled(st), spec: stuckSpec(), filter: st.filter, prefix: prefixOpts(), sorting: sortingStrategy() }) : st.kind === 'tags' ? tagsView(scope, { ...ruled(st), todoOnly: st.todoOnly, match: st.match, filter: st.filter, prefix: prefixOpts(), sorting: sortingStrategy() }) : st.kind === 'search' ? searchView(shownFiles, { rules: rulesNow(), todoOnly: st.todoOnly, words: st.words, filter: st.filter, prefix: prefixOpts(), sorting: sortingStrategy(), context: searchContext() })
        : agenda(scope, { ...ruled(st), log: logSpec(st.log, rulesNow()), sorting: sortingStrategy(), start: weekly(st.span) ? weekOfDay(st.anchor) : st.anchor, span: st.span, today: todayDate(), now: localClock(), timeGrid: st.grid ?? timeGridOn(), ...gridOptions(), filter: st.filter, prefix: prefixOpts(), diary: st.diary === false ? null : diary, holidays: (st.diary ?? true) && holidaysInAgenda() ? holidayOpts() : null, contacts: contactOpts() }));
    } catch (e) { failure(e); st.kind = 'agenda'; return; }
    if (!front) {
      const key = viewKey(st);
      if (st.key !== null && st.key !== undefined && st.key !== key) keptViews.delete(st.key); // a search for other words takes the place of the one it began as
      st.key = key;
      front = { key, view, scope, shown: shownFiles, files, diary, limited: st.only ? limitName(st) : null, built: localClock() };
    }
    frontView = front;
    front.st = viewState();
    if (sticky()) keptViews.set(front.key, front);
    let keysOff = null;
    let rowsOf = []; // the entries in the order of their rows, for the current row
    let showRow = () => {};
    let pane = null; // the entry in its file, under the agenda
    const act = await panel((sheet, close) => {
      sheet.classList.add('full', 'agenda');
      const onTop = () => sheet.isConnected && sheet === [...document.querySelectorAll('#layer .sheet')].pop();
      let busy = false;
      const press = async (chord) => {
        const got = keymapHere.press(chord);
        if (got.kind === 'prefix') { message(got.echo); return; }
        if (got.kind === 'none') { message(got.echo ?? `${chord} is undefined`, true); beep(); return; }
        message('');
        busy = true;
        if (got.command === 'execute-command') { try { await invoke(got.command); } finally { busy = false; dismissed = false; } if (onTop()) close({ reload: true, keepRow: true }); return; }
        try {
          const run = () => agendaKey(got.command, { st, files: shownFiles, view, entries: rowsOf, show: showRow, pane });
          const done = got.command === 'undo' ? await run() : await agendaStep(shownFiles, run);
          dismissed = false; // the x of a sheet that the key opened ends that question and not the agenda
          if (done) close(done);
        } catch (e) { failure(e); beep(); } finally { busy = false; argState = NO_ARG; }
      };
      const endUndos = (chord) => { if (!['C-/', 'C-_', 'C-x', 'u'].includes(chord)) undoAt = null; }; // any other key ends a row of undos
      keysOff = sheetKeys({ onTop, table: AGENDA_KEYS, map: keymapHere, busy: () => busy, press, before: endUndos });
      const pad = keyPad('agenda', AGENDA_PAD, { press: (chord) => { endUndos(chord); return press(chord); }, busy: () => busy, able: (k) => !k.entry || rowsOf.length > 0,
        opened: (open) => { sheet.classList.toggle('keysopen', open); if (!open) return; if (st.row === null && rowsOf.length) press('n'); else if (st.row !== null) showRow(st.row); } });
      sheet.classList.toggle('keysopen', pad.open());
      const openLink = async (e, at) => {
        if (busy) return;
        message('');
        busy = true;
        try {
          if (await agendaStep(shownFiles, () => openEntryLink(shownFiles, e, at))) close({ left: true });
          else if (shownFiles.some((f) => (session.state().buffers.find((b) => b.name === f.name)?.text ?? f.text) !== f.text)) close(afterChange({ st, files: shownFiles, view, entries: rowsOf }));
        } catch (err) { failure(err); beep(); } finally { busy = false; }
      };
      const rowRules = rulesNow();
      const counter = h('button', { class: 'primary', onclick: async () => { const did = await agendaStep(scope, () => bulkAction(st, scope, view)); if (did) close(afterBulk({ st, files: shownFiles, view, entries: rowsOf }, did)); } }, '');
      const all = view.days ? view.days.flatMap((d) => d.entries) : view.entries;
      const markable = new Set(all.map(entryKey));
      let allMarked = false;
      const allButton = h('button', { onclick: () => close(allMarked ? { markNone: true } : { markAll: true }) }, 'All');
      const count = () => { const n = [...st.marked].filter((k) => markable.has(k)).length; counter.textContent = `Act on ${n}`; counter.disabled = n === 0; allMarked = n > 0 && n === markable.size; allButton.textContent = allMarked ? 'None' : 'All'; }; // the marks this view shows: a view without a limit can hold more
      const writeView = async (from = null) => { try { return await agendaKey('write', { st, files: shownFiles, view, entries: rowsOf, show: showRow, pane, from }); } catch (e) { failure(e); beep(); return undefined; } };
      if (writeNext) { writeNext = false; setTimeout(() => { if (onTop()) writeView(); }); }
      const viewsButton = () => h('button', { onclick: async () => { const pick = await pickView(st.row === null ? null : rowsOf[st.row], shownFiles, () => writeView('‹ Views')); if (pick) close({ view: pick, keepRow: !!pick.set }); } }, 'Views');
      const colsFor = (kind, es, prefix = prefixOpts()) => phoneColumns(prefix.formats[kind === 'stuck' ? 'tags' : kind], es.map(slimLabel), prefix.icons);
      const cols = st.kind === 'blocks' ? null : colsFor(st.kind, all);
      const phoneRow = (c, e) => rowParts(c, e, prefixOpts().icons, e.late > 0 && !e.again && e.kind !== 'stamp' && !LOGGED.has(e.kind));
      const row = (e, c = cols, rules = rowRules) => { const dim = rules['org-agenda-dim-blocked-tasks'] && isBlockedEntry(shownFiles, e, dependencyRules()); if (dim && rules['org-agenda-dim-blocked-tasks'] === 'invisible') return null; const at = rowsOf.push(e) - 1; return h('button', { 'data-row': at, 'aria-current': st.row === at ? 'true' : null, class: `arow${st.row === at ? ' current' : ''}${e.graph || e.context?.length || (st.entryText !== null && e.file >= 0) ? ' habit' : ''}${dim ? ' blocked' : ''}${st.marking && st.marked.has(entryKey(e)) ? ' marked' : ''}`, 'aria-pressed': st.marking ? String(st.marked.has(entryKey(e))) : null, onclick: (ev) => {
        if (!st.marking && st.follow && e.file >= 0 && (st.row !== at || st.peek !== entryKey(e))) { showRow(at); return; } // with Follow on, a tap shows the entry, and a tap on the entry the pane shows goes to it
        if (!st.marking && pad.open() && st.row !== at) { showRow(at); return; } // with the keys out, a tap chooses what they act on, and a second tap goes to it
        if (!st.marking) { close({ jump: e }); return; }
        const k = entryKey(e);
        if (st.marked.has(k)) st.marked.delete(k); else st.marked.add(k);
        ev.currentTarget.classList.toggle('marked', st.marked.has(k)); ev.currentTarget.setAttribute('aria-pressed', String(st.marked.has(k))); count();
      } },
        phoneRow(c, slimLabel(e)),
        h('span', { class: 'atitle' }, [loggedPart(e)?.[2], e.todo ? keywordText(e.todo, rules).trim() : null, e.priority ? `[#${e.priority}]` : null, e.title].filter(Boolean).join(' ')),
        ((tags) => (tags ? h('span', { class: 'atags' }, tags) : null))(tagsText(shownTags(e, { stuck: 'tags', blocks: 'agenda' }[st.kind] ?? st.kind, rules, false))),
        e.graph ? h('span', { class: 'hbar', 'aria-label': 'habit graph' }, e.graph.map((r) => h('span', { class: r.face ? `hb habit-${r.face}` : 'hb' }, r.text))) : null,
        e.context?.length ? h('span', { class: 'actx', 'aria-label': 'matching lines' }, e.context.map((c) => h('span', { class: 'actxl' }, markSpans(c)))) : null,
        ((own) => (own.length ? h('span', { class: 'actx', 'aria-label': 'entry text' }, own.map((l) => h('span', { class: 'actxl' }, l || '\u00a0'))) : null))(st.entryText !== null && e.file >= 0 ? entryTextLines(shownFiles[e.file].text, e.line, st.entryText) : [])); };
      const daysBody = (days, c, rules) => days.flatMap((d) => [h('div', { class: `aday${d.today ? ' today' : ''}`, role: 'heading', 'aria-level': '3' }, d.head), ...d.rows.map((r) => (r.entry ? row(r.entry, c, rules) : h('div', { class: `agrid${r.text.includes(' now') ? ' now' : ''}` }, h('span', { class: 'agtime' }, r.text.trim().replace(/\.{6}.*$/, '') + (r.text.includes(' now') ? ' now' : '')), h('span', { class: 'agline' }))))]);
      const listBody = (es, c, rules) => (es.length ? es.map((e) => row(e, c, rules)) : [h('p', { class: 'aempty' }, 'No entries')]);
      const formatOf = (type) => ({ agenda: 'agenda', todo: 'todo', alltodo: 'todo', tags: 'tags', 'tags-todo': 'tags', stuck: 'tags', search: 'search' })[type];
      const body = st.kind === 'blocks'
        ? view.blocks.flatMap((bl) => [...(bl.separator ? [h('div', { class: 'asep', 'aria-hidden': 'true' }, /^(.)\1+$/u.test(bl.separator) ? bl.separator[0].repeat(300) : bl.separator)] : []), ...(bl.header ? [h('div', { class: 'aday', role: 'heading', 'aria-level': '3' }, bl.header)] : []), ...(bl.view.days ? daysBody(bl.view.days, colsFor('agenda', bl.view.days.flatMap((d) => d.entries), bl.prefix), bl.rules).concat(bl.report ? clockReportRows(scope, bl.view, close, bl.rules) : []) : listBody(bl.view.entries, colsFor(formatOf(bl.kind), bl.view.entries, bl.prefix), bl.rules))])
        : st.kind === 'agenda' ? daysBody(view.days, cols) : listBody(view.entries, cols);
      const nav = st.kind === 'agenda' ? [h('button', { 'aria-label': 'Earlier', onclick: () => close({ move: -1 }) }, h('span', { class: 'chev left' })), h('button', { 'aria-label': 'Later', onclick: () => close({ move: 1 }) }, h('span', { class: 'chev right' }))] : [];
      put(sheet, h('h2', {}, 'Agenda'),
        h('div', { class: 'abar' }, nav[0] ?? null, h('div', { class: `atitlebar${front.limited ? ' withtag' : ''}` }, h('span', { class: 'atext' }, `${view.title.replace(/:\s*$/, '')}${((f) => (filterActive(f) ? ` ${filterLabel(f)}` : ''))(st.kind === 'blocks' ? withPresets(st.filter, st.command) : st.filter)}`), front.limited ? h('button', { class: 'aonly', 'aria-label': `${front.limited} only; show all agenda files`, onclick: () => close({ lift: true }) }, `${front.limited} only`) : null), nav[1] ?? null),
        Object.assign(h('div', { class: 'abody', onscroll: (ev) => { st.scroll = ev.currentTarget.scrollTop; } }, ...body, ...(st.kind === 'agenda' && st.report ? clockReportRows(scope, view, close) : [])), st.kind === 'agenda' ? sidewaysSwipe((dir) => close({ move: dir })) : {}),
        (pane = agendaPane(st, shownFiles, openLink)).el,
        ...pad.parts,
        st.kind === 'agenda' ? h('div', { class: 'abar spans', ...pad.swipe }, ...SPANS.map(([v, l]) => h('button', { class: st.span === v ? 'primary' : '', onclick: () => close({ span: v }) }, l))) : null,
        h('div', { class: 'abar foot', ...pad.swipe },
          // each of them where the button is that it stands in for, so Mark and Done are one place and Views and Today stay
          ...(st.marking ? [allButton, h('button', { class: 'primary', onclick: () => close({ marking: false }) }, 'Done'), viewsButton(), counter, st.kind === 'agenda' ? h('button', { onclick: () => close({ today: true }) }, 'Today') : null]
            : [h('button', { onclick: async () => { if (await agendaFilterDialog(st, view)) close({ refresh: true }); } }, ...(filterActive(st.filter) ? ['Filter ', sign('●')] : ['Filter'])), h('button', { onclick: () => close({ marking: true }) }, 'Mark'),
              viewsButton(), h('button', { onclick: () => close({ calendar: true }) }, 'Calendar'), st.kind === 'agenda' ? h('button', { onclick: () => close({ today: true }) }, 'Today') : null])));
      pad.draw(); // now that the entries are known
      count();
      const scroller = sheet.querySelector('.abody');
      showRow = (at) => {
        sheet.querySelector('.arow.current')?.removeAttribute('aria-current');
        sheet.querySelector('.arow.current')?.classList.remove('current');
        st.row = at;
        const el = sheet.querySelector(`.arow[data-row="${at}"]`);
        el?.classList.add('current'); el?.setAttribute('aria-current', 'true');
        el?.scrollIntoView({ block: 'nearest' });
        if (st.follow && rowsOf[at]?.file >= 0) pane.show(rowsOf[at]);
      };
      const shownEntry = st.peek === null ? null : rowsOf.find((e) => e.file >= 0 && entryKey(e) === st.peek);
      if (shownEntry) pane.show(shownEntry); else st.peek = null;
      if (stays) {
        const dayOf = (e) => daysOf(view).find((d) => d.entries.includes(e))?.date.getTime() ?? null;
        const same = rowsOf.map((e, i) => [e, i]).filter(([e]) => entryKey(e) === stays.key);
        const again = same.find(([e]) => e.kind === stays.kind && dayOf(e) === stays.day) ?? same[0];
        st.row = again ? again[1] : null; stays = null;
      }
      if (back || st.row !== null) scroller.scrollTop = st.scroll; // before the first picture of it: a frame later the list would be seen at its top and then jump
      back = false;
      if (st.row !== null) { st.row = rowsOf.length ? Math.min(st.row, rowsOf.length - 1) : null; if (st.row !== null) showRow(st.row); }
      if (refreshing) { const waiting = refreshing; refreshing = null; waiting.then((got) => { if (got && sheet.isConnected && sheet === [...document.querySelectorAll('#layer .sheet')].pop()) close({ refresh: true, keepRow: true }); }); }
    }, { next: (v) => !(v.quit || v.menu || v.command || v.left || v.jump || v.view?.closeView) });
    keysOff?.();
    front.st = viewState();
    const was = st.row === null ? null : rowsOf[st.row];
    stays = act?.to ? act.to : was?.file >= 0 && act && !act.held && !act.keepRow && (act.refresh || act.reload || act.lift || act.view?.set) ? { key: entryKey(was), kind: was.kind, day: daysOf(view).find((d) => d.entries.includes(was))?.date.getTime() ?? null } : null;
    st.row = act && (act.held || act.keepRow || act.menu) ? st.row : null;
    const drop = act?.drop || act?.view?.closeView;
    if (drop) keptViews.delete(front.key);
    if (act?.quit || act?.view?.closeView) { // q goes back to the view this one was opened from; a closed view uncovers it, or else the one that was opened last
      viewTrail = viewTrail.filter((k) => keptViews.has(k) && k !== front.key);
      const next = viewTrail.pop() ?? (act.view?.closeView ? [...keptViews.keys()].pop() : undefined);
      if (sticky() && next !== undefined) { try { await show(next); } catch (e) { failure(e); return; } stays = null; continue; }
    }
    if (!act || act.quit || act.view?.closeView) { if (!sticky()) st.peek = null; return; }
    if (sticky() && (act.view?.open || act.view?.kind)) {
      const { set, open, ...want } = act.view;
      const key = open ?? viewKey({ ...st, keyword: null, todoOnly: false, ...want });
      if (key === front.key && open) { held = front.view; st.row = was ? rowsOf.indexOf(was) : null; stays = null; continue; }
      viewTrail = [...viewTrail.filter((k) => k !== key && k !== front.key), front.key];
      stays = null;
      if (keptViews.has(key)) { try { await show(key); } catch (e) { failure(e); return; } if (!open) message('Sticky Agenda buffer, use ‘r’ to refresh'); continue; }
      freshView();
      Object.assign(st, want);
      try { files = await agendaSources(false, true); } catch (e) { failure(e); return; }
      continue;
    }
    if (act.menu) { // C-c a over a view: the one picked opens in its place, and with nothing picked the view is back
      menuTrail = sticky() ? [...viewTrail.filter((k) => k !== front.key), front.key] : [];
      const mine = menuTrail;
      const did = await customAgenda();
      if (did || menuTrail === null) { menuTrail = null; return; }
      if (menuTrail !== mine && sticky()) { keptViews.set(front.key, front); viewTrail = []; } // sticky was turned on or off
      menuTrail = null;
      held = front.view; stays = null;
      continue;
    }
    if (act.command) { await invoke(act.command); return; }
    if (act.left) return; // a link led to a place in a file
    if (act.calendar) { await calendarScreen(); return; }
    if (act.view?.set) {
      const { archives, ...rest } = act.view.set;
      if (st.kind === 'blocks') { if ('log' in rest) st.custom.logged = true; for (const k of ['log', 'report']) if (k in rest) { st.custom[k] = rest[k]; delete rest[k]; } }
      Object.assign(st, rest);
      if (rest.follow === false) st.peek = null;
      if (archives !== undefined && archives !== st.archives) {
        st.archives = archives;
        try { files = await agendaSources(st.archives === 'all', true); } catch (e) { failure(e); return; }
        message({ null: 'No archives are included', trees: 'Trees with :ARCHIVE: tag are included', all: 'Trees with :ARCHIVE: tag and all active archive files are included' }[st.archives]);
      }
    }
    if (act.place && act.place !== st) st.custom.places.set(st.custom.at, act.place);
    if (act.view?.again) act.reload = true;
    if (act.held) held = act.held;
    else if (act.reload) { try { files = await agendaSources(st.archives === 'all', true); diary = await diaryData((st.kind === 'blocks' ? st.custom : st).diary ?? diaryOn()); } catch (e) { failure(e); return; } }
    else if (act.dates || act.moved) { const n = act.dates; for (let i = 0; i < Math.abs(n); i++) agendaMove(Math.sign(n), act.place); }
    else if (act.today) agendaToday(act.place);
    else if (act.move) agendaMove(act.move);
    else if (act.lift) liftLimit();
    else if (act.refresh) { /* the filter changed; the loop draws it again */ }
    else if (act.marking !== undefined) { st.marking = act.marking; if (!act.marking) st.marked.clear(); }
    else if (act.markNone) st.marked.clear();
    else if (act.markAll) for (const e of view.days ? view.days.flatMap((d) => d.entries) : view.entries) st.marked.add(entryKey(e));
    else if (act.acted) { st.marking = st.marking && st.marked.size > 0; try { files = await agendaSources(st.archives === 'all', true); diary = await diaryData(); } catch (e) { failure(e); return; } }
    else if (act.span) { // the new span is the one around the current row's day, else around today when it is shown, else around the first day
      const days = act.days ?? view.days;
      const place = act.place ?? st;
      const day = days?.find((d) => d.entries.includes(act.from)) ?? days?.find((d) => d.today) ?? days?.[0];
      const at = day?.date ?? place.anchor;
      place.span = act.span;
      place.anchor = weekly(act.span) ? weekOfDay(at) : act.span === 'month' ? new Date(Date.UTC(at.getUTCFullYear(), at.getUTCMonth(), 1)) : act.span === 'year' ? new Date(Date.UTC(at.getUTCFullYear(), 0, 1)) : at;
    }
    else if (act.view?.append) appendBlock(st, act.view.append);
    else if (act.view?.within) limitToEntry(st, shownFiles, act.view.within);
    else if (act.view?.only) { st.only = act.view.only; st.within = null; }
    else if (act.view?.lift) liftLimit();
    else if (act.view?.kind) { st.kind = act.view.kind; st.keyword = null; st.todoOnly = false; if (act.view.match !== undefined) st.match = act.view.match; if (act.view.words !== undefined) st.words = act.view.words; }
    else if (act.jump) {
      await jumpTo(shownFiles, act.jump, 'agenda', st.kind === 'search');
      return;
    }
  }
  } finally { frontView = null; dropLeaving(); }
}

/** Opens the heading of an agenda or calendar entry in the view in use; Back returns to `from`. */
async function jumpTo(files, e, from, onText = false) {
  leaveHere();
  places.push({ kind: from });
  showBack();
  const f = e.diary ? { id: session.state().buffers.find((b) => b.name === diaryFile())?.id ?? null, name: diaryFile() } : files[e.file];
  let id = f.id;
  if (id === null) {
    const opened = await openFile(f.name);
    if (!opened.ok) { failure(new Error(`${f.name} does not exist`)); return; }
    id = opened.id;
  }
  session.select(id);
  if (viewMode() === 'outline') { revealLine(e.line); placeAt(lineOffset(currentBuffer().text, e.line)); return; } // the view in use stays
  placeCursor(e.line);
  const at = from === 'agenda' && e.to === 'visit' && agendaState.kind === 'agenda' ? entryStamp(currentBuffer().text, e) : null; // RET: to the timestamp that put the entry there
  if (at) { placeOffset(at.at); return; }
  if (e.to === 'goto') { // TAB: to the title
    const h = analyze(currentBuffer().text).heads.find((x) => x.line === e.line);
    const row = currentBuffer().text.split('\n')[e.line] ?? '';
    const col = h ? /^\*+[ \t]*/.exec(row)[0].length + (h.todo ? row.replace(/^\*+[ \t]*/, '').match(new RegExp(`^${h.todo.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}[ \t]*`))?.[0].length ?? 0 : 0) : 0;
    const more = /^\[#[^\]]+\][ \t]*/.exec(row.slice(col));
    placeOffset(lineOffset(currentBuffer().text, e.line) + col + (more ? more[0].length : 0));
    return;
  }
  if (onText) { // a result of the search view puts point on the heading text, after the stars
    const row = currentBuffer().text.split('\n')[e.line] ?? '';
    const stars = /^\*+[ \t]*/.exec(row);
    if (stars) { const p = toShown(cur.proj, lineOffset(currentBuffer().text, e.line) + stars[0].length); editor.setSelectionRange(p, p); showCaret(p); renderModeLine(); }
  }
}

// ---- The calendar -----------------------------------------------------------------------------------

const calendarState = { y: null, m: null, day: null, marks: [], dots: { holiday: true, diary: true } };
const isoOf = (d) => d.toISOString().slice(0, 10);

/** A month to tap, with the year above it: { y, m }, or undefined. */
function pickMonth({ y, m }) {
  return panel((sheet, close) => {
    let year = y;
    const name = h('b', { class: 'myear', 'aria-live': 'polite' });
    const list = h('div', { class: 'months' });
    const draw = () => { name.textContent = String(year); list.replaceChildren(...MONTH_NAMES.map((n, i) => h('button', { class: year === y && i + 1 === m ? 'primary' : '', 'aria-label': `${n} ${year}`, onclick: () => close({ y: year, m: i + 1 }) }, n.slice(0, 3)))); };
    const step = (dir) => h('button', { 'aria-label': dir < 0 ? 'Year before' : 'Year after', onclick: () => { year += dir; draw(); } }, h('span', { class: `chev ${dir < 0 ? 'left' : 'right'}` }));
    draw();
    put(sheet, h('h2', {}, 'Go to month'), h('div', { class: 'yearrow' }, step(-1), name, step(1)), list);
  });
}

/** A whole number asked for as Emacs asks for one in the Calendar, with a default; undefined when the question is left. It asks again until the number is in the range. */
async function askNumber(prompt, given, ok, title) {
  for (;;) {
    const t = await askText({ prompt: `${prompt}${given === null ? '' : ` (default ${given})`}:`, title: `${title}: ${prompt}`, inputMode: 'numeric', future: given === null ? [] : [String(given)] });
    if (t === undefined) return undefined;
    const n = t.trim() === '' ? given : /^-?\d+$/.test(t.trim()) ? Number(t) : null;
    if (n !== null && ok(n)) return n;
    beep();
  }
}
/** The year, the month and, for g d, the day, one question after another as in Emacs; the defaults are today's. */
async function askCalendarDate(withDay) {
  const now = dayParts(todayDate());
  const title = withDay ? 'Go to date' : 'Go to month';
  const y = await askNumber('Year (>0)', now.y, (n) => n > 0, title);
  if (y === undefined) return undefined;
  let m = 0;
  while (m === 0) {
    const t = await askText({ prompt: `Month name (default ${MONTH_NAMES[now.m - 1]}):`, title, require: true, wordComplete: true, future: [MONTH_NAMES[now.m - 1]],
      complete: (s) => (s === '' ? [] : MONTH_NAMES.filter((n) => n.toLowerCase().startsWith(s.toLowerCase())).map((n) => ({ label: n, value: n }))) });
    if (t === undefined) return undefined;
    m = t === '' ? now.m : MONTH_NAMES.indexOf(t) + 1;
    if (m === 0) { message('[No match]', true); beep(); }
  }
  if (!withDay) return { y, m };
  const last = daysIn(y, m);
  const d = await askNumber(`Day (1-${last})`, y === now.y && m === now.m ? now.d : null, (n) => n >= 1 && n <= last, title);
  return d === undefined ? undefined : { y, m, d };
}
/** What the keys of the Calendar that ask something ask for: { to } or { month }, with { say } for the message; {} when the question is left. From the Emacs view's keyboard they are Emacs's questions, else a sheet. */
async function calendarAnswer(command) {
  if (command === 'goto-date') {
    if (promptsBelow()) { const to = await askCalendarDate(true); return to ? { to } : {}; }
    const stamp = await askStamp('', true, false, todayDate(), '', 'Go to date');
    const m = stamp ? /(\d{4})-(\d\d)-(\d\d)/.exec(stamp).slice(1).map(Number) : null;
    return m ? { to: { y: m[0], m: m[1], d: m[2] } } : {};
  }
  if (command === 'other-month') { const month = promptsBelow() ? await askCalendarDate(false) : await pickMonth(calendarState); return month ? { month } : {}; }
  const now = dayParts(todayDate());
  if (command === 'goto-day-of-year') {
    const y = await askNumber('Year (>0)', now.y, (n) => n > 0, 'Go to day of the year');
    if (y === undefined) return {};
    const last = daysIn(y);
    const n = await askNumber(`Day number (+/- 1-${last})`, Math.round((Date.UTC(now.y, now.m - 1, now.d) - Date.UTC(now.y, 0, 0)) / 86400000), (k) => k !== 0 && Math.abs(k) <= last, 'Go to day of the year');
    if (n === undefined) return {};
    const to = dayOfYear(y, n);
    return { to, say: sayDayOfYear(to) };
  }
  if (command === 'goto-iso-week' || command === 'goto-iso-date') {
    const y = await askNumber('ISO calendar year (>0)', isoWeek(now).y, (n) => n > 0, 'Go to week');
    if (y === undefined) return {};
    const week = await askNumber(`ISO calendar week (1-${isoWeeks(y)})`, null, (n) => n >= 1 && n <= isoWeeks(y), 'Go to week');
    if (week === undefined) return {};
    const day = command === 'goto-iso-week' ? 1 : await askNumber('ISO day (1-7)', null, (n) => n >= 1 && n <= 7, 'Go to week');
    if (day === undefined) return {};
    const to = isoDate(y, week, day);
    return { to, say: sayIsoDate(to) };
  }
  return {};
}

/** A month to look at: a dot under each day that has something in the agenda files, and the entries of the day you tap. */
const dayParts = (d) => ({ y: d.getUTCFullYear(), m: d.getUTCMonth() + 1, d: d.getUTCDate() });
async function calendarScreen() {
  const t = todayDate();
  calendarState.y ??= t.getUTCFullYear(); calendarState.m ??= t.getUTCMonth() + 1; calendarState.day ??= isoOf(t);
  let files;
  try { files = await agendaSources(false, true); } catch (e) { failure(e); return; }
  placeForWeather(); // the saved forecast, so the diary line shows without the Agenda having been opened
  let diary = await diaryData();
  const keymapHere = createKeymap(CALENDAR_KEYS);
  const dateOf = () => { const [yy, mm, dd] = calendarState.day.split('-').map(Number); return { y: yy, m: mm, d: dd }; };
  const { marks } = calendarState;
  const NO_MARK = 'No mark set in this buffer';
  const go = (at) => { calendarState.y = at.y; calendarState.m = at.m; calendarState.day = isoOf(new Date(Date.UTC(at.y, at.m - 1, at.d))); };
  const scroll = (k) => go(scrollDate(dateOf(), k, dayParts(t))); // the chosen day comes along, as the cursor does in Emacs
  try {
  for (;;) {
    const { y, m } = calendarState;
    placeForSun();
    const view = agenda(files, { start: new Date(Date.UTC(y, m - 1, 1)), span: 'month', today: todayDate(), now: null, timeGrid: false, diary, contacts: contactOpts() });
    const byDay = new Map(view.days.map((d) => [isoOf(d.date), d.entries]));
    const hol = new Map();
    for (const x of holidayList(y, m, holidayOpts())) { const k = `${x.y}-${String(x.m).padStart(2, '0')}-${String(x.d).padStart(2, '0')}`; hol.set(k, [...(hol.get(k) ?? []), x.name]); }
    let keysOff = null;
    const act = await panel((sheet, close) => {
      sheet.classList.add('full', 'calendar');
      let busy = false;
      const press = async (chord) => {
        const got = keymapHere.press(chord);
        if (got.kind === 'prefix') { message(got.echo); return; }
        if (got.kind === 'none') { message(got.echo ?? `${chord} is undefined`, true); beep(); return; }
        const here = { 'negative-argument': () => invoke(got.command), 'execute-command': () => invoke(got.command), holidays: () => holidaysAround(new Date(`${calendarState.day}T00:00:00Z`)), moon: () => moonAround(new Date(`${calendarState.day}T00:00:00Z`)),
          'holiday-here': () => message(sayHolidays(dateOf(), hol.get(calendarState.day) ?? [])),
          'diary-view': () => {
            const a = argValue(argState); argState = NO_ARG;
            const n = a === null ? 1 : a.num ?? a.list;
            if (n < 1) return undefined;
            if (!diaryFile()) throw new Error('Set the diary file first (Settings, Emacs, Diary)');
            const first = dateOf();
            const shown = agenda([], { start: new Date(Date.UTC(first.y, first.m - 1, first.d)), span: n, today: todayDate(), now: null, timeGrid: false, diary });
            const some = diaryDays(shown.days.map((d) => { const on = dayParts(d.date); return { at: on, holidays: holidayList(on.y, on.m, holidayOpts()).filter((x) => x.y === on.y && x.m === on.m && x.d === on.d).map((x) => x.name), entries: d.entries.filter((e) => e.diary && !e.holiday).map((e) => [e.clock || e.time, e.title].filter(Boolean).join(' ')) }; }));
            if (some.none) { message(some.none); return undefined; }
            return showText('Diary', some.text);
          },
          'say-day-of-year': () => message(sayDayOfYear(dateOf())), 'say-iso-date': () => message(sayIsoDate(dateOf())),
          'count-days': () => { const mark = marks[0]; if (!mark) throw new Error(NO_MARK); const n = daysBetween(mark, dateOf()); message(`Region has ${n} day${n === 1 ? '' : 's'} (inclusive)`); } }[got.command]; // these leave the Calendar as it is
        if (here) { message(''); busy = true; try { await here(); } catch (e) { failure(e); beep(); } finally { busy = false; } return; }
        const a = argValue(argState);
        argState = NO_ARG;
        message('');
        busy = true;
        try {
          if (got.command === 'set-mark' && a === null) { marks.unshift(dateOf()); marks.length = Math.min(marks.length, 16); message('Mark set'); return; }
          if (got.command === 'set-mark' || got.command === 'exchange-mark') { const to = (got.command === 'set-mark' ? markPop : markSwap)(marks, dateOf()); if (!to) throw new Error(NO_MARK); close({ to }); return; }
          if (got.command === 'diary-file' || got.command.startsWith('insert:')) {
            if (!diaryFile()) { message('Set the diary file first (Settings, Emacs, Diary)', true); return; }
            const kind = got.command.slice(7);
            if (got.command === 'diary-file') close({ write: null });
            else if (promptsBelow()) { const line = await diaryStart(kind, dateOf(), marks[0], a !== null); if (line !== null) close({ write: line }); }
            else if (await diaryEntryDialog(new Date(`${calendarState.day}T00:00:00Z`), kind, a !== null)) close({ again: true }); // tapped: a sheet asks for the text, and the Calendar stays
            return;
          }
          const dots = { 'mark-holidays': { holiday: true }, 'mark-diary': { diary: true }, unmark: { holiday: false, diary: false } }[got.command];
          if (dots) { Object.assign(calendarState.dots, dots); if (got.command !== 'unmark') message(`Marking ${dots.holiday ? 'holidays' : 'diary entries'}...done`); close({ redraw: true }); return; }
          if (got.command === 'redraw') { close({ redraw: true }); return; }
          const answer = await calendarAnswer(got.command); dismissed = false; close({ key: got.command, n: a === null ? 1 : a.num ?? a.list, ...answer }); } catch (e) { failure(e); beep(); } finally { busy = false; }
      };
      keysOff = sheetKeys({ onTop: () => sheet.isConnected && sheet === [...document.querySelectorAll('#layer .sheet')].pop(), table: CALENDAR_KEYS, map: keymapHere, busy: () => busy, press });
      const pad = keyPad('calendar', CALENDAR_PAD, { press, busy: () => busy });
      const two = (n) => String(n).padStart(2, '0');
      const cell = (c) => {
        const iso = `${c.y}-${two(c.m)}-${two(c.d)}`;
        const here = (byDay.get(iso) ?? []).filter((e) => !e.quiet);
        const marks = [here.some((e) => e.birthday) ? 'birthday' : null, hol.has(iso) || here.some((e) => e.holiday) ? 'holiday' : null, here.some((e) => !e.birthday && !e.holiday) ? 'other' : null].filter((k) => k && calendarState.dots[k === 'holiday' ? 'holiday' : 'diary']);
        return h('button', { class: `day${c.other ? ' other' : ''}${iso === isoOf(t) ? ' today' : ''}${iso === calendarState.day ? ' on' : ''}`, 'aria-label': dayName(c.y, c.m, c.d), ...(marks.length ? { 'aria-description': marks.join(', ') } : {}), onclick: () => close({ day: iso }) },
          h('span', { class: 'dn' }, String(c.d)), h('span', { class: 'marks' }, ...marks.map((k) => h('i', { class: k }))));
      };
      const picked = byDay.get(calendarState.day) ?? [];
      const holidays = (hol.get(calendarState.day) ?? []).map((n) => ({ category: 'Diary', title: n, tags: [], holiday: true }));
      const cols = phoneColumns(prefixOpts().formats.agenda, [...holidays, ...picked], prefixOpts().icons);
      const phoneRow = (c, e) => rowParts(c, e, prefixOpts().icons, e.late > 0 && !e.again && e.kind !== 'stamp');
      const row = (e) => h(e.holiday ? 'div' : 'button', { class: `arow${e.holiday ? ' holiday' : ''}`, ...(e.holiday ? {} : { onclick: () => close({ jump: e }) }) },
        phoneRow(cols, e),
        h('span', { class: 'atitle' }, [e.todo, e.priority ? `[#${e.priority}]` : null, e.title].filter(Boolean).join(' ')),
        e.tags.length ? h('span', { class: 'atags' }, `:${e.tags.join(':')}:`) : null);
      put(sheet, h('h2', {}, 'Calendar'),
        h('div', { class: 'abar' }, h('button', { 'aria-label': 'Earlier', onclick: () => close({ move: -1 }) }, h('span', { class: 'chev left' })), h('div', { class: 'atitlebar' }, `${MONTH_NAMES[m - 1]} ${y}`), h('button', { 'aria-label': 'Later', onclick: () => close({ move: 1 }) }, h('span', { class: 'chev right' }))),
        Object.assign(h('div', { class: 'abody' },
          h('div', { class: 'cal' }, ...['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'].map((n) => h('span', { class: 'dow' }, n)), ...weeksOf(monthGrid(y, m)).map(cell)),
          h('div', { class: 'aday' }, dayHead(new Date(`${calendarState.day}T00:00:00Z`), rulesNow())),
          ...(picked.length || holidays.length ? [...holidays, ...picked].map(row) : [h('p', { class: 'aempty' }, 'Nothing on this day')])), sidewaysSwipe((dir) => close({ move: dir }))),
        ...pad.parts,
        h('div', { class: 'abar foot', ...pad.swipe }, h('button', { onclick: () => close({ agenda: true }) }, 'Agenda'), h('button', { onclick: () => close({ today: true }) }, 'Today')));
    }, { next: (v) => v.key !== 'quit' && !v.jump && v.write === undefined });
    keysOff?.(); // none when the sheet did not open
    if (!act || act.key === 'quit') return;
    if (act.write !== undefined) { try { await openDiary(act.write); } catch (e) { failure(e); beep(); } return; }
    if (act.again) diary = await diaryData();
    if (act.key === 'sun') {
      const o = sunPlace();
      if (o) message(`${dateLabel(dateOf())}: ${sunriseSunset(dateOf(), o)}`);
    } else if (act.move) scroll(act.move);
    else if (act.to) { go(act.to); if (act.say) message(act.say); }
    else if (act.month) go(dateInMonth({}, act.month.y, act.month.m, dayParts(t)));
    else if (scrollOf(act.key ?? '') !== null) scroll(scrollOf(act.key, act.n));
    else if (/:/.test(act.key ?? '')) go(moveDate(dateOf(), act.key, act.n));
    else if (act.today || act.key === 'today') { calendarState.y = t.getUTCFullYear(); calendarState.m = t.getUTCMonth() + 1; calendarState.day = isoOf(t); }
    else if (act.day) { calendarState.day = act.day; const [yy, mm] = act.day.split('-').map(Number); calendarState.y = yy; calendarState.m = mm; }
    else if (act.agenda || act.key === 'agenda') { if (sticky()) freshView(); viewTrail = []; agendaState.kind = 'agenda'; agendaState.span = 'day'; agendaState.anchor = new Date(`${calendarState.day}T00:00:00Z`); await agendaScreen({ files, diary }); return; }
    else if (act.jump) { await jumpTo(files, act.jump, 'calendar'); return; }
  }
  } finally { dropLeaving(); }
}


// ---- Contacts ---------------------------------------------------------------------------------------------------------------------

const contactState = { query: '', row: null };
/** The contacts a search matches: a name (an Emacs regexp, any case) or a #tag, or both. */
function contactMatches(all, text) {
  const tag = /(?:^|\s)#(\S+)/.exec(text)?.[1] ?? '';
  // key:value keeps the contacts with a field whose text holds the value (email:example.org)
  const props = [...text.matchAll(/(?:^|\s)([A-Za-z][\w-]*):(\S+)/g)].map((m) => ({ key: m[1], value: m[2] }));
  const name = text.replace(/(?:^|\s)#\S+/g, ' ').replace(/(?:^|\s)[A-Za-z][\w-]*:\S+/g, ' ').trim();
  return findContacts(all, { name, tag, props, regexp: (x) => emacsRegexp(x, true) });
}
const contactDetail = (c) => c.fields.filter((f) => ['EMAIL', 'PHONE', 'CELL', 'EMAIL_WORK', 'EMAIL_HOME'].includes(f.key)).slice(0, 2).map((f) => f.values[0]).join(' · ');

/** View, Contacts (org-contacts): the contacts of Settings, Emacs, Contacts files, searched by name or #tag; a tap opens the card. */
async function contactsScreen(query) {
  if (!contactNames().length) { message('Settings, Emacs, Contacts files or Agenda files names the files that hold your contacts', true); return; }
  if (query !== undefined) contactState.query = query;
  for (;;) {
    let files;
    try { files = await contactSources(); } catch (e) { failure(e); return; }
    const all = listContacts(files);
    let keysOff = null;
    const act = await panel((sheet, close) => {
      sheet.classList.add('full', 'agenda');
      let shown = [];
      const keymapHere = createKeymap(CONTACT_KEYS);
      /** Highlights a contact and brings it into view. */
      const mark = (i) => { contactState.row = i; [...list.querySelectorAll('.crow')].forEach((el, k) => { el.classList.toggle('current', k === i); if (k === i) { el.setAttribute('aria-current', 'true'); el.scrollIntoView({ block: 'nearest' }); } else el.removeAttribute('aria-current'); }); };
      let busy = false;
      const press = async (chord) => {
        const got = keymapHere.press(chord);
        if (got.kind === 'none') { message(got.echo ?? `${chord} is undefined`, true); beep(); return; }
        const a = argValue(argState);
        const n = a === null ? 1 : a.num ?? a.list;
        message('');
        if (got.command === 'execute-command') { busy = true; try { await invoke(got.command); } finally { busy = false; } return; }
        argState = NO_ARG;
        if (got.command === 'quit') close();
        else if (got.command === 'redo') close({ again: true });
        else if (got.command === 'filter') search.focus();
        else if (!shown.length) beep();
        else if (got.command === 'next' || got.command === 'previous') {
          const to = (contactState.row ?? (n > 0 && got.command === 'next' ? -1 : 0)) + (got.command === 'next' ? n : -n);
          if (to < 0 || to >= shown.length) beep();
          mark(Math.max(0, Math.min(shown.length - 1, to)));
        } else if (contactState.row === null) beep();
        else close({ [got.command === 'goto' ? 'goto' : 'card']: shown[contactState.row] });
      };
      keysOff = sheetKeys({ onTop: () => sheet.isConnected && sheet === [...document.querySelectorAll('#layer .sheet')].pop(), table: CONTACT_KEYS, map: keymapHere, busy: () => busy, press });
      const list = h('div', { class: 'abody' });
      const pad = keyPad('contacts', CONTACT_PAD, { press: (key) => (key === '✎' ? close({ add: true }) : press(key)), busy: () => busy, able: (k) => !k.entry || shown.length > 0 });
      const search = h('input', { class: 'cfind', value: contactState.query, placeholder: 'Name, #tag, email:text', 'aria-label': 'Search contacts', autocapitalize: 'off', spellcheck: 'false', autocomplete: 'off' });
      const draw = () => {
        contactState.query = search.value;
        const found = contactMatches(all, search.value);
        shown = found;
        list.replaceChildren(...found.map((c) => h('button', { class: 'arow crow', onclick: () => close({ card: c }) },
          h('span', { class: 'ctop' }, h('span', { class: 'atitle' }, c.title), c.tags.length ? h('span', { class: 'atags' }, `:${c.tags.join(':')}:`) : null),
          contactDetail(c) ? h('span', { class: 'csub' }, contactDetail(c)) : null)),
        h('p', { class: 'aempty' }, all.length ? `${found.length} of ${all.length} ${all.length === 1 ? 'contact' : 'contacts'}` : 'No contacts in these files'));
        pad.draw();
      };
      search.addEventListener('input', () => { contactState.row = null; draw(); });
      search.addEventListener('keydown', (e) => {
        const chord = chordOf({ key: e.key, ctrl: e.ctrlKey, meta: e.altKey || e.metaKey, shift: e.shiftKey });
        if (e.key === 'Enter') { e.preventDefault(); search.blur(); if (shown.length && contactState.row === null) mark(0); } // the search is done: the next keys are for the list
        else if (CONTACT_FIELD_KEYS.includes(chord)) { e.preventDefault(); press(chord); }
      });
      put(sheet, h('h2', {}, 'Contacts'), h('div', { class: 'abar' }, search), list, ...pad.parts);
      draw();
      if (contactState.row !== null) mark(Math.min(contactState.row, shown.length - 1));
    });
    keysOff?.();
    if (!act) return;
    if (act.again) continue;
    if (act.goto) { await visitLine(act.goto.file, act.goto.line); return; }
    if (act.add) { await contactEdit(null, files); continue; }
    const r = await contactCard(act.card);
    if (r === 'edit') await contactEdit(act.card, files);
    else if (r === 'delete') await contactDelete(act.card);
    else if (r === 'goto') { await visitLine(act.card.file, act.card.line); return; }
  }
}

/** Whether contact photos are drawn (serita-contact-photos, on unless turned off); a photo at a web address still needs Fetch remote images. */
const contactPhotos = () => setting('serita-contact-photos') !== 'nil';
/** A matching body line as nodes, the matched words in <mark>. */
function markSpans({ text, spans }) {
  const out = []; let at = 0;
  for (const [a, b] of spans) { if (a > at) out.push(text.slice(at, a)); out.push(h('mark', {}, text.slice(a, b))); at = b; }
  if (at < text.length) out.push(text.slice(at));
  return out;
}
/** Whether agenda search lists the body lines that match under each entry (serita-agenda-search-context, off by default as in Emacs). */
const searchContext = () => setting('serita-agenda-search-context') === 't';
const PHOTO_KEYS = new Set(['PHOTO', 'ICON', 'AVATAR']);
/** The picture of a contact: an <img> for its PHOTO, ICON or AVATAR (a data: address, a web address, or a file next to the contacts file), or null. */
function contactPhoto(c) {
  if (!contactPhotos()) return null;
  for (const f of c.fields) {
    if (!PHOTO_KEYS.has(f.key)) continue;
    let v = f.value.trim();
    const link = /^\[\[([^\]]*)\](?:\[[^\]]*\])?\]$/.exec(v);
    if (link) v = link[1];
    v = v.replace(/^file:/, '').replace(/::.*$/s, '');
    const img = h('img', { class: 'cphoto', alt: `Photo of ${c.title}` });
    if (/^data:image\//i.test(v)) { img.src = v; return img; }
    if (/^https?:/i.test(v)) { if (!remoteImages()) continue; img.src = v; return img; }
    if (!isImagePath(v)) continue;
    const st = images.get(imageName(v, c.file));
    const poll = (n) => { if (st.state === 'ready') img.src = st.url; else if (st.state === 'loading' && n < 40) setTimeout(() => poll(n + 1), 150); };
    poll(0);
    return img;
  }
  return null;
}

/** Long-pressing `el` copies `text`; the click that ends the press is then ignored (returns a function telling whether it was). */
function copyOnLongPress(el, text) {
  let timer = null;
  let fired = false;
  const stop = () => { clearTimeout(timer); timer = null; };
  el.addEventListener('pointerdown', () => { fired = false; stop(); timer = setTimeout(() => { fired = true; app.clipboard.write(text).then(() => message('Copied'), () => message('Could not copy to the clipboard', true)); }, 500); });
  for (const t of ['pointerup', 'pointerleave', 'pointercancel', 'pointermove']) el.addEventListener(t, stop);
  el.addEventListener('contextmenu', (e) => e.preventDefault());
  return () => { const was = fired; fired = false; return was; };
}

/** Adds Show more / Show less under each `.clamp` value of `root` that the four-line cap cuts off. */
function addShowMore(root) {
  for (const el of root.querySelectorAll('.clamp')) {
    if (el.scrollHeight <= el.clientHeight + 1) continue;
    const more = h('button', { class: 'cmore', onclick: () => { const open = el.classList.toggle('open'); more.textContent = open ? 'Show less' : 'Show more'; } }, 'Show more');
    el.after(more);
  }
}

/** The card of a contact: its fields, a tap on an e-mail address, phone number, address or link using it; a tap on any other value, or a long press on any, copies it. */
function contactCard(c) {
  const use = (f, v) => {
    const kind = f.key.startsWith('EMAIL') ? 'mailto:' : /^(PHONE|CELL|LANDLINE|WORK_PHONE|HOME_PHONE|FAX)$/.test(f.key) ? 'tel:' : f.key.startsWith('ADDRESS') ? 'map' : f.key === 'URL' ? 'url' : null;
    if (/^data:/i.test(v)) return h('span', { class: 'cval' }, 'Embedded image');
    const copy = () => app.clipboard.write(v).then(() => message('Copied'), () => message('Could not copy to the clipboard', true));
    if (!kind) { const el = h('span', { class: 'cval clamp copy' }, v); const was = copyOnLongPress(el, v); el.addEventListener('click', () => { if (!was()) copy(); }); return el; }
    const target = kind === 'map' ? `https://www.openstreetmap.org/search?query=${encodeURIComponent(v)}` : kind === 'url' ? v : kind === 'tel:' ? `tel:${v.replace(/[^\d+]/g, '')}` : `mailto:${v}`;
    const el = h('button', { class: `cval link${kind === 'url' ? ' ell' : ' clamp'}` }, v);
    const was = copyOnLongPress(el, v);
    el.addEventListener('click', () => { if (!was()) app.links.open(target).catch(failure); });
    return el;
  };
  const row = (f) => h('div', { class: `item cfield${f.values.some((v) => v.includes('\n')) ? ' tall' : ''}` }, h('span', { class: 'meta' }, f.label),
    h('span', { class: 'cvals' }, ...f.values.map((v) => use(f, v)),
      (f.key === 'BIRTHDAY' || f.key === 'ANNIVERSARY') && !isContactDate(f.value) ? h('span', { class: 'cwarn' }, 'Not a date the agenda reads') : null));
  // Only the fields that hold something, in the order orderKeys gives (a stable sort of the fields by their keys)
  const shown = c.fields.filter((f) => f.value.trim());
  const sorted = (fs) => { const order = orderKeys(fs.map((f) => f.key)); return [...fs].sort((x, y) => order.indexOf(x.key) - order.indexOf(y.key)); };
  const known = sorted(shown.filter((f) => !f.extra));
  const extra = shown.filter((f) => f.extra);
  return panel((sheet, close) => {
    put(sheet, h('h2', {}, h('button', { class: 'cname', onclick: () => close('goto') }, c.title)), contactPhoto(c),
      h('div', { class: 'list' }, ...known.map(row)),
      extra.length ? h('p', { class: 'cap' }, 'Other properties') : null,
      extra.length ? h('div', { class: 'list' }, ...extra.map(row)) : null,
      c.body ? h('pre', { class: 'cbody clamp' }, c.body) : null,
      c.tags.length ? h('p', { class: 'cap' }, `Tags: ${c.tags.join(' ')}`) : null,
      c.fields.length || c.body ? null : h('p', { class: 'aempty' }, 'No fields yet'),
      h('div', { class: 'row' }, h('button', { onclick: () => close('back') }, '‹ Contacts'), h('button', { onclick: () => close('edit') }, 'Edit'), h('button', { class: 'danger', onclick: () => close('delete') }, 'Delete')));
    addShowMore(sheet);
  });
}

/** The form for a contact, or a new one: the name and a box for each field. Saving writes the file's buffer; the file is saved as any other. */
async function contactEdit(c, files) {
  // A new contact starts with the common fields; a contact shows the fields it holds (the rest come from Add field), the note and photo last
  const keys = c ? [] : [...COMMON_KEYS];
  for (const f of c?.fields ?? []) if (!keys.includes(f.key) && f.key !== 'N' && f.value.trim()) keys.push(f.key); // every field the contact has, whether the book names it or not (N is the name)
  keys.splice(0, keys.length, ...orderKeys(keys));
  const inputs = new Map();
  let nameInput;
  let target = c?.file ?? files[0]?.name;
  const old = (key) => (c?.fields ?? []).filter((f) => f.key === key).map((f) => f.value).join(', ');
  const done = await panel((sheet, close) => {
    const rows = h('div', { class: 'cform' });
    const addRow = (key) => {
      const long = key === 'NOTE' || old(key).includes('\n');
      const input = h(long ? 'textarea' : 'input', { ...(long ? { rows: 3 } : {}), value: old(key), autocapitalize: 'off', spellcheck: 'false', autocomplete: 'off', 'aria-label': fieldLabel(key), inputmode: key.startsWith('EMAIL') ? 'email' : /PHONE|CELL|LANDLINE|FAX/.test(key) ? 'tel' : 'text' });
      input.value = old(key); // a textarea shows its value only when it is set as a property
      inputs.set(key, input);
      rows.append(h('label', { class: 'field' }, h('span', { class: 'cap' }, fieldLabel(key)), input));
    };
    nameInput = h('input', { value: c?.title ?? '', autocapitalize: 'words', spellcheck: 'false', autocomplete: 'off', 'aria-label': 'Name' });
    rows.append(h('label', { class: 'field' }, h('span', { class: 'cap' }, 'Name'), nameInput));
    keys.forEach(addRow);
    put(sheet, h('h2', {}, c ? 'Edit contact' : 'New contact'), rows,
      h('div', { class: 'row' }, h('button', { onclick: async () => { const rest = FIELD_KEYS.filter((k) => !inputs.has(k)); const k = await choose('Add field', rest.map((x) => ({ label: fieldLabel(x), value: x }))); if (k) { addRow(k); for (const x of orderKeys([...inputs.keys()])) rows.append(inputs.get(x).parentElement); inputs.get(k).focus(); } } }, 'Add field'),
        h('button', { onclick: () => close(undefined) }, 'Cancel'), h('button', { class: 'primary', onclick: () => { if (!nameInput.value.trim()) { message('Enter a name', true); return; } close(true); } }, 'Save')));
  });
  if (!done) return;
  if (!c && files.length > 1) {
    target = await choose('Save the contact in', files.map((f) => ({ label: f.name, value: f.name })));
    if (!target) return;
  }
  try {
    const b = await bufferFor(target);
    if (!b) throw new Error(`${target} does not exist`);
    const title = nameInput.value.trim();
    const values = Object.fromEntries([...inputs].map(([k, i]) => [k, i.value]));
    if (c) session.apply(b.id, { text: updateContact(b.text, c, { title, values }) });
    else session.apply(b.id, { text: addContact(b.text, { title, layout: exportChoice.layout === 'flat' ? 'flat' : 'tree', fields: Object.entries(values) }) });
    message(`${c ? 'Changed' : 'Added'} ${title} in ${target}; Save keeps it`);
  } catch (e) { failure(e); }
}

/** org-contacts-export-as-vcard: the contacts of every contacts file as a vCard file. */
async function exportContactsVcard() {
  if (!contactNames().length) { message('Settings, Emacs, Contacts files or Agenda files names the files that hold your contacts', true); return; }
  try {
    const text = (await contactSources()).map((f) => exportVcard(f.text, { style: exportChoice.layout, version: exportChoice.vcard })).join('');
    if (!text) { message('No contacts to export', true); return; }
    if (await app.files.save('contacts.vcf', new Blob([text], { type: 'text/vcard' }))) message('Exported contacts.vcf');
  } catch (e) { failure(e); }
}

async function contactDelete(c) {
  if (await ask('Delete contact', `${c.title} leaves ${c.file}.`, [{ label: 'Cancel', value: false }, { label: 'Delete', value: true, primary: true }]) !== true) return;
  try {
    const b = await bufferFor(c.file);
    if (b) { session.apply(b.id, { text: deleteContact(b.text, c) }); message(`Deleted ${c.title}; Save keeps it`); }
  } catch (e) { failure(e); }
}

/** The Filter button: by tag, category, effort or regexp, typed as Emacs's / commands take them; Clear removes them all. */
async function agendaFilterDialog(st, view, which = null) {
  const f = st.filter;
  const v = which ?? await choose('Filter', [
    { label: 'Tag', meta: filterLabel({ ...noFilter(), tags: f.tags }) || null, value: 'tags' }, { label: 'Category', meta: filterLabel({ ...noFilter(), category: f.category }) || null, value: 'category' },
    { label: 'Effort', meta: f.effort ? `${f.effort.op}${f.effort.minutes} min` : null, value: 'effort' }, { label: 'Regexp', meta: filterLabel({ ...noFilter(), regexp: f.regexp }) || null, value: 'regexp' },
    { label: 'Top headline', meta: filterLabel({ ...noFilter(), top: f.top }) || null, value: 'top' },
    ...(filterActive(f) ? [{ label: 'Clear all filters', value: 'clear' }] : []),
  ], { back: '‹ Agenda' });
  if (v === undefined || v === BACK) return false;
  if (v === 'clear') { st.filter = noFilter(); return true; }
  if (v === 'top') { // org-agenda-filter-by-top-headline: the entries under one top-level heading, or all the others; the same choice again removes it
    const shown = (view.days ? view.days.flatMap((d) => d.entries) : view.entries).filter((e) => e.top && e.file >= 0);
    const tops = [...new Map(shown.map((e) => [`${e.file}:${e.top.line}`, e])).values()];
    if (!tops.length) { message('No entries to filter'); return false; }
    const pick = await choose('Top headline', tops.map((e) => ({ label: e.top.title, meta: e.category, value: e })));
    if (pick === undefined) return false;
    const how = await choose(pick.top.title, [{ label: 'Show only entries under it', value: false }, { label: 'Hide entries under it', value: true }]);
    if (how === undefined) return false;
    const same = f.top && f.top.file === pick.file && f.top.line === pick.top.line && !!f.top.strip === how;
    st.filter = { ...f, top: same ? null : { file: pick.file, line: pick.top.line, title: pick.top.title, strip: how } };
    return true;
  }
  const help = { tags: 'Tags to keep (+work) or hide (-home), separated by spaces. Empty removes the tag filter.', category: 'A category to keep (+calls) or hide (-calls).',
    effort: 'An effort limit such as <1:00, >0:30 or =2:00. Empty removes it.', regexp: 'An Emacs regexp the line must match (+rent) or must not match (-rent).' }[v];
  const typed = await askText({ prompt: `${v === 'tags' ? 'Tag' : v === 'category' ? 'Category' : v === 'effort' ? 'Effort' : 'Regexp'}:`, title: `Filter by ${v === 'tags' ? 'tag' : v}`, help, ok: 'Filter' });
  if (typed === undefined) return false;
  try { st.filter = { ...f, [v]: v === 'effort' ? (typed.trim() ? parseEffort(typed) : null) : parseSigned(typed) }; return true; } catch (e) { failure(e); return false; }
}

/** The day `n` days after today, or `n` weekdays (C-u B S). */
function scatterDay(n, weekdays) {
  const d = todayDate();
  while (n > 0) { d.setUTCDate(d.getUTCDate() + 1); if (!weekdays || d.getUTCDay() % 6 !== 0) n--; }
  return d;
}

/** The actions on the marked entries (Emacs: B): each is done to every entry in the order marked, and the rest of the lines are kept in step. */
/** `stamp` with the repeater and the warning period of the entry's own date, as C-c C-s and C-c C-d leave them. */
function withSuffix(text, line, keyword, stamp) {
  const own = /((?: (?:\+\+|\.\+|\+|--|-)\d+[hdwmy])+)[>\]]/.exec(planningStamp(text, line, keyword) ?? '')?.[1];
  return !own || / (?:\+\+|\.\+|\+|--|-)\d+[hdwmy]/.test(stamp) ? stamp : `${stamp.slice(0, -1)}${own}>`;
}
async function bulkAction(st, files, view, prefix = null) {
  const all = view.days ? view.days.flatMap((d) => d.entries) : view.entries;
  const byKey = new Map(all.map((e) => [entryKey(e), e]));
  const marked = [...st.marked].map((k) => byKey.get(k)).filter((e) => e && !e.diary && e.kind !== 'sexp');
  if (!marked.length) return false;
  const words = [...new Set(files.flatMap((f) => { const a = analyze(f.text); return [...a.todo.open, ...a.todo.done]; }))];
  // The letters are those of B in Emacs's agenda (conformance 0.1.252); Priority is Serita's own and has none
  const actions = [['t', 'TODO state', 'todo'], ['+', 'Add tag', 'tag+'], ['-', 'Remove tag', 'tag-'], ['', 'Priority', 'priority'], ['s', 'Schedule', 'schedule'], ['d', 'Deadline', 'deadline'], ['$', 'Archive', 'archive'],
    ['A', 'Archive to sibling', 'sibling'], ['r', 'Refile', 'refile'], ['S', 'Scatter', 'scatter'], ['f', 'Run a function', 'function']].map(([key, label, value]) => ({ ...(key ? { key, meta: key } : {}), label, value }));
  let what = 'keep';
  while (what === 'keep') {
    what = await choose(`${marked.length} marked`, [...actions, { key: 'p', meta: 'p', label: st.keepMarks ? 'Keep marks: on' : 'Keep marks: off', value: 'keep' }]);
    if (what === 'keep') st.keepMarks = !st.keepMarks;
  }
  if (what === undefined) return false;
  let edit;
  if (what === 'todo') {
    const state = await choose('TODO state', [...words.map((w) => ({ label: w, value: w })), { label: 'None', value: '' }]);
    if (state === undefined) return false;
    if (state) edit = async (t, l) => { const r = await changeState(t, l, state); return { text: r?.text ?? t, finished: r?.finished }; };
    else edit = (t, l) => { let cur = t; for (let i = 0; i < 30; i++) { const hd = analyze(cur).heads.find((x) => x.line === l); if ((hd?.todo ?? '') === state) break; cur = cycleTodo(cur, l, 1, tagsColumn()).text; } return { text: cur }; };
  } else if (what === 'tag+' || what === 'tag-') {
    const typed = await askText({ prompt: 'Tag:', title: what === 'tag+' ? 'Add tag' : 'Remove tag', ok: 'Set' });
    if (typed === undefined || !typed.trim()) return false;
    const tag = typed.trim();
    if (!/^[\p{L}\p{N}_@#%]+$/u.test(tag)) { message('Tags can have letters, digits and _ @ # %', true); return false; }
    edit = (t, l) => { const tags = analyze(t).heads.find((x) => x.line === l).tags; return setTags(t, l, what === 'tag+' ? [...new Set([...tags, tag])] : tags.filter((x) => x !== tag), tagsColumn()); };
  } else if (what === 'priority') {
    const p = await choose('Priority', [...(applyPriorityRange(), priorityList()).map((x) => ({ label: x, value: x })), { label: 'None', value: '' }]);
    if (p === undefined) return false;
    edit = (t, l) => setPriority(t, l, p === '' ? null : p, tagsColumn());
  } else if (prefix && (what === 'schedule' || what === 'deadline')) edit = (t, l) => removePlanning(t, l, what === 'schedule' ? 'SCHEDULED' : 'DEADLINE'); // C-u takes the date away (conformance 0.1.253 ag-*)
  else if (what === 'schedule' || what === 'deadline') {
    // org-agenda-bulk-action s and d: one answer for every marked entry; "++2d" moves each entry's own date by that much (the Org manual)
    const kw = what === 'schedule' ? 'SCHEDULED' : 'DEADLINE';
    const stamp = await askStamp(kw, true, false, null, '', '', null, true);
    if (stamp === null) return false;
    if (/^\+\+/.test(stamp.typed.trim())) {
      edit = (t, l) => {
        try { const d = readDate(stamp.typed, planningDate(t, l, kw) ?? todayDate()); return setPlanning(t, l, kw, withSuffix(t, l, kw, formatStamp(d.date, { time: d.time, until: d.until, active: true }))); } catch (e) { failure(e); return { text: t, line: l }; }
      };
    } else edit = (t, l) => setPlanning(t, l, kw, withSuffix(t, l, kw, stamp.stamp));
  } else if (what === 'function') {
    // org-agenda-bulk-action f: the function runs once for each marked entry, with the cursor at the start of its heading in its file
    const typed = await askText({ prompt: 'Function:', title: 'Run a function', ok: 'Run', historyKey: 'function', help: 'A function of the init file, or a lambda. It runs at the heading of each marked entry.' });
    if (typed === undefined || !typed.trim()) return false;
    try {
      const lisp = makeLisp(readForms(initResult.functions ?? ''), { onMessage: (m) => message(m) });
      const form = readForms(typed)[0];
      if (form?.sym && !lisp.fboundp(form.sym)) throw new Error(`Symbol's function definition is void: ${form.sym}`);
      const f = form?.sym ? form : lisp.evaluate(form);
      edit = (t, l) => { lisp.setBuffer(t, lineOffset(t, l) + 1); lisp.funcall(f, []); return { text: lisp.bufferText() }; };
    } catch (e) { failure(e); return false; }
  }
  let target = null; let rsettings = null;
  if (what === 'refile') {
    // org-agenda-bulk-action r: one target for every marked entry; each goes under it as its last child
    try {
      rsettings = parseRefileSettings(refileText() || DEFAULT_REFILE);
      const cname = files[marked[0].file].name;
      const targets = listTargets(files.map((f) => ({ name: f.name, text: f.text, id: f.id })), rsettings, { current: cname, agenda: agendaFileNames() });
      if (!targets.length) { message('No refile targets', true); return false; }
      target = await choose('Refile to', targets.map((x) => ({ label: x.label, meta: files.length > 1 ? x.file : null, value: x })));
      if (!target) return false;
    } catch (e) { failure(e); return false; }
  }
  let days = 0;
  if (what === 'scatter') {
    const typed = await askText({ prompt: `Scatter tasks across how many ${prefix ? 'weekdays' : 'days'} (default 7):`, title: 'Scatter', ok: 'Scatter', help: 'Empty is 7.' });
    if (typed === undefined) return false;
    days = Number(typed.trim() || 7);
    if (!Number.isInteger(days) || days < 1) { message('Enter a whole number of days, 1 or more', true); return false; }
  }
  // moving a subtree below the ones after it leaves their lines alone, so each file goes from its last marked heading to its first
  const pending = marked.map((e) => ({ file: e.file, line: e.line })).sort((a, b) => (what === 'sibling' ? a.file - b.file || b.line - a.line : 0));
  const raws = pending.map((p) => files[p.file].text.split('\n')[p.line]);
  let done = 0;
  const finished = []; // the repeating tasks that were done, and are open again
  const texts = files.map((f) => f.text);
  const created = [];
  for (let i = 0; i < pending.length; i++) {
    const { file, line } = pending[i];
    const before = texts[file];
    let after;
    if (what === 'archive') {
      const f = files[file];
      const loc = archiveLocationOf(before, line, archiveLocation());
      const archName = loc.slice(0, loc.indexOf('::')).replace('%s', f.name);
      const r = archiveSubtree(before, line, { fileName: f.name, category: f.category, location: loc, now: localNow(), archiveText: created.find((c) => c.file === archName)?.text ?? (await bufferFor(archName))?.text ?? null, column: tagsColumn(), markDone: archiveMarkDone(), contextInfo: archiveContext(), reverse: archiveReversed(), inheritTags: archiveInheritedTags() });
      after = r.text;
      if (r.archive) { const c = created.find((x) => x.file === r.archive.file); if (c) c.text = r.archive.text; else created.push({ file: r.archive.file, text: r.archive.text }); }
    } else if (what === 'refile') {
      try {
        const fobjs = files.map((f, k) => ({ name: f.name, text: texts[k], id: f.id }));
        const cur = listTargets(fobjs, rsettings, { current: files[file].name, agenda: agendaFileNames() }).find((x) => x.label === target.label && x.file === target.file);
        if (!cur) throw new Error('Invalid target location');
        const ti = files.findIndex((f) => f.name === cur.file);
        const r = refile(before, line, cur, { otherText: ti === file ? null : texts[ti], reverse: rsettings.reverse, copy: rsettings.keep, column: tagsColumn() });
        if (ti !== file) texts[ti] = r.otherText;
        after = r.text;
      } catch (e) { failure(e); break; }
    } else if (what === 'sibling') after = archiveToSibling(before, line, { now: localNow(), column: tagsColumn(), heading: setting('org-archive-sibling-heading') || 'Archive' }).text;
    else if (what === 'scatter') after = setPlanning(before, line, 'SCHEDULED', withSuffix(before, line, 'SCHEDULED', formatStamp(scatterDay(1 + Math.floor(Math.random() * days), prefix !== null), { time: false, active: true }))).text;
    else try { const r = await edit(before, line); after = r.text; if (r.finished) finished.push([marked[i], r.finished]); } catch (e) { failure(e); return false; } // a function that fails changes nothing
    texts[file] = after;
    const grew = after.split('\n').length - before.split('\n').length;
    if (what === 'refile') {
      // the lines of the entries still to do moved: find each by its own heading line, nearest to where it was
      for (let j = i + 1; j < pending.length; j++) {
        const lines = texts[pending[j].file].split('\n'); let best = -1;
        for (let k = 0; k < lines.length; k++) if (lines[k] === raws[j] && (best < 0 || Math.abs(k - pending[j].line) < Math.abs(best - pending[j].line))) best = k;
        if (best >= 0) pending[j].line = best;
      }
    } else if (grew) for (const p of pending) if (p.file === file && p.line > line) p.line += grew;
    done++;
  }
  for (const [i, f] of files.entries()) {
    if (texts[i] === f.text) continue;
    let id = f.id;
    if (id === null) { const opened = await openFile(f.name); if (!opened.ok) { failure(new Error(`${f.name} does not exist`)); continue; } id = opened.id; }
    session.apply(id, { text: texts[i] });
  }
  for (const c of created) { const b = await bufferFor(c.file); if (b) session.apply(b.id, { text: c.text }); else session.createFile(c.file, c.text); }
  st.marked.clear();
  if (st.keepMarks && !['archive', 'sibling', 'refile'].includes(what)) pending.forEach((p) => st.marked.add(entryKey(p)));
  message(`Acted on ${done} entries${st.keepMarks ? ' (kept marked)' : ''}`);
  return { what, finished, last: [...marked].sort((x, y) => x.file - y.file || x.line - y.line).at(-1) };
}

const unique = (xs) => [...new Set(xs)];

// ---- Narrowing (C-x n s, C-x n w) ----------------------------------------------------------------------

/**
 * What each buffer is narrowed to: a heading line, for its subtree, or {from, after} for an element or a block: its first line and how many lines follow it.
 * Narrowing leaves the lines outside out of the Emacs view, as folding does.
 */
const narrowed = new Map();

/** `hidden` with every line outside the buffer's narrowed subtree added. Narrowing ends when its heading is gone. */
function withoutOutsideNarrowing(id, a, hidden) {
  if (!narrowed.has(id)) return hidden;
  const w = narrowRange(id, a);
  if (!w) { narrowed.delete(id); return hidden; }
  const out = new Set(hidden);
  for (let i = 0; i < a.nodes.length; i++) if (i < w.from || i >= w.to) out.add(i);
  return out;
}

/** The lines the buffer is narrowed to, or null when it is not narrowed. */
function narrowRange(id, a) {
  const w = narrowed.get(id);
  if (w?.from !== undefined) { const to = a.nodes.length - w.after; return to > w.from ? { from: w.from, to } : null; }
  const hd = a.heads.find((x) => x.line === narrowed.get(id));
  return hd ? { from: hd.line, to: hd.end } : null;
}

/** C-x n s: narrows to the subtree the cursor is in. */
function narrowToSubtree() {
  const hd = enclosingHead();
  if (!hd) { beforeFirstHeadline(); return; }
  narrowed.set(currentBuffer().id, hd.line);
  render();
}

/** C-x n e and C-x n b: narrows to the element or the block the cursor is in. */
function narrowToPart(part, none) {
  const { text, id } = currentBuffer();
  if (!part) { message(none, true); beep(); return; }
  const hd = cur.a.heads.find((x) => x.line === part.from && x.end === part.to);
  narrowed.set(id, hd ? hd.line : { from: part.from, after: cur.a.nodes.length - part.to });
  render();
  const at = cursorOffset();
  const first = lineOffset(text, part.from);
  if (at < first) placeOffset(first);
}

/**
 * The tool row's button: widens when the buffer is narrowed, otherwise narrows to a subtree. In the Emacs view that is the subtree the cursor is in;
 * in the Document view the marked row's, and without a mark the heading is asked for, as for the other commands.
 */
async function toggleNarrow() {
  const b = currentBuffer();
  if (narrowed.has(b.id)) { widen(); return; }
  if (viewMode() !== 'outline') { narrowToSubtree(); return; }
  const at = godControl.head();
  const line = at !== null ? outlineTarget.headingAbove(at) : await pickHeading();
  if (line === undefined) return;
  if (line === null) { beforeFirstHeadline(); return; }
  await withFocus({ line }, () => narrowToSubtree());
  message(`Narrowed to ${cur.a.heads.find((x) => x.line === line)?.title ?? 'the subtree'}`);
}

/** C-x n w: shows the whole buffer again. */
function widen() {
  if (!narrowed.delete(currentBuffer().id)) return;
  const at = viewMode() === 'text' ? cursorOffset() : null;
  render();
  if (at !== null) placeOffset(at);
}

/** M-TAB: completes the tag, #+ keyword, #+OPTIONS key, #+STARTUP value, TODO keyword, property name or entity at the cursor. A sole match is inserted; otherwise the longest shared prefix is, and the rest are listed. */
async function completeAtPoint() {
  if (viewMode() !== 'text') { message('The Document view has no cursor; use the Emacs view', true); return; }
  const b = currentBuffer();
  const at = cursorOffset();
  const r = completionAt(b.text, at, { tags: unique(cur.a.heads.flatMap((x) => x.tags ?? [])), todo: [...cur.a.todo.open, ...cur.a.todo.done] });
  if (!r || r.candidates.length === 0) { message('No match'); return; }
  const put = (str) => { runEdit((t) => ({ text: t.slice(0, r.from) + str + t.slice(r.to) })); placeOffset(r.from + str.length); r.to = r.from + str.length; };
  const w = completeWith(r);
  if (w && w.length > r.to - r.from && b.text.startsWith(w.slice(r.to - r.from).trimEnd(), r.to)) { message('Sole completion'); return; } // what it would add is there already
  if (r.candidates.length === 1) { if (b.text.slice(r.from, r.to) === w) message('Sole completion'); else put(w); return; }
  if (w.length > r.to - r.from) put(w);
  const pick = await choose('Completions', r.candidates.map((c) => ({ label: c, value: c })));
  if (pick) put(pick);
}

// ---- Heading motion, COMMENT and structure templates ----------------------------------------------------

/** C-c C-n, C-c C-p, C-c C-f, C-c C-b and C-c C-u: moves the cursor to another heading. */
function headingMotion(how, dir = 1) {
  if (viewMode() !== 'text') { message('The Document view has no cursor; use the Emacs view', true); return; }
  try {
    const r = headingTarget(how, dir, kindAtCursor().line + (afterLastLine() ? 1 : 0), argN() ?? 1);
    if (r.edge) goTo(r.edge === 'end' ? editor.value.length : 0); else if (r.line >= cur.a.nodes.length) goTo(editor.value.length); else placeCursor(r.line);
    if (r.error) { message(r.error, true); beep(); }
  } catch (e) { failure(e); }
}

/** Where a heading motion goes from a line: { line }, or { edge } at the top or bottom of the buffer. */
function headingTarget(how, dir, line, n = 1) {
  const heads = cur.a.heads;
  if (how === 'visible') return visibleHeading(heads, hiddenLines(cur.a.foldables, currentBuffer().folds), line, dir, n);
  if (how === 'same') return sameLevelHeading(heads, line, dir, n);
  return upHeading(heads, line, n);
}

/** What the heading and element keys do in the Document view's god-mode: the row to go to, { edge } at an end of the buffer, or { error }. */
function outlineMotion(command, line) {
  const text = currentBuffer().text;
  try {
    if (command === 'next-visible-heading') return headingTarget('visible', 1, line);
    if (command === 'previous-visible-heading') return headingTarget('visible', -1, line);
    if (command === 'forward-heading-same-level') return headingTarget('same', 1, line);
    if (command === 'backward-heading-same-level') return headingTarget('same', -1, line);
    if (command === 'up-heading') return headingTarget('up', 1, line);
    const r = (command === 'forward-element' ? forwardElement : backwardElement)(text, lineOffset(text, line));
    if (r.error) return { error: r.error };
    return { line: text.slice(0, r.pos).split('\n').length - 1 };
  } catch (e) { return { error: e.message }; }
}

/** Org's message when a command needs a heading and the cursor is above the first one. */
function beforeFirstHeadline() {
  message(`Before first headline at position ${cursorOffset() + 1} in buffer ${currentBuffer().title}`, true);
}
/** The same for the commands that look for the heading by going back over it: they leave the cursor at the start of the line (conformance 0.1.258 cut-tree, archive-sibling). */
function noHeadingBack() {
  beforeFirstHeadline();
  if (!sheetFocus && viewMode() === 'text') placeOffset(lineOffset(currentBuffer().text, lineAt(cur.proj, focusPoint()) + (afterLastLine() ? 1 : 0)));
}

/** C-c ;: toggles COMMENT on the heading the cursor is in. */
function toggleCommentHere() {
  const hd = enclosingHead();
  if (!hd) { beforeFirstHeadline(); return; }
  runEdit((t) => toggleComment(t, hd.line, hd.todo));
}

/** C-c C-,: asks for a block type and wraps the selected lines in it, or inserts an empty block at the cursor. */
async function structureTemplateHere() {
  if (viewMode() !== 'text') { message('The Document view has no cursor; use the Emacs view', true); return; }
  const marked = editor.selectionStart !== editor.selectionEnd || markOf().active ? regionPM() : null;
  const region = marked !== null && marked.point !== marked.mark;
  const from = region ? Math.min(marked.point, marked.mark) : null;
  const to = region ? Math.max(marked.point, marked.mark) : null;
  const at = cursorOffset();
  const type = await choose('Select a structure template', STRUCTURE_TEMPLATES.map(([key, text]) => ({ key, label: `${key}  ${text}`, value: text })));
  if (!type) return;
  const r = runEdit((t) => structureTemplate(t, type, region ? { at, from, to } : { at }));
  if (r) { placeOffset(r.point); markOf().active = false; paintOverlay(); }
}

// ---- Structure commands, the Document view's taps, and the keys ------------------------------------

const lineOffset = (text, line) => {
  let i = 0;
  for (let n = 0; n < line; n++) {
    const j = text.indexOf('\n', i);
    if (j < 0) return text.length;
    i = j + 1;
  }
  return i;
};

/** Puts the cursor at the start (or end) of a line of the real text, in the Emacs view. */
function placeCursor(line, atEnd = false) {
  const b = currentBuffer();
  const at = atEnd ? Math.max(lineOffset(b.text, line), lineOffset(b.text, line + 1) - (line + 1 < b.text.split('\n').length ? 1 : 0)) : lineOffset(b.text, line);
  const p = toShown(cur.proj, at);
  editor.setSelectionRange(p, p);
  showCaret(p);
  renderModeLine();
}

/** Runs an edit on the current buffer; its folds move with the lines. */
/** A heading's text as it is shown: a link by its description. */
const linkText = (t) => t.replace(/\[\[([^\]]*)\](?:\[([^\]]*)\])?\]/g, (_, to, text) => text ?? to);
/** Where an offset of `before` is in `after`: kept before the first change, moved by the change's size after the last, at the change's start inside it. */
function followOffset(before, after, off) {
  const max = Math.min(before.length, after.length);
  let head = 0;
  while (head < max && before.charCodeAt(head) === after.charCodeAt(head)) head++;
  let tail = 0;
  while (tail < max - head && before.charCodeAt(before.length - 1 - tail) === after.charCodeAt(after.length - 1 - tail)) tail++;
  if (off <= head) return off;
  if (off >= before.length - tail) return off + after.length - before.length;
  return head + Math.min(off - head, after.length - tail - head);
}

/** Changes the text of a buffer, which may be the one on the screen; the cursor stays at the same place in the text. */
function applyFollowing(id, text) {
  if (viewMode() !== 'text' || currentBuffer().id !== id) { session.apply(id, { text }); return; }
  const was = currentBuffer().text; const at = cursorOffset();
  session.apply(id, { text });
  markFollows(was, text);
  placeOffset(followOffset(was, text, at));
}

/** A property, log or clock drawer that a command made starts folded, as in Emacs (conformance 0.1.262 t01012, t01291). */
function foldNewDrawers(before, after) {
  const drawers = (a, t) => { const rows = t.split('\n'); return a.drawers.filter((d) => a.heads.length).map((d) => ({ line: d.line, key: `${rows[a.heads.findLast((x) => x.line < d.line)?.line ?? -1] ?? ''}\n${rows[d.line].trim()}` })); };
  if ((after.match(/^[ \t]*:END:/gim)?.length ?? 0) <= (before.match(/^[ \t]*:END:/gim)?.length ?? 0)) return;
  const had = new Map();
  for (const d of drawers(analyze(before), before)) had.set(d.key, (had.get(d.key) ?? 0) + 1);
  const fresh = drawers(analyze(after), after).filter((d) => { const n = had.get(d.key) ?? 0; had.set(d.key, n - 1); return n <= 0; });
  if (fresh.length) session.setFolds(shownId, { ...currentBuffer().folds, ...Object.fromEntries(fresh.map((d) => [d.line, 'all'])) });
}
/** Folds every drawer in the subtree of a heading. */
function foldDrawersUnder(line) {
  const a = analyze(currentBuffer().text); const h = a.heads.find((x) => x.line === line);
  const under = h ? a.drawers.filter((d) => d.line > h.line && d.line < h.end) : [];
  if (under.length) session.setFolds(shownId, { ...currentBuffer().folds, ...Object.fromEntries(under.map((d) => [d.line, 'all'])) });
}
/** TABs in a row on an empty item: { text, line, first }, its line before the first of them. */
let emptyRow = null;
/** TAB, S-TAB and C-u TAB on a heading or an item with nothing in it yet (org-cycle-level-after-item/entry-creation): its next level. Says whether it was one. */
function cycleEmpty() {
  if (setting('org-cycle-level-after-item/entry-creation') === 'nil' || viewMode() !== 'text' || sheetFocus || bufferMode() !== 'org') return false;
  const text = currentBuffer().text; const { line, kind } = kindAtCursor();
  if (kind !== 'heading' && kind !== 'item') return false;
  const start = lineOffset(text, line); const col = cursorOffset() - start;
  const row = emptyRow?.text === text && emptyRow.line === line ? emptyRow : null;
  const own = text.slice(start).split('\n', 1)[0];
  let r;
  try { r = kind === 'heading' ? cycleEmptyHeading(text, line, col) : cycleEmptyItem(text, line, row?.first ?? null); } catch (e) { failure(e); beep(); return true; }
  if (!r) return false;
  if (r.text === text) return true;
  runEdit(() => ({ text: r.text }));
  const is = r.text.split('\n')[line];
  const before = lists.info(own); const after = lists.info(is);
  const to = kind === 'heading' ? (col === own.length || cur.a.heads.find((x) => x.line === line)?.todo ? is.length : 0)
    : r.anew ? is.length : before?.ordered && before.bullet !== after?.bullet && col >= before.indent && col < before.bulletEnd ? after.bulletEnd : lists.itemColumn(own, is, col);
  placeOffset(lineOffset(r.text, line) + to);
  if (kind === 'item') emptyRow = { text: r.text, line, first: row?.first ?? own };
  return true;
}

function runEdit(fn) {
  const b = currentBuffer();
  lastCycle = null;
  try {
    const r = fn(b.text);
    if (r) {
      // the cursor stays at the same place in the text, though the edit added or removed lines above it
      const at = viewMode() === 'text' && r.text !== undefined && r.text !== b.text ? cursorOffset() : null;
      session.apply(b.id, r);
      if (r.text !== undefined && r.text !== b.text) { markFollows(b.text, r.text); if (!r.open) foldNewDrawers(b.text, r.text); }
      if (at !== null) { const to = followOffset(b.text, r.text, at); if (to !== at) placeOffset(to); }
    }
    return r;
  } catch (e) { failure(e); return null; }
}

/** The cursor is on the empty line below the last line break. */
const afterLastLine = () => !sheetFocus && viewMode() === 'text' && editor.selectionStart === editor.value.length && editor.value.endsWith('\n');
/** The line at the cursor and what it is: a heading, a list item, or neither. */
let sheetFocus = null;
/** Runs `fn` with a sheet's target (a heading, cell or item of the Document view) standing in for the cursor, so one implementation of each command serves both views. */
async function withFocus(at, fn) {
  const prev = sheetFocus;
  sheetFocus = at;
  try { return await fn(); } finally { sheetFocus = prev; }
}

const kindAtCursor = () => {
  const line = sheetFocus ? sheetFocus.line : lineAt(cur.proj, focusPoint());
  if (!sheetFocus && afterLastLine()) return { line, kind: null }; // the empty line after the last one is not that line
  return { line, kind: cur.a.heads.some((x) => x.line === line) ? 'heading' : cur.a.items.some((x) => x.line === line) ? 'item' : cur.a.drawers.some((x) => x.line === line) ? 'drawer' : null };
};

/** The table line the cursor is on and its column, or null. Table lines inside blocks are not table lines. */
const tableHere = () => {
  if (afterLastLine()) return null; // the empty line below a table at the end of the text is not a part of it
  const line = sheetFocus ? sheetFocus.line : lineAt(cur.proj, focusPoint());
  const t = cur.a.nodes[line]?.type;
  if (t !== 'table-row' && t !== 'table-rule') return null;
  return { line, col: sheetFocus ? sheetFocus.col ?? 0 : cursorOffset() - lineOffset(currentBuffer().text, line) };
};

/** The table commands that move or align first apply the formulas again to a row marked # (Org says so in the echo area). */
let fieldFresh = null; // the field TAB, S-TAB or RET has just moved to: the first character typed there replaces it
function tableEditAuto(fn) {
  let said = null;
  tableEdit((t, l, c) => {
    const a = tblcmd.autoRecalc(t, l); said = a.message ?? null;
    const r = fn(a.text, l, c);
    // org-table-automatic-realign nil: the keys that move between fields leave the table's layout alone
    return fn !== table.align && setting('org-table-automatic-realign') === 'nil' ? table.unaligned(t, r) : r;
  });
  if (said) message(said);
  fieldFresh = fn !== table.align && viewMode() === 'text' ? { text: currentBuffer().text, at: cursorOffset() } : null;
}

/** M-SPC's last step, for the next one. */
let spacing = null;
/** The place `n` words away from `p`. */
const wordFrom = (text, p, n) => { let at = p; for (let i = 0; i < Math.abs(n); i++) at = (n > 0 ? forwardWord : backwardWord)(text, at); return at; };

/** C-c C-x d: a drawer at the cursor or around the region; C-u inserts the entry's properties drawer. */
async function insertDrawerHere() {
  if (arg !== null) { COMMANDS['insert-property-drawer'](); return; }
  const name = await askText({ prompt: 'Drawer:', title: 'Insert drawer', help: 'The name of the drawer, such as NOTES.', ok: 'Insert' });
  if (name === undefined) return;
  const region = markOf().active ? regionPM() : null;
  if (name.trim() === '') { message('Invalid drawer name', true); beep(); return; }
  const r = insertDrawer(currentBuffer().text, name.trim(), region ? Math.min(region.point, region.mark) : cursorOffset(), region ? Math.max(region.point, region.mark) : null);
  if (r.error) { message(r.error, true); beep(); return; }
  markOf().active = false;
  runEdit(() => ({ text: r.text, open: true }));
  placeOffset(r.pos);
}

/** M-s o: the lines of the buffer that match a regexp, in the read-only *Occur* tab; RET there goes to the line. */
const OCCUR_TITLE = '*Occur*';
let occurs = null;
async function occurHere() {
  const b = currentBuffer();
  const typed = await askText({ prompt: 'List lines matching regexp:', title: 'List matching lines', help: 'An Emacs regexp.', ok: 'List', historyKey: 'occur' });
  if (typed === undefined || typed === '') return;
  await occurList([b.id], typed);
}
/** C-c a /: the lines that match in the agenda files and in org-agenda-text-search-extra-files. */
async function occurAgenda() {
  const typed = await askText({ prompt: 'List lines matching regexp:', title: 'List lines of the agenda files', help: 'An Emacs regexp.', ok: 'List', historyKey: 'occur' });
  if (!typed) return;
  await occurFiles(typed);
}
async function occurFiles(typed) {
  try { const files = await agendaSources(false, true); occurList([...files, ...await searchExtraSources(files)].map((f) => f.name).reverse(), typed); /* the last file first, as Emacs lists them (conformance 0.1.262 t00022) */ } catch (e) { failure(e); }
}
/** A place the list has lines of: a buffer's id, or the name of a file, which may not be open. */
const occurSource = (at) => session.state().buffers.find((x) => (typeof at === 'number' ? x.id : x.name) === at);
/** The list of the lines that match, made or made again. `from` holds buffer ids, or the names of files. */
async function occurList(from, typed, how = {}) {
  let r; const many = typeof from[0] !== 'number';
  try {
    const files = [];
    for (const at of from) { const b = occurSource(at); files.push(b ? { title: b.title, text: b.text } : { title: shortName(at), text: (await agendaText(at)).text }); }
    r = occurIn(files, typed, how);
  } catch (e) { failure(e); return; }
  const name = how.name ?? typed;
  const searched = `Searched ${from.length} buffer${from.length === 1 ? '' : 's'}`;
  if (r.text === null) { message(`${searched}; no matches for "${name}"`); return; }
  occurs = { from, many, rows: r.rows, text: r.text, regexp: typed, how, editing: false };
  leaveHere();
  session.openReadOnly(OCCUR_TITLE, r.text, { passing: true });
  render();
  message(`${searched}; ${r.matches} match${r.matches === 1 ? '' : 'es'} for "${name}"`);
}
/** g in *Occur*: the search again, in the buffer as it is now. */
async function occurAgain() {
  if (!occurs.many && !occurSource(occurs.from[0])) { message('The buffer of these lines is closed', true); return; }
  await occurList(occurs.from, occurs.regexp, occurs.how); placeOffset(0);
}
const isOccur = (b) => Boolean(b) && b.title === OCCUR_TITLE && b.name === null && occurs !== null;
/** e in *Occur*: its lines can be edited, and each change goes to the line it stands for at once; C-c C-c ends it (the Emacs manual, Other Search Commands). */
async function occurEdit(on) {
  const b = currentBuffer();
  if (!isOccur(b)) { message('This is for the *Occur* tab', true); return; }
  if (occurs.editing === on) return;
  if (on && occurs.many) { // the files of the lines are opened, since each change goes to them at once
    for (const i of new Set(occurs.rows.filter(Boolean).map((x) => x.file))) if (!occurSource(occurs.from[i])) { const o = await openFile(occurs.from[i]); if (!o.ok) { failure(new Error(`${occurs.from[i]} does not exist`)); return; } }
    if (session.state().current !== b.id) session.select(b.id);
    render();
  }
  occurs.editing = on;
  occurs.text = b.text;
  session.setReadOnly(b.id, !on);
  message(on ? 'Editing: C-c C-c ends it' : 'The lines are a list again');
}
/** What was typed in *Occur* goes to its file; the title, the line numbers and the number of lines stay as they are. */
let occurBusy = false;
function occurSync() {
  const b = currentBuffer();
  if (occurBusy || !isOccur(b) || !occurs.editing || b.text === occurs.text) return;
  occurBusy = true;
  try { occurApply(b); } finally { occurBusy = false; }
}
function occurApply(b) {
  const was = occurs.text.split('\n'); const now = b.text.split('\n');
  const number = (l) => /^ *\d+:/.exec(l)?.[0] ?? null;
  const changed = now.map((l, i) => i).filter((i) => now[i] !== was[i]);
  const place = (i) => occurs.rows[i] ?? null;
  const sourceOf = (i) => (place(i) ? occurSource(occurs.from[place(i).file]) : null);
  const kept = (i) => number(was[i]) !== null && number(now[i]) === number(was[i]);
  const first = changed.find((i) => place(i)) ?? null;
  const why = changed.some((i) => place(i) && !sourceOf(i)) ? 'The buffer of these lines is closed'
    : changed.some((i) => sourceOf(i)?.readOnly) ? 'Text is read-only in its buffer'
      : now.length !== was.length || first === null || !changed.every((i) => place(i) && kept(i)) ? 'Text is read-only here'
        : changed.some((i) => sourceOf(i).text.split('\n')[place(i).line] !== was[i].slice(number(was[i]).length)) ? 'The line changed in its buffer; list the matches again' : null;
  if (why) {
    const at = Math.min(cursorOffset(), occurs.text.length);
    session.setText(b.id, occurs.text); queueMicrotask(() => placeOffset(at)); message(why, true); beep(); occurs.refused = why; return;
  }
  const texts = new Map();
  for (const i of changed) {
    const { id, text } = sourceOf(i);
    if (!texts.has(id)) texts.set(id, text.split('\n'));
    texts.get(id)[place(i).line] = now[i].slice(number(now[i]).length);
  }
  occurs.text = b.text;
  for (const [id, lines] of texts) session.setText(id, lines.join('\n'));
}
/** RET, o and C-c C-c in *Occur*: to the first match on the line's own line in its buffer; a file that is not open is opened. */
async function occurVisit() {
  const b = currentBuffer();
  const place = occurs?.rows[b.text.slice(0, cursorOffset()).split('\n').length - 1];
  const from = place ? occurs.from[place.file] : null;
  let id = place ? occurSource(from)?.id : undefined;
  if (!place || (id === undefined && !occurs.many)) { message('No occurrence on this line', true); return; }
  leaveHere();
  if (id === undefined) { const o = await openFile(from); if (!o.ok) { failure(new Error(`${from} does not exist`)); return; } id = o.id; }
  session.select(id); render(); revealLine(place.line); placeAt(lineOffset(currentBuffer().text, place.line) + place.col);
}
/** In *Occur*: RET goes to the first match on the line, n and p move, q closes the tab. */
function occurKey(chord, e) {
  const b = currentBuffer();
  if (chord === null || !b || b.title !== OCCUR_TITLE || b.name !== null || !b.readOnly || keymap.pending() !== '') return false;
  const row = b.text.slice(0, cursorOffset()).split('\n').length - 1;
  const go = (dir) => { let to = row + dir; while (to > 0 && to < occurs.rows.length && !occurs.rows[to]) to += dir; if (!occurs.rows[to]) { message('No more matches', true); return; } placeOffset(lineOffset(b.text, to)); };
  const act = { e: () => occurEdit(true), g: occurAgain, q: () => closeBuffer(b.id), n: () => go(1), p: () => go(-1),
    RET: occurVisit, o: occurVisit, 'M-n': () => go(1), 'M-p': () => go(-1) }[chord === 'Enter' ? 'RET' : chord];
  if (!act) return false;
  e.preventDefault(); act(); return true;
}

/** The shrunk table columns of each buffer, the same in both views: { at: where the table starts, cols }. */
const shrunkTables = new Map();
function columnCuts(b) {
  const list = shrunkTables.get(b.id);
  if (!list?.length) return null;
  const all = new Map();
  const starts = (t) => { const line = b.text.slice(0, t.at).split('\n').length - 1; return (t.at === 0 || b.text[t.at - 1] === '\n') && table.tableAt(b.text, line)?.start === line; };
  shrunkTables.set(b.id, list.filter(starts)); // a table that is gone, or whose start moved, opens
  for (const t of shrunkTables.get(b.id)) if (t.cols.size) for (const [k, v] of table.shrunkRanges(b.text, b.text.slice(0, t.at).split('\n').length - 1, t.cols)) all.set(k, v);
  return all;
}
/** The shrunk columns of the table that starts at a line of the buffer. */
function shrunkAt(start) {
  const b = currentBuffer();
  const at = lineOffset(b.text, start);
  const list = shrunkTables.get(b.id) ?? [];
  shrunkTables.set(b.id, list);
  let t = list.find((x) => x.at === at);
  if (!t) { t = { at, cols: new Set() }; list.push(t); }
  return t;
}
/** Set while text is typed, deleted or yanked at the cursor: such an edit of a shrunk column opens it, as in Emacs; the table's own commands keep it. */
let rawEdit = false;
const asRaw = (fn) => { rawEdit = true; try { return fn(); } finally { rawEdit = false; } };
/** Opens the shrunk columns that an edit at the cursor touches. */
function openTouched(b, next) {
  const list = shrunkTables.get(b.id);
  if (!rawEdit || !list?.some((t) => t.cols.size)) return;
  let p = 0; while (p < b.text.length && b.text[p] === next[p]) p++;
  let q = b.text.length; let n = next.length; while (q > p && n > p && b.text[q - 1] === next[n - 1]) { q--; n--; }
  const line = b.text.slice(0, p).split('\n').length - 1;
  const at = table.tableAt(b.text, line);
  const t = at && list.find((x) => x.at === lineOffset(b.text, at.start));
  if (!t) return;
  const from = lineOffset(b.text, line);
  const col = (o) => b.text.slice(from, o).split('|').length - 2;
  for (let j = Math.max(0, col(p)); j <= Math.max(0, col(q)); j++) t.cols.delete(j);
}
/** A command that moves, adds or deletes the column at the cursor: the columns that are shrunk stay so with their own text. */
function columnEdit(what, fn) {
  const at = tableHere();
  const b = currentBuffer();
  const c = at && table.columnsAt(b.text, at.line, at.col);
  const t = c ? (shrunkTables.get(b.id) ?? []).find((x) => x.at === lineOffset(b.text, c.start)) : null;
  const had = t && new Set(t.cols);
  if (t) t.cols = table.movedColumns(t.cols, what, Math.max(0, c.at), c.n);
  tableEdit(fn);
  if (t && currentBuffer().text === b.text) { t.cols = had; redraw(); } // nothing moved
}
function expandColumnAt(offset) {
  const line = currentBuffer().text.slice(0, offset).split('\n').length - 1;
  const c = table.columnsAt(currentBuffer().text, line, offset - lineOffset(currentBuffer().text, line));
  if (c) { const { cols } = shrunkAt(c.start); if (c.at < 0 || !cols.delete(c.at)) cols.clear(); }
  redraw();
}
const redraw = () => { const p = cursorOffset(); editor.value = ''; render(); placeOffset(p); };
/** C-c TAB in a table: the column shrinks or opens again; C-u shrinks every column with a width cookie, C-u C-u opens all; outside the fields it asks which. */
async function shrinkColumn() {
  const here = tableHere();
  const c = table.columnsAt(currentBuffer().text, here.line, here.col);
  const cols = shrunkAt(c.start).cols;
  if ((arg?.list ?? 0) >= 16) cols.clear();
  else if (arg?.list) { cols.clear(); for (const j of c.wide) cols.add(j); } // the others open (conformance 0.1.276)
  else {
    let which = [c.at];
    if (c.at < 0) {
      const typed = await askText({ prompt: 'Column ranges (e.g. 2-4 6-):', title: 'Columns to shrink or open', help: 'Numbers and ranges, such as 2-4 6-.', ok: 'OK' });
      if (typed === undefined) return;
      which = typed.split(/\s+/).filter(Boolean).flatMap((w) => { const m = /^(\d*)(-?)(\d*)$/.exec(w); if (!m || w === '-') return []; const from = Number(m[1] || 1); const to = m[2] ? Number(m[3] || c.n) : from; return Array.from({ length: Math.max(0, Math.min(to, c.n) - from + 1) }, (_, i) => from + i - 1); });
    }
    for (const j of which) if (!cols.delete(j)) cols.add(j);
  }
  if (viewMode() === 'text') redraw(); else render();
}
function childrenHere() {
  const h = enclosingHead();
  if (!h) return;
  const f = showChildren(cur.a.foldables, currentBuffer().folds, h.line, Math.max(1, argN() ?? 1));
  if (f) session.setFolds(currentBuffer().id, f);
}

/** C-c TAB: in a table, shrinks or expands the column; on a heading, its children show (C-u N: that many levels). */
function tabOrChildren() {
  if (inTable()) { shrinkColumn(); return; }
  if (bufferMode() !== 'org') { message('C-c TAB is undefined', true); return; }
  childrenHere();
}

/** Runs a table edit `fn(text, line, col)` at a line and column and puts the cursor where it says (in the Emacs view); an error is shown after the edit. */
function tableEditAt(line, col, fn, { place = !sheetFocus } = {}) {
  const text = currentBuffer().text;
  let r;
  try { r = fn(text, line, col); } catch (e) { failure(e); return; }
  if (r.text !== text) session.apply(currentBuffer().id, { text: r.text });
  lastCycle = null;
  if (sheetFocus && r.line !== undefined) sheetFocus.moved = { line: r.line, col: r.col };
  if (place) placeOffset(lineOffset(r.text, r.line) + r.col);
  if (r.error) message(r.error, true);
}

let rectClip = null;

/** The corners of the selection as table positions, for the rectangle commands. */
function rectCorners() {
  if (sheetFocus) { const at = { line: sheetFocus.line, col: sheetFocus.col ?? 0 }; return [at, at]; }
  if (editor.selectionStart === editor.selectionEnd) return null;
  const b = currentBuffer();
  const pos = (o) => { const f = toFull(cur.proj, o); const line = lineAt(cur.proj, o); return { line, col: f - lineOffset(b.text, line) }; };
  return [pos(editor.selectionStart), pos(editor.selectionEnd)];
}

/** C-c C-x M-w and C-c C-x C-w: copies or cuts the cells in the rectangle between the selection's ends. */
function tableCopyRegion(cut) {
  const at = tableHere();
  const c = rectCorners() ?? (at && [at, at]); // with no region, the field at the cursor
  const r = c && tblcmd.copyRectangle(currentBuffer().text, c[0], c[1], cut || arg !== null);
  if (!r) { message('Not in table data field', true); return; }
  rectClip = r.clip;
  if (r.text !== currentBuffer().text) session.apply(currentBuffer().id, { text: r.text });
  if (!sheetFocus && viewMode() === 'text') placeOffset(lineOffset(currentBuffer().text, r.line));
}

/** C-c C-x C-y: pastes the copied cells from the field at the cursor. */
function tablePasteRectangle() { tableEdit((t, l, c) => { const r = tblcmd.pasteRectangle(t, l, c, rectClip); return { ...r, line: r.line ?? l, col: r.error ? c : table.goField(r.text, r.line, r.field).col }; }); }

/** C-c C-x C-w and C-c C-x M-w outside a table: cut or copy the subtree at the cursor (a number cuts that many siblings). */
function subtreeKill(cut, at) {
  const b = currentBuffer();
  const line = at ?? (viewMode() === 'outline' ? enclosingHead()?.line ?? -1 : lineAt(cur.proj, focusPoint()));
  if (!enclosingHead() && at === undefined) { noHeadingBack(); return; }
  const n = Math.max(1, arg?.num ?? arg?.list ?? 1);
  try {
    const r = cut ? cutSubtree(b.text, line, n) : { killed: subtreeAt(b.text, line, n).text };
    killRing.kill(r.killed, { append: cut && wasKill });
    if (cut) lastKill = true;
    app.clipboard.write(killRing.get()).catch(() => message('Could not copy to the clipboard', true));
    if (cut) { session.apply(b.id, { text: r.text }); if (viewMode() === 'text') placeOffset(lineStart(r.text, r.line + 1)); }
    message(`${cut ? 'Cut' : 'Copied'}: Subtree(s) with ${killRing.get().length} characters`);
  } catch (e) { failure(e); }
}

/** Paste subtree after, in the Document view's heading sheet: the last kill goes after the heading's whole subtree, at its level (C-u C-c C-x C-y). */
function subtreePasteAfter(line) {
  runEdit((t) => { const x = pasteSubtree(t, line, 1, killRing.get(), { after: true, column: tagsColumn() }); return { text: x.text, line: x.line }; });
}

/** C-c C-x C-y outside a table: pastes the last kill as a subtree (a number sets its level). */
function subtreePaste() {
  const p = cursorOffset();
  const before = currentBuffer().text.slice(0, p);
  const line = before.split('\n').length - 1;
  const r = runEdit((t) => { const x = pasteSubtree(t, line, p - (before.lastIndexOf('\n') + 1), killRing.get(), { level: arg?.num > 0 ? arg.num : undefined, after: arg?.list === 4, child: arg?.list === 16, column: tagsColumn() }); return { text: x.text, line: x.line }; });
  if (r && viewMode() === 'text') placeOffset(lineStart(r.text, r.line + 1));
}

/** The cursor as a line and column of the text, and the lines a selection covers (the Document view has the focused line and no column). */
function listPoint() {
  const text = currentBuffer().text;
  if (viewMode() !== 'text') { const line = kindAtCursor().line; return { line, col: (text.split('\n')[line] ?? '').length, region: null }; }
  const at = cursorOffset();
  const upTo = (o) => text.slice(0, o).split('\n').length - 1;
  const line = upTo(at);
  let region = null;
  const marked = editor.selectionStart !== editor.selectionEnd || markOf().active ? regionPM() : null; // selected, or between the mark and the cursor
  if (marked && marked.point !== marked.mark) {
    const from = Math.min(marked.point, marked.mark);
    const to = Math.max(marked.point, marked.mark);
    region = [upTo(from), upTo(to) + (to === lineOffset(text, upTo(to)) ? 0 : 1)];
    region.midline = from !== lineOffset(text, upTo(from));
    region.past = region.midline && /^[ \t]*(?:\n|$)/.test(text.slice(from)); // it begins after the text of its first line
  }
  return { line, col: at - lineOffset(text, line), region };
}

/** Runs a list edit from core/lists.js at the cursor and puts the cursor where it says. Returns the result, or null when there was none. */
function listEdit(fn) {
  const b = currentBuffer();
  const p = listPoint();
  const r = fn(b.text, p.line, p.col, p.region);
  if (!r) return null;
  if (r.error) { message(r.error, true); return null; }
  lastCycle = null;
  session.apply(b.id, { text: r.text });
  if (r.messages) message(r.messages[r.messages.length - 1]);
  if (viewMode() === 'text') placeOffset(lineOffset(r.text, r.line) + r.col);
  return r;
}

/** The cursor is on the line an item starts on (in the Emacs view); a line under it is not the item's for sorting and radio buttons. */
const onItemLine = () => { const l = listPoint().line; return inItem() && (viewMode() !== 'text' || cur.a.items.some((x) => x.line === l)); };
const inItem = () => { const l = listPoint().line; return cur.a.items.some((x) => x.line <= l && l < x.end); };

/** C-c -: a table gets a rule; on a list item the bullet changes (a number picks the kind); text and headings become items. */
function ctrlCMinus() {
  if (inTable()) { COMMANDS['table-hline'](); return; }
  const which = arg?.num !== undefined && givenArg.digits !== '-' ? arg.num : undefined;
  const given = arg !== null && arg.list !== 4;
  listEdit((t, l, c, region) => lists.ctrlCMinus(t, l, c, { region, which, given, one: arg?.list === 4, todo: cur.a.todo }));
}

/** C-c ^: sorts the table lines, the list the cursor is in, or the entries below the heading (or in the region); a key picks how (a capital reverses; C-u makes it case-sensitive). */
async function sortHere() {
  if (inTable()) { COMMANDS['table-sort'](); return; }
  if (!onItemLine()) {
    const kinds = [['a', 'Alphabetically'], ['n', 'Numerically'], ['t', 'By time'], ['c', 'By creation time'], ['s', 'By SCHEDULED'], ['d', 'By DEADLINE'], ['p', 'By priority'], ['o', 'By TODO state'], ['k', 'By clocking time'], ['r', 'By a property']];
    const how = await choose('Sort entries', [...kinds, ...kinds.map(([k, label]) => [k.toUpperCase(), `${label}, reversed`])].map(([k, label]) => ({ label, value: k, key: k })));
    if (!how) return;
    let property = null;
    if (how.toLowerCase() === 'r') { property = await askText({ prompt: 'Property:', title: 'Sort by a property', help: 'The name of the property.', ok: 'Sort', complete: (t) => propertyNames(currentBuffer().text).filter((n) => n.toLowerCase().startsWith(t.toLowerCase())).map((n) => ({ label: n, value: n })) }); if (!property) return; }
    const p = listPoint();
    let to;
    const r = runEdit((t) => { const s = sortEntries(t, p.line, how, { property, withCase: arg?.list === 4, now: localNow(), range: p.region ? { from: p.region[0], to: p.region[1] } : null }); if (s.error) { message(s.error, true); to = s.line; return null; } to = s.line; message(s.messages.at(-1)); return { text: s.text }; });
    if (to !== undefined && r) foldDrawersUnder(to); // the entries that moved have their drawers folded (conformance 0.1.262 t01639, t01933)
    if ((r || to !== undefined) && !sheetFocus && viewMode() === 'text') placeOffset(lineOffset(currentBuffer().text, to)); // the cursor goes to the heading whose entries were sorted
    return;
  }
  const key = await choose('Sort plain list', [['a', 'Alphabetically'], ['n', 'Numerically'], ['t', 'By time'], ['x', 'By checkbox'], ['A', 'Alphabetically, reversed'], ['N', 'Numerically, reversed'], ['T', 'By time, reversed'], ['X', 'By checkbox, reversed']].map(([k, label]) => ({ label, value: k, key: k })));
  if (key) listEdit((t, l) => lists.sortList(t, l, key));
}

/** The same at the cursor. */
function tableEdit(fn) {
  const at = tableHere();
  if (!at) { message('Not in table', true); return; }
  tableEditAt(at.line, at.col, fn);
}

/** In a table and inside its bars, on a row or a rule: where RET and C-j go to the next row. */
const inField = () => { const at = inTable() ? tableHere() : null; if (!at) return false; const s = currentBuffer().text.split('\n')[at.line]; return at.col > s.indexOf('|') && at.col <= s.lastIndexOf('|'); };
const inTable = () => (viewMode() === 'text' || sheetFocus !== null) && tableHere() !== null;

/** C-c ^: asks how to sort, then sorts the rows of the section at the cursor. */
async function tableSort() {
  if (!tableHere()) { message('Not in table', true); return; }
  const kinds = [['a', 'Alphabetic'], ['n', 'Numeric'], ['t', 'Time'], ['f', 'With a function'], ['A', 'Alphabetic, reversed'], ['N', 'Numeric, reversed'], ['T', 'Time, reversed'], ['F', 'With a function, reversed']];
  const v = await askText({ prompt: 'Sort table:', title: 'Sort table', help: 'a, n, t or f for alphabetic, numeric, time or function order. A capital letter reverses it.', ok: 'Sort', key: /^[antfANTF]$/,
    complete: (t) => kinds.filter(([k]) => t === '' || k === t).map(([k, label]) => ({ label, value: k, hint: k })), showAll: true });
  if (v === undefined) return;
  const k = v.trim();
  if (!/^[antfANTF]$/.test(k)) { message(`Invalid sorting type ‘${k}’`, true); return; }
  const here = tableHere(); const place = table.columnsAt(currentBuffer().text, here.line, here.col);
  shrunkAt(place.start).cols.delete(place.at); // the column that sorts opens
  if (k.toLowerCase() !== 'f') { tableEdit((t, l, c) => table.sortRows(t, l, c, k)); return; }
  const options = (rows) => (t) => rows.filter(([n]) => n.startsWith(t.trim())).map(([n, d]) => ({ label: n === '' ? '(empty)' : n, value: n, hint: d }));
  const keyName = await askText({ prompt: 'Function for extracting keys:', title: 'Sort with a function', help: 'Tap one, or type a function name or a Lisp expression such as (lambda (s) (string-to-number s)).', ok: 'Next', complete: options(table.SORT_KEY_HELP), showAll: true });
  if (keyName === undefined) return;
  const compareName = await askText({ prompt: "Function for comparing keys (empty for default `sort-subr' predicate):", title: 'Sort with a function', help: 'Leave it empty to compare numbers with < and text with string<, or type a function name or a lambda.', ok: 'Sort', complete: options(table.SORT_COMPARE_HELP), showAll: true });
  if (compareName === undefined) return;
  let fn;
  try { fn = table.sortFunctions(keyName, compareName); } catch (e) { message(e.message, true); return; }
  tableEdit((t, l, c) => table.sortRows(t, l, c, k, fn));
}

const columnName = (n) => { let s = ''; for (let k = n + 1; k > 0; k = Math.floor((k - 1) / 26)) s = String.fromCharCode(65 + ((k - 1) % 26)) + s; return s; };

/** C-c ^ f in the Document view: two lists, each line saying how the rows will be ordered; undefined when cancelled. */
async function chooseSortFunctions() {
  const other = async (prompt) => askText({ prompt, title: 'Sort with a function', help: 'A function name, or a Lisp expression such as (lambda (s) (string-to-number s)).', ok: 'Next' });
  let key = await choose('Sort by', [...table.SORT_KEY_HELP.map(([n, d]) => ({ label: n, meta: d, value: n })), { label: 'Another function…', meta: 'a name or a lambda', value: '' }]);
  if (key === undefined) return undefined;
  if (key === '') { key = await other('Function for extracting keys:'); if (key === undefined) return undefined; }
  let compare = await choose('Compare with', [...table.SORT_COMPARE_HELP.map(([n, d]) => ({ label: n === '' ? 'Default' : n, meta: d, value: n === '' ? 'default' : n })), { label: 'Another function…', meta: 'a name or a lambda', value: '' }]);
  if (compare === undefined) return undefined;
  if (compare === '') { compare = await other("Function for comparing keys (empty for default `sort-subr' predicate):"); if (compare === undefined) return undefined; }
  return table.sortFunctions(key, compare === 'default' ? '' : compare);
}

// ---- Keep files offline -------------------------------------------------------------------------

/** The files kept offline, as storage names: the setting, or while it is unset the GitHub and WebDAV files that are open. */
const offlineFiles = () => {
  const v = setting('serita-offline-files');
  if (v !== undefined && v !== '') return v === 'nil' ? [] : v.split(/\s+/);
  return session.state().buffers.map((b) => b.name).filter((n) => n && /^(github|webdav):/.test(n));
};

async function offlineDialog() {
  const names = [];
  for (const p of ['github', 'webdav']) {
    if (!(p in providers)) continue;
    try { for (const e of await app.storage.entries(`${p}:`)) if (!e.folder && /\.org$/i.test(e.name)) names.push(e.name); } catch { /* a source that cannot be listed shows no files */ }
  }
  let on = new Set(offlineFiles().filter((n) => names.includes(n)));
  const state = new Map(); // name -> 'fetching' | 'saved' | 'failed'
  const save = () => config.update({ settings: { 'serita-offline-files': on.size ? [...on].join(' ') : 'nil' } });
  await panel((sheet, close) => {
    const draw = () => {
      const total = on.size;
      const done = [...on].filter((n) => state.get(n) === 'saved').length;
      const busy = [...on].some((n) => state.get(n) === 'fetching');
      const label = (n) => (!on.has(n) ? 'Off' : state.get(n) === 'fetching' ? 'On · fetching' : state.get(n) === 'saved' ? 'On · saved' : state.get(n) === 'failed' ? 'On · not saved' : 'On');
      put(sheet, h('h2', {}, 'Keep files offline'),
        h('div', { class: 'list' }, ...(names.length ? names.map((n) => h('button', { class: 'item', onclick: () => { if (on.has(n)) on.delete(n); else on.add(n); state.delete(n); save(); draw(); } }, h('span', {}, n.replace(/^[a-z]+:/, '')), h('span', { class: 'meta' }, label(n)))) : [h('p', {}, 'No Org files found. Set up GitHub or WebDAV first.')])),
        total ? h('progress', { max: total, value: done }) : null,
        total ? h('p', { class: 'meta' }, `${done} of ${total} saved`) : null,
        h('div', { class: 'row' }, h('button', { disabled: busy || !total, onclick: fetchAll }, 'Fetch now'), h('button', { onclick: () => close(undefined) }, 'Close')));
    };
    async function fetchAll() {
      for (const n of on) state.set(n, 'fetching');
      draw();
      await Promise.all([...on].map(async (n) => { try { await app.storage.read(n); state.set(n, 'saved'); } catch { state.set(n, 'failed'); } draw(); }));
    }
    draw();
  });
}

// ---- Table formulas -----------------------------------------------------------------------------


/** The table line (or #+TBLFM: line) the cursor is on, or null. */
const formulaHere = () => {
  const at = lineAt(cur.proj, focusPoint());
  const b = currentBuffer();
  return tblcmd.formulaLines(b.text, at) ? { line: at, col: cursorOffset() - lineOffset(b.text, at) } : null;
};

/** Recalculates the table at a line in the given mode and shows what Org says. Returns false when it could not. */
async function recalculateAt(line, col, mode, { place = true } = {}) {
  let said = null;
  let opts = {};
  if (formulaDebug && mode !== 'iterate') {
    const trace = tblcmd.recalculate(currentBuffer().text, line, mode, { trace: [] }).trace ?? [];
    for (let i = 0; i < trace.length; i++) {
      if (!(await debugSheet(trace[i], i + 1, trace.length))) { opts = { trace: [], limit: i }; break; }
    }
  }
  tableEditAt(line, col, (text, l, c) => {
    const r = tblcmd.recalculate(text, l, mode, opts);
    said = r.message ?? null;
    return { text: r.text, line: l, col: c, error: r.error };
  }, { place });
  if (said) message(said);
}

/** The formula debugger's question for one field: its substitution history, then Continue or Stop (the x also stops). */
function debugSheet(rec, n, total) {
  return panel((sheet, close) => {
    put(sheet, h('h2', {}, 'Debugging formula'),
      h('p', { class: 'meta' }, `Field ${rec.field}${total > 1 ? ` · ${n} of ${total}` : ''}`),
      h('pre', { class: 'mono' }, tblcmd.historyText(rec).split('\n').slice(1).join('\n')),
      h('p', {}, 'Continue to the next field, or stop here. Stopping keeps the fields already calculated. Turn debugging off with C-c {.'),
      h('div', { class: 'row' }, h('button', { onclick: () => close(false) }, 'Stop'), h('button', { class: 'primary', onclick: () => close(true) }, 'Continue')));
  }).then((v) => v === true);
}

/** C-c * (this row), C-u C-c * (the table), C-u C-u C-c * (until stable); on a #+TBLFM: line, that line. */
function recalculateCommand() {
  const at = formulaHere();
  if (!at) { message('Not in table', true); return; }
  const onFormula = /^[ \t]*#\+TBLFM:/i.test(currentBuffer().text.split('\n')[at.line] ?? '');
  const mode = (arg?.list ?? 0) >= 16 ? 'iterate' : arg ? 'all' : onFormula ? 'whole' : 'row';
  recalculateAt(at.line, at.col, mode);
}

/** The panel for Recalculate: this row, the table, until stable, every table. True when the chain should end. */
async function recalculateSheet(line, col) {
  const v = await choose('Recalculate', [
    { label: 'This row', meta: 'C-c *', value: 'row' },
    { label: 'Whole table', meta: 'C-u C-c *', value: 'all' },
    { label: 'Whole table, until stable', meta: 'C-u C-u C-c *', value: 'iterate' },
    { label: 'All tables in the file', meta: 'recalculate-buffer-tables', value: 'buffer' }]);
  if (v === undefined) return dismissed;
  if (v === 'buffer') { recalculateBuffer(); return true; }
  recalculateAt(line, col, v, { place: false });
  return true;
}

function iterateBuffer() {
  const b = currentBuffer();
  const r = tblcmd.iterateBuffer(b.text);
  if (r.text !== b.text) session.apply(b.id, { text: r.text });
  message(r.error ?? r.message, !!r.error);
}

function recalculateBuffer() {
  const b = currentBuffer();
  const r = tblcmd.recalculateBuffer(b.text);
  if (r.error) { message(r.error, true); return; }
  if (r.text !== b.text) session.apply(b.id, { text: r.text });
}

/** Asks for a formula: the expression and its flags; undefined when cancelled, RESET or an empty answer remove it. */
function formulaPrompt(lhs, value, kind) {
  const title = `${kind} formula`;
  const help = `${kind} formula ${lhs}= . Flags go after a semicolon, for example ;%.2f or ;N. Empty removes the formula.`;
  commandAsks();
  if (viewMode() === 'text') return kmAnswer(() => mini.ask({ prompt: `${kind} formula ${lhs}=`, value }));
  return panel((sheet, close) => {
    const input = h('input', { value, autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', 'aria-label': title });
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); close(input.value); } });
    put(sheet, h('h2', {}, title), h('p', {}, help), input,
      h('div', { class: 'row' }, h('button', { onclick: () => close(undefined) }, '‹ Formulas'), h('button', { onclick: () => close(RESET) }, 'Reset'), h('button', { class: 'primary', onclick: () => close(input.value) }, 'Save')));
    input.focus();
  });
}

/** Sets the formula for lhs ('' removes it) and calculates the field the cursor is in. */
function applyFormula(line, col, lhs, body, place) {
  tableEditAt(line, col, (text, l, c) => {
    const j = table.fieldIndex(text, l, c)?.field ?? 0;
    const r = tblcmd.applyFormula(text, l, j, lhs, body);
    return { text: r.text, line: l, col: r.error || !place ? c : table.goField(r.text, l, j).col, error: r.error };
  }, { place });
}

/** C-c " g: the table's #+PLOT: chart in a sheet, with the image to save. */
async function plotTable(line) {
  const at = line === undefined ? tableHere() : { line };
  if (!at) { message('Not in table', true); return; }
  let model;
  try { model = plot.plotModel(currentBuffer().text, at.line); } catch (e) { message(e.message, true); return; }
  const view = { az: -35, el: 30 };
  const v = await panel((sheet, close) => {
    const box = h('div', { class: 'plot' });
    const draw = () => { box.innerHTML = plot.plotSvg(model, { view }); };
    draw();
    if (model.kind === '3d') {
      let from;
      box.style.touchAction = 'none';
      box.addEventListener('pointerdown', (e) => { from = { x: e.clientX, y: e.clientY, az: view.az, el: view.el }; box.setPointerCapture(e.pointerId); });
      box.addEventListener('pointermove', (e) => {
        if (!from) return;
        view.az = from.az + (e.clientX - from.x) * 0.5;
        view.el = Math.min(90, Math.max(0, from.el + (e.clientY - from.y) * 0.5));
        draw();
      });
      box.addEventListener('pointerup', () => { from = undefined; });
    }
    put(sheet, h('h2', {}, model.title || 'Plot'), box, ...(model.kind === '3d' ? [h('p', { class: 'hint' }, 'Drag to rotate')] : []),
      h('div', { class: 'row' }, h('button', { class: 'primary', onclick: () => close('save') }, 'Save image')));
  });
  if (v !== 'save') return;
  const svg = new Blob([plot.plotSvg(model, { width: 640, height: 440, titleInside: true, view })], { type: 'image/svg+xml' });
  try { if (await app.files.save(`${(model.title || 'plot').replace(/[^\w-]+/g, '-')}.svg`, svg)) message('Saved the plot as an SVG image'); } catch (e) { failure(e); }
}

/** The text of a file the person picks. */
function pickFileText() {
  return new Promise((resolve) => {
    const input = h('input', { type: 'file' });
    input.addEventListener('change', async () => resolve(input.files[0] ? await input.files[0].text() : undefined));
    input.addEventListener('cancel', () => resolve(undefined));
    input.click();
  });
}

/** org-table-export: asks for a format, shows the table in it, and offers Copy and Save. */
async function tableExport(line) {
  const at = line === undefined ? tableHere() : { line };
  if (!at) { message('Not in table', true); return; }
  const rows = table.toLisp(currentBuffer().text, at.line);
  await panel((sheet, close) => {
    const formats = () => put(sheet, h('h2', {}, 'Export table'),
      h('div', { class: 'list' }, tblexport.FORMAT_NAMES.map((n) => h('button', { class: 'item', onclick: () => result(n) }, h('span', {}, `orgtbl-to-${n}`)))));
    const result = (format) => {
      let out;
      try { out = tblexport.exportRows(rows, format); } catch (e) { failure(e); return; }
      const area = h('textarea', { rows: 8, readonly: 'readonly', spellcheck: 'false', 'aria-label': 'Exported table', class: 'mono' }, out);
      put(sheet, h('h2', {}, 'Export table'), area,
        h('div', { class: 'row' },
          h('button', { onclick: formats }, '‹ Formats'),
          h('button', { onclick: () => { app.clipboard.write(out).then(() => message('Copied'), () => message('Could not copy to the clipboard', true)); } }, 'Copy'),
          h('button', { class: 'primary', onclick: async () => {
            const ext = { csv: 'csv', tsv: 'tsv', html: 'html', latex: 'tex', texinfo: 'texi' }[format] ?? 'txt';
            try { if (!await app.files.save(`table.${ext}`, new Blob([out], { type: 'text/plain' }))) return; } catch (e) { failure(e); return; }
            close(undefined);
          } }, 'Save')));
    };
    formats();
  });
}

/** org-table-import: pasted text or a chosen file goes in at the cursor and becomes a table. */
async function tableImport() {
  const text = await panel((sheet, close) => {
    const area = h('textarea', { rows: 6, autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', 'aria-label': 'Text to import', placeholder: 'Paste text, or choose a file', class: 'mono' });
    put(sheet, h('h2', {}, 'Import table'), area,
      h('div', { class: 'row' },
        h('button', { onclick: async () => { const t = await pickFileText(); if (t !== undefined) area.value = t; } }, 'Choose file'),
        h('button', { onclick: () => close(undefined) }, 'Cancel'),
        h('button', { class: 'primary', onclick: () => close(area.value) }, 'Import')));
    area.focus();
  });
  if (text === undefined) return;
  const b = currentBuffer();
  let r;
  const at = sheetFocus ? lineOffset(b.text, sheetFocus.line) + (sheetFocus.col ?? 0) : toFull(cur.proj, editor.selectionStart);
  try { r = table.importText(b.text, at, text); } catch (e) { failure(e); return; }
  session.apply(b.id, { text: r.text });
  if (!sheetFocus) placeOffset(lineOffset(r.text, r.line) + r.col);
}

/** C-c ' : all of the table's formulas in one sheet. */
async function editFormulas(line) {
  const at = line === undefined ? tableHere() : { line };
  if (!at) { message('Not in table', true); return; }
  const b = currentBuffer();
  const start = tblcmd.editorText(b.text, at.line);
  const v = await panel((sheet, close) => {
    const area = h('textarea', { rows: 8, autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', 'aria-label': 'Formulas', class: 'mono' }, start);
    put(sheet, h('h2', {}, 'Edit formulas'), area,
      h('p', {}, 'One formula per line, like $3 = $1+$2. Lines starting with # are ignored. Delete a line to remove its formula.'),
      h('div', { class: 'row' }, h('button', { onclick: () => close(undefined) }, 'Cancel'), h('button', { class: 'primary', onclick: () => close(area.value) }, 'Save')));
    area.focus();
  });
  if (v === undefined) return;
  const r = tblcmd.installFormulas(currentBuffer().text, at.line, v);
  if (r.error) { message(r.error, true); return; }
  session.apply(b.id, { text: r.text });
  message(r.message);
}

/** C-c = (the column's formula) and C-u C-c = (the field's formula) in the Emacs view. */
async function formulaCommand() {
  const at = tableHere();
  if (!at) { message('Not in table', true); return; }
  const b = currentBuffer();
  if (!table.inDataField(b.text, at.line, at.col)) { message('Not in table data field', true); return; }
  const info = /@(\d+)\$(\d+)/.exec(table.fieldInfo(b.text, at.line, at.col));
  if (arg?.list === 16) { // C-u C-u: the formula goes back into the field, to be edited there
    const own = (l) => tblcmd.formulasOf(b.text, at.line)?.find((x) => x.lhs === l);
    const f = own(`@${info[1]}$${info[2]}`) ?? own(`$${info[2]}`);
    const j = Number(info[2]) - 1;
    tableEdit((t, l) => (f ? { ...table.goField(table.setField(t, l, j, `${f.lhs.startsWith('@') ? ':' : ''}=${f.source.slice(f.lhs.length + 1)}`).text, l, j) } : table.goField(table.align(t, l, 0).text, l, j)));
    return;
  }
  const field = !!arg;
  const lhs = field ? `@${info[1]}$${info[2]}` : `$${info[2]}`;
  const old = tblcmd.formulasOf(b.text, at.line)?.find((x) => x.lhs === lhs);
  const v = await formulaPrompt(lhs, old?.source.slice(old.lhs.length + 1) ?? '', field ? 'Field' : 'Column');
  if (v === undefined || v === RESET) { if (v === RESET) applyFormula(at.line, at.col, lhs, '', true); return; }
  applyFormula(at.line, at.col, lhs, v, true);
}

/** The Formulas sheet of a table in the Document view: its formulas, and the two ways to add one. True when the chain should end. */
async function formulasSheet(line, j, rowNo) {
  for (;;) {
    const b = currentBuffer();
    const list = tblcmd.formulasOf(b.text, line) ?? [];
    const col = columnName(j);
    const colLhs = `$${j + 1}`;
    const fieldLhs = `@${rowNo}$${j + 1}`;
    const v = await panel((sheet, close) => {
      put(sheet, h('h2', {}, 'Formulas'),
        h('div', { class: 'list' },
          ...list.map((f) => h('button', { class: 'item', onclick: () => close(f.lhs) }, h('span', { class: 'mono' }, f.source.replace('=', ' = ')), h('span', { class: 'meta' }, /^\$[-+]?[\w<>#]+$/.test(f.lhs) ? 'column' : 'field'))),
          h('button', { class: 'item', onclick: () => close(colLhs) }, h('span', {}, `Column formula for ${col}…`), h('span', { class: 'meta' }, 'C-c =')),
          h('button', { class: 'item', onclick: () => close(fieldLhs) }, h('span', {}, `Field formula for ${col}${rowNo}…`), h('span', { class: 'meta' }, 'C-u C-c =')),
          h('button', { class: 'item', onclick: () => close('edit-all') }, h('span', {}, 'Edit all formulas…'), h('span', { class: 'meta' }, "C-c '"))),
        h('div', { class: 'row' }, h('button', { onclick: () => close(undefined) }, '‹ Cell'), h('button', { onclick: () => close('close') }, 'Close')));
    });
    if (v === 'close') return true;
    if (v === undefined) return dismissed;
    if (v === 'edit-all') { await editFormulas(line); if (dismissed) return true; continue; }
    const old = list.find((f) => f.lhs === v);
    const kind = /^\$[-+]?[\w<>#]+$/.test(v) ? 'Column' : 'Field';
    const r = await formulaPrompt(v, old ? old.source.slice(old.lhs.length + 1) : '', kind);
    if (r === undefined) { if (dismissed) return true; continue; }
    const at = table.cellCol(b.text, line, j);
    applyFormula(line, at, v, r === RESET ? '' : r, false);
  }
}

/** Edit cell: the text box for one cell, as the Edit cell item of the cell sheet and RET in god-mode on a cell open it. */
async function editCell(line, j) {
  const b = currentBuffer();
  const v = table.tableView(b.text, line);
  const row = v?.rows.find((r) => r.line === line);
  if (!row || row.rule) return;
  const rowNo = v.rows.filter((r) => !r.rule && r.line <= line).length;
  const v2 = await askText({ prompt: 'Cell:', title: `Edit ${columnName(j)}${rowNo}`, value: row.cells[j] ?? '', ok: 'Save' });
  if (v2 !== undefined) tableEditAt(line, table.cellCol(currentBuffer().text, line, j), (t, l) => table.setField(t, l, j, v2), { place: false });
}

/** What a tap on a cell of a table in the Document view opens. */
async function cellSheet(line, j) {
  const page = { page: 0 };
  for (;;) {
    const b = currentBuffer();
    const v = table.tableView(b.text, line);
    const row = v?.rows.find((r) => r.line === line);
    if (!row || row.rule) return;
    const rowNo = v.rows.filter((r) => !r.rule && r.line <= line).length;
    const value = row.cells[j] ?? '';
    const at = () => table.cellCol(currentBuffer().text, line, j);
    const run = (fn) => tableEditAt(line, at(), fn, { place: false });
    const what = await padSheet(`${columnName(j)}${rowNo}${value ? ` · ${value}` : ''}`, cellPad({ formulas: tblcmd.formulasOf(b.text, line)?.length || null, debug: formulaDebug, numbers: numbered.has(shownId), shrunk: shrunkAt(v.rows[0].line).cols.has(j) }), { at: page });
    if (what === undefined) return;
    if (what === 'recalculate') { if (await recalculateSheet(line, at(), 'outline')) return; continue; }
    if (what === 'plot') { await plotTable(line); if (dismissed) return; continue; }
    if (what === 'export') { await tableExport(line); if (dismissed) return; continue; }
    if (what === 'formulas') { if (await formulasSheet(line, j, rowNo)) return; continue; }
    const direct = { blank: 'table-blank-field', 'copy-down': 'table-copy-down', 'field-info': 'table-field-info', 'copy-cells': 'table-copy-region', 'cut-cells': 'table-cut-region', 'paste-cells': 'table-paste-rectangle',
      import: 'table-import', transpose: 'table-transpose', sum: 'table-sum', debug: 'table-toggle-debug', mark: 'table-rotate-recalc-marks', numbers: 'table-toggle-numbers', shrink: 'table-toggle-column-width' };
    if (direct[what]) { await withFocus({ line, col: at() }, () => COMMANDS[direct[what]]()); if (what === 'field-info' || what === 'debug') continue; return; }
    if (what === 'edit') { await editCell(line, j); continue; }
    const change = {
      'row-above': (t, l, c) => table.insertRow(t, l, c), 'row-below': (t, l, c) => table.insertRow(t, l, c, true), 'row-up': (t, l, c) => table.moveRow(t, l, c, -1), 'row-down': (t, l, c) => table.moveRow(t, l, c, 1),
      rule: (t, l, c) => table.insertHline(t, l, c), 'row-delete': table.deleteRow,
      'column-left': table.insertColumn, 'column-right': (t, l, c) => { const a = table.insertColumn(t, l, c); return table.moveColumn(a.text, l, table.cellCol(a.text, l, j), 1); },
      'column-back': (t, l, c) => table.moveColumn(t, l, c, -1), 'column-on': (t, l, c) => table.moveColumn(t, l, c, 1), 'column-delete': table.deleteColumn,
    }[what];
    if (change) { const t = shrunkAt(v.rows[0].line); t.cols = table.movedColumns(t.cols, what, j, Math.max(...v.rows.map((r) => r.cells?.length ?? 0))); run(change); return; }
    const sub = {
      sort: ['Sort', [['Alphabetic', 'a'], ['Alphabetic, reversed', 'A'], ['Numeric', 'n'], ['Numeric, reversed', 'N'], ['Time', 't'], ['Time, reversed', 'T']].map(([l, k]) => [l, (t, ln, c) => table.sortRows(t, ln, c, k)]).concat([['With a function', 'f'], ['With a function, reversed', 'F']])],
    }[what];
    const pick = await choose(sub[0], sub[1].map(([label], i) => ({ label, value: i })));
    if (pick === undefined) { if (dismissed) return; continue; }
    if (what === 'sort') shrunkAt(v.rows[0].line).cols.delete(j);
    const act = sub[1][pick][1];
    if (typeof act === 'string') {
      let fn;
      try { fn = await chooseSortFunctions(); } catch (e) { message(e.message, true); return; }
      if (!fn) return;
      run((t, ln, c) => table.sortRows(t, ln, c, act, fn));
      return;
    }
    run(act);
    return;
  }
}

/** C-c |: makes a table of the size asked for at the cursor line, or from the selected text. */
async function tableCreate() {
  const b = currentBuffer();
  const marked = regionSpan();
  if (marked) {
    const row = (p) => b.text.slice(0, p).split('\n').length - 1;
    const last = marked.to === b.text.length && b.text.endsWith('\n') ? row(marked.to) : row(marked.to) + 1; // a line the region only reaches the start of is taken too (conformance 0.1.262 t00799)
    const r = table.convertRegion(b.text, row(marked.from), last);
    markOf().active = false;
    session.apply(b.id, { text: r.text });
    placeOffset(lineOffset(r.text, r.line) + r.col);
    return;
  }
  const v = await askText({ prompt: 'Table size Columns x Rows [e.g. 5x2]:', title: 'New table', help: 'Columns x Rows; with nothing typed, 5x2.', ok: 'Create' });
  if (v === undefined) return;
  const m = v.trim() === '' ? [null, '5', '2'] : /^(\d+)\s*x\s*(\d+)$/.exec(v.trim());
  if (!m || Number(m[1]) < 1 || Number(m[2]) < 1) { message('Invalid size', true); return; }
  const line = lineAt(cur.proj, focusPoint());
  const r = table.createTable(b.text, line, Number(m[1]), Number(m[2]), toFull(cur.proj, editor.selectionStart) - lineOffset(b.text, line));
  session.apply(b.id, { text: r.text });
  placeOffset(lineOffset(r.text, r.line) + r.col);
}

/** Runs the edit for the heading or list item at the cursor, then puts the cursor on the line it ends on. */
/** M-up and M-down on a heading with a number: that many places, the other way when it is negative; nothing moves when there is not that much room. */
function moveTimes(text, line, dir) {
  const n = (argN() ?? 1) * dir;
  let r = { text, line };
  for (let i = 0; i < Math.abs(n); i++) r = moveSubtree(r.text, r.line, Math.sign(n));
  return r;
}
function editHere(onHeading, onItem, atEnd = false, keepColumn = false, follow = false) {
  const { line, kind } = kindAtCursor();
  const col = keepColumn && kind !== null && !sheetFocus && viewMode() === 'text' ? cursorOffset() - lineOffset(currentBuffer().text, line) : null;
  const fn = kind === 'heading' ? onHeading : kind === 'item' ? onItem : null;
  if (!fn) { message(kind === null ? 'Not at a heading or list item' : kind === 'item' ? 'Not at a heading' : 'Not at a list item'); return; }
  const start = lineOffset(currentBuffer().text, line);
  const ownLine = currentBuffer().text.slice(start).split('\n', 1)[0]; const ownCol = follow && !sheetFocus && viewMode() === 'text' ? cursorOffset() - start : 0;
  const r = runEdit((t) => fn(t, line));
  if (!r) return;
  if (follow && !sheetFocus && viewMode() === 'text') { // the cursor stays on its character
    const now = currentBuffer().text; const at = lineOffset(now, r.line);
    const is = now.slice(at).split('\n', 1)[0];
    placeOffset(at + (kind === 'heading' ? headingColumn(ownLine, is, ownCol, [...cur.a.todo.open, ...cur.a.todo.done]) : lists.itemColumn(ownLine, is, ownCol)));
    return;
  }
  if (col === null) placeCursor(r.line, atEnd);
  else { const t = currentBuffer().text; const at = lineOffset(t, r.line); placeOffset(at + Math.min(col, (t.indexOf('\n', at) < 0 ? t.length : t.indexOf('\n', at)) - at)); } // an item moves with the cursor in the same column of its line, as Emacs does
}

// What the last TAB left a heading in: pressing TAB again on it goes on from there, as in Emacs. Anything else forgets it.
let lastCycle = null;
// What the last S-TAB left the buffer in; any other key forgets it.
let lastGlobal = null;
function cycleHeading(line, force = false) {
  const b = currentBuffer();
  const again = lastCycle && lastCycle.id === b.id && lastCycle.line === line ? lastCycle.state : null;
  const r = cycle(cur.a.foldables, b.folds, line, again, { openArchived: force || openArchived() });
  if (r) { session.setFolds(b.id, r.folds); message(r.state.toUpperCase()); lastCycle = { id: b.id, line, state: r.last ?? r.state }; }
}

/** The heading the cursor is on or under. */
const enclosingHead = () => {
  const { line } = kindAtCursor();
  return [...cur.a.heads].reverse().find((x) => x.line <= line) ?? null;
};

/** Runs an edit of the enclosing heading. The cursor stays where it was in the text, or goes to the start of the heading's line when it was on it. */
function headingColumn(was, is, col, words, state = false) {
  if (state) { // a command that sets the keyword: from the space after the stars to the title, COMMENT included, the cursor goes behind the keyword, also when it is the same one (conformance 0.1.268 todo-col)
    const lead = (s) => { const stars = /^\*+ */.exec(s)[0].length; const w = /^(\S+)(?: +|$)/.exec(s.slice(stars)); return { stars, from: stars + (w && words.includes(w[1]) ? w[0].length : 0) }; };
    const a = lead(was); const from = a.from + (/^COMMENT(?: +|$)/.exec(was.slice(a.from))?.[0].length ?? 0);
    if (col >= a.stars - 1 && col <= from) return lead(is).from;
  }
  const parts = (s) => { const stars = /^\*+ */.exec(s)[0].length; const w = /^(\S+) */.exec(s.slice(stars)); const kw = w && words.includes(w[1]) ? w[0].length : 0; const tags = /[ \t]+:[\p{L}\p{N}_@#%:]+:[ \t]*$/u.exec(s); return { stars, from: stars + kw, to: tags && tags.index >= stars + kw ? tags.index : s.length }; };
  const a = parts(was); const b = parts(is);
  if (col === a.stars - 1 && was[col] === ' ' && was.slice(a.stars, a.from) !== is.slice(b.stars, b.from)) return b.from; // on the space after the stars a new keyword goes before the cursor (conformance 0.1.266 v0244)
  if (col < a.stars) return Math.min(col, is.length);
  if (a.from > a.stars && was.slice(a.stars, a.from) === is.slice(b.stars, b.from) && col < a.from) return col + b.stars - a.stars; // the keyword is the same: the cursor stays on its character in it
  if (col < a.from || (col === a.from && a.from === a.stars && b.from === b.stars)) return b.from;
  const cookie = (s, from) => /^\[#[^\]\s]+\] ?/.exec(s.slice(from))?.[0].length ?? 0;
  const had = cookie(was, a.from); const has = cookie(is, b.from);
  if (had !== has && (had === 0 || has === 0) && col <= a.to) return Math.min(is.length, had ? (col - a.from >= had ? b.from + col - a.from - had : b.from + Math.min(col - a.from, 0)) : b.from + col - a.from + has); // a priority that comes or goes: the cursor keeps its character
  if (col > a.to) return Math.max(0, is.length - (was.length - col));
  return Math.min(is.length, col + b.from - a.from);
}
function onEnclosingHeading(fn, state = false) {
  const hd = enclosingHead();
  if (!hd) { message('Not at a heading'); return; }
  const p = cursorOffset();
  const start = lineOffset(currentBuffer().text, hd.line);
  const old = currentBuffer().text.slice(start).split('\n', 1)[0];
  const onHead = !sheetFocus && p >= start && p <= start + old.length;
  const words = [...cur.a.todo.open, ...cur.a.todo.done];
  const r = runEdit((t) => fn(t, hd.line));
  if (!r) return;
  if (onHead) placeOffset(lineOffset(currentBuffer().text, r.line) + headingColumn(old, currentBuffer().text.slice(lineOffset(currentBuffer().text, r.line)).split('\n', 1)[0], p - start, words, state));
  return r;
}

/** Says what the priority of the heading at `line` is now, as Emacs does. */
function sayPriority(line) {
  const p = analyze(currentBuffer().text).heads.find((x) => x.line === line)?.priority;
  message(p ? `Priority of current item set to ${p}` : 'Priority removed');
}

/** The note Emacs asks for after a logged change: its text (empty included, which logs the heading alone), or null when cancelled (C-c C-k), which logs nothing. */
function askNote(from, to, text = `Insert note for state change from "${from}" to "${to}".`) {
  commandAsks();
  return panel((sheet, close) => {
    const input = h('textarea', { rows: '6', autocapitalize: 'sentences', 'aria-label': 'Note' });
    put(sheet, h('h2', {}, 'Insert note'), h('p', {}, text), iconRow(input), input,
      h('div', { class: 'row' }, h('button', { onclick: () => close(null) }, 'Skip'), h('button', { class: 'primary', onclick: () => close(input.value) }, 'Save')));
    input.focus();
  }).then((v) => v ?? null);
}

/** Changes the TODO state of the enclosing heading and says the new state. */
/** What the change of TODO state reads from the settings. */
const fastTodoOn = () => setting('org-use-fast-todo-selection') !== 'nil';
const tagTriggers = () => { const v = setting('org-todo-state-tags-triggers'); if (!v || v === 'nil') return []; try { return JSON.parse(v); } catch { return []; } };
const todoContext = (a, ring = false, shift = false, target = undefined) => ({ a, ring, shift, target, tagTriggers: tagTriggers(), repeatToState: (v => (v && v !== 'nil' ? v : undefined))(setting('org-todo-repeat-to-state')), doneWithTime: setting('org-log-done-with-time') !== 'nil', logReversed: setting('org-log-states-order-reversed') !== 'nil', shiftChange: setting('org-treat-S-cursor-todo-selection-as-state-change') !== 'nil', tagsColumn: tagsColumn(), logDone: logDoneMode(), logRepeat: logRepeatMode(), drawer: (t, l) => logDrawer(t, l), now: localNow(), headings: customHeadings(), checklist: modulesList().includes('org-checklist') });

/** With a region in the Emacs view a command on headings works on each one that begins in it, and on nothing when there is none (org-loop-over-headlines-in-active-region). False without a region. */
async function eachInRegion(run, { first = false } = {}) {
  if (sheetFocus || viewMode() !== 'text' || !markOf().active || !regionPM()) return false;
  const how = setting('org-loop-over-headlines-in-active-region') || 't';
  if (how === 'nil') { const p = toFull(cur.proj, focusPoint()); markOf().active = false; placeOffset(p); return false; } // only the heading of the cursor
  const { point, mark } = regionPM();
  const t = currentBuffer().text;
  let inside = cur.a.heads.filter((x) => { const o = lineOffset(t, x.line); return o >= Math.min(point, mark) && o < Math.max(point, mark); });
  if (how === 'start-level') inside = inside.filter((x) => x.level === (first ? inside[0] : cur.a.heads.filter((y) => lineOffset(t, y.line) <= Math.min(point, mark)).pop())?.level); // the level of the entry the region starts in; for tags, of the first heading in it
  inside = inside.map((x) => x.line);
  markOf().active = false;
  for (const line of inside.reverse()) await withFocus({ line }, run);
  return true;
}

/** Runs a command of core/org-moves.js that changes the text at the cursor, and says what it says. */
function textCommand(fn) {
  const r = fn(currentBuffer().text, cursorOffset());
  if (r.error) { if (r.pos !== undefined) placeOffset(r.pos); message(r.error, true); beep(); return; }
  if (r.text !== undefined) runEdit(() => ({ ...r, open: true }));
  if (r.pos !== undefined) placeOffset(r.pos);
  if (r.said) message(r.said);
}

/** Where a search for links came to an end, so the same command again goes round (C-c C-x C-n, C-c C-x C-p). */
let linkEnd = null;
function stepLink(dir) {
  const { text, id } = currentBuffer();
  const at = cursorOffset();
  const again = linkEnd && linkEnd.id === id && linkEnd.at === at && linkEnd.dir === dir;
  linkEnd = null;
  const w = narrowRange(id, cur.a);
  const lo = w ? lineOffset(text, w.from) : 0;
  const hi = w ? lineOffset(text, w.to) : text.length;
  const hit = linkFrom(text, again ? (dir > 0 ? lo - 1 : hi) : at, dir, radioNames(text));
  if (hit === null || hit < lo || hit >= hi) { linkEnd = { id, at, dir }; message('No further link found'); return; }
  revealLine(text.slice(0, hit).split('\n').length - 1);
  placeOffset(hit);
  if (again) message(`Link search wrapped back to ${dir > 0 ? 'beginning' : 'end'} of buffer`);
}

/** C-c C-x o */
function orderedHere() {
  const hd = enclosingHead();
  if (!hd) { beforeFirstHeadline(); return; }
  const r = runEdit((t) => toggleOrdered(t, hd.line));
  if (r) message(r.said);
}

let lastPair = null;
/** C-c C-x P: a property and its value typed together, as "Effort: 0:30"; C-u sets the last pair again. */
async function setPair() {
  const line = propertyPlace();
  const typed = arg !== null && lastPair !== null ? lastPair : await askText({ prompt: 'Enter a "[Property]: [value]" pair:', title: 'Set property and value', ok: 'Set' });
  if (typed === undefined) return;
  const m = /^[ \t]*([^\s:]+):[ \t]*(.*?)[ \t]*$/.exec(typed);
  if (!m) { message('Type a property, a colon and its value', true); return; }
  lastPair = typed;
  const r = runEdit((t) => setProperty(t, line, m[1], m[2]));
  if (r?.drawer != null) { const b = currentBuffer(); session.setFolds(b.id, { ...b.folds, [r.drawer]: 'all' }); }
}

/** C-c C-x v: the region as it shows, without what folding hides, goes to the kill ring. */
function copyVisible() {
  const r = regionBounds();
  if (!r) { message(NO_REGION, true); beep(); return; }
  const b = currentBuffer();
  const hidden = withoutOutsideNarrowing(b.id, cur.a, hiddenLines(cur.a.foldables, b.folds));
  killRing.kill(visibleText(b.text, r[0], r[1], hidden, linksDescribed(b) ? displayFormat : undefined), { append: false });
  toClipboard();
  markOf().active = false;
  paintOverlay();
  message('Visible strings have been copied to the kill ring.');
}

/** The timestamp the calendar commands act on: the one at the cursor or just before it, or the one of the SCHEDULED, DEADLINE or CLOSED the cursor is on. */
function calendarStamp() {
  const { text } = currentBuffer();
  const p = cursorOffset();
  return stampAt(text, p, true) ?? (p > 0 && text[p - 1] === ' ' ? stampAt(text, p - 1, true) : null);
}

/** C-c >: the Calendar at the date of the timestamp here, else (or with C-u) at today. */
function gotoCalendar() {
  const { text } = currentBuffer();
  const p = cursorOffset();
  const word = /^(?:SCHEDULED|DEADLINE|CLOSED):[ \t]*/.exec(text.slice(p));
  const s = arg !== null || viewMode() !== 'text' ? null : calendarStamp() ?? (word ? stampAt(text, p + word[0].length) : null);
  const at = s ?? dayParts(todayDate());
  Object.assign(calendarState, { y: at.y, m: at.m, day: isoOf(new Date(Date.UTC(at.y, at.m - 1, at.d))) });
  return COMMANDS['calendar']();
}

/** C-c <: the date the Calendar was left on, as a timestamp at the cursor or in the one there, which keeps its time. */
function dateFromCalendar() {
  if (!calendarState.day) { message('The Calendar has not been opened yet', true); beep(); return; }
  const date = new Date(`${calendarState.day}T00:00:00Z`);
  const s = stampAt(currentBuffer().text, cursorOffset());
  textCommand((t, p) => {
    if (!s) { const stamp = formatStamp(date); return { text: t.slice(0, p) + stamp + t.slice(p), pos: p + stamp.length }; }
    const on = new Date(date.getTime() + (s.h * 60 + s.mi) * 60000);
    return { text: t.slice(0, s.start) + formatStamp(on, { time: s.hasTime, until: s.until, repeater: s.repeater, active: s.active }) + t.slice(s.end), pos: p };
  });
}

/** C-S-right and C-S-left: the first keyword of the next or the previous set, for the heading the cursor is on. */
function keywordSet(set) {
  if (!sheetFocus && viewMode() === 'text' && kindAtCursor().kind !== 'heading') { message('Not at a heading', true); return undefined; }
  arg = { list: 16 };
  return todoStep(1, { set });
}
async function todoStep(dir, { ring = false, shift = false, target = undefined, set = 'next' } = {}) {
  const a = arg;
  // S-LEFT and S-RIGHT on a list bullet change the list's bullet
  if (!ring && a?.num !== undefined && a.num < 0 && givenArg.digits !== '-') { message(`Prefix argument ${a.num} not supported`, true); beep(); return; }
  if (!shift && await eachInRegion(() => todoStep(dir, { ring, target, set }))) return;
  if (shift && viewMode() === 'text' && !sheetFocus && !a) { const p = listPoint(); if (lists.onItemLine(currentBuffer().text, p.line)) { listEdit((t, l, c) => lists.ctrlCMinus(t, l, c, { which: dir < 0 ? 'previous' : undefined })); return; } }
  if (!ring && target === undefined && fastTodoOn() && (!a || a.list === 4)) { // keywords with letters, as in #+TODO: TODO(t) | DONE(d): the letter picks the state
    const hd = enclosingHead();
    const todo = analyze(currentBuffer().text).todo;
    if (hd && Object.keys(todo.keys).length) {
      const now = analyze(currentBuffer().text).heads.find((x) => x.line === hd.line)?.todo ?? null;
      const picked = await choose('TODO state', [
        ...todo.sequences.flatMap((q) => { const ws = [...q.open, ...q.done].filter((w) => todo.keys[w]); return ws.length ? [{ group: `${q.open.join(' ')} | ${q.done.join(' ')}` }, ...ws.map((w) => ({ label: w, key: todo.keys[w], value: w, meta: `${todo.keys[w]}${w === now ? ' · now' : ''}` }))] : []; }),
        { separator: true }, { label: 'No state', key: ' ', value: null, meta: 'SPC' },
      ]);
      if (picked === undefined) return;
      return todoStep(dir, { ring, shift, target: picked });
    }
  }
  {
    const hd = enclosingHead();
    if (hd) {
      const t = currentBuffer().text;
      const before = analyze(t);
      const from = before.heads.find((x) => x.line === hd.line)?.todo ?? null;
      const refused = blockedChange(t, hd.line, from, cycleTodo(t, hd.line, dir, tagsColumn(), targetFor({ ...todoContext(a, ring, shift, target), set }, before.todo, from, dir)).state);
      if (refused) { message(refused); return; }
    }
  }
  let note;
  let kwNote;
    const ctx = { ...todoContext(a, ring, shift, target), set };
  {
    const hd = enclosingHead();
    const need = hd ? notesNeeded(currentBuffer().text, hd.line, dir, ctx) : { first: null, kw: null };
    // org-log-repeat note: when finishing a repeating task, the note is asked for first
    if (need.first) note = await askNote(need.first.from, need.first.to, need.first.kind === 'closed' ? 'Insert note for closed todo item.' : undefined);
    if (need.kw) kwNote = await askNote(need.kw.from, need.kw.to);
  }
  const clockedHere = enclosingHead()?.line;
  let res;
  const r = onEnclosingHeading((t, l) => { res = changeTodoState(t, l, dir, ctx, { note, kwNote }); return res; }, true);
  const { said = [], same = false, noted = false } = res ?? {};
  finishedState = res?.finished ?? null;
  if (noted) message('Note stored');
  else if (said.length) message(said.at(-1));
  else if (same) message(`TODO state was already ${r?.state ?? ''}`);
  else if (r && (r.state || a)) message(`TODO state changed to ${r.state ?? ''}`);
  if (a?.list === 16) {
    const seqs = analyze(currentBuffer().text).todo.sequences;
    const at = Math.max(0, seqs.findIndex((x) => [...x.open, ...x.done].includes(r?.state ?? null)));
    message(`Keyword-Set ${at + 1}/${seqs.length}: ${[...seqs[at].open, ...seqs[at].done].join(' ')}`);
  }
  // org-clock-out-when-done: reaching a done state stops the clock running on this heading
  if (clockWhenDone() && r?.state && analyze(currentBuffer().text).todo.done.includes(r.state)) {
    const c = runningClock();
    if (c && c.buffer.id === currentBuffer().id && c.headLine === clockedHere) message(await stopClock(c, localNow()));
  }
}

/** Today as the date the prompts offer: the calendar date here, kept as a UTC date. */
/** The wall-clock time now, as the UTC fields the timestamp code reads. */
const localNow = () => { const n = new Date(); return new Date(Date.UTC(n.getFullYear(), n.getMonth(), n.getDate(), n.getHours(), n.getMinutes(), n.getSeconds())); };
const localClock = () => { const n = new Date(); return `${String(n.getHours()).padStart(2, '0')}:${String(n.getMinutes()).padStart(2, '0')}`; };
const todayDate = () => { const n = new Date(); return new Date(Date.UTC(n.getFullYear(), n.getMonth(), n.getDate())); };
const dayOf = (d) => d.toISOString().slice(0, 10);

/** The date prompt of the Document view: the typed field with a month to tap, the time, and for a new timestamp whether it is active. */
function askDateSheet({ label, base, active, canToggle, initial = '', plan = null }) {
  commandAsks();
  return panel((sheet, close) => {
    // Scheduled and Deadline: the repeater (+1w, ++1w, .+1w) and for a deadline the warning (-2d) of the stamp, as tokens in its closing part
    const tok = (re) => { const m = re.exec(plan?.suffix ?? ''); return m ? { on: true, type: m[1], n: +m[2], unit: m[3] } : null; };
    let rp = tok(/(?:^| )(\+\+|\.\+|\+)(\d+)([hdwmy])/) ?? { on: false, type: '+', n: 1, unit: 'w' };
    let wn = tok(/(?:^| )(--|-)(\d+)([hdwmy])/) ?? { on: false, type: '-', n: 2, unit: 'd' };
    const suffix = () => `${rp.on ? ` ${rp.type}${rp.n}${rp.unit}` : ''}${wn.on ? ` ${wn.type}${wn.n}${wn.unit}` : ''}`;
    const planBox = h('div', {});
    const two = (n) => String(n).padStart(2, '0');
    const iso = (y, m, d) => `${y}-${two(m)}-${two(d)}`;
    const input = h('input', { autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', 'aria-label': 'Date', placeholder: dayOf(base), value: initial });
    let shown = { y: base.getUTCFullYear(), m: base.getUTCMonth() + 1 };
    let isActive = active;
    const read = () => { try { return readDate(input.value, base); } catch { return null; } };
    const write = (d, time, until) => { input.value = `${iso(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate())}${time ? ` ${two(time[0])}:${two(time[1])}${until ? `-${until}` : ''}` : ''}`; follow(); draw(); };
    const parsed = () => { const r = read(); return r && { date: r.date, time: r.time ? [r.date.getUTCHours(), r.date.getUTCMinutes()] : null, until: r.until }; };
    const follow = () => { const p = input.value.trim() === '' ? null : parsed(); if (p) shown = { y: p.date.getUTCFullYear(), m: p.date.getUTCMonth() + 1 }; };
    const title = h('span', { style: 'font-weight:500' });
    const grid = h('div', { class: 'cal' });
    const hours = h('span', {}); const minutes = h('span', {});
    const noTime = h('button', { onclick: () => { const p = parsed() ?? { date: base, time: null }; write(p.date, p.time ? null : [new Date().getHours(), Math.floor(new Date().getMinutes() / 5) * 5], null); } });
    const activeBtn = h('button', { onclick: () => { isActive = !isActive; draw(); } });
    const bump = (part, dir) => {
      const p = parsed() ?? { date: base, time: null };
      const now = p.time ?? [new Date().getHours(), Math.floor(new Date().getMinutes() / 5) * 5];
      const t = stepTime(now[0], now[1], part, dir);
      write(p.date, [t.hour, t.minute], p.until);
    };
    function draw() {
      const p = input.value.trim() === '' ? null : parsed();
      const sel = p ? iso(p.date.getUTCFullYear(), p.date.getUTCMonth() + 1, p.date.getUTCDate()) : '';
      title.textContent = `${MONTH_NAMES[shown.m - 1]} ${shown.y}`;
      grid.replaceChildren(...['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'].map((n) => h('span', { class: 'dow' }, n)),
        ...weeksOf(monthGrid(shown.y, shown.m)).map((c) => {
          const key = iso(c.y, c.m, c.d);
          return h('button', { class: `day${c.other ? ' other' : ''}${key === dayOf(todayDate()) ? ' today' : ''}${key === sel ? ' on' : ''}`, 'aria-label': dayName(c.y, c.m, c.d), 'aria-pressed': String(key === sel),
            onclick: () => write(new Date(Date.UTC(c.y, c.m - 1, c.d)), p?.time ?? null, p?.until) }, String(c.d));
        }));
      hours.textContent = p?.time ? two(p.time[0]) : '--';
      minutes.textContent = p?.time ? two(p.time[1]) : '--';
      noTime.textContent = p?.time ? 'Off' : 'On';
      activeBtn.textContent = isActive ? 'Active' : 'Inactive';
      if (plan) drawPlan();
    }
    function drawPlan() {
      const seg = (items, now, pick) => h('div', { class: items.length === 4 ? 'seg four' : 'seg' }, ...items.map(([l, v]) => h('button', { class: v === now ? 'on' : '', 'aria-pressed': String(v === now), onclick: () => { pick(v); draw(); } }, l)));
      const step = (o, name, units) => h('div', { class: 'tpair units' }, h('div', { class: 'stepper' }, h('button', { 'aria-label': `${name} fewer`, onclick: () => { o.n = Math.max(1, o.n - 1); draw(); } }, '−'), h('span', {}, String(o.n)), h('button', { 'aria-label': `${name} more`, onclick: () => { o.n += 1; draw(); } }, '+')),
        seg(units.map((u) => [u, u]), o.unit, (v) => { o.unit = v; }));
      const off = (o, row) => { if (!o.on) for (const b of row.querySelectorAll('button')) b.disabled = true; return row; }; // dimmed and not gone, so the rows stay where they are
      const units = (o) => (o.unit === 'h' ? ['h', 'd', 'w', 'm', 'y'] : ['d', 'w', 'm', 'y']);
      const kids = [h('div', { class: 'timerow' }, h('span', {}, 'Repeat'), seg([['Off', 'off'], ['+', '+'], ['++', '++'], ['.+', '.+']], rp.on ? rp.type : 'off', (v) => { rp.on = v !== 'off'; if (rp.on) rp.type = v; })), off(rp, h('div', { class: 'timerow' }, h('span', {}, 'Every'), step(rp, 'Repeat', units(rp))))];
      if (plan.warning) {
        kids.push(h('div', { class: 'timerow' }, h('span', {}, 'Warning'), seg([['Off', 'off'], ['On', 'on']], wn.on ? 'on' : 'off', (v) => { wn.on = v === 'on'; })));
        kids.push(off(wn, h('div', { class: 'timerow' }, h('span', {}, 'Before'), step(wn, 'Warning', units(wn)))));
      }
      planBox.replaceChildren(...kids);
    }
    input.addEventListener('input', () => { follow(); draw(); });
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); close({ typed: input.value, active: isActive, suffix: plan ? suffix() : '' }); } });
    const stepper = (part, shownEl, name) => h('div', { class: 'stepper' }, h('button', { 'aria-label': `${name} earlier`, onclick: () => bump(part, -1) }, '−'), shownEl, h('button', { 'aria-label': `${name} later`, onclick: () => bump(part, 1) }, '+'));
    put(sheet, h('h2', {}, label),
      h('p', { class: 'overfield' }, `Date+time [${dayOf(base)}]:`), input,
      h('div', { class: 'calhead' }, h('button', { 'aria-label': 'Previous month', onclick: () => { shown = stepMonth(shown.y, shown.m, -1); draw(); } }, h('span', { class: 'chev left' })), title,
        h('button', { 'aria-label': 'Next month', onclick: () => { shown = stepMonth(shown.y, shown.m, 1); draw(); } }, h('span', { class: 'chev right' }))),
      grid,
      h('div', { class: 'timerow' }, h('span', {}, 'Time'), h('div', { class: 'tpair' }, stepper('hour', hours, 'Hour'), h('span', {}, ':'), stepper('minute', minutes, 'Minutes'))),
      h('div', { class: 'timerow' }, h('span', {}, 'No time'), noTime),
      plan ? planBox : null,
      canToggle ? h('div', { class: 'timerow' }, h('span', {}, 'Timestamp'), activeBtn) : null,
      h('div', { class: 'row' }, plan?.canRemove ? h('button', { onclick: () => close({ remove: true }) }, 'Remove') : h('button', { onclick: () => close(undefined) }, 'Cancel'), h('button', { onclick: () => write(todayDate(), parsed()?.time ?? null, null) }, 'Today'),
        h('button', { class: 'primary', onclick: () => close({ typed: input.value, active: isActive, suffix: plan ? suffix() : '' }) }, 'Set')));
    draw();
    // The keyboard opens only when the field is tapped, and goes away when a control below it is tapped, so the controls stay in reach.
    sheet.addEventListener('pointerdown', (e) => { if (e.target.closest('button') && !e.target.closest('.row')) input.blur(); }); // not for the buttons of the bottom row: the keyboard going away moves them, and the tap would land on a day
  });
}

/** Asks for a date ("2026-12-01", "+3d", "tomorrow 14:30") and returns the stamp text, or null when cancelled. */
async function askStamp(label, active = true, canToggle = false, preset = null, initial = '', sheetLabel = '', defaultTime = null, keepTyped = false, onSheet = false, plan = null) {
  const first = preset ?? todayDate();
  let suffix = '';
  /** The stamp an answer means; C-u: an answer without a time takes the time shown in the prompt. */
  const stampOf = (typed, base, chosen) => {
    const d = readDate(typed, base, chosen);
    if (defaultTime && !d.time) { const [hh, mm] = defaultTime.split(':').map(Number); return formatStamp(new Date(d.date.getTime() + (hh * 60 + mm) * 60000), { time: true, active, repeater: suffix }); }
    return formatStamp(d.date, { time: d.time, until: d.until, active, repeater: suffix });
  };
  let got;
  if (promptsBelow() && !onSheet) {
    commandAsks();
    got = await kmAnswer(() => askDate({ prompt: `${label ? `${label} ` : ''}Date+time [${dayOf(first)}${defaultTime ? ` ${defaultTime}` : ''}]:`, value: initial, base: first, today: todayDate(),
      calendar: setting('org-read-date-popup-calendar') !== 'nil', live: setting('org-read-date-display-live') !== 'nil', stampOf: (...a) => { try { return stampOf(...a); } catch { return null; } } }));
    if (got === undefined) return null;
  } else {
    got = await askDateSheet({ label: sheetLabel || label || (active ? 'Timestamp' : 'Inactive timestamp'), base: first, active, canToggle, initial, plan });
    if (got === undefined) return null;
    if (got.remove) return { removed: true };
    active = got.active; suffix = got.suffix ?? '';
  }
  try {
    const stamp = stampOf(got.typed, got.base ?? first, got.chosen);
    return keepTyped ? { stamp, typed: got.chosen ? stamp.slice(1, -1) : got.typed } : stamp; // a day chosen in the calendar is an answer of its own
  } catch (e) { failure(e); return null; }
}
/** ! in the date prompt: the diary of the day, in the message line. */
async function sayDiary(day) {
  const diary = await diaryData(true);
  const found = agenda([], { start: day, span: 'day', today: todayDate(), now: null, timeGrid: false, diary, contacts: contactOpts() }).days[0].entries.map((e) => e.title);
  message(found.length ? found.join('; ') : `No diary entries for ${dayHead(day, rulesNow())}`);
}
const askDate = createDatePrompt({ h, mini, pasteKey: () => !godControl.on(), diary: (day) => { sayDiary(day).catch(failure); }, dayName: (...a) => dayName(...a) });

/** After a timestamp on a CLOCK line changes, its "=> H:MM" is written again (org-clock-update-time-maybe). */
function withClockTime(text, offset) {
  const line = text.slice(0, offset).split('\n').length - 1;
  return updateClockLine(text, line)?.text ?? text;
}

/** The minutes S-up and S-down on a timestamp's minutes round to: the second number of org-time-stamp-rounding-minutes (5 by default). */
const roundingMinutes = () => Number(String(setting('org-time-stamp-rounding-minutes') ?? '').split(' ').at(-1)) || 5;
/** The time now for a new timestamp, rounded to the first number of org-time-stamp-rounding-minutes (0 and 1 keep the minute). */
function stampNow() {
  const n = String(setting('org-time-stamp-rounding-minutes') ?? '').split(' ').map(Number);
  const now = localNow();
  if (n.length < 2 || !(n[0] > 1)) return now;
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), now.getUTCHours(), Math.round(now.getUTCMinutes() / n[0]) * n[0]));
}
/** A date as typed in the date prompt, with org-read-date-prefer-future. */
const readDate = (typed, base, chosen = false) => parseDate(typed, base, todayDate(), { chosen, future: setting('org-read-date-prefer-future') || 't', now: [localNow().getUTCHours(), localNow().getUTCMinutes()] });
let lastStamp = null; // the timestamp C-c . or C-c ! has just inserted: the same key again makes it a range

/** S-up and S-down: on a timestamp they change the part under the cursor; elsewhere they are the priority keys. */
/** A step of the priority as the keys make it (0.1.244): an entry with none gets the default first; a step just after one that took the priority away comes in at the other end. */
let priorityGone = null;
function stepPriorityHere(text, line, dir) {
  const has = analyze(text).heads.find((x) => x.line === line)?.priority;
  const r = !has && priorityGone !== text && settingOn('org-priority-start-cycle-with-default', true) ? setPriority(text, line, cookieOf(priorityRange().def), tagsColumn()) : stepPriority(text, line, dir, tagsColumn());
  priorityGone = has && !analyze(r.text).heads.find((x) => x.line === line)?.priority ? r.text : null;
  return r;
}
function shiftOrPriority(dir) {
  if (inTable() && !sheetFocus) { tableEdit((t, l, c) => table.moveCell(t, l, c, 0, dir)); return; }
  if (viewMode() === 'text' && !sheetFocus) {
    const n = argN();
    const r = shiftStamp(currentBuffer().text, cursorOffset(), settingOn('org-edit-timestamp-down-means-later') ? dir : -dir, { count: Math.max(1, Math.abs(n ?? 1)), step: roundingMinutes() });
    if (r) { const b = currentBuffer(); session.apply(b.id, { text: withClockTime(r.text, r.pos) }); placeOffset(r.pos); if (r.said) message(r.said); return; }
  }
  if (!sheetFocus && viewMode() === 'text') { // on an item the keys go to the one before or after it
    const s = lists.itemStep(currentBuffer().text, lineAt(cur.proj, focusPoint()), dir);
    if (s) { placeCursor(s.line); if (s.error) { message(s.error, true); beep(); } return; }
  }
  applyPriorityRange();
  const r = onEnclosingHeading((t, l) => stepPriorityHere(t, l, dir));
  if (r) sayPriority(r.line);
}

/** S-left and S-right: on a timestamp they move the date a day; elsewhere they change the TODO state. */
function shiftDayOrTodo(dir) {
  if (inTable() && !sheetFocus) { tableEdit((t, l, c) => table.moveCell(t, l, c, dir, 0)); return; }
  const count = Math.max(1, Math.abs(argN() ?? 1)); // a number moves a date that many days; for a state or a bullet it changes nothing
  arg = null;
  if (viewMode() === 'text') {
    if (propertyLineHere()) { stepProperty(dir); return; }
    const r = shiftStamp(currentBuffer().text, cursorOffset(), dir, { sideways: true, count });
    if (r) { session.apply(currentBuffer().id, { text: withClockTime(r.text, r.pos) }); placeOffset(r.pos); return; }
  }
  todoStep(dir, { ring: true, shift: true });
}

/** C-c C-x e: sets the Effort property of the heading. An empty answer leaves the property empty, as Emacs does. */
async function setEffort(hd = enclosingHead(), next = arg !== null) {
  const line = hd?.line ?? null; // above the first heading it is a property of the file
  if (next) { // C-u goes to the next of the values that Effort_ALL allows
    const allowed = valuesFor(currentBuffer().text, line, 'Effort');
    if (!allowed.length) { message('Allowed effort values are not set', true); beep(); return; }
    const now = ownProperties(currentBuffer().text, line).find(([n]) => n.toUpperCase() === 'EFFORT')?.[1];
    const at = allowed.indexOf(now);
    if (at < 0) { message(`Unknown value ${now ?? 'nil'} among allowed values`, true); beep(); return; }
    const value = allowed[(at + 1) % allowed.length];
    runEdit((t) => setProperty(t, line, 'Effort', value));
    message(`Effort is now ${value}`);
    return;
  }
  const typed = await askText({ prompt: 'Effort:', title: 'Set effort', help: 'A duration such as 2:00, 2h, 30min or 1d 3h.', ok: 'Set' });
  if (typed === undefined) return;
  const value = typed.trim();
  if (value !== '' && !isEffort(value)) { message(`Invalid duration format: "${value}"`, true); return; }
  const r = runEdit((t) => setProperty(t, line, 'Effort', value));
  if (r) message(`Effort is now ${value}`);
}

/** org-crypt: the passphrase, asked as gpg's pinentry does. Encrypting asks twice; an empty passphrase is refused. */
let cachedPassphrase = null;
const reusePassphrase = () => setting('epa-file-cache-passphrase-for-symmetric-encryption') === 't';
async function cryptPassphrase(encrypting, { file = null, retry = false } = {}) {
  if (retry) cachedPassphrase = null; // the one kept did not work
  if (reusePassphrase() && cachedPassphrase !== null) return cachedPassphrase;
  const pass = await askPassphrase(encrypting, { file, retry });
  if (pass !== undefined && reusePassphrase()) cachedPassphrase = pass;
  return pass;
}
async function askPassphrase(encrypting, { file = null, retry = false } = {}) {
  const what = file ?? 'the entry';
  const first = await askText({ prompt: file ? `Passphrase for ${file}:` : 'Passphrase:', title: 'Passphrase', secret: true, ok: encrypting ? 'Next' : 'Decrypt',
    help: retry ? 'That passphrase did not work. Try again.' : encrypting ? `${what[0].toUpperCase()}${what.slice(1)} is encrypted with this passphrase. Without it the text cannot be recovered.` : `The passphrase ${what} was encrypted with.` });
  if (first === undefined) return undefined;
  if (first === '') { message('Empty passphrase', true); return undefined; }
  if (!encrypting) return first;
  const again = await askText({ prompt: 'Repeat passphrase:', title: 'Repeat passphrase', secret: true, ok: 'Encrypt' });
  if (again === undefined) return undefined;
  if (again !== first) { message('Passphrases do not match', true); return undefined; }
  return first;
}

/** One entry of `text` encrypted or decrypted at the heading on `line`; the entry that is already in that state is left alone. */
async function cryptOne(text, line, encrypt, pass) {
  if (encrypt) {
    const r = plainOf(text, line);
    return r === null ? text : withEncrypted(text, line, await encryptSymmetric(r.plain, pass));
  }
  const a = armoredOf(text, line);
  if (a === null) return text;
  const plain = await decryptToText(a.armored, pass);
  const id = currentBuffer().id;
  decryptedHere.set(id, [...(decryptedHere.get(id) ?? []), { head: text.split('\n')[line], armored: a.armored }]); // so the copy kept for a restart can hold the entry as it was
  return withDecrypted(text, line, plain);
}
/** The entries decrypted in each buffer, by buffer id: what the copy kept for a restart puts back (see saveSession). */
const decryptedHere = new Map();

/** org-encrypt-entry and org-decrypt-entry: the entry at the cursor. */
async function cryptEntry(encrypt, hd = enclosingHead()) {
  if (!hd) { message('Not at a heading'); return; }
  if (isEncrypted(currentBuffer().text, hd.line) === encrypt) return;
  const pass = await cryptPassphrase(encrypt);
  if (pass === undefined) return;
  try {
    const text = await cryptOne(currentBuffer().text, hd.line, encrypt, pass);
    runEdit(() => ({ text }));
    message('No crypt key set, using symmetric encryption.');
  } catch (e) { if (e instanceof PgpError) { cachedPassphrase = null; message(`${encrypt ? 'Encryption' : 'Decryption'} failed: ${e.message}`, true); } else failure(e); }
}

/** org-encrypt-entries and org-decrypt-entries: every entry tagged :crypt: in the buffer, from the top. */
async function cryptEntries(encrypt) {
  if (cryptHeadings(currentBuffer().text, { encrypted: !encrypt }).length === 0) return;
  let text = currentBuffer().text;
  let failed = null;
  try {
    for (let from = -1; ;) {
      const next = cryptHeadings(text, { encrypted: !encrypt }).find((l) => l > from);
      if (next === undefined) break;
      const pass = await cryptPassphrase(encrypt); // one prompt per entry, as in Emacs, unless the passphrase is reused
      if (pass === undefined) break;
      text = await cryptOne(text, next, encrypt, pass);
      from = next;
    }
  } catch (e) { failed = e; }
  if (text !== currentBuffer().text) runEdit(() => ({ text }));
  if (failed instanceof PgpError) cachedPassphrase = null;
  if (failed instanceof PgpError) message(`${encrypt ? 'Encryption' : 'Decryption'} failed: ${failed.message}`, true);
  else if (failed) failure(failed);
  else message('No crypt key set, using symmetric encryption.');
}

/** org-clock-into-drawer: a drawer name, null for none, or a count; org-clock-out-remove-zero-time-clocks. */
/** Where the clock lines of the heading at `line` go: its CLOCK_INTO_DRAWER property (nil, t or a name), else org-clock-into-drawer; t means LOG_INTO_DRAWER, else org-log-into-drawer, else LOGBOOK. */
/** The end of the message when a clock starts: what the clock total shows (org-clock-mode-line-total). */
const CLOCK_TOTAL = { auto: 'showing entire task time.', all: 'showing entire task time.', current: 'showing time in current clock instance', repeat: 'showing task time since last repeat.', today: "showing today's task time.", nil: '' };
function clockDrawer(text, line) {
  const prop = text === undefined ? undefined : propertiesOf(text, line).find(([k]) => k.toUpperCase() === 'CLOCK_INTO_DRAWER')?.[1];
  const raw = (prop !== undefined ? prop : setting('org-clock-into-drawer') ?? '').trim();
  return raw === '' || raw === 't' ? (logDrawer(text, line) || 'LOGBOOK') : parseIntoDrawer(raw);
}
/** org-enforce-todo-dependencies and org-enforce-todo-checkbox-dependencies as the options of blockedBy. */
const dependencyRules = () => ({ todo: (startupOf('org-enforce-todo-dependencies') ?? setting('org-enforce-todo-dependencies')) === 't', checkbox: (startupOf('org-enforce-todo-checkbox-dependencies') ?? setting('org-enforce-todo-checkbox-dependencies')) === 't' });
/** Emacs's message when a change to a done state is refused, or '' when `to` is not a done state or nothing blocks it. */
function blockedChange(text, line, from, to) {
  if (!to || (from && analyze(text).todo.done.includes(from)) || !analyze(text).todo.done.includes(to)) return '';
  const why = blockedBy(text, line, dependencyRules());
  return why ? `TODO state change from ${from ?? ''} to ${to} blocked (by ${why})` : '';
}
const clockWhenDone = () => setting('org-clock-out-when-done') !== 'nil';
const clockRemoveZero = () => setting('org-clock-out-remove-zero-time-clocks') === 't';
/** The headings clocked in last, newest first ({ id, title }), up to org-clock-history-length (5): C-c C-x C-x clocks in the first, C-u C-c C-x C-j picks one. */
const clockHistory = [];
const lastClocked = () => clockHistory[0] ?? null;
function rememberClock(id, title) {
  const i = clockHistory.findIndex((x) => x.id === id && x.title === title);
  if (i >= 0) clockHistory.splice(i, 1);
  clockHistory.unshift({ id, title });
  clockHistory.length = Math.min(clockHistory.length, 5);
}

/** The running clock, looked for in every open buffer: { buffer, clockLine, headLine, title, start } or null. The one started here comes before one left open. */
const openClockMemo = new Map();
function runningClock() {
  let first = null;
  for (const b of session.state().buffers) {
    let m = openClockMemo.get(b.id);
    if (!m || m.text !== b.text) { m = { text: b.text, open: openClocks(b.text).reverse() }; openClockMemo.set(b.id, m); }
    const here = m.open.find((c) => clockAway.mine(c));
    if (here) return { buffer: b, ...here };
    if (!first && m.open.length) first = { buffer: b, ...m.open[0] };
  }
  return first;
}

/** The clock string for the mode line while a clock runs (org-clock-clocked-in-display, org-clock-mode-line-total, org-clock-string-limit), or ''. */
function clockModeText() {
  if (!['mode-line', 'both'].includes(setting('org-clock-clocked-in-display') || 'mode-line')) return '';
  const c = runningClock();
  if (!c) return '';
  const kind = setting('org-clock-mode-line-total') || 'auto';
  const minutes = clockMinutes(c.buffer.text, c.headLine, localNow(), kind === 'nil' ? 'all' : kind);
  const effort = effortMinutes(propertiesOf(c.buffer.text, c.headLine).find(([k]) => k.toUpperCase() === 'EFFORT')?.[1]);
  return clockString(minutes, effort, clockHeading(c.title), Number(setting('org-clock-string-limit')) || 0, (m) => fromMinutes(m, durationFormat())).trimEnd();
}

/** C-c C-x C-j: goes to the heading being clocked, else to the one clocked last (org-clock-goto-may-find-recent-task). With C-u, picks from the headings clocked lately. */
async function clockGoto(pick = false) {
  let target = null;
  const c = runningClock();
  if (pick) {
    if (!clockHistory.length) { message('No active or recent clock task', true); return; }
    const i = await choose('Select task to go to', clockHistory.map((x, n) => ({ label: x.title, meta: session.state().buffers.find((b) => b.id === x.id)?.title ?? '', value: n })));
    if (i === undefined) return;
    target = clockHistory[i];
  } else if (c) target = { id: c.buffer.id, title: c.title, line: c.headLine };
  else if (setting('org-clock-goto-may-find-recent-task') !== 'nil' && lastClocked()) { target = lastClocked(); message('No running clock, this is the most recently clocked task'); }
  else { message('No active or recent clock task', true); return; }
  const b = session.state().buffers.find((x) => x.id === target.id);
  const hd = b && analyze(b.text).heads.find((x) => (target.line === undefined ? x.title === target.title : x.line === target.line));
  if (!hd) { message('No active or recent clock task', true); return; }
  goToHeading(b.id, hd.line);
}
function goToHeading(id, line) {
  leaveHere();
  if (id !== shownId) session.select(id);
  revealLine(line);
  placeAt(lineStart(currentBuffer().text, line + 1));
}

/** The minutes to keep, or since the person was back: a number from 0 to `total`. Resolves with it, BACK, or undefined. */
function askMinutes({ title, text, total, back, ok }) {
  commandAsks();
  return panel((sheet, close) => {
    const input = h('input', { type: 'text', inputmode: 'numeric', autocomplete: 'off', value: String(total), 'aria-label': 'Minutes' });
    const wrong = h('p', { class: 'error', hidden: '' });
    const done = () => { const v = input.value.trim(); const n = v === '' ? total : /^\d+$/.test(v) ? Number(v) : NaN; if (n <= total) close(n); else { wrong.textContent = `Type a whole number from 0 to ${total}`; wrong.hidden = false; } };
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); done(); } });
    put(sheet, h('h2', {}, title), h('p', {}, text), input, wrong, h('div', { class: 'row' }, h('button', { onclick: () => close(BACK) }, back), h('button', { class: 'primary', onclick: done }, ok)));
    input.focus(); input.select();
  });
}
/** Time away from the clock and clocks left open (app/ui/clockaway.js): what it needs of the app. */
const clockAway = createClockAway({
  BACK, ask, askMinutes, choose, failure, message, setting,
  now: () => localNow(),
  running: () => runningClock(),
  beforeAsking: () => { dismissed = false; },
  stamp: (d) => formatStamp(d, { time: true, active: false }),
  async askTime() {
    const t = await askStamp('', false, false, null, '', localClock());
    return t === null ? null : readDate(t.slice(1, -1).replace(/ [^\d ]+/, ''), todayDate()).date;
  },
  async files() {
    const list = [];
    const add = (b, name) => { if (!list.some((f) => (b ? f.id === b.id : f.name === name))) list.push(b ?? null); };
    const open = () => session.state().buffers.filter((b) => b.mode === 'org' && !b.kind);
    if (rawAgendaNames().some((n) => isFolderName(n) && !folderFiles.has(n))) await loadAgendaFolders();
    for (const raw of agendaFileNames()) {
      const name = canonicalName(raw);
      const b = open().find((x) => x.name === name);
      if (b) { add(b); continue; }
      if (/\.gpg$/i.test(name)) continue; // it would ask for a passphrase at every clock-in
      try { const f = await app.storage.read(name, { cached: true }); if (f) list.push({ id: null, name, title: shortName(name), text: f.text }); } catch { /* not reachable now: it is asked about another time */ }
    }
    for (const b of open()) add(b);
    return list;
  },
  async open(clock) {
    let id = clock.file.id ?? session.state().buffers.find((b) => b.name === clock.file.name)?.id ?? null;
    if (id === null) { const front = shownId; const r = await openFile(clock.file.name); if (!r.ok) return null; id = r.id; if (front !== null) session.select(front); }
    const buffer = session.state().buffers.find((b) => b.id === id);
    const at = buffer && openClocks(buffer.text).find((c) => c.start.getTime() === clock.start.getTime() && c.title === clock.title);
    return at ? { buffer, ...at } : null;
  },
  oneStep(id) { const text = session.state().buffers.find((b) => b.id === id).text; const depth = session.depth(id); return () => session.joinFrom(id, depth, text); },
  stop: (c, at) => stopClock(session.state().buffers.some((b) => b.id === c.buffer.id && b.text === c.buffer.text) ? c : { ...c, buffer: session.state().buffers.find((b) => b.id === c.buffer.id) }, at),
  cancel: (c) => applyFollowing(c.buffer.id, cancelClock(c.buffer.text, c.clockLine).text),
  async start(c, at) {
    const { text } = session.state().buffers.find((b) => b.id === c.buffer.id);
    const r = clockIn(text, c.headLine, at, clockDrawer(text, c.headLine));
    applyFollowing(c.buffer.id, r.text);
    rememberClock(c.buffer.id, c.title);
    clockAway.started(at);
    alertHook('org-clock-in-hook', 'clock');
    return `Clock starts at ${r.started}`;
  },
  go: (c) => goToHeading(c.buffer.id, c.headLine),
});


/** Gives the heading at `line` that TODO keyword, whether or not it has one, the way org-todo does for the clock switch and the Agenda's bulk action: the CLOSED stamp, the repeater, and the State log line or note a log marker asks for (Emacs 30.1, probes 192 to 194). Returns { text, state } with the keyword the heading ends in, or null when it is already in it or the keyword is unknown. */
async function changeState(btext, line, target, enforce = false) {
  const an = analyze(btext);
  const cur = an.heads.find((x) => x.line === line)?.todo ?? null;
  if (cur === target || ![...an.todo.open, ...an.todo.done].includes(target)) return null;
  const own = loggingOf(btext, line);
  const done = own?.logDone ?? logDoneMode(); const repeat = own?.logRepeat ?? logRepeatMode();
  const refused = enforce ? blockedChange(btext, line, cur, target) : '';
  if (refused) return { text: btext, state: cur, refused };
  let text = cycleTodo(btext, line, 0, tagsColumn(), target).text;
  const opens = an.todo.open[0];
  if (an.todo.done.includes(target) && !an.todo.done.includes(cur ?? '')) {
    const repeats = completeRepeat({ text, line, from: cur ?? '', to: target, reopen: opens, now: localNow(), drawer: logDrawer(), log: repeat !== 'off', note: null });
    let note;
    if (done === 'note') note = await askNote(cur ?? '', target, 'Insert note for closed todo item.');
    else if (repeats && repeat === 'note') note = await askNote(cur ?? '', target);
    const rep = completeRepeat({ text, line, from: cur ?? '', to: target, reopen: opens, now: localNow(), drawer: logDrawer(), log: repeat !== 'off', note, closing: done === 'note', headings: customHeadings() });
    if (rep) { const parent = analyze(rep.text).heads.find((x) => x.line === line)?.parent; return { text: parent ? recountAbove(rep.text, parent.line) : rep.text, state: opens, finished: target }; }
    if (done !== 'off') {
      text = setClosed(text, line, localNow());
      if (typeof note === 'string') text = addLogEntry(text, line, { heading: headingFor('done', { state: target, old: cur ?? '' }), note, drawer: logDrawer(text, line), bare: true });
    }
  }
  const m = stateMark(own?.marks ?? an.todo.marks, cur, target);
  if (m) {
    const kwNote = m === 'note' ? await askNote(cur ?? '', target) : undefined;
    if (kwNote !== null) text = addLogEntry(text, line, { heading: headingFor('state', { state: target, old: cur ?? '' }), note: kwNote, drawer: logDrawer(text, line), bare: true });
  }
  return { text, state: target };
}

/** org-clock-in-switch-to-state and org-clock-out-switch-to-state: the message, or ''. */
async function switchState(id, line, target) {
  if (!target) return '';
  const r = await changeState(session.state().buffers.find((x) => x.id === id).text, line, target, true);
  if (!r) return '';
  if (r.refused) return r.refused;
  session.apply(id, { text: r.text });
  return `TODO state changed to ${r.state}`;
}

/** Stops the running clock and says so; returns the message text. */
async function stopClock(c, now) {
  const switched = await switchState(c.buffer.id, c.headLine, setting('org-clock-out-switch-to-state'));
  if (switched) c = { ...c, buffer: session.state().buffers.find((x) => x.id === c.buffer.id) };
  const r = clockOut(c.buffer.text, c.clockLine, c.start, now, clockRemoveZero());
  let text = r.text;
  // org-log-note-clock-out: a note, under the clock line, with the clock-out heading (empty unless org-log-note-headings sets one)
  if (setting('org-log-note-clock-out') === 't' && !r.removed) {
    const note = await askNote('', '', 'Insert note for stopped clock.');
    if (typeof note === 'string' && note.trim() !== '') {
      const lines = text.split('\n');
      const head = headingFor('clock-out');
      const body = note.replace(/\n+$/, '').split('\n');
      const entry = head === '' ? [`- ${body[0]}`, ...body.slice(1).map((l) => (l === '' ? l : `  ${l}`))] : [`- ${head} \\\\`, ...body.map((l) => (l === '' ? l : `  ${l}`))];
      lines.splice(c.clockLine + 1, 0, ...entry);
      text = lines.join('\n');
    }
  }
  applyFollowing(c.buffer.id, text);
  if (clockAway.mine(c)) clockAway.stopped();
  alertHook('org-clock-out-hook', 'clock');
  return `${switched ? switched + '. ' : ''}Clock stopped at ${r.stopped} after ${fromMinutes((now.getTime() - c.start.getTime()) / 60000, durationFormat())}${r.removed ? ' => LINE REMOVED' : ''}`;
}

/** The format org-duration-format names; the Emacs default when it is unset. */
function durationFormat() {
  setDurationUnits(setting('org-duration-units'));
  return parseDurationFormat(setting('org-duration-format') || DEFAULT_FORMAT_TEXT);
}

/** Files a clocktable names (scope), read for it: the file list in the block and, for the agenda scope, the agenda files. */
async function dblockContext(text) {
  const need = neededFiles(text);
  if (need.agenda) await loadAgendaFolders();
  const names = [...new Set([...need.names, ...(need.agenda ? agendaFileNames() : [])])];
  const files = new Map();
  for (const n of names) { try { const f = await app.storage.read(n); if (f) files.set(n, f.text); } catch { /* a file that cannot be read is an empty one */ } }
  return { fileName: currentBuffer().name ?? '', now: localNow(), files, agenda: need.agenda ? agendaFileNames() : [], durationFormat: durationFormat(), defaultFormat: setting('org-columns-default-format') || undefined, skipArchived: setting('org-columns-skip-archived-trees') !== 'nil' && setting('org-columns-skip-archived-trees') !== false };
}

/** C-c C-x C-u: updates the dynamic block at the cursor; with C-u, every block of the buffer. */
async function updateDynamicBlock(all) {
  const b = currentBuffer();
  const ctx = await dblockContext(b.text);
  const at = sheetFocus ? sheetFocus.line : viewMode() === 'text' ? lineAt(cur.proj, focusPoint()) : (enclosingHead()?.line ?? 0);
  try {
    if (all || arg?.list) {
      const n = dynamicBlocks(b.text).length;
      if (!n) { message('No dynamic blocks', true); return; }
      const r = updateAllBlocks(b.text, ctx);
      runEdit(() => ({ text: r.text, line: at }));
      message(`${r.count} dynamic block${r.count === 1 ? '' : 's'} updated`);
      return;
    }
    const blk = dynamicBlocks(b.text).find((x) => at >= x.line && at <= x.end);
    if (!blk) { message('Not at a dynamic block', true); return; }
    const r = updateBlock(b.text, blk.line, ctx);
    runEdit(() => ({ text: r.text, line: at }));
    message(r.said);
  } catch (e) { message(e.message, true); }
}

/** C-c C-x C-r: puts a clocktable block for the current subtree at the cursor and fills it. */
async function clockReportHere() {
  const prefix = !!arg;
  const b = currentBuffer();
  const ctx = await dblockContext(b.text);
  const at = viewMode() === 'text' ? lineAt(cur.proj, focusPoint()) : (enclosingHead()?.line ?? 0);
  try {
    const r = clockReport(b.text, at, { ...ctx, prefix });
    runEdit(() => ({ text: r.text, line: r.line }));
    message(r.said);
  } catch (e) { message(e.message, true); }
}

/** C-c C-x C-i: clocks in on the heading at the cursor, stopping any clock running elsewhere first. */
async function clockInHere(hd = enclosingHead(), back = false) {
  if (!hd) { message('Not at a heading'); return; }
  let b = currentBuffer();
  let c = runningClock();
  if (c && !clockAway.mine(c)) c = null; // one left open is not running: it is asked about
  if (c && c.buffer.id === b.id && inClockedEntry(b.text, c.headLine, hd.line)) { message(`Clock continues in "${c.title}"`); return; }
  // answers about clocks left open can move the heading's line, but no heading comes or goes
  const nth = analyze(b.text).heads.findIndex((x) => x.line === hd.line);
  if (!(await clockAway.beforeClockIn(c !== null))) return;
  const now = await clockAway.startTime(localNow());
  if (now === null) { message('Quit'); return; }
  if (currentBuffer().id !== b.id) session.select(b.id);
  b = currentBuffer();
  hd = analyze(b.text).heads[nth];
  c = runningClock();
  if (c && !clockAway.mine(c)) c = null;
  let said = '';
  if (c) said = await stopClock(c, localNow());
  { const to = setting('org-clock-in-switch-to-state'); const { open, done } = analyze(b.text).todo; if (to && to !== 'nil' && ![...open, ...done].includes(to)) { message(`State \u2018${to}\u2019 not valid in this file`, true); beep(); return; } }
  const switched = await switchState(b.id, hd.line, setting('org-clock-in-switch-to-state'));
  const r = runEdit((t) => clockIn(t, hd.line, now, clockDrawer(t, hd.line)));
  if (r) {
    rememberClock(b.id, hd.title);
    clockAway.started(now);
    alertHook('org-clock-in-hook', 'clock');
    askNotifyPermission();
    message(`${said ? said + '. ' : ''}${switched ? switched + '. ' : ''}Clock starts at ${r.started} - ${CLOCK_TOTAL[setting('org-clock-mode-line-total') || 'auto'] ?? ''}${back ? ` Clocking back: ${hd.title} (in ${b.name ?? ''})` : ''}`);
  }
}

/** C-c C-x C-x: clocks in the heading clocked last. */
async function clockInLast() {
  const last = lastClocked();
  if (!last) { message('No last clock', true); return; }
  const b = session.state().buffers.find((x) => x.id === last.id);
  const hd = b && analyze(b.text).heads.find((x) => x.title === last.title);
  if (!hd) { message('No last clock', true); return; }
  if (currentBuffer().id !== b.id) { message('The last clocked heading is in another buffer', true); return; }
  await clockInHere(hd, true);
}

/** C-c C-x C-o: stops the running clock. */
async function clockOutNow() {
  const c = runningClock();
  if (!c) { message('No active clock', true); return; }
  message(await stopClock(c, localNow()));
}

/** C-c C-x C-e: changes the Effort of the clocked heading by a signed amount (+0:30, -15min) or to a new value. */
async function clockModifyEffort() {
  const c = runningClock();
  if (!c) { message('No active clock', true); return; }
  const typed = await askText({ prompt: 'Effort (+/- or new):', title: 'Modify effort estimate', help: 'A duration such as 2:00, or +0:30 and -15min to change the current one.', ok: 'Set' });
  if (typed === undefined) return;
  const v = typed.trim();
  const m = /^([+-])\s*(.+)$/.exec(v);
  const delta = effortMinutes(m ? m[2] : v);
  if (v === '' || delta === null) { message(`Invalid duration format: "${v}"`, true); return; }
  const cur = effortMinutes(propertiesOf(c.buffer.text, c.headLine).find(([k]) => k.toUpperCase() === 'EFFORT')?.[1] ?? '') ?? 0;
  const next = Math.max(0, m ? cur + (m[1] === '-' ? -delta : delta) : delta);
  const value = fromMinutes(next, 'h:mm');
  session.apply(c.buffer.id, { text: setProperty(c.buffer.text, c.headLine, 'Effort', value).text });
  message(`Effort is now ${value}`);
}

/** C-c C-x C-q: drops the running clock without recording it. */
function clockCancel() {
  const c = runningClock();
  if (!c) { message('No active clock', true); return; }
  applyFollowing(c.buffer.id, cancelClock(c.buffer.text, c.clockLine).text);
  if (clockAway.mine(c)) clockAway.stopped();
  message('Clock canceled');
}

/** C-c [ puts the current file on the agenda files; C-c ] takes it off. */
function agendaFileAdd() {
  const name = currentBuffer()?.name;
  if (!name) { message('This buffer is not visiting a file', true); return; }
  const listed = agendaFileNames().includes(name);
  addAgendaFile(name);
  message(listed ? 'File moved to front of agenda file list' : 'File added to front of agenda file list');
}
function agendaFileRemove() {
  const name = currentBuffer()?.name;
  if (!name) { message('This buffer is not visiting a file', true); return; }
  const names = rawAgendaNames();
  if (!names.includes(name)) { message(`File was not in list: ${name} (not removed)`); return; }
  setAgendaFileNames(names.filter((n) => n !== name));
  message(`Removed from Org Agenda list: ${name}`);
}

/** C-c C-s and C-c C-d: the date; C-u takes it away and C-u C-u sets its delay or warning period. */
async function planCommand(keyword, label, said) {
  const n = arg?.list;
  const one = () => (n === 4 ? unplanHere(keyword) : n === 16 ? warnHere(keyword) : planHere(keyword, label, said));
  if (!await eachInRegion(one)) await one();
}
/** C-u C-u C-c C-s and C-u C-u C-c C-d: the days between the date and the one answered become the delay or the warning period, -2d (Org manual, "Inserting deadlines or schedules"). */
async function warnHere(keyword, hd = enclosingHead()) {
  if (!hd) { message('Not at a heading'); return; }
  const old = planningStamp(currentBuffer().text, hd.line, keyword);
  if (old === null) { message(keyword === 'SCHEDULED' ? 'No scheduled information to update' : 'No deadline information to update', true); beep(); return; }
  const [, y, m, d] = /(\d{4})-(\d\d)-(\d\d)/.exec(old);
  const day = Date.UTC(+y, +m - 1, +d);
  const got = await askStamp(keyword === 'SCHEDULED' ? 'Delay starting from' : 'Warn starting from', true, false, new Date(day));
  if (got === null) return;
  const [, y2, m2, d2] = /(\d{4})-(\d\d)-(\d\d)/.exec(got);
  const days = Math.abs(Math.round((Date.UTC(+y2, +m2 - 1, +d2) - day) / 86400000));
  const stamp = `<${old.slice(1, -1).replace(/ --?\d+[hdwmy](?=$| )/, '')} -${days}d>`;
  runEdit((t) => replacePlanning(t, hd.line, keyword, stamp));
  message(`${keyword === 'SCHEDULED' ? 'Delay' : 'Warning period'}: ${days} day${days === 1 ? '' : 's'}`);
}

async function planHere(keyword, label, said, hd = enclosingHead()) {
  if (!hd) { message('Not at a heading'); return; }
  // the date already set is the default of the prompt, as org-read-date takes it
  const set = /(\d{4})-(\d\d)-(\d\d)/.exec(planningStamp(currentBuffer().text, hd.line, keyword) ?? '');
  // a time that was set comes with it, as Emacs puts it in the minibuffer (a range as its start and length)
  const setTime = timePrefill(planningStamp(currentBuffer().text, hd.line, keyword));
  const suffix = /\d{4}-\d\d-\d\d(?: [^\s\d>\]+.-][^\s>\]]*)?(?: \d{1,2}:\d\d(?:-\d{1,2}:\d\d)?)?((?: (?:\+\+|\.\+|\+|--|-)\d+[hdwmy])*)[>\]]/.exec(planningStamp(currentBuffer().text, hd.line, keyword) ?? '')?.[1] ?? '';
  let stamp = await askStamp(label, true, false, set ? new Date(Date.UTC(+set[1], +set[2] - 1, +set[3])) : null, setTime, '', null, false, false, { suffix, warning: keyword === 'DEADLINE', canRemove: set !== null });
  if (stamp === null) return;
  if (stamp.removed) { await unplanHere(keyword, hd); return; }
  if (suffix && viewMode() === 'text' && !/ (?:\+\+|\.\+|\+|--|-)\d+[hdwmy]/.test(stamp)) stamp = `${stamp.slice(0, -1)}${suffix}>`; // the repeater and the warning period stay with a new date; the date sheet shows them to change
  // org-log-reschedule and org-log-redeadline: changing a date that was set leaves a line saying so
  const mode = logMode(keyword === 'SCHEDULED' ? 'org-log-reschedule' : 'org-log-redeadline');
  const old = mode === 'off' ? null : planningStamp(currentBuffer().text, hd.line, keyword);
  const what = keyword === 'SCHEDULED' ? 'Rescheduled from' : 'New deadline from';
  const changed = old !== null; // the same date again leaves a line too, as in Emacs
  // Cancelling the note leaves the line out, as C-c C-k does in Emacs. The new date stays either way.
  const asked = changed && mode === 'note' ? await askNote('', '', keyword === 'SCHEDULED' ? 'Insert note for rescheduling.' : 'Insert note for changing deadline.') : undefined;
  const note = typeof asked === 'string' ? asked : undefined;
  runEdit((t) => {
    // org-schedule takes the CLOSED stamp away
    const r = setPlanning(dropClosed(t, hd.line), hd.line, keyword, stamp);
    if (!changed || (mode === 'note' && asked === null)) return r;
    return { ...r, text: addLogEntry(r.text, hd.line, { heading: headingFor(keyword === 'SCHEDULED' ? 'reschedule' : 'redeadline', { state: `[${stamp.slice(1, -1)}]`, old }), note, drawer: logDrawer(r.text, hd.line), bare: true }) };
  });
  message(`${said} ${stamp}`);
  if (typeof note === 'string') message('Note stored');
}

/** C-u C-c C-s and C-u C-c C-d: takes the schedule or the deadline away, leaving a log line (and a note, when asked for) as org-log-reschedule and org-log-redeadline say. */
async function unplanHere(keyword, hd = enclosingHead()) {
  if (!hd) { message('Not at a heading'); return; }
  const sched = keyword === 'SCHEDULED';
  const old = planningStamp(currentBuffer().text, hd.line, keyword);
  if (old === null) { message(sched ? 'Entry was not scheduled' : 'Entry had no deadline to remove'); return; }
  const mode = logMode(sched ? 'org-log-reschedule' : 'org-log-redeadline');
  const asked = mode === 'note' ? await askNote('', '', sched ? 'Insert note for no longer scheduled.' : 'Insert note for removing deadline.') : undefined;
  runEdit((t) => {
    const r = removePlanning(t, hd.line, keyword);
    if (mode === 'off' || asked === null) return r;
    return { ...r, text: addLogEntry(r.text, hd.line, { heading: headingFor(sched ? 'delschedule' : 'deldeadline', { old }), note: typeof asked === 'string' ? asked : undefined, drawer: logDrawer(r.text, hd.line), bare: true }) };
  });
  message(sched ? 'Entry is no longer scheduled.' : 'Entry no longer has a deadline.');
  if (typeof asked === 'string') message('Note stored');
}

/** Adds a timestamp at the end of the heading's own text, as a new body line. */
async function addTimestampBody(hd) {
  const stamp = await askStamp('', true, true);
  if (stamp === null) return;
  const body = bodyOf(currentBuffer().text, hd.line);
  runEdit((t) => setBody(t, hd.line, body === '' ? stamp : `${body.replace(/\n$/, '')}\n${stamp}`));
}

async function insertTimestamp(active) {
  const at0 = cursorOffset();
  // On a timestamp the command changes that stamp: the prompt starts from its date, a repeater is kept, a time or range is not.
  // the cursor may also be just after the closing bracket
  let old = viewMode() === 'text' ? (stampAt(currentBuffer().text, at0) ?? (at0 > 0 ? stampAt(currentBuffer().text, at0 - 1) : null)) : null;
  const again = lastStamp !== null && lastStamp.at === at0 && lastStamp.text === currentBuffer().text && commandNumber - lastStamp.command <= 3;
  if (again) old = null;
  const rounded = !old && arg !== null ? stampNow() : null;
  const base = old ? new Date(Date.UTC(old.y, old.m - 1, old.d)) : rounded ? new Date(Date.UTC(rounded.getUTCFullYear(), rounded.getUTCMonth(), rounded.getUTCDate())) : again ? lastStamp.day : null;
  // C-u on a stamp: the prompt shows its time (the start of a range; 00:00 when it has none) and the stamp keeps one
  const given = arg;
  const now = given?.list === 16; // C-u C-u: the time now, without asking
  const withTime = !old ? (rounded ? rounded.toISOString().slice(11, 16) : null) : given !== null && !now ? (old.hasTime ? `${String(old.h).padStart(2, '0')}:${String(old.mi).padStart(2, '0')}` : '00:00') : null;
  const got = now && viewMode() === 'text' ? { stamp: formatStamp(stampNow(), { time: true, active }), typed: 'now' } : await askStamp('', active, true, base, '', '', withTime, true);
  if (got === null) return;
  let stamp = got.stamp ?? got;
  if (old?.hasTime && got.typed === '' && withTime === null) stamp = formatStamp(new Date(Date.UTC(old.y, old.m - 1, old.d, old.h, old.mi)), { time: true, active }); // the date shown, taken as it is, keeps its time
  if (old && +(/^(\d\d):\d\d$/.exec(got.typed ?? '')?.[1] ?? 0) > 23) stamp = formatStamp(base, { active }); // no such time: the date stays, without one
  if (old) {
    if (old.repeater) stamp = `${stamp.slice(0, -1)}${old.repeater}${stamp.slice(-1)}`;
    const r = runEdit((t) => ({ text: t.slice(0, old.start) + stamp + t.slice(old.end), pos: old.start + stamp.length }));
    if (r) { placeOffset(r.pos - (old.repeater ? 1 : 0)); message('Timestamp updated'); }
    return;
  }
  const at = cursorOffset();
  const r = runEdit((t) => insertStamp(t, at, again ? `--${stamp}` : stamp));
  if (r) placeOffset(r.pos);
  const m = /(\d{4})-(\d\d)-(\d\d)/.exec(stamp);
  if (r && !again && viewMode() === 'text') lastStamp = { at: r.pos, text: currentBuffer().text, command: commandNumber, day: new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])) };
}

/** Calls `fn(line)` with the line of the enclosing heading. */
function withHeading(fn) {
  const hd = enclosingHead();
  if (!hd) { message('Not at a heading'); return; }
  return fn(hd.line);
}

/**
 * M-RET, C-RET and their TODO forms on a heading or the text under it, as Emacs does them (conformance 0.1.215): `a` is the prefix (4, 16 or 0),
 * `respect` puts the heading after the subtree, `todo` makes it a TODO heading. The cursor goes to the new heading's text.
 */
function insertHeadingCommand({ a = 0, respect = false, todo = false } = {}) {
  let off = cursorOffset();
  { const t = currentBuffer().text; if (!maySplit('headline') && off > 0 && t[off - 1] !== '\n') off = t.indexOf('\n', off) < 0 ? t.length : t.indexOf('\n', off); } // org-M-RET-may-split-line
  const r = runEdit((t) => {
    const line = t.slice(0, off).split('\n').length - 1;
    const col = off - (t.lastIndexOf('\n', off - 1) + 1);
    return insertHeading(t, line, col, { arg: a, respect: respect || respectContent(), todo: todo ? newTodoKeyword(t, col === 0 && a === 0 && !respect && !respectContent() && /^\*+ /.test(t.slice(off, off + 60)) ? line - 1 : line) : null, blank: blankHeading() });
  });
  if (r) placeOffset(r.pos);
}

/** The universal argument typed or tapped so far, and the one the running command sees (a command reads it before it first waits). */
let argState = NO_ARG;
let arg = null;
/** The argument as it was typed, which M-x hands on to the command it runs. */
let givenArg = NO_ARG;
/** prefix-numeric-value: the argument as a number (C-u is 4), or null when there is none. */
/** Where `count` words forward (or back) from point lead; the argument gives the count and a negative one goes the other way. */
function moveWords(dir) {
  let n = (argN() ?? 1) * dir;
  let p = focusPoint();
  for (; n > 0; n--) p = forwardWord(editor.value, p);
  for (; n < 0; n++) p = backwardWord(editor.value, p);
  return p;
}
let lastDefunMark = null;
const argN = () => (arg === null ? null : arg.num ?? arg.list);
const ARG_KEYS = /^(universal-argument|negative-argument|argument-\d)$/;
/** Reads the setup files of the current buffer again and applies its #+ settings: C-c C-c on a #+ line, and M-x org-mode. */
async function refreshSetup() {
  const b = currentBuffer();
  setupSaid.clear();
  const { missing } = await loadSetups(b.name, b.text, async (n) => (await app.storage.read(n))?.text ?? null);
  session.realign(b.id);
  render();
  if (missing.length) message(missing[0], true); else message('Local setup has been refreshed');
}

/** M-x org-mode, text-mode, fundamental-mode, emacs-lisp-mode: the buffer keeps its text and undo history. */
function setMajorMode(mode) {
  const b = currentBuffer();
  if (!b || b.kind) return;
  if (b.readOnly) { message(`Buffer is read-only: #<buffer ${b.title}>`, true); beep(); return; }
  leaveHere();
  session.setMode(b.id, mode);
  if (mode === 'org') refreshSetup();
}

function invoke(name) {
  if (name !== 'recenter-top-bottom' && name !== 'move-to-window-line-top-bottom') lastRecenter = null;
  typingRun = null;
  if (ARG_KEYS.test(name)) return COMMANDS[name]();
  if (name !== 'undo' && name !== 'redo') undoRow = null;
  if (!/^cycle/.test(name)) emptyRow = null;
  arg = argValue(argState);
  givenArg = argState;
  argState = NO_ARG;
  if (name !== 'repeat') lastRepeatable = { name, arg };
  kmacro.busy++;
  let done;
  try { done = COMMANDS[name](); return done; } finally { arg = null; const over = () => { kmacro.busy--; }; if (typeof done?.then === 'function') done.then(over, over); else over(); }
}
/** C-x z: the last command with its argument, and a bare z after it repeats it again; typing a character repeats as a z. */
let lastRepeatable = null;
let repeatArmed = false;
/** The M-/ in progress: the state it left, kept only while M-/ is the command before. */
let lastDab = null;
let wasDab = null;
/** C-l and M-r cycle through the middle, the top and the bottom while they follow each other: the step they were at and where the cursor was. */
let lastRecenter = null;
const echoArg = () => message(`${argLabel(argState)}-`);

/** Whole-buffer visibility with an argument: S-TAB with a number shows the headings down to that level and C-u goes back to the startup visibility; TAB's C-u cycles, C-u C-u is the startup visibility and C-u C-u C-u shows everything. */
function globalVisibility(a, fromTab) {
  const b = currentBuffer();
  const set = (folds, text) => { session.setFolds(b.id, folds); message(text); };
  if (!fromTab && a?.num > 0) { set(contents(cur.a.heads, a.num), `Content view to level: ${a.num}`); return; }
  if (!fromTab && a?.list === 4) { set(startupFolds(b.text, { openArchived: openArchived(), drawers: false }), 'Startup visibility, plus VISIBILITY properties.'); return; }
  if (fromTab && a?.list === 16) { set(startupFolds(b.text, { openArchived: openArchived(), drawers: false }), 'Startup visibility, plus VISIBILITY properties'); return; }
  if (fromTab && a?.list >= 64) { set({}, 'Entire buffer visible, including drawers'); return; }
  const r = cycleGlobal(cur.a.heads, b.folds, { openArchived: openArchived(), last: lastGlobal && lastGlobal.id === b.id ? lastGlobal.state : null });
  lastGlobal = { id: b.id, state: r.state };
  set(r.folds, r.state.toUpperCase());
}

/** Puts the cursor at an offset of the current buffer; the Document view has no cursor, so the heading the place is under is brought into view. */
function placeAt(offset) {
  if (viewMode() === 'text') { placeOffset(offset); return; }
  const line = currentBuffer().text.slice(0, offset).split('\n').length - 1;
  const head = analyze(currentBuffer().text).heads.filter((x) => x.line <= line).pop();
  if (head) setTimeout(() => { const row = $('outline').querySelector(`.ol-line[data-line="${line}"]`) ?? $('outline').querySelector(`.ol-head[data-line="${head.line}"]`); row?.scrollIntoView({ block: 'center' }); row?.classList.add('flash'); setTimeout(() => row?.classList.remove('flash'), 1200); }, 0);
}
/** Unfolds whatever hides a line of the current buffer. */
function revealLine(line) { const b = currentBuffer(); const opened = reveal(analyze(b.text).foldables, b.folds, Math.max(0, line)); if (JSON.stringify(opened) !== JSON.stringify(b.folds)) session.setFolds(b.id, opened); }

/** What the link, footnote and emphasis commands (app/ui/linkcmds.js) use of the app. */
async function visitFile(name) {
  const from = hereNow();
  let x = session.state().buffers.find((b) => bufferName(b) === name) ?? (await bufferFor(name));
  // A link between the example files opens the example, as it does between files in one folder.
  if (!x && SAMPLES.some(([f]) => `${f}.org` === name)) { await openSample(name.replace(/\.org$/, '')); x = session.state().buffers.find((b) => bufferName(b) === name); }
  if (!x) { session.createFile(name, ''); x = session.state().buffers.find((b) => bufferName(b) === name); }
  if (!x) return false;
  if (x.id !== from?.id) { leaveHere(from); session.select(x.id); }
  return true;
}

const links = createLinkCommands({
  buffer: () => currentBuffer(),
  buffers: () => session.state().buffers,
  offset: () => cursorOffset(),
  selection: () => regionSpan(),
  apply: (text) => { lastCycle = null; markOf().active = false; session.apply(currentBuffer().id, { text }); },
  place: (offset) => placeAt(offset),
  leave: () => leaveHere(),
  reveal: (line) => revealLine(line),
  ask: (o) => askText(o),
  headings: () => cur.a.heads.map((x) => ({ title: x.title, line: x.line })),
  fileNames: () => [...new Set([...session.state().buffers.map((x) => x.name).filter((n) => n && !/^[a-z][a-z0-9]*:/i.test(n)), ...agendaFileNames(), ...recent.list()])],
  choose: (title, items) => choose(title, items),
  select: (id) => { if (session.state().current !== id) { session.select(id); render(); } },
  chooseChar: ({ title, items }) => choose(title, items),
  confirm: async (prompt) => (await ask('Confirm', prompt, [{ label: 'No', value: false }, { label: 'Yes', value: true, primary: true }])) === true,
  pickFile: () => askText({ prompt: 'File:', title: 'Link to a file', help: 'The name of the file, for example notes.org or ../other/notes.org.', ok: 'Next' }),
  visit: (name) => visitFile(name),
  orgFiles: async () => (await loadAgendaFolders(), await Promise.all(agendaFileNames().map(async (n) => { try { const f = await app.storage.read(n); return f ? { name: n, text: f.text } : null; } catch { return null; } }))).filter(Boolean),
  openUrl: (u) => app.links.open(u).catch((e) => { failure(e); return false; }),
  openUrls: (us) => app.links.openAll(us).catch((e) => { failure(e); return us.map(() => false); }),
  openRest: (rows) => openRestSheet(rows),
  sparse: (re) => sparse('regexp', re),
  setting: (k) => setting(k),
  attachment: (line, path) => attach.followLink(line, path),
  arg: () => arg,
  message: (t, e) => message(t, !!e),
});

const attach = createAttach({
  h, panel, put, choose, setting,
  ask: (o) => askText(o),
  confirm: async (prompt) => (await ask('Confirm', prompt, [{ label: 'No', value: false }, { label: 'Yes', value: true, primary: true }])) === true,
  message: (t, e) => message(t, !!e),
  storage: app.storage,
  saveFile: (name, blob) => app.files.save(name, blob),
  openFile: (name, blob) => app.files.open(name, blob),
  text: () => currentBuffer().text,
  bufferName: () => bufferName(currentBuffer()),
  apply: (text) => { lastCycle = null; session.apply(currentBuffer().id, { text }); },
  tagsColumn: () => tagsColumn(),
  keepLink: (link, title) => links.keepLink(link, title),
  visit: async (name, search) => { const ok = await visitFile(name); if (ok && search) await links.searchHere(search); return ok; },
  pickHeading: () => pickHeading(),
  buffers: () => session.state().buffers,
  currentId: () => currentBuffer().id,
  changed: () => render(),
});

const ATTACH_COMMANDS = { attach: null, 'attach-file': 'attach', 'attach-new': 'new', 'attach-url': 'url', 'attach-open': 'open', 'attach-buffer': 'buffer', 'attach-folder': 'folder',
  'attach-delete-one': 'delete', 'attach-delete-all': 'delete-all', 'attach-set-dir': 'set-dir', 'attach-unset-dir': 'unset-dir', 'attach-sync': 'sync' };

const COMMANDS = {
  ...Object.fromEntries(Object.entries(ATTACH_COMMANDS).map(([cmd, what]) => [cmd, async () => {
    const hd = enclosingHead();
    if (!hd) { message('Not at a heading', true); return; }
    try { await (what === null ? attach.dispatch(hd.line) : attach.run(what, hd.line)); } catch (e) { message(e.message, true); }
  }])),
  'universal-argument': () => { argState = pressU(argState); echoArg(); },
  'negative-argument': () => { argState = pressDigit(argState, '-'); echoArg(); },
  ...Object.fromEntries([...'0123456789'].map((d) => [`argument-${d}`, () => { argState = pressDigit(argState, d); echoArg(); }])),
  'next-line': () => vertical(1),
  'previous-line': () => vertical(-1),
  'scroll-up': () => page(1),
  'scroll-down': () => page(-1),
  'forward-char': () => sideways(1),
  'backward-char': () => sideways(-1),
  'forward-word': () => goTo(moveWords(1)),
  'backward-word': () => goTo(moveWords(-1)),
  'beginning-of-line': () => lineEdge('a'),
  'end-of-line': () => lineEdge('e'),
  'beginning-of-buffer': () => bufferEnd(1),
  'end-of-buffer': () => bufferEnd(-1),
  'back': () => goBack(),
  'next-visible-heading': () => headingMotion('visible', 1),
  'previous-visible-heading': () => headingMotion('visible', -1),
  'forward-heading-same-level': () => headingMotion('same', 1),
  'backward-heading-same-level': () => headingMotion('same', -1),
  'up-heading': () => headingMotion('up'),
  'mark-ring-push': () => { leaveHere(); },
  'narrow-to-subtree': () => narrowToSubtree(),
  'complete-at-point': () => completeAtPoint(),
  'widen': () => widen(),
  'toggle-comment': () => toggleCommentHere(),
  'reset-checkboxes': () => { const hd = enclosingHead(); if (!hd) { message('Not inside a tree', true); beep(); return; } runEdit((t) => ({ text: resetCheckboxes(t, hd.line) })); },
  'toggle-radio-button': () => !onItemLine() ? (message('Cannot toggle checkbox outside of a list', true), beep()) : listEdit((t, l, c) => lists.toggleRadio(t, l, c, { list: arg?.list ? (arg.list >= 16 ? 16 : 4) : null })),
  'comment-dwim': () => {
    const mode = bufferMode();
    if (!hasCommentSyntax(mode)) { message('No comment syntax defined', true); beep(); return; }
    const t0 = currentBuffer().text; const p0 = cursorOffset();
    const onHeading = mode === 'org' && /^\*+ /.test(t0.slice(t0.lastIndexOf('\n', p0 - 1) + 1));
    if (onHeading) { keyEdit((t, p) => orgToggleComment(t, p, enclosingHead()?.todo ?? null)); return; } // M-; on a heading toggles COMMENT, with or without a region
    if (regionPM()) {
      const a = arg;
      if (mode !== 'org') { regionEdit((t, p, m) => commentOrUncomment(t, p, m, mode, a)); return; }
      const how = a?.list ? null : a; // in Org C-u changes nothing about a region (conformance 0.1.254 cm-18)
      regionEdit((t, p, m) => lispMode.editLispBlock(t, [p, m], (c, q, k) => commentOrUncomment(c, q, k, 'emacs-lisp', how)) ?? commentOrUncomment(t, p, m, mode, how));
      return;
    }
    if (mode === 'emacs-lisp') {
      if (arg?.num !== undefined) keyEdit((t, p) => lispMode.commentKillLines(t, p, arg.num));
      else keyEdit((t, p) => (arg?.list ? lispMode.commentRaw(t, p) : lispMode.commentDwim(t, p)));
      return;
    }
    if (mode === 'org' && arg === null) { // in a block of a language with # comments M-; comments the line of code
      const b = srcBlockAt(t0, t0.slice(0, p0).split('\n').length - 1);
      if (b && HASH_LANGS.test(b.lang)) { { const code = t0.split('\n').slice(b.begin + 1, b.end).filter((x) => x.trim()); keyEdit((t, p) => hashComment(t, p, Math.min(...code.map((x) => /^[ \t]*/.exec(x)[0].length)))); return; } }
    }
    keyEdit((t, p) => (arg !== null ? lispMode.orgCommentKill(t, p, arg.num ?? null) : lispMode.orgComment(t, p)));
  },
  // In an Org buffer Emacs's defun keys move over elements (conformance 0.1.139): the start and end of the paragraph, block or table at point.
  'beginning-of-defun': () => {
    const t = currentBuffer().text; const p = cursorOffset();
    let at;
    if (bufferMode() === 'org') {
      const r = defun.orgBeginningOfDefun(t, p, argN() ?? 1);
      if (r.error) { message(r.error, true); beep(); return; }
      at = r.pos;
    } else at = defun.beginningOfDefun(t, p, argN() ?? 1);
    pushMark(p); placeOffset(at);
  },
  'end-of-defun': () => {
    const t = currentBuffer().text; const p = cursorOffset();
    let at;
    if (bufferMode() === 'org') {
      const r = defun.orgEndOfDefun(t, p, argN() ?? 1);
      if (r.error) { message(r.error, true); beep(); return; }
      at = r.pos;
    } else at = defun.endOfDefun(t, p, argN() ?? 1);
    pushMark(p); placeOffset(at);
  },
  'mark-defun': () => {
    const t = currentBuffer().text; const p = cursorOffset();
    let r; let back = false;
    if (bufferMode() === 'org') {
      const n = argN() ?? 1, mk = markOf();
      const again = lastDefunMark && mk.active && lastDefunMark.text === t && lastDefunMark.begin === p && lastDefunMark.end === mk.at; // C-M-h again extends the region it marked
      back = n < 0 || (again && arg === null && lastDefunMark.back); // after a negative count C-M-h goes on that way
      r = back || n === 0 ? defun.orgMarkDefunBack(t, p, back ? -Math.abs(n) : 0, again ? lastDefunMark : null) : again ? defun.orgMarkDefun(t, p, n, lastDefunMark) : n > 1 ? defun.orgMarkDefun(t, p, n) : defun.orgDefunAt(t, p);
      if (r.error && r.pos !== undefined && r.pos !== p) placeOffset(r.pos);
    } else r = defun.defunAt(t, p);
    if (!r || r.error) { message(r ? r.error : 'No defun here', true); beep(); return; }
    pushMark(r.end); markOf().active = true; placeOffset(r.begin); paintOverlay();
    lastDefunMark = { text: t, begin: r.begin, end: r.end, back };
  },
  'indent-pp-sexp': () => {
    if (bufferMode() !== 'emacs-lisp') { message('C-M-q is undefined', true); return; }
    keyEdit((t, p) => lispMode.indentSexp(t, p));
  },
  'structure-template': () => structureTemplateHere(),
  'info': () => openInfo(),
  'describe-variable': () => describeVariable(),
  'describe-key': () => describeKey(),
  'describe-mode': () => openInfo(),
  'apropos-command': () => aproposAll(),
  'describe-function': async () => { const e = await pickCommand('Describe command'); if (e) await openInfo({ help: e.name }); },
  'open-link': () => links.openAtPoint(),
  'store-link': () => links.storeLink(),
  'insert-link': () => links.insertLink(),
  'footnote': () => links.footnote(),
  'emphasize': () => links.emphasize(),
  'effort': () => setEffort(),
  'effort-next': () => setEffort(enclosingHead(), true),
  'timer-start': () => timerStart(),
  'timer': () => timerInsert(),
  'timer-pause': () => timerPause(),
  'timer-item': () => timerItem(),
  'timer-set': () => timerSet(),
  'timer-stop': () => timerStop(),
  'encrypt-entry': () => cryptEntry(true),
  'decrypt-entry': () => cryptEntry(false),
  'encrypt-entries': () => cryptEntries(true),
  'decrypt-entries': () => cryptEntries(false),
  // C-u goes to the target of a template, C-u C-u to the entry captured last, and C-u 0 files at the cursor
  'capture': () => {
    const a = arg;
    if (a?.list >= 16) return lastCaptured();
    return capture(undefined, undefined, a?.list === 4 ? 'goto' : a?.num === 0 ? 'here' : null);
  },
  // In the Document view there is no cursor, so Refile from the palette is for the argument forms; a heading is refiled from its own menu
  'refile': () => refileHere(false, viewMode() === 'outline' && !sheetFocus ? null : undefined),
  'refile-copy': () => refileHere(true),
  'refile-cache-clear': () => { refileCache.clear(); message('Refile cache has been cleared'); },
  'archive-subtree': () => archiveHere(),
  'archive-sibling': () => archiveSibling(),
  'archive-tag': async () => { const given = arg; if (await eachInRegion(() => archiveTag())) return; if (given && viewMode() === 'text' && !sheetFocus) await archiveTagBelow(); else archiveTag(); },
  'clock-in': () => clockInHere(),
  'clock-out': () => clockOutNow(),
  'clock-modify-effort': () => clockModifyEffort(),
  'clock-in-last': () => clockInLast(),
  'clock-cancel': () => clockCancel(),
  'resolve-clocks': () => { const only = Boolean(arg); arg = null; return clockAway.resolveAll({ onlyLeft: only }); },
  'clock-goto': () => clockGoto(!!arg),
  'update-statistics-cookies': () => updateStatisticsCookies(),
  'update-dblock': () => updateDynamicBlock(false),
  'update-all-dblocks': () => updateDynamicBlock(true),
  'org-mode': () => setMajorMode('org'),
  'text-mode': () => setMajorMode('text'),
  'fundamental-mode': () => setMajorMode('fundamental'),
  'emacs-lisp-mode': () => setMajorMode('emacs-lisp'),
  'diff-mode': () => setMajorMode('diff'),
  'diff-buffer-with-file': async () => {
    const s = session.state();
    const dflt = currentBuffer().title;
    const typed = await askText({ prompt: `Buffer (default ${dflt}): `, title: 'Diff buffer with file', wordComplete: true, future: [dflt], complete: (t) => s.buffers.map((x) => ({ label: x.title, value: x.title })).filter((i) => i.value.toLowerCase().includes(t.toLowerCase())) });
    if (typed === undefined) return;
    const b = typed === '' ? currentBuffer() : s.buffers.find((x) => x.title === typed);
    if (!b) { message(`No buffer named ${typed}`, true); return; }
    leaveHere();
    diffBuffer(b.id);
  },
  'vc-diff': () => vcDiff(arg !== null),
  'clock-report': () => clockReportHere(),
  'clock-display': async () => {
    if (bufferMode() !== 'org') { message('org-clock-display is undefined', true); return; }
    if (viewMode() !== 'text') { message('The clock display is shown in the Emacs view'); return; }
    const b = currentBuffer();
    clockShown = null;
    if (arg?.list === 4) { paintOverlay(); return; } // C-u removes the display and shows nothing
    let range = {};
    if (arg?.list === 16) { // C-u C-u shows the time inside a block
      const spec = await askText({ prompt: 'Block (e.g. today, thisweek, 2026-12): ', title: 'Clock display', ok: 'Show' });
      if (spec === null || spec === undefined) { paintOverlay(); return; }
      try { range = blockRange(spec.trim(), localNow()); } catch (e) { message(e.message, true); paintOverlay(); return; }
    }
    const cols = editorCols();
    const rows = new Map();
    for (const d of clockDisplay(b.text, cols, range)) rows.set(d.line, { display: d.display, cols });
    clockShown = { id: b.id, text: b.text, rows };
    paintOverlay();
  },
  'agenda-file-add': () => agendaFileAdd(),
  'agenda-files-cycle': () => cycleAgendaFiles(),
  'agenda-file-remove': () => agendaFileRemove(),
  'quit': () => { const m = cur && currentBuffer() && markStates.get(currentBuffer().id); if (m?.active) { m.active = false; paintOverlay(); } kmQuit(); message('Quit', true); },
  'cycle': () => {
    const a = arg;
    if (a?.num === undefined && cycleEmpty()) return;
    if (a?.num !== undefined) {
      // a number on a top-level heading says so; anywhere else in the text, at any depth, it does nothing (runs 0.1.178 and 0.1.183)
      const { line: nl, kind: nk } = kindAtCursor();
      const top = nk === 'heading' ? cur.a.heads.find((x) => x.line === nl) : null;
      if (top?.level === 1) { message('Already at top level of the outline', true); beep(); }
      return;
    }
    if (!a && settingOn('org-cycle-global-at-bob') && viewMode() === 'text' && bufferMode() === 'org' && cursorOffset() === 0 && kindAtCursor().kind !== 'heading') { globalVisibility(null, true); return; }
    // C-u TAB cycles the whole buffer; C-u C-u TAB goes back to the startup visibility and C-u C-u C-u TAB shows everything
    if (bufferMode() !== 'org') { keyEdit((t, p) => (bufferMode() === 'emacs-lisp' ? lispMode.tab(t, p) : plain.tab(t, p))); return; } // TAB outside Org lines up with the line above, as Emacs's plain modes do
    if (a) { globalVisibility(a, true); return; }
    if (viewMode() === 'text' && babelUI.tab()) return;
    if (inTable()) { tableEditAuto(table.nextField); return; }
    const { line, kind } = kindAtCursor();
    if (kind !== null) { cycleHeading(line); return; }
    const folding = arg === null ? cur.a.blocks.find((d) => d.line === line) : null;
    if (folding) { cycleHeading(line); return; }
    const drawer = [...cur.a.drawers, ...cur.a.blocks].find((d) => d.end - 1 === line && /^[ \t]*(?::END:|#\+end_)/i.test(currentBuffer().text.split('\n')[line])); // on :END: or #+end_ the drawer or block folds, with the cursor on its first line
    if (drawer) { placeOffset(lineOffset(currentBuffer().text, drawer.line)); cycleHeading(drawer.line); return; }
    if (viewMode() !== 'text') { message('Not at a heading or list item'); return; }
    const marked = viewMode() === 'text' && !sheetFocus ? regionPM() : null;
    if (marked && marked.point !== marked.mark) { runEdit((t) => ({ text: tabRegion(t, Math.min(marked.point, marked.mark), Math.max(marked.point, marked.mark), { adapt: tabSetting('org-adapt-indentation', 'nil') }) })); markOf().active = false; paintOverlay(); return; }
    // org-tempo (in org-modules): `<s` and the other template keys at the start of a line expand
    if (modulesList().includes('org-tempo')) {
      const at = cursorOffset();
      const ex = expandTemplate(currentBuffer().text, at);
      if (ex?.ask) {
        askText({ prompt: ex.ask, title: 'Include file', help: 'The file name for the #+include: line.', ok: 'Insert' }).then((file) => {
          const done = file === undefined || file === null ? null : expandTemplate(currentBuffer().text, at, { file });
          if (done?.text !== undefined) { runEdit(() => ({ text: done.text })); placeOffset(done.point); }
        });
        return;
      }
      if (ex) { runEdit(() => ({ text: ex.text })); placeOffset(ex.point); return; }
    }
    // Anywhere else in the text TAB indents the line as org-indent-line does, or cycles the section (org-cycle-emulate-tab)
    const d = tabKey(currentBuffer().text, cursorOffset(), { emulate: tabSetting('org-cycle-emulate-tab', 't'), always: tabSetting('tab-always-indent', 't'), adapt: tabSetting('org-adapt-indentation', 'nil') });
    if (d.cycle) {
      const head = [...cur.a.heads].reverse().find((x) => x.line <= line);
      if (!head) { message(`Before first headline at position ${cursorOffset() + 1} in buffer ${(currentBuffer().name ?? currentBuffer().title).replace(/^[a-z]+:/, '').replace(/^.*\//, '')}`, true); beep(); return; }
      cycleHeading(head.line);
      return;
    }
    // tab-always-indent complete: a line that was already indented, with point where it was, gets what M-TAB would complete
    if (tabSetting('tab-always-indent', 't') === 'complete' && d.text === currentBuffer().text && d.pos === cursorOffset()) { completeAtPoint(); return; }
    runEdit((t) => (d.text === t ? null : { text: d.text }));
    placeOffset(d.pos);
  },
  'toggle-link-display': () => { const b = currentBuffer(); linkDisplay.set(b.id, !linksDescribed(b)); render(); },
  'indent': () => { const st = session.state(); const b = st.buffers.find((x) => x.id === st.current); if (!b) return; indentOverride.set(b.id, !indentOn(b)); render(); message(indentOn(b) ? 'Indent mode on' : 'Indent mode off'); },
  'export': () => exportDispatch(),
  'ics-buffer': () => { exportChoice.format = 'ics'; return exportDispatch(); },
  'ics-agenda': () => { exportChoice.format = 'ics-agenda'; return exportDispatch(); },
  'toggle-inline-images': () => {
    const b = currentBuffer();
    if (!b) return;
    const on = !imagesOn(b);
    imageShow.set(b.id, { on, linked: on && !!arg?.list });
    if (on) images.refresh();
    render();
  },
  'force-cycle-archived': () => { if (inTable()) return; const { line, kind } = kindAtCursor(); if (kind === null) message('Not at a heading or list item'); else cycleHeading(line, true); },
  'cycle-global': () => { const a = arg; if (inTable() && !a) { tableEditAuto(table.previousField); return; } if (a?.num === undefined && cycleEmpty()) return; globalVisibility(a, false); },
  // Anywhere but a heading, list item or table row M-up and M-down drag the element at point, as org-drag-element-backward / -forward do
  'move-up': () => inTable() ? tableEdit((t, l, c) => table.moveRow(t, l, c, -1)) : plainDrag(-1) || editHere((t, l) => moveTimes(t, l, -1), (t, l) => moveItem(t, l, -1), false, true),
  'move-down': () => inTable() ? tableEdit((t, l, c) => table.moveRow(t, l, c, arg === null ? 1 : -1)) : plainDrag(1) || editHere((t, l) => moveTimes(t, l, 1), (t, l) => moveItem(t, l, 1), false, true),
  // M-S-up / M-S-down: a table row goes away or comes in, anywhere else the line swaps places with its neighbour
  'shiftmetaup': () => inTable() || viewMode() !== 'text' ? COMMANDS['table-delete-row']() : lineDrag(-1),
  'shiftmetadown': () => inTable() || viewMode() !== 'text' ? COMMANDS['table-insert-row']() : lineDrag(1),
  // C-c @ marks the subtree at point: the mark at its end, point at its heading
  'mark-subtree': () => {
    const text = currentBuffer().text;
    const off = cursorOffset();
    const line = text.slice(0, off).split('\n').length - 1;
    const h = [...cur.a.heads].reverse().find((x) => x.line <= line);
    if (!h) { message('Before first headline at position ' + (off + 1)); return; }
    const at = (n) => text.split('\n').slice(0, n).reduce((s, x) => s + x.length + 1, 0);
    const m = markOf();
    pushMark(Math.min(at(h.end), text.length));
    m.active = true;
    placeOffset(at(h.line));
    paintOverlay();
  },
  // M-h marks the element at point: the mark goes to its end and point to its beginning
  'mark-element': () => {
    const at = (p) => (bufferMode() === 'org' ? elementAt(currentBuffer().text, p) : plain.paragraphAt(currentBuffer().text, p));
    const m = markOf();
    if (m.active && m.at !== null) { m.at = Math.max(m.at, at(m.at)?.end ?? m.at); paintOverlay(); return; } // again: the region goes on over the next element
    const r = at(cursorOffset());
    pushMark(r.end);
    m.active = true;
    placeOffset(r.begin);
    paintOverlay();
  },
  // On plain text Emacs's M-left moves a word back.
  'promote': () => inTable() ? columnEdit('column-back', (t, l, c) => table.moveColumn(t, l, c, -1)) : (kindAtCursor().kind === null ? COMMANDS['backward-word']() : editHere((t, l) => changeLevel(t, l, -1, false), (t, l) => indentItem(t, l, -1, false), false, false, true)),
  // On plain text Emacs's M-right moves a word forward.
  'demote': () => inTable() ? columnEdit(arg === null ? 'column-on' : 'column-back', (t, l, c) => table.moveColumn(t, l, c, arg === null ? 1 : -1)) : (kindAtCursor().kind === null ? COMMANDS['forward-word']() : editHere((t, l) => changeLevel(t, l, 1, false), (t, l) => indentItem(t, l, 1, false), false, false, true)),
  'promote-subtree': () => inTable() ? columnEdit('column-delete', table.deleteColumn) : plainShift() || editHere((t, l) => changeLevel(t, l, -1, true), (t, l) => indentItem(t, l, -1, true), false, false, true),
  'demote-subtree': () => inTable() ? columnEdit('column-left', table.insertColumn) : plainShift() || editHere((t, l) => changeLevel(t, l, 1, true), (t, l) => indentItem(t, l, 1, true), false, false, true),
  // On a heading or in its body: a new sibling heading after the subtree, as C-RET does in Emacs.
  'insert-heading': () => { insertHeadingCommand({ a: arg?.list >= 16 ? 16 : 4 }); },
  'insert-todo-heading-respect': () => { insertHeadingCommand({ a: arg?.list >= 16 ? 16 : 4, todo: true }); },
  'todo': () => todoStep(1),
  'goto-heading': () => gotoHeadingHere(),
  'up-element': () => textCommand(upElement), 'down-element': () => textCommand(downElement),
  'next-link': () => stepLink(1), 'previous-link': () => stepLink(-1),
  'narrow-to-element': () => narrowToPart(elementLines(currentBuffer().text, cursorOffset()), 'No element here'),
  'narrow-to-block': () => narrowToPart(blockLines(currentBuffer().text, kindAtCursor().line), 'Not in a block'),
  'toggle-fixed-width': () => { const r = markOf().active || editor.selectionStart !== editor.selectionEnd ? regionBounds() : null; textCommand((t, p) => toggleFixedWidth(t, p, r)); markOf().active = false; paintOverlay(); },
  'toggle-ordered-property': () => orderedHere(),
  'list-make-subtree': () => textCommand((t) => listToSubtree(t, kindAtCursor().line)),
  'clock-timestamps-up': () => textCommand((t, p) => shiftClock(t, p, 1, argN())), 'clock-timestamps-down': () => textCommand((t, p) => shiftClock(t, p, -1, argN())),
  'increase-number': () => textCommand((t, p) => changeNumber(t, p, argN() ?? 1)), 'decrease-number': () => textCommand((t, p) => changeNumber(t, p, -(argN() ?? 1))),
  'goto-calendar': () => gotoCalendar(), 'date-from-calendar': () => dateFromCalendar(),
  'copy-visible': () => copyVisible(),
  'set-property-and-value': () => setPair(),
  'toggle-pretty-entities': () => { const on = !prettyEntities(); entityDisplay.set(currentBuffer().id, on); render(); message(`Entities are now displayed as ${on ? 'UTF8 characters' : 'plain text'}`); },
  'insert-last-stored-link': () => links.insertStored(argN() ?? 1),
  'insert-all-links': () => links.insertStored(null, { keep: arg !== null, items: true }),
  'outline-promote': () => headLevel(-1), 'outline-demote': () => headLevel(1),
  'babel-mark-block': () => { const b = srcBlockAt(currentBuffer().text, kindAtCursor().line); if (!b) return; const at = (n) => lineOffset(currentBuffer().text, n); pushMark(at(b.end)); markOf().active = true; placeOffset(at(b.begin + 1)); paintOverlay(); message('Mark set'); },
  'refile-reverse': async () => { refileOther = true; try { await refileHere(false, viewMode() === 'outline' && !sheetFocus ? null : undefined); } finally { refileOther = false; } },
  'insert-dblock': async () => { const kinds = ['clocktable']; const k = await askText({ prompt: 'Dynamic block:', title: 'Dynamic block', ok: 'Insert', showAll: true, complete: (t) => kinds.filter((x) => x.startsWith(t)).map((x) => ({ label: x, value: x })) }); if (k === undefined) return; if (kinds.includes(k)) await clockReportHere(); else message('No such dynamic block', true); },
  'next-block': () => stepBlock(1, false, argN() ?? 1), 'previous-block': () => stepBlock(-1, false, argN() ?? 1),
  'babel-next-src-block': () => stepBlock(1, true, argN() ?? 1), 'babel-previous-src-block': () => stepBlock(-1, true, argN() ?? 1),
  'babel-goto-src-block-head': () => { const b = srcBlockAt(currentBuffer().text, kindAtCursor().line); if (b) placeCursor(b.begin); else message('Not currently in a code block', true); },
  'todo-nextset': () => keywordSet('next'), 'todo-previousset': () => keywordSet('previous'),
  'todo-next': () => shiftDayOrTodo(1),
  'todo-previous': () => shiftDayOrTodo(-1),
  'priority-up': () => shiftOrPriority(-1),
  'priority-down': () => shiftOrPriority(1),
  schedule: () => planCommand('SCHEDULED', 'SCHEDULED', 'Scheduled to'),
  deadline: () => planCommand('DEADLINE', 'DEADLINE', 'Deadline on'),
  'timestamp': () => insertTimestamp(true),
  'timestamp-inactive': () => insertTimestamp(false),
  'priority': () => {
    // C-u shows the priority as Org's number (A 2000, B 1000, C 0; the default B when there is none) and changes nothing
    if (arg?.list === 4) { withHeading((line) => { const p = cur.a.heads.find((x) => x.line === line).priority; message(`Priority is ${{ A: 2000, B: 1000, C: 0 }[p ?? 'B']}`); }); return; }
    return withHeading(priorityDialog);
  },
  'toggle-timestamp-type': () => {
    const b = currentBuffer();
    const r = toggleStampType(b.text, cursorOffset());
    if (!r) { message('Not at a timestamp'); return; }
    session.apply(b.id, { text: r.text }); placeOffset(r.pos);
  },
  'evaluate-time-range': () => { const r = evaluateRange(currentBuffer().text, cursorOffset()); message(r ? r.said : 'Not at a timestamp range, and none found in current line'); },
  'set-property': () => setPropertyDialog(propertyPlace()),
  'clone-subtree': () => withHeading(cloneSubtreeDialog),
  'delete-property': () => deletePropertyDialog(propertyPlace()),
  'insert-drawer': () => insertDrawerHere(),
  'occur': () => occurHere(),
  'occur-edit': () => occurEdit(true), 'occur-done': () => occurEdit(false), 'occur-ctrl-c': () => (occurs?.editing ? occurEdit(false) : occurVisit()),
  'table-toggle-column-width': () => tabOrChildren(),
  'insert-property-drawer': () => runEdit((t) => insertPropertyDrawer(t, propertyPlace())),
  'set-tags': async () => { if (arg?.list === 4 && viewMode() === 'text' && !sheetFocus) { alignAllTags(); return; } if (!await eachInRegion(() => withHeading(setTagsDialog), { first: true })) await withHeading(setTagsDialog); },
  // With an argument the other kind of search: C-u C-s is a regexp search
  'isearch-forward': () => startFind(false, arg !== null),
  'isearch-backward': () => startFind(true, arg !== null),
  'isearch-forward-regexp': () => startFind(false, arg === null),
  'isearch-backward-regexp': () => startFind(true, arg === null),
  'isearch-forward-word': () => startFind(false, false, { whole: 'word' }),
  'isearch-forward-symbol': () => startFind(false, false, { whole: 'symbol' }),
  'isearch-forward-symbol-at-point': () => {
    const p = focusPoint(); const s = symbolAt(currentBuffer().text, p);
    if (s === null) { message('No symbol at point', true); beep(); return; }
    findAt(p, currentBuffer().text.lastIndexOf(s, p), s, 'symbol');
  },
  'isearch-forward-thing-at-point': () => {
    if (thingAt(currentBuffer().text, focusPoint()) === null) { message('No thing at point', true); beep(); return; }
    findThing(focusPoint());
  },
  'query-replace': () => queryReplace(false),
  'query-replace-regexp': () => queryReplace(true),
  'execute-command': () => commandPalette(),
  agenda: () => openAgenda('agenda'),
  'contacts': () => contactsScreen(),
  'contacts-agenda': async () => { const q = await askText({ prompt: 'Name:', title: 'Contacts matching a name', help: 'A name, or an Emacs regexp; #tag keeps one tag.', ok: 'Search' }); if (q !== undefined) await contactsScreen(q); },
  'contacts-vcard': () => exportContactsVcard(),
  'agenda-todo': () => openAgenda('todo'),
  'agenda-todo-keyword': () => agendaOneKeyword(),
  'agenda-tags-todo': () => openAgenda('tags', { todoOnly: true }),
  'agenda-search-todo': () => openAgenda('search', { todoOnly: true }),
  'agenda-stuck': () => openAgenda('stuck'),
  'toggle-sticky-agenda': () => toggleSticky(),
  'agenda-menu-sticky': () => { toggleSticky(); return customAgenda(); },
  'agenda-occur': () => occurAgenda(),
  'agenda-flagged': () => openAgenda('tags', { match: '+FLAGGED' }),
  'agenda-configure': () => emacsAction('agenda-commands'),
  'agenda-store': () => storeAgendaViews(),
  'agenda-write': async () => { if (agendaState.anchor === null) { message('No agenda is open', true); beep(); return; } writeNext = true; await agendaScreen(); }, // the agenda that was on the screen last
  'highlight-regexp': () => hiAsk('regexp'),
  'highlight-lines': () => hiAsk('lines'),
  'highlight-phrase': () => hiAsk('phrase'),
  'highlight-symbol': () => hiSymbol(),
  'unhighlight-regexp': () => hiRemove(),
  'custom-agenda': () => customAgenda(),
  'calendar': () => calendarScreen(),
  'org-weather-refresh': async () => { placeForSun(); if (solarWhere.lat === null || solarWhere.lon === null) { message('Set calendar-latitude and calendar-longitude in the init file', true); return; } if (await refreshWeather(true)) message('Weather refreshed'); },
  'sunrise-sunset': () => sunriseSunsetCommand(),
  'sunrise-sunset-month': () => sunMonthCommand(),
  'agenda-tags': () => openAgenda('tags'),
  'agenda-search': () => openAgenda('search'),
  'sparse-tree-regexp': () => sparse('regexp'),
  'org-reveal': () => {
    const how = arg === null ? 'lineage' : (arg.num ?? arg.list) >= 16 ? 'parent' : 'canonical';
    const b = currentBuffer();
    const at = cursorOffset();
    const line = b.text.slice(0, at).split('\n').length - 1;
    const f = withShown(cur.a.foldables, b.folds, revealContext(cur.a.heads, line, how));
    session.setFolds(b.id, f);
    if (viewMode() === 'text') placeOffset(at);
  },
  'next-error': () => gotoSparseMatch(arg?.num ?? 1),
  'previous-error': () => gotoSparseMatch(-(arg?.num ?? 1)),
  'sparse-tree-match': () => sparse('match'),
  'sparse-tree-property': () => sparse('property'),
  'sparse-tree-todo': () => sparse('todo'),
  'columns': () => columnViewDialog(!!arg),
  'columns-file': () => columnViewDialog(true),
  'sparse-tree-todo-keyword': () => sparse('todo-keyword'),
  'sparse-tree-deadlines': () => sparseDeadlines(),
  'sparse-tree-date-type': () => { sparseType = SPARSE_TYPES[(SPARSE_TYPES.indexOf(sparseType) + 1) % SPARSE_TYPES.length]; message(`Sparse tree: [r]egexp [t]odo [T]odo-kwd [m]atch [p]roperty\n             [d]eadlines [b]efore-date [a]fter-date [D]ates range\n             [c]ycle through date types: ${SPARSE_LABELS[sparseType ?? '']}`); keymap.enter('C-c /'); },
  'sparse-tree-before': () => sparseDates('before'),
  'sparse-tree-after': () => sparseDates('after'),
  'sparse-tree-between': () => sparseDates('between'),
  'toggle-checkbox': () => {
    if (clockShown) { clockShown = null; paintOverlay(); } // C-c C-c removes the clock display
    if (viewMode() === 'text' && /^[ \t]*#\+TBLFM:/i.test(currentBuffer().text.split('\n')[lineAt(cur.proj, focusPoint())] ?? '') && formulaHere()) { recalculateCommand(); return; }
    if (viewMode() === 'text' && !inTable() && babelUI.ctrlCC()) return;
    if (viewMode() === 'text' && inTable()) {
      // at the very start of a table's first line the table is not entered: the formulas run when there are any, and nothing else happens (conformance 0.1.238)
      const h = tableHere();
      if (h.col === 0 && table.tableAt(currentBuffer().text, h.line)?.start === h.line) { if (formulaHere()) recalculateAt(h.line, 0, 'whole'); return; }
    }
    if (inTable()) {
      // a field that starts with = is evaluated; any other field only aligns the table
      const here = tableHere();
      const col = /\$(\d+)/.exec(table.fieldInfo(currentBuffer().text, here.line, here.col) ?? '');
      const r = col && tblcmd.evalFieldFormula(currentBuffer().text, here.line, Number(col[1]) - 1);
      if (r) { tableEditAt(here.line, here.col, () => ({ text: r.text, line: here.line, col: here.col, error: r.error })); return; }
      if (arg !== null && formulaHere()) { recalculateAt(here.line, here.col, (arg.list ?? 0) >= 16 ? 'iterate' : 'all'); return; }
      tableEditAuto(table.align); return;
    }
    if (marksNow().length) { sparseMarks.delete(shownId); paintOverlay(); message('Temporary highlights/overlays removed from current buffer'); return; }
    if (viewMode() === 'text') {
      const ln = lineAt(cur.proj, focusPoint());
      const c = updateClockLine(currentBuffer().text, ln);
      if (c) { runEdit(() => c); return; }
      if (dynamicBlocks(currentBuffer().text).some((b) => ln >= b.line && ln <= b.end)) { updateDynamicBlock(false); return; }
    }
    // C-c C-c ignores a selection: a cookie is counted again, a heading asks for its tags, an item changes its box, and any other line has nothing to do
    // (conformance 0.1.227)
    const at = editor.selectionStart;
    const line = viewMode() === 'text' ? lineAt(cur.proj, at) : kindAtCursor().line;
    const col = viewMode() === 'text' ? toFull(cur.proj, at) - lineOffset(currentBuffer().text, line) : (currentBuffer().text.split('\n')[line] ?? '').length;
    const row = currentBuffer().text.split('\n')[line] ?? '';
    const counted = updateCookieAt(currentBuffer().text, line, col, { click: true });
    if (counted) { runEdit(() => counted); cookieEnd(line); return; }
    if (/^\*+[ \t]/.test(row)) { COMMANDS['set-tags'](); return; }
    if (/^[ \t]*#\+[^\s:]+:/.test(row)) { refreshSetup(); return; }
    if (!inItem()) { message('\u2018C-c C-c\u2019 can do nothing useful here', true); return; }
    if (arg?.list === 4 || arg?.list === 16) { listEdit((t, l, c) => lists.boxCommand(t, l, c, { list: arg.list, dashMissing: true })); return; }
    const own = kindAtCursor().kind === 'item' && viewMode() === 'text';
    if (lists.inRadioList(currentBuffer().text, kindAtCursor().line)) { listEdit((t, l, c) => lists.toggleRadio(t, l, c)); return; }
    const r = runEdit((t) => toggleCheckbox(t, kindAtCursor().line, { fix: true }));
    if (r && r.col !== undefined) placeOffset(lineOffset(r.text, r.line) + r.col);
    else if (r && own) placeOffset(lineOffset(r.text, line) + lists.itemColumn(row, r.text.split('\n')[line], col));
  },
  'toggle-box': () => {
    // org-toggle-checkbox: on a heading or over a selection every box of the items changes together; the first item with a box decides (conformance 0.1.226)
    const p = listPoint();
    const list = arg?.list === 4 ? 4 : arg?.list === 16 ? 16 : null;
    const many = lists.boxesOver(currentBuffer().text, p.line, p.col, { list, region: p.region });
    if (many) { if (many.error) message(many.error, true); else listEdit(() => many); return; }
    if (!inItem()) { message('Not at an item or heading, and no active region', true); return; }
    if (list) { listEdit((t, l, c) => lists.boxCommand(t, l, c, { list })); return; }
    const r = runEdit((t) => toggleCheckbox(t, kindAtCursor().line, { fix: 'numbers', lenient: true }));
    if (r && r.col !== undefined) placeOffset(lineOffset(r.text, r.line) + r.col);
  },
  'insert-heading-here': () => {
    // C-u puts the heading after the subtree at point, C-u C-u at the end of the tree above it
    if (arg === null && inTable()) { tableEdit(table.splitField); return; }
    if (arg === null && listEdit((t, l, c) => lists.insertItem(t, l, c))) return;
    insertHeadingCommand({ a: arg?.list >= 16 ? 16 : arg?.list ? 4 : 0 }); },
  'insert-todo-item': () => { if (!inItem()) { insertHeadingCommand({ a: arg?.list >= 16 ? 16 : 0, todo: true }); return; } listEdit((t, l, c) => lists.insertItem(t, l, c, { box: true })); },
  'ctrl-c-minus': () => ctrlCMinus(),
  'add-note': async () => {
    const hd = enclosingHead();
    if (!hd) { message('Not at a heading'); return; }
    const note = await askNote('', '', 'Insert note for this entry.');
    if (note === null) return;
    runEdit((t) => ({ text: addLogEntry(t, hd.line, { heading: headingFor('note'), note, drawer: logDrawer(t, hd.line), bare: true }), line: hd.line }));
    message('Note stored');
  },
  'ctrl-c-star': () => { if (inTable()) COMMANDS['table-recalculate'](); else listEdit((t, l, c, region) => lists.toggleHeading(t, l, c, { region, same: arg?.list === 4 })); },
  'sort': () => sortHere(),
  'list-repair': () => { if (!inItem()) { message('Not at a list item', true); return; } listEdit(lists.repair); },
  'unsent-saves': () => sendQueued(true),
  'table-next-row': () => { if (viewMode() === 'text' && !inField()) COMMANDS['org-return'](); else tableEditAuto(table.nextRow); }, // before the first bar RET breaks the line
  'table-copy-down': () => { const at = tableHere(); const c = at && table.columnsAt(currentBuffer().text, at.line, at.col); if (c) shrunkAt(c.start).cols.delete(c.at); tableEdit(table.copyDown); },
  'table-hline': () => { const above = !!arg; tableEdit((t, l, c) => table.insertHline(t, l, c, above)); },
  'table-hline-and-move': () => { if (inTable()) tableEdit(table.hlineAndMove); else insertHeadingCommand({ a: arg?.list >= 16 ? 16 : arg?.list ? 4 : 0 }); }, // outside a table C-c RET makes a heading
  'table-delete-row': () => tableEdit((t, l, c) => { const r = table.deleteRow(t, l, c); if (r.killed) killText(r.killed); return r; }),
  'table-move-row-up': () => tableEdit((t, l, c) => table.moveRow(t, l, c, -1)),
  'table-move-row-down': () => tableEdit((t, l, c) => table.moveRow(t, l, c, 1)),
  'table-delete-column': () => tableEdit(table.deleteColumn),
  'table-insert-column': () => tableEdit(table.insertColumn),
  'table-move-column-left': () => tableEdit((t, l, c) => table.moveColumn(t, l, c, -1)),
  'table-move-column-right': () => tableEdit((t, l, c) => table.moveColumn(t, l, c, 1)),
  'table-insert-row': () => { const below = !!arg; tableEdit((t, l, c) => table.insertRow(t, l, c, below)); },
  'table-align': () => tableEdit(table.align),
  'table-sort': () => tableSort(),
  'table-blank-field': () => tableEdit(table.blankField),
  'table-sum': () => {
    const at = tableHere();
    const sum = at && table.sumColumn(currentBuffer().text, at.line, at.col);
    if (sum === null || sum === undefined) { message('Not in table', true); return; }
    killRing.kill(sum, { append: false });
    app.clipboard.write(sum).catch(() => message('Could not copy to the clipboard', true));
  },
  'table-recalculate': () => recalculateCommand(),
  'table-formula': () => formulaCommand(),
  'table-toggle-numbers': () => { if (!tableHere()) { message('Not in table', true); return; } if (viewMode() === 'text') tableEdit(table.align); if (!numbered.delete(shownId)) numbered.add(shownId); message(`Tables Row/Column numbers display turned ${numbered.has(shownId) ? 'on' : 'off'}`); render(); },
  'table-toggle-debug': () => { formulaDebug = !formulaDebug; message(`Formula debugging has been turned ${formulaDebug ? 'on' : 'off'}`); },
  'table-edit-formulas': () => editFormulas(),
  'edit-special': () => { if (babelUI.inEdit(shownId)) babelUI.finishEdit(); else if (!(viewMode() === 'text' && babelUI.editSpecial())) editFormulas(); },
  'src-edit-abort': () => { if (babelUI.inEdit(shownId)) babelUI.abandonEdit(); else message('Not in a source edit buffer', true); },
  'babel-execute-src-block': () => babelUI.executeBlock(),
  'babel-execute-buffer': () => babelUI.executeBuffer(),
  'babel-execute-subtree': () => babelUI.executeSubtree(),
  'babel-tangle': () => babelUI.tangle(),
  'babel-detangle': () => babelUI.detangle(),
  'babel-remove-result': () => babelUI.removeResult(arg !== null),
  'babel-expand-src-block': () => babelUI.expand(),
  'babel-demarcate-block': () => babelUI.demarcate(),
  'babel-goto-named-src-block': () => babelUI.gotoBlock(),
  'babel-goto-named-result': () => babelUI.gotoResult(),
  'babel-check-src-block': () => babelUI.checkBlock(),
  'babel-open-src-block-result': () => babelUI.openResult(),
  'babel-view-src-block-info': () => babelUI.viewInfo(),
  'babel-sha1-hash': () => babelUI.showHash(),
  'babel-insert-header-arg': () => babelUI.insertHeaderArg(),
  'babel-tangle-file': () => babelUI.tangleFile(),
  'babel-describe-bindings': () => blockKeyHelp(),
  'agenda-set-restriction-lock': () => limitAgenda(),
  'agenda-remove-restriction-lock': () => { if (!agendaState.only) { message('The agenda is not limited'); return; } liftLimit(); message('The agenda covers all agenda files again'); },
  'list-holidays': () => holidaysAround(todayDate()),
  'lunar-phases': () => moonAround(todayDate()),
  'agenda-diary-entry': () => diaryEntryDialog(todayDate()),
  'table-plot': () => plotTable(),
  'table-recalculate-buffer': () => recalculateBuffer(),
  'table-iterate-buffer': () => iterateBuffer(),
  'init-reload': () => runInit().catch(failure),
  'table-export': () => tableExport(),
  'table-import': () => tableImport(),
  'table-copy-region': () => tableCopyRegion(false),
  'table-cut-region': () => tableCopyRegion(true),
  'table-paste-rectangle': () => tablePasteRectangle(),
  'cut-subtree': () => subtreeKill(true),
  'copy-subtree': () => subtreeKill(false),
  'paste-subtree': () => subtreePaste(),
  'cut-special': () => (inTable() ? tableCopyRegion(true) : subtreeKill(true)),
  'copy-special': () => (inTable() ? tableCopyRegion(false) : subtreeKill(false)),
  'paste-special': () => (inTable() ? tablePasteRectangle() : subtreePaste()),
  'table-rotate-recalc-marks': () => tableEdit((t, l, c) => ({ ...tblcmd.rotateMark(t, l, c) })),
  'keep-offline': () => offlineDialog(),
  'table-create': () => tableCreate(),
  'table-edit-field': async () => {
    const at = tableHere();
    const f = at && table.fieldIndex(currentBuffer().text, at.line, at.col);
    if (!f || f.rule) { message('Not in table', true); return; }
    await editCell(at.line, f.field);
  },
  'table-field-info': () => { const at = tableHere(); const i = at && tblcmd.fieldInfo(currentBuffer().text, at.line, at.col); message(i ?? 'Not in table', !i); },
  'table-transpose': () => tableEdit(table.transpose),
  'undo': undoByKey,
  'redo': () => redoRegion() || stepHistory('redo'),
  'read-only-mode': () => { const b = currentBuffer(); if (!b) return; message(session.setReadOnly(b.id, !b.readOnly) ? 'Read-only mode enabled' : 'Read-only mode disabled'); },
  'select-all': () => { editor.setSelectionRange(0, editor.value.length); renderModeLine(); },
  'goto-line': () => gotoLine(),
  'toggle-truncate-lines': () => {
    const n = argN();
    if (wordsOn() && (n === null || n > 0)) { session.setWords(shownId, false); message('Truncate long lines enabled and ‘visual-line-mode’ disabled'); return; } // the buffer is then as it was before the mode (conformance 0.1.274)
    const wrap = n === null ? !wrapOn() : n <= 0; session.setWrap(shownId, wrap); message(`Truncate long lines ${wrap ? 'disabled' : 'enabled'}`);
  },
  'visual-line-mode': () => { const n = argN(); const on = n === null ? !wordsOn() : n > 0; session.setWords(shownId, on); message(`Visual-Line mode ${on ? 'enabled' : 'disabled'} in current buffer`); },
  'kill-line': () => keyEdit((t, p) => {
    const special = argN() === null && bufferMode() === 'org' && settingOn('org-special-ctrl-k') ? headingKill(t, p, tagsColumn()) : null;
    if (special) return special;
    if (wordsOn()) { // to the end of the line of the screen, or with a number to the start of the line so many further on (conformance 0.1.274)
      const n = argN();
      const l = n === null ? screenLine() : screenRow(focusPoint(), n);
      const to = toFull(cur.proj, n === null ? l.next ?? 0 : l.past ? l.end : l.start);
      if (n !== null || to > p) { const [a, z] = [Math.min(p, to), Math.max(p, to)]; return { text: t.slice(0, a) + t.slice(z), killed: t.slice(a, z), pos: a, before: to < p }; }
    }
    const to = argN() === null && bufferMode() === 'org' ? shownLineEnd() : 0;
    if (argN() === null && settingOn('kill-whole-line') && (p === 0 || t[p - 1] === '\n') && p < t.length) { const e = Math.max(to, t.indexOf('\n', p) < 0 ? t.length : t.indexOf('\n', p)); const end = Math.min(t.length, e + 1); return { text: t.slice(0, p) + t.slice(end), killed: t.slice(p, end), pos: p }; }
    return t.slice(p, to).includes('\n') ? { text: t.slice(0, p) + t.slice(to), killed: t.slice(p, to), pos: p } : killLines(t, p, argN());
  }, { kill: true }),
  'delete-char': () => joinDeletes(() => keyEdit((t, p) => deleteForward(t, p, argN() ?? 1, tagsColumn()))),
  'back-to-indentation': () => keyEdit((t, p) => backToIndentation(t, p)),
  'delete-indentation': () => { const reg = arg === null ? regionPM() : null; if (reg) { keyEdit((t) => joinRegion(t, Math.min(reg.point, reg.mark), Math.max(reg.point, reg.mark))); markOf().active = false; paintOverlay(); return; } keyEdit((t, p) => deleteIndentation(t, p, argN(), tagsColumn())); },
  'indent-region': () => { const reg = regionPM(); if (!reg) { message('The mark is not active now', true); beep(); return; } if (bufferMode() !== 'org') { regionEdit((t, p, m) => ({ text: tabRegion(t, Math.min(p, m), Math.max(p, m)), pos: p, mark: m })); return; } COMMANDS['cycle'](); },
  'indent-rigidly': () => indentRigidlyHere(),
  'delete-horizontal-space': () => keyEdit((t, p) => deleteHorizontalSpace(t, p, argN())),
  // M-SPC: one space; again: none; again: what was there
  'cycle-spacing': () => {
    const b = currentBuffer(); const p = cursorOffset();
    const c = spacing && argN() === null && spacing.text === b.text && spacing.at === p ? spacing : null;
    if (c?.step === 1) { keyEdit((t, q) => deleteHorizontalSpace(t, q, null)); spacing = { ...c, step: 2 }; }
    else if (c?.step === 2) { keyEdit(() => ({ text: c.was, pos: c.from })); spacing = null; return; }
    else { keyEdit((t, q) => justOneSpace(t, q, argN())); spacing = { was: b.text, from: p, step: 1 }; }
    spacing.text = currentBuffer().text; spacing.at = cursorOffset();
  },
  'delete-blank-lines': () => keyEdit((t, p) => deleteBlankLines(t, p)),
  'repeat': () => {
    if (!lastRepeatable) { message('There is nothing to repeat', true); return; }
    repeatArmed = true;
    if (lastRepeatable.self) { runEdit((t) => { const q = cursorOffset(); return { text: t.slice(0, q) + 'z' + t.slice(q) }; }); placeOffset(cursorOffset() + 1); return; }
    const { name, arg: saved } = lastRepeatable;
    message(`Repeating command ${emacsName(name)}`);
    arg = saved;
    try { COMMANDS[name](); } finally { arg = null; }
  },
  'dabbrev-expand': () => {
    const b = currentBuffer();
    const r = dabbrevExpand(b.text, cursorOffset(), wasDab, session.otherTexts());
    if (r.error) { if (r.text !== undefined) { runEdit(() => ({ text: r.text })); placeOffset(r.pos); } message(r.error, true); return; }
    runEdit(() => ({ text: r.text }));
    placeOffset(r.pos);
    lastDab = r.state;
  },
  'dabbrev-completion': () => {
    const r = dabbrevComplete(currentBuffer().text, cursorOffset());
    if (r.error) { message(r.error, true); return; }
    if (r.text !== currentBuffer().text) runEdit(() => ({ text: r.text }));
    placeOffset(r.pos);
  },
  'transpose-lines': () => keyEdit((t, p) => transposeLines(t, p, argN() ?? 1)),
  'org-return': () => { // RET with a number
    const n = argN() ?? 1;
    if (n < 0) { message('Repetition argument has to be non-negative', true); beep(); return; }
    if (bufferMode() !== 'org') { COMMANDS['newline-and-maybe-indent'](); return; }
    keyEdit((t, p) => returnAtPoint(t, p, { n, column: tagsColumn(), adapt: tabSetting('org-adapt-indentation', 'nil') }), { whole: true });
  },
  'newline-and-maybe-indent': () => {
    if (inField()) { tableEditAuto(table.nextRow); return; }
    const n = bufferMode() === 'org' ? 1 : argN() ?? 1; // in Org C-j takes no number
    if (n < 0) { message('Repetition argument has to be non-negative', true); beep(); return; }
    if (n === 0) return;
    keyEdit((t, p) => { const r = bufferMode() === 'org' ? newlineAtPoint(t, p, tagsColumn()) : plain.newlineOnly(t, p); const more = '\n'.repeat(n - 1); return { ...r, text: r.text.slice(0, r.pos) + more + r.text.slice(r.pos), pos: r.pos + more.length }; });
  },
  'zap-to-char': async () => {
    const n = argN() ?? 1;
    const key = await kmAnswer(() => mini.readKey({ prompt: 'Zap to char: ' }));
    if (key === null) return;
    const ch = { SPC: ' ', TAB: '\t', RET: '\n' }[key] ?? key;
    if ([...ch].length !== 1) { message('Non-character input-event', true); beep(); return; }
    keyEdit((t, p) => zapToChar(t, p, ch, n), { kill: true });
  },
  'org-fill-paragraph': () => {
    const a = arg;
    const mode = bufferMode();
    if (regionPM()) { regionEdit((t, p, m) => fillRegion(t, p, m, { column: fillColumn(), justify: Boolean(a), org: mode === 'org', lisp: mode === 'emacs-lisp' })); return; }
    if (mode === 'emacs-lisp') { keyEdit((t, p) => lispMode.fillLisp(t, p, { column: fillColumn(), justify: Boolean(a) }) ?? { text: t, pos: p }); return; } // M-q in Emacs Lisp fills a comment and otherwise only reindents
    keyEdit((t, p) => fillParagraph(t, p, { column: fillColumn(), justify: Boolean(a), plain: mode !== 'org' }));
  },
  'backward-sentence': () => keyEdit((t, p) => backwardSentence(t, p, argN() ?? 1, { plain: bufferMode() !== 'org' })),
  'forward-sentence': () => keyEdit((t, p) => forwardSentence(t, p, argN() ?? 1, { plain: bufferMode() !== 'org' })),
  'backward-element': () => keyEdit((t, p) => (bufferMode() === 'org' ? backwardElement(t, p) : { text: t, pos: plain.backwardParagraph(t, p, argN() ?? 1) })),
  'forward-element': () => keyEdit((t, p) => (bufferMode() === 'org' ? forwardElement(t, p) : { text: t, pos: plain.forwardParagraph(t, p, argN() ?? 1) })),
  'forward-sexp': () => keyEdit((t, p) => forwardSexp(t, p, argN() ?? 1)),
  'backward-sexp': () => keyEdit((t, p) => backwardSexp(t, p, argN() ?? 1)),
  'kill-sexp': () => keyEdit((t, p) => killSexp(t, p, argN() ?? 1), { kill: true }),
  'transpose-element': () => keyEdit((t, p) => (bufferMode() === 'org' ? transposeElement(t, p) : lispMode.transposeSexps(t, p))),
  'down-list': () => keyEdit((t, p) => downList(t, p, argN() ?? 1)),
  'backward-up-list': () => keyEdit((t, p) => backwardUpList(t, p, argN() ?? 1)),
  'forward-list': () => keyEdit((t, p) => forwardList(t, p, argN() ?? 1)),
  'backward-list': () => keyEdit((t, p) => backwardList(t, p, argN() ?? 1)),
  // M-@ and C-M-SPC: the mark goes a word or a sexp away; with an active region they carry on from its mark
  'mark-word': () => {
    const m = markOf();
    if (m.active && m.at !== null) { m.at = wordFrom(currentBuffer().text, m.at, argN() ?? (m.at < cursorOffset() ? -1 : 1)); paintOverlay(); return; }
    pushMark(wordFrom(currentBuffer().text, cursorOffset(), argN() ?? 1));
    m.active = true;
    paintOverlay();
  },
  'mark-sexp': () => {
    const m = markOf();
    const more = m.active && m.at !== null;
    const r = markSexp(currentBuffer().text, more ? m.at : cursorOffset(), argN() ?? (more && m.at < cursorOffset() ? -1 : 1));
    if (r.error) { message(r.error, true); beep(); return; }
    if (more) { m.at = r.mark; paintOverlay(); return; }
    pushMark(r.mark);
    markOf().active = true;
    paintOverlay();
  },
  'kill-word': () => keyEdit((t, p) => killWord(t, p, argN() ?? 1), { kill: true }),
  'backward-kill-word': () => keyEdit((t, p) => killWord(t, p, -(argN() ?? 1)), { kill: true }),
  'transpose-chars': () => {
    if (argN() !== 0) { keyEdit((t, p) => transposeChars(t, p, argN())); return; }
    const m = markOf().at;
    if (m === null) { message('No mark set in this buffer', true); beep(); return; }
    keyEdit((t, p) => swapCharsAt(t, p, m), { whole: true });
  },
  'transpose-words': () => keyEdit((t, p) => transposeWords(t, p, argN() ?? 1, { org: bufferMode() === 'org' })),
  'open-line': () => { if (inTable() && cursorOffset() > 0) { tableEdit((t, l, c) => table.insertRow(t, l, c)); return; } keyEdit((t, p) => openLine(t, p, argN() ?? 1)); }, // in a table C-o makes a row above
  'upcase-word': () => keyEdit((t, p) => caseWords(t, p, argN() ?? 1, 'up')),
  'downcase-word': () => keyEdit((t, p) => caseWords(t, p, argN() ?? 1, 'down')),
  'capitalize-word': () => keyEdit((t, p) => caseWords(t, p, argN() ?? 1, 'cap')),
  'kill-whole-line': () => {
    const n = argN();
    if (n !== null) { keyEdit((t, p) => killWholeLines(t, p, n) ?? { error: 'End of buffer' }, { kill: true }); return; }
    // the line as it is on the screen: a folded heading goes with what is folded under it
    keyEdit((t, p) => { const at = editor.selectionStart; const from = toFull(cur.proj, startOfLine(editor.value, at)); const to = shownLineEnd(true); return to === from ? { error: 'End of buffer' } : { text: t.slice(0, from) + t.slice(to), killed: t.slice(from, to), pos: from }; }, { kill: true });
  },
};
/** Commands on the text at the cursor: in the Document view, which has none, they say so and change nothing. */
for (const name of ['up-element', 'down-element', 'next-link', 'previous-link', 'narrow-to-element', 'narrow-to-block', 'toggle-fixed-width', 'list-make-subtree', 'clock-timestamps-up', 'clock-timestamps-down', 'increase-number', 'decrease-number',
  'date-from-calendar', 'copy-visible', 'insert-last-stored-link', 'insert-all-links', 'babel-mark-block', 'next-block', 'previous-block', 'babel-next-src-block', 'babel-previous-src-block', 'babel-goto-src-block-head']) {
  const run = COMMANDS[name];
  COMMANDS[name] = () => { if (viewMode() !== 'text' && !sheetFocus) { message('The Document view has no cursor; use the Emacs view', true); return undefined; } return run(); };
}

// ---- The mark and the region ------------------------------------------------------------------
// As in Emacs the mark is a place of its own, apart from point: the region is what lies between them. The text area's selection stays at point,
// so typing inserts as it does in Emacs; a selection made by touch or with Shift also counts as a region.

/** Per buffer: `at` (an offset in the real text or null), whether the region is `active`, and the older marks, newest first. */
/** The rectangle between the mark and the cursor, last killed with C-x r k or copied with C-x r M-w. */
/** The registers: a letter or digit to { text }, { number }, { rect }, { macro } or { buffer, name, title, at, was }. They last until the page is reloaded. */
const registers = new Map();
/** The positions kept in registers move with the text of their buffer, as Emacs's markers do; `was` is the text `at` counts in. */
function moveRegisters() {
  for (const v of registers.values()) {
    if (v.buffer === undefined) continue;
    const b = session.state().buffers.find((x) => x.id === v.buffer);
    if (b && b.text !== v.was) { v.at = moveMarker(v.was, b.text, v.at); v.was = b.text; }
  }
}
session.subscribe(moveRegisters);
/** Asks for the register's name in the minibuffer, one character; null when cancelled. */
async function askRegister(prompt) {
  const typed = await askText({ prompt, title: prompt.replace(/: $/, ''), key: /^[^]$/u }); // the letter alone answers, without RET
  if (typed === undefined) kmQuit(); // C-g here is the C-g of the text (conformance 0.1.266 v0384)
  if (typed === undefined || typed === '') return null;
  return [...typed][0];
}
const registerName = (r) => (r === ' ' ? 'SPC' : r);
/** What a register holds, in words; `all` gives the whole text. */
function registerText(v, all) {
  if (v.text !== undefined) return all ? `contains the text:\n${v.text}` : `contains text starting with\n    ${v.text.trimStart().split('\n')[0]}`;
  if (v.number !== undefined) return `contains ${v.number}`;
  if (v.rect) return all ? `contains the rectangle:\n${v.rect.join('\n')}` : `contains a rectangle starting with\n    ${v.rect[0]}`;
  if (v.macro !== undefined) return `contains a keyboard macro:\n    ${kmKeys(v.macro)}`;
  const open = session.state().buffers.some((x) => x.id === v.buffer);
  return `contains a buffer position:\n    ${open ? `buffer ${v.title}, position ${v.at + 1}` : `in ${v.name ?? v.title}, which is closed`}`;
}
/** Adds the region to a register's text, at its end or its start; an empty register takes the region as it is. With `cut` the region goes from the buffer. */
function addToRegister(r, cut, before) {
  const reg = regionPM();
  if (!reg) { message(NO_REGION, true); return; }
  const v = registers.get(r);
  if (v !== undefined && v.text === undefined) { message('Register does not contain text', true); return; }
  const lo = Math.min(reg.point, reg.mark); const hi = Math.max(reg.point, reg.mark);
  const t = currentBuffer().text;
  const piece = t.slice(lo, hi);
  const have = v?.text ?? '';
  registers.set(r, { text: before ? piece + have : have + piece });
  markOf().active = false;
  if (cut) { if (runEdit(() => ({ text: t.slice(0, lo) + t.slice(hi) }))) placeOffset(lo); } else paintOverlay();
}
let killedRectangle = null;
let lastRectangleString = '';
/** Runs a rectangle command on the region: fn(text, point, mark) gives { text, pos, mark }; the region goes off, and point and mark are put where the command says. */
function rectangleEdit(fn, given = null) {
  const reg = given ?? regionPM();
  if (!reg) { message(NO_REGION, true); return; }
  let res = null;
  const r = runEdit((t) => { res = fn(t, reg.point, reg.mark); return { text: res.text }; });
  if (!r) return;
  const m = markOf();
  m.at = res.mark;
  m.active = false;
  placeOffset(res.pos);
}
const markStates = new Map();
function markOf() {
  const b = currentBuffer();
  let m = markStates.get(b.id);
  if (!m) { m = { at: null, active: false, ring: [] }; markStates.set(b.id, m); }
  return m;
}
const MARK_RING_MAX = 16;
function pushMark(p) {
  const m = markOf();
  if (m.at !== null) m.ring = [m.at, ...m.ring].slice(0, MARK_RING_MAX);
  m.at = p;
}
/** The region as [start, end] in the real text: a selection, else the mark and point; null when there is none. */
/** The active region as point and mark, or null. */
/** The region as offsets { from, to }, whether it was selected or is between the mark and the cursor; null when there is none. */
function regionSpan() {
  const reg = viewMode() === 'text' && cur ? regionPM() : null;
  return reg && reg.point !== reg.mark ? { from: Math.min(reg.point, reg.mark), to: Math.max(reg.point, reg.mark) } : null;
}
function regionPM() {
  if (editor.selectionStart !== editor.selectionEnd) {
    const a = toFull(cur.proj, editor.selectionStart); const b = toFull(cur.proj, editor.selectionEnd);
    return cursorOffset() === a ? { point: a, mark: b } : { point: b, mark: a };
  }
  const m = markOf();
  return m.active && m.at !== null && m.at !== cursorOffset() ? { point: cursorOffset(), mark: m.at } : null;
}
/** Runs a command on the active region: fn(text, point, mark) returns the new text, point and mark; the region is then off. */
function regionEdit(fn) {
  const reg = regionPM();
  let res = null;
  keyEdit((t) => { res = fn(t, reg.point, reg.mark); return res; }, { whole: true });
  const m = markOf();
  if (res && res.mark !== undefined) m.at = res.mark;
  m.active = false;
}
function regionBounds() {
  if (editor.selectionStart !== editor.selectionEnd) return [toFull(cur.proj, editor.selectionStart), toFull(cur.proj, editor.selectionEnd)];
  const m = markOf();
  if (m.at === null) return null;
  const p = cursorOffset();
  return [Math.min(m.at, p), Math.max(m.at, p)];
}
/** What paintOverlay draws: the active region in the shown text. */
function regionForPaint() {
  if (!cur || !currentBuffer()) return null;
  const m = markStates.get(currentBuffer().id);
  if (!m || !m.active || m.at === null || editor.selectionStart !== editor.selectionEnd) return null;
  const a = toShown(cur.proj, Math.min(m.at, cursorOffset()));
  const z = toShown(cur.proj, Math.max(m.at, cursorOffset()));
  return a < z ? { start: a, end: z, region: true } : null;
}
const NO_REGION = 'The mark is not set now, so there is no region';
/** After an edit the mark keeps its place in the text around it, and the region stops being active. */
function markFollows(before, after) {
  const m = currentBuffer() && markStates.get(currentBuffer().id);
  if (!m) return;
  if (m.at !== null) m.at = followOffset(before, after, m.at);
  m.ring = m.ring.map((x) => followOffset(before, after, x));
  m.active = false;
}
let lastMarkSet = false;
let wasMarkSet = false;
let lastYank = null;
let wasYank = null;
/** Text in the kill ring goes to the clipboard too. */
const toClipboard = () => app.clipboard.write(killRing.get()).catch(() => message('Could not copy to the clipboard', true));

Object.assign(COMMANDS, {
  'set-mark-command': () => {
    const m = markOf();
    if (arg?.list === 4) { // C-u C-SPC jumps back to the mark and takes the one before it
      if (m.at === null) { message('No mark set in this buffer', true); return; }
      if (cursorOffset() === m.at) message('Mark popped');
      placeOffset(m.at);
      if (m.ring.length) { m.ring = [...m.ring.slice(1), m.at]; m.at = m.ring.length ? m.ring[0] : m.at; }
      return;
    }
    lastMarkSet = true;
    if (wasMarkSet && m.active) { m.active = false; message('Mark deactivated'); paintOverlay(); return; }
    pushMark(cursorOffset());
    m.active = true;
    message('Mark set');
    paintOverlay();
  },
  'exchange-point-and-mark': () => {
    const m = markOf();
    if (m.at === null) { message('No mark set in this buffer', true); return; }
    const p = cursorOffset();
    const to = m.at;
    m.at = p;
    m.active = true;
    placeOffset(to);
    paintOverlay();
  },
  'save-buffer': async () => { if (shownId !== null) await saveBuffer(shownId); },
  'write-file': async () => { if (shownId !== null) await saveAs(shownId); },
  'rename-visited-file': () => renameVisited(),
  'rename-file': () => renamePicked(false),
  'copy-file': () => renamePicked(true),
  'save-some-buffers': () => saveSomeBuffers(),
  'find-file': async () => {
    const name = await browse({ mode: 'open', current: currentBuffer()?.name ?? recent.list()[0] ?? null });
    if (name) await openNamed(name);
  },
  'insert-file': async () => {
    const b = currentBuffer();
    if (b.readOnly) { message(`Buffer is read-only: #<buffer ${b.title}>`, true); return; }
    const name = await browse({ mode: 'open', current: b.name ?? recent.list()[0] ?? null });
    if (!name) return;
    let got;
    try { got = await app.storage.read(name); } catch (e) { failure(e); return; }
    if (!got) { message(`${name} does not exist`, true); return; }
    const p = cursorOffset();
    const r = runEdit((t) => ({ text: t.slice(0, p) + got.text + t.slice(p) }));
    if (!r) return;
    pushMark(p + got.text.length);
    placeOffset(p);
  },
  'switch-to-buffer': async () => {
    const s = session.state();
    const others = s.buffers.filter((x) => x.id !== s.current);
    const dflt = (s.buffers.find((x) => x.id === previousId) ?? others[0])?.title;
    const items = s.buffers.map((x) => ({ label: x.title, value: x.title }));
    const typed = await askText({ prompt: dflt ? `Switch to buffer (default ${dflt}): ` : 'Switch to buffer: ', title: 'Switch to buffer', wordComplete: true, future: dflt ? [dflt] : [], complete: (t) => items.filter((i) => i.value.toLowerCase().includes(t.toLowerCase())), showAll: true });
    if (typed === undefined) return;
    const want = typed === '' ? dflt : typed;
    const b = s.buffers.find((x) => x.title === want);
    if (!b) { message(`No buffer named ${want ?? ''}`, true); return; }
    if (b.id !== shownId) leaveHere();
    session.select(b.id);
    checkChanged(b.id);
  },
  'kill-buffer': async () => {
    const s = session.state();
    const typed = await askText({ prompt: `Kill buffer (default ${currentBuffer().title}): `, title: 'Kill buffer', wordComplete: true, future: [currentBuffer().title], complete: (t) => s.buffers.map((x) => ({ label: x.title, value: x.title })).filter((i) => i.value.toLowerCase().includes(t.toLowerCase())), showAll: true });
    if (typed === undefined) return;
    const b = typed === '' ? currentBuffer() : s.buffers.find((x) => x.title === typed);
    if (!b) { message(`No buffer named ${typed}`, true); return; }
    await closeBuffer(b.id);
  },
  'kill-rectangle': () => rectangleEdit((t, p, m) => { const r = rect.deleteRectangle(t, p, m); killedRectangle = r.rect; return { text: r.text, pos: r.point, mark: r.mark }; }),
  'delete-rectangle': () => rectangleEdit((t, p, m) => { const r = rect.deleteRectangle(t, p, m); return { text: r.text, pos: r.point, mark: r.mark }; }),
  'clear-rectangle': () => rectangleEdit((t, p, m) => { const r = rect.clearRectangle(t, p, m, arg !== null); return { text: r.text, pos: r.point, mark: r.mark }; }),
  'open-rectangle': () => rectangleEdit((t, p, m) => { const r = rect.openRectangle(t, p, m, arg !== null); return { text: r.text, pos: r.point, mark: r.mark }; }),
  'rectangle-number-lines': () => rectangleEdit((t, p, m) => { const r = rect.numberLines(t, p, m); return { text: r.text, pos: r.point, mark: r.mark }; }),
  'copy-to-register': async () => {
    const del = arg !== null;
    const reg = regionPM();
    const r = await askRegister('Copy to register: ');
    if (r === null) return;
    if (!reg) { message(NO_REGION, true); return; } // Emacs asks first
    const lo = Math.min(reg.point, reg.mark); const hi = Math.max(reg.point, reg.mark);
    registers.set(r, { text: currentBuffer().text.slice(lo, hi) });
    markOf().active = false;
    if (del) { const t = currentBuffer().text; if (runEdit(() => ({ text: t.slice(0, lo) + t.slice(hi) }))) placeOffset(lo); } else paintOverlay();
  },
  'copy-rectangle-to-register': async () => {
    const del = arg !== null;
    const reg = regionPM();
    if (!reg) { message(NO_REGION, true); return; }
    const r = await askRegister('Copy rectangle to register: ');
    if (r === null) return;
    const t = currentBuffer().text;
    if (del) { const k = rect.deleteRectangle(t, reg.point, reg.mark); registers.set(r, { rect: k.rect }); rectangleEdit(() => ({ text: k.text, pos: k.point, mark: k.mark }), reg); } else { registers.set(r, { rect: rect.copyRectangle(t, reg.point, reg.mark) }); markOf().active = false; paintOverlay(); }
  },
  'insert-register': async () => {
    const swap = arg !== null;
    const r = await askRegister('Insert register: ');
    if (r === null) return;
    const v = registers.get(r);
    const p = cursorOffset();
    if (v?.rect) {
      const y = rect.yankRectangle(currentBuffer().text, p, v.rect);
      if (!runEdit(() => ({ text: y.text }))) return;
      pushMark(swap ? y.point : y.mark);
      placeOffset(swap ? y.mark : y.point);
      return;
    }
    if (v?.macro !== undefined) { await kmCall(1, v.macro); return; } // inserting a macro runs it
    const text = v?.text ?? (v?.number !== undefined ? String(v.number) : v?.buffer !== undefined ? String(v.at + 1) : null); // a position goes in as its number, counted from 1
    if (text === null) { message('Register does not contain text', true); return; }
    const t = currentBuffer().text;
    if (!runEdit(() => ({ text: t.slice(0, p) + text + t.slice(p) }))) return;
    pushMark(swap ? p + text.length : p); // the cursor goes after the text, with C-u before it
    placeOffset(swap ? p : p + text.length);
  },
  'point-to-register': async () => {
    const r = await askRegister('Point to register: ');
    if (r === null) return;
    registers.set(r, { buffer: currentBuffer().id, name: currentBuffer().name, title: currentBuffer().title, at: cursorOffset(), was: currentBuffer().text });
  },
  'jump-to-register': async () => {
    const r = await askRegister('Jump to register: ');
    if (r === null) return;
    const v = registers.get(r);
    if (v?.macro !== undefined) { await kmCall(1, v.macro); return; }
    let b = v?.buffer !== undefined ? session.state().buffers.find((x) => x.id === v.buffer) : null;
    if (!b && v?.name) { // the tab was closed: Emacs offers to visit the file again
      if (!(await ask('Visit the file again?', `Visit file ${v.name} again?`, [{ label: 'No', value: false }, { label: 'Yes', value: true, primary: true }]))) return;
      await openNamed(v.name);
      b = session.state().buffers.find((x) => x.name === v.name);
      if (b) { v.buffer = b.id; v.was = b.text; }
    }
    if (!b) { message(v?.buffer !== undefined ? 'That register’s buffer no longer exists' : 'Register doesn’t contain a buffer position or configuration', true); return; }
    const to = Math.min(v.at, b.text.length);
    if (b.id !== shownId) { leaveHere(); session.select(b.id); checkChanged(b.id); } else if (cursorOffset() !== to) pushMark(cursorOffset()); // C-x C-x goes back to where the jump began
    placeOffset(to);
  },
  'number-to-register': async () => {
    const n = arg?.num ?? 0;
    const r = await askRegister('Number to register: ');
    if (r === null) return;
    registers.set(r, { number: n });
  },
  'increment-register': async () => {
    const n = arg?.num ?? 1;
    const cut = arg !== null;
    const r = await askRegister('Increment register: ');
    if (r === null) return;
    const v = registers.get(r);
    if (v?.number !== undefined) { v.number += n; return; }
    addToRegister(r, cut, false); // text grows by the region
  },
  'append-to-register': async () => { const cut = arg !== null; const r = await askRegister('Append to register: '); if (r !== null) addToRegister(r, cut, false); },
  'prepend-to-register': async () => { const cut = arg !== null; const r = await askRegister('Prepend to register: '); if (r !== null) addToRegister(r, cut, true); },
  'view-register': async () => {
    const r = await askRegister('View register: ');
    if (r === null) return;
    const v = registers.get(r);
    if (!v) { message(`Register ${registerName(r)} is empty`); return; }
    const text = `Register ${registerName(r)} ${registerText(v, true)}`;
    if (text.split('\n').length > 4 || text.length > 240) { leaveHere(); session.openReadOnly('*Output*', `${text}\n`); } else message(text);
  },
  'list-registers': () => {
    if (registers.size === 0) { message('No registers have been set'); return; }
    const rows = [...registers].sort(([a], [b]) => (a < b ? -1 : 1)).map(([r, v]) => `Register ${registerName(r)} ${registerText(v, false)}`);
    leaveHere();
    session.openReadOnly('*Output*', `${rows.join('\n')}\n`);
  },
  'string-rectangle': async () => {
    const reg = regionPM();
    if (!reg) { message(NO_REGION, true); return; }
    const str = await askText({ prompt: `String rectangle (default ${lastRectangleString}): `, title: 'String rectangle', value: '', historyKey: 'string-rectangle' });
    if (str === undefined) return;
    const use = str === '' ? lastRectangleString : str;
    lastRectangleString = use;
    const was = currentBuffer().text;
    rectangleEdit((t) => { const r = rect.stringRectangle(t, reg.point, reg.mark, use); return { text: r.text, pos: r.point, mark: r.mark }; }, reg);
    keepCursor(was, reg.point);
  },
  'copy-rectangle-as-kill': () => {
    const reg = regionPM();
    if (!reg) { message(NO_REGION, true); return; }
    killedRectangle = rect.copyRectangle(currentBuffer().text, reg.point, reg.mark);
    markOf().active = false;
    paintOverlay();
  },
  'yank-rectangle': () => {
    if (killedRectangle === null) return;
    const p = cursorOffset();
    const r = rect.yankRectangle(currentBuffer().text, p, killedRectangle);
    if (!runEdit(() => ({ text: r.text }))) return;
    pushMark(r.mark);
    placeOffset(r.point);
  },
  'toggle-tag-groups': () => {
    tagGroupState.on = !tagGroupState.on;
    message(`Groups tags support has been turned ${tagGroupState.on ? 'on' : 'off'}`);
  },
  'kmacro-start-macro': async () => {
    if (kmacro.defining) { message('Already defining keyboard macro.'); return; }
    if (kmacro.replaying > 0) return; // a C-x ( inside a macro
    const a = arg;
    if (a?.num !== undefined && a.list === undefined) kmacro.counter = a.num;
    const append = a?.list !== undefined && a.num === undefined;
    kmacro.pend = [];
    // the macro made last goes onto the ring, with its counter, so it can be cycled back; an empty macro ends by putting it back
    kmacro.defining = { steps: [], sure: 0, base: append && kmacro.last ? kmacro.last : [], before: kmacro.last === null ? null : { steps: kmacro.last, counter: kmacro.counter, format: kmacro.lastFormat } };
    if (append) kmacro.defining.before = null; // what is added to goes on, so it is not put on the ring (conformance 0.1.266 v0437)
    if (kmacro.defining.before) kmacro.ring = [kmacro.defining.before, ...kmacro.ring].slice(0, KMACRO_RING_MAX);
    if (a?.num === undefined && a?.list === undefined) kmacro.counter = kmacro.initial ?? 0; // C-x C-k C-c before the macro gives its first number (conformance 0.1.251 kc-*)
    kmacro.initial = null;
    message('Defining kbd macro...');
    if (append && a.list === 4 && kmacro.last) { kmacro.defining.running = true; await kmPlay(kmacro.last); }
  },
  'kmacro-end-macro': async () => {
    if (!kmacro.defining) { message('Not defining kbd macro', true); return; }
    const n = kmCount();
    if (kmEnd() && n !== 1) await kmCall(n === 0 ? 0 : n - 1);
  },
  'kmacro-end-and-call-macro': async () => {
    const n = kmCount();
    if (kmacro.defining && !kmEnd() && kmacro.last === null) return; // while defining, C-x e ends the macro and runs it; when nothing was typed, the one before
    kmacro.repeat = await kmCall(n); // a macro that failed is not repeated by e
    if (kmacro.repeat) message('(Type e to repeat macro)');
  },
  'kmacro-end-or-call-macro': async () => {
    if (kmacro.chain === 'view' && kmacro.viewed > 0 && !kmacro.defining) { await kmCall(kmCount(), kmacro.ring[kmacro.viewed - 1].steps); return; } // C-k after C-x C-k C-v C-v runs the macro that shows
    if (kmacro.defining) { const n = kmCount(); if (kmEnd() && n !== 1) await kmCall(n === 0 ? 0 : n - 1); } else await kmCall(kmCount());
  },
  'kmacro-start-macro-or-insert-counter': async () => {
    if (kmacro.defining) { COMMANDS['kmacro-insert-counter'](); kmPush({ k: 'chords', chords: ['C-x', 'C-k', 'TAB'] }); } else await COMMANDS['kmacro-start-macro']();
  },
  'call-last-kbd-macro': async () => { await kmCall(kmCount()); },
  'kmacro-insert-counter': () => {
    const a = arg;
    if (a?.list !== undefined && a.num === undefined) { kmInsert(formatCounter(kmacro.format, kmacro.counter - kmacro.lastInc)); return; } // C-u: the value before the last step, and the counter stays
    const inc = a?.num ?? 1;
    kmInsert(formatCounter(kmacro.format, kmacro.counter));
    kmacro.counter += inc;
    kmacro.lastInc = inc;
    kmCounterNote();
  },
  'kmacro-set-counter': async () => {
    let n = arg?.num ?? arg?.list;
    if (n === undefined) { const v = await askText({ prompt: 'Macro counter value: ', title: 'Set macro counter', value: '' }); if (v === undefined) return; n = parseInt(v, 10); if (Number.isNaN(n)) { message('Not a number', true); return; } }
    kmacro.counter = n;
    if (!kmacro.defining) kmacro.initial = n;
    kmCounterNote();
  },
  'kmacro-add-counter': async () => {
    let n = arg?.num ?? arg?.list;
    if (n === undefined) { const v = await askText({ prompt: 'Add to macro counter: ', title: 'Add to macro counter', value: '' }); if (v === undefined) return; n = parseInt(v, 10); if (Number.isNaN(n)) { message('Not a number', true); return; } }
    kmacro.counter += n;
    kmCounterNote();
  },
  'kmacro-set-format': async () => {
    const v = await askText({ prompt: 'Macro counter format: ', title: 'Macro counter format', value: '' });
    if (v === undefined) return;
    kmacro.format = v === '' ? '%d' : v;
  },
  'kmacro-cycle-ring-next': () => {
    if (kmacro.ring.length === 0) { message('Only one keyboard macro defined.'); return; }
    if (kmacro.last !== null) kmacro.ring.unshift(kmHere());
    kmTake(kmacro.ring.pop());
    kmShow('Macro', kmacro.counter, kmacro.lastFormat, kmacro.last);
  },
  'kmacro-cycle-ring-previous': () => {
    if (kmacro.ring.length === 0) { message('Only one keyboard macro defined.'); return; }
    const entry = kmacro.ring.shift();
    if (kmacro.last !== null) kmacro.ring.push(kmHere());
    kmTake(entry);
    kmShow('Macro', kmacro.counter, kmacro.lastFormat, kmacro.last);
  },
  'kmacro-swap-ring': () => {
    if (kmacro.ring.length === 0) { message('Only one keyboard macro defined.'); return; }
    const entry = kmacro.ring[0];
    kmacro.ring[0] = kmHere();
    kmTake(entry);
    kmShow('Macro', kmacro.counter, kmacro.lastFormat, kmacro.last);
  },
  'kmacro-delete-ring-head': () => {
    if (kmacro.ring.length > 0) { kmTake(kmacro.ring.shift()); kmShow('Macro', kmacro.counter, kmacro.lastFormat, kmacro.last); return; }
    if (kmacro.last === null || kmacro.last.length === 0) { message('No keyboard macro defined.'); return; }
    kmacro.last = [];
    message('Keyboard macro ring is now empty.');
  },
  'kmacro-view-macro': () => {
    if (kmacro.last === null) { message('No keyboard macro defined', true); return; }
    kmShow('Last macro', kmacro.counter, kmacro.format, kmacro.last);
  },
  // C-x C-k C-v C-v ... shows the older macros one by one, and then the last one again
  'kmacro-view-macro-repeat': () => {
    kmacro.viewed = kmacro.chain === 'view' ? (kmacro.viewed + 1) % (kmacro.ring.length + 1) : 0;
    if (kmacro.viewed === 0) { COMMANDS['kmacro-view-macro'](); return; }
    const old = kmacro.ring[kmacro.viewed - 1];
    const n = kmacro.viewed + 1;
    kmShow(`${n}${n === 2 ? 'nd' : n === 3 ? 'rd' : 'th'} previous macro`, old.counter, old.format, old.steps);
  },
  'kmacro-view-ring-2nd': () => {
    if (kmacro.ring.length === 0) { message('Only one keyboard macro defined.'); return; }
    kmShow('2nd macro', kmacro.counter, kmacro.format, kmacro.ring[0].steps);
  },
  'kmacro-call-ring-2nd': async () => {
    if (kmacro.ring.length === 0) { message('Only one keyboard macro defined.'); return; }
    kmacro.format = kmacro.ring[0].format;
    await kmCall(kmCount(), kmacro.ring[0].steps);
  },
  'kmacro-call-ring-2nd-repeat': async () => { await COMMANDS['kmacro-call-ring-2nd'](); },
  'kmacro-name-last-macro': async () => {
    if (kmacro.last === null) { message('No keyboard macro defined', true); return; }
    const name = await askText({ prompt: 'Name for last kbd macro: ', title: 'Name the macro', value: '' });
    if (name === undefined || name === '') return;
    if (COMMANDS[name] && !kmacro.named.has(name)) { message(`${name} is already a command`, true); return; }
    kmDefine(name, kmacro.last);
  },
  'kmacro-edit-macro': () => kmEdit(),
  'kmacro-edit-macro-repeat': () => kmEdit(),
  'edit-kbd-macro': async () => {
    const what = await askText({ prompt: 'Keyboard macro to edit (C-x e, or the name of a macro): ', title: 'Edit macro', value: 'C-x e', complete: (t) => ['C-x e', ...kmacro.named].filter((n) => n.includes(t)).map((n) => ({ label: n, value: n })), showAll: true });
    if (what === undefined) return;
    if (what === 'C-x e' || what === '') { kmEdit(); return; }
    if (!kmacro.named.has(what)) { message(`${what} is not a keyboard macro`, true); return; }
    kmEdit(what);
  },
  'edmacro-finish-edit': () => kmFinishEdit(),
  'edmacro-insert-key': async () => {
    if (!edmacro || bufferMode() !== 'edmacro') { message('Not in a macro editing buffer', true); return; }
    const text = await askText({ prompt: 'Key: ', title: 'Insert a key', help: 'The key as Emacs writes it, for example C-b, M-f or C-x C-s.' });
    if (text === undefined || text === '') return;
    try { const keys = parseKeys(text); kmInsert(keyLine(keys.join(' '), kmCommandFor(keys.join(' ')))); } catch (e) { message(e.message, true); }
  },
  'kmacro-bind-to-key': async () => {
    if (kmacro.last === null) { message('No keyboard macro defined', true); return; }
    if (kmacro.defining) { message('Can not bind while defining a keyboard macro', true); return; }
    const text = await askText({ prompt: 'Bind last macro to key: ', title: 'Bind the macro to a key', help: 'The key as Emacs writes it, for example C-c a, or a digit such as 2 (bound as C-x C-k 2).' });
    if (text === undefined || text === '') return;
    try { await kmBindKey(text, kmacro.last); } catch (e) { message(e.message, true); }
  },
  'kmacro-edit-lossage': () => {
    if (kmacro.defining) { message('Can not edit while defining a keyboard macro', true); return; }
    const steps = lossage.map((x) => structuredClone(x));
    kmOpenEdit(steps, null);
  },
  'kmacro-to-register': async () => {
    if (kmacro.last === null) { message('No keyboard macro defined', true); return; }
    const r = await askRegister('Save to register: ');
    if (r === null) return;
    registers.set(r, { macro: kmacro.last });
  },
  // C-x q: a macro that comes to it asks what to do; with C-u it lets you type something different in each run (conformance 0.1.251 kq-*)
  'kbd-macro-query': async () => {
    const edit = arg !== null;
    if (kmacro.replaying === 0) {
      if (!kmacro.defining) { message('Not defining or executing kbd macro', true); return; }
      if (edit) await innerEdit();
      return;
    }
    if (edit) { if (!(await innerEdit())) kmacro.flow = 'stop'; return; }
    for (;;) {
      const k = await mini.readKey({ prompt: 'Proceed with macro? (Y, N, RET, C-l, C-r) ' });
      const key = k?.toLowerCase();
      if (k === null) { message('Quit', true); return; }
      if (key === 'y' || k === 'SPC') return;
      if (key === 'n' || k === 'DEL') { kmacro.flow = 'skip'; return; }
      if (k === 'RET' || key === 'q') { kmacro.flow = 'stop'; return; }
      if (key === 'c-l') COMMANDS['recenter-top-bottom']();
      else if (key === 'c-r') await innerEdit();
      else if (k === '?') message('Y or SPC goes on; N or DEL leaves out the rest of this run; RET or q ends the macro; C-l moves the text to the middle; C-r lets you edit first, until C-M-c');
      else { message('Keyboard macro terminated by a command ringing the bell', true); return; }
    }
  },
  'exit-recursive-edit': () => { if (kmacro.inner === null) message('No recursive edit is in progress', true); else kmacro.inner.end(true); },
  'abort-recursive-edit': () => { if (kmacro.inner === null) message('No recursive edit is in progress', true); else kmacro.inner.end(false); },
  'kmacro-step-edit-macro': () => stepEditMacro(),
  'apply-macro-to-region-lines': async () => {
    if (!kmacro.last) { message('No keyboard macro has been defined', true); return; }
    const reg = regionPM();
    if (!reg) { message(NO_REGION, true); return; }
    let bottom = Math.max(reg.point, reg.mark);
    let point = cursorOffset();
    let from = Math.min(reg.point, reg.mark);
    markOf().active = false;
    const starts = lineStartsIn(currentBuffer().text, from, bottom);
    if (starts.length === 0) return;
    let at = starts[0];
    while (at < bottom && at <= currentBuffer().text.length) {
      const before = currentBuffer().text;
      placeOffset(at);
      const played = await kmPlay(kmacro.last);
      if (!played) { beep(); placeOffset(Math.min(at < point ? point + currentBuffer().text.length - before.length : point, currentBuffer().text.length)); return; }
      if (played === 'stop') return;
      const after = currentBuffer().text;
      const delta = after.length - before.length;
      bottom += delta; // the text grows or shrinks inside the region
      if (at < point) point += delta;
      // the next line begins after the line this one is now on
      const line = after.indexOf('\n', at);
      if (line < 0) break;
      at = line + 1;
    }
    placeOffset(Math.min(point, currentBuffer().text.length));
  },
  'quoted-insert': () => {
    const count = argN() ?? 1;
    let digits = '';
    const put = (code) => {
      if (count < 1) return;
      const s = String.fromCodePoint(code).repeat(count);
      const p = cursorOffset();
      const t = currentBuffer().text;
      if (runEdit(() => ({ text: t.slice(0, p) + s + t.slice(p) }))) placeOffset(p + s.length);
    };
    keys.read((e) => {
      const typed = kmTyped(chordOf({ key: e.key, ctrl: e.ctrlKey, meta: e.altKey, shift: e.shiftKey }) ?? keyOfLetter(e.key), true);
      const octal = !e.ctrlKey && !e.altKey && !e.metaKey && /^[0-7]$/.test(e.key);
      if (octal) {
        digits += e.key; // the number goes on until a key that is no octal digit
        return;
      }
      keys.read(null);
      if (digits !== '') {
        put(parseInt(digits, 8));
        if (e.key === 'Enter') { e.preventDefault(); return; } // RET only ends the number
        // the key that ended the number is typed as usual
        if (e.key.length === 1 && !e.ctrlKey && !e.altKey && !e.metaKey) put(e.key.codePointAt(0));
        else { kmUntype(typed); editor.dispatchEvent(new KeyboardEvent('keydown', { key: e.key, code: e.code, ctrlKey: e.ctrlKey, altKey: e.altKey, metaKey: e.metaKey, shiftKey: e.shiftKey, bubbles: true, cancelable: true })); }
        return;
      }
      const code = quotedCode(e);
      if (code === null) { message('Non-character input-event', true); beep(); return; }
      put(code);
    });
    message('C-q-');
  },
  'recenter-top-bottom': () => {
    const lh = parseFloat(getComputedStyle(editor).lineHeight);
    const p = focusPoint();
    const top = caretTop(p);
    const h = scroller.clientHeight;
    if (arg?.num !== undefined && arg.list === undefined) scroller.scrollTop = arg.num >= 0 ? top - arg.num * lh : top + -arg.num * lh - h; // a number puts the cursor line that many lines from the top, or from the bottom when negative
    else {
      const step = !arg && lastRecenter?.name === 'recenter-top-bottom' && lastRecenter.p === p ? (lastRecenter.step + 1) % 3 : 0;
      scroller.scrollTop = [top - (h - lh) / 2, top, top + lh - h][step];
      lastRecenter = { name: 'recenter-top-bottom', p, step };
    }
  },
  'move-to-window-line-top-bottom': () => {
    const css = getComputedStyle(editor);
    const lh = parseFloat(css.lineHeight);
    const pad = parseFloat(css.paddingTop);
    const rows = Math.max(1, Math.floor(scroller.clientHeight / lh));
    const rowOf = (q) => Math.round((caretTop(q) - pad) / lh);
    const first = Math.max(0, Math.round((scroller.scrollTop - pad) / lh));
    const last = rowOf(editor.value.length);
    const here = focusPoint();
    let step = 0;
    let row;
    if (arg?.num !== undefined && arg.list === undefined) row = arg.num >= 0 ? arg.num : rows + arg.num;
    else {
      step = !arg && lastRecenter?.name === 'move-to-window-line-top-bottom' && lastRecenter.p === here ? (lastRecenter.step + 1) % 3 : 0;
      row = [Math.floor(rows / 2), 0, rows - 1][step];
    }
    const want = Math.min(first + Math.max(0, Math.min(rows - 1, row)), last);
    let lo = 0;
    let hi = editor.value.length;
    while (lo < hi) { const mid = (lo + hi) >> 1; if (rowOf(mid) >= want) hi = mid; else lo = mid + 1; }
    editor.setSelectionRange(lo, lo);
    renderModeLine();
    lastRecenter = { name: 'move-to-window-line-top-bottom', p: lo, step };
  },
  'list-buffers': () => { bufferListFrom = currentBuffer().id; showBufferList(null, bufferListFrom); },
  'mark-whole-buffer': () => {
    const m = markOf();
    pushMark(cursorOffset());
    pushMark(currentBuffer().text.length);
    m.active = true;
    placeOffset(0);
    paintOverlay();
  },
  'kill-region': () => {
    const r = regionBounds();
    if (!r) { message(NO_REGION, true); return; }
    const t = currentBuffer().text;
    const text = t.slice(r[0], r[1]);
    const done = runEdit((x) => ({ text: x.slice(0, r[0]) + x.slice(r[1]), pos: r[0] }));
    if (!done) return;
    killRing.kill(text, { append: wasKill });
    lastKill = true;
    toClipboard();
    markOf().active = false;
    placeOffset(r[0]);
  },
  'kill-ring-save': () => {
    const r = regionBounds();
    if (!r) { message(NO_REGION, true); return; }
    killRing.kill(currentBuffer().text.slice(r[0], r[1]), { append: false });
    toClipboard();
    markOf().active = false;
    if (editor.selectionStart !== editor.selectionEnd) placeOffset(toFull(cur.proj, focusPoint())); // point stays where it is, at its end of the region
    paintOverlay();
  },
  'delete-backward-char': () => {
    const r = markOf().active ? regionBounds() : null;
    if (r) { runEdit((x) => ({ text: x.slice(0, r[0]) + x.slice(r[1]), pos: r[0] })); markOf().active = false; placeOffset(r[0]); return; }
    if (bufferMode() === 'emacs-lisp' && arg === null) { keyEdit((t, p) => lispMode.deleteBackward(t, p)); return; } // DEL in Emacs Lisp turns a tab into spaces before deleting one column
    keyEdit((t, p) => deleteBackward(t, p, argN() ?? 1, tagsColumn()));
  },
  'yank': () => {
    const nth = arg?.list || argN() === null ? 0 : argN() - 1; // C-u 2 C-y: the kill before the last one
    const text = killRing.get(((nth % killRing.size()) + killRing.size()) % (killRing.size() || 1));
    if (text === undefined) { message('Kill ring is empty', true); return; }
    const p = cursorOffset();
    if (settingOn('org-yank-adjusted-subtrees') && bufferMode() === 'org' && !arg && /^\*+ /.test(text) && (p === 0 || currentBuffer().text[p - 1] === '\n')) { // org-yank-adjusted-subtrees: the subtree takes the level of the place, as C-c C-x C-y gives it
      const was = currentBuffer().text;
      const line = was.slice(0, p).split('\n').length - 1;
      const r = runEdit((t) => ({ text: pasteSubtree(t, line, 0, text, { column: tagsColumn() }).text }));
      if (!r) return;
      const start = lineOffset(r.text, line); const end = p + r.text.length - was.length;
      pushMark(start); lastYank = { start, end, n: 0 };
      if (setting('org-yank-folded-subtrees') !== 'nil' && cur.a.heads.some((x) => x.line === line && x.end > line + 1)) session.setFolds(currentBuffer().id, { ...currentBuffer().folds, [line]: 'all' });
      placeOffset(end);
      return;
    }
    const y = yankText(currentBuffer().text, p, text, Boolean(arg?.list));
    const r = runEdit(() => ({ text: y.text, open: true }));
    if (!r) return;
    pushMark(y.mark);
    lastYank = { start: p, end: p + text.length, n: 0 };
    placeOffset(y.pos);
    if (y.fold !== null && setting('org-yank-folded-subtrees') !== 'nil') session.setFolds(currentBuffer().id, { ...currentBuffer().folds, [y.fold]: 'all' });
  },
  'yank-pop': () => {
    if (!wasYank) { message('Previous command was not a yank', true); return; }
    const n = (wasYank.n + 1) % killRing.size();
    const text = killRing.get(n);
    const { start, end } = wasYank;
    const r = runEdit((t) => ({ text: t.slice(0, start) + text + t.slice(end), open: true }));
    if (!r) return;
    lastYank = { start, end: start + text.length, n };
    placeOffset(start + text.length);
  },
});

// ---- Lines and text ---------------------------------------------------------------------------

const killRing = createKillRing();
let lastKill = false;
let wasKill = false;

/** Where the cursor is in the text on screen: with a selection, the end that moves, as point is in Emacs. */
const focusPoint = () => (editor.selectionDirection === 'backward' ? editor.selectionStart : editor.selectionEnd);
/** Where the cursor is in the real text. */
const cursorOffset = () => toFull(cur.proj, focusPoint());

/** Where the cursor is now, as a place Back can return to; null when no buffer is shown. */
/** The line last tapped in the Document view: taps do not move the hidden cursor, so this is where the person was. */
let tappedLine = null;
$('outline').addEventListener('click', (ev) => {
  const row = ev.target.closest?.('[data-line]');
  if (row && shownId !== null) tappedLine = { id: shownId, line: Number(row.dataset.line) };
}, true);
const hereNow = () => {
  if (shownId === null || !cur) return null;
  const b = currentBuffer();
  if (viewMode() === 'outline' && tappedLine?.id === shownId) return { kind: 'place', id: shownId, offset: lineOffset(b.text, Math.min(tappedLine.line, b.text.split('\n').length - 1)) };
  return { kind: 'place', id: shownId, offset: cursorOffset() };
};

/** Records where the cursor is before a jump leaves it, so Back can return. `from` is a place taken earlier, before opening a file made the new buffer the one shown. */
function leaveHere(from = hereNow()) {
  if (!from) return;
  places.push(from);
  showBack();
}

const placeValid = (e) => e.kind === 'settings' ? parked !== null && e.of === parked : e.kind === 'agenda' || e.kind === 'calendar' || session.state().buffers.some((b) => b.id === e.id);
const showBack = () => { $('back').hidden = places.peek(placeValid) === null; };

/** What the Back button says it will do. */
function backLabel(e) {
  if (e.kind === 'agenda') return 'Back to the agenda';
  if (e.kind === 'calendar') return 'Back to the calendar';
  if (e.kind === 'settings') return 'Back to the setting';
  const b = session.state().buffers.find((x) => x.id === e.id);
  return `Back to ${b.title}, line ${b.text.slice(0, e.offset).split('\n').length}`;
}

function goBack() {
  const e = places.pop(placeValid);
  showBack();
  if (!e) { message('No previous place'); return; }
  if (e.kind === 'agenda') { agendaScreen(); return; }
  if (e.kind === 'calendar') { calendarScreen(); return; }
  if (e.kind === 'settings') { unpark(e); return; }
  session.select(e.id);
  placeAt(Math.min(e.offset, currentBuffer().text.length)); // in whichever view the person is using
}

function placeOffset(p) {
  const s = toShown(cur.proj, p);
  editor.setSelectionRange(s, s);
  showCaret(s);
  renderModeLine();
}

/** Where the cursor was in a text before it was changed, by the text: undo puts it back there, and redo goes to where the change is (conformance 0.1.257 undo-redo). */
const cursorBefore = new Map();
/** Each edit keeps where the cursor was when its command started; after a question in the minibuffer it is where the change begins, since the cursor was in the minibuffer then (conformance 0.1.259). */
function rememberEdit(b, next) {
  const spot = b.id === shownId ? null : spots.get(b.id); // the cursor of a buffer that is not in front follows its text
  if (spot) { spot.start = followOffset(b.text, next, spot.start); spot.end = followOffset(b.text, next, spot.end); }
  openTouched(b, next);
  for (const t of shrunkTables.get(b.id) ?? []) t.at = followOffset(b.text, next, t.at);
  if (viewMode() !== 'text' || !cur || b.id !== currentBuffer()?.id) return;
  if (commandStart?.asked) {
    let p = 0; while (p < b.text.length && b.text[p] === next[p]) p++;
    const added = next.length - b.text.length;
    const lines = added > 0 && next.slice(p + added) === b.text.slice(p);
    if (lines) while (p > 0 && b.text[p - 1] !== '\n' && next[p - 1] === next[p + added - 1]) p--; // whole lines that begin like the one after them
    const start = b.text.lastIndexOf('\n', p - 1) + 1; const old = b.text.slice(start).split('\n', 1)[0]; const now = next.slice(start).split('\n', 1)[0];
    const planned = /^[ \t]*(SCHEDULED|DEADLINE|CLOSED):/.exec(now)?.[1];
    if (lines && planned && !next.slice(p, p + added).includes('\n')) { /* another date on a planning line that is there: where it goes in (conformance 0.1.268) */ }
    else if (lines && p > 0 && b.text[p - 1] === '\n') { // a planning line and a new property drawer are added at the end of the heading; other lines leave the cursor on the line it was on
      if (planned || /^[ \t]*:PROPERTIES:/.test(now)) p--;
      else if (b.text.slice(commandStart.at, p).split('\n').length <= 2 && commandStart.at <= p && commandStart.text === b.text) p = commandStart.at;
    } else if (planned && /^[ \t]*(?:SCHEDULED|DEADLINE|CLOSED):/.test(old)) p = old.trimStart().startsWith(`${planned}:`) ? start : start + old.length;
    else if (/^[ \t]*:[^\s:]+:[ \t]/.test(old) && /^[ \t]*:[^\s:]+:[ \t]/.test(now)) p = start + old.length;
    else while (p > 0 && b.text[p - 1] === ' ' && (b.text[p] === ' ' || next[p] === ' ' || next[p] === ':')) p--; // the blanks before tags are written again too
    keepCursor(b.text, p);
  } else if (commandStart?.text === b.text) keepCursor(b.text, commandStart.at);
  else if (editor.value === cur.proj.value) keepCursor(b.text, cursorOffset());
}
const commandAsks = () => { if (commandStart) commandStart.asked = true; };
function rememberCursor() {
  const b = currentBuffer();
  if (b && viewMode() === 'text') keepCursor(b.text, cursorOffset());
}
function keepCursor(text, at) {
  cursorBefore.delete(text);
  cursorBefore.set(text, at);
  if (cursorBefore.size > 100) cursorBefore.delete(cursorBefore.keys().next().value);
}

/** Single characters deleted one after the other, by C-d or DEL, are one undo step, up to 20 of them. */
let deletes = { text: null, n: 0 };
function joinDeletes(run) {
  const b = currentBuffer(); const was = b.text;
  const more = deletes.text === was && deletes.n < 20;
  run();
  const now = currentBuffer();
  const one = now.id === b.id && now.text !== was && (argN() ?? 1) === 1;
  if (one && more) session.joinLast(b.id);
  deletes = one ? { text: now.text, n: more ? deletes.n + 1 : 1 } : { text: null, n: 0 };
}

/** C-/, C-_, C-x u: undos in a row go further back; after any other command, even a move of the cursor, undo does again what was undone, the last step first (the Emacs manual, "Undo"). */
function undoByKey() {
  const b = currentBuffer();
  if (undoRegion(b)) return;
  const back = undoRow?.id === b.id && undoRow.text === b.text ? undoRow.back : session.turnBack(b.id);
  if (arg?.num === 0) return;
  for (let n = Math.abs(arg?.list ? 1 : arg?.num ?? 1); n > 1 && back === 0; n--) stepHistory('undo', { keep: true });
  const undone = stepHistory('undo', { again: back > 0, keep: true });
  const again = undone && back === 0 ? regionUndone.get(stepKey(currentBuffer().text, b.text)) : undefined; // where an undo in the region was that is itself undone now
  if (again !== undefined && viewMode() === 'text') placeOffset(again);
  if (undone) message(back > 0 || again !== undefined ? 'Redo' : 'Undo');
  if (undoRow) undoRow.back = Math.max(0, back - 1);
}
/** The steps that were undos in the region, by the text before and after, and where the cursor goes when one is itself undone: undoing it does the change again. */
const regionUndone = new Map();
const stepKey = (before, after) => `${before}\0${after}`;
/** Undo in the region: with the region active, with C-u also when it is not, and for every undo in a row after one. False when the undo is a plain one. */
function undoRegion(b) {
  if (viewMode() !== 'text' || sheetFocus) return false;
  const last = undoRow?.id === b.id && undoRow.text === b.text ? undoRow : null;
  if (last && !last.region) return false; // a row of plain undos goes on
  const row = last?.region ?? null;
  const m = markOf();
  const marked = regionPM();
  if (!row && !marked && arg?.list && (m.at === null || m.at === undefined)) { message('The mark is not set now, so there is no region', true); beep(); return true; }
  if (!row && !marked && !arg?.list) return false;
  const [p, k] = marked ? [marked.point, marked.mark] : [cursorOffset(), m.at];
  const [from, to] = row ? [row.from, row.to] : [Math.min(p, k), Math.max(p, k)];
  if (from === to) return false; // no region: a plain undo
  if (!row) session.turnBack(b.id);
  const undone = new Map(row?.undone ?? []);
  let below = row ? row.below : session.depth(b.id);
  let r = null;
  const times = arg?.num ?? 1;
  for (let n = Math.abs(times); n > 0; n--) {
    const by = session.depth(b.id);
    const got = undoInRegion(session.texts(b.id), from, to, { below, undone, cursorOf: (before, after) => (regionUndone.has(stepKey(before, after)) ? { after: regionUndone.get(stepKey(before, after)) } : cursorBefore.get(before)) });
    if (!got) break;
    if (!got.edits.length) { below = got.step; r = got; continue; } // only the cursor goes back
    regionUndone.set(stepKey(currentBuffer().text, got.text), Math.min(got.at, got.edits[0].from));
    if (regionUndone.size > 100) regionUndone.delete(regionUndone.keys().next().value);
    session.apply(b.id, { text: got.text });
    undone.set(got.step, { by, start: got.edits[0].from });
    if (m.at !== null && m.at !== undefined) for (const e of [...got.edits].reverse()) if (m.at > e.from) m.at = Math.max(e.from, m.at - e.to + e.from + e.insert.length);
    below = got.step; r = got;
  }
  if (times === 0) { message('Undo in region'); return true; }
  if (!r) { message('No further undo information for region', true); beep(); return true; }
  m.active = false;
  typingRun = null;
  undoRow = { id: b.id, text: r.text, back: 0, region: { from, to, below, undone, at: Math.min(r.at, r.edits[0]?.from ?? r.at), row: row ? last : null } };
  placeOffset(r.at);
  message('Undo in region');
  return true;
}
/** C-M-_ after an undo in the region does the change again. False when the command before was no such undo. */
function redoRegion() {
  const b = currentBuffer();
  const row = undoRow?.id === b.id && undoRow.text === b.text ? undoRow : null;
  if (!row?.region) return false;
  session.undo(b.id);
  session.forgetRedo(b.id);
  undoRow = row.region.row ?? { id: b.id, text: currentBuffer().text, back: 0 };
  if (viewMode() === 'text') placeOffset(row.region.at);
  message('Redo in region');
  return true;
}
/** One step back or forward. `again`: this undo does an undone step again; `keep`: what is undone stays in the history. True when there was a step. */
function stepHistory(which, { again = false, keep = false } = {}) {
  deletes = { text: null, n: 0 };
  const was = currentBuffer();
  let p = which === 'undo' ? session.undo(was.id, { keep }) : session.redo(was.id);
  undoRow = { id: was.id, text: currentBuffer().text, back: 0 };
  const undoing = which === 'undo' && !again;
  if (p !== null) {
    const known = cursorBefore.get(undoing ? currentBuffer().text : was.text);
    if (known !== undefined) p = undoing ? known : Math.min(p, followOffset(was.text, currentBuffer().text, known));
  }
  lastCycle = null;
  if (p === null) message(which === 'undo' ? 'No further undo information' : 'No further redo information');
  else {
    // lines that come back are not folded (conformance 0.1.263 undo-fold)
    const now = currentBuffer(); const d = diff(was.text, now.text);
    if (d.from === d.to && d.insert.includes('\n')) {
      const lineAt = (at) => now.text.slice(0, at).split('\n').length - 1;
      let p = d.from;
      while (p > 0 && now.text[p - 1] !== '\n' && now.text[p - 1] === now.text[p + d.insert.length - 1]) p--; // the first of them can begin like the line after them
      const from = lineAt(p); const to = lineAt(p + d.insert.length - 1);
      const folds = Object.fromEntries(Object.entries(now.folds).filter(([line]) => Number(line) < from || Number(line) > to));
      if (Object.keys(folds).length !== Object.keys(now.folds).length) session.setFolds(now.id, folds);
    }
    if (viewMode() === 'text') placeOffset(p);
  }
  return p !== null;
}

/** Removes text with `fn(text, cursor)` and puts what it removed on the kill ring (and the clipboard). */
/** One of the editing keys of core/wordedit.js: it edits at point, and a kill goes in the kill ring (joining the last kill when the key before was one). */
function keyEdit(fn, { kill = false, whole = false } = {}) {
  let error = null;
  let killed = null;
  let before = false;
  let stay = null;
  // in a narrowed buffer an edit sees only the part that shows, so it cannot reach the lines outside
  const part = whole ? null : narrowRange(currentBuffer().id, cur.a);
  const r = asRaw(() => runEdit((full) => {
    const lo = part ? lineOffset(full, part.from) : 0;
    const hi = part && part.to < full.split('\n').length - (full.endsWith('\n') ? 1 : 0) ? lineOffset(full, part.to) - 1 : full.length;
    const inner = fn(full.slice(lo, hi), cursorOffset() - lo);
    const k = !part ? inner : { ...inner, ...(inner.text === undefined ? {} : { text: full.slice(0, lo) + inner.text + full.slice(hi) }), ...(inner.pos === undefined ? {} : { pos: inner.pos + lo }) };
    if (k.error) { error = k.error; stay = k.pos ?? null; return null; } killed = k.killed ?? null; before = Boolean(k.before); return { ...k, open: true }; // what is typed, cut or yanked makes no drawer of a command's own: nothing folds
  }));
  if (!r) { if (error) { if (stay !== null) placeOffset(stay); message(error, true); beep(); } return; }
  if (kill) {
    killRing.kill(killed, { append: wasKill, before });
    lastKill = true;
    if (killed) app.clipboard.write(killRing.get()).catch(() => message('Could not copy to the clipboard', true));
  }
  placeOffset(r.pos);
}

/** M-S-up / M-S-down on a line: it swaps with its neighbor and the mark moves as Emacs's marker handling moves it. */
function lineDrag(dir) {
  const m = markOf();
  let mark = null;
  keyEdit((t, p) => { const r = dragLine(t, p, dir, argN() ?? 1, m.at ?? null); mark = r.mark ?? null; return r; });
  if (mark !== null && m.at !== null) m.at = mark;
}

/** M-up / M-down on a line that is not a heading, list item or table row in the Emacs view: true when it was handled. */
function plainDrag(dir) {
  if (viewMode() !== 'text') return false;
  const { kind } = kindAtCursor();
  const m = markOf();
  const lines = m.active && m.at !== null && m.at !== cursorOffset() && !/^\*+ /.test(currentBuffer().text.slice(lineOffset(currentBuffer().text, currentBuffer().text.slice(0, Math.min(m.at, cursorOffset())).split('\n').length - 1))); // a region moves by lines, whatever the cursor is on, unless it begins on a heading (conformance 0.1.262 t00715, t00719)
  if (!lines && (kind === 'heading' || kind === 'item')) return false;
  if (m.active && m.at !== null && m.at !== cursorOffset()) {
    // with a region the lines it touches move, and the region stays on them
    const r = dragLines(currentBuffer().text, cursorOffset(), m.at, dir);
    if (r.error) { message(r.error, true); beep(); return true; }
    runEdit((t) => (r.text === t ? null : { text: r.text }));
    m.at = r.mark;
    m.active = true;
    placeOffset(r.point);
    paintOverlay();
    return true;
  }
  keyEdit((t, p) => dragElement(t, p, dir));
  return true;
}

/** C-x TAB: with a number the lines of the region move by that many columns; without one, the arrows move them until another key. */
async function indentRigidlyHere() {
  const reg = regionPM();
  if (!reg) { message('The mark is not active now', true); beep(); return; }
  const by = (n) => { const r = indentRigidly(currentBuffer().text, reg.point, reg.mark, n); runEdit(() => ({ text: r.text })); Object.assign(reg, { point: r.pos, mark: r.mark }); placeOffset(r.pos); };
  if (arg !== null) { by(arg.num ?? arg.list); markOf().active = false; paintOverlay(); return; }
  const STEP = { ArrowLeft: -1, ArrowRight: 1 };
  for (;;) {
    const k = await kmAnswer(() => mini.readKey({ prompt: 'Indent region with the left and right arrows (with Shift by 8): ', arrows: true }));
    const m = /^(S-)?(Arrow(?:Left|Right))$/.exec(k ?? '');
    if (!m) break;
    by(STEP[m[2]] * (m[1] ? 8 : 1));
  }
  markOf().active = false; paintOverlay();
}

/** M-S-left / M-S-right outside headings, list items and tables: Org only has something to do there. */
function plainShift() {
  if (viewMode() !== 'text') return false;
  const { kind } = kindAtCursor();
  if (kind === 'heading' || kind === 'item') return false;
  message('This command is active in special context like tables, headlines or items', true);
  beep();
  return true;
}


/** The end in the text of the line of the screen the cursor is on, with what is folded under it; `past` takes its line break too. */
function shownLineEnd(past = false) {
  const v = editor.value;
  const e = endOfLine(v, editor.selectionStart);
  if (e >= v.length) return toFull(cur.proj, v.length);
  const next = toFull(cur.proj, e + 1);
  return past ? next : next - 1;
}
function killWith(fn, { append = false }) {
  let killed = null;
  const r = runEdit((t) => { const k = fn(t, cursorOffset()); if (k) killed = k.killed; return k; });
  if (!r) { if (killed === null) message('End of buffer'); return; }
  killRing.kill(killed, { append });
  lastKill = true;
  app.clipboard.write(killRing.get()).catch(() => message('Could not copy to the clipboard', true));
  placeOffset(r.pos);
}

/**
 * One line of input. In the Emacs view the minibuffer asks, as Emacs does; in the Document view a touch dialog does.
 * Resolves with the text, or undefined when cancelled.
 */
/** `fill`: choosing a completion puts it in the field (to finish typing) instead of answering with it, and RET answers with the text as typed. */
function askText(opts) { return kmAnswer(() => askTextRaw(opts), opts.secret); }
function askTextRaw({ prompt, title, help = null, value = '', complete = null, inputMode = 'text', secret = false, ok = 'OK', key = null, showAll = false, require = false, historyKey = null, fill = false, future = [], select = false, wordComplete = false }) {
  commandAsks();
  if (promptsBelow()) return mini.ask({ prompt, value, complete, inputMode, secret, key, showAll, require, historyKey, fill, future, wordComplete, select });
  return panel((sheet, close) => {
    const input = h('input', { type: secret ? 'password' : 'text', inputmode: inputMode, autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', 'aria-label': title });
    input.value = value;
    const list = h('div', { class: 'choices' });
    const showList = () => {
      const items = complete ? complete(input.value).slice(0, 8) : [];
      list.replaceChildren(...items.map((it) => h('button', { class: 'choice', onclick: () => (fill ? (input.value = it.value, showList(), input.focus()) : close(it.value)) }, h('span', {}, it.label), it.hint ? h('span', { class: 'meta' }, it.hint) : null)));
    };
    input.addEventListener('input', showList);
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); const first = complete && !fill ? complete(input.value)[0] : null; close(first ? first.value : input.value); } });
    put(sheet, h('h2', {}, title), help ? h('p', {}, help) : null, input, list,
      h('div', { class: 'row' }, h('button', { onclick: () => close(undefined) }, 'Cancel'), h('button', { class: 'primary', onclick: () => close(input.value) }, ok)));
    showList();
    input.focus();
  });
}

async function gotoLine() {
  const b = currentBuffer();
  const n = lineInfo(b.text, b.text.length).count;
  const value = await askText({ prompt: 'Goto line:', title: 'Go to line', help: `Enter a number from 1 to ${n}.`, inputMode: 'numeric', ok: 'Go' });
  if (value === undefined) return;
  const line = Number(value);
  if (!Number.isInteger(line)) { message(`${value} is not a number`, true); return; }
  const to = Math.min(n, Math.max(1, line)); // past the end is the last line, as in Emacs
  const opened = reveal(cur.a.foldables, b.folds, to - 1);
  if (JSON.stringify(opened) !== JSON.stringify(b.folds)) session.setFolds(b.id, opened);
  leaveHere();
  placeOffset(line > n ? b.text.length : lineStart(b.text, to));
}

async function linesMenu() {
  const b = currentBuffer();
  const { line, count } = lineInfo(b.text, cursorOffset());
  const what = await choose('Lines and text', [
    { label: 'Go to line…', meta: 'M-g g', value: 'goto-line' },
    { label: 'Select all', meta: 'C-x h', value: 'select-all' },
    { label: 'Copy all', value: 'copy-all' },
    { label: 'Duplicate line', value: 'duplicate' },
    { label: 'Delete line', meta: 'C-S-DEL', value: 'kill-whole-line' },
    { label: 'Move line up', value: 'up' },
    { label: 'Move line down', value: 'down' },
    { label: 'Indent', value: 'indent' },
    { label: 'Outdent', value: 'outdent' },
  ], { subtitle: `Line ${line} of ${count}` });
  if (!what) return;
  const edit = (fn) => { const r = runEdit((t) => fn(t, cursorOffset())); if (r) placeOffset(r.pos); else message('Nothing to do here'); };
  if (COMMANDS[what]) COMMANDS[what]();
  else if (what === 'copy-all') app.clipboard.write(b.text).then(() => message('Copied the whole text')).catch(() => message('Could not copy to the clipboard', true));
  else if (what === 'duplicate') edit(duplicateLine);
  else if (what === 'up') edit((t, p) => moveLine(t, p, -1));
  else if (what === 'down') edit((t, p) => moveLine(t, p, 1));
  else if (what === 'indent') edit((t, p) => indentLine(t, p, 2));
  else if (what === 'outdent') edit((t, p) => indentLine(t, p, -2));
}

// ---- The tool row under the tabs ----------------------------------------------------------------

function setTextSize(delta) {
  const next = Math.min(TEXT_SIZES.max, Math.max(TEXT_SIZES.min, fontSize() + delta));
  config.update({ settings: { 'view.fontSize': String(next) } });
  message(`Text size ${next}`);
}

/** Undo and redo: an arrow that turns back, and its mirror image. Drawn, since iOS shows the characters differently. */
const UNDO_ICON = 'M9 14 4 9l5-5M4 9h10.5a5.5 5.5 0 0 1 0 11H11';
const REDO_ICON = 'M15 14l5-5-5-5M20 9H9.5a5.5 5.5 0 0 0 0 11H13';
/** Two arrows that point at a bar (narrow), and two that point away from it (widen). */
const NARROW_ICON = 'M12 4v16M2 12h6M5.5 8.5 9 12l-3.5 3.5M22 12h-6M18.5 8.5 15 12l3.5 3.5';
const WIDEN_ICON = 'M12 4v16M8.5 12H2M5.5 8.5 2 12l3.5 3.5M15.5 12H22M18.5 8.5 22 12l-3.5 3.5';

function renderTools(mode) {
  // Like the god-mode pad, these never take focus, so pressing one neither raises nor lowers the on-screen keyboard.
  const keep = (e) => e.preventDefault();
  const tool = (label, title, onclick, on = null) => h('button', {
    'aria-label': typeof label === 'string' && /[A-Za-z0-9]/.test(label) ? `${label} ${title}` : title, title, class: `tool${on ? ' on' : ''}`, ...(on === null ? {} : { 'aria-pressed': String(on) }), onclick,
    onpointerdown: keep, onmousedown: keep,
  }, label); // a name that starts with the visible letters ("A− Smaller text") is what voice control can say
  const text = mode === 'text';
  $('tools').hidden = currentBuffer() === undefined || currentBuffer().kind !== null || !toolRowOn(mode);
  $('tools').replaceChildren(...kept([
    tool(svgIcon(UNDO_ICON), 'Undo', () => stepHistory('undo')),
    tool(svgIcon(REDO_ICON), 'Redo', () => COMMANDS.redo()),
    text ? tool('#', 'Line numbers', () => config.update({ settings: { 'view.lineNumbers': String(!lineNumbers()) } }), lineNumbers()) : null,
    text ? tool('⏎', 'Wrap lines', () => invoke('toggle-truncate-lines'), wrapOn()) : null,
    tool('A−', 'Smaller text', () => setTextSize(-1)),
    tool('A+', 'Larger text', () => setTextSize(1)),
    text ? tool('Line', 'Lines and text', linesMenu) : null,
    currentBuffer()?.mode === 'org' ? tool(svgIcon(narrowed.has(currentBuffer().id) ? WIDEN_ICON : NARROW_ICON), narrowed.has(currentBuffer().id) ? 'Widen' : 'Narrow', () => toggleNarrow(), narrowed.has(currentBuffer().id)) : null,
  ]));
}

/** The footnotes the title popup's button typed that the title still holds; a caller adds their definitions with `withNotes`. */
let titleNotes = [];

/** The relative timer (C-c C-x 0, C-c C-x .): null until it is started. */
let relativeTimer = null;

/** The result of a title edit with the definitions of the footnotes the title popup typed, for the heading on `at` of the result. */
function withNotes(r, at = r.line) {
  if (!titleNotes.length) return r;
  const d = F.define(r.text, at, titleNotes, { section: footnoteSection() });
  titleNotes = [];
  if (!d.inserts.length) return r;
  const was = r.remap;
  const remap = (n) => d.inserts.reduce((m, i) => (m >= i.from ? m + i.count : m), was ? was(n) : n);
  return { ...r, text: d.text, line: remap(r.line), remap };
}

const footnoteSection = () => (setting('org-footnote-section') === 'nil' ? null : (setting('org-footnote-section') || 'Footnotes'));

/** The countdown timer (C-c C-x ;): null when none is set. Only one of the two timers runs at a time. */
let countdownTimer = null;

/** The timer started (or started again) with `offset` seconds on it; says so as Emacs does. False, with the error shown, while a countdown runs. */
function startTimer(offset = 0) {
  if (countdownTimer !== null) { message('Countdown timer is running.  Cancel first', true); return false; }
  const now = Date.now();
  relativeTimer = T.start(now, offset);
  message(`Timer start time set to ${T.clockString(relativeTimer.start)}, current value is ${T.valueString(T.seconds(relativeTimer, now))}`);
  renderModeLine();
  return true;
}

/** The timer's value as C-c C-x . types it (the time left while a countdown runs); the first use starts the timer. Null when it could not start. */
function timerText(restart = false) {
  if (countdownTimer !== null && !restart) return T.format(T.countdownSeconds(countdownTimer, Date.now()));
  if ((restart || relativeTimer === null) && !startTimer()) return null;
  return T.format(T.seconds(relativeTimer, Date.now()));
}

/** What the mode line shows after the rest of its text while a timer runs: <H:MM:SS>, the time left or the time counted. */
function timerModeText() {
  const now = Date.now();
  if (countdownTimer !== null) return `<${T.valueString(T.countdownSeconds(countdownTimer, now))}>`;
  if (relativeTimer !== null) return `<${T.valueString(T.seconds(relativeTimer, now))}>`;
  return '';
}

/** Where the device can deliver one, a countdown that is running has an alarm set for its end, so it sounds with the app in the background. */
function armTimerAlarm() {
  if (!app.capabilities().notify?.available) return;
  const { end, title } = countdownTimer;
  if (alertsNow().silent('timer')) return;
  app.notify.schedule({ id: 'serita-timer', at: new Date(end), title: 'Timer done', alarm: true, ...(title ? { body: `${title}: time out` } : {}) }).catch(failure);
}
const disarmTimerAlarm = () => { if (app.capabilities().notify?.available) app.notify.cancel('serita-timer').catch(failure); };

/** Ends a countdown that has run out: clears it and says so (the alarm set when it started shows the notification). */
function expireCountdown() {
  if (countdownTimer === null || !T.countdownDone(countdownTimer, Date.now())) return;
  const { title } = countdownTimer;
  countdownTimer = null;
  Promise.resolve(runLisp(initLisp(), (files) => tryLisp(files, [alertsNow()], () => alertsNow().timerDone(title)))).catch(failure);
  renderModeLine();
}

// ---- Alerts: the timer ending, appointments and a clocked task reaching its Effort (core/alerts.js) -----------------------------------

const ALERT_SETTINGS = ['appt-active', 'appt-audible', 'appt-display-interval', 'appt-message-warning-time', 'org-clock-sound'];
let alertsMemo = null;
/** The alerts for the current init file and settings; built again when either changes. */
function alertsNow() {
  const s = settingsNow();
  const scheduled = !!app.capabilities().notify?.available;
  const key = JSON.stringify([initResult.functions, initResult.alerts, scheduled, ALERT_SETTINGS.map((k) => s[k])]);
  if (alertsMemo?.key !== key) alertsMemo = { key, alerts: createAlerts({ functions: initResult.functions ?? '', alerts: initResult.alerts ?? '', settings: s, scheduled, onMessage: (t, bad) => message(t, bad), onBeep: alertBeep, onNotify: alertNotify, onVibrate: () => navigator.vibrate?.([200, 100, 200]) }) };
  return alertsMemo.alerts;
}
// An alert's tones follow one another, 0.25 s apart; they sound whatever the setting for error tones says.
let nextTone = 0;
function alertBeep() {
  const at = Math.max(performance.now(), nextTone);
  nextTone = at + 250;
  setTimeout(tone, at - performance.now());
}
let alertSeq = 0;
/** A notification: the device's where the app can set one, else the browser's where it is allowed (the beep and the vibration are the other half). */
function alertNotify({ title, body }) {
  if (app.capabilities().notify?.available) { app.notify.schedule({ id: `serita-alert-${alertSeq++ % 16}`, at: new Date(Date.now() + 300), title, body }).catch(failure); return; }
  if ('Notification' in window && Notification.permission === 'granted') navigator.serviceWorker?.ready.then((r) => r.showNotification(title, { body }));
}
/** The browser asks once, on a tap, whether it may show notifications. */
function askNotifyPermission() {
  if (!app.capabilities().notify?.available && 'Notification' in window && Notification.permission === 'default') Notification.requestPermission();
}
document.addEventListener('pointerdown', () => { if (alertsNow().apptActive()) askNotifyPermission(); }, { once: true });

// Appointments: today's timed entries of the agenda files, shown when they are within appt-message-warning-time. Off until (appt-activate 1) or the Settings row.
let apptDue = [];
let apptDay = '';
const apptShown = new Map();
const apptAlarmIds = () => JSON.parse(localStorage.getItem('serita.apptIds') ?? '[]');
async function refreshAppts() {
  const a = alertsNow();
  const native = !!app.capabilities().notify?.available;
  if (!a.apptActive()) { apptDue = []; if (native) { for (const id of apptAlarmIds()) app.notify.cancel(id).catch(failure); localStorage.removeItem('serita.apptIds'); } return; }
  const files = await agendaSources();
  const today = todayDate();
  const day = today.toISOString().slice(0, 10);
  if (day !== apptDay) { apptDay = day; apptShown.clear(); }
  const view = agenda(files, { start: today, span: 'day', today, now: localClock(), timeGrid: false });
  const warnOf = (e) => { const v = e.file >= 0 ? propertiesOf(files[e.file].text, e.line).find(([k]) => k.toUpperCase() === 'APPT_WARNTIME')?.[1] : undefined; return v === undefined ? null : Number.parseInt(v, 10) || 0; };
  apptDue = apptEntries(view.days[0]?.entries ?? [], warnOf);
  if (!native) return;
  const ids = [];
  if (!a.silent('appt')) {
    const n = new Date();
    apptDue.forEach((d, i) => {
      apptTimes(d.at, d.warn ?? a.warnMinutes(), a.displayInterval()).forEach((minute, k) => {
        const at = new Date(n.getFullYear(), n.getMonth(), n.getDate(), 0, minute);
        if (at.getTime() <= Date.now()) return;
        ids.push(`serita-appt-${i}-${k}`);
        app.notify.schedule({ id: ids.at(-1), at, title: 'Appointment', body: d.text }).catch(failure);
      });
    });
  }
  for (const id of apptAlarmIds()) if (!ids.includes(id)) app.notify.cancel(id).catch(failure);
  localStorage.setItem('serita.apptIds', JSON.stringify(ids));
}
let apptTimer = 0;
session.subscribe(() => { clearTimeout(apptTimer); apptTimer = setTimeout(() => refreshAppts().catch((e) => console.error(e)), 4000); });
setInterval(() => refreshAppts().catch((e) => console.error(e)), 300000);
config.onChange(() => { clearTimeout(apptTimer); apptTimer = setTimeout(() => refreshAppts().catch((e) => console.error(e)), 1000); }); // the agenda files, the init file and the Alerts rows
setTimeout(() => refreshAppts().catch((e) => console.error(e)), 3000);
setInterval(() => {
  const a = alertsNow();
  if (!a.apptActive() || !apptDue.length) return;
  const n = new Date();
  a.apptCheck(apptDue, n.getHours() * 60 + n.getMinutes(), todayDate(), apptShown);
}, 20000);

// The Effort of the task being clocked: the alert comes when the time clocked on it (its children too) reaches the Effort, once for each clock and Effort.
let effortAlert = null; // { key, due, timer }
const effortFired = new Set(JSON.parse(localStorage.getItem('serita.effortFired') ?? '[]')); // kept, so a clock that is over its Effort when the app starts does not alert again
function syncEffortAlert() {
  const c = runningClock();
  const effort = c ? propertiesOf(c.buffer.text, c.headLine).find(([k]) => k.toUpperCase() === 'EFFORT')?.[1]?.trim() ?? '' : '';
  const key = c && effort ? `${c.buffer.id}:${c.clockLine}:${effort}` : null;
  const left = key ? effortLeft(effort, clockMinutes(c.buffer.text, c.headLine, localNow(), 'all')) : null;
  if (key === null || left === null || effortFired.has(key)) { clearEffortAlert(); return; }
  const due = Date.now() + left * 60000;
  if (effortAlert?.key === key && Math.abs(effortAlert.due - due) < 5000) return;
  clearEffortAlert();
  const fire = () => { effortFired.add(key); localStorage.setItem('serita.effortFired', JSON.stringify([...effortFired].slice(-50))); clearEffortAlert(); alertsNow().effortReached(c.title, effort); };
  effortAlert = { key, due, timer: setTimeout(fire, Math.max(0, due - Date.now())) };
  if (app.capabilities().notify?.available && !alertsNow().silent('effort') && left > 0) app.notify.schedule({ id: 'serita-effort', at: new Date(due), title: 'Effort reached', body: effortText(c.title, effort) }).catch(failure);
}
function clearEffortAlert() {
  if (effortAlert) clearTimeout(effortAlert.timer);
  if (effortAlert && app.capabilities().notify?.available) app.notify.cancel('serita-effort').catch(failure);
  effortAlert = null;
}
let effortSync = 0;
session.subscribe(() => { clearTimeout(effortSync); effortSync = setTimeout(syncEffortAlert, 300); });

// The timer in the mode line counts each second; the text is changed in place so a scrolled mode line stays where it is.
setInterval(() => {
  expireCountdown();
  const el = $('modeline').querySelector('.timer-string');
  const text = timerModeText();
  if (el && text) { if (el.textContent !== text) el.textContent = text; } else if (!!el !== !!text) renderModeLine();
}, 250);

/**
 * The row of buttons that type at the cursor of `input`: a footnote reference (its definition is added by the caller with `withNotes`, `footnote` true only),
 * the timer's value, and a timestamp. `text` is the file the text goes in, which decides the footnote's label.
 */
function iconRow(input, { footnote = false, text = currentBuffer().text } = {}) {
  const typeIn = (s) => { input.setRangeText(s, input.selectionStart, input.selectionEnd, 'end'); input.focus(); };
  const note = async () => {
    const opts = { autoLabel: setting('org-footnote-auto-label') || 't', defineInline: setting('org-footnote-define-inline') === 't' };
    let r = F.reference(text, titleNotes, opts);
    if (r.need) {
      const label = await askText({ prompt: 'Label (leave empty for anonymous):', title: 'Footnote label', ok: 'Insert' });
      if (label === undefined) return;
      r = F.reference(text, titleNotes, { ...opts, label });
    }
    if (r.label) titleNotes.push(r.label);
    typeIn(r.ref);
  };
  const stamp = async () => { const s = await askStamp('', true, true, null, '', '', null, false, true); if (s !== null) typeIn(s); };
  const icon = (label, run, ...kids) => h('button', { class: 'ico', 'aria-label': label, title: label, onclick: run }, ...kids);
  return h('div', { class: 'icons' },
    footnote ? icon('Insert footnote', note, h('span', { class: 'fnicon' }, 'A', h('sup', {}, '1'))) : null,
    icon('Insert timer', () => typeIn(timerText()), svgIcon('M9 2h6M12 14l3-3M12 6a8 8 0 1 0 0 16 8 8 0 0 0 0-16z')),
    icon('Insert timestamp', stamp, svgIcon('M4 6h16v14H4zM4 10h16M8 3v4M16 3v4')));
}

/**
 * A popup with a text field for a heading's title. Resolves with the text, or undefined when cancelled. Three buttons type at the cursor:
 * a footnote reference (its definition is added when the title is accepted, see `withNotes`), the timer's value, and a timestamp.
 * `text` is the file the heading goes in, which decides the footnote's label.
 */
function askTitle(title, initial, text = currentBuffer().text) {
  titleNotes = [];
  return panel((sheet, close) => {
    const input = h('textarea', { rows: '4', autocapitalize: 'off', spellcheck: 'false', 'aria-label': 'Title' });
    input.value = initial;
    const accept = () => { titleNotes = titleNotes.filter((l) => input.value.includes(`[fn:${l}]`)); close(input.value); };
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); accept(); } });
    put(sheet, h('h2', {}, title), iconRow(input, { footnote: true, text }),
      input,
      h('div', { class: 'row' }, h('button', { onclick: () => close(undefined) }, 'Cancel'), h('button', { class: 'primary', onclick: accept }, 'Save')));
    input.focus();
  });
}

/** C-c C-x 0: starts the relative timer, or sets it back to zero; C-u asks for the time it starts from. */
async function timerStart() {
  let offset = 0;
  if (arg?.list === 4) {
    const typed = await askText({ prompt: 'Restart timer with offset [0:00:00]:', title: 'Timer offset', value: '', ok: 'Start' });
    if (typed === undefined) return;
    offset = typed.trim() === '' ? 0 : T.parseOffset(typed);
    if (offset === null) { message(`Cannot parse HMS string "${typed}"`, true); return; }
  }
  startTimer(offset);
}

/** C-c C-x .: types the timer's value at the cursor; the first use starts the timer, and C-u starts it again. */
function timerInsert() {
  if (arg?.list === 16) { timerChangeRegion(); return; }
  const at = cursorOffset();
  const s = timerText(arg?.list === 4);
  if (s === null) return;
  const r = runEdit((t) => ({ text: t.slice(0, at) + s + t.slice(at) }));
  if (r) placeOffset(at + s.length);
}

/** C-u C-u C-c C-x .: asks for a time difference and moves every H:MM:SS in the region by it. */
async function timerChangeRegion() {
  const bounds = regionBounds();
  if (bounds === null) { message(NO_REGION, true); return; }
  const typed = await askText({ prompt: 'Enter time difference like "-1:08:26".  Default is first time to zero:', title: 'Change timers', help: 'Empty makes the first timer in the region zero.', value: '', ok: 'Change' });
  if (typed === undefined) return;
  const text = currentBuffer().text;
  const first = T.firstTimer(text, bounds[0], bounds[1]);
  const delta = typed.trim() === '' ? (first === null ? null : -first) : T.parseOffset(typed);
  if (delta === null) { message(`Cannot parse HMS string "${typed}"`, true); return; }
  const r = T.changeTimes(text, bounds[0], bounds[1], delta);
  if (r.error) { message(r.error, true); return; }
  const at = cursorOffset();
  // the cursor stays where it was; inside a timer that changed it goes to the start of that timer (conformance 0.1.202)
  const inside = r.edits.find((e) => at > e.from && at < e.to);
  const shift = r.edits.filter((e) => e.to <= (inside?.from ?? at)).reduce((n, e) => n + e.len - (e.to - e.from), 0);
  keyEdit(() => ({ text: r.text }));
  placeOffset((inside?.from ?? at) + shift);
}

/** C-c C-x -: a new item of a timer list with the timer's value (org-timer-item); the first use starts the timer. */
function timerItem() {
  listEdit((t, l, c) => {
    const probe = T.timerItem(t, l, c, T.valueString(0));
    return probe.error ? probe : T.timerItem(t, l, c, timerText().trim());
  });
}

/**
 * C-c # (org-update-statistics-cookies): with an argument every cookie of the file is counted again. Without one, on a heading line that heading's cookie;
 * in a list, the cookie of the item the cursor is in or the nearest one above it; in the text of an entry, the heading's cookie from its checkboxes
 * (conformance 0.1.205).
 */
/** After counting a cookie in the text of an entry the cursor is behind it. */
function cookieEnd(line) {
  if (viewMode() !== 'text') return;
  const row = currentBuffer().text.split('\n')[line] ?? ''; const at = cursorOffset() - lineOffset(currentBuffer().text, line);
  const m = /^\*+ /.test(row) ? null : [...row.matchAll(/\[\d*\/\d*\]|\[\d*%\]/g)].find((x) => at >= x.index && at <= x.index + x[0].length);
  if (m) placeOffset(lineOffset(currentBuffer().text, line) + m.index + m[0].length);
}
function updateStatisticsCookies() {
  if (arg) { runEdit((t) => ({ text: updateStatistics(t, { line: kindAtCursor().line }) })); return; }
  const { line } = kindAtCursor();
  runEdit((t) => ({ text: updateStatisticsAt(t, line) }));
  cookieEnd(line);
}

/** C-c C-x ,: pauses the timer, or lets it go on. */
function timerPause() {
  const now = Date.now();
  if (countdownTimer !== null) {
    countdownTimer = T.pauseOrContinueCountdown(countdownTimer, now);
    if (countdownTimer.left === null) armTimerAlarm(); else disarmTimerAlarm();
    message(`${countdownTimer.left === null ? 'Timer continues at' : 'Timer paused at'} ${T.format(T.countdownSeconds(countdownTimer, now))}`);
    return;
  }
  if (relativeTimer === null) { message('No timer is running', true); return; }
  relativeTimer = T.pauseOrContinue(relativeTimer, now);
  message(`${relativeTimer.paused === null ? 'Timer continues at' : 'Timer paused at'} ${T.format(T.seconds(relativeTimer, now))}`);
}

/** C-c C-x _: stops the timer, either kind. A tap on the timer in the mode line does the same. */
function timerStop() {
  if (relativeTimer === null && countdownTimer === null) { message('No timer running', true); return; }
  relativeTimer = null;
  if (countdownTimer !== null) disarmTimerAlarm();
  countdownTimer = null;
  alertHook('org-timer-stop-hook', 'timer');
  message('Timer stopped');
  renderModeLine();
}

/**
 * C-c C-x ;: counts down from a time typed as minutes or h:mm:ss. A heading with an Effort property uses that, with no question.
 * Another countdown asks before it is replaced; the relative timer must be stopped first. When the time is up the mode line clears and an alert shows.
 */
async function timerSet() {
  if (relativeTimer !== null) { message('Relative timer is running.  Stop first', true); return; }
  const hd = enclosingHead();
  const text = currentBuffer().text;
  const effort = hd ? propertiesOf(text, hd.line).find(([k]) => k.toUpperCase() === 'EFFORT')?.[1]?.trim() : '';
  let secs = effort ? effortMinutes(effort) : null;
  const suggested = setting('org-timer-default-timer') ?? '0';
  if (secs !== null) secs *= 60;
  else {
    // C-u uses org-timer-default-timer, a number N means N minutes, and the prompt starts with the default unless it is 0 (conformance 0.1.205)
    const typed = arg?.list ? suggested : arg?.num !== undefined ? String(arg.num) : await askText({ prompt: 'How much time left? (minutes or h:mm:ss)', title: 'Set a timer', value: suggested === '0' ? '' : suggested, ok: 'Start' });
    if (typed === undefined) return;
    secs = T.parseCountdown(typed);
    if (secs === null) { message('No timer set'); return; }
  }
  // the time is asked first and the replacing second, as Emacs does (conformance 0.1.203)
  if (countdownTimer !== null && !(await ask('Replace timer', 'Replace current timer?', [{ label: 'No', value: false }, { label: 'Yes', value: true, primary: true }]))) { message('No timer set'); return; }
  countdownTimer = T.countdown(Date.now(), secs, hd ? text.split('\n')[hd.line].replace(/^\*+[ \t]+/, '') : '');
  armTimerAlarm();
  alertHook('org-timer-set-hook', 'timer');
  askNotifyPermission();
  renderModeLine();
}

/** A 24 by 24 outline icon drawn from one path, in the text color. */
function svgIcon(d) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24'); svg.setAttribute('width', '22'); svg.setAttribute('height', '22'); svg.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS(ns, 'path');
  for (const [k, v] of Object.entries({ d, fill: 'none', stroke: 'currentColor', 'stroke-width': '2', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' })) path.setAttribute(k, v);
  svg.append(path);
  return svg;
}

/** The text under a heading in a multi-line field; Enter starts a new line. */
function askBody(title, initial, text = currentBuffer().text, { label = 'Edit entry', caret = null } = {}) {
  titleNotes = [];
  return panel((sheet, close) => {
    const input = h('textarea', { rows: '10', autocapitalize: 'off', spellcheck: 'false', 'aria-label': 'Body' });
    input.value = initial;
    const accept = () => { titleNotes = titleNotes.filter((l) => input.value.includes(`[fn:${l}]`)); close(input.value); };
    put(sheet, h('h2', {}, `${label}: ${title}`), iconRow(input, { footnote: true, text }), input,
      h('div', { class: 'row' }, h('button', { onclick: () => close(undefined) }, 'Cancel'), h('button', { class: 'primary', onclick: accept }, 'Save')));
    input.focus();
    if (caret !== null) { const at = initial.split('\n').slice(0, caret).reduce((n, l) => n + l.length + 1, 0); input.setSelectionRange(at, at); }
  });
}

/** C-u C-c C-q: the tags of every heading go to the tags column. */
function alignAllTags() {
  const p = cursorOffset(); const t = currentBuffer().text; const line = t.slice(0, p).split('\n').length - 1;
  const own = lineOffset(t, line); const old = t.slice(own).split('\n', 1)[0];
  let u = t;
  for (const h of cur.a.heads) if (h.tags.length) u = alignTagsAfterEdit(u, lineOffset(u, h.line), tagsColumn());
  if (u !== t) { runEdit(() => ({ text: u })); const is = u.slice(lineOffset(u, line)).split('\n', 1)[0]; placeOffset(lineOffset(u, line) + (is === old ? p - own : headingColumn(old, is, p - own, [...cur.a.todo.open, ...cur.a.todo.done]))); }
  message('Tags aligned');
}

async function setTagsDialog(line) {
  const hd = cur.a.heads.find((x) => x.line === line);
  const value = await askText({ prompt: 'Tags:', title: 'Tags', help: 'Separate tags with a colon, for example work:home.', value: hd.tags.length ? `${hd.tags.join(':')}:` : '', ok: 'Set' });
  if (value === undefined) return;
  const tags = value.split(/[^\p{L}\p{N}_@#%]+/u).filter(Boolean); // anything that cannot be in a tag separates tags, as in Emacs
  runEdit((t) => setTags(t, line, tags, tagsColumn()));
}

async function priorityDialog(line) {
  const hd = cur.a.heads.find((x) => x.line === line);
  applyPriorityRange();
  const all = priorityList();
  const oneKey = promptsBelow() && all.every((x) => String(x).length === 1); // Emacs reads one key unless a priority can have two digits (conformance 0.1.251 pr-*)
  const prompt = `Priority ${all[0]}-${all.at(-1)}, SPC to remove:`;
  const key = oneKey ? await kmAnswer(async () => (await mini.readKey({ prompt })) ?? undefined) : null;
  const value = oneKey ? (key === 'SPC' ? '' : key)
    : promptsBelow() ? await kmAnswer(() => mini.ask({ prompt, value: '' }))
    : await choose('Priority', [...all.map((p) => ({ label: p, meta: hd.priority === p ? 'current' : null, value: p })), { label: 'None', value: '' }]);
  if (value === undefined) return;
  const p = value.trim().toUpperCase();
  if (p !== '' && !(p.length === 1 && inRange(p))) { message(`Priority must be between ‘${all[0]}’ and ‘${all.at(-1)}’`, true); beep(); return; }
  if (p === '' && hd.priority == null) { message('No priority cookie found in line', true); beep(); return; }
  const at = viewMode() === 'text' && !sheetFocus ? cursorOffset() - lineOffset(currentBuffer().text, line) : -1;
  const was = currentBuffer().text.split('\n')[line] ?? '';
  if (!runEdit((t) => setPriority(t, line, p === '' ? null : p, tagsColumn()))) return;
  // at the start of the title after a keyword, a new cookie goes before the cursor (conformance 0.1.268 x00987)
  const lead = /^\*+ +(\S+) +(?!\[#)/.exec(was);
  if (p !== '' && lead && at === lead[0].length && [...cur.a.todo.open, ...cur.a.todo.done].includes(lead[1])) placeOffset(lineOffset(currentBuffer().text, line) + at + p.length + 4);
  sayPriority(line);
}

/** The commands or names that contain every word typed, anywhere. */
const matchWords = (typed, ...fields) => {
  const hay = fields.join(' ').toLowerCase();
  return typed.toLowerCase().split(/\s+/).filter(Boolean).every((w) => hay.includes(w));
};

/** C-c C-x c: copies the subtree N times with its time stamps moved on by the shift each time. */
async function cloneSubtreeDialog(line) {
  const count = await askText({ prompt: 'Number of clones to produce:', title: 'Clone subtree', value: '1', select: true, ok: 'Next' });
  if (count === undefined) return;
  const n = Number(count);
  if (!Number.isInteger(n) || n < 1) { message('Number of clones to produce must be at least 1', true); return; }
  const text = await askText({ prompt: 'Date shift per clone (e.g. +1w, empty to keep dates):', title: 'Clone subtree', value: '', ok: 'Clone' });
  if (text === undefined) return;
  let shift;
  try { shift = parseShift(text); } catch (e) { message(e.message, true); return; }
  const r = runEdit((t) => cloneSubtree(t, line, n, shift, { newId: () => crypto.randomUUID() }));
  if (r && viewMode() === 'text') placeOffset(lineOffset(currentBuffer().text, r.line));
  if (r) message(`Cloned ${n} ${n === 1 ? 'time' : 'times'}`);
}

/** The line of the heading whose properties a command works on, or null for the file's own, before the first heading. */
const propertyPlace = () => enclosingHead()?.line ?? null;
/** The properties of a heading, or of the file when `line` is null, as [name, value] pairs. */
const ownProperties = (text, line) => { if (line !== null) return propertiesOf(text, line); const lines = splitLines(text); const d = fileDrawerOf(lines); return d.begin === null ? [] : pairsIn(lines, d); };
/** The names whose value another command sets, and those that nothing sets (0.1.244 pr-put). */
const PROPERTY_COMMANDS = { TODO: 'todo', PRIORITY: 'priority', SCHEDULED: 'schedule', DEADLINE: 'deadline' };
const COMPUTED = new Set(['ALLTAGS', 'BLOCKED', 'CLOCKSUM', 'CLOCKSUM_T', 'CLOSED', 'FILE', 'ITEM', 'TAGS', 'TIMESTAMP', 'TIMESTAMP_IA']);

async function setPropertyDialog(line) {
  const names = propertyNames(currentBuffer().text);
  const name = await askText({ prompt: 'Property:', title: 'Set property', help: 'The name of the property, for example Effort.', ok: 'Next', wordComplete: true,
    complete: (t) => names.filter((n) => matchWords(t, n)).map((n) => ({ label: n, value: n })) });
  if (name === undefined) return;
  const key = name.toUpperCase();
  if (line !== null && PROPERTY_COMMANDS[key]) { await COMMANDS[PROPERTY_COMMANDS[key]](); return; }
  if (COMPUTED.has(key)) { message(`${key} is worked out from the entry and cannot be set`, true); return; }
  const old = ownProperties(currentBuffer().text, line).find(([n]) => n === name)?.[1] ?? '';
  const allowed = valuesFor(currentBuffer().text, line, name);
  const value = await askText({ prompt: `${name} value:`, title: name, value: old, ok: 'Set', ...(allowed.length ? { complete: (t) => allowed.filter((v) => matchWords(t, v)).map((v) => ({ label: v, value: v })) } : {}) });
  if (value === undefined) return;
  const r = runEdit((t) => setProperty(t, line, name, value));
  if (r?.drawer != null) { const b = currentBuffer(); session.setFolds(b.id, { ...b.folds, [r.drawer]: 'all' }); }
}

async function deletePropertyDialog(line) {
  const names = ownProperties(currentBuffer().text, line).map(([n]) => n);
  const name = await askText({ prompt: 'Property:', title: 'Delete property', ok: 'Delete', wordComplete: true,
    complete: (t) => names.filter((n) => matchWords(t, n)).map((n) => ({ label: n, value: n })) });
  if (name !== undefined && runEdit((t) => deleteProperty(t, line, name))) message(`Property "${name}" deleted`);
}

/** org-columns (C-c C-x C-c): the entries as a table with the columns of the COLUMNS format; a cell is picked, then edited, its whole value shown, or its column widened or narrowed. */
/** C-c C-x C-c in the agenda: its entries in columns. The format is that of the first entry's file, as in Emacs; e changes a value, q goes back to the agenda. */
async function agendaColumns(files, entries, st, view) {
  const mine = entries.filter((e) => e.file >= 0 && e.kind !== 'sexp');
  if (!mine.length) throw new Error('No entries to show in the column view');
  const format = setting('org-columns-default-format-for-agenda') || /^[ \t]*#\+columns:[ \t]*(.*)$/im.exec(files[mine[0].file].text)?.[1].trim() || null;
  // a day, or the list, has a row of sums before its entries
  const groups = view.days ? view.days.map((d) => ({ title: d.head, entries: d.entries })) : view.entries ? [{ title: view.title, entries: view.entries }] : view.blocks.flatMap((b) => b.view.days?.map((d) => ({ title: d.head, entries: d.entries })) ?? [{ title: b.header || b.view.title, entries: b.view.entries }]);
  let owners = []; // the entry of each row, null for a row of sums
  const rowsNow = async () => {
    const rows = new Array(mine.length); let cols = null;
    for (const i of new Set(mine.map((e) => e.file))) {
      const text = session.state().buffers.find((b) => b.name === files[i].name)?.text ?? files[i].text;
      const at = mine.flatMap((e, k) => (e.file === i ? [k] : []));
      const r = columnRows(text, await dblockContext(text), format, at.map((k) => mine[k].line));
      cols ??= r.cols; at.forEach((k, n) => { rows[k] = r.rows[n] ?? { values: r.cols.map(() => '') }; rows[k].entry = mine[k]; });
    }
    const shown = withSums(cols, groups.map((g) => ({ title: g.title, rows: rows.filter((r) => g.entries.includes(r.entry)) })));
    owners = shown.map((r) => r.entry ?? null);
    return { cols, rows: shown };
  };
  let { cols, rows } = await rowsNow();
  const at = { row: Math.max(0, owners.indexOf(st.row === null ? owners.find(Boolean) : entries[st.row])), col: 0 };
  const mineAt = () => { const e = owners[at.row]; if (!e) throw new Error('Command not allowed in this line'); return e; };
  await panel((sheet, close) => {
    sheet.classList.add('cv');
    let cells = [];
    const mark = () => { cells.forEach((rc, i) => rc.forEach((td, j) => { const on = i === at.row && j === at.col; td.classList.toggle('cur', on); td.setAttribute('aria-selected', String(on)); })); cells[at.row]?.[at.col]?.scrollIntoView({ block: 'nearest', inline: 'nearest' }); };
    const build = () => {
      const widths = cols.map((c, j) => c.width ?? Math.min(40, Math.max(3, c.title.length, ...rows.map((r) => r?.values[j].length ?? 0))));
      const sized = (j) => `width:${widths[j]}ch;min-width:${widths[j]}ch;max-width:${widths[j]}ch`;
      cells = rows.map((r, i) => cols.map((c, j) => h('td', { role: 'gridcell', class: owners[i] ? '' : 'sum', style: sized(j), tabindex: '0', onclick: () => { at.row = i; at.col = j; mark(); } }, r?.values[j] ?? '')));
      put(sheet, h('h2', {}, 'Agenda columns'), h('div', { class: 'cvwrap' }, h('table', { class: 'cvt', role: 'grid', 'aria-label': 'Agenda columns' }, h('thead', {}, h('tr', {}, ...cols.map((c, j) => h('th', { role: 'columnheader', scope: 'col', style: sized(j) }, c.title)))), h('tbody', {}, ...cells.map((rc) => h('tr', {}, ...rc))))),
        h('div', { class: 'row' }, h('button', { onclick: () => doing(change) }, 'Edit'), h('button', { onclick: say }, 'Value'), h('button', { onclick: () => close() }, 'Quit')));
      mark();
    };
    const say = () => message(`Value is: ${rows[at.row]?.values[at.col] ?? ''}`);
    const put1 = async (value) => {
      const e = mineAt(); const c = cols[at.col];
      await onEntry(files, e, () => runEdit((t) => ({ text: setCell(t, e.line, c.property, value, { column: tagsColumn() }) })));
      ({ cols, rows } = await rowsNow()); build();
    };
    const textOf = (e) => session.state().buffers.find((b) => b.name === files[e.file].name)?.text ?? files[e.file].text;
    const allowedHere = () => { const e = mineAt(); return allowedValues(textOf(e), e.line, cols[at.col].property, cols[at.col].summary); };
    const editAllowed = async () => {
      const e = mineAt(); const p = cols[at.col].property;
      if (['ITEM', 'TODO', 'PRIORITY', 'TAGS'].includes(p.toUpperCase()) || !editable(p)) throw new Error(`The values of ${p} are not a list to edit`);
      const typed = await askInSheet('Allowed values', [['Values', allowedHere().join(' ')]], 'Separated by spaces.');
      if (typed) { await onEntry(files, e, () => runEdit((t) => ({ text: setAllowed(t, e.line, p, typed[0].trim(), e.line) }))); ({ cols, rows } = await rowsNow()); build(); }
    };
    const change = async () => {
      const c = cols[at.col];
      mineAt();
      if (!editable(c.property)) throw new Error(`Cannot edit the ${c.property} column`);
      const list = allowedHere();
      const value = list.length ? await choose(c.title, list.map((v) => ({ label: v || 'None', value: v }))) : (await askInSheet(c.title, [['Value', rows[at.row].values[at.col]]], ''))?.[0];
      if (value !== undefined && value !== null) await put1(value);
    };
    const stepTo = async (pick) => { mineAt(); if (cols[at.col].property.toUpperCase() === 'ITEM') throw new Error('Cannot edit item headline from here'); const list = allowedHere(); if (!list.length) throw new Error('Allowed values for this property have not been defined'); const v = pick(list, rows[at.row].values[at.col]); if (v === undefined || v === null) throw new Error(`Only ${list.length} allowed values for property ‘${cols[at.col].property.toUpperCase()}’`); await put1(v); };
    const doing = async (fn) => { message(''); try { await fn(); } catch (e) { failure(e); beep(); } };
    const go = (r, c) => { at.row = Math.max(0, Math.min(rows.length - 1, at.row + r)); at.col = Math.max(0, Math.min(cols.length - 1, at.col + c)); mark(); };
    const again = async () => { ({ cols, rows } = await rowsNow()); at.row = Math.min(at.row, rows.length - 1); build(); };
    const KEYS = { q: () => close(), g: again, r: again, a: editAllowed, v: say, e: change, n: () => stepTo((l, v) => stepValue(l, v, 1)), p: () => stepTo((l, v) => stepValue(l, v, -1)), 'S-<right>': () => stepTo((l, v) => stepValue(l, v, 1)), 'S-<left>': () => stepTo((l, v) => stepValue(l, v, -1)),
      '<left>': () => go(0, -1), 'C-b': () => go(0, -1), '<right>': () => go(0, 1), 'C-f': () => go(0, 1), '<up>': () => go(-1, 0), 'C-p': () => go(-1, 0), '<down>': () => go(1, 0), 'C-n': () => go(1, 0) };
    const onKeys = (e) => {
      if (!sheet.isConnected) { document.removeEventListener('keydown', onKeys, true); return; }
      if ($('layer').lastElementChild !== sheet) return;
      const chord = chordOf({ key: e.key, ctrl: e.ctrlKey, meta: e.altKey || e.metaKey, shift: e.shiftKey }) ?? e.key;
      if (/^\d$/.test(chord)) { e.preventDefault(); e.stopPropagation(); doing(() => stepTo((l) => (chord === '0' ? l.at(-1) : l[Number(chord) - 1]))); return; }
      if (Object.hasOwn(KEYS, chord)) { e.preventDefault(); e.stopPropagation(); doing(KEYS[chord]); }
    };
    document.addEventListener('keydown', onKeys, true);
    build();
  });
}
async function columnViewDialog(whole = false) {
  const b = currentBuffer();
  let line = sheetFocus ? sheetFocus.line : viewMode() === 'text' ? lineAt(cur.proj, focusPoint()) : (enclosingHead()?.line ?? 0);
  const ctx = await dblockContext(b.text);
  let model;
  const table = () => columnTable(currentBuffer().text, ctx, line, { whole });
  try { model = table(); } catch (e) { failure(e); return; }
  if (!model.rows.length) { message('No entries to show in the column view', true); return; }
  const itemOf = () => model.cols.findIndex((c) => c.property.toUpperCase() === 'ITEM');
  let itemCol = itemOf();
  const widthsNow = () => model.cols.map((c, j) => c.width ?? Math.min(40, Math.max(3, c.title.length, ...model.rows.map((r) => r.values[j].length + (j === itemCol ? 2 * (r.level - 1) : 0)))));
  let widths = widthsNow();
  const here = [...model.rows].reverse().find((r) => r.line <= line);
  const at = { row: Math.max(0, model.rows.indexOf(here ?? model.rows[0])), col: 0 };
  return panel((sheet, close) => {
    sheet.classList.add('cv');
    let cells = [];
    let picked = null; // the column whose title was tapped last: a second tap opens what can be done with it
    const sized = (j) => `width:${widths[j]}ch;min-width:${widths[j]}ch;max-width:${widths[j]}ch`;
    const mark = () => cells.forEach((rowCells, i) => rowCells.forEach((td, j) => { const on = i === at.row && j === at.col; td.classList.toggle('cur', on); td.setAttribute('aria-selected', String(on)); }));
    const edit = (i, j) => {
      const r = model.rows[i]; const c = model.cols[j];
      if (!editable(c.property)) { message(`Cannot edit the ${c.property} column`, true); return; }
      if (r.summed[j]) { message('This value is computed from the entry’s children', true); return; }
      const allowed = allowedValues(currentBuffer().text, r.line, c.property, c.summary);
      return panel((es, closeEdit) => {
        const box = h('input', { type: 'text', value: r.values[j], 'aria-label': c.title, autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false' });
        const step = (d) => { const v = stepValue(allowed, box.value, d); if (v !== null) box.value = v; };
        const save = () => {
          try { runEdit((t) => ({ text: setCell(t, r.line, c.property, box.value, { column: tagsColumn() }) })); } catch (e) { failure(e); return; }
          closeEdit(true);
        };
        const chips = allowed.length ? h('div', { class: 'chips' }, ...allowed.map((v) => h('button', { class: 'chip', onclick: () => { box.value = v; } }, v || 'None'))) : null;
        put(es, h('h2', {}, c.title), h('p', {}, r.values[itemCol] ?? ''), box, chips,
          h('div', { class: 'row' }, h('button', { disabled: !allowed.length, onclick: () => step(-1) }, '‹ Prev'), h('button', { disabled: !allowed.length, onclick: () => step(1) }, 'Next ›'), h('button', { class: 'primary', onclick: save }, 'Save')));
      }).then((saved) => { if (saved) again(); });
    };
    let deepest = Infinity; // o shows the top entries only, c all of them again
    const again = () => {
      try { model = table(); } catch (e) { failure(e); return; }
      if (deepest !== Infinity) { const top = Math.min(...model.rows.map((r) => r.level)); model.rows = model.rows.filter((r) => r.level <= top); }
      at.row = Math.min(at.row, model.rows.length - 1); at.col = Math.min(at.col, model.cols.length - 1);
      build();
    };
    const sayValue = () => message(`Value is: ${model.rows[at.row].values[at.col]}`);
    /** Puts an allowed value in the cell: the next or the one before, or the Nth. */
    const setValue = (pick) => {
      const r = model.rows[at.row]; const c = model.cols[at.col];
      if (c.property.toUpperCase() === 'ITEM') throw new Error('Cannot edit item headline from here');
      if (!editable(c.property)) throw new Error(`Cannot edit the ${c.property} column`);
      if (r.summed[at.col]) throw new Error('This value is computed from the entry’s children');
      const allowed = allowedValues(currentBuffer().text, r.line, c.property, c.summary);
      if (!allowed.length) throw new Error('Allowed values for this property have not been defined');
      const v = pick(allowed, r.values[at.col]);
      if (v === undefined || v === null) throw new Error(`Only ${allowed.length} allowed values for property ‘${c.property.toUpperCase()}’`);
      runEdit((t) => ({ text: setCell(t, r.line, c.property, v, { column: tagsColumn() }) }));
      again();
    };
    /** The columns changed: the format is kept where it came from, and the widths follow the columns. */
    const reformat = (cols) => {
      const wide = new Map(model.cols.map((c, j) => [c.property, widths[j]]));
      const { scope } = model;
      runEdit((t) => { const text = storeFormat(t, scope, cols); if (scope === null) line += text.split('\n').length - t.split('\n').length; return { text }; }); // a #+COLUMNS: line may have come in at the top
      model = table();
      itemCol = itemOf(); widths = widthsNow().map((w, j) => wide.get(model.cols[j].property) ?? w);
      again();
    };
    const moveCol = (dir) => { const cols = moveColumn(model.cols, at.col, dir); if (!cols) throw new Error(`Cannot shift this column further to the ${dir > 0 ? 'right' : 'left'}`); at.col += dir; reformat(cols); };
    const editAllowed = async () => {
      const r = model.rows[at.row]; const p = model.cols[at.col].property;
      if (['ITEM', 'TODO', 'PRIORITY', 'TAGS'].includes(p.toUpperCase()) || !editable(p)) throw new Error(`The values of ${p} are not a list to edit`);
      const typed = await askInSheet('Allowed values', [['Values', allowedValues(currentBuffer().text, r.line, p).join(' ')]], 'Separated by spaces.');
      if (typed) { runEdit((t) => ({ text: setAllowed(t, r.line, p, typed[0].trim(), model.rows[0].line) })); again(); }
    };
    const insertCol = async () => {
      const got = await askInSheet('Insert column', [['Property', ''], ['Title', ''], ['Width', ''], ['Summary', '']], 'Goes to the left of the marked one. Only the property is needed; a summary is as in {:}.');
      if (!got || got[0].trim() === '') return;
      const [property, title, width, summary] = got.map((x) => x.trim().replace(/^\{|\}$/g, ''));
      if (!/^[A-Za-z0-9_-]+$/.test(property) || (width !== '' && !/^\d+$/.test(width))) throw new Error('A property is one word, a width a number');
      const k = summary.indexOf(';');
      reformat([...model.cols.slice(0, at.col), { property, title: title || property, width: width === '' ? null : Number(width), summary: summary === '' ? null : k < 0 ? summary : summary.slice(0, k), fmt: k < 0 ? null : summary.slice(k + 1) }, ...model.cols.slice(at.col)]);
    };
    const deleteCol = async () => {
      if (model.cols.length < 2) throw new Error('The last column stays');
      if (await ask('Delete column', `Remove the column ${model.cols[at.col].title}? The values stay in the file.`, [{ label: 'No', value: false }, { label: 'Yes', value: true, primary: true }])) reformat(model.cols.filter((_, j) => j !== at.col));
    };
    const doing = async (fn) => { message(''); try { await fn(); } catch (e) { failure(e); beep(); } };
    const columnSheet = async () => {
      const last = model.cols.length - 1;
      const what = await choose(`Column ${model.cols[at.col].title}`, [
        { label: 'Allowed values', meta: 'a', value: editAllowed }, { label: 'Move left', meta: 'M-left', value: () => moveCol(-1), disabled: at.col === 0 }, { label: 'Move right', meta: 'M-right', value: () => moveCol(1), disabled: at.col === last },
        { label: 'Insert column', meta: 'M-S-right', value: insertCol }, { label: 'Delete column', meta: 'M-S-left', value: deleteCol, disabled: last === 0 }]);
      if (what) await doing(what);
    };
    let waiting = false; // C-c was pressed: C-t after it changes the TODO state
    const step = (r, c) => { at.row = Math.max(0, Math.min(model.rows.length - 1, at.row + r)); at.col = Math.max(0, Math.min(model.cols.length - 1, at.col + c)); mark(); cells[at.row][at.col].scrollIntoView({ block: 'nearest', inline: 'nearest' }); };
    const KEYS = {
      n: () => setValue((l, v) => stepValue(l, v, 1)), 'S-<right>': () => setValue((l, v) => stepValue(l, v, 1)), p: () => setValue((l, v) => stepValue(l, v, -1)), 'S-<left>': () => setValue((l, v) => stepValue(l, v, -1)),
      e: () => edit(at.row, at.col), v: sayValue, a: editAllowed, '>': () => resize(1), '<': () => resize(-1), 'M-<left>': () => moveCol(-1), 'M-<right>': () => moveCol(1), 'M-S-<right>': insertCol, 'M-S-<left>': deleteCol,
      g: again, r: again, q: () => close(), o: () => { deepest = 1; again(); }, c: () => { deepest = Infinity; again(); },
      '<left>': () => step(0, -1), 'C-b': () => step(0, -1), '<right>': () => step(0, 1), 'C-f': () => step(0, 1), '<up>': () => step(-1, 0), 'C-p': () => step(-1, 0), '<down>': () => step(1, 0), 'C-n': () => step(1, 0),
    };
    const onKeys = (e) => {
      if (!sheet.isConnected) { document.removeEventListener('keydown', onKeys, true); return; }
      if ($('layer').lastElementChild !== sheet || MODIFIER_KEYS.includes(e.key) || ['Escape', 'Tab'].includes(e.key) || (e.key === 'Enter' && e.target.closest?.('button'))) return;
      const chord = chordOf({ key: e.key, ctrl: e.ctrlKey, meta: e.altKey || e.metaKey, shift: e.shiftKey }) ?? e.key;
      const take = () => { e.preventDefault(); e.stopPropagation(); };
      if (waiting) { waiting = false; take(); if (chord === 'C-t') doing(async () => { await withFocus({ line: model.rows[at.row].line, col: 0 }, () => invoke('todo')); again(); }); else if (chord === 'C-c') close(); else message(`C-c ${chord} is undefined`, true); return; }
      if (chord === 'C-c') { waiting = true; take(); message('C-c-'); return; }
      if (/^\d$/.test(chord)) { take(); doing(() => setValue((l) => (chord === '0' ? l.at(-1) : l[Number(chord) - 1]))); return; }
      if (Object.hasOwn(KEYS, chord)) { take(); doing(KEYS[chord]); }
    };
    document.addEventListener('keydown', onKeys, true);
    let resize = () => {};
    const build = () => {
      cells = model.rows.map((r, i) => r.values.map((v, j) => h('td', { role: 'gridcell', class: r.summed[j] ? 'sum' : '', style: sized(j), title: v, tabindex: '0', onclick: () => { picked = null; at.row = i; at.col = j; mark(); }, onkeydown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); at.row = i; at.col = j; mark(); } } }, j === itemCol ? `${'\u2003'.repeat(r.level - 1)}${v}` : v)));
      const heads = model.cols.map((c, j) => h('th', { role: 'columnheader', scope: 'col', style: sized(j), tabindex: '0', onclick: () => { if (picked === j) { columnSheet(); return; } picked = j; at.col = j; mark(); }, onkeydown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.currentTarget.click(); } } }, c.title));
      const table = h('table', { class: 'cvt', role: 'grid', 'aria-label': 'Column view' }, h('thead', {}, h('tr', {}, ...heads)), h('tbody', {}, ...cells.map((rc) => h('tr', {}, ...rc))));
      resize = (d) => { widths[at.col] = Math.max(1, widths[at.col] + d); reformat(model.cols.map((c, j) => (j === at.col ? { ...c, width: widths[j] } : c))); }; // the width goes in the format line, as in Emacs
      put(sheet, h('h2', {}, 'Column view'), h('p', { class: 'cvhead' }, `${currentBuffer().name ?? 'Buffer'} · ${formatText(model.cols)}`), h('div', { class: 'cvwrap' }, table),
        h('p', { class: 'note' }, 'The first column stays at the left while the others scroll.'),
        h('div', { class: 'row' }, h('button', { onclick: () => edit(at.row, at.col) }, 'Edit'),
          h('button', { onclick: sayValue }, 'Value'),
          h('button', { onclick: () => resize(1) }, 'Widen'), h('button', { onclick: () => resize(-1) }, 'Narrow'), h('button', { onclick: () => close() }, 'Quit')));
      mark();
    };
    build();
  });
}

/** A sheet of items in two columns, each under a group name: [label, value, meta] rows. Resolves to the value tapped. */
function colSheet(title, columns, { head = null, note = null } = {}) {
  return panel((sheet, close) => {
    const col = (groups) => h('div', { class: 'col' }, ...groups.flatMap((g) => [g.group ? h('div', { class: 'group' }, g.group) : null,
      ...g.items.filter(Boolean).map(([l, v, m]) => h('button', { class: 'item', onclick: () => close(v) }, h('span', {}, l), m ? h('span', { class: 'meta' }, m) : null))]));
    put(sheet, h('h2', {}, title), head, h('div', { class: 'cols2' }, ...columns.map(col)), note ? h('p', { class: 'note' }, note) : null);
  });
}

/** The Document view's way of C-c . on a timestamp: the date sheet starts from its date, a repeater stays, and the stamp is replaced. */
async function changeStampAt(line, col) {
  const t = currentBuffer().text;
  const start = lineOffset(t, line) + col;
  const old = stampAt(t, start + 1);
  if (!old) return;
  let stamp = await askStamp('', old.active, true, new Date(Date.UTC(old.y, old.m - 1, old.d)), '', 'Change timestamp', null, false, true);
  if (stamp === null) return;
  if (old.repeater) stamp = `${stamp.slice(0, -1)}${old.repeater}${stamp.slice(-1)}`;
  runEdit((x) => ({ text: x.slice(0, old.start) + stamp + x.slice(old.end) }));
  message(`Timestamp ${stamp}`);
}

/** What C-c C-c does on a line of a source block, a call, a dynamic block, a table's formulas or a #+ setting, as a function; null for any other line. */
function lineAction(line) {
  const t = currentBuffer().text;
  const type = cur.a.nodes[line]?.type ?? '';
  const dyn = /^[ \t]*#\+begin:/im.test(t) && dynamicBlocks(t).some((x) => line >= x.line && line <= x.end);
  if (!dyn && type !== 'keyword' && !type.startsWith('block-')) return null;
  const row = t.split('\n')[line] ?? '';
  const at = (f) => () => { placeOffset(lineOffset(t, line)); return f(); };
  if (srcBlockAt(t, line) || srcCallAt(t, line)) return at(() => babelUI.ctrlCC());
  if (dyn) return at(() => withFocus({ line, col: 0 }, () => updateDynamicBlock(false)));
  if (/^[ \t]*#\+TBLFM:/i.test(row)) return tblcmd.formulaLines(t, line) ? at(() => recalculateAt(line, 0, 'whole')) : null;
  return /^[ \t]*#\+(?!results)[^\s:]+:/i.test(row) && type === 'keyword' ? at(() => refreshSetup()) : null;
}

/** The lines that do something besides hold text, in the Document view: a source block, a #+CALL, #+RESULTS, a dynamic block and #+TBLFM. Offers what C-c C-c and its relatives do at that line; resolves to 'edit' when the line should open the entry editor. */
async function lineSheet(line) {
  const t = currentBuffer().text;
  const text = t.split('\n')[line] ?? '';
  const blk = srcBlockAt(t, line);
  const dyn = dynamicBlocks(t).find((x) => line >= x.line && line <= x.end);
  const edit = { label: 'Edit entry', value: 'edit' };
  let title; let items;
  if (blk) { title = `Source block${blk.lang ? ` · ${blk.lang}` : ''}`; items = LINE_PADS.block; }
  else if (srcCallAt(t, line)) { title = 'Call'; items = LINE_PADS.call; }
  else if (/^[ \t]*CLOCK:/.test(text) && updateClockLine(t, line)) { title = 'Clock line'; items = LINE_PADS.clock; }
  else if (/^[ \t]*#\+results(?:\[[0-9a-f]+\])?:/i.test(text)) { title = 'Results'; items = LINE_PADS.results; }
  else if (dyn) { title = `Dynamic block · ${dyn.name ?? ''}`.replace(/ · $/, ''); items = LINE_PADS.dynamic; }
  else if (/^[ \t]*#\+TBLFM:/i.test(text) && tblcmd.formulaLines(t, line)) { title = 'Table formulas'; items = LINE_PADS.formulas; }
  else {
    // a timestamp or a footnote in the text: change the date, or go to the other end of the footnote
    const at = lineOffset(t, line);
    const stamps = [...text.matchAll(/[<[]\d{4}-\d\d-\d\d[^>\]]*[>\]]/g)].filter((m) => stampAt(t, at + m.index + 1));
    const notes = [...text.matchAll(/\[fn:[^\]\s]*\]/g)];
    if (!stamps.length && !notes.length) return 'edit';
    title = stamps.length ? 'Timestamp' : 'Footnote';
    items = [...stamps.map((m) => ({ label: `Change ${m[0]}`, value: `stamp:${m.index}` })), ...notes.map((m) => ({ label: `Go to ${/^\[fn:/.test(text) && m.index === 0 ? 'the reference of' : ''} ${m[0]}`.replace('  ', ' '), value: `note:${m.index}` })), edit];
  }
  const pick = await (Array.isArray(items[0]) ? padSheet(title, items) : choose(title, items));
  if (pick === undefined || pick === 'edit') return pick;
  if (pick === 'clock') { runEdit((x) => updateClockLine(x, line)); return pick; }
  if (pick.startsWith('stamp:')) { await changeStampAt(line, Number(pick.slice(6))); return pick; }
  if (pick.startsWith('note:')) { placeOffset(lineOffset(t, line)); await links.openAt(line, Number(pick.slice(5))); return pick; }
  placeOffset(lineOffset(t, line));
  if (pick === 'run' || pick === 'update' || pick === 'recalc') { await lineAction(line)?.(); return pick; }
  if (pick === 'code') babelUI.editSpecial();
  else if (pick === 'remove') babelUI.removeResult(false);
  return pick;
}

/** A tap on a line of the Document view that has no action of its own: the entry it is in opens for editing with the cursor on that line, or the file header for a line before the first heading. */
async function editLineAt(line) {
  const b = currentBuffer();
  const special = await lineSheet(line);
  if (special !== 'edit') return;
  const a = analyze(b.text);
  const hd = a.heads.filter((x) => x.line <= line).pop();
  if (!hd) {
    const header = await askBody(b.name ?? 'File', headerOf(b.text), b.text, { label: 'File header', caret: line });
    if (header !== undefined) runEdit((t) => setHeader(t, header));
    return;
  }
  const body = await askBody(hd.title || '(empty heading)', bodyOf(b.text, hd.line, true), b.text, { caret: line - hd.line - 1 });
  if (body !== undefined) runEdit((t) => withNotes(setBody(t, hd.line, body, true), hd.line));
}

async function headingActions(line) {
  const b = currentBuffer();
  const hd = cur.a.heads.find((x) => x.line === line);
  let next = null;
  try { next = cycleTodo(b.text, line).state; } catch { /* the heading is gone */ }
  const own = b.text.split('\n')[line + 1] ?? '';
  const planned = (k) => new RegExp(`${k}:\\s*([<[][^>\\]]*[>\\]])`).exec(/^\s*(?:CLOSED|DEADLINE|SCHEDULED):/.test(own) ? own : '')?.[1] ?? null;
  const effort = propertiesOf(b.text, line).find(([n]) => n === 'Effort')?.[1] || null;
  // What is set shows as a chip with its value; what is not set is under Add.
  const heads = cur.a.heads.filter((x) => x.line >= hd.line && x.line < hd.end).length;
  const subtreeSize = `${heads} ${heads === 1 ? 'heading' : 'headings'}`;
  const kill = killRing.get();
  const killed = kill ? kill.split('\n').filter((l) => /^\*+ /.test(l)) : [];
  const pending = killed.length ? `${killed[0].replace(/^\*+ /, '').slice(0, 24)}${killed.length > 1 ? ` and ${killed.length - 1} more` : ''}` : null;
  const attachCount = (n => (n === undefined ? null : `${n} ${n === 1 ? 'file' : 'files'}`))(attach.countOf(line));
  const fields = [
    { value: 'todo', label: 'State', now: hd.todo, set: 'TODO state', meta: `${hd.todo ?? 'none'} to ${next ?? 'none'}` },
    { value: 'priority', label: 'Priority', now: hd.priority ? `[#${hd.priority}]` : null, set: 'Priority' },
    { value: 'schedule', label: 'Scheduled', now: planned('SCHEDULED'), set: 'Scheduled' },
    { value: 'deadline', label: 'Deadline', now: planned('DEADLINE'), set: 'Deadline' },
    { value: 'tags', label: 'Tags', now: hd.tags.length ? `:${hd.tags.join(':')}:` : null, set: 'Tags' },
    { value: 'effort', label: 'Effort', now: effort, set: 'Effort' },
  ];
  let chosen = null; // a chip: it is above the buttons and closes the sheet with its own value
  const chip = (value, attrs, ...kids) => h('button', { ...attrs, onclick: (e) => { chosen = value; e.currentTarget.closest('.sheet').closeSheet(); } }, ...kids);
  const picked = await padSheet(hd.title || '(empty heading)', HEADING_PAD, {
    note: `${subtreeSize}${pending ? ` · Paste adds ${pending}` : ''}`,
    able: (k) => k.value !== 'paste-after' || pending !== null,
    head: h('div', { class: 'chips set' }, [
      ...fields.filter((f) => f.now).map((f) => chip(f.value, { class: f.value === 'schedule' || f.value === 'deadline' ? 'chip date' : 'chip' }, h('small', {}, f.label), h('span', {}, f.now))),
      hd.tags.includes('ATTACH') ? chip('attach-folder', { class: 'chip' }, h('small', {}, 'Attach'), attachCount ?? 'files') : null,
      chip('add', { class: 'chip add' }, '+ Add'),
    ]),
  });
  const what = chosen ?? picked;
  if (what === 'add') {
    const unset = fields.filter((f) => !f.now).map((f) => [f.set, f.value]);
    const more = await colSheet('Add', [[{ items: [...unset, ['Note', 'note']] }], [{ items: [['Property', 'property'], ['Delete property', 'delete-property'], ['Timestamp', 'timestamp']] }]]);
    if (more === undefined) return;
    return headingDo(more, hd, line, next);
  }
  return headingDo(what, hd, line, next);
}

async function headingDo(what, hd, line, next) {
  const b = currentBuffer();
  const run = {
    promote: () => (t, l) => changeLevel(t, l, -1, false), demote: () => (t, l) => changeLevel(t, l, 1, false),
    'promote-subtree': () => (t, l) => changeLevel(t, l, -1, true), 'demote-subtree': () => (t, l) => changeLevel(t, l, 1, true),
    'move-up': () => (t, l) => moveSubtree(t, l, -1), 'move-down': () => (t, l) => moveSubtree(t, l, 1),
  };
  if (what === undefined) return;
  if (what === 'todo') await withFocus({ line }, () => todoStep(1));
  else if (run[what]) runEdit((t) => run[what]()(t, line));
  else if (what === 'tags') await setTagsDialog(line);
  else if (what === 'priority') await priorityDialog(line);
  else if (what === 'property') await setPropertyDialog(line);
  else if (what === 'effort') await setEffort(hd);
  else if (what === 'schedule') await planHere('SCHEDULED', 'SCHEDULED', 'Scheduled to', hd);
  else if (what === 'deadline') await planHere('DEADLINE', 'DEADLINE', 'Deadline on', hd);
  else if (what === 'clock-in') await clockInHere(hd);
  else if (what === 'clock-out') await clockOutNow();
  else if (what === 'clock-cancel') clockCancel();
  else if (what === 'note') await withFocus({ line }, () => COMMANDS['add-note']());
  else if (what === 'attach-file') await withFocus({ line }, () => COMMANDS['attach-file']());
  else if (what === 'attach-folder') await withFocus({ line }, () => COMMANDS['attach-folder']());
  else if (what === 'attach-menu') await withFocus({ line }, () => COMMANDS.attach());
  else if (what === 'delete-property') await deletePropertyDialog(line);
  else if (what === 'refile-copy') await refileHere(true, hd);
  else if (what === 'archive-sibling') archiveSibling(hd);
  else if (what === 'archive-tag') archiveTag(hd);
  else if (what === 'heading-text') await withFocus({ line }, () => listEdit((t, l, c) => lists.toggleHeading(t, l, c)));
  else if (what === 'insert-todo') {
    const title = await askTitle('New TODO heading', '');
    if (title !== undefined) runEdit((t) => { const r = withNotes(insertHeadingAfter(t, line, `${newTodoKeyword(t, line)} ${title}`)); return { ...r, text: updateAncestors(r.text, r.line) }; }); // the parent's cookie counts the new task (conformance 0.1.204)
  }
  else if (what === 'timestamp') await addTimestampBody(hd);
  else if (what === 'cut-subtree') subtreeKill(true, line);
  else if (what === 'copy-subtree') subtreeKill(false, line);
  else if (what === 'paste-after') subtreePasteAfter(line);
  else if (what === 'refile') await refileHere(false, hd);
  else if (what === 'archive') await archiveHere(hd);
  else if (what === 'body') {
    const body = await askBody(hd.title || '(empty heading)', bodyOf(b.text, line, true), b.text);
    if (body !== undefined) runEdit((t) => withNotes(setBody(t, line, body, true), line));
  } else if (what === 'edit') {
    const title = await askTitle('Edit heading title', hd.title);
    if (title !== undefined) runEdit((t) => withNotes(setTitle(t, line, title, tagsColumn())));
  } else if (what === 'insert') {
    const title = await askTitle('New heading', '');
    if (title !== undefined) runEdit((t) => withNotes(insertHeadingAfter(t, line, title)));
  }
}

// Swiping a heading from right to left cycles it, like TAB.
let swipe = null;
// The Back button: a tap goes back; a long press says where it would go.
{
  const back = $('back');
  const note = $('backnote');
  let timer = null;
  let held = false;
  let hide = null;
  back.addEventListener('mousedown', (e) => e.preventDefault()); // an open keyboard and the cursor stay as they are
  back.addEventListener('contextmenu', (e) => e.preventDefault());
  back.addEventListener('pointerdown', () => {
    held = false;
    timer = setTimeout(() => {
      held = true;
      const e = places.peek(placeValid);
      if (!e) return;
      note.textContent = backLabel(e);
      note.hidden = false;
      clearTimeout(hide);
      hide = setTimeout(() => { note.hidden = true; }, 2500);
    }, 500);
  });
  for (const type of ['pointerup', 'pointercancel', 'pointerleave']) back.addEventListener(type, () => clearTimeout(timer));
  back.addEventListener('click', () => { if (held) { held = false; return; } note.hidden = true; goBack(); });
}

$('outline').addEventListener('pointerdown', (e) => {
  const row = e.target.closest('.ol-head');
  swipe = row ? { line: Number(row.dataset.line), x: e.clientX, y: e.clientY } : null;
});
$('outline').addEventListener('pointerup', (e) => {
  const s = swipe;
  swipe = null;
  if (s && e.clientX - s.x < -60 && Math.abs(e.clientY - s.y) < 40) cycleHeading(s.line);
});
$('outline').addEventListener('pointercancel', () => { swipe = null; });

/** The pictures that come with the sample documents (examples/diagrams/), for a sample opened in a new tab. */
const sampleImage = async (n) => {
  if (!/^local:diagrams\/[\w.-]+$/.test(n)) return null;
  const r = await fetch(`examples/${n.slice('local:'.length)}`);
  return r.ok ? r.blob() : null;
};
const images = createImages({ readBytes: async (n) => (await app.storage.readBytes(n)) ?? (await sampleImage(n)), changed: () => render(), report: (t) => message(t) });
let textLines = { text: null, lines: [] };
/** What a tap on a list item of the Document view opens (its checkbox toggles from the box itself). */
async function itemSheet(line) {
  const b = currentBuffer();
  const m = /^(\s*(?:[-+*]|\d+[.)])\s+(?:\[[ X-]\]\s+)?)(.*)$/.exec(b.text.split('\n')[line] ?? '');
  if (!m) return;
  const cookie = /\[(?:\d*\/\d*|\d*%)\]/.exec(b.text.split('\n')[line]);
  const what = await padSheet(m[2].slice(0, 40) || '(empty item)', itemPad(cookie !== null));
  if (what === undefined) return;
  const direct = { up: (t) => moveItem(t, line, -1), down: (t) => moveItem(t, line, 1), out: (t) => indentItem(t, line, -1, false), in: (t) => indentItem(t, line, 1, false), 'out-all': (t) => indentItem(t, line, -1, true), 'in-all': (t) => indentItem(t, line, 1, true),
    box: (t) => lists.boxCommand(t, line, 0, { list: 4 }), cookie: (t) => updateCookieAt(t, line, cookie.index + 1) };
  if (direct[what]) { try { runEdit(direct[what]); } catch (e) { failure(e); } return; }
  if (what === 'edit') {
    // The item's own lines (its text and what continues it, not its sublist) in one box, like Edit entry; the continuation lines show without their indentation
    const it = cur.a.items.find((x) => x.line === line);
    const lines = b.text.split('\n');
    const stop = it ? Math.max(line + 1, it.bodyEnd) : line + 1;
    const own = lines.slice(line, stop);
    const pad = ' '.repeat(m[1].length);
    const shown = [m[2], ...own.slice(1).map((l) => (l.startsWith(pad) ? l.slice(pad.length) : l.trimStart()))].join('\n');
    const v = await askBody(m[2].slice(0, 40) || '(empty item)', shown, b.text, { label: 'Edit item' });
    if (v !== undefined) runEdit((t) => {
      const ls = t.split('\n');
      const [first, ...rest] = v.split('\n');
      ls.splice(line, stop - line, m[1] + first, ...rest.map((l) => (l === '' ? l : pad + l)));
      return { text: ls.join('\n'), line };
    });
    return;
  }
  await withFocus({ line }, async () => {
    if (what === 'new') listEdit((t, l, c) => lists.insertItem(t, l, c, {}));
    else if (what === 'new-box') COMMANDS['insert-todo-item']();
    else if (what === 'heading') listEdit((t, l, c) => lists.toggleHeading(t, l, c));
    else if (what === 'bullet') COMMANDS['ctrl-c-minus']();
    else if (what === 'sort') await sortHere();
    else if (what === 'repair') COMMANDS['list-repair']();
  });
}

/** The heading a command from the Commands list acts on in the Document view, chosen from the outline. */
async function pickHeading() {
  return choose('Which heading?', cur.a.heads.map((x) => ({ label: `${'*'.repeat(x.level)} ${x.title || '(empty heading)'}`, value: x.line })));
}
const HEADING_NAMES = ['org-shiftcontrolright', 'org-shiftcontrolleft', 'org-inc-effort', 'org-agenda-set-restriction-lock', 'org-cycle', 'org-todo', 'org-shiftright', 'org-shiftleft', 'org-schedule', 'org-deadline', 'org-priority', 'org-priority-up', 'org-priority-down', 'org-set-tags-command', 'org-set-property', 'org-metaleft', 'org-metaright',
  'org-shiftmetaleft', 'org-shiftmetaright', 'org-metaup', 'org-metadown', 'org-insert-heading-respect-content', 'org-insert-todo-heading-respect-content', 'org-mark-subtree', 'org-clone-subtree-with-time-shift', 'org-cut-subtree', 'org-copy-subtree', 'org-narrow-to-subtree', 'org-paste-subtree', 'org-set-effort', 'org-archive-subtree', 'org-clock-in', 'org-encrypt-entry', 'org-decrypt-entry',
  'org-toggle-ordered-property', 'org-set-property-and-value', 'outline-promote', 'outline-demote',
  'org-timer-set-timer', 'org-toggle-comment', 'org-reset-checkbox-state-subtree', 'org-insert-property-drawer', 'org-force-cycle-archived',
  'org-add-note', 'org-delete-property', 'org-archive-to-archive-sibling', 'org-toggle-archive-tag', 'org-refile-copy',
  'org-attach', 'org-attach-attach', 'org-attach-new', 'org-attach-url', 'org-attach-open', 'org-attach-buffer', 'org-attach-reveal-in-emacs', 'org-attach-delete-one', 'org-attach-delete-all', 'org-attach-set-directory', 'org-attach-unset-directory', 'org-attach-sync'];
const ITEM_NAMES = ['org-toggle-checkbox', 'org-ctrl-c-minus', 'org-ctrl-c-star', 'org-sort', 'org-list-repair', 'org-insert-todo-heading'];
const byName = (names) => new Set(PALETTE.filter((e) => names.includes(e.name)).map((e) => e.command));
const HEADING_COMMANDS = byName(HEADING_NAMES);
/** These use the heading that is current in god-mode when there is one; without it they do what they did (a buffer-wide command does not ask which heading). */
const HEADING_IF_CURRENT = byName(['org-update-statistics-cookies', 'org-columns', 'org-columns-file', 'org-export-dispatch', 'org-capture', 'org-clock-report', 'org-dynamic-block-insert-dblock', 'org-cut-special', 'org-copy-special']);
/** These work on the line that is current in god-mode (a dynamic block is a line of text, not a heading). */
const ROW_IF_CURRENT = byName(['org-dblock-update', 'org-update-all-dblocks']);
const ITEM_COMMANDS = byName(ITEM_NAMES);
/** The list item a command from the Commands list acts on in the Document view, chosen from the outline. */
async function pickItem() {
  const lines = currentBuffer().text.split('\n');
  return choose('Which item?', cur.a.items.map((x) => ({ label: (lines[x.line] ?? '').trim().slice(0, 40), value: x.line })));
}

const outlineOn = {
  item: itemSheet,
  link: (line, col) => links.openAt(line, col),
  image: (line, o) => {
    const b = currentBuffer();
    if (!b || !imagesOn(b)) return null;
    const t = imageTarget(o, { linked: imageShow.get(b.id)?.linked === true, remote: remoteImages() });
    if (!t) return null;
    if (textLines.text !== b.text) textLines = { text: b.text, lines: b.text.split('\n') };
    const width = drawWidth(parseActualWidth(setting('org-image-actual-width')), attrWidth(textLines.lines, line));
    if (t.url) return { src: t.url, width, alt: t.url };
    if (t.attachment) {
      const full = attach.nameFor(line, t.attachment);
      const got = full ? images.get(full) : null;
      return got?.state === 'ready' ? { src: got.url, width, alt: t.attachment } : null;
    }
    const st = images.get(imageName(t.file, b.name));
    return st.state === 'ready' ? { src: st.url, width, alt: t.file } : null;
  },
  cycle: (line) => cycleHeading(line, cur.a.heads.find((x) => x.line === line)?.tags.includes('ARCHIVE')), // the arrow of an archived heading opens it; TAB leaves it closed
  todo: (line) => withFocus({ line }, () => todoStep(1)),
  checkbox: (line) => runEdit((t) => (lists.inRadioList(t, line) ? lists.toggleRadio(t, line, 0) : toggleCheckbox(t, line))),
  actions: headingActions,
  edit: editLineAt,
  expand: (line, j) => withFocus({ line, col: table.cellCol(currentBuffer().text, line, j) }, () => shrinkColumn()),
  cell: cellSheet,
  drag: true,
};

/** A heading let go at a place of the Document view: moved there, with its subtree or alone, at the level the line showed. */
function dropHeadingAt({ line, at, level, subtree }) {
  const r = runEdit((t) => { const d = dropHeading(t, line, at, level, { subtree, column: tagsColumn() }); return d.text === t ? null : d; });
  if (!r) return;
  message(subtree ? 'Moved with its subtree' : 'Moved the heading alone');
  setTimeout(() => $('outline').querySelector(`.ol-head[data-line="${r.line}"]`)?.classList.add('flash'), 0);
}
const headingDrag = createOutlineDrag({ root: $('outline'), heads: () => cur?.a.heads ?? [], endAt: () => { const b = currentBuffer(); return narrowRange(b.id, cur.a)?.to ?? splitLines(b.text).length; }, drop: dropHeadingAt });

// ---- The command palette --------------------------------------------------------------------------------

/** A command named in the minibuffer, with completion, as M-x asks; undefined when cancelled. */
async function pickCommand(prompt) {
  const name = await askText({ prompt: `${prompt}:`, title: prompt, historyKey: 'M-x', require: true, wordComplete: true, showAll: true,
    complete: (t) => (t.trim() === '' ? [] : PALETTE.filter((e) => matchWords(t, e.label, e.name)).map((e) => ({ label: e.label, value: e.name, hint: `${e.name}  ${e.key}`.trim() }))) });
  if (name === undefined || name.trim() === '') return undefined;
  const entry = PALETTE.find((e) => e.name === name);
  if (!entry) { message('[No match]', true); beep(); }
  return entry;
}

// ---- Describe a variable, a key, or find one (C-h v, C-h k, C-h a) ----------------------------------------------------

/** The variables the manual describes, sorted, each with the words of its entry so a search can match what it does. */
const variableList = () => {
  const m = MANUALS.find((x) => x.file === 'variables');
  const nodes = new Map(m.nodes.map((n) => [n.name, n]));
  const words = (n) => (n?.blocks ?? []).flatMap((b) => (b.segs ?? []).map((g) => g.text ?? '')).join(' ');
  return m.index.filter((i) => i.kind === 'vindex').map((i) => ({ name: i.term, desc: words(nodes.get(i.node)) })).sort((a, b) => (a.name < b.name ? -1 : 1));
};

/** What a variable holds now, as the *Help* tab says it: the value, and who set it. */
function variableNote(name) {
  const own = settingsNow()[name];
  const value = own === undefined || own === '' ? 'default' : own;
  const by = fromInit(name) ? 'the init file' : own === undefined || own === '' ? 'nothing' : 'Settings';
  return [`Value: ${value}`, `Set by: ${by}`];
}

async function describeVariable() {
  const list = variableList();
  const names = list.map((v) => v.name);
  const name = await askText({ prompt: 'Describe variable:', title: 'Describe variable', help: 'Type part of a name, or words of what it does.', historyKey: 'C-h v', require: true, showAll: true,
    complete: (t) => list.filter((v) => matchWords(t, v.name, v.desc)).map((v) => ({ label: v.name, value: v.name, hint: variableNote(v.name)[0].slice(7) })) });
  if (name === undefined || name.trim() === '') return;
  if (!names.includes(name)) { message(`${name} is not a variable here`, true); beep(); return; }
  info.open({ help: name, note: variableNote(name) });
}

/** Describes what a key sequence runs: the entry of its command. `seq` is chords such as ['C-c', 'C-s']. */
/** A typed key in Emacs notation: c- and m- are C- and M- (s- stays Super). */
const upperModifiers = (k) => k.replace(/^((?:[cm]-)+)/, (m) => m.toUpperCase());

function describeChords(seq) {
  const shown = seq.join(' ');
  const r = createKeymap(TEXT_KEYS);
  let res = { kind: 'none' };
  for (const c of seq) res = r.press(c);
  if (res.kind === 'run') {
    const name = emacsName(res.command);
    if (!name) { message(`${shown} runs ${res.command}`); return; }
    info.open({ help: name, note: [`${shown} runs the command ${name}`] });
  } else if (res.kind === 'prefix') message(`${shown} is a prefix key`);
  else message(`${shown} is undefined`, true);
}

/** The name of a day button: the number first, so voice control can say "11", then the month and year (11 December 2026). */
const dayName = (y, m, d) => `${d} ${MONTH_NAMES[m - 1]} ${y}`;

/** The Describe key prompt that is open in the Emacs view, so the god-mode pad types into it instead of pressing keys in the editor. */
let describing = null;
/** A key typed into a Describe key field in Emacs notation (Ctrl and c give C-c), the same in both views. */
const appendKey = (input, text) => { input.value += `${input.value && !input.value.endsWith(' ') ? ' ' : ''}${text} `; input.focus(); };

/** Waits for a key: a chord is described as soon as it is complete. Modified and special keys count at once; plain letters go into the field, so a key can also be typed in Emacs notation (C-c C-s) and described with RET. */
function describeKey() {
  return new Promise((resolve) => {
    const km = createKeymap(TEXT_KEYS);
    const pending = [];
    let input; let setPrompt; let finish;
    const done = (seq) => { finish(); resolve(); if (seq) describeChords(seq); };
    const onKey = (e) => {
      if (e.key === 'Escape' || (e.ctrlKey && e.key === 'g')) { e.preventDefault(); e.stopPropagation(); done(null); return true; }
      const typed = input.value.trim();
      if (e.key === 'Enter' && typed !== '') { e.preventDefault(); done(typed.split(/\s+/).map(upperModifiers)); return true; }
      const chord = chordOf({ key: e.key, ctrl: e.ctrlKey, meta: e.altKey || e.metaKey, shift: e.shiftKey });
      const plain = !chord || (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey);
      if (plain || ['Shift', 'Control', 'Alt', 'Meta'].includes(e.key)) return false;
      e.preventDefault(); e.stopPropagation();
      const r = km.press(chord);
      if (r.kind === 'prefix') { setPrompt(`Describe key: ${r.echo}`); pending.push(chord); return true; }
      done([...pending.splice(0), chord]);
      return true;
    };
    if (viewMode() === 'text') {
      const mb = mini.open({ prompt: 'Describe key:', buttons: [{ label: '✕', aria: 'Cancel', onclick: () => done(null) }], onKey });
      input = mb.input; setPrompt = (t) => mb.setPrompt(t);
      finish = () => { describing = null; mb.close(); };
      // The god-mode pad's keys type their names in Emacs notation.
      describing = { type: (text) => appendKey(input, text) };
      return;
    }
    panel((sheet, close) => {
      input = h('input', { autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', 'aria-label': 'Describe key' });
      const prompt = h('p', {}, 'Press a key, or type it (C-c C-s) and tap Describe.');
      setPrompt = (t) => { prompt.textContent = t; };
      finish = () => close(undefined);
      input.addEventListener('keydown', onKey);
      // Meta, Ctrl and Shift wait for the next letter and write it in Emacs notation (Ctrl, then c, types C-c); Tab types TAB.
      const held = { 'C-': false, 'M-': false, 'S-': false };
      const holds = ['Meta', 'Ctrl', 'Shift'].map((label, i) => { const k = ['M-', 'C-', 'S-'][i]; const b = h('button', { type: 'button', 'aria-pressed': 'false', onpointerdown: (e) => e.preventDefault(), onmousedown: (e) => e.preventDefault(), onclick: () => { held[k] = !held[k]; b.setAttribute('aria-pressed', String(held[k])); b.classList.toggle('on', held[k]); } }, label); return b; });
      const typeKey = (name) => { const pre = ['C-', 'M-', 'S-'].filter((k) => held[k]).join(''); appendKey(input, `${pre}${name}`); for (const k of Object.keys(held)) held[k] = false; for (const b of holds) { b.setAttribute('aria-pressed', 'false'); b.classList.remove('on'); } };
      input.addEventListener('beforeinput', (e) => { if (e.inputType === 'insertText' && e.data?.length === 1 && Object.values(held).some(Boolean)) { e.preventDefault(); typeKey(e.data); } });
      const modRow = h('div', { class: 'row' }, ...holds, h('button', { type: 'button', onpointerdown: (e) => e.preventDefault(), onmousedown: (e) => e.preventDefault(), onclick: () => typeKey('TAB') }, 'Tab'));
      put(sheet, h('h2', {}, 'Describe key'), prompt, input, modRow,
        h('div', { class: 'row' }, h('button', { onclick: () => done(null) }, 'Cancel'), h('button', { class: 'primary', onclick: () => { const t = input.value.trim(); done(t ? t.split(/\s+/).map(upperModifiers) : null); } }, 'Describe')));
      input.focus();
    });
  });
}

/** C-h a: commands, keys and variables whose name or words match. */
async function aproposAll() {
  const keys = Object.entries(TEXT_KEYS).filter(([, c]) => emacsName(c)).map(([chord, c]) => ({ label: chord, value: `key:${chord}`, hint: emacsName(c), words: [chord, emacsName(c)] }));
  const variables = variableList().map((v) => ({ label: v.name, value: `var:${v.name}`, hint: 'variable', words: [v.name, v.desc] }));
  const commands = PALETTE.map((e) => ({ label: e.name, value: `cmd:${e.name}`, hint: e.label, words: [e.name, e.label] }));
  const all = [...commands, ...keys, ...variables];
  const pick = await askText({ prompt: 'Find:', title: 'Find commands, keys and variables', historyKey: 'C-h a', require: true, showAll: true,
    complete: (t) => (t.trim() === '' ? [] : all.filter((x) => matchWords(t, ...x.words)).map(({ label, value, hint }) => ({ label, value, hint }))) });
  if (pick === undefined || pick.trim() === '') return;
  const [kind, ...rest] = pick.split(':');
  const what = rest.join(':');
  if (kind === 'cmd') info.open({ help: what });
  else if (kind === 'var') info.open({ help: what, note: variableNote(what) });
  else if (kind === 'key') describeChords(what.split(' '));
  else { message('[No match]', true); beep(); }
}

async function commandPalette(held = holdGod()) {
  const text = viewMode() === 'text';
  const given = arg === null ? NO_ARG : givenArg;
  const kind = currentBuffer()?.kind;
  // in Info its own commands come first, as M-x offers them there
  const entries = [...(kind === 'info' || kind === 'help' ? INFO_COMMANDS.map(([name, label]) => ({ name, label, key: Object.keys(INFO_KEYS).find((k) => INFO_KEYS[k] === name) ?? '', info: kind })) : []), ...(text ? PALETTE : PALETTE.filter((e) => e.outline))];
  const found = (t) => entries.filter((e) => matchWords(t, e.label, e.name, e.label.replace(/ /g, '-'))); // SPC in M-x types the hyphen of a command name, so "open link" arrives as open-link
  let entry;
  if (promptsBelow()) {
    const name = await kmAnswer(() => mini.ask({ prompt: argLabel(given) ? `${argLabel(given)} M-x` : 'M-x', historyKey: 'M-x', require: true, wordComplete: true,
      complete: (t) => (t.trim() === '' ? [] : found(t).map((e) => ({ label: e.label, value: e.name, hint: `${e.name}  ${e.key}`.trim() }))) }));
    if (name === undefined) { argState = NO_ARG; return; }
    if (name.trim() === '') { argState = NO_ARG; message('‘’ is not a valid command name', true); beep(); return; }
    entry = entries.find((e) => e.name === name);
    if (!entry) { message('[No match]', true); beep(); return; }
    if (given !== NO_ARG) argState = given;
  } else {
    argState = given === NO_ARG ? argState : given;
    entry = await panel((sheet, close) => {
      sheet.classList.add('full', 'palette');
      const input = h('input', { placeholder: 'Search commands', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', 'aria-label': 'Search commands' });
      const list = h('div', { class: 'list' });
      let helping = false; // Help on: a tap shows the command's entry in Info instead of running it
      const fill = () => list.replaceChildren(...found(input.value).map((e) => h('button', { class: 'item', onclick: () => close(helping ? { help: e } : e) },
        h('span', {}, e.label), h('span', { class: 'meta' }, `${e.name}${e.key ? `  ${e.key}` : ''}`))));
      input.addEventListener('input', fill);
      fill();
      // The universal argument for the next command: C-u counts up (a fourth tap clears it) and the digits scroll beside it
      const said = h('p', { class: 'argsaid' }, '');
      const cu = h('button', { class: 'cu', onclick: () => { argState = pressU(argState, true); redraw(); } }, 'C-u');
      const digits = Object.fromEntries([...'0123456789-'].map((c) => [c, h('button', { class: 'dg', 'aria-label': c === '-' ? 'minus' : `digit ${c}`, onclick: () => { argState = pressDigit(argState, c, true); redraw(); } }, c)]));
      const redraw = () => {
        const n = argState.u;
        cu.classList.toggle('on', n > 0); cu.textContent = n > 1 ? `C-u ×${n}` : 'C-u';
        for (const [c, b] of Object.entries(digits)) b.classList.toggle('on', argState.digits !== '' && argState.digits.includes(c));
        said.textContent = argLabel(argState) ? `Next command runs with ${argLabel(argState)}.` : 'No prefix.';
      };
      redraw();
      const helpBtn = h('button', { class: 'helpbtn', onclick: () => { helping = !helping; helpBtn.classList.toggle('on', helping); said.textContent = helping ? 'Tap a command for its help.' : ''; if (!helping) redraw(); } }, 'Help');
      put(sheet, h('h2', {}, 'Commands'), said, input, list, h('div', { class: 'row prefix' }, helpBtn, cu, h('div', { class: 'digits' }, ...Object.values(digits))));
      const strip = sheet.querySelector('.digits');
      const fade = () => strip.classList.toggle('more', strip.scrollLeft + strip.clientWidth < strip.scrollWidth - 1);
      strip.addEventListener('scroll', fade); fade();
      input.focus();
    });
    if (!entry) { argState = NO_ARG; return; }
    if (entry.help) { argState = NO_ARG; await openInfo({ help: entry.help.name }); return; }
  }
  if (entry.info) { argState = NO_ARG; await info.run(entry.info, entry.name, given === NO_ARG ? 1 : Math.max(1, argValue(given)?.num ?? argValue(given)?.list ?? 1)); return; }
  godHeld = held;
  try { await runCommand(entry.command); } finally { godHeld = null; }
}

/** What god-mode has selected now; the row it had selected when the Menu opened belongs to the command picked from the Commands list. */
const holdGod = () => (viewMode() === 'outline' ? { head: godControl.head(), cell: outlineTarget.cell() } : null);
/** What god-mode had selected when the Commands list opened, while a command picked from it runs; null otherwise. */
let godHeld = null;
const godHead = () => (godHeld ? godHeld.head : godControl.head());

/** Runs a command by name; in the Document view a command that needs a heading or an item asks which. */
/** The commands that act on a table when the cursor, or the tinted cell of the Document view, is in one. */
const TABLE_AWARE = new Set(['cycle', 'cycle-global', 'move-up', 'move-down', 'shiftmetaup', 'shiftmetadown', 'promote', 'demote', 'promote-subtree', 'demote-subtree', 'toggle-checkbox',
  'ctrl-c-star', 'ctrl-c-minus', 'sort', 'cut-special', 'copy-special', 'paste-special', 'insert-heading-here']);

async function runCommand(command) {
  goal = null;
  if (command === 'toggle-checkbox' && viewMode() === 'outline' && godHead() !== null) { const line = godHead(); const act = godHeld?.cell || outlineTarget.cell() ? undefined : lineAction(line); if (act) { await act(); return; } if (act === null) { await withFocus({ line, col: 0 }, () => invoke(command)); return; } } // C-c C-c acts on the tinted row, as at the cursor of the Emacs view
  const tint = viewMode() === 'outline' ? (godHeld ? godHeld.cell : outlineTarget.cell()) : null;
  if (tint && (TABLE_AWARE.has(command) || command.startsWith('table-'))) {
    // god-mode on a cell of a table: the command acts on that cell, as at the cursor in the Emacs view, and the tint follows where it leaves the cursor
    const focus = { line: tint.line, col: table.cellCol(currentBuffer().text, tint.line, tint.j) };
    await withFocus(focus, () => invoke(command));
    if (focus.moved && !godHeld) outlineTarget.moveTo(focus.moved.line, focus.moved.col);
    return;
  }
  if (viewMode() === 'outline' && HEADING_COMMANDS.has(command)) {
    const line = godHead() !== null ? outlineTarget.headingAbove(godHead()) : await pickHeading();
    if (line === undefined) return;
    await withFocus({ line }, () => invoke(command));
    return;
  }
  if (viewMode() === 'outline' && HEADING_IF_CURRENT.has(command) && godHead() !== null) {
    await withFocus({ line: outlineTarget.headingAbove(godHead()) }, () => invoke(command));
    return;
  }
  if (viewMode() === 'outline' && ROW_IF_CURRENT.has(command) && godHead() !== null) {
    await withFocus({ line: godHead(), col: 0 }, () => invoke(command));
    return;
  }
  if (viewMode() === 'outline' && ITEM_COMMANDS.has(command)) {
    const line = godHead() !== null && $('outline').querySelector(`.ol-line[data-line="${godHead()}"]`) ? godHead() : await pickItem();
    if (line === undefined) return;
    await withFocus({ line }, () => invoke(command));
    return;
  }
  await invoke(command);
}

// The keys of the Emacs view: a key press becomes a chord, and a chord a command. A key held by god-mode
// (Meta, Ctrl, Shift) applies to the next key only.
const KEYS_LIVE = { ...TEXT_KEYS }; // the Text keys, plus the keys a macro is bound to (kmacro-bind-to-key)
const keymap = createKeymap(KEYS_LIVE, customAgendaKey);

// Movement keys. The cursor is moved in the text as shown, so folded text is skipped as Emacs skips it. Up and down keep a goal column
// while they follow each other, and move by screen line when lines wrap.
const VERTICAL = new Set(['next-line', 'previous-line', 'scroll-up', 'scroll-down']);
let goal = null;

/** Where the screen lines of the line [start, end) of the shown text begin. */
function rowStarts(start, end) {
  if (editor.wrap === 'off' || end - start < 2) return [start];
  const m = $('mirror');
  const css = getComputedStyle(editor);
  m.style.width = `${editor.clientWidth}px`;
  m.style.paddingLeft = css.paddingLeft;
  m.style.paddingRight = css.paddingRight;
  m.textContent = editor.value.slice(start, end);
  const lineHeight = parseFloat(getComputedStyle(m).lineHeight);
  if (m.scrollHeight - parseFloat(css.paddingTop) - parseFloat(css.paddingBottom) <= lineHeight * 1.5) return [start];
  const node = m.firstChild;
  const rows = [start];
  const range = document.createRange();
  let top = null;
  for (let i = 0; i < end - start; i++) {
    range.setStart(node, i);
    range.setEnd(node, i + 1);
    const rect = range.getClientRects()[0];
    if (!rect) continue;
    if (top !== null && rect.top > top + 1) rows.push(start + i);
    top = rect.top;
  }
  return rows;
}

/** The line of the screen that holds a position of the shown text: its start, the end of the whole line, and where the next line of the screen starts, or null when it is the last one. */
function screenLine(p = focusPoint()) {
  const v = editor.value; const from = startOfLine(v, p); const end = endOfLine(v, p);
  const starts = rowStarts(from, end);
  let i = starts.length - 1;
  while (starts[i] > p) i--;
  return { start: starts[i], next: starts[i + 1] ?? null, end };
}

/** The line of the screen `n` lines after (or before) the one that holds a position; `past` is set when the text ends sooner. */
function screenRow(p, n) {
  const v = editor.value;
  let l = screenLine(p);
  for (let i = 0; i < n; i++) { if (l.next !== null) l = screenLine(l.next); else if (l.end < v.length) l = screenLine(l.end + 1); else return { ...l, past: true }; }
  for (let i = 0; i > n && l.start > 0; i--) l = screenLine(l.start - 1);
  return l;
}

/** Scrolls the text so the position `p` of the shown text is on screen; when it was not, it is put in the middle, as Emacs recenters. */
/** How far below the top of the text area's content the line holding position `p` of the shown text starts, in pixels (the text area's top padding included). */
function caretTop(p) {
  const m = $('mirror');
  const css = getComputedStyle(editor);
  m.style.width = `${editor.clientWidth}px`;
  m.style.paddingLeft = css.paddingLeft;
  m.style.paddingRight = css.paddingRight;
  m.textContent = editor.value.slice(0, p);
  const mark = h('span', {}, '\u200b');
  m.append(mark);
  return mark.getBoundingClientRect().top - m.getBoundingClientRect().top;
}
function showCaret(p) {
  const top = caretTop(p);
  const lineHeight = parseFloat(getComputedStyle(editor).lineHeight);
  if (top < scroller.scrollTop || top + lineHeight > scroller.scrollTop + scroller.clientHeight) scroller.scrollTop = Math.max(0, top - scroller.clientHeight / 2);
}
function goTo(p) { editor.setSelectionRange(p, p); showCaret(p); renderModeLine(); }
const ERRORS = { 'end-of-buffer': 'End of buffer', 'beginning-of-buffer': 'Beginning of buffer' };
function moved(r) { goTo(r.pos); if (r.error) message(ERRORS[r.error], true); }
/** M-< (1) and M-> (-1): an end of the text, or with a number n the start of the line after the place n tenths of the way from that end. The mark stays where the cursor was, but not after a bare C-u (conformance 0.1.254 mc-*). */
function bufferEnd(dir) {
  const v = editor.value;
  const n = arg?.num;
  if (!arg?.list && !markOf().active) pushMark(cursorOffset());
  leaveHere();
  if (n === undefined) { goTo(dir > 0 ? 0 : v.length); return; }
  const far = Math.trunc((v.length * n) / 10);
  const at = Math.min(v.length, Math.max(0, dir > 0 ? far : v.length - far));
  const e = endOfLine(v, at);
  goTo(e >= v.length ? v.length : e + 1);
}
/** C-a and C-e. With org-special-ctrl-a/e they stop at the start of a heading's or item's text, or before the tags, and go to the edge of the line the second time (reversed: the other way round). */
let lastEdge = null; // { which, at }: where the last of these left the cursor
function lineEdge(which) {
  const v = editor.value; const here = focusPoint();
  const row = wordsOn() ? screenRow(here, (argN() ?? 1) - 1) : null;
  const p = row ? (row.past ? row.end : row.start) : lineAway();
  // with visual-line-mode the stops of org-special-ctrl-a/e are on the first and the last line of the screen of a heading or an item
  if (row && (which === 'a' ? row.start !== startOfLine(v, p) : row.next !== null)) { goTo(which === 'a' ? row.start : row.next - 1); return; }
  const edge = which === 'a' ? startOfLine(v, p) : endOfLine(v, p);
  const how = bufferMode() === 'org' ? specialEdges(setting('org-special-ctrl-a/e'))[which] : null;
  const inner = how ? innerEdge(v.slice(startOfLine(v, p), endOfLine(v, p)), which, [...cur.a.todo.open, ...cur.a.todo.done]) : null;
  if (row && which === 'a' && inner !== null && here > row.start && here <= row.start + inner) { goTo(row.start); return; }
  const again = lastEdge?.which === which && lastEdge.at === here;
  const to = inner === null ? edge : pickEdge(which, how, p, edge, startOfLine(v, p) + inner, again);
  const at = which === 'e' ? toShown(cur.proj, toFull(cur.proj, to)) : to; // before the ... of a folded heading (conformance 0.1.262 t01965)
  goTo(at);
  lastEdge = { which, at };
}
/** Where C-a and C-e start from: the cursor, or with a number n the line n - 1 lines further on (as the Emacs Lisp manual says of both), as far as the text goes. */
function lineAway() {
  const v = editor.value; let p = focusPoint();
  let n = (argN() ?? 1) - 1;
  for (; n > 0 && endOfLine(v, p) < v.length; n--) p = endOfLine(v, p) + 1;
  for (; n < 0 && startOfLine(v, p) > 0; n++) p = startOfLine(v, p) - 1;
  return p;
}
/** Repeats a move as often as the argument says (the other way when it is negative), up to an end of the buffer. */
function repeated(dir, step) {
  const n = (argN() ?? 1) * dir;
  let r = { pos: focusPoint(), error: null };
  for (let i = 0; i < Math.abs(n) && !r.error; i++) r = step(r.pos, Math.sign(n));
  moved(r);
}
const vertical = (dir) => repeated(dir, (p, d) => { const r = moveVertical(editor.value, p, d, goal, rowStarts); goal = r.goal; return r; });
const sideways = (dir) => repeated(dir, (p, d) => (d > 0 ? forwardChar : backwardChar)(editor.value, p));
/**
 * C-v and M-v: the text scrolls by a screen less two lines, or by as many lines as the argument says, and the cursor stays on its text; when that has left the
 * screen it goes to the start of the first line that shows, or the last one for M-v. At an end of the text there is nothing to scroll, and it says so (conformance 0.1.251 sc-*).
 */
function page(dir) {
  const lineHeight = parseFloat(getComputedStyle(editor).lineHeight);
  const pad = parseFloat(getComputedStyle(editor).paddingTop) || 0;
  const shown = Math.floor(scroller.clientHeight / lineHeight);
  const n = argN();
  const lines = (arg !== null && arg.num === -1 && arg.list === undefined && givenArg.digits === '-' ? -Math.max(1, shown - 2) : n ?? Math.max(1, shown - 2)) * dir; // a lone minus is a whole screen the other way
  if (lines === 0) return;
  const most = Math.max(0, scroller.scrollHeight - scroller.clientHeight);
  const from = scroller.scrollTop;
  const first = Math.round((from - pad) / lineHeight) + lines; // the line at the top, counted in screen lines
  const to = first <= 0 ? 0 : Math.min(most, pad + first * lineHeight);
  if (Math.abs(to - from) < 1) { message(ERRORS[lines > 0 ? 'end-of-buffer' : 'beginning-of-buffer'], true); return; }
  scroller.scrollTop = to;
  const y = caretTop(focusPoint()) - scroller.scrollTop;
  const last = scroller.clientHeight - lineHeight;
  if (y >= -1 && y <= last + 1) { renderModeLine(); return; }
  let q = focusPoint();
  for (let k = Math.ceil((y < 0 ? -1 - y : y - last - 1) / lineHeight); k > 0; k--) q = moveVertical(editor.value, q, y < 0 ? 1 : -1, 0, rowStarts).pos;
  goal = null;
  const top = scroller.scrollTop;
  goTo(q);
  scroller.scrollTop = top;
}

// ---- Keyboard macros: C-x ( records the keys, C-x ) ends, C-x e runs. A macro is the list of steps below, played back through the same key code.
// A step is { k: 'chords', chords } (a key sequence that ran a command), { k: 'nav', chord } (an arrow key), { k: 'ins', text } (typed text), { k: 'del', n } (Backspace or Delete),
// { k: 'keys', keys } (what was typed at a question or in a search), { k: 'cmd', name } or { k: 'fn', name } (a key the editor handles itself). `answers` holds what is not
// typed in the row at the bottom: { value } chosen in a sheet and { secret, value }, a passphrase.
// While a macro is defined, the first `sure` steps belong to commands that are over; an error leaves these.
const kmacro = { last: null, lastFormat: '%d', ring: [], named: new Set(), steps: new Map(), defining: null, counter: 0, initial: null, format: '%d', lastInc: 1, replaying: 0, queue: [], live: null, rang: false, more: false, given: false, asking: null, busy: 0, quiet: false, digit: false, typed: null, pend: [], repeat: false, chain: false, viewed: 0, flow: null, inner: null, typing: null };
const MACRO_CONTROL = new Set(['kmacro-start-macro', 'kmacro-end-macro', 'kmacro-end-and-call-macro', 'kmacro-end-or-call-macro', 'exit-recursive-edit', 'abort-recursive-edit']);
const NAV_KEYS = { '<left>': 'ArrowLeft', '<right>': 'ArrowRight', '<up>': 'ArrowUp', '<down>': 'ArrowDown' };
const kmRecording = () => kmacro.defining !== null && kmacro.replaying === 0 && (kmacro.inner === null || kmacro.inner.record || kmacro.inner.keep);
/** The next command begins: the steps so far belong to commands that are over, but for C-u and its number, which are for this one. */
function kmSettle() {
  if (!kmRecording()) return;
  const { steps } = kmacro.defining;
  let sure = steps.length;
  while (steps[sure - 1]?.arg) sure--;
  kmacro.defining.sure = sure;
}
function kmPush(step) {
  if (!kmRecording()) return;
  kmSettle();
  kmacro.defining.steps.push(step);
}
function kmRecordChord(chord, r) {
  if (kmacro.digit) return; // recorded as typed
  if (r.kind === 'prefix') { kmacro.pend.push(chord); return; }
  const chords = [...kmacro.pend, chord];
  kmacro.pend = [];
  if (r.kind === 'run') lossageAdd({ k: 'chords', chords }); // the keys just typed, for kmacro-edit-lossage
  else if (r.kind === 'none' && !r.echo && NAV_KEYS[chord]) lossageAdd({ k: 'nav', chord });
  if (!kmRecording()) return;
  if (r.kind === 'run' && (!MACRO_CONTROL.has(r.command) || r.command === 'kmacro-start-macro' || (kmacro.inner?.keep && r.command.endsWith('-recursive-edit')))) kmPush({ k: 'chords', chords, ...(ARG_KEYS.test(r.command) ? { arg: true } : {}) });
  else if (r.kind === 'none' && !r.echo && NAV_KEYS[chord]) kmPush({ k: 'nav', chord });
}
/**
 * Asks a question. While a macro plays, the keys that come next in it are typed in (kmPlay), so the row at the bottom is asked and nothing is kept here; an answer that is
 * not typed there (a sheet, a passphrase) is kept with the step that asked, and given from it.
 */
async function kmAnswer(ask, secret = false) {
  if (kmacro.replaying > 0 && kmacro.queue.length > 0 && !!kmacro.queue[0].secret === secret) return kmacro.queue.shift().value;
  const asked = ask();
  const typed = mini.active() !== null && !secret;
  if (typed && kmacro.replaying > 0 && kmacro.more) kmGive();
  const value = await asked;
  if (!typed && value !== undefined && value !== null && kmRecording()) { const last = kmacro.defining.steps.at(-1); if (last) (last.answers ??= []).push(secret ? { secret, value } : { value }); }
  return value;
}
/** The question that opened gets the next keys of the macro. */
function kmGive() { kmacro.given = true; kmacro.asking?.(true); }
/** C-g in the text while a macro is being defined: the definition is dropped, and the last macro stays (Emacs manual, "Basic Keyboard Macro"). */
function kmQuit() {
  if (!kmRecording() || kmacro.inner) return;
  kmDrop();
  message('Quit', true);
}
/** Ends the definition without a macro: the last one and its counter are as they were. */
function kmDrop() {
  const { before } = kmacro.defining;
  kmacro.defining = null;
  kmacro.pend = [];
  if (before) { kmacro.ring.shift(); kmacro.counter = before.counter; }
}
/** An error, or C-g in a search or a query replace, ends the definition too, but there the commands before it are the last macro (conformance 0.1.266). */
function kmBreak(said = null, back = 0) {
  if (!kmRecording() || kmacro.inner) return;
  const d = kmacro.defining;
  d.sure -= back;
  kmacro.defining = null;
  kmacro.pend = [];
  kmacro.last = joinSteps([...d.base, ...d.steps.slice(0, d.sure)]);
  kmacro.lastFormat = kmacro.format;
  if (said) message(said, true);
}
/** An error message came: one of a command ends the definition, one that only says that a question does not know a key does not. */
function kmFailed(text) { if (kmacro.busy > 0 && !kmacro.quiet && !text.startsWith(NO_CLIPBOARD)) kmBreak(); }
/** The system clipboard is not there for the app: the text was killed all the same, so it is no error of the command. */
const NO_CLIPBOARD = 'Could not copy';
const kmErrorShown = () => $('message').classList.contains('error') && !$('message').textContent.startsWith(NO_CLIPBOARD);
function kmQuietly(f) { kmacro.quiet = true; try { f(); } finally { kmacro.quiet = false; } }

// What is typed at a question goes into the macro being defined, and into the last keys typed. A key is put in before the question acts on it, since that can run the next command;
// it is taken out again when the field leaves it to the browser, which then types its text, and when it ends a search and goes on to the text (kmPassOn).
function kmTyped(key, direct = false) {
  const step = { k: 'keys', keys: [key] };
  if (kmacro.replaying === 0) lossage.push(step);
  if (kmRecording()) { if (!direct) kmacro.defining.sure = kmacro.defining.steps.length; kmacro.defining.steps.push(step); }
  return step;
}
function kmUntype(step) {
  for (const list of [lossage, kmacro.defining?.steps]) { const at = list ? list.lastIndexOf(step) : -1; if (at >= 0) list.splice(at, 1); }
}
function kmTapped(keys) { for (const key of keys) kmTyped(key); }
/** The key that was typed is not the question's: it is recorded where it runs. */
function kmPassOn() { if (kmacro.typed) kmUntype(kmacro.typed.step); kmacro.typed = null; }
const keyOfLetter = (c) => (c === ' ' ? 'SPC' : c);
/** Follows a question's field. `direct`: one key is the answer. */
function kmWatch(input, { direct, secret }) {
  if (secret) return;
  let before = '';
  input.addEventListener('keydown', (e) => {
    kmacro.typed = null;
    if (e.isComposing || MODIFIER_KEYS.includes(e.key) || ['Unidentified', 'Process', 'Dead'].includes(e.key)) return;
    const chord = e.key === 'Escape' ? 'C-g' : chordOf({ key: e.key, ctrl: e.ctrlKey, meta: e.altKey, shift: e.shiftKey });
    kmacro.typed = { event: e, step: kmTyped(chord ?? keyOfLetter(e.key), direct) };
  });
  input.addEventListener('beforeinput', (e) => {
    before = input.value;
    if (e.inputType === 'deleteContentBackward') kmTyped('DEL', direct);
    else if (direct && /^insert(?:LineBreak|Paragraph)$/.test(e.inputType)) kmTyped('RET', direct);
  });
  input.addEventListener('input', (e) => {
    if (!e.isTrusted || e.inputType === 'deleteContentBackward') return;
    const text = input.value;
    const type = (t) => { for (const c of t) kmTyped(keyOfLetter(c), direct); };
    if (direct) { type([...text].slice(-1)); return; }
    if (/^insert(?:Text|FromPaste)$/.test(e.inputType) && e.data) { type(e.data); return; }
    let same = 0; // a word that is being composed, or corrected: what went and what came
    while (same < before.length && before[same] === text[same]) same++;
    for (let n = same; n < before.length; n++) kmTyped('DEL');
    type(text.slice(same));
  });
}
window.addEventListener('keydown', (e) => { // the question left it alone: a letter comes as text, C-c, C-x and C-v are the browser's; an arrow or Home moves in the field
  if (kmacro.typed?.event !== e) return;
  if (!e.defaultPrevented && (!e.isTrusted || [...e.key].length === 1 || e.key === 'Backspace')) kmUntype(kmacro.typed.step);
  kmacro.typed = null;
});
/** A search or a query replace opened in `mb`, which goes on while it is typed in. `end(rang)` ends it as another command does, for a macro that is over. */
function kmLive(mb, end) {
  if (kmacro.replaying === 0) return;
  kmacro.live = { mb, end };
  if (kmacro.more) kmGive();
}
function kmInsert(text) {
  const p = cursorOffset();
  const t = currentBuffer().text;
  if (runEdit(() => ({ text: t.slice(0, p) + text + t.slice(p) }))) placeOffset(p + text.length);
}
/** RET in an Org text breaks the line and indents the new one (core/spacekeys.js). False where it is a line break and nothing else, which is left to the text area; the code of a source block too. */
/** RET in a source block: the line breaks and the new line is indented as TAB would (org-src-tab-acts-natively). True when it did. */
function sourceReturn() {
  if (bufferMode() !== 'org' || editor.selectionStart !== editor.selectionEnd || inTable() || setting('org-src-tab-acts-natively') === 'nil' || tabSetting('org-adapt-indentation', 'nil') === 'headline-data') return false;
  const p = cursorOffset(); const t = currentBuffer().text;
  const line = t.slice(0, p).split('\n').length - 1;
  const b = srcBlockAt(t, line);
  if (!b || line <= b.begin || line >= b.end) return false;
  const before = t.slice(0, p).replace(/[ \t]+$/, '');
  const rest = t.slice(p).replace(/^[ \t]+/, '');
  const lead = /^[ \t]*/.exec(t.split('\n')[line])[0]; // the code after the break keeps the block's own indentation while the line is indented
  const margin = rest === '' || rest.startsWith('\n') ? '' : lead;
  if (!runEdit(() => ({ text: `${before}\n${margin}${rest}` }))) return false;
  placeOffset(before.length + 1 + margin.length);
  const mid = currentBuffer().text;
  if (babelUI.tab() && currentBuffer().text !== mid) session.joinLast(currentBuffer().id);
  return true;
}
/** The languages whose comments start with #. */
const HASH_LANGS = /^(?:python\d*|sh|bash|zsh|shell|ruby|perl|r|awk|make|makefile|yaml|toml|conf)$/i;
function breakLine() {
  if (sourceReturn()) return true;
  if (bufferMode() !== 'org' || editor.selectionStart !== editor.selectionEnd || srcBlockAt(currentBuffer().text, listPoint().line)) return false;
  const t = currentBuffer().text; const p = cursorOffset();
  const r = returnAtPoint(t, p, { column: tagsColumn(), adapt: tabSetting('org-adapt-indentation', 'nil') });
  if (r.text === `${t.slice(0, p)}\n${t.slice(p)}` && r.pos === p + 1) return false;
  keyEdit(() => r, { whole: true });
  return true;
}
function kmNewline() { if (breakLine()) return; keyEdit((t, p) => (bufferMode() === 'emacs-lisp' ? lispMode.newline(t, p) : plain.newline(t, p))); }
/** A key press from its name. */
function pressOf(name) {
  const m = /^((?:[CMS]-)*)(.+)$/.exec(name);
  const key = { RET: 'Enter', TAB: 'Tab', DEL: 'Backspace', SPC: ' ', ESC: 'Escape', ...NAV_KEYS }[m[2]] ?? m[2];
  return new KeyboardEvent('keydown', { key, ctrlKey: m[1].includes('C-'), altKey: m[1].includes('M-'), shiftKey: m[1].includes('S-'), cancelable: true });
}
/** The step a key is on its own, where no question reads it. */
function stepOfKey(key) {
  if (key === 'DEL') return { k: 'del', n: -1 };
  if (key === '<deletechar>') return { k: 'del', n: 1 };
  if (key === 'RET' || key === 'M-RET') return { k: 'fn', name: key === 'RET' ? 'newline' : 'item-newline' };
  if (NAV_KEYS[key]) return { k: 'nav', chord: key };
  return key === 'SPC' || [...key].length === 1 ? { k: 'ins', text: key === 'SPC' ? ' ' : key } : { k: 'chords', chords: [key] };
}
async function kmStep(s) {
  // letters and the single deletions that follow them are undone together in a macro (conformance 0.1.263 u00618, u00642); every other command is undone by itself
  const typing = s.k === 'ins' || s.k === 'del' || (s.k === 'chords' && s.chords.join(' ') === 'C-d');
  const b = currentBuffer();
  const joins = typing && !!b && kmacro.typing === b.text;
  const depth = b ? session.depth(b.id) : 0;
  const went = await kmDo(s);
  const now = currentBuffer();
  if (joins && now?.id === b.id && session.depth(b.id) > depth) session.joinLast(b.id);
  kmacro.typing = typing && now ? now.text : null;
  return went;
}
async function kmDo(s) {
  message('');
  commandStart = currentBuffer() ? { text: currentBuffer().text, at: cursorOffset(), asked: false } : null; // each command of a macro is undone by itself (conformance 0.1.266)
  kmacro.queue = [...(s.answers ?? [])];
  kmacro.live = null;
  if (s.k === 'chords') { for (const c of s.chords) await runChord(c, { preventDefault() {} }, true); }
  else if (s.k === 'nav') moveCursor(NAV_KEYS[s.chord], false);
  else if (s.k === 'ins') {
    let rest = [...s.text];
    while (rest.length && (argDigit(rest[0]) || typeRepeated(rest[0]))) rest = rest.slice(1); // a number after C-u, and the letter it is for
    if (rest.length) kmInsert(rest.join(''));
  }
  else if (s.k === 'del') {
    const p = cursorOffset();
    const t = currentBuffer().text;
    const [a, b] = s.n < 0 ? [p - 1, p] : [p, p + 1];
    if (a < 0 || b > t.length) { message(s.n < 0 ? 'Beginning of buffer' : 'End of buffer', true); return; }
    if (runEdit(() => ({ text: t.slice(0, a) + t.slice(b) }))) placeOffset(a);
  } else if (s.k === 'cmd') {
    const name = PALETTE.find((e) => e.name === s.name)?.command ?? s.name;
    if (!COMMANDS[name]) { message(`‘${s.name}’ is not a valid command name`, true); return false; }
    await invoke(name);
  }
  else if (s.k === 'fn') { if (s.name === 'newline') kmNewline(); else if (s.name === 'item-newline') listEdit(lists.returnInItem); }
  return true;
}
/** Plays the steps once; false when a step failed, which stops a macro as it does in Emacs. An answer to C-x q can end this run ('skip') or the whole macro ('stop'). */
async function kmPlay(steps) {
  const turn = () => new Promise((r) => { const c = new MessageChannel(); c.port1.onmessage = () => { c.port1.close(); r(); }; c.port2.postMessage(0); }); // as soon as what is under way has settled
  const outer = { more: kmacro.more, given: kmacro.given, asking: kmacro.asking };
  const { inner } = kmacro;
  let bell = false;
  let running = null; // a command that waits for the answer the next keys give
  const after = (f) => { // runs f and waits until it is over or asks for keys
    const asked = new Promise((r) => { kmacro.asking = r; });
    const p = f();
    if (p) { running = p; p.then(() => { if (running === p) running = null; }, () => {}); }
    return running ? Promise.race([running, asked]) : null;
  };
  const waiting = () => { if (!mini.active()) kmacro.given = false; return kmacro.given; };
  const type = async (key) => {
    const mb = mini.active();
    kmacro.rang = false;
    let same = true;
    await after(() => {
      createFieldTarget({ mb, fieldKeys, sending: godControl.sending, message: (...a) => message(...a), beep: () => beep() }).chord(key);
      same = mini.active() === mb;
      if (same) kmacro.asking(true);
      return null;
    });
    if (!same && !(mini.active() && kmacro.given)) await turn(); // the command goes on with its answer, or another took over
    while (kmacro.inner && kmacro.inner !== inner && !kmacro.inner.played) { await kmacro.inner.over; await turn(); }
    return !kmacro.rang;
  };
  kmacro.given = false;
  kmacro.typing = null;
  kmacro.replaying++;
  try {
    for (const [i, s] of steps.entries()) {
      let went = true;
      kmacro.more = i < steps.length - 1;
      const nested = kmacro.inner;
      if (!waiting() && keymap.pending() === '' && s.k !== 'keys' && !keys.reading()) went = await after(() => kmStep(s));
      else {
        const all = unitsOf([s]).flatMap((u) => u.key.split(' '));
        for (const [n, key] of all.entries()) {
          kmacro.more = n < all.length - 1 || i < steps.length - 1;
          const reader = keys.reading();
          if (reader) { reader(pressOf(key)); continue; } // C-q takes the key itself
          went = waiting() ? await type(key) : await after(() => kmStep(keymap.pending() === '' ? stepOfKey(key) : { k: 'chords', chords: [key] }));
          if (went === false) break;
        }
      }
      if (kmacro.inner !== nested) await turn(); // a recursive edit began or ended
      const flow = kmacro.flow;
      kmacro.flow = null;
      if (flow === 'stop' || flow === 'skip') return flow;
      if (went === false && kmacro.rang && !kmErrorShown()) bell = true;
      if (went === false || kmErrorShown()) return false;
    }
    if (waiting() && !kmacro.live && !mini.active().god.direct) await type('RET'); // the end of the macro ends the text of a question (conformance 0.1.266 v0317)
    if (running && !kmacro.live) await running; // the person answers the rest
    return true;
  } catch (e) { message(e?.message ?? String(e), true); return false; }
  finally {
    if (kmacro.live && kmacro.live.mb === mini.active()) kmacro.live.end(bell);
    if (bell) message('Keyboard macro terminated by a command ringing the bell', true);
    kmacro.replaying--; kmacro.queue = []; kmacro.live = null; Object.assign(kmacro, outer);
  }
}
/** Runs the last macro `count` times; 0 or a negative count means until it fails. */
async function kmCall(count, steps = kmacro.last) {
  if (!steps) { message('No kbd macro has been defined', true); beep(); return false; }
  kmacro.initial = null; // a counter set before the next macro goes when a macro runs (conformance 0.1.252 kc-00)
  const forever = count <= 0;
  for (let i = 0; (forever ? i < 100000 : i < count); i++) {
    const played = await kmPlay(steps);
    if (!played) { beep(); return false; }
    if (played === 'stop') return true;
  }
  return true;
}
/**
 * A recursive edit inside a macro: the person edits until C-M-c (true) or C-] (false). What they do is not part of the macro, unless `keep` is set
 * (C-r and C-w in a query replace; a macro that plays then does it from its keys) or `record` (step-editing), when C-j ends it too; with `one` a single key does. `bar` puts a line above the keyboard with a button for each way out.
 */
function innerEdit({ record = false, keep = false, one = false, note = 'Editing inside the macro; C-M-c goes on, C-] stops the macro', bar = null } = {}) {
  const { replaying, queue, inner } = kmacro;
  const played = keep && replaying > 0 && kmacro.more;
  if (!played) { kmacro.replaying = 0; kmacro.queue = []; }
  message(note);
  const root = $('editbar');
  const before = [...root.childNodes];
  const put_ = (list) => { root.replaceChildren(...list); root.hidden = !list.length; document.body.classList.toggle('editing', !root.hidden); };
  root.onpointerdown = root.onmousedown = (e) => e.preventDefault(); // the text keeps the keyboard
  put_(bar === null ? [] : [h('span', { class: 'prompt' }, bar.text), h('button', { onclick: () => kmacro.inner.end(true) }, bar.go), h('button', { onclick: () => kmacro.inner.end(false) }, bar.stop)]);
  const over = new Promise((resolve) => {
    kmacro.inner = { record, keep, played, one, end(go) { Object.assign(kmacro, played ? { inner } : { replaying, queue, inner }); put_(before); message(''); resolve(go); } };
  });
  kmacro.inner.over = over;
  return over;
}
/** The keys typed until C-j (or one key), which run as they are typed, as steps. */
async function typedSteps(one) {
  const outer = kmacro.defining;
  kmacro.defining = { steps: [], sure: 0, base: [], before: null };
  const go = await innerEdit({ record: true, one, note: one ? 'Type one key' : 'Type the keys to put in, then C-j' });
  const { steps } = kmacro.defining;
  kmacro.defining = outer;
  return go ? singleSteps(steps) : [];
}
/** C-x C-k SPC: goes through the last macro key by key. Each key says what becomes of the next step; the edited macro replaces the last one at the end. */
async function stepEditMacro() {
  if (kmacro.defining) { message('Can not edit while defining a keyboard macro', true); return; }
  if (!kmacro.last || kmacro.last.length === 0) { message('No keyboard macro defined', true); return; }
  const old = kmHere();
  const todo = singleSteps(kmacro.last);
  const kept = [];
  const commandOf = (s) => { const k = kmKeys([s]); return s.k === 'cmd' ? s.name : kmCommandFor(k) || k; };
  // What was typed at a question or in a search is gone through key by key as well; the command that asks runs with the keys that stay once the last of them has its answer
  let asking = null;
  const run = async (s) => {
    if (s.k === 'keys' && asking) asking.push(s); else asking = [s];
    if (todo[0]?.k === 'keys') return true;
    const steps = joinSteps(asking);
    asking = null;
    const played = await kmPlay(steps);
    if (!played) beep();
    return !!played;
  };
  /** The question's keys are still being gone through: the next key left out or kept can be the last of them. */
  const passed = async () => { if (!asking || todo[0]?.k === 'keys') return true; const steps = joinSteps(asking); asking = null; const played = await kmPlay(steps); if (!played) beep(); return !!played; };
  /** Keys to put in: they run as they are typed; those for a question are read one by one and run with it. */
  const more = async (one) => {
    if (!asking) return typedSteps(one);
    const out = [];
    for (;;) {
      const key = await mini.readKey({ prompt: one ? 'Type one key ' : `Type the keys to put in, then C-j: ${kmKeys(out)} ` });
      if (key === null || key === 'C-j') break;
      const s = { k: 'keys', keys: [key] };
      out.push(s); asking.push(s);
      if (one) break;
    }
    return out;
  };
  const HELP = 'y or SPC runs the key; n, d or DEL leaves it out; f keeps it without running it; TAB runs the same command on. i and I put keys in before it, a after it, A at the end, r and R in its place (I and R take one key; C-j ends the others). ! or c runs the rest; C-k leaves out the rest; q stops and changes nothing.';
  let end = false; // A: keys to add at the end
  let ask = true;
  let help = false;
  while (todo.length) {
    const s = todo[0];
    let k = 'y';
    if (ask) {
      message(help ? HELP : `Macro: ${kmKeys(kept)} ▸ ${kmKeys(todo)}`);
      help = false;
      k = await mini.readKey({ prompt: `${kmKeys([s])} (${commandOf(s)}) [y n TAB i a r ! C-k q ?] ` });
    }
    if (k === null || k === 'q') { message('The macro is as it was'); return; }
    if (k === 'y' || k === 'SPC') { todo.shift(); kept.push(s); if (!(await run(s))) return; }
    else if (['n', 'd', 'DEL'].includes(k)) { todo.shift(); if (!(await passed())) return; }
    else if (k === 'f') { kept.push(todo.shift()); if (!(await passed())) return; }
    else if (k === 'TAB') { const c = commandOf(s); while (todo.length && commandOf(todo[0]) === c) { const x = todo.shift(); kept.push(x); if (!(await run(x))) return; } }
    else if (k === '!' || k === 'c' || k === 'RET') ask = false;
    else if (k === 'C-k') todo.length = 0;
    else if (k === 'i' || k === 'I') kept.push(...await more(k === 'I'));
    else if (k === 'r' || k === 'R') { todo.shift(); kept.push(...await more(k === 'R')); if (!(await passed())) return; }
    else if (k === 'a') {
      todo.shift(); kept.push(s);
      if (s.k === 'keys' && asking) { asking.push(s); kept.push(...await more(false)); if (!(await passed())) return; } // before the question gets its keys
      else { if (!(await run(s))) return; kept.push(...await more(false)); }
    }
    else if (k === 'A') { ask = false; end = true; }
    else if (k === '?') help = true;
    else beep();
  }
  if (end) kept.push(...await typedSteps(false));
  if (kmKeys(kept) !== kmKeys(old.steps)) { kmacro.ring = [old, ...kmacro.ring].slice(0, KMACRO_RING_MAX); kmacro.last = joinSteps(kept); }
  message('Keyboard macro defined');
}
/** After one of these with its C-x C-k prefix, the last key alone runs another of them (conformance 0.1.251 kr-*). */
const KM_CHAIN = { 'C-n': 'kmacro-cycle-ring-next', 'C-p': 'kmacro-cycle-ring-previous', 'C-l': 'kmacro-call-ring-2nd-repeat', 'C-k': 'kmacro-end-or-call-macro', 'C-v': 'kmacro-view-macro-repeat' };
const kmChainOf = (typed, command) => (typed.startsWith('C-x C-k ') && Object.values(KM_CHAIN).includes(command) ? (command === 'kmacro-view-macro-repeat' ? 'view' : 'on') : false);
const kmCount = () => arg?.num ?? arg?.list ?? 1;
const KMACRO_RING_MAX = 8;
/** The keys of a macro on one line, as the messages show them: "C-x C-k TAB 2*a SPC". */
const kmKeys = (steps) => keysText(steps, kmCommandFor, macroWords());
/** In Org each letter runs a command of Org's own and is written by itself; elsewhere letters typed one after the other are a word (conformance 0.1.266 v0465). */
const macroWords = () => bufferMode() !== 'org' && bufferMode() !== 'edmacro';
const kmShow = (label, counter, format, steps) => message(`${label}${counter === 0 ? '' : ` [${formatCounter(format, counter)}]`}: ${kmKeys(steps)}`);
/** Makes a ring entry the last macro; the macro keeps the counter and format it had. */
function kmTake(entry) {
  kmacro.last = entry.steps;
  kmacro.counter = entry.counter;
  kmacro.lastFormat = entry.format;
}
const kmHere = () => ({ steps: kmacro.last, counter: kmacro.counter, format: kmacro.lastFormat });
function kmEnd() {
  const d = kmacro.defining;
  if (d.steps.length === 0 && d.base.length === 0) {
    kmDrop();
    message('Ignore empty macro');
    return false;
  }
  kmacro.defining = null;
  kmacro.pend = [];
  kmacro.last = joinSteps([...d.base, ...d.steps]);
  kmacro.lastFormat = kmacro.format;
  message('Keyboard macro defined');
  return true;
}
/** The macro editing buffer that is open: the buffer, where C-c C-c goes back to, the text it began with and the macro it edits (a named one, or the last). */
let edmacro = null;
/** The last keys typed that ran a command, as key descriptions (Emacs keeps the last 300). */
/** The last 300 keys typed, as the steps of a macro (kmacro-edit-lossage): commands, arrow keys, typed text and Backspace or Delete, whether or not a macro is being defined. */
const lossage = [];
function lossageAdd(step) {
  if (kmacro.replaying > 0) return;
  const last = lossage.at(-1);
  if (step.k === 'ins' && last?.k === 'ins') last.text += step.text; else lossage.push(structuredClone(step));
  while (lossage.length > 1 && unitsOf(lossage).length > 300) lossage.shift();
}
/** Org runs these in place of the command the key has, and the key is named by that one. */
const OF_ORG = new Set(['beginning-of-line', 'end-of-line', 'kill-line', 'delete-char', 'transpose-words', 'delete-indentation', 'fill-paragraph', 'backward-sentence', 'forward-sentence', 'indent-region', 'open-line', 'yank'].map((x) => `org-${x}`));
const OUTSIDE_ORG = { RET: 'newline', TAB: 'indent-for-tab-command', 'C-j': 'electric-newline-and-maybe-indent' };
/** The command a key runs, as the editing buffer names it after ";;". */
function kmCommandFor(key) {
  const run = /^<<(.+)>>$/.exec(key)?.[1];
  if (run) return PALETTE.some((e) => e.name === run) || COMMANDS[run] ? run : '';
  if (!macroWords()) { if (key === 'RET') return 'org-return'; } else if (OUTSIDE_ORG[key]) return OUTSIDE_ORG[key];
  const command = TEXT_KEYS[key];
  if (command) { const name = emacsName(command) ?? command; if (name === 'org-beginning-of-line' || name === 'org-end-of-line') return `move-${name.slice(4)}`; return OF_ORG.has(name) ? name.slice(4) : name; }
  if (key === 'DEL') return 'delete-backward-char';
  if (key === '<deletechar>') return 'delete-forward-char';
  const arrows = { '<left>': 'left-char', '<right>': 'right-char', '<up>': 'previous-line', '<down>': 'next-line' };
  return arrows[key] ?? (key === 'SPC' || [...key].length === 1 ? 'self-insert-command' : '');
}
/** C-x C-k RET: the macro (the last one, or a named one) as text in the *Edit Macro* tab. */
function kmEdit(name = null) {
  const steps = name === null ? kmacro.last : kmacro.steps.get(name);
  if (steps === null || steps === undefined) { message('No keyboard macro defined', true); return; }
  if (kmacro.defining) { message('Can not edit while defining a keyboard macro', true); return; }
  kmOpenEdit(steps, name);
}
/** Opens the *Edit Macro* tab on `steps`; finishing it makes them the last macro (or the named one). */
function kmOpenEdit(steps, name) {
  const origin = edmacro?.origin ?? shownId;
  leaveHere();
  const text = formatEdit(joinSteps(steps), kmCommandFor, name ?? 'last-kbd-macro', { words: macroWords() });
  const id = session.openEdmacro(text);
  edmacro = { id, origin, text, steps, name };
  render();
  placeOffset(text.indexOf('\n\n', text.indexOf('Macro:')) + 2); // on the first key, where Emacs puts the cursor
  message('Press C-c C-c to finish; C-x k RET to cancel');
}
/** C-c C-c in the *Edit Macro* tab: the text becomes the macro, the tab closes and the buffer it was opened from is shown again. */
async function kmFinishEdit() {
  if (!edmacro || bufferMode() !== 'edmacro') { message('Not in a macro editing buffer', true); return; }
  const text = currentBuffer().text;
  let steps;
  try {
    const read = parseEdit(text);
    if (text === edmacro.text) steps = edmacro.steps; // unchanged: the macro keeps its answers as they were
    else { const km = createKeymap(TEXT_KEYS); steps = stepsOf(read.tokens, { press: (c) => km.press(c).kind, reset: () => km.reset() }, edmacro.steps); }
    const named = read.command === 'last-kbd-macro' ? null : read.command;
    if (named !== null && COMMANDS[named] && !kmacro.named.has(named)) throw new Error(`${named} is already a command`);
    if (named === null) { kmacro.last = steps; if (edmacro.name !== null) kmDefine(edmacro.name, steps); } else kmDefine(named, steps);
    if (read.key !== 'none') await kmBindKey(read.key, steps);
  } catch (e) { message(e.message, true); return; }
  const { id, origin } = edmacro;
  edmacro = null;
  if (session.state().buffers.some((b) => b.id === origin)) session.select(origin);
  session.close(id, { force: true });
  render();
  message('Compiling keyboard macro...done');
}
/** Binds a key (as Emacs writes it) to a macro; a digit goes under C-x C-k, a key that runs a command asks first. */
async function kmBindKey(text, steps) {
  let keys = parseKeys(text);
  if (keys.length === 1 && /^[0-9]$/.test(keys[0])) keys = ['C-x', 'C-k', keys[0]];
  else if (keys.length === 1 && !/^(?:[CMSsHA]-|<|RET$|TAB$|DEL$|ESC$)/.test(keys[0]) && keys[0] !== 'SPC') throw new Error(`${keys[0]} would take over typing; bind a key with C-, M- or a prefix`);
  const key = keys.join(' ');
  const old = KEYS_LIVE[key];
  if (old && !(await ask('Confirm', `${key} runs command ${emacsName(old) ?? old}.  Bind anyway? `, [{ label: 'No', value: false }, { label: 'Yes', value: true, primary: true }]))) return;
  const command = `kmacro-key ${key}`;
  COMMANDS[command] = async () => { await kmCall(kmCount(), steps); };
  KEYS_LIVE[key] = command;
  message(`Keyboard macro bound to ${key}`);
}
/** Makes `name` a command that runs `steps`; a name that is already a macro takes the new steps. */
function kmDefine(name, steps) {
  if (!kmacro.named.has(name)) PALETTE.push({ command: name, name, label: `Keyboard macro ${name}`, outline: true, key: '' });
  kmacro.named.add(name);
  kmacro.steps.set(name, steps);
  COMMANDS[name] = async () => { await kmCall(kmCount(), kmacro.steps.get(name)); };
}
function kmCounterNote() { message(`New macro counter value: ${kmacro.counter} (${formatCounter(kmacro.format, kmacro.counter)})`); }

function runChord(chord, event, direct) {
  const typed = [keymap.pending(), chord].filter(Boolean).join(' ');
  if (kmacro.inner?.record && chord === 'C-j' && keymap.pending() === '') { event.preventDefault(); kmacro.inner.end(true); return undefined; }
  const chained = kmacro.chain && keymap.pending() === '' ? KM_CHAIN[chord] : undefined;
  if (chained) { event.preventDefault(); message(''); const run = invoke(chained); kmacro.chain = chained === 'kmacro-view-macro-repeat' ? 'view' : 'on'; return run; }
  const r = keymap.press(chord);
  if (r.kind === 'run' && r.command === 'toggle-checkbox' && bufferMode() === 'edmacro') r.command = 'edmacro-finish-edit'; // C-c C-c finishes the macro editing buffer
  if (r.kind === 'run' && r.command === 'toggle-checkbox' && isOccur(currentBuffer())) r.command = 'occur-ctrl-c';
  if (r.kind === 'run' && r.command === 'set-tags' && bufferMode() === 'edmacro') r.command = 'edmacro-insert-key'; // C-c C-q inserts a key there
  klog('chord', chord, r.kind, r.command ?? r.echo ?? '');
  kmRecordChord(chord, r);
  let done;
  if (r.echo === 'Quit') sparseType = null;
  if (r.kind === 'run' && bufferMode() !== 'org' && ORG_ONLY.has(r.command)) { event.preventDefault(); message(`${typed} is undefined`, true); beep(); }
  else if (r.kind === 'run') {
    event.preventDefault();
    message('');
    if (!VERTICAL.has(r.command)) goal = null;
    if (kmacro.chain !== 'view' || r.command !== 'kmacro-view-macro-repeat') kmacro.chain = false;
    done = invoke(r.command);
    kmacro.chain = kmChainOf(typed, r.command);
    if (kmacro.inner?.one && !MACRO_CONTROL.has(r.command)) { const { inner } = kmacro; Promise.resolve(done).then(() => { if (kmacro.inner === inner) inner.end(true); }); }
    if (r.command !== 'sparse-tree-date-type') sparseType = null;
    if ($('message').classList.contains('error')) beep();
  } else if (r.kind === 'prefix') { event.preventDefault(); const a = argLabel(argState); message(a ? `${a} ${r.echo}` : r.echo); } // C-2 C-c- keeps the argument in the echo, as Emacs does
  else if (r.echo) { event.preventDefault(); message(r.echo, true); beep(); kmSettle(); kmBreak(); }
  else if (direct) { event.preventDefault(); message(`${chord} is undefined`, true); beep(); kmSettle(); kmBreak(); }
  return done;
}

function moveCursor(key, extend) {
  const v = editor.value;
  const forward = editor.selectionDirection !== 'backward';
  let anchor = forward ? editor.selectionStart : editor.selectionEnd;
  let focus = forward ? editor.selectionEnd : editor.selectionStart;
  const startOf = (p) => (p <= 0 ? 0 : v.lastIndexOf('\n', p - 1) + 1);
  const start = startOf(focus);
  const col = focus - start;
  if (key === 'ArrowLeft') focus = Math.max(0, focus - 1);
  else if (key === 'ArrowRight') focus = Math.min(v.length, focus + 1);
  else if (key === 'ArrowUp') { if (start > 0) focus = Math.min(startOf(start - 1) + col, start - 1); }
  else {
    const nl = v.indexOf('\n', focus);
    if (nl >= 0) { const end = v.indexOf('\n', nl + 1); focus = Math.min(nl + 1 + col, end < 0 ? v.length : end); }
  }
  if (!extend) anchor = focus;
  editor.setSelectionRange(Math.min(anchor, focus), Math.max(anchor, focus), focus < anchor ? 'backward' : 'forward');
  renderModeLine();
}

const TABLE_ONLY = new Set(['RET', 'S-RET', 'C-c RET', 'C-c ?']);
const HEADING_ONLY = new Set(['S-<up>', 'S-<down>', 'S-<left>', 'S-<right>']);
const SOFT_KEYS = ['Unidentified', 'Process'];
/** Whether Org has something to do for S and an arrow here: a heading, a timestamp, a field of a table, an item, and for left and right a property too. */
const shiftArrowActs = (chord) => tabSetting('org-support-shift-select', 'nil') === 'always' ? stampAt(currentBuffer().text, cursorOffset(), true) !== null : inTable() || (kindAtCursor().kind === 'heading' && !(/left|right/.test(chord) && regionPM())) || stampAt(currentBuffer().text, cursorOffset(), true) !== null || lists.onItemLine(currentBuffer().text, listPoint().line)
  || ((chord === 'S-<left>' || chord === 'S-<right>') && propertyLineHere());
/** S-left and S-right where Org has no use for them (not on a heading, a timestamp or an item line) select nothing unless org-support-shift-select is on, as in Emacs. */
function shiftSelectRefused(chord) {
  if ((chord !== 'S-<left>' && chord !== 'S-<right>') || ['t', 'always'].includes(tabSetting('org-support-shift-select', 'nil'))) return false;
  if (shiftArrowActs(chord)) return false;
  message('To use shift-selection with Org mode, customize ‘org-support-shift-select’', true);
  beep();
  return true;
}
/** The property line the cursor is on: { line, owner, name, value }, with the heading's line (or null for the file) as owner; null elsewhere. */
function propertyLineHere() {
  const text = currentBuffer().text;
  const line = kindAtCursor().line;
  const lines = splitLines(text);
  const m = /^[ \t]*:([^\s:]+):(?:[ \t]+(.*?))?[ \t]*$/.exec(lines[line]?.text ?? '');
  if (!m) return null;
  const hd = enclosingHead();
  const d = hd ? drawerOf(lines, analyze(text).heads.find((x) => x.line === hd.line)) : fileDrawerOf(lines);
  return d.begin !== null && line > d.begin && line < d.end ? { line, owner: hd?.line ?? null, name: m[1], value: m[2] ?? '' } : null;
}
/** S-right and S-left on a property line: the next or previous value that NAME_ALL allows, round the ends (0.1.224, 0.1.244 pr-step). */
function stepProperty(dir) {
  const p = propertyLineHere();
  const text = currentBuffer().text;
  const values = p.name.toUpperCase() === 'TODO' ? [] : valuesFor(text, p.owner, p.name);
  if (!values.length) { message('Allowed values for this property have not been defined', true); return; }
  const next = stepValue(values, p.value, dir);
  if (next === p.value) { message('Only one allowed value for this property', true); return; }
  const from = cursorOffset() - lineOffset(text, p.line);
  if (!runEdit((t) => setProperty(t, p.owner, p.name, next))) return;
  const row = splitLines(currentBuffer().text)[p.line].text;
  placeOffset(lineOffset(currentBuffer().text, p.line) + Math.min(from, /^[ \t]*:[^\s:]+:[ \t]*/.exec(row)[0].length));
}

// ---- Speed keys -----------------------------------------------------------------------------------
/** What the speed keys do that no other key does, by Emacs name. */
const SPEED = {
  'org-goto': () => COMMANDS['goto-heading'](),
  'org-refile-goto': () => { arg = { list: 4 }; try { return refileHere(); } finally { arg = null; } },
  'org-display-outline-path': () => { const up = []; for (let x = enclosingHead()?.parent; x; x = x.parent) up.unshift(x.title); message(up.join('/')); },
  'org-toggle-narrow-to-subtree': () => { if (!narrowed.has(currentBuffer().id)) message('Buffer narrowed to current subtree'); return toggleNarrow(); },
  'org-archive-subtree-default-with-confirmation': async () => { if (await ask('Archive', 'Archive this subtree or entry?', [{ label: 'No', value: false }, { label: 'Yes', value: true, primary: true }])) await archiveHere(); },
  'org-inc-effort': () => {
    const line = enclosingHead().line; const text = currentBuffer().text;
    const values = valuesFor(text, line, 'Effort');
    if (!values.length) { message('Allowed effort values are not set', true); return; }
    const next = stepValue(values, ownProperties(text, line).find(([n]) => n.toUpperCase() === 'EFFORT')?.[1] ?? '', 1);
    if (runEdit((t) => setProperty(t, line, 'Effort', next))) message(`Effort is now ${next}`);
  },
  'appt-warntime': async () => {
    const line = enclosingHead().line;
    const v = await askText({ prompt: 'Minutes before warning:', title: 'Appointment warning', ok: 'Set', value: ownProperties(currentBuffer().text, line).find(([n]) => n.toUpperCase() === 'APPT_WARNTIME')?.[1] ?? '' });
    if (v !== undefined) runEdit((t) => setProperty(t, line, 'APPT_WARNTIME', v.trim()));
  },
  'org-sparse-tree': () => { sparseType = SPARSE_TYPES.at(-1); COMMANDS['sparse-tree-date-type'](); },
  'org-speed-command-help': () => speedHelp(),
  'org-babel-next-src-block': () => stepBlock(1, true), 'org-babel-previous-src-block': () => stepBlock(-1, true),
  'org-next-block': () => stepBlock(1, false), 'org-previous-block': () => stepBlock(-1, false),
  'org-babel-goto-src-block-head': () => COMMANDS['babel-goto-src-block-head'](),
  ...Object.fromEntries([0, 1, 2, 3].map((n) => [`priority-${n}`, () => speedPriority(n)])),
};
/** 1, 2 and 3 give the entry the first priorities of the range, 0 takes the priority away. */
function speedPriority(n) {
  const line = enclosingHead().line;
  applyPriorityRange();
  if (n === 0 && !cur.a.heads.find((x) => x.line === line).priority) { message('No priority cookie found in line', true); return; }
  if (runEdit((t) => setPriority(t, line, n === 0 ? null : ['A', 'B', 'C'][n - 1], tagsColumn()))) sayPriority(line);
}
/** Goes to the next or previous source block, or block of any kind. */
/** The `n`th block after the cursor or before it; `src` for source blocks only. */
function stepBlock(dir, src, n = 1) {
  const at = kindAtCursor().line;
  const re = src ? /^[ \t]*#\+begin_src(?:[ \t]|$)/i : /^[ \t]*#\+begin_\S+/i;
  const found = splitLines(currentBuffer().text).map((l, i) => (re.test(l.text) ? i : -1)).filter((i) => i >= 0 && (dir > 0 ? i > at : i < at));
  const to = n < 1 ? undefined : dir > 0 ? found[n - 1] : found.at(-n);
  if (to === undefined) { message(`No ${dir > 0 ? 'further' : 'previous'} code blocks`, true); return; }
  placeCursor(to);
}
/** C-c C-< and C-c C->: the heading the cursor is under, with its subtree, a level up or down. */
function headLevel(by) {
  const hd = enclosingHead();
  if (!hd) { beforeFirstHeadline(); return; }
  runEdit((t) => changeLevel(t, hd.line, by, true));
}
async function gotoHeadingHere() {
  const line = await pickHeading();
  if (line !== undefined && line !== null) placeCursor(line);
}
/** ? at a heading: the speed keys by group; picking one runs it. */
async function speedHelp() {
  const own = userKeys(setting('org-speed-commands'));
  const row = ([key, command, label]) => ({ label: label ?? command, key, meta: key === ' ' ? 'SPC' : key, value: command });
  const pick = await choose('Speed keys', [...(own.length ? [{ group: 'Yours' }, ...own.map(row)] : []), ...Object.entries(HEADING_KEYS).flatMap(([g, keys]) => [{ group: g }, ...keys.map(row)])]);
  if (pick) runSpeed(pick);
}
/** Runs a speed key's command by its Emacs name. */
function runSpeed(name) {
  const command = PALETTE.find((e) => e.name === name)?.command;
  message('');
  const done = SPEED[name] ? SPEED[name]() : command ? invoke(command) : message(`${name} is not available`, true);
  if ($('message').classList.contains('error')) beep();
  return done;
}
/** A character typed at the start of a heading or a source block: runs its speed key when org-use-speed-commands is on. True when it did. */
function speedKey(char) {
  if (setting('org-use-speed-commands') !== 't' || char.length !== 1 || bufferMode() !== 'org' || !cur || keymap.pending() !== '' || editor.selectionStart !== editor.selectionEnd) return false;
  const at = editor.selectionStart;
  if (at > 0 && editor.value[at - 1] !== '\n') return false;
  const end = editor.value.indexOf('\n', at);
  let name;
  try { name = speedCommand(char, editor.value.slice(at, end < 0 ? undefined : end), userKeys(setting('org-speed-commands'))); } catch (e) { failure(e); return true; }
  if (!name) return false;
  runSpeed(name);
  return true;
}
/** A digit, or a first minus, typed after C-u goes on with the argument. True when it did. */
function argDigit(char) {
  if (argValue(argState) === null || keymap.pending() !== '' || !(/^\d$/.test(char) || (char === '-' && argState.digits === ''))) return false;
  kmacro.digit = true; // a macro holds the digit that was typed
  try { runChord(`C-${char}`, { preventDefault() {} }, true); } finally { kmacro.digit = false; }
  lossageAdd({ k: 'ins', text: char });
  kmPush({ k: 'ins', text: char, arg: true });
  return true;
}
/** A character typed after an argument goes in that many times. True when it did; without an argument the text area types it. */
function typeRepeated(char) {
  const a = argValue(argState);
  if (a === null) return false;
  argState = NO_ARG;
  const n = a.num ?? a.list;
  if (n < 0) { message(`Negative repetition argument ${n}`, true); beep(); return true; }
  message('');
  if (n === 0) return true;
  const step = { k: 'ins', text: char }; // the argument before it is in the macro too
  kmInsert(char.repeat(n));
  if (bufferMode() === 'org') { const p = cursorOffset(); const t = currentBuffer().text; const u = n === 1 && inTable() ? table.typedInField(t, p) : alignTagsAfterEdit(t, p, tagsColumn()); if (u !== t) { runEdit(() => ({ text: u })); placeOffset(p); } }
  lossageAdd(step);
  kmPush(step);
  return true;
}
const MODIFIER_KEYS = ['Control', 'Alt', 'Meta', 'Shift'];

editor.addEventListener('keydown', (e) => {
  if ($('layer').childElementCount > 0) return; // a sheet is open: its keys are its own, and one it does not know does not reach the text behind it
  if (MODIFIER_KEYS.includes(e.key)) return; // a modifier alone is not a command: the kill, yank and mark that came before still count as the last command
  wasKill = lastKill;
  lastKill = false;
  wasMarkSet = lastMarkSet;
  lastMarkSet = false;
  wasYank = lastYank;
  lastYank = null;
  wasDab = lastDab;
  lastDab = null;
  if (kmacro.repeat && e.key === 'e' && !e.ctrlKey && !e.altKey && !e.metaKey && keymap.pending() === '' && kmacro.last) { e.preventDefault(); kmCall(1).then((went) => { kmacro.repeat = went; if (went) message('(Type e to repeat macro)'); }); return; }
  if (!(e.key === 'x' && e.ctrlKey) && !MODIFIER_KEYS.includes(e.key)) kmacro.repeat = false;
  if (repeatArmed && e.key === 'z' && !e.ctrlKey && !e.altKey && !e.metaKey && keymap.pending() === '') { e.preventDefault(); COMMANDS.repeat(); return; }
  if (!(e.key === 'x' && e.ctrlKey) && !(e.key === 'z' && keymap.pending() !== '')) repeatArmed = false;
  if (e.key !== 'Tab') { lastCycle = null; lastGlobal = null; }
  if (viewMode() !== 'text') return;
  if (!settingOn('delete-selection-mode', true) && editor.selectionStart !== editor.selectionEnd && !e.altKey && !e.metaKey && (e.ctrlKey ? /^[dy]$/.test(e.key) : e.key === 'Enter' || e.key.length === 1)) keepRegion();
  const chord = chordOf({ key: e.key, ctrl: e.ctrlKey, meta: e.altKey || e.metaKey, shift: e.shiftKey });
  if (occurKey(chord ?? (e.key.length === 1 && !e.ctrlKey && !e.altKey && !e.metaKey ? e.key : null), e)) return;
  if (bufferListKey(chord ?? (e.key.length === 1 && !e.ctrlKey && !e.altKey && !e.metaKey ? e.key : null), e)) return;
  if (chord === 'RET' && keymap.pending() === '' && bufferMode() !== 'org' && editor.selectionStart === editor.selectionEnd) { e.preventDefault(); { const st = { k: 'fn', name: 'newline' }; lossageAdd(st); kmPush(st); } kmNewline(); return; } // RET outside Org starts a line indented like the one above
  if (e.key.length === 1 && !e.ctrlKey && !e.altKey && !e.metaKey && !e.isComposing && argDigit(e.key)) { e.preventDefault(); return; }
  if (chord === 'RET' && argValue(argState) !== null && keymap.pending() === '' && !inTable() && bufferMode() !== 'edmacro') { e.preventDefault(); { const st = { k: 'fn', name: 'newline' }; lossageAdd(st); kmPush(st); } invoke('org-return'); return; } // C-u 3 RET
  const edge = { Home: 'beginning-of-line', End: 'end-of-line' }[e.key];
  if (edge && !e.ctrlKey && !e.altKey && !e.metaKey && !e.shiftKey && keymap.pending() === '') { e.preventDefault(); goal = null; invoke(edge); return; }
  const arrow = { '<up>': 'previous-line', '<down>': 'next-line', '<left>': 'backward-char', '<right>': 'forward-char' }[chord];
  if (arrow && keymap.pending() === '' && argValue(argState) !== null) { e.preventDefault(); if (arrow.endsWith('-char')) goal = null; invoke(arrow); return; } // an arrow after C-u moves that often
  if (chord === 'RET' && keymap.pending() === '' && settingOn('org-return-follows-link') && bufferMode() === 'org' && editor.selectionStart === editor.selectionEnd && links.atLink()) { e.preventDefault(); links.openAtPoint(); return; }
  if (chord === 'RET' && keymap.pending() === '' && !inTable() && breakLine()) { e.preventDefault(); { const st = { k: 'fn', name: 'newline' }; lossageAdd(st); kmPush(st); } return; }
  if (keymap.pending() === '' && chord === 'S-RET' && !inTable()) { e.preventDefault(); message('Not in table data field', true); beep(); return; }
  if (keymap.pending() === '' && TABLE_ONLY.has(chord) && !inTable()) return; // elsewhere these keys do what they always did
  if (chord === 'RET' && keymap.pending() === '' && editor.value[editor.selectionStart] === undefined) return;
  if (chord === 'RET' && keymap.pending() === '' && editor.value[editor.selectionStart] === '\n') return; // at the end of the line RET stays a newline
  if (shiftSelectRefused(chord)) { e.preventDefault(); return; }
  if (/^C-S-<(left|right)>$/.test(chord) && kindAtCursor().kind !== 'heading') return; // off a heading they select by words
  if (HEADING_ONLY.has(chord) && !shiftArrowActs(chord)) return; // elsewhere the arrows select, as usual
  if ((chord === 'C-c' || chord === 'C-x' || (chord === 'C-v' && kmacro.chain !== 'view')) && keymap.pending() === '') return; // after C-x C-k C-v, C-v shows the macro before; else a keyboard's own C-c, C-x and C-v stay copy, cut and paste; the prefixes come from god-mode
  // DEL deletes an active region; with an argument it deletes that many characters; in a headline it keeps the tags aligned. Elsewhere the text area deletes as it always did.
  if (chord === 'DEL' && keymap.pending() === '' && cur && ((markOf().active && editor.selectionStart === editor.selectionEnd) || argValue(argState) !== null || (editor.selectionStart === editor.selectionEnd && kindAtCursor().kind === 'heading'))) { e.preventDefault(); { const st = { k: 'cmd', name: 'delete-backward-char' }; lossageAdd(st); kmPush(st); } invoke('delete-backward-char'); return; }
  if (diffKey(chord ?? (e.key.length === 1 && !e.ctrlKey && !e.altKey && !e.metaKey ? e.key : null), e)) return;
  if (!e.isComposing && !e.ctrlKey && !e.altKey && !e.metaKey && speedKey(e.key)) { e.preventDefault(); return; }
  if (chord) runChord(chord, e, false);
  else if (keymap.pending() && e.key.length === 1) runChord(e.key, e, false);
});

// What the keyboard sends the editor, for finding out why a key does not do what it should: a kind of line in the debug log.
function klog(...parts) { dlog(parts.join(' '), 'key'); }

/** Menu, Debug: Logging records what is ticked; Immediate answers at once and keeps nothing. */
/** How this start went, for Debug, Immediate, Startup; kept only while the app is open. */
const startup = { readyMs: null, kept: 0, opened: 0, skipped: [] };
async function startupLines() {
  const s = config.settings();
  const secrets = config.secrets();
  const saying = async (f) => { try { return await f(); } catch (e) { return `not known: ${e.message}`; } }; // a report is most needed when something fails
  let unsent = 0;
  for (const p of ['github', 'webdav']) if (providers[p]) unsent += (await providers[p].pending()).length;
  return startupReport({
    version: VERSION, shell: bridge?.info.version ?? null, platform: PLATFORM, agent: navigator.userAgent,
    worker: bridge ? null : navigator.serviceWorker?.controller ? 'yes' : 'no',
    started: new Date(performance.timeOrigin), readyMs: startup.readyMs,
    theme: theme(), dark: document.documentElement.dataset.theme === 'dark', view: newView(),
    capabilities: app.capabilities(), changed: Object.keys(s),
    init: { files: initResult.files ?? [], settings: Object.keys(initResult.settings ?? {}).length, at: initResult.at },
    storage: { files: await saying(async () => (await providers.local.list()).length), github: config.githubReady() ? `${s['github.owner']}/${s['github.repo']}, ${s['github.branch'] || 'main'}` : null, webdav: config.webdavReady() ? s['webdav.url'] : null, unsent, online: navigator.onLine },
    tabs: startup,
    secrets: { where: vault.where(), read: vault.read, moved: vault.moved, problem: vault.problem, key: await saying(() => vault.key()), saved: { 'GitHub token': !!secrets['github.token'], 'WebDAV password': !!secrets['webdav.password'], 'Syncing password': !!secrets['sync.password'] } },
  });
}
let debugTab = 'logging';
let ticksTop = 0; // how far the boxes of Logging are scrolled: ticking one draws the sheet again
let debugCheck = null; // 'layers' or 'startup', the one looked at last
let debugCount = 100;

/** The last Layers report: kept in memory only, never in the stored log, and made only when it is looked at. */
let layerReport = [];

/** Measures the live text area and highlight layer of the current file: sizes, fonts, and the first row where the two stop agreeing. */
function layerCheck() {
  const out = [];
  const hl = $('hl');
  if (!cur || editor.hidden) { layerReport = ['layer check: open a file in the Emacs view first']; return; }
  const num = (v) => Math.round(v * 100) / 100;
  const cs = (el) => getComputedStyle(el);
  const e = cs(editor);
  const l = cs(hl);
  const lh = parseFloat(e.lineHeight);
  out.push(`layer check: version ${VERSION}, devicePixelRatio ${window.devicePixelRatio}, window ${innerWidth}x${innerHeight}, main class "${$('main').className}"`);
  out.push(`editor: font ${e.fontSize} ${e.fontFamily}, line-height ${e.lineHeight}, white-space ${e.whiteSpace}, wrap ${editor.getAttribute('wrap')}, padding ${e.paddingTop} ${e.paddingLeft}, text-size-adjust ${e.webkitTextSizeAdjust ?? ''}`);
  out.push(`layer:  font ${l.fontSize} ${l.fontFamily}, line-height ${l.lineHeight}, white-space ${l.whiteSpace}, padding ${l.paddingTop} ${l.paddingLeft}, text-size-adjust ${l.webkitTextSizeAdjust ?? ''}`);
  const er = editor.getBoundingClientRect();
  const hr = hl.getBoundingClientRect();
  const rows = editor.value.split('\n').length;
  out.push(`rows in the text ${rows}, rows in the layer ${hl.children.length}; text area ${num(er.width)}x${num(er.height)}, layer ${num(hr.width)}x${num(hr.height)}, top difference ${num(er.top - hr.top)}, text area scrollTop ${editor.scrollTop}`);
  const pad = parseFloat(l.paddingTop);
  let seen = 0;
  let expect = pad;
  let first = null;
  for (const [i, kid] of [...hl.children].entries()) {
    const r = kid.getBoundingClientRect();
    const top = r.top - hr.top;
    if (!first && Math.abs(top - expect) > 0.5) first = { row: i, top: num(top), expect: num(expect) };
    if (Math.abs(r.height / lh - Math.round(r.height / lh)) * lh > 0.5 && seen < 8) { seen++; out.push(`row ${i + 1} is ${num(r.height)} px tall, not a whole number of ${num(lh)} px lines; its code points: ${[...kid.textContent.slice(0, 24)].map((c) => c.codePointAt(0).toString(16)).join(' ')}`); }
    expect = top + r.height;
  }
  out.push(first ? `the layer's rows stop being evenly stacked at row ${first.row + 1}: top ${first.top}, expected ${first.expect}` : 'the layer stacks its rows evenly');
  const link = hl.querySelector('.e-link');
  if (link) { const lr = link.getBoundingClientRect(); out.push(`first link: row top in the layer ${num(lr.top - hr.top)}, expected for its row ${num(pad + lh * [...hl.children].indexOf(link.parentElement))}`); }
  layerReport = out;
}

async function debugging(back) {
  const COUNTS = [25, 50, 100, 300];
  let started = null; // the Startup report, made while the sheet before it is still there: without a sheet for even a moment, the screen flashes
  const CHECKS = { layers: 'Whether the text and the colors drawn over it line up. Made when you look, never recorded.', startup: 'How this start went. Made when you look, never recorded, and without tokens or passwords.' };
  for (;;) {
    const logging = debugTab === 'logging';
    const on = logsOn();
    let lines;
    if (logging) lines = debugLines.slice(-debugCount).map((l) => l.line);
    else if (debugCheck === 'layers') { layerCheck(); lines = layerReport; } else lines = debugCheck === 'startup' ? started ?? await startupLines() : [];
    started = null;
    const act = await panel((sheet, close) => {
      const log = h('pre', { class: `debuglogtext${debugWraps() ? ' wraps' : ''}`, 'aria-label': logging ? 'Debug log' : 'Report' }, lines.length ? lines.join('\n') : logging ? '(nothing recorded yet)' : '(tap Layers or Startup)');
      const go = async (act, startup) => { if (startup) started = await startupLines(); if (sheet.isConnected) close(act); };
      const wrap = h('input', { type: 'checkbox', ...(debugWraps() ? { checked: '' } : {}), onchange: () => { config.update({ settings: { 'view.debugWrap': wrap.checked ? '' : 'false' } }); log.classList.toggle('wraps', wrap.checked); if (logging) log.scrollTop = log.scrollHeight; } });
      const tab = (name, label) => h('button', { role: 'tab', 'aria-selected': String(debugTab === name), onclick: () => go(`tab-${name}`, name === 'immediate' && debugCheck === 'startup') }, label);
      const check = (name, label) => h('button', { 'aria-pressed': String(debugCheck === name), onclick: () => go(`check-${name}`, name === 'startup') }, label);
      const count = h('select', { 'aria-label': 'Last lines', onchange: () => close(`count-${count.value}`) }, ...COUNTS.map((n) => h('option', { value: String(n), ...(n === debugCount ? { selected: '' } : {}) }, String(n))));
      const note = logging ? 'Ticking an item includes it in the log. Do the thing that fails, then come back here to copy the log.' : CHECKS[debugCheck] ?? 'These answer at once. Nothing is recorded.';
      const copy = h('button', { class: 'primary', disabled: !lines.length, onclick: async () => { try { await app.clipboard.write(lines.join('\n')); message(logging ? 'Copied the debug log' : 'Copied the report'); } catch { message('Could not copy to the clipboard', true); } } }, 'Copy');
      put(sheet, h('h2', {}, 'Debug'),
        h('div', { class: 'tabs2', role: 'tablist' }, tab('logging', 'Logging'), tab('immediate', 'Immediate')),
        h('p', { class: 'debugnote' }, note),
        logging
          ? withScrollbar(h('div', { class: 'pairs ticks' }, ...LOGS.map(([k, label]) => h('label', { class: 'tick' }, h('input', { type: 'checkbox', ...(on.includes(k) ? { checked: '' } : {}), onchange: () => close(`log-${k}`) }), label))), { top: ticksTop, moved: (y) => { ticksTop = y; } })
          : h('div', { class: 'pairs' }, check('layers', 'Layers'), check('startup', 'Startup')),
        h('div', { class: 'lastlines' }, h('label', { class: 'wrap' }, wrap, 'Wrap lines'), logging ? h('label', {}, 'Last lines', count) : null),
        log,
        h('div', { class: 'row' }, h('button', { disabled: !logging || !lines.length, onclick: () => close('clear') }, 'Clear'), copy),
        back ? h('div', { class: 'row' }, h('button', { onclick: () => close('back') }, `‹ ${back}`)) : null);
      if (logging) log.scrollTop = log.scrollHeight;
    }, { keep: 'debugging' });
    if (act === undefined) return;
    if (act === 'back') return 'back';
    const [what, value] = act.split('-');
    if (what === 'tab') debugTab = value;
    else if (what === 'check') debugCheck = value;
    else if (what === 'count') debugCount = Number(value);
    else if (what === 'log') config.update({ settings: { 'view.debugLog': LOGS.map(([k]) => k).filter((k) => logsOn().includes(k) !== (k === value)).join(' ') } });
    else if (what === 'clear') { debugLines.length = 0; saveDebugLog(); }
  }
}
for (const type of ['keydown', 'keyup', 'beforeinput', 'input', 'compositionstart', 'compositionupdate', 'compositionend']) {
  editor.addEventListener(type, (e) => {
    klog(type, e.key !== undefined ? `key=${e.key} code=${e.code} kc=${e.keyCode}` : '', e.inputType ? `type=${e.inputType}` : '', e.data !== undefined && e.data !== null ? `data=${JSON.stringify(e.data)}` : '',
      e.isComposing ? 'composing' : '', e.cancelable === false ? 'uncancelable' : '', `mods=${[e.ctrlKey && 'C', e.altKey && 'A', e.metaKey && 'M', e.shiftKey && 'S'].filter(Boolean).join('')}`,
      `pending=${keymap.pending()}`);
  }, true);
}

// Typed text and Backspace or Delete go into a macro that is being defined.
editor.addEventListener('input', (e) => {
  if (viewMode() !== 'text') return;
  const typed = (e.inputType === 'insertText' && e.data) || e.inputType === 'insertLineBreak' || e.inputType === 'insertParagraph';
  const text = e.inputType === 'insertText' ? e.data : '\n';
  const step = typed ? { k: 'ins', text } : e.inputType === 'deleteContentBackward' ? { k: 'del', n: -1 } : e.inputType === 'deleteContentForward' ? { k: 'del', n: 1 } : null;
  if (!step) return;
  lossageAdd(step);
  kmacro.chain = false;
  if (!kmRecording()) return;
  const last = kmacro.defining.steps.at(-1);
  if (step.k === 'ins' && last?.k === 'ins' && !last.answers) last.text += step.text; else kmPush(step);
  if (kmacro.inner?.one) kmacro.inner.end(true);
});

// An on-screen keyboard reports its letters as typed text, not as key presses. After a prefix such as
// C-c, such a letter is a key chord and not text to insert.
editor.addEventListener('beforeinput', (e) => {
  if (viewMode() !== 'text' || e.inputType !== 'insertText' || e.data?.length !== 1) return;
  if (keymap.pending() === '') { if (!e.isComposing && (argDigit(e.data) || speedKey(e.data) || typeRepeated(e.data))) e.preventDefault(); return; }
  const chord = chordOf({ key: e.data });
  e.preventDefault();
  runChord(chord ?? e.data, { preventDefault() {} }, true);
});

// Whether the on-screen keyboard is wanted while the god-mode pad is shown. The editor keeps focus either way.
const focusEditor = () => { if (document.activeElement !== editor) editor.focus({ preventScroll: true }); };

// When the keyboard is put away (Back, or its own close key), the pad's keyboard button goes back to off, so pressing a pad button does not raise it again.
// Without the pad the editor is left too, so a later tap on a button does not bring the keyboard back to the field that still holds the focus.
followViewport(window, (open) => {
  if (open) return;
  godControl.keyboard.closed();
}, (text) => dlog(text, 'key'), keyboardSize(localStorage));
/** A key from the god-mode pad: arrows move, and the others are chords. */
function pressKey(key, mods) {
    if (describing) { const chord = chordOf({ key, ...mods }); if (chord) describing.type(chord); return; }
    focusEditor();
    const plainArrow = key.startsWith('Arrow') && !mods.ctrl && !mods.meta;
    if (plainArrow && !mods.shift) {
      const command = { ArrowUp: 'previous-line', ArrowDown: 'next-line', ArrowLeft: 'backward-char', ArrowRight: 'forward-char' }[key];
      if (!VERTICAL.has(command)) goal = null;
      invoke(command);
      if ($('message').classList.contains('error')) beep();
      return;
    }
    const chord = chordOf({ key, ...mods });
    // Shift and an arrow from the god-mode pad: on a heading, or up and down on a timestamp, they are the Org keys, as from a keyboard.
    if (plainArrow && shiftSelectRefused(chord)) return;
    if (plainArrow && !(HEADING_ONLY.has(chord) && shiftArrowActs(chord))) { moveCursor(key, true); return; }
    if (chord) runChord(chord, { preventDefault() {} }, true);
}

// ---- God-mode and the keys. What god-mode is: app/ui/godcontrol.js. What it acts on: one target per view (app/ui/godtargets.js). Who gets a key: app/ui/keyrouter.js.
const commandLabel = (command) => PALETTE.find((e) => e.command === command)?.label ?? command;
const godInput = $('godinput');
const textTarget = createTextTarget({ keys: TEXT_KEYS, keymap, editor, mirror: $('mirror'), tint: $('godline'), h, focusPoint, focusEditor, pressKey, runChord, invoke, inTable,
  active: () => viewMode() === 'text' && !currentBuffer()?.kind });
const outlineTarget = createOutlineTarget({ onPaint: () => godControl.refresh(), tableField: (text, line, c) => table.fieldIndex(text, line, c)?.field ?? null, keys: TEXT_KEYS, keymap, motion: outlineMotion, root: $('outline'), analysis: () => cur.a, buffer: currentBuffer, setFolds: (id, folds) => session.setFolds(id, folds),
  stepFold, openArchived: () => openArchived(), message: (...a) => message(...a), beep: () => beep(), runCommand: (c) => runCommand(c),
  active: () => viewMode() === 'outline' && !currentBuffer()?.kind });
const infoTargets = {};
const infoTarget = (kind) => (infoTargets[kind] ??= createInfoTarget({ kind, reader: info, message: (...a) => message(...a), beep: () => beep() }));
/** The target of the view in front: the Info or Help tab, else the Text or Document view. */
const keyTarget = () => { const kind = currentBuffer()?.kind; return kind ? infoTarget(kind) : viewMode() === 'text' ? textTarget : outlineTarget; };
const godControl = createGodControl({
  els: { card: $('godcard'), button: $('godbtn'), pad: $('godpad'), editor, input: godInput }, store: localStorage,
  targets: () => [textTarget, outlineTarget, infoTarget('info'), infoTarget('help')], current: keyTarget, label: commandLabel,
  settings: { card: godCardOn }, message: (...a) => message(...a), busy: () => describing !== null || headingDrag.active(), // Escape ends these and does not turn god-mode on
  ignores: (e) => MODIFIER_KEYS.includes(e.key) || SOFT_KEYS.includes(e.key) || e.keyCode === 229,
  place: () => godPlace(), editField: () => runCommand('table-edit-field'),
  question: ({ sending }) => { const mb = mini.active(); return mb && $('layer').childElementCount === 0 ? createFieldTarget({ mb, fieldKeys, sending, message: (...a) => message(...a), beep: () => beep() }) : null; },
});
/** Whether the cursor, or in the Document view the tinted row, is in a table: when the pad shows its c` key. */
function godInTable() {
  const kind = currentBuffer()?.kind;
  if (kind === 'info' || kind === 'help') return false;
  if (viewMode() === 'outline') return outlineTarget.cell() !== null;
  const at = tableHere();
  return at !== null && cur.a.nodes[at.line]?.type === 'table-row'; // a rule line has no field to edit
}
/** What the pad's key is for where the cursor, or the tinted row, is: 'table', 'heading', 'act' (a checkbox, a source block or a #+ line that C-c C-c does something on), or null. */
function godPlace() {
  const kind = currentBuffer()?.kind;
  if (kind || bufferMode() !== 'org') return null;
  if (godInTable()) return 'table';
  const line = viewMode() === 'outline' ? godHead() : lineAt(cur.proj, focusPoint());
  if (line === null) return null;
  if (cur.a.heads.some((x) => x.line === line)) return 'heading';
  const row = currentBuffer().text.split('\n')[line] ?? '';
  if (cur.a.items.some((x) => x.line === line) && /^[ \t]*(?:[-+*]|\d+[.)])[ \t]+(?:\[@\d+\][ \t]+)?\[[ X-]\](?:[ \t]|$)/.test(row)) return 'act';
  return lineAction(line) ? 'act' : null;
}
const keys = createKeyRouter({
  overlay: () => $('layer').childElementCount > 0 || !$('findbar').hidden || /^(INPUT|SELECT|TEXTAREA)$/.test(document.activeElement?.tagName ?? '') && document.activeElement !== editor && document.activeElement !== godInput,
  view: () => { const kind = currentBuffer()?.kind; return kind ? { nativeKey: (e) => info.key(kind, e) } : null; },
});
keys.attach(godControl.routing);
new MutationObserver(() => keys.giveKeys()).observe($('layer'), { childList: true });
new MutationObserver(() => keys.giveKeys()).observe($('findbar'), { attributes: true, attributeFilter: ['hidden'] });

window.addEventListener('beforeunload', (e) => { if (session.unsavedIds().length) e.preventDefault(); });

// ---- Queued saves and the offline cache ----------------------------------------------------------------

async function sendQueued(asked = false) {
  let sent = 0;
  let serverError = null;
  const found = [];
  for (const p of ['github', 'webdav']) {
    if (!providers[p]) continue;
    try {
      const r = await providers[p].sync();
      sent += r.synced.length;
      for (const clash of r.conflicts) found.push({ p, clash });
      if (r.error) serverError = r.error;
    } catch (e) { failure(e); return; }
  }
  if (serverError) message(`${serverError}. Saves stay queued and are sent when the server answers`, true);
  else if (!sent && asked && found.length === 0) message('No saves are waiting');
  else if (sent) message(`Sent ${sent} saved ${sent === 1 ? 'file' : 'files'} to the server`);
  await updatePending();
  if (found.length > 0) await clashList(found);
  await updatePending();
}
window.addEventListener('online', () => sendQueued());
if (navigator.onLine) sendQueued();

// ---- Updates: a new version waits until the user taps Restart ------------------------------------------

/** @type {{ worker: any, version: string } | null} */
let waiting = null;
let restarting = false;

async function updateFound(worker) {
  waiting = { worker, version: await askVersion(worker) };
  message(`Version ${waiting.version} is ready. Menu, then Restart to update.`);
}

function restart() {
  restarting = true;
  waiting.worker.postMessage({ type: 'skip-waiting' });
}

if (!bridge && 'serviceWorker' in navigator) {
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (restarting) location.reload(); });
  navigator.serviceWorker.register('sw.js').then((registration) => {
    watchUpdates(registration, navigator.serviceWorker, (w) => updateFound(w).catch(failure));
    const look = () => registration.update().catch(() => {});
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') look(); });
    window.addEventListener('online', look);
    window.__serita = { look };
  }).catch(failure);
}

/** Looks at the open file in storage when you switch to it or come back to the app, and says what it found. A failed check stays quiet; saving reports a failure. */
let missedNotice = null;
const sourceLabel = (name) => providerLabel(parseName(name).provider);

async function checkChanged(id) {
  try {
    const b = session.state().buffers.find((x) => x.id === id);
    if (!b) return;
    const r = await session.check(id);
    const bar = staleBars.get(id);
    if (r === 'changed') { if (!bar && keptVersion.get(id) !== session.seen(id)) staleBars.set(id, { kind: 'changed' }); }
    else if (r === 'gone') { if (!bar && keptVersion.get(id) !== 'gone') staleBars.set(id, { kind: 'gone' }); }
    else if (r === 'same' && (bar?.kind === 'changed' || bar?.kind === 'gone')) staleBars.delete(id);
    renderChangeBar();
  } catch { /* offline or unreachable */ }
}

async function showChanges(id) {
  const b = session.state().buffers.find((x) => x.id === id);
  const bar = staleBars.get(id);
  let from = b.text;
  let to;
  if (bar?.kind === 'updated') { from = bar.before; to = b.text; }
  else if (bar?.kind === 'save') { if (bar.conflict.theirs === null) { message(`${b.title} is no longer in storage`, true); return; } to = bar.conflict.theirs; }
  else { const t = await session.theirs(id); if (!t) { message(`${b.title} is no longer in storage`, true); return; } to = t.text; }
  const temp = `buffer-content-${Array.from({ length: 6 }, () => 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789'[Math.floor(Math.random() * 62)]).join('')}`;
  leaveHere();
  session.openDiff(diffBufferText(b.name, b.title, from, to, currentTimeString(), temp));
}

/** Takes the stored copy, or `text` (a merge of it with the buffer), as the buffer. */
async function updateFromStore(id, text) {
  const b = session.state().buffers.find((x) => x.id === id);
  const before = b.text;
  const ok = await session.update(id, text);
  if (!ok) { message(`${b.title} is no longer in storage`, true); staleBars.set(id, { kind: 'gone' }); renderChangeBar(); return; }
  if (text === before) { staleBars.delete(id); renderChangeBar(); message('Merged: the text stays as it was'); return; }
  const mine = { kind: 'updated', before, verb: text === undefined ? 'Updated from' : 'Merged with' };
  staleBars.set(id, mine);
  setTimeout(() => { if (staleBars.get(id) === mine) { staleBars.delete(id); renderChangeBar(); } }, 30000);
  renderChangeBar();
}

/** The banner's Merge: every difference between this buffer and the newer stored copy is settled in a sheet, then the result is the buffer. */
async function mergeFromBar(id) {
  const b = session.state().buffers.find((x) => x.id === id);
  const bar = staleBars.get(id);
  let texts;
  if (bar?.kind === 'save') texts = { base: bar.conflict.base ?? '', mine: bar.conflict.mine, theirs: bar.conflict.theirs ?? '' };
  else {
    const t = await session.theirs(id);
    if (!t) { message(`${b.title} is no longer in storage`, true); return; }
    texts = { base: b.saved, mine: b.text, theirs: t.text };
  }
  const merged = await mergeTexts(b.name ?? b.title, texts);
  if (merged !== undefined) await updateFromStore(id, merged);
}

function keepMine(id) {
  const bar = staleBars.get(id);
  keptVersion.set(id, bar?.kind === 'gone' ? 'gone' : session.seen(id));
  staleBars.delete(id);
  renderChangeBar();
}

async function overwriteStore(id) {
  const bar = staleBars.get(id);
  staleBars.delete(id);
  renderChangeBar();
  session.settle(bar.conflict, bar.conflict.mine);
  await saveBuffer(id);
}

function renderChangeBar() {
  const el = $('changebar');
  const id = session.state().current;
  const b = session.state().buffers.find((x) => x.id === id);
  const bar = staleBars.get(id);
  if (!b || !bar || !b.name) { el.hidden = true; el.replaceChildren(); return; }
  const where = sourceLabel(b.name);
  const btn = (label, fn, aria) => h('button', { 'aria-label': aria ?? label, onclick: fn }, label);
  const gone = bar.kind === 'gone' || (bar.kind === 'save' && bar.conflict.theirs === null);
  const text = bar.kind === 'updated' ? `${bar.verb} ${where}` : gone ? `Removed from ${where}` : bar.kind === 'save' ? `Not saved: newest in ${where}` : `Newest in ${where}`;
  const buttons = bar.kind === 'updated' ? [btn('Undo', () => { stepHistory('undo'); staleBars.delete(id); renderChangeBar(); }), btn('Diffs', () => showChanges(id))]
    : gone ? [bar.kind === 'save' ? btn('Recreate', () => overwriteStore(id)) : null, btn('Keep', () => keepMine(id))]
    : [btn('Diffs', () => showChanges(id)), btn('Merge', () => mergeFromBar(id))];
  // Quiet green after an update; amber while a newer copy waits; red when the file is gone or a save was refused. The bar stays until a button is tapped, and the button that settles it is solid white.
  el.className = bar.kind === 'updated' ? 'done' : bar.kind === 'save' || gone ? 'alert' : 'newer';
  el.hidden = false;
  const main = bar.kind === 'updated' ? null : gone ? (bar.kind === 'save' ? 'Recreate' : 'Keep') : 'Merge';
  const kids = buttons.filter(Boolean);
  for (const k of kids) if (k.textContent === main) k.classList.add('main');
  el.replaceChildren(h('span', { class: 'i', 'aria-hidden': 'true' }, sign(bar.kind === 'updated' ? '✓' : '⚠')), h('span', { class: 't' }, text), ...kids);
}

// A file changed by another tab of the app is checked at once; this tab's own saves are not.
const watching = new Map();
session.subscribe(() => {
  const open = new Map(session.state().buffers.filter((b) => b.name).map((b) => [b.id, b.name]));
  for (const [id, w] of watching) if (open.get(id) !== w.name) { w.off(); watching.delete(id); }
  for (const [id, name] of open) if (!watching.has(id)) watching.set(id, { name, off: app.storage.watch(name, (_n, external) => { if (external) checkChanged(id); }) });
});
/** The folder a file picked from the device tangles into: asked once, then remembered for that file. Files in a folder you chose tangle beside themselves, as in Emacs. */
const TANGLE_FOLDERS = 'serita.tangleFolders';
async function tangleFolder(file) {
  const known = JSON.parse(localStorage.getItem(TANGLE_FOLDERS) ?? '{}');
  if (known[file]) return `${known[file]}/`;
  message(`${file} has no folder beside it: choose the folder to tangle into`);
  const label = await app.files.pickFolder();
  if (!label) throw new Error('No folder chosen to tangle into');
  localStorage.setItem(TANGLE_FOLDERS, JSON.stringify({ ...known, [file]: label }));
  return `${label}/`;
}

/** What other apps hand to the shell: a file to open ("Open with Serita") and text shared to Serita, which starts a capture with it as %i. */
async function takeIncoming() {
  for (const item of await app.incoming.take()) {
    try {
      if (item.kind === 'open') await visitFile(formatName('device', item.path));
      else if (item.kind === 'share') await capture(undefined, item.text);
    } catch (e) { failure(e); }
  }
}
if (app.incoming) { app.incoming.onArrive(takeIncoming); takeIncoming(); }

/** Opens a file from its saved copy; storage is looked at afterward, and a newer copy is loaded (or reported) as for any file. */
async function openFile(name) {
  const r = await session.openFile(name);
  if (r.ok && r.opened) checkChanged(r.id);
  return r;
}
const checkCurrent = () => { const c = session.state().current; if (c !== null) checkChanged(c); };
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible') return;
  if (missedNotice) { message(missedNotice); missedNotice = null; }
  checkCurrent();
});
window.addEventListener('online', checkCurrent);

// Reopen what was open before the reload, then keep a copy of the open buffers as they change.
const SESSION_KEY = 'serita.session';
let restoring = true;
function saveSession() {
  if (restoring) return;
  try {
    if (restoreOn() && session.state().buffers.length > 0) localStorage.setItem(SESSION_KEY, JSON.stringify(restartCopy(session.snapshot())));
    else localStorage.removeItem(SESSION_KEY);
  } catch (e) { failure(e); }
}
/** The snapshot as it is kept for a restart: no decrypted text. Entries decrypted here go back to their armored message (edits made since are not kept), and a draft of a .gpg file is not kept at all. */
function restartCopy(snap) {
  const kept = session.state().buffers.filter((b) => !b.kind && b.mode !== 'edmacro');
  return { ...snap, buffers: snap.buffers.map((e, i) => {
    // The undo steps of an encrypted file would hold its decrypted text, so they are not kept
    if (e.name !== null && /\.gpg$/i.test(e.name)) { const { draft, history, ...rest } = e; return rest; }
    const recs = decryptedHere.get(kept[i]?.id);
    if (recs) { const { history, ...rest } = e; return e.draft === undefined ? rest : { ...rest, draft: withoutDecrypted(e.draft, recs) }; }
    return e;
  }) };
}
let saveTimer = null;
session.subscribe(() => { clearTimeout(saveTimer); saveTimer = setTimeout(saveSession, 400); });
config.onChange(() => { clearTimeout(saveTimer); saveTimer = setTimeout(saveSession, 0); });
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') saveSession(); });

// ---- Running the init file --------------------------------------------------------------------------------------------------------

const initName = () => config.settings()['serita-init-file'] ?? '';
const trustList = () => JSON.parse(localStorage.getItem(INIT_TRUST) ?? '{}');
const pathOf = (name) => parseName(name).path;

/** A file the init file runs is code: it runs when its name and content are the ones you ran before, else you read it and decide. */
async function askTrust(name, hash, text) {
  const known = trustList();
  if (known[name] === hash) return true;
  const run = await panel((sheet, close) => {
    put(sheet, h('h2', {}, 'Run init file?'),
      h('p', {}, `${name} ${known[name] ? 'has changed since you last ran it' : 'has not run here before'}. It runs as code. Read it first.`),
      h('textarea', { rows: 8, readonly: 'readonly', spellcheck: 'false', class: 'mono', 'aria-label': 'The file' }, text),
      h('div', { class: 'row' }, h('button', { onclick: () => close(false) }, 'Skip'), h('button', { class: 'primary', onclick: () => close(true) }, 'Run')));
  });
  if (!run) return false;
  localStorage.setItem(INIT_TRUST, JSON.stringify({ ...known, [name]: hash }));
  return true;
}

const problemsOf = (r) => r.report.filter((x) => x.kind !== 'kept');
const reportLine = (x) => (x.kind === 'kept' ? x.message : `${pathOf(x.file)}${x.line ? `, line ${x.line}` : ''}: ${x.message}`);

/** Settings an init file gives only the value they start with; the tool row changes them afterwards, as the toggle commands do in Emacs. */
const STARTUP_ONLY = ['view.lineNumbers'];

function setInit(r) {
  const startup = Object.fromEntries(STARTUP_ONLY.filter((k) => k in r.settings).map((k) => [k, r.settings[k]]));
  if (Object.keys(startup).length) { r = { ...r, settings: Object.fromEntries(Object.entries(r.settings).filter(([k]) => !(k in startup))) }; config.update({ settings: startup }); }
  initResult = r;
  resetUserCompare();
  defineFunctions(r.functions ?? '');
  if (r === EMPTY_INIT) localStorage.removeItem(INIT_RESULT); else localStorage.setItem(INIT_RESULT, JSON.stringify(r));
  render();
}

/** Runs the init file named in Settings and applies what it sets. When the file itself cannot be read or run, the last run stays. */
async function runInit() {
  const file = initName();
  if (!file) { setInit(EMPTY_INIT); return; }
  const r = await loadInit({ file, read: async (n) => { let f; try { f = await app.storage.read(n); } catch (e) { throw new Error(e.status === 401 ? 'GitHub rejected the token (401); it may have expired. Check Settings, GitHub' : e.message); } if (!f) throw new Error('not found'); return f.text; }, trusted: askTrust });
  if (r.files.length === 0) { message(`Init file not run: ${reportLine(r.report[0])}`, true); return; }
  setInit({ ...r, at: Date.now() });
  const n = problemsOf(r).length;
  message(`Init file: ${r.files.length} ${r.files.length === 1 ? 'file' : 'files'}, ${Object.keys(r.settings).length} settings${n ? `, ${n} ${n === 1 ? 'problem' : 'problems'}` : ''}`, n > 0);
}

/** Settings, Emacs, Init file. */
async function initFileDialog() {
  let again = true;
  while (again) {
    again = false;
    const v = await panel((sheet, close) => {
      const input = h('input', { value: initName(), autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', 'aria-label': 'Init file', placeholder: 'github:org/init.el' });
      input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); close(input.value.trim()); } });
      const lines = initResult.report.map((x) => h('div', { class: `report${x.kind === 'kept' ? ' kept' : ''}` }, reportLine(x)));
      const n = problemsOf(initResult).length;
      put(sheet, h('h2', {}, 'Init file'),
        h('p', {}, 'A Lisp file run at startup, as a storage name such as github:org/init.el. It can load other files.'), input,
        initResult.at ? h('p', {}, `Last run: ${initResult.files.length} ${initResult.files.length === 1 ? 'file' : 'files'}, ${Object.keys(initResult.settings).length} settings${n ? `, ${n} ${n === 1 ? 'problem' : 'problems'}` : ''}`) : null,
        h('div', { class: 'list' }, lines, initName() ? h('button', { class: 'item', onclick: () => close(RELOAD) }, h('span', {}, 'Reload now'), metaOf('›')) : null),
        h('div', { class: 'row' }, h('button', { onclick: () => close(undefined) }, '‹ Emacs'), h('button', { onclick: () => close(RESET) }, 'Reset'), h('button', { class: 'primary', onclick: () => close(input.value.trim()) }, 'Save')));
      input.focus();
    });
    if (v === undefined) return;
    if (v === RESET) { config.update({ settings: { 'serita-init-file': '' } }); setInit(EMPTY_INIT); message('No init file'); return; }
    if (v !== RELOAD) config.update({ settings: { 'serita-init-file': v } });
    try { await runInit(); } catch (e) { failure(e); }
    again = true;
  }
}
const RELOAD = Symbol('reload');

async function startSession() {
  let saved = null;
  try { saved = restoreOn() ? JSON.parse(localStorage.getItem(SESSION_KEY) ?? 'null') : null; } catch (e) { failure(e); }
  const r = saved ? await session.restore(saved) : { opened: 0, skipped: [] };
  Object.assign(startup, { readyMs: performance.now(), kept: r.opened + r.skipped.length, opened: r.opened, skipped: r.skipped });
  if (r.opened === 0) {
    // The first time the app opens, the examples are offered.
    let first = false;
    try { first = localStorage.getItem('serita.samples') === null; localStorage.setItem('serita.samples', 'seen'); } catch { /* storage is unavailable */ }
    const file = first ? await askSample() : undefined;
    if (file) await openSample(file); else session.newScratch();
  }
  restoring = false;
  clockAway.watch();
  syncSoon().catch(failure);
  // A day later the calendar's "today" items are another day's: sync again when the app is resumed or left open past midnight, so the old ones are cleared.
  const dayChanged = () => calendarDay !== null && todayDate().getTime() !== calendarDay;
  document.addEventListener('visibilitychange', () => { if (!document.hidden && dayChanged()) syncSoon('calendar').catch(failure); });
  setInterval(() => { if (!document.hidden && dayChanged()) syncSoon('calendar').catch(failure); }, 60000);
  saveSession();
  // The files were opened from their saved copies; storage is looked at now, without holding anything up.
  for (const b of session.state().buffers) if (b.name) checkChanged(b.id);
  message(r.skipped.length ? `Could not reopen ${r.skipped.join(', ')}` : r.opened > 0 ? 'Reopened your files' : 'Welcome to Serita', r.skipped.length > 0);
  if (vault.problem) message(vault.problem, true);
}
applyTheme(); // the colors are set before any file is read
await startSession();
updatePending().catch(failure);
runInit().catch(failure);
