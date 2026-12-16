// The contact book: listing, searching and editing contacts in the flat and tree layouts of org-vcard.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { listContacts, findContacts, addContact, deleteContact, renameContact, setField, updateContact, splitValues } from '../core/contactbook.js';

const text = readFileSync(new URL('../examples/contacts.org', import.meta.url), 'utf8');
const all = () => listContacts([{ name: 'c.org', text }]);
const re = (x) => new RegExp(x, 'i');

test('lists flat and tree contacts', () => {
  assert.deepEqual(all().map((c) => [c.title, c.layout]), [['Jane Doe', 'flat'], ['John Smith', 'flat'], ['Ada Lovelace', 'tree'], ['Riverside Dental', 'tree']]);
  const ada = all()[2];
  assert.deepEqual(ada.fields.map((f) => [f.key, f.value]), [['BIRTHDAY', '1815-12-10'], ['EMAIL_WORK', 'ada@analytical-labs.example.org']]);
});

test('finds by name regexp and by tag', () => {
  assert.deepEqual(findContacts(all(), { name: '^j', regexp: re }).map((c) => c.title), ['Jane Doe', 'John Smith']);
  assert.deepEqual(findContacts(all(), { tag: 'Business' }).map((c) => c.title), ['Riverside Dental']);
});

test('splits values', () => {
  assert.deepEqual(splitValues('EMAIL', 'a@x.org, b@x.org; c@x.org'), ['a@x.org', 'b@x.org', 'c@x.org']);
  assert.deepEqual(splitValues('PHONE', '+1 555 0100, 555 0101'), ['+1 555 0100', '555 0101']);
});

test('sets and removes a flat field', () => {
  const jane = all()[0];
  const a = setField(text, jane, 'PHONE', '555 0100');
  assert.match(a, /\* Jane Doe\n:PROPERTIES:\n:EMAIL: jane\.doe@example\.com\n:BIRTHDAY: 1990-11-23\n:PHONE: 555 0100\n:END:/);
  const b = setField(a, listContacts([{ name: 'c', text: a }])[0], 'PHONE', '');
  assert.equal(b, text);
});

test('sets a tree field: a heading for each value, the others stay', () => {
  const ada = all()[2];
  const t = setField(text, ada, 'EMAIL', 'ada@x.org, ada2@x.org');
  const again = listContacts([{ name: 'c', text: t }])[2];
  assert.deepEqual(again.fields.filter((f) => f.key === 'EMAIL').map((f) => f.value), ['ada@x.org', 'ada2@x.org']);
  assert.ok(again.fields.some((f) => f.key === 'EMAIL_WORK'));
  assert.match(t, /\*\* ada@x\.org\n:PROPERTIES:\n:FIELDTYPE: email\n:END:\n\*\* ada2@x\.org\n:PROPERTIES:\n:FIELDTYPE: email\n:END:/);
  // replacing leaves the neighbors and the next contact alone
  const t2 = setField(t, again, 'EMAIL', 'only@x.org');
  const last = listContacts([{ name: 'c', text: t2 }]);
  assert.deepEqual(last[2].fields.filter((f) => f.key === 'EMAIL').map((f) => f.value), ['only@x.org']);
  assert.equal(last[3].title, 'Riverside Dental');
  assert.equal(setField(t2, last[2], 'EMAIL', ''), text);
});

test('adds, renames and deletes contacts in either layout', () => {
  for (const layout of ['flat', 'tree']) {
    const t = addContact(text, { title: 'Eve Adams', layout, fields: [['EMAIL', 'eve@x.org'], ['PHONE', '555 0102']] });
    const eve = listContacts([{ name: 'c', text: t }]).at(-1);
    assert.equal(eve.title, 'Eve Adams');
    assert.equal(eve.layout, layout);
    assert.deepEqual(eve.fields.map((f) => f.value), ['eve@x.org', '555 0102']);
    assert.equal(deleteContact(t, eve), text);
  }
  const r = renameContact(`* Anna :friend:\n:PROPERTIES:\n:EMAIL: a@x.org\n:END:\n`, { line: 0 }, 'Anna S.');
  assert.match(r, /^\* Anna S\. :friend:/);
});

