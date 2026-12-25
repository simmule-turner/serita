# Contributing

Serita is MIT licensed. Documentation and examples are CC BY 4.0 or CC0. This project is a clean-room implementation; the rules below come from SPEC section 3 and are enforced in CI where a machine can check them.

## Rules

1. Do not read, paste, port or translate GNU Emacs or Org source, compiled or not, or the org-pwa source. Ask Emacs instead: the answers to our own questions (SPEC 11) are facts about behavior, and may be read while writing a module and kept in `test/fixtures/` for the tests. Documentation strings and help texts may not.
2. The Org Mode Compact Guide is the first reference for behavior, and the Org, Emacs and Emacs Lisp manuals the second. Do not copy their text (it is GFDL). Write all documentation and help in your own words.
3. Key names, command names and file syntax are interfaces and may be used. Prose, examples and data tables from GPL or GFDL sources may not. File-format keywords and the default values of settings count as interfaces; translations, symbol tables, style sheets and help texts do not.
4. Write parsers, the Lisp interpreter, the date reader, the table calculator and the export engine from the written description of what they accept and produce.
5. Add a PROVENANCE.md entry for every module: who wrote it, which documents it came from, and a statement that no encumbered code was consulted.
6. Every commit carries a DCO sign-off (`git commit -s`). `npm install` installs a commit-msg hook that adds it when missing; `.dco-exempt` lists the few commits made before that.

## Dependencies

Only MIT, BSD, ISC, Apache-2.0 or similar. `npm run check` fails on anything else.

## Checks

    npm run check        license, deny-list, provenance, DCO
    npm test             all tests
    node --test test/<file>.test.js    one module's tests

## Putting a release zip into the repository

    node tools/push-release.mjs --dry-run ~/Downloads/serita-v0.17.107.zip ~/src/serita    show what would run
    node tools/push-release.mjs ~/Downloads/serita-v0.17.107.zip ~/src/serita              unzip, commit, push

The commit is "Serita 0.17.107", signed off, with the files of the zip only. The directory is the current one when it is left out. The tool stops, with nothing changed, when the repository has changes that are not committed or the zip is not a release. Files that the release no longer has are listed and kept; `--delete` removes them. It needs git and unzip.
