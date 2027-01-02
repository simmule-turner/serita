// Checks a shell through the bridge: the same calls the app makes. It runs in the shell's page (selftest.html) and, against the mock shell, in the unit tests.
// `call` is the bridge's call; `say(line)` reports each step as "ok ..." or "FAIL ...".

export async function selftest(call, say, { folderName } = {}) {
  let failed = 0;
  const check = (name, cond, detail = '') => { if (!cond) failed++; say(`${cond ? 'ok' : 'FAIL'} ${name}${detail ? ` (${detail})` : ''}`); };
  const attempt = async (name, fn) => { try { await fn(); } catch (e) { failed++; say(`FAIL ${name} (${e.code ?? ''} ${e.message})`); } };

  let hello;
  await attempt('hello', async () => {
    hello = await call('hello');
    check('hello names the phone', ['android', 'ios'].includes(hello.platform), `${hello.platform} ${hello.version}`);
    check('capabilities listed', ['notify', 'links', 'clipboard', 'files'].every((c) => typeof hello.capabilities?.[c]?.available === 'boolean'));
  });
  await attempt('clipboard', async () => {
    await call('clipboard.write', { text: 'serita héllo' });
    check('clipboard round trip', (await call('clipboard.read')).text === 'serita héllo');
  });
  await attempt('secrets', async () => {
    const kept = await call('secrets.read');
    check('the saved passwords can be read', kept.lost === false);
    if (kept.lost) return;
    const text = kept.text ?? '{}'; // what is there is written back as it was, so the test loses nothing
    await call('secrets.write', { text });
    check('and come back after a write', (await call('secrets.read')).text === text);
    const { key } = await call('secrets.info');
    check('the phone says what holds the key', typeof key === 'string', key);
  });
  let folder = null;
  if (hello && !hello.capabilities?.files?.available) say(`skipped files: ${hello.capabilities?.files?.reason ?? 'not available'}`);
  else await attempt('pick folder', async () => {
    say('choose a folder in the picker (use an empty one for the test)');
    folder = (await call('fs.pickFolder'))?.path ?? null;
    check('folder granted', folder !== null, folder ?? 'cancelled');
  });
  if (folder) {
    const p = (rest) => `${folder}/${rest}`;
    await attempt('files', async () => {
      const made = await call('fs.write', { path: p('serita-test/a.org'), text: '* One\né\n' });
      check('new file written in a new subfolder', made.ok === true && typeof made.version === 'string');
      const again = await call('fs.write', { path: p('serita-test/a.org'), text: 'x' });
      check('a second write without a version conflicts', again.ok === false && again.conflict?.theirs === '* One\né\n');
      const read = await call('fs.read', { path: p('serita-test/a.org') });
      check('read gives the text and the version', read.text === '* One\né\n' && read.version === made.version);
      const next = await call('fs.write', { path: p('serita-test/a.org'), text: '* Two\n', baseVersion: read.version });
      check('write with the current version', next.ok === true && next.version !== read.version);
      const stale = await call('fs.write', { path: p('serita-test/a.org'), text: 'mine', baseVersion: read.version });
      check('write with a stale version conflicts', stale.ok === false && stale.conflict?.theirs === '* Two\n');
      check('a missing file reads as null', (await call('fs.read', { path: p('serita-test/none.org') })) === null);
      const bytes = btoa(String.fromCharCode(0, 255, 10, 13, 128));
      check('bytes written once', (await call('fs.writeBytes', { path: p('serita-test/b.bin'), base64: bytes })).ok === true);
      check('bytes never overwrite', (await call('fs.writeBytes', { path: p('serita-test/b.bin'), base64: bytes })).exists === true);
      check('bytes read back', (await call('fs.readBytes', { path: p('serita-test/b.bin') })).base64 === bytes);
      const all = (await call('fs.entries', { prefix: p('serita-test/'), shallow: false })).map((e) => e.path);
      check('entries list the files', all.includes(p('serita-test/a.org')) && all.includes(p('serita-test/b.bin')), all.join(', '));
      const top = await call('fs.entries', { prefix: p(''), shallow: true });
      check('shallow entries show the subfolder', top.some((e) => e.path === p('serita-test/') && e.folder === true));
      await call('fs.remove', { path: p('serita-test/a.org') });
      await call('fs.remove', { path: p('serita-test/b.bin') });
      check('removed', (await call('fs.read', { path: p('serita-test/a.org') })) === null);
    });
  }
  if (hello?.capabilities?.notify?.available) {
    await attempt('reminder', async () => {
      await call('notify.schedule', { id: 'selftest', at: Date.now() + 60000, title: 'Serita self-test' });
      check('reminder scheduled for one minute from now', true);
      await call('notify.cancel', { id: 'selftest' });
      check('reminder cancelled', true);
    });
  } else say(`skipped reminder: ${hello?.capabilities?.notify?.reason ?? 'not available'}`);
  say(failed === 0 ? 'all ok' : `${failed} failed`);
  return failed;
}
