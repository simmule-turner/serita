# Serita conformance corpus

Questions for GNU Emacs, used as a black-box oracle. This repository holds data and one small script. It is separate from the Serita code and is never imported by it.

## Run

Needs GNU Emacs (30.1 so far) and a POSIX shell.

    sh harness/run.sh
    zip -r results.zip results

Each case runs in a fresh `emacs -Q --batch` process with a 30-second limit. Send `results.zip` back.

## Case format

    { "id": "tab-heading-2", "question": "...", "input": "<file text>",
      "line": 1, "col": 0, "keys": "TAB TAB" }

`keys` uses the key-description syntax; the cursor starts at `line` (1-based) and `col`. An empty `keys` records the state on opening.

## Result format

`meta` (Emacs and Org versions), `text`, `lines` (per line: visible, and what hides its line end), `point` (line, col), `error` (symbol or false), `messages` (count), `words` (all-caps words from messages), `prompts` (the prompt of each question read from the minibuffer or by a read-char function) and `texts` (the text of each message).

## Rules

Cases are written by us. The script uses only documented interfaces. Results are facts about behavior and are not read while writing a module; a comparer reports mismatches afterward.
