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
