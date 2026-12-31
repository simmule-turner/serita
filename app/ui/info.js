// The Info reader screen: a manual's node with its links, menu and the moves of Emacs's Info (keys, buttons and swipes).
import { INFO_KEYS, createReader, nodeText } from '../../core/info.js';
import { MANUALS } from '../../core/manuals.js';
import { chordOf, createKeymap } from './keys.js';
import { emacsRegexp } from '../../core/regexp.js';

const MARKS = 'serita.info.bookmarks';
const PLACE = 'serita.info.place.';
const savedPlace = (kind) => { try { return JSON.parse(localStorage.getItem(PLACE + kind) ?? 'null'); } catch { return null; } };
const NAMES = { ' ': 'SPC', Enter: 'RET', Backspace: 'DEL', Tab: 'TAB', Escape: 'ESC' };
const quote = (s) => s.replace(/[\\.*+?[^$]/g, '\\$&');
const bookmarks = () => { try { return JSON.parse(localStorage.getItem(MARKS) ?? '[]'); } catch { return []; } };
const saveBookmarks = (list) => localStorage.setItem(MARKS, JSON.stringify(list));

/**
 * @param {{ h: Function, panel: Function, put: Function, swipe: (f: (dir: number) => void) => object, message: (s: string, bad?: boolean) => void }} ui
 */
export function createInfo(ui) {
  const { h, panel, put, swipe, message } = ui;
  const views = {};
  /** The manuals the person added, by title: { file, title, ... }. They are read when the app starts, so the reader may open before they are there. */
  let added = [];
  const everyReader = (f) => { for (const v of Object.values(views)) f(v.reader); };
  const loaded = ui.manuals.load().then(({ manuals, failed }) => {
    added = manuals;
    everyReader((r) => added.forEach((m) => r.add(m)));
    views.info?.resume();
    if (failed.length) message(`Cannot read the added manual ${failed.join(', ')}`, true);
  }).catch((e) => message(`Cannot read the added manuals: ${e.message}`, true));
  /** Adds a manual from its files; the name is that of the file, with a number when Serita has a manual of that name. Resolves with the manual, or null when the person keeps the one that is there. */
  async function addManual(files) {
    await loaded;
    const m = { ...ui.manuals.from(files), added: true };
    if (MANUALS.some((x) => x.file === m.file)) m.file = `${m.file}<2>`;
    if (added.some((x) => x.file === m.file) && !(await ui.confirm('Replace the manual?', `${m.file} is added already.`, 'Replace'))) return null;
    await ui.manuals.keep(m.file, files);
    added = [...added.filter((x) => x.file !== m.file), m].sort((a, b) => a.title.localeCompare(b.title));
    everyReader((r) => r.add(m));
    return m;
  }
  async function removeManual(m) {
    if (!(await ui.confirm('Remove the manual?', `${m.title} is taken out of Serita. The file it came from stays.`, 'Remove'))) return false;
    await ui.manuals.remove(m.file);
    added = added.filter((x) => x !== m);
    everyReader((r) => r.drop(m.file));
    for (const v of Object.values(views)) v.redraw();
    return true;
  }

  /** Shows a filtered list in a sheet and returns the chosen value, or the text typed when `free` is set and nothing in the list is chosen. */
  const pick = ({ title, items, placeholder, free = false, empty = 'Nothing matches.', extra = null, first = '' }) => panel((sheet, close) => {
    const input = h('input', { value: first, placeholder, autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', 'aria-label': title });
    const list = h('div', { class: 'list' });
    const fill = () => {
      const words = input.value.toLowerCase().split(/\s+/).filter(Boolean);
      const shown = items.filter((it) => words.every((w) => `${it.label} ${it.meta ?? ''}`.toLowerCase().includes(w)));
      list.replaceChildren(...(shown.length ? shown.slice(0, 200).map((it) => h('button', { class: 'item', style: it.indent ? `padding-left:${12 + it.indent * 14}px` : null, onclick: () => close({ value: it.value }) },
        h('span', {}, it.label), it.meta ? h('span', { class: 'meta' }, it.meta) : null)) : [h('p', { class: 'none' }, empty)]));
    };
    input.addEventListener('input', fill);
    input.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter') return;
      e.preventDefault();
      const exact = items.find((it) => it.label.toLowerCase() === input.value.trim().toLowerCase());
      const only = items.filter((it) => input.value.trim() && it.label.toLowerCase().includes(input.value.trim().toLowerCase()));
      if (exact) close({ value: exact.value }); else if (only.length === 1 || (only.length && !free)) close({ value: only[0].value }); else if (free && input.value.trim()) close({ text: input.value.trim() });
    });
    fill();
    put(sheet, h('h2', {}, title), input, list, h('div', { class: 'row' }, extra, h('button', { onclick: () => close(undefined) }, 'Close')));
    input.focus();
  });

  /** One reader in a tab: its own place and history. `kind` is 'info' (the manuals) or 'help' (the entry of a command, key or variable). */
  function build(kind) {
    const reader = createReader(MANUALS);
    added.forEach((m) => reader.add(m));
    let wanted = null; // the place Info was left at, in a manual that is not read yet
    let started = false;
    let current = -1; // the reference that TAB is on
    let links = [];
    let marks = null;
    let opened = null; // the node the Help of a setting's sheet opened
    const sheet = h('div', { class: `infoview info ${kind}` });
    const close = () => ui.closeTab(kind);
    const nodeItems = (m = reader.manual) => m.nodes.map((n) => ({ label: n.name, value: { file: m.file, node: n.name }, indent: n.level }));
    /** Goes to the entry of a command or setting: its index entry, or else the first node of the Guide that names it. Returns false when there is none. */
    function helpFor(term) {
      const names = [].concat(term).filter(Boolean);
      for (const t of names) if (reader.lookup(t)) return true;
      for (const t of names) {
        reader.goto('serita', 'Top', { record: false });
        if (reader.search(quote(t))) return true;
      }
      return false;
    }


    // A swipe left goes to the next node and a swipe right to the previous one; one that starts on a wide example or table scrolls that instead.
    const body = h('div', { class: 'abody ibody', ...swipe((dir) => { if (dir > 0 ? reader.next() : reader.prev()) { current = -1; draw(); body.scrollTop = 0; } }, (el) => { const w = el.closest?.('.ipre, .itable'); return !!w && w.scrollWidth > w.clientWidth; }) });
    const trail = h('div', { class: 'itrail' });
    const footButton = (label, name) => h('button', { onclick: () => commands[name]() }, label);
    const prevButton = footButton('Prev', 'Info-prev');
    const upButton = footButton('Up', 'Info-up');
    const nextButton = footButton('Next', 'Info-next');
    const backButton = footButton('Back', 'Info-history-back');
    const go = (fn) => { if (fn()) { current = -1; draw(); body.scrollTop = 0; } else message('No such node', true); };
    const act = (to) => {
      const r = reader.follow(to);
      if (r.error) { message(r.error, true); return; }
      if (r.bad) { message(`Info does not follow ${r.bad}`, true); return; }
      if (r.run) { ui.run(r.run); return; }
      if (r.open) { ui.openExample(r.open); return; }
      if (r.url) { window.open(r.url, '_blank', 'noopener'); return; }
      current = -1; draw(); body.scrollTop = 0;
    };
    /** A link inside a line of text; a button would not break across lines, and what follows it would start a new one. */
    const link = (props, text) => h('span', { class: 'ilink', role: 'button', tabindex: '0', ...props }, text);
    const linkEl = (seg) => link({ onclick: () => act(seg.to) }, seg.text);
    const inline = (segs) => segs.map((s) => (s.t === 'link' ? register(linkEl(s), s.to) : s.t === 'code' ? h('code', {}, s.text) : s.t === 'bold' ? h('b', {}, s.text) : s.t === 'italic' ? h('i', {}, s.text) : s.text));
    const register = (el, to) => { links.push({ el, to }); return el; };
    const block = (b) => {
      if (b.type === 'p') return h('p', {}, ...inline(b.segs));
      if (b.type === 'pre') return h('pre', { class: b.text.includes('\n') ? 'ipre' : 'ipre one' }, b.text);
      if (b.type === 'table') return h('div', { class: 'itable' }, h('table', {}, h('tbody', {}, ...b.rows.map((r, i) => h('tr', {}, ...r.map((c) => h(i < b.head ? 'th' : 'td', {}, ...inline(c))))))));
      return h(b.ordered ? 'ol' : 'ul', { class: 'ilist' }, ...b.items.map((it) => h('li', {}, it.term ? h('b', {}, ...inline(it.term), ' ') : null, ...inline(it.segs), ...it.blocks.map(block))));
    };
    /** Lines shown above the entry of the node a describe command opened (a value, or the key that runs it). */
    let notes = null;
    const draw = () => {
      links = [];
      const n = reader.node;
      const m = reader.manual;
      if (started) try { localStorage.setItem(PLACE + kind, JSON.stringify({ file: m.file, node: n.name })); } catch { /* storage may be unavailable */ }
      // The header line as Info writes it; only the names of nodes are links
      const ref = (label, name) => (name ? [`, ${label}: `, register(link({ 'aria-label': `${label}: ${name}`, onclick: () => go(() => reader.goto(m.file, name)) }, name), { node: name, file: m.file })] : []);
      trail.replaceChildren(`File: ${m.file}.info, Node: ${n.name}`, ...ref('Next', n.next), ...ref('Prev', n.prev), ...ref('Up', n.up));
      for (const [b, to] of [[prevButton, n.prev], [upButton, n.up], [nextButton, n.next]]) b.disabled = !to;
      backButton.disabled = reader.position === 0 && !(opened && reader.at.file === opened.file && reader.at.node === opened.node);
      const items = n.menu.filter((e) => e.name).slice(0, 9);
      const menu = n.menu.length ? [h('h3', {}, 'Menu'), h('div', { class: 'imenu' }, ...n.menu.map((e) => (e.name ? register(h('button', { class: 'item', onclick: () => act({ node: e.name, file: e.file ?? m.file }) },
        h('span', {}, `${items.indexOf(e) < 9 ? `${items.indexOf(e) + 1}  ` : ''}${e.label ?? e.name}`), h('span', { class: 'meta' }, e.desc)), { node: e.name, file: e.file ?? m.file }) : h('p', { class: 'imenunote' }, e.comment))))] : [];
      const note = notes && notes.file === m.file && notes.node === n.name ? [h('div', { class: 'inote' }, ...notes.lines.map((l) => h('p', {}, l)))] : [];
      body.replaceChildren(h('h2', { class: 'ititle' }, n.level === 0 ? m.title : n.title), ...note, ...n.blocks.map(block), ...menu);
      if (marks) { highlight(body, marks); }
      row = 0;
      paintGod();
      if (started) ui.moved(); // the mode line names the node
    };
    const highlight = (root, pattern) => {
      let re; try { re = emacsRegexp(pattern, !/[A-Z]/.test(pattern)); } catch { return; }
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      const texts = []; while (walker.nextNode()) texts.push(walker.currentNode);
      for (const t of texts) {
        re.lastIndex = 0; const s = t.data; let at = 0; const parts = []; let x;
        while ((x = re.exec(s)) && parts.length < 100) { if (x[0] === '') { re.lastIndex++; continue; } parts.push(s.slice(at, x.index), h('mark', {}, x[0])); at = x.index + x[0].length; }
        if (parts.length) { parts.push(s.slice(at)); t.replaceWith(...parts.map((p) => (typeof p === 'string' ? document.createTextNode(p) : p))); }
      }
    };
    const selectLink = (step) => {
      if (!links.length) return;
      current = (current + step + links.length) % links.length;
      links.forEach((l, i) => l.el.classList.toggle('on', i === current));
      links[current].el.scrollIntoView({ block: 'nearest' });
    };

    // --- the god-mode cursor: one row of the node is current, tinted, and the keys of the reader act on it
    let row = 0;
    const ROWS = '.ititle, .inote p, :scope > p, :scope > pre, tr, :scope > h3, :scope > ul, :scope > ol, li, .imenu .item';
    const rows = () => [...body.querySelectorAll(ROWS)].filter((e) => !e.matches('ul, ol'));
    /** Tints the current row while god-mode is on and this tab is in front; TAB and RET then start from the first link of the row. */
    const paintGod = (on = ui.godOn?.()) => {
      for (const e of body.querySelectorAll('.godcur')) e.classList.remove('godcur');
      if (!on || !ui.isShown(kind)) return;
      const all = rows();
      row = Math.max(0, Math.min(all.length - 1, row));
      const el = all[row];
      if (!el) return;
      el.classList.add('godcur');
      const at = links.findIndex((l) => l.el === el || el.contains(l.el));
      current = at;
      links.forEach((l, i) => l.el.classList.toggle('on', i === current));
      el.scrollIntoView({ block: 'nearest' });
    };
    const moveRow = (by) => { row += by; paintGod(true); };
    /** After a page scroll the current row is the first one in view. */
    const rowInView = () => { const top = body.getBoundingClientRect().top; const i = rows().findIndex((e) => e.getBoundingClientRect().bottom > top + 1); row = Math.max(0, i); paintGod(true); };

    // --- the sheets the moves open
    const gotoNode = async () => {
      const r = await pick({ title: 'Go to node', items: nodeItems(), placeholder: 'Node, or (manual)Node', free: true });
      if (!r) return;
      if (r.value) { reader.goto(r.value.file, r.value.node); marks = null; draw(); body.scrollTop = 0; return; }
      const m = /^\(([^)]+)\)(.*)$/.exec(r.text);
      if (!reader.goto(m ? m[1] : reader.at.file, (m ? m[2].trim() : r.text) || 'Top')) message(`No such node: ${r.text}`, true); else { marks = null; draw(); body.scrollTop = 0; }
    };
    const menuSheet = async () => {
      const n = reader.node;
      if (!n.menu.length) { message('No menu in this node', true); return; }
      const r = await pick({ title: 'Menu', items: n.menu.filter((e) => e.name).map((e) => ({ label: e.label ?? e.name, meta: e.desc, value: e })), placeholder: 'Menu item' });
      if (r) act({ node: r.value.name, file: r.value.file ?? reader.at.file });
    };
    const indexSheet = async () => {
      const r = await pick({ title: 'Index', items: reader.indexTerms().map((t) => ({ label: t, value: t })), placeholder: 'Topic' });
      if (r) { if (reader.lookup(r.value)) { marks = null; draw(); body.scrollTop = 0; } else message(`No index entry for ${r.value}`, true); }
    };
    const searchSheet = async (caseSensitive = false) => {
      const text = await panel((sheet2, close2) => {
        const input = h('input', { value: marks ?? '', placeholder: 'Regexp', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', 'aria-label': 'Search' });
        input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); close2(input.value); } });
        put(sheet2, h('h2', {}, caseSensitive ? 'Search, matching case' : 'Search'), h('p', {}, caseSensitive ? 'Emacs regexp. Capital and small letters differ.' : 'Emacs regexp. Ignores case unless you type a capital.'), input,
          h('div', { class: 'row' }, h('button', { onclick: () => close2(undefined) }, 'Close'), h('button', { onclick: () => close2({ list: input.value }) }, 'List'), h('button', { class: 'primary', onclick: () => close2(input.value) }, 'Search')));
        input.focus();
      });
      if (text === undefined || text === '') return;
      if (text.list !== undefined) {
        if (text.list === '') return;
        try {
          const found = reader.searchAll(text.list, { caseSensitive });
          if (!found.length) { message(`Search failed: "${text.list}"`, true); return; }
          const pickd = await pick({ title: `${found.length} ${found.length === 1 ? 'node' : 'nodes'}`, items: found.map((r) => ({ label: r.node, meta: `${r.count}`, value: r.node })), placeholder: 'Filter' });
          if (pickd) { marks = text.list; go(() => reader.goto(reader.at.file, pickd.value)); }
        } catch (e) { message(e.message, true); }
        return;
      }
      try {
        const r = reader.search(text, { caseSensitive });
        if (!r) { message(`Search failed: "${text}"`, true); return; }
        marks = text; draw(); body.scrollTop = 0;
        if (r.wrapped) message('Wrapped');
      } catch (e) { message(e.message, true); }
    };
    const historySheet = async () => {
      const past = reader.history();
      const r = await pick({ title: 'History', items: past.map((a, i) => ({ label: a.node, meta: a.file, value: a, i })).reverse(), placeholder: 'Filter' });
      if (r) go(() => reader.goto(r.value.file, r.value.node));
    };
    const contentsSheet = async () => {
      const r = await pick({ title: reader.manual.title, items: nodeItems(), placeholder: 'Filter' });
      if (r) go(() => reader.goto(r.value.file, r.value.node));
    };
    const manualsSheet = async () => {
      await loaded;
      const what = await panel((sheet2, close2) => {
        const row = (m) => h('button', { class: 'item', onclick: () => close2({ go: m.file }) }, h('span', {}, m.title), h('span', { class: 'meta' }, m.added ? `${m.file} · added` : m.file));
        put(sheet2, h('h2', {}, 'Manuals'), h('div', { class: 'list' }, ...[...MANUALS].sort((a, b) => a.title.localeCompare(b.title)).map(row), ...added.map(row)),
          h('div', { class: 'row' }, h('button', { onclick: () => close2('back') }, '‹ Info'), h('button', { disabled: added.length ? null : 'disabled', onclick: () => close2('remove') }, 'Remove'), h('button', { onclick: () => close2('add') }, 'Add')));
      });
      if (what === undefined) return;
      if (what === 'back') { await more(); return; }
      if (what === 'remove') {
        const m = await panel((sheet2, close2) => put(sheet2, h('h2', {}, 'Remove a manual'),
          h('div', { class: 'list' }, ...added.map((x) => h('button', { class: 'item', onclick: () => close2(x) }, h('span', {}, x.title), h('span', { class: 'meta' }, x.file)))),
          h('div', { class: 'row' }, h('button', { onclick: () => close2('back') }, '‹ Manuals'))));
        if (m === undefined) return;
        if (m !== 'back') await removeManual(m);
        await manualsSheet();
        return;
      }
      if (what === 'add') {
        const files = await ui.chooseManual();
        if (files === undefined) return;
        if (files === null) { await manualsSheet(); return; }
        try { const m = await addManual(files); if (m) { go(() => reader.goto(m.file, 'Top')); message(`Added ${m.title}`); } } catch (e) { message(e.message, true); }
        return;
      }
      go(() => reader.goto(what.go, 'Top'));
    };
    const bookmarkSheet = async () => {
      const r = await panel((sheet2, close2) => {
        const list = bookmarks();
        const rows = list.length ? list.map((b, i) => h('div', { class: 'item' },
          h('button', { class: 'grow', onclick: () => close2({ go: b }) }, h('span', {}, b.node), h('span', { class: 'meta' }, b.file)),
          h('button', { 'aria-label': `Remove ${b.node}`, onclick: () => { list.splice(i, 1); saveBookmarks(list); close2({ again: true }); } }, '×'))) : [h('p', { class: 'none' }, 'No bookmarks yet.')];
        put(sheet2, h('h2', {}, 'Bookmarks'), h('div', { class: 'list' }, ...rows),
          h('div', { class: 'row' }, h('button', { onclick: () => close2(undefined) }, 'Close'), h('button', { class: 'primary', onclick: () => close2({ add: true }) }, 'Add this node')));
      });
      if (!r) return;
      if (r.add) { const list = bookmarks(); const a = reader.at; if (!list.some((b) => b.file === a.file && b.node === a.node)) { list.push({ ...a }); saveBookmarks(list); } message(`Bookmark set: ${a.node}`); return; }
      if (r.again) return bookmarkSheet();
      go(() => reader.goto(r.go.file, r.go.node));
    };
    const more = async () => {
      const what = await panel((sheet2, close2) => {
        const row = (label, key, value) => h('button', { class: 'item', onclick: () => close2(value) }, h('span', {}, label), h('span', { class: 'meta' }, key));
        put(sheet2, h('h2', {}, 'Info'), h('div', { class: 'list' }, row('Bookmarks', 'C-x r b', 'bookmarks'), row('Contents', 'T', 'contents'), row('History', 'L', 'history'), row('Manuals', 'd', 'manuals'), row('Menu', 'm', 'menu'), row('Search', 's', 'search')),
          h('div', { class: 'row' }, h('button', { onclick: () => close2(undefined) }, 'Close')));
      });
      if (what === 'bookmarks') await bookmarkSheet(); else if (what === 'contents') await contentsSheet(); else if (what === 'history') await historySheet(); else if (what === 'manuals') await manualsSheet(); else if (what === 'menu') await menuSheet(); else if (what === 'search') await searchSheet();
    };

    // --- the keys of Emacs's Info
    const page = () => body.clientHeight * 0.9;
    const commands = {
      'Info-next': () => go(() => reader.next()), 'Info-prev': () => go(() => reader.prev()), 'Info-up': () => go(() => reader.up()), 'Info-top-node': () => go(() => reader.top()),
      'Info-final-node': () => go(() => reader.goto(reader.at.file, reader.manual.order.at(-1))),
      // where the Help of a setting opened, going back returns to the setting
      'Info-history-back': () => { if (opened && reader.at.file === opened.file && reader.at.node === opened.node && ui.toSetting()) return; go(() => reader.back()); }, 'Info-history-forward': () => go(() => reader.forwardInHistory()), 'Info-history': historySheet,
      'Info-toc': contentsSheet, 'Info-directory': manualsSheet, 'Info-menu': menuSheet, 'Info-goto-node': gotoNode, 'Info-index': indexSheet,
      'Info-index-next': () => { if (reader.nextIndexMatch()) { draw(); body.scrollTop = 0; } else message('No more matches', true); },
      'Info-search': () => searchSheet(false), 'Info-search-case-sensitively': () => searchSheet(true),
      'Info-forward-node': () => go(() => reader.forward()), 'Info-backward-node': () => go(() => reader.backward()),
      'Info-scroll-up': () => { if (body.scrollTop + body.clientHeight >= body.scrollHeight - 2) go(() => reader.forward()); else body.scrollBy({ top: page() }); },
      'Info-scroll-down': () => { if (body.scrollTop <= 0) go(() => reader.backward()); else body.scrollBy({ top: -page() }); },
      'Info-exit': () => close(), 'Info-next-reference': () => selectLink(1), 'Info-prev-reference': () => selectLink(-1),
      'Info-follow-nearest-node': () => { if (current >= 0) act(links[current].to); else message('Point neither on reference nor in menu item', true); },
      'bookmark-set': async () => { const list = bookmarks(); const a = reader.at; if (!list.some((b) => b.file === a.file && b.node === a.node)) { list.push({ ...a }); saveBookmarks(list); } message(`Bookmark set: ${a.node}`); },
      'bookmark-jump': bookmarkSheet,
    };
    commands['beginning-of-buffer'] = () => MOVES['M-<']();
    commands['end-of-buffer'] = () => MOVES['M->']();
    commands['Info-copy-current-node-name'] = () => { const name = `(${reader.at.file}) ${reader.at.node}`; ui.kill(name); message(name); };
    commands['execute-command'] = () => ui.palette();
    const keymap = createKeymap(Object.fromEntries(Object.entries(INFO_KEYS).filter(([k]) => k !== '1-9')));
    // Keys from god-mode that Info has no binding for: they move the text, as in Emacs.
    const MOVES = {
      'C-n': () => (ui.godOn?.() ? moveRow(1) : body.scrollBy({ top: 40 })), 'C-p': () => (ui.godOn?.() ? moveRow(-1) : body.scrollBy({ top: -40 })),
      'C-v': () => { body.scrollBy({ top: page() }); if (ui.godOn?.()) rowInView(); }, 'M-v': () => { body.scrollBy({ top: -page() }); if (ui.godOn?.()) rowInView(); },
      'M-<': () => { body.scrollTop = 0; if (ui.godOn?.()) { row = 0; paintGod(true); } }, 'M->': () => { body.scrollTop = body.scrollHeight; if (ui.godOn?.()) { row = rows().length - 1; paintGod(true); } },
    };
    /** One chord, from the keyboard or from god-mode. */
    const press = (chord) => {
      if (keymap.pending() === '' && MOVES[chord]) { MOVES[chord](); return { kind: 'run' }; }
      if (keymap.pending() === '' && /^[1-9]$/.test(chord)) { const m = reader.node.menu.filter((x) => x.name)[Number(chord) - 1]; if (m) act({ node: m.name, file: m.file ?? reader.at.file }); return { kind: 'run' }; }
      const r = keymap.press(chord === 'S-TAB' ? '<backtab>' : chord);
      if (r.kind === 'run') commands[r.command]?.();
      return r;
    };
    const onKey = (e) => {
      if (!ui.isShown(kind) || $top() || ui.asking() || e.key === 'Escape') return; // a question has the keys
      if (e.target.matches?.('input, textarea') && !(e.ctrlKey || e.metaKey || e.altKey) && e.key.length === 1) e.preventDefault(); // the editor under the reader takes no text
      const chord = chordOf({ key: e.key, ctrl: e.ctrlKey, meta: e.altKey || e.metaKey, shift: e.shiftKey }) ?? (e.ctrlKey || e.metaKey || e.altKey ? null : NAMES[e.key] ?? (e.key.length === 1 ? e.key : null));
      if (!chord) return;
      if (/^[1-9]$/.test(e.key) && !e.ctrlKey && !e.metaKey && !e.altKey && keymap.pending() === '') { if (reader.node.menu[Number(e.key) - 1]) { e.preventDefault(); press(chord); } return; }
      const r = press(chord);
      if (r.kind === 'run') { e.preventDefault(); e.stopPropagation(); } else if (r.kind === 'prefix') { e.preventDefault(); message(r.echo); }
    };
    const $top = () => document.getElementById('layer').lastElementChild;

    const showFoot = kind === 'help';
    const pad = ui.keyPad(press);
    if (showFoot) {
      draw();
      sheet.replaceChildren(
        h('div', { class: 'abar' }, trail, h('button', { 'aria-label': 'More', onclick: more }, '⋯')),
        body,
        ...pad.parts, h('div', { class: 'abar ifoot' }, h('button', { onclick: () => commands['Info-history-back']() }, '‹ Back'), h('button', { onclick: () => commands['Info-history-forward']() }, 'Forward ›'), h('button', { onclick: () => searchSheet() }, 'Search'), h('button', { onclick: () => ui.show('info') }, 'Info')));
    } else {
      draw();
      sheet.replaceChildren(
        h('div', { class: 'abar' }, trail, h('button', { 'aria-label': 'More', onclick: more }, '⋯')),
        body,
        ...pad.parts, h('div', { class: 'abar ifoot' }, backButton, h('span', { class: 'gap' }), prevButton, upButton, nextButton, h('span', { class: 'gap' }), h('button', { onclick: indexSheet }, 'Index')));
    }
    return {
      el: sheet, reader,
      redraw: () => { current = -1; draw(); body.scrollTop = 0; },
      /** The added manuals are there now: back to the place in one of them, unless the person has moved on. */
      resume() { const was = wanted; wanted = null; if (was && reader.position === 0 && reader.at.node === 'Top' && reader.goto(was.file, was.node, { record: false })) { draw(); body.scrollTop = 0; } },
      where: () => `(${reader.at.file}) ${reader.at.node}`,
      search: () => searchSheet(), run: (name) => commands[name](), press, key: onKey, paintGod, pending: () => keymap.pending(), reset: () => keymap.reset(),
      /** Moves to what was asked for; false when there is no such entry. */
      go(at) {
        if (at?.help) { if (!helpFor(at.help)) { message(`No documentation for ${[].concat(at.help).at(-1)}`, true); return false; } }
        else if (at?.node) reader.goto(at.file ?? 'serita', at.node);
        else if (!started) { const was = savedPlace(kind); if (!(was && reader.goto(was.file, was.node))) { reader.goto('serita', 'Top', { record: false }); wanted = was; } }
        opened = at?.setting ? { ...reader.at } : null;
        notes = at?.note ? { file: reader.at.file, node: reader.at.node, lines: at.note } : null;
        started = true; marks = null; current = -1; draw(); body.scrollTop = 0;
        return true;
      },
    };
  }

  /** Shows `at` in the Info tab, or in the Help tab for the entry of a command, key or variable. */
  function open(at = null) {
    const kind = at?.help ? 'help' : 'info';
    views[kind] ??= build(kind);
    if (!views[kind].go(at)) return false;
    ui.show(kind);
    return true;
  }

  /** The element of each tab, made on first use. */
  const element = (kind) => (views[kind] ??= build(kind)).el;

  /** Where a tab is in the manuals, for the mode line. */
  const where = (kind) => (views[kind] ? views[kind].where() : '');

  /** The toolbar's Find in the tab `kind`: the search of the manual. */
  const search = (kind) => views[kind]?.search();

  /** Runs a command of the reader (INFO_COMMANDS) in the tab `kind`, `n` times. */
  const run = async (kind, name, n = 1) => { for (let i = 0; i < n; i++) await views[kind]?.run(name); };

  /** A chord from god-mode for the reader in the tab `kind`. */
  const press = (kind, chord) => (views[kind] ? views[kind].press(chord) : { kind: 'none' });
  const pending = (kind) => (views[kind] ? views[kind].pending() : '');
  const reset = (kind) => views[kind]?.reset();
  /** God-mode went on or off (or the tab changed): the tint of the current row. */
  const paintGod = (kind, on) => views[kind]?.paintGod(on);
  /** A key press for the reader in the tab `kind`: the router hands it over when god-mode is not reading the keys. */
  const key = (kind, e) => views[kind]?.key(e);

  return { open, element, where, search, run, press, pending, reset, key, paintGod };
}