test('updateContact changes only the fields that differ', () => {
  const jane = all()[0];
  const t = updateContact(text, jane, { title: 'Jane D.', values: { EMAIL: 'jane.doe@example.com', BIRTHDAY: '1990-11-24', PHONE: '' } });
  assert.equal(t, text.replace('* Jane Doe', '* Jane D.').replace(':BIRTHDAY: 1990-11-23', ':BIRTHDAY: 1990-11-24'));
});

test('a note in a verse block (what a vCard import writes) shows whole and changes in place', () => {
  const t = '* Anna\n:PROPERTIES:\n:KIND: individual\n:FIELDTYPE: name\n:END:\n** Note\n:PROPERTIES:\n:FIELDTYPE: note\n:END:\n#+BEGIN_VERSE\nLikes tea, and cake\nsecond line\n#+END_VERSE\n** a@x.org\n:PROPERTIES:\n:FIELDTYPE: email\n:END:\n';
  const anna = listContacts([{ name: 'c', text: t }])[0];
  assert.deepEqual(anna.fields.map((f) => [f.key, f.value]), [['NOTE', 'Likes tea, and cake\nsecond line'], ['EMAIL', 'a@x.org']]);
  const t2 = setField(t, anna, 'NOTE', 'One line');
  assert.match(t2, /\*\* One line\n:PROPERTIES:\n:FIELDTYPE: note\n:END:\n\*\* a@x\.org/);
  const t3 = setField(t2, listContacts([{ name: 'c', text: t2 }])[0], 'NOTE', 'A\n* B');
  assert.match(t3, /\*\* Note\n:PROPERTIES:\n:FIELDTYPE: note\n:END:\n#\+BEGIN_VERSE\nA\n,\* B\n#\+END_VERSE/);
  assert.equal(listContacts([{ name: 'c', text: t3 }])[0].fields[0].value, 'A\n* B');
});

test('every property and the text under the heading are there; a heading needs an org-contacts property to be a contact', () => {
  const t = '* Zoe :friend:\n:PROPERTIES:\n:EMAIL: z@x.org\n:GENDER: f\n:ICON: zoe.png\n:ID: abc\n:END:\nShe likes tea.\n\nSecond paragraph.\n* Only cell\n:PROPERTIES:\n:CELL: 555\n:END:\n* Ada\n:PROPERTIES:\n:KIND: individual\n:FIELDTYPE: name\n:END:\n** Dental;Ada;;;\n:PROPERTIES:\n:FIELDTYPE: n\n:END:\n** http://x/p.png\n:PROPERTIES:\n:FIELDTYPE: photo\n:END:\n** odd\n:PROPERTIES:\n:FIELDTYPE: made-up\n:END:\n';
  const [zoe, ...rest] = listContacts([{ name: 'c', text: t }]);
  assert.deepEqual(zoe.fields.map((f) => [f.key, !!f.extra]), [['EMAIL', false], ['GENDER', true], ['ICON', true], ['ID', true]]);
  assert.equal(zoe.body, 'She likes tea.\n\nSecond paragraph.');
  assert.deepEqual(rest.map((c) => c.title), ['Ada']);
  assert.deepEqual(rest[0].fields.map((f) => [f.key, !!f.extra]), [['N', false], ['PHOTO', false], ['MADE_UP', true]]);
});

test('finds by a property value', () => {
  const all = listContacts([{ name: 'c', text }]);
  assert.deepEqual(findContacts(all, { props: [{ key: 'email', value: 'EXAMPLE.com' }] }).map((c) => c.title), ['Jane Doe', 'John Smith']);
  assert.deepEqual(findContacts(all, { props: [{ key: 'Birthday', value: '1990' }] }).map((c) => c.title), ['Jane Doe']);
});

test('orderKeys puts e-mail, phone and address first, home before work, then the note and the photo last', async () => {
  const { orderKeys } = await import('../core/contactbook.js');
  assert.deepEqual(orderKeys(['NOTE', 'PHOTO', 'ORG', 'ADDRESS_WORK', 'EMAIL_WORK', 'EMAIL', 'ADDRESS_HOME', 'EMAIL_HOME', 'HOME_PHONE', 'WORK_PHONE', 'BIRTHDAY']),
    ['EMAIL_HOME', 'EMAIL_WORK', 'EMAIL', 'HOME_PHONE', 'WORK_PHONE', 'ADDRESS_HOME', 'ADDRESS_WORK', 'ORG', 'BIRTHDAY', 'NOTE', 'PHOTO']);
});
