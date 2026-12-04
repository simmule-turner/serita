// Syncing: the objects the exports are split into, what a sync sends and deletes, and the client against a server that is a map.
import test from 'node:test';
import assert from 'node:assert/strict';
import { calendarObjects, cardObjects, plan, hash, PREFIX } from '../core/sync.js';
import { exportIcs } from '../core/export-ics.js';
import { exportVcard } from '../core/vcard.js';
import { createCollection } from '../app/storage/davsync.js';
import { createSyncing } from '../app/ui/syncing.js';
import { createConfig } from '../app/ui/config.js';

const ORG = '* Pay rent\nDEADLINE: <2026-12-05 Sat>\n* Dentist\n<2026-12-07 Mon 10:00-11:00>\n';
const ICS = exportIcs(ORG, { name: 'plan', now: new Date(0) });

test('a calendar is split into one calendar per event or task', () => {
  const objs = calendarObjects(ICS);
  assert.ok(objs.length >= 2);
  for (const o of objs) {
    assert.match(o.name, /^serita-[0-9a-f]{16}\.ics$/);
    assert.equal((o.text.match(/BEGIN:(VEVENT|VTODO)/g) ?? []).length, 1);
    assert.match(o.text, /^BEGIN:VCALENDAR\r\nVERSION:2\.0/);
    assert.match(o.text, /END:VCALENDAR\r\n$/);
  }
  assert.equal(new Set(objs.map((o) => o.name)).size, objs.length);
});

test('contacts are split into one resource per card, named from the UID or the name', () => {
  const vcf = exportVcard('* Ann Lee\n:PROPERTIES:\n:EMAIL: ann@example.com\n:END:\n* Bo Ray\n:PROPERTIES:\n:EMAIL: bo@example.com\n:END:\n', { style: 'flat' });
  const cards = cardObjects(vcf);
  assert.equal(cards.length, 2);
  assert.ok(cards.every((c) => /^serita-[0-9a-f]{16}\.vcf$/.test(c.name) && c.text.startsWith('BEGIN:VCARD') && c.text.endsWith('END:VCARD\r\n')));
  assert.ok(cards.every((c) => /\r\nUID:[0-9a-f]{16}@serita\r\n/.test(c.text)), 'a card without a UID is given one, as CardDAV servers such as Radicale require');
  const adr = (line) => cardObjects(`BEGIN:VCARD\r\nVERSION:3.0\r\nFN:Pat\r\n${line}\r\nEND:VCARD\r\n`)[0].text.replace(/\r\n /g, '').split('\r\n').find((l) => l.startsWith('ADR'));
  assert.equal(adr('ADR;TYPE=work:100 W Southlake Blvd\\nSouthlake\\, TX 76092\\nUSA'), 'ADR;TYPE=work:100 W Southlake Blvd\\nSouthlake\\, TX 76092\\nUSA;;;;;;', 'an address of one field gets the six empty ones');
  assert.equal(adr('ADR;TYPE=work:;;100 W;Town;TX;76092;USA'), 'ADR;TYPE=work:;;100 W;Town;TX;76092;USA', 'seven fields stay as they are');
  assert.equal(adr('ADR;TYPE="work";LABEL="a: b":;;1 St;C'), 'ADR;TYPE="work";LABEL="a: b":;;1 St;C;;;', 'a colon in a quoted LABEL is not the start of the value');
  assert.equal(adr('ADR;TYPE=home:a\\;b;c'), 'ADR;TYPE=home:a\\;b;c;;;;;', 'an escaped semicolon is not a separator');
  const photo = (v) => cardObjects(`BEGIN:VCARD\r\nVERSION:${v}\r\nFN:Pat\r\nPHOTO:https://x.example/p.jpg\r\nEND:VCARD\r\n`)[0].text;
  assert.match(photo('3.0'), /\r\nPHOTO;VALUE=uri:https:\/\/x\.example\/p\.jpg\r\n/, 'a 3.0 photo address says it is a URI');
  assert.match(photo('2.1'), /\r\nPHOTO;VALUE=url:https:/);
  assert.match(photo('4.0'), /\r\nPHOTO:https:/, 'in 4.0 a URI is the default');
  const own = cardObjects('BEGIN:VCARD\r\nVERSION:3.0\r\nUID:abc\r\nFN:Cy\r\nEND:VCARD\r\n')[0];
  assert.equal((own.text.match(/^UID:/gm) ?? []).length, 1, 'a card with a UID keeps it');
});

