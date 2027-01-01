// The minibuffer: one line at the bottom of the screen where Emacs asks its questions. A field with the prompt inside it, buttons
// on the right, and a short list of completions that sits above the god-mode pad. Find and every other one-line question use it.
// Keys in the field: RET accepts, C-g or Escape cancels, TAB completes, up and down choose a completion, M-p and M-n go through
// earlier answers. The editing keys of the Emacs view (C-a, C-e, C-f, C-b, M-f, M-b, C-d, C-k, M-d, M-DEL, C-y, M-y, C-w, M-w, C-t, M-t, M-u, M-l, M-c, C-SPC, C-/, C-q and C-u)
// work in the field too.

import { h } from './dom.js';
import { emacsRegexp } from '../../core/regexp.js';

const LINE = 22; // the height of a line in the field, as in app.css
const MARK = 7; // the room at the end of a line for the \ of one that goes on, as in app.css

/**
 * @param {{ root: HTMLElement, list: HTMLElement, bell: () => void, restoreFocus?: () => void }} deps  `root` is the row, `list` the completions,
 * `watch(input, question)` sees each question before its own keys do, `tapped(keys)` is told the keys that a tapped button or completion stands for (both for keyboard macros),
 * `onOpen` is called whenever a question opens (it takes the keys), `restoreFocus` puts the cursor back where it was when the minibuffer closes, `fieldKeys(event, input)` edits the field for Emacs's editing keys and says whether it did.
 */
