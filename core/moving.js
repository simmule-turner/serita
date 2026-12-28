// What a file holds that is named from its own folder, and so stops working when the file goes to another folder.
// Written from the Org manual (External Links, Attachments, Include Files, In-buffer Settings).

const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
/** Whether a path starts at the file's own folder: not at the root, the home folder or a storage. */
const relative = (path) => path !== '' && !/^(?:[/~]|[a-z][a-z0-9]*:)/i.test(path);

/**
 * How many links and how many headings with attachments depend on the folder: { links, attached }.
 * `tag` is the tag that marks attachments (org-attach-auto-tag), or null for none.
 */
export function folderBound(text, { tag = 'ATTACH' } = {}) {
  let links = 0;
  for (const m of text.matchAll(/\[\[(?:file(?:\+\w+)?:([^\]\n]*)|(\.{1,2}\/[^\]\n]*))\]/gi)) if (relative((m[1] ?? m[2]).replace(/::.*$/, ''))) links++;
  for (const m of text.matchAll(/^[ \t]*#\+(?:include|setupfile):[ \t]*(?:"([^"\n]+)"|(\S+))/gim)) if (relative(m[1] ?? m[2])) links++;
  let attached = 0;
  for (const part of text.split(/^(?=\*+ )/m)) {
    const own = /^\*+ .*/.exec(part)?.[0] ?? '';
    const dir = /^[ \t]*:(?:ATTACH_)?DIR:[ \t]+(\S.*?)[ \t]*$/im.exec(part)?.[1];
    if (dir === undefined ? tag !== null && own.toLowerCase().includes(`:${tag.toLowerCase()}:`) && /^[ \t]*:ID:[ \t]+\S/im.test(part) : relative(dir)) attached++;
  }
  return { links, attached };
}

/** What is said before such a file is moved; null when nothing in it depends on the folder. */
export function movingWarning(text, options) {
  const { links, attached } = folderBound(text, options);
  const what = [links ? plural(links, 'link', 'links') : null, attached ? `the attachments of ${plural(attached, 'heading', 'headings')}` : null].filter(Boolean);
  if (!what.length) return null;
  const one = links === 1 && !attached;
  return `${what.join(' and ')} in it ${one ? 'is' : 'are'} relative to its folder and will stop working.`.replace(/^t/, 'T');
}