test('a plan sends what is new or changed and deletes only our objects that are no longer wanted', () => {
  const a = { name: `${PREFIX}a.ics`, text: 'A' }; const b = { name: `${PREFIX}b.ics`, text: 'B' };
  let p = plan([a, b], [], {});
  assert.deepEqual(p.put.map((x) => x.name), [a.name, b.name]);
  p = plan([a, b], [a.name, b.name], p.manifest);
  assert.deepEqual(p.put, []);
  p = plan([a, { ...b, text: 'B2' }], [a.name, b.name, 'mine.ics', `${PREFIX}gone.ics`], { [a.name]: hash('A'), [b.name]: hash('B') });
  assert.deepEqual(p.put.map((x) => x.name), [b.name]);
  assert.deepEqual(p.remove, [`${PREFIX}gone.ics`]);
  assert.deepEqual(plan([a], [], { [a.name]: hash('A') }).put.map((x) => x.name), [a.name], 'an object the server lacks is sent again');
});

/** A calendar server that is a map from name to text. */
function server(files = new Map(), { user = 'me', pass = 'pw' } = {}) {
  const calls = [];
  const fetch = async (url, init) => {
    calls.push(`${init.method} ${new URL(url).pathname}`);
    if (init.headers.Authorization !== `Basic ${btoa(`${user}:${pass}`)}`) return new Response('no', { status: 401 });
    const name = decodeURIComponent(new URL(url).pathname.split('/').pop());
    if (init.method === 'PROPFIND') {
      const rows = [...files.keys()].map((n) => `<response><href>/cal/${encodeURIComponent(n)}</href></response>`).join('');
      return new Response(`<?xml version="1.0"?><multistatus xmlns="DAV:"><response><href>/cal/</href></response>${rows}</multistatus>`, { status: 207 });
    }
    if (init.method === 'PUT') { files.set(name, init.body); return new Response('', { status: 201 }); }
    if (init.method === 'DELETE') { files.delete(name); return new Response(null, { status: 204 }); }
    return new Response('', { status: 405 });
  };
  return { files, calls, fetch };
}

const syncer = (srv, settings, secrets = {}, texts = {}) => {
  const mem = new Map();
  const store = { getItem: (k) => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, v) };
  const config = createConfig(store);
  config.update({ settings, secrets });
  return createSyncing({ config, store, now: () => new Date(2026, 11, 3, 19, 41), fetch: srv.fetch, texts: { calendar: async () => [ICS], contacts: async () => [], ...texts } });
};

test('a sync puts every object, a second sends nothing, and a removed event is deleted', async () => {
  const srv = server(new Map([['keep-me.ics', 'x']]));
  let ics = ICS;
  const s = syncer(srv, { 'sync.calendar': 'https://dav.example.com/cal/', 'sync.webdav': 'false', 'sync.username': 'me' }, { 'sync.password': 'pw' }, { calendar: async () => [ics] });
  const first = await s.sync();
  assert.ok(first.calendar.put >= 2);
  assert.ok(srv.files.has('keep-me.ics'), 'a resource that is not ours stays');
  const again = await s.sync();
  assert.equal(again.calendar.put, 0);
  ics = exportIcs('* Dentist\n<2026-12-07 Mon 10:00-11:00>\n', { name: 'plan', now: new Date(0) });
  const third = await s.sync();
  assert.ok(third.calendar.removed >= 1, JSON.stringify(third));
  assert.match(s.line('calendar'), /^19:41, \d+ events$/);
});

test('rebuild deletes our objects and sends them all again', async () => {
  const srv = server();
  const s = syncer(srv, { 'sync.calendar': 'https://dav.example.com/cal/', 'sync.webdav': 'false', 'sync.username': 'me' }, { 'sync.password': 'pw' });
  const first = await s.sync();
  const r = await s.sync({ only: 'calendar', rebuild: true });
  assert.equal(r.calendar.put, first.calendar.put);
  assert.equal(r.calendar.removed, first.calendar.put);
});

test('the WebDAV login is used when asked, and a refused login stops automatic syncing', async () => {
  const srv = server(new Map(), { user: 'dav', pass: 'secret' });
  const s = syncer(srv, { 'sync.calendar': 'https://dav.example.com/cal/', 'webdav.username': 'dav' }, { 'webdav.password': 'secret' });
  assert.equal(s.settings().useWebdav, true);
  assert.ok((await s.sync()).calendar.put >= 2);
  const bad = syncer(server(new Map(), { user: 'dav', pass: 'other' }), { 'sync.calendar': 'https://dav.example.com/cal/', 'webdav.username': 'dav' }, { 'webdav.password': 'secret' });
  const r = await bad.sync();
  assert.match(r.calendar.error, /refused/);
  assert.match(bad.line('calendar'), /^\d\d:\d\d, Server 401: the user name or password was refused$/);
  assert.equal(bad.stopped(), true);
  bad.resume();
  assert.equal(bad.stopped(), false);
});