export function createMinibuffer({ root, list, bell, restoreFocus = () => {}, fieldKeys = () => false, onOpen = () => {}, watch = () => {}, tapped = () => {}, notify = () => {} }) {
  const history = new Map();
  let active = null;

  /**
   * Opens the minibuffer. `onInput(text)` is called as the text changes. `buttons` are { label, aria, onclick }.
   * `complete(text)` gives [{ label, value, hint? }]; the list follows the text.
   * With `onChar(key)` the field takes one key at a time and stays empty: an on-screen keyboard, which sends text and not keys, stays up and types the answers.
   * @returns {{ input: HTMLTextAreaElement | HTMLInputElement, setPrompt: (text: string, failing?: boolean) => void, close: () => void, setValue: (v: string) => void }}
   */
  function open({ prompt, stack = false, rows = false, god = {}, above = null, showAll = false, value = '', buttons = [], onInput = () => {}, onKey = () => false, onChar = null, before = () => false, complete = null, onPick = null, inputMode = 'text', secret = false, historyKey = null, future = [], wordComplete = false, label: name = prompt.replace(/:\s*$/, '') }) {
    onOpen();
    active?.close();
    const label = h('span', { class: 'prompt' }, prompt);
    const input = h(secret ? 'input' : 'textarea', { ...(secret ? { type: 'password' } : { rows: 1 }), autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', inputmode: inputMode, 'aria-label': name });
    input.value = value;
    const wraps = h('div', { class: 'wraps', 'aria-hidden': 'true' }); // the \ right after the last character of each line that goes on in the next one, as Emacs shows it on a text terminal
    const field = h('label', { class: 'field' }, label, input, wraps);
    let asked = prompt;
    /** How many lines the prompt takes, where its last one ends, and the width of a line. */
    const measure = () => {
      const range = document.createRange();
      range.selectNodeContents(label);
      const lines = []; // the bottoms of the lines the text stands on
      let end = 0;
      for (const r of range.getClientRects()) { if (!lines.some((b) => Math.abs(b - r.bottom) < 6)) { lines.push(r.bottom); end = 0; } end = Math.max(end, r.right); }
      return { lines: Math.max(1, lines.length), end: Math.max(0, end - label.getBoundingClientRect().left), width: label.clientWidth - MARK };
    };
    /** Puts a \ after each line of the prompt and of the answer but the last. A field's own text cannot be measured, so a copy that lies the same way is. */
    const copyOf = () => { const copy = h('div', { class: 'copy' }, input.value); copy.style.paddingTop = input.style.paddingTop; copy.style.textIndent = input.style.textIndent; wraps.append(copy); return copy; };
    const markWraps = (tall) => {
      wraps.replaceChildren();
      const rows = Math.round(tall / LINE);
      if (rows < 2 || secret) return;
      const copy = copyOf();
      const from = wraps.getBoundingClientRect();
      const ends = [];
      for (const el of [label, copy]) {
        if (!el.firstChild) continue;
        const range = document.createRange();
        range.selectNodeContents(el);
        for (const r of range.getClientRects()) { const row = Math.floor(((r.top + r.bottom) / 2 - from.top) / LINE); ends[row] = Math.max(ends[row] ?? 0, r.right - from.left); }
      }
      copy.remove();
      for (let row = 0; row < rows - 1; row++) if (ends[row] !== undefined) { const mark = h('span', {}, '\\'); mark.style.left = `${ends[row]}px`; mark.style.top = `${row * LINE}px`; wraps.append(mark); }
    };
    /**
     * The answer starts right after the prompt and runs on to the next line at the edge, as in Emacs, whose minibuffer grows with its text up to a quarter of the
     * screen and scrolls from there. A prompt with a long default runs on as well.
     */
    const fit = () => {
      label.textContent = asked;
      const at = measure();
      const fits = at.width - at.end >= 12; // room for the cursor, else the answer starts on the next line
      input.style.paddingTop = `${(fits ? at.lines - 1 : at.lines) * LINE}px`;
      input.style.textIndent = fits ? `${at.end + 6}px` : '0';
      input.style.height = '0';
      const tall = Math.max((fits ? at.lines : at.lines + 1) * LINE, secret ? 0 : input.scrollHeight);
      input.style.height = `${tall}px`;
      markWraps(tall);
      field.style.maxHeight = `${Math.max(2, Math.floor((window.visualViewport?.height ?? window.innerHeight) / 4 / LINE)) * LINE + 14}px`; // whole lines, and what is around them
      follow();
    };
    /** Where each character of the answer stands, as [line of the field, left edge], with one more for the end. */
    const places = () => {
      const copy = copyOf();
      const from = wraps.getBoundingClientRect();
      const range = document.createRange();
      const out = [];
      let end = [Math.round(parseFloat(input.style.paddingTop) / LINE), parseFloat(input.style.textIndent)];
      for (let i = 0; i < input.value.length; i++) {
        range.setStart(copy.firstChild, i); range.setEnd(copy.firstChild, i + 1);
        const r = range.getClientRects()[0];
        const row = Math.floor(((r.top + r.bottom) / 2 - from.top) / LINE);
        out.push([row, r.left - from.left]);
        end = [row, r.right - from.left];
      }
      copy.remove();
      return [...out, end];
    };
    /** Scrolls a field that has grown as far as it goes, so the line of the cursor shows; the prompt goes out of sight with the first line, as in Emacs. */
    const follow = () => {
      if (secret || field.scrollHeight <= field.clientHeight + 1) return;
      const row = places()[input.selectionEnd ?? input.value.length][0];
      const view = field.clientHeight - 12;
      if (row * LINE < field.scrollTop) field.scrollTop = row * LINE; else if ((row + 1) * LINE > field.scrollTop + view) field.scrollTop = (row + 1) * LINE - view;
    };
    /** Moves the cursor a line of the field up or down; false on the first or the last one, where the arrows go through earlier answers. */
    const byLine = (dir) => {
      if (secret) return false;
      const all = places();
      const [row, x] = all[input.selectionEnd ?? input.value.length];
      let to = null;
      for (const [i, [r, left]] of all.entries()) if (r === row + dir && (to === null || Math.abs(left - x) < Math.abs(all[to][1] - x))) to = i;
      if (to === null) return false;
      input.setSelectionRange(to, to);
      follow();
      return true;
    };
    let items = [];
    let at = 0;
    let listAll = false;
    let listRoom = 0;
    const showList = () => {
      items = complete ? complete(input.value) : [];
      at = Math.min(at, Math.max(0, items.length - 1));
      list.replaceChildren(...items.slice(0, listAll ? 30 : showAll ? 8 : 6).map((it, i) => h('button', { class: `choice${i === at ? ' on' : ''}`, onclick: () => { tapped(['C-a', 'C-k', ...[...it.value].map((c) => (c === ' ' ? 'SPC' : c)), ...(onPick ? ['RET'] : [])]); if (onPick) onPick(it); else { input.value = it.value; showList(); input.focus(); } } },
        h('span', {}, it.label), it.hint ? h('span', { class: 'hint' }, it.hint) : null)));
      list.hidden = items.length === 0 && !listRoom;
      if (!list.hidden) { listRoom = Math.max(listRoom, list.offsetHeight); list.style.minHeight = `${listRoom}px`; } // as high as it was while this question is asked, so the text over it stays
      const on = list.querySelector('.on');
      if (on) { if (on.offsetTop < list.scrollTop) list.scrollTop = on.offsetTop; else if (on.offsetTop + on.offsetHeight > list.scrollTop + list.clientHeight) list.scrollTop = on.offsetTop + on.offsetHeight - list.clientHeight; }
    };
    const keepFocus = (e) => { if (e.target.closest('button')) e.preventDefault(); };
    list.onpointerdown = keepFocus;
    list.onmousedown = keepFocus;
    root.onpointerdown = keepFocus;
    root.onmousedown = keepFocus;
    const self = {
      input,
      /** What god-mode has to know (app/ui/godtargets.js): `direct` when one key is the answer, else the keys that come after a prefix, what is pending, and whether the next key is taken as typed. */
      god: { direct: onChar !== null, keys: {}, pending: () => '', raw: () => false, ...god },
      setPrompt(text, failing = false) { asked = text; field.classList.toggle('failing', failing); fit(); },
      setValue(v) { input.value = v; fit(); },
      close() {
        if (active !== self) return;
        active = null;
        root.hidden = true;
        root.classList.remove('stack', 'rows', 'above');
        root.replaceChildren();
        list.hidden = true; list.style.minHeight = '';
        list.replaceChildren();
        window.removeEventListener('resize', fit);
        restoreFocus();
      },
      chosen: () => items[at] ?? null,
    };
    watch(input, { direct: onChar !== null || self.god.direct, secret, before: () => input.value });
    if (onChar) {
      input.addEventListener('beforeinput', (e) => {
        const key = /^delete/.test(e.inputType) ? 'Backspace' : /^insert(?:LineBreak|Paragraph)$/.test(e.inputType) ? 'Enter' : null;
        if (key) { e.preventDefault(); onChar(key); }
      });
      input.addEventListener('input', (e) => { e.stopImmediatePropagation(); const c = [...input.value].at(-1); input.value = ''; if (c) onChar(c); }); // the last one: a keyboard that composes words sends the earlier ones again
    }
    // RET answers, so the field takes no line break: one pasted is left out, as in any field of one line (a search shows it), and an on-screen keyboard that sends the break and not the key means RET
    let entered = false;
    input.addEventListener('keydown', (e) => { entered = e.key === 'Enter'; requestAnimationFrame(() => { if (active === self) follow(); }); });
    input.addEventListener('beforeinput', (e) => {
      if (!/^insert(?:LineBreak|Paragraph)$/.test(e.inputType)) return;
      e.preventDefault();
      if (!entered) input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
    });
    input.addEventListener('input', () => { if (/[\r\n]/.test(input.value) && !('search' in input.dataset)) { const p = input.selectionStart; const gone = input.value.slice(0, p).replace(/[^\r\n]/g, '').length; input.value = input.value.replace(/[\r\n]/g, ''); input.setSelectionRange(p - gone, p - gone); } }, true);
    input.addEventListener('input', () => { at = 0; listAll = false; fit(); showList(); onInput(input.value); });
    // History: M-p and the up arrow go to older answers, M-n and the down arrow to newer ones and then to the defaults the question offers.
    // M-r and M-s ask for a regexp and go to the older or newer answer that matches it.
    const past = () => (historyKey ? history.get(historyKey) ?? [] : []);
    let pos = 0; // 0 is what was typed, 1 the newest answer; below 0 the defaults
    let typed = null;
    let searching = null; // { dir, saved, savedPrompt } while the regexp for M-r or M-s is being read
    const show = (v) => { input.value = v; fit(); at = 0; showList(); onInput(v); };
    const older = () => {
      if (pos >= past().length) { notify('Beginning of history; no preceding item', true); bell(); return; }
      if (pos === 0) typed = input.value;
      pos++;
      show(past()[past().length - pos]);
    };
    const newer = () => {
      if (pos <= -future.length) { notify(future.length ? 'End of defaults; no next item' : 'End of history; no default available', true); bell(); return; }
      pos--;
      show(pos > 0 ? past()[past().length - pos] : pos === 0 ? typed ?? '' : future[-pos - 1]);
    };
    const matching = (dir, re) => {
      for (let i = pos + dir; i >= 1 - future.length && i <= past().length; i += dir) {
        const v = i > 0 ? past()[past().length - i] : i === 0 ? typed ?? '' : future[-i - 1];
        if (i === 0 || re.test(v)) { pos = i; show(v); return true; }
      }
      return false;
    };
    input.addEventListener('keydown', (e) => {
      if (searching) {
        if (e.key === 'Enter' || e.key === 'Escape' || (e.ctrlKey && e.key === 'g')) {
          e.preventDefault(); e.stopPropagation();
          const s = searching;
          searching = null;
          self.setPrompt(s.savedPrompt);
          const rx = input.value;
          input.value = s.saved;
          if (e.key === 'Enter' && rx !== '') {
            let re = null;
            try { re = emacsRegexp(rx); } catch { notify('Invalid regexp', true); }
            if (re && !matching(s.dir, re)) { notify(s.dir > 0 ? 'No earlier matching history item' : 'No later matching history item', true); bell(); }
          }
        }
        return;
      }
      if (before(e)) { e.preventDefault(); e.stopPropagation(); return; } // the search takes its own keys, and the ones that end it, before the field does
      if (fieldKeys.waiting?.(input) && fieldKeys(e, input)) { e.preventDefault(); e.stopPropagation(); return; } // C-q and C-u take the next key, RET too
      if (onChar && (e.isComposing || ['Unidentified', 'Process', 'Dead'].includes(e.key))) return; // the letter comes as input
      if (onKey(e)) return;
      if (fieldKeys(e, input)) { e.preventDefault(); return; }
      const alt = e.altKey && !e.ctrlKey && !e.metaKey;
      if (e.key === 'ArrowDown' && items.length) { e.preventDefault(); at = (at + 1) % Math.min(6, items.length); showList(); }
      else if (e.key === 'ArrowUp' && items.length) { e.preventDefault(); at = (at + Math.min(6, items.length) - 1) % Math.min(6, items.length); showList(); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); if (!byLine(-1)) older(); }
      else if (e.key === 'ArrowDown') { e.preventDefault(); if (!byLine(1)) newer(); }
      else if (e.ctrlKey && !e.altKey && !e.metaKey && (e.key === 'n' || e.key === 'p')) { e.preventDefault(); byLine(e.key === 'n' ? 1 : -1); }
      else if (e.key === 'Tab' && items.length) { e.preventDefault(); input.value = items[at].value; showList(); onInput(input.value); }
      else if (alt && e.key === 'p') { e.preventDefault(); older(); }
      else if (alt && e.key === 'n') { e.preventDefault(); newer(); }
      else if (alt && (e.key === 'r' || e.key === 's')) {
        e.preventDefault();
        searching = { dir: e.key === 'r' ? 1 : -1, saved: input.value, savedPrompt: asked };
        self.setPrompt(e.key === 'r' ? 'Previous element matching (regexp): ' : 'Next element matching (regexp): ');
        input.value = '';
      } else if (alt && e.key === '<') { e.preventDefault(); input.setSelectionRange(0, 0); }
      else if (alt && e.key === '>') { e.preventDefault(); input.setSelectionRange(input.value.length, input.value.length); }
      else if (wordComplete && !e.ctrlKey && !e.altKey && !e.metaKey && e.key === '?') { e.preventDefault(); listAll = true; showList(); }
      else if (wordComplete && !e.ctrlKey && !e.altKey && !e.metaKey && e.key === ' ') {
        e.preventDefault();
        // complete up to the end of the next word, as far as the matches agree
        const text = input.value;
        const names = (complete ? complete(text) : []).map((it) => it.value).filter((v) => v.toLowerCase().startsWith(text.toLowerCase()));
        let common = names[0] ?? '';
        for (const v of names) { let k = 0; while (k < common.length && k < v.length && common[k].toLowerCase() === v[k].toLowerCase()) k++; common = common.slice(0, k); }
        if (common.length <= text.length) { bell(); return; }
        const cut = common.slice(text.length).search(/[- _/]/);
        show(cut < 0 ? common : common.slice(0, text.length + cut + 1));
      }
    });
    root.classList.toggle('stack', stack);
    root.classList.toggle('rows', rows);
    root.classList.toggle('above', above !== null);
    root.replaceChildren(...(above ? [above] : []), field, ...buttons.map((b) => h('button', { 'aria-label': b.aria, onclick: () => { if (b.key) tapped([b.key]); b.onclick(); } }, b.label)));
    root.hidden = false;
    active = self;
    fit();
    window.addEventListener('resize', fit);
    showList();
    input.focus();
    if (showAll) showList();
    self.past = past;
    self.remember = (v) => { if (historyKey && v !== '') history.set(historyKey, [...(history.get(historyKey) ?? []), v].slice(-50)); };
    return self;
  }

  /**
   * Asks one question. Resolves with the text, or undefined when it is cancelled (C-g, Escape or the cancel button).
   * With completions, RET takes the highlighted one when the text is not one of them yet and `require` is set.
   * @returns {Promise<string | undefined>}
   */
  /** `above` is an element shown over the question, `own(event)` takes a key before the question does, `onText(text)` hears each change, and `opened(mb, accept)` the start. */
  /** `key` is a regexp: an answer it matches is taken at once, like a question Emacs reads one key for. */
  function ask({ prompt, value = '', complete = null, require = false, historyKey = null, inputMode = 'text', secret = false, key = null, showAll = false, fill = false, future = [], wordComplete = false, select = false, above = null, own = () => false, onText = () => {}, opened = () => {} }) {
    return new Promise((resolve) => {
      let mb;
      const done = (v) => { mb.remember(v ?? ''); mb.close(); resolve(v); };
      const cancel = () => { mb.close(); bell(); resolve(undefined); };
      const accept = () => {
        const text = mb.input.value;
        const pick = mb.chosen();
        done(require && pick && !complete(text).some((c) => c.value === text) ? pick.value : text);
      };
      mb = open({
        prompt, value, complete, historyKey, inputMode, secret, showAll, future, god: { direct: key !== null }, wordComplete: wordComplete && complete !== null,
        above, before: own,
        onInput: (t) => { onText(t); if (key?.test(t)) done(t); },
        buttons: [{ label: '✓', aria: 'Accept', key: 'RET', onclick: accept }, { label: '✕', aria: 'Cancel', key: 'C-g', onclick: cancel }],
        onPick: complete && !fill ? (it) => done(it.value) : null,
        onKey(e) {
          if (e.key === 'Enter') { e.preventDefault(); accept(); return true; }
          if (e.key === 'Escape' || (e.ctrlKey && e.key === 'g')) { e.preventDefault(); e.stopPropagation(); cancel(); return true; }
          return false;
        },
      });
      opened(mb, accept);
      if (select) mb.input.select(); // the default is replaced by what is typed
    });
  }

  /**
   * Asks for one key, as Emacs's one-key questions do. Resolves with its name ('a', 'SPC', 'RET', 'DEL', 'TAB', 'C-l'), or null for C-g and Escape.
   * The accept button is RET.
   * @returns {Promise<string | null>}
   */
  function readKey({ prompt, arrows = false }) {
    return new Promise((resolve) => {
      let mb;
      const done = (k) => { mb.close(); resolve(k); };
      const NAMES = { Enter: 'RET', Backspace: 'DEL', Tab: 'TAB', ' ': 'SPC' };
      mb = open({
        prompt, god: { direct: true },
        onInput: (t) => { const c = [...t][0]; if (c) done(c === ' ' ? 'SPC' : c); }, // an on-screen keyboard types the letter
        buttons: [{ label: '✓', aria: 'Accept', key: 'RET', onclick: () => done('RET') }, { label: '✕', aria: 'Cancel', key: 'C-g', onclick: () => { bell(); done(null); } }],
        onKey(e) {
          if (['Shift', 'Control', 'Alt', 'Meta', 'CapsLock', 'AltGraph'].includes(e.key)) return true;
          if (arrows && /^Arrow/.test(e.key)) { e.preventDefault(); e.stopPropagation(); done(`${e.shiftKey ? 'S-' : ''}${e.key}`); return true; }
          if (!NAMES[e.key] && e.key !== 'Escape' && [...e.key].length !== 1) return false; // the key an on-screen keyboard reports has no name; its letter comes as input
          e.preventDefault();
          e.stopPropagation();
          if (e.key === 'Escape' || (e.ctrlKey && e.key === 'g')) { bell(); done(null); return true; }
          done(`${e.ctrlKey ? 'C-' : ''}${e.altKey || e.metaKey ? 'M-' : ''}${NAMES[e.key] ?? e.key}`);
          return true;
        },
      });
    });
  }

  return { open, ask, readKey, active: () => active };
}
