#!/usr/bin/env node
// Checks that a contacts file survives export to vCard and import back. Nothing leaves the machine: the report names contacts by number and fields
// by type, and shows values only with --verbose.
//   node tools/vcard-roundtrip.mjs contacts.org [--style tree|flat] [--version 3.0|4.0|2.1] [--verbose] [--keep out.vcf]
import { readFileSync, writeFileSync } from 'node:fs';
import { exportVcard, importVcf, parseVcf } from '../core/vcard.js';

const args = process.argv.slice(2);
const file = args.find((a) => !a.startsWith('--') && !/^(tree|flat|[0-9.]+)$/.test(a)) ?? args[0];
const opt = (name, dflt) => { const i = args.indexOf(`--${name}`); return i >= 0 ? args[i + 1] : dflt; };
if (!file || file.startsWith('--')) { console.error('usage: node tools/vcard-roundtrip.mjs contacts.org [--style tree|flat] [--version 3.0] [--verbose] [--keep out.vcf]'); process.exit(2); }
const style = opt('style', 'tree');
const version = opt('version', '3.0');
const verbose = args.includes('--verbose');
const org1 = readFileSync(file, 'utf8');

/** The contacts of an org text as { title, fields: [[type, value]] } in this layout, read independently of core/vcard.js. */
function contacts(text) {
  const lines = text.split('\n');
  const heads = [];
  for (let i = 0; i < lines.length; i++) {
    const m = /^(\*+)[ \t]+(.*?)[ \t]*$/.exec(lines[i]);
    if (!m) continue;
    const props = {};
    let j = i + 1;
    if (/^[ \t]*:PROPERTIES:[ \t]*$/i.test(lines[j] ?? '')) { for (j = i + 2; j < lines.length && !/^[ \t]*:END:/i.test(lines[j]); j++) { const p = /^[ \t]*:([^:\s]+):[ \t]*(.*?)[ \t]*$/.exec(lines[j]); if (p) props[p[1].toUpperCase()] = p[2]; } j++; }
    const body = [];
    for (; j < lines.length && !/^\*+[ \t]/.test(lines[j]); j++) body.push(lines[j]);
    heads.push({ level: m[1].length, title: m[2].replace(/[ \t]+:[\w@#%:]+:$/, ''), props, body });
  }
  const out = [];
  const valueOf = (h) => { const a = h.body.findIndex((l) => /^\s*#\+begin_verse/i.test(l)); if (a < 0) return h.title; const b = h.body.findIndex((l, k) => k > a && /^\s*#\+end_verse/i.test(l)); return h.body.slice(a + 1, b < 0 ? undefined : b).map((l) => l.replace(/^,(?=\*|#\+)/, '')).join('\n'); };
  if (style === 'flat') {
    for (const h of heads) {
      const fields = Object.entries(h.props).filter(([k]) => !['KIND', 'FIELDTYPE', 'IGNORE'].includes(k));
      if (fields.length) out.push({ title: h.title, fields: fields.map(([k, v]) => [k.toLowerCase(), v]) });
    }
  } else {
    heads.forEach((h, k) => {
      if (h.props.FIELDTYPE?.toLowerCase() !== 'name') return;
      const fields = [];
      for (let n = k + 1; n < heads.length && heads[n].level > h.level; n++) { const t = heads[n].props.FIELDTYPE?.toLowerCase(); if (t) fields.push([t, valueOf(heads[n])]); }
      if (h.props.CATEGORIES_RAW) fields.push(['categories', h.props.CATEGORIES_RAW]);
      out.push({ title: h.title, kind: h.props.KIND, fields });
    });
  }
  return out;
}
const CANON = { alias: 'nickname', 'landline-work': 'phone-work', 'landline-home': 'phone-home', 'work-phone': 'phone-work', 'home-phone': 'phone-home', title: 'job-title' };
const canon = (t) => CANON[t] ?? t.replace(/_/g, '-');
const hash = (s) => { let h = 5381; for (const c of s) h = ((h * 33) ^ c.codePointAt(0)) >>> 0; return h.toString(16); };
const show = (v) => (verbose ? JSON.stringify(v) : `${[...v].length} chars #${hash(v)}`);
let problems = 0;
const say = (s) => console.log(s);
const bad = (s) => { problems++; say(`  PROBLEM: ${s}`); };

const c1 = contacts(org1);
say(`${file}: ${c1.length} contacts (${style} layout), ${c1.reduce((n, c) => n + c.fields.length, 0)} fields`);
const types = {};
for (const c of c1) for (const [t] of c.fields) types[t] = (types[t] ?? 0) + 1;
say(`field types: ${Object.entries(types).sort().map(([t, n]) => `${t} ${n}`).join(', ')}`);

const vcf1 = exportVcard(org1, { style, version });
if (args.includes('--keep')) writeFileSync(opt('keep'), vcf1);
const cards1 = parseVcf(vcf1);
say(`exported ${cards1.length} vCards (version ${version})`);
if (cards1.length !== c1.length) bad(`${c1.length} contacts but ${cards1.length} vCards`);
const raw = vcf1.replace(/\r\n /g, '').split('\r\n').filter(Boolean);
if (raw.filter((l) => l === 'BEGIN:VCARD').length !== raw.filter((l) => l === 'END:VCARD').length) bad('BEGIN and END do not match');
cards1.forEach((c, i) => { for (const n of ['FN', 'N']) if (!c.some((p) => p.name === n)) bad(`vCard ${i + 1} has no ${n}`); });
for (const l of vcf1.split('\r\n')) if (new TextEncoder().encode(l).length > 75) { bad('a line is longer than 75 octets'); break; }

const org2 = importVcf(vcf1, { style });
const c2 = contacts(org2);
if (c2.length !== c1.length) bad(`re-import gave ${c2.length} contacts, expected ${c1.length}`);
let lost = 0; let changed = 0; let added = 0;
const norm = (v) => v.replace(/\s+$/g, '');
c1.forEach((a, i) => {
  const b = c2[i];
  if (!b) return;
  if (a.title !== b.title) { bad(`contact ${i + 1}: name ${show(a.title)} came back as ${show(b.title)}`); }
  const rest = [...b.fields];
  for (const [t, v] of a.fields) {
    const k = rest.findIndex(([t2, v2]) => canon(t2) === canon(t) && norm(v2) === norm(v));
    if (k >= 0) { rest.splice(k, 1); continue; }
    const k2 = rest.findIndex(([t2]) => canon(t2) === canon(t));
    if (k2 >= 0) { changed++; bad(`contact ${i + 1}: ${t} ${show(v)} came back as ${show(rest[k2][1])}`); rest.splice(k2, 1); } else { lost++; bad(`contact ${i + 1}: ${t} field lost (${show(v)})`); }
  }
  for (const [t, v] of rest) { if (t === 'n') { added++; continue; } bad(`contact ${i + 1}: extra ${t} field ${show(v)}`); }
});
say(`re-import: ${lost} fields lost, ${changed} changed, ${added} N fields derived from the name`);

const vcf2 = exportVcard(org2, { style, version });
if (vcf2 === vcf1) say('second export is identical to the first: the round trip is stable');
else { const a = vcf1.split('\r\n'); const b = vcf2.split('\r\n'); const k = a.findIndex((l, i) => l !== b[i]); bad(`second export differs from the first at line ${k + 1}${verbose ? `: ${JSON.stringify(a[k])} vs ${JSON.stringify(b[k])}` : ''}`); }
say(problems ? `${problems} problem(s)` : 'no problems');
process.exit(problems ? 1 : 0);