test('without addresses nothing is sent, and a missing login is an error', async () => {
  const srv = server();
  assert.deepEqual(await syncer(srv, {}).sync(), { calendar: null, contacts: null });
  assert.equal(srv.calls.length, 0);
  const r = await syncer(srv, { 'sync.calendar': 'https://dav.example.com/cal/', 'sync.webdav': 'false' }).sync({ only: 'calendar' });
  assert.match(r.calendar.error, /user name and password/);
});

test('the collection reports a missing calendar', async () => {
  const col = createCollection({ url: 'https://dav.example.com/none/', username: 'a', password: 'b', fetch: async () => new Response('', { status: 404 }) });
  await assert.rejects(() => col.list(), /no calendar or address book/);
});

test('the log names each request and, when a server refuses an object, what it said and what was sent', async () => {
  const lines = [];
  const fetch = async (url, init) => {
    if (init.method === 'PROPFIND') return new Response('<?xml version="1.0"?><multistatus xmlns="DAV:"><response><href>/book/</href></response></multistatus>', { status: 207 });
    return new Response('Bad Request', { status: 400 });
  };
  const mem = new Map();
  const store = { getItem: (k) => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, v) };
  const config = createConfig(store);
  config.update({ settings: { 'sync.contacts': 'https://dav.example.com/book/', 'sync.webdav': 'false', 'sync.username': 'me' }, secrets: { 'sync.password': 'pw' } });
  const s = createSyncing({ config, store, now: () => new Date(0), fetch, log: (t) => lines.push(t), texts: { calendar: async () => [], contacts: async () => ['BEGIN:VCARD\r\nVERSION:3.0\r\nFN:Ann\r\nEND:VCARD\r\n'] } });
  const r = await s.sync({ only: 'contacts' });
  assert.match(r.contacts.refused[0].error, /400: Bad Request/);
  const log = lines.join('\n');
  assert.match(log, /PROPFIND https:\/\/dav\.example\.com\/book\/: 207/);
  assert.match(log, /PUT https:\/\/dav\.example\.com\/book\/serita-[0-9a-f]{16}\.vcf: 400, sent \d+ characters/);
  assert.match(log, /refused: Bad Request\nsent: BEGIN:VCARD \| VERSION:3\.0 \| UID:[0-9a-f]{16}@serita \| FN:Ann/);
  assert.doesNotMatch(log, /pw/);
  assert.match(s.line('contacts'), /^\d\d:\d\d, 0 contacts, 1 refused: Ann \(Server 400: Bad Request\)$/, 'the sheet shows the time of a try with refusals as well');
});

test('a refused object does not stop the others, is named, and is tried again next time; a refused login still stops', async () => {
  const files = new Map();
  let refuse = true;
  const calls = [];
  const fetch = async (url, init) => {
    const name = decodeURIComponent(new URL(url).pathname.split('/').pop());
    if (init.method === 'PROPFIND') return new Response(`<?xml version="1.0"?><multistatus xmlns="DAV:"><response><href>/book/</href></response>${[...files.keys()].map((n) => `<response><href>/book/${n}</href></response>`).join('')}</multistatus>`, { status: 207 });
    calls.push(name);
    if (init.method === 'PUT' && refuse && init.body.includes('FN:Bad Card')) return new Response('Bad Request', { status: 400 });
    if (init.method === 'PUT') { files.set(name, init.body); return new Response('', { status: 201 }); }
    return new Response(null, { status: 204 });
  };
  const card = (fn) => `BEGIN:VCARD\r\nVERSION:3.0\r\nFN:${fn}\r\nN:;${fn};;;\r\nEND:VCARD\r\n`;
  const mem = new Map();
  const store = { getItem: (k) => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, v) };
  const config = createConfig(store);
  config.update({ settings: { 'sync.contacts': 'https://dav.example.com/book/', 'sync.webdav': 'false', 'sync.username': 'me' }, secrets: { 'sync.password': 'pw' } });
  const s = createSyncing({ config, store, now: () => new Date(2026, 11, 3, 22, 22), fetch, texts: { calendar: async () => [], contacts: async () => [card('Ann'), card('Bad Card'), card('Cy')] } });
  const r = await s.sync({ only: 'contacts' });
  assert.equal(r.contacts.error, undefined);
  assert.equal(r.contacts.put, 2, 'the cards after the refused one were sent');
  assert.equal(files.size, 2);
  assert.deepEqual(r.contacts.refused.map((x) => x.label), ['Bad Card']);
  assert.equal(s.line('contacts'), '22:22, 2 contacts, 1 refused: Bad Card (Server 400: Bad Request)');
  refuse = false;
  const again = await s.sync({ only: 'contacts' });
  assert.equal(again.contacts.put, 1, 'only the refused card is sent again');
  assert.equal(s.line('contacts'), '22:22, 3 contacts');
});
