// vCard export and import against what org-vcard did in Emacs 30.1 (test/fixtures/org-vcard-probe*.txt), plus the places we differ on purpose.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { exportVcard, importVcf, nameOf, parseVcf } from '../core/vcard.js';

const sections = [];
for (const f of ['org-vcard-probe.txt', 'org-vcard-probe2.txt']) {
  const t = readFileSync(new URL(`./fixtures/${f}`, import.meta.url), 'utf8');
  for (const part of t.split(/^;{6} /m).slice(1)) {
    const [head, ...rest] = part.split('\n');
    const body = rest.join('\n');
    const i = body.indexOf(';; input:\n');
    const r = body.indexOf('\n;; result:\n');
    sections.push({
      label: head.replace(/ {2}\(.*$/, ''),
      op: /\((export|import)/.exec(head)[1],
      style: /style=(\w+)/.exec(head)[1],
      version: /version=([\d.]+)/.exec(head)[1],
      input: body.slice(i + 10, r).replace(/\n$/, '\n'),
      result: body.slice(r + 12).replace(/\n+$/, ''),
    });
  }
}
const get = (label) => sections.find((s) => s.label === label);

/** A vCard as comparable lines: types unquoted and in one form, no CHARSET, no empty N:, no VERSION. */
const norm = (text) => text.replace(/\r/g, '').split('\n').filter(Boolean).map((l) => {
  let [name, ...v] = l.split(':');
  const [n, ...ps] = name.split(';');
  const types = ps.filter((p) => !/^CHARSET=/i.test(p)).map((p) => p.replace(/^TYPE=/i, '').replace(/"/g, '').toLowerCase());
  return `${n}${types.length ? `;${types.join(',')}` : ''}:${v.join(':')}`;
}).filter((l) => l !== 'N:' && !l.startsWith('VERSION:')).sort();

test('flat export contains every line org-vcard wrote (all versions)', () => {
  for (const s of sections.filter((x) => x.op === 'export' && x.style === 'flat' && /^export flat (4\.0|3\.0|2\.1|all)/.test(x.label) && !x.label.includes('more'))) {
    const ours = new Set(norm(exportVcard(s.input, { style: 'flat', version: s.version })));
    for (const l of norm(s.result)) assert.ok(ours.has(l), `${s.label}: missing ${l}`);
  }
});

test('tree export contains every line org-vcard wrote for the Ada contact', () => {
  for (const label of ['export tree 4.0', 'export tree 3.0', 'export tree 2.1']) {
    const s = get(label);
    const ours = new Set(norm(exportVcard(s.input, { style: 'tree', version: s.version })));
    for (const l of norm(s.result)) assert.ok(ours.has(l), `${label}: missing ${l}`);
  }
});

test('tree export: fields at any depth, an organizing heading, a contact with no fields, and a heading that is not a contact', () => {
  const s = get('export tree two 3.0');
  const out = exportVcard(s.input, { style: 'tree', version: '3.0' }).replace(/\r/g, '');
  const cards = out.split('END:VCARD\n').filter(Boolean);
  assert.equal(cards.length, 3);
  assert.match(cards[0], /FN:Dee Two\nN:Two;Dee;;;\n/);
  assert.match(cards[0], /TEL;TYPE=cell:555-1\nTEL:555-2\nEMAIL;TYPE=home:d@x\.org/);
  assert.match(cards[1], /FN:Eve Three\nN:Three;Eve;;;\n$/);
  assert.ok(!cards[2].includes('x@y.z'), 'the fields of a heading that is no contact are not attached to the contact before it');
});

test('one N: line only, derived from the heading when there is none', () => {
  const out = exportVcard('* Ada Lovelace\n:PROPERTIES:\n:EMAIL: a@x\n:END:\n', { style: 'flat' });
  assert.equal(out.match(/^N:/gm).length, 1);
  assert.match(out, /^N:Lovelace;Ada;;;/m);
  assert.equal(nameOf('Lovelace, Ada'), 'Lovelace;Ada;;;');
});

test('flat export: headings without a contact property and IGNORE: t are skipped; work phone, anniversary and GEO are kept', () => {
  const out = exportVcard('* A\n* B\n:PROPERTIES:\n:IGNORE: t\n:EMAIL: b@x\n:END:\n* C\n:PROPERTIES:\n:WORK_PHONE: 1\n:ANNIVERSARY: 2001-02-03\n:GEO: 1;2\n:END:\n', { style: 'flat', version: '4.0' });
  assert.equal((out.match(/BEGIN:VCARD/g) ?? []).length, 1);
  assert.match(out, /TEL;TYPE="work":1/);
  assert.match(out, /ANNIVERSARY:2001-02-03/);
  assert.match(out, /GEO:1;2/);
});

test('versions: 4.0 quotes TYPE, 3.0 does not, 2.1 uses bare parameters; anniversary is X- before 4.0', () => {
  const t = '* A\n:PROPERTIES:\n:CELL: 1\n:ANNIVERSARY: 2001-02-03\n:END:\n';
  assert.match(exportVcard(t, { style: 'flat', version: '4.0' }), /TEL;TYPE="cell":1/);
  assert.match(exportVcard(t, { style: 'flat', version: '3.0' }), /TEL;TYPE=cell:1\r\nX-ANNIVERSARY:2001-02-03/);
  assert.match(exportVcard(t, { style: 'flat', version: '2.1' }), /^VERSION:2\.1\r\nFN:A\r\nN:A;;;;\r\nTEL;CELL:1/m);
});

test('long lines fold at 75 octets and unfold again on import', () => {
  const long = 'x'.repeat(200);
  const out = exportVcard(`* A\n:PROPERTIES:\n:NOTE: ${long}\n:END:\n`, { style: 'flat' });
  for (const l of out.split('\r\n')) assert.ok(new TextEncoder().encode(l).length <= 75);
  assert.equal(parseVcf(out)[0].find((p) => p.name === 'NOTE').value, long);
});

test('import in the tree layout gives the lines org-vcard gave for the Ada card', () => {
  const s = get('import tree 4.0');
  const ours = importVcf(s.input, { style: 'tree' }).split('\n').filter(Boolean).sort();
  assert.deepEqual(ours, s.result.split('\n').filter(Boolean).sort());
});

test('import in the flat layout: the properties org-vcard gave for the Ada card (without VERSION)', () => {
  const s = get('import flat 4.0');
  const ours = importVcf(s.input, { style: 'flat' }).split('\n').filter(Boolean).sort();
  assert.deepEqual(ours, s.result.split('\n').filter((l) => l && !l.startsWith(':VERSION')).sort());
});

test('import maps the types and keeps unknown X- properties; two cards give two headings', () => {
  const org = importVcf('BEGIN:VCARD\nVERSION:3.0\nFN:A B\nN:B;A;;;\nEMAIL;TYPE=INTERNET:a@x\nEMAIL;TYPE=work:w@x\nTEL;TYPE=work,voice:2\nTEL;HOME:3\nTEL;TYPE=cell:4\nBDAY:20000102\nX-CUSTOM:zzz\nREV:2020\nEND:VCARD\nBEGIN:VCARD\nFN:C D\nEND:VCARD\n', { style: 'flat' });
  assert.equal(org, '* A B\n:PROPERTIES:\n:N: B;A;;;\n:EMAIL: a@x\n:EMAIL_WORK: w@x\n:WORK_PHONE: 2\n:HOME_PHONE: 3\n:CELL: 4\n:BIRTHDAY: 2000-01-02\n:X_CUSTOM: zzz\n:END:\n* C D\n:PROPERTIES:\n:END:\n');
});

test('export then import gives the same fields (round trip)', () => {
  const flat = '* Ada\n:PROPERTIES:\n:N: Lovelace;Ada;;;\n:EMAIL_WORK: a@x\n:WORK_PHONE: 1\n:GEO: 1;2\n:TZ: UTC\n:UID: u1\n:NICKNAME: Adi\n:X_CUSTOM: z\n:END:\n';
  assert.equal(importVcf(exportVcard(flat, { style: 'flat' }), { style: 'flat' }), flat);
});

test('tree layout: a multi-line value is a verse block under its field heading, whose title is only a label', () => {
  const org = '* 605 West End :myContacts:\n:PROPERTIES:\n:KIND: individual\n:FIELDTYPE: name\n:CATEGORIES_RAW: myContacts\n:END:\n** ;605 West End;;;\n:PROPERTIES:\n:FIELDTYPE: n\n:END:\n** 919-813-4301\n:PROPERTIES:\n:FIELDTYPE: phone\n:END:\n** Note\n:PROPERTIES:\n:FIELDTYPE: note\n:END:\n#+BEGIN_VERSE\n3 - for maintenance emergencies\n4 - for courtesy officer, call; ask\n#+END_VERSE\n';
  const vcf = exportVcard(org, { style: 'tree', version: '3.0' }).replace(/\r\n /g, '').replace(/\r/g, '');
  assert.match(vcf, /^NOTE:3 - for maintenance emergencies\\n4 - for courtesy officer\\, call\\; ask$/m);
  assert.match(vcf, /^N:;605 West End;;;$/m);
  assert.match(vcf, /^CATEGORIES:myContacts$/m);
  assert.equal(importVcf(vcf, { style: 'tree' }), org);
});

test('free-text fields: commas and semicolons are escaped in the vCard and not in Org; org-vcard names for phone and title fields are read and written', () => {
  const org = '* A\n:PROPERTIES:\n:KIND: individual\n:FIELDTYPE: name\n:END:\n** Realtor, Broker\n:PROPERTIES:\n:FIELDTYPE: job-title\n:END:\n** x@y.z, w@y.z\n:PROPERTIES:\n:FIELDTYPE: note\n:END:\n** 1 2 3\n:PROPERTIES:\n:FIELDTYPE: phone-home\n:END:\n** 4 5 6\n:PROPERTIES:\n:FIELDTYPE: phone-work\n:END:\n';
  const vcf = exportVcard(org, { style: 'tree' }).replace(/\r/g, '');
  assert.match(vcf, /^TITLE:Realtor\\, Broker$/m);
  assert.match(vcf, /^NOTE:x@y\.z\\, w@y\.z$/m);
  assert.match(vcf, /^TEL;TYPE=home:1 2 3$/m);
  assert.match(vcf, /^TEL;TYPE=work:4 5 6$/m);
  const back = importVcf(vcf, { style: 'tree' });
  for (const part of ['** Realtor, Broker', '** x@y.z, w@y.z', ':FIELDTYPE: phone-home', ':FIELDTYPE: phone-work', ':FIELDTYPE: job-title']) assert.ok(back.includes(part), part);
});

test('a :RAW: property on a field heading is the value as it is, so an address keeps its seven fields (a deliberate difference from org-vcard)', () => {
  const org = '* Riverside Dental\n:PROPERTIES:\n:FIELDTYPE: name\n:END:\n** 12 River Rd, Springfield, IL\n:PROPERTIES:\n:FIELDTYPE: address-work\n:RAW: ;;12 River Rd;Springfield;IL;62701;USA\n:END:\n#+BEGIN_VERSE\n12 River Rd\nSpringfield, IL 62701\nUSA\n#+END_VERSE\n';
  const out = exportVcard(org, { style: 'tree', version: '3.0' });
  assert.match(out, /\r\nADR;TYPE=work:;;12 River Rd;Springfield;IL;62701;USA\r\n/);
  assert.match(out, /\r\nLABEL;TYPE=work:12 River Rd\\nSpringfield\\, IL 62701\\nUSA\r\n/, '3.0 writes the verse as a LABEL line');
  const v4 = exportVcard(org, { style: 'tree', version: '4.0' }).replace(/\r\n /g, '');
  assert.match(v4, /\r\nADR;TYPE="work";LABEL="12 River Rd\\nSpringfield, IL 62701\\nUSA":;;12 River Rd;Springfield;IL;62701;USA\r\n/, '4.0 writes it as the LABEL parameter');
  assert.doesNotMatch(exportVcard(org, { style: 'tree', version: '2.1' }), /LABEL/, '2.1 has no way to write the line breaks');
  assert.doesNotMatch(exportVcard(org.replace(/:RAW:.*\n/, ''), { style: 'tree', version: '3.0' }), /ADR;TYPE=work:;;12/, 'without it the verse is the value, as before');
});

test('a comma in an organization name is escaped, as vCard text requires, and one already escaped stays as it is', () => {
  const org = (v) => `* Davinci Dentistry\n:PROPERTIES:\n:FIELDTYPE: name\n:END:\n** ${v}\n:PROPERTIES:\n:FIELDTYPE: org\n:END:\n`;
  for (const version of ['2.1', '3.0', '4.0']) {
    assert.match(exportVcard(org('Davinci Dentistry, PA'), { style: 'tree', version }), /\r\nORG:Davinci Dentistry\\, PA\r\n/, version);
    assert.match(exportVcard(org('Davinci Dentistry\\, PA'), { style: 'tree', version }), /\r\nORG:Davinci Dentistry\\, PA\r\n/);
  }
  assert.match(exportVcard('* A B\n:PROPERTIES:\n:ORG: Acme, Inc;Sales\n:END:\n', { style: 'flat', version: '3.0' }), /\r\nORG:Acme\\, Inc;Sales\r\n/, 'the semicolon between organization and unit stays');
});
