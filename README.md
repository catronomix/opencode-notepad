# opencode-notepad

<img width="1206" height="581" alt="image" src="https://github.com/user-attachments/assets/5a64ffe3-ecda-4a86-b389-22a1a9a41d6f" />
<img width="1333" height="729" alt="image" src="https://github.com/user-attachments/assets/3c8b6f3b-7bd8-47cd-87d8-4f6d8e1afab3" />

[![npm](https://img.shields.io/npm/v/@catronomix/opencode-notepad?cacheSeconds=3600)](https://www.npmjs.com/package/@catronomix/opencode-notepad)
[![license](https://img.shields.io/npm/l/@catronomix/opencode-notepad?cacheSeconds=3600)](LICENSE)
[![node](https://img.shields.io/node/v/@catronomix/opencode-notepad?cacheSeconds=3600)](https://nodejs.org)

Your chat is not a notepad — but your thoughts do not always arrive as messages.

Drafting a prompt, collecting context, keeping a checklist, stashing a snippet
for later: all of that used to mean polluting the transcript with messages you
never wanted to send, or losing the text the moment the tab closed. `notepad`
gives every chat its own scratchpad. Press `/note`, write in a calm full-screen
editor, and keep the whole thing out of the conversation — and out of your
context window (see [Privacy](#privacy)) — until you decide it belongs there.

When it is ready, insert it into the prompt, save it to a file, or hand it to a
model. Until then it just sits there, one keystroke away, surviving restarts and
costing no tokens.

## Install

The package has a server part (`.` → `dist/index.js`) and a TUI part
(`./tui` → `dist/tui.js`), so a single entry loads both.

```sh
opencode plugin add @catronomix/opencode-notepad
```

Or add it to `plugins` in `~/.config/opencode/opencode.jsonc` yourself:

```jsonc title="~/.config/opencode/opencode.jsonc"
{
  "$schema": "https://opencode.ai/config.json",
  "plugins": ["@catronomix/opencode-notepad"],
}
```

### From a checkout

Point the entry at the directory and pass options there:

```jsonc
{
  "plugins": [
    { "package": "C:/path/opencode-notepad", "options": { "indent": 2 } },
  ],
}
```

For a local install (OpenCode resolves `@opencode/plugin`, `@opentui/*` and
`solid-js` from its own runtime), build the two entries and copy them into
`~/.config/opencode/plugins/opencode-notepad/`:

```sh
npm install && npm run build
cp dist/*.js ~/.config/opencode/plugins/opencode-notepad/
```

OpenCode discovers that directory by file name (`index` and `tui`). Restart the
TUI to pick it up.

## Configuration

| option   | default | meaning                                                            |
| -------- | ------- | ------------------------------------------------------------------ |
| `indent` | `2`     | One indentation level, added by <kbd>Ctrl</kbd>+<kbd>Return</kbd> on top of the current line's own indentation. A number of spaces or a literal string such as `"\t"`. |

### Note settings

<kbd>/noteconfig</kbd> (or the palette's **Note settings**) opens a small menu.
The only setting today is **Formatting model**: a searchable list of the
available chat models. The default, **Chat model (default)**, is whatever model
the prompt has selected.

The choice is durable and applies to every chat. `Format` and `Btw` always ask
the model for its lowest thinking variant (`low`, then `minimal`) — never
`none` and never the deep effort selected for chatting. When a formatting model
is picked, its own variant list is used, not the chat model's.

## Keys

| key                                       | action                                              |
| ----------------------------------------- | --------------------------------------------------- |
| <kbd>/note</kbd>, palette “Note”           | open the scratchpad for the current chat            |
| <kbd>/note</kbd> <kbd>text</kbd>           | append `text` to the chat's note; on a screen with no chat, commit a fresh chat, append there and land in it, without sending it |
| <kbd>/noteconfig</kbd>, palette “Note settings” | choose the model used by `Format` (searchable list of chat models) |
| <kbd>Esc</kbd>                             | close the filename dialog, else the scratchpad in one press; cancels a running call |
| <kbd>Tab</kbd>                             | move focus between the editor and the button bar    |
| <kbd>Return</kbd>                          | newline (the page takes it back from the host's `input.submit` binding) |
| <kbd>Ctrl</kbd>+<kbd>Return</kbd>          | newline, carrying the current line's indentation and adding one level |
| <kbd>Home</kbd> / <kbd>End</kbd>           | start / end of the current line (<kbd>Shift</kbd> selects to it) |
| <kbd>PgUp</kbd> / <kbd>PgDn</kbd>          | a screen up / down (<kbd>Shift</kbd> selects)       |
| <kbd>Ctrl</kbd>+<kbd>C</kbd>               | copy the selection                                  |
| <kbd>Ctrl</kbd>+<kbd>Insert</kbd>          | copy the selection (the POSIX copy)                 |
| <kbd>Ctrl</kbd>+<kbd>V</kbd>               | paste the clipboard into the note                   |
| <kbd>Shift</kbd>+<kbd>Insert</kbd>         | paste — handled by the terminal, not by this plugin |
| <kbd>←</kbd> <kbd>→</kbd> in the bar       | pick a button                                       |
| <kbd>Return</kbd> / <kbd>Space</kbd>       | press the selected button                           |

Typing one of `* ~ - ( [ { % $ < \` ' " | : ^ _ /` with text selected wraps the
selection instead of replacing it, and the inner text stays selected so the
wrapper chains: select a word, press `*` twice, get `**word**`.

## Buttons

The bracketed letter is the shortcut — pressing it presses the button.

| button     | action                                                                    |
| ---------- | ------------------------------------------------------------------------- |
| `[i]nsert` | put the note (or the selected fragment) into the chat input and close      |
| `[c]lear`  | empty the note                                                             |
| `[s]ave`   | prompt for a file name (default `NOTE.md`) and write it in the chat's working directory |
| `[l]oad`   | `@./`-style path completion; <kbd>Return</kbd> opens the first match       |
| `[f]ormat` | copy-edit the note with the formatting model             |
| `[b]tw`    | answer the note as a side question, with the chat as context, and append   |

`Format` uses the model picked in **Note settings** (<kbd>/noteconfig</kbd>), or
the chat's selected model when none is picked. Both `Format` and `Btw` ask for
the lowest thinking variant the model offers (typically `low`). The `Format`
prompt is just instructions plus the note text: the chat transcript is never
included.

`Format` and `Btw` use the stateless generation endpoint: the request never
belongs to a session, so the answer never appears as an assistant turn and no
session message is created. They are model calls, not local operations — see
[Privacy](#privacy). `Btw` reads the session's messages through the client API
and inlines them into the prompt, as the first block - the conversation stays a
stable prefix, then the note, then the instruction - so provider prompt caching
keeps working across questions.

## Privacy

The note is stored outside the chat, but it is not hidden from everything:

- `Insert` moves the note (or the selection) into the chat input. From there it
  becomes part of a message and is sent to the model like any other prompt.
- `Format` sends the note text to the configured provider and replaces the note
  with the answer.
- `Btw` sends the note **and the chat transcript** to the configured provider,
  because the transcript is what the side question is asked against.

Neither call creates a session message, and the note never enters the chat
context by itself; the transmissions above are the requests themselves.

## Notes and limits

- The scratchpad is a plugin route: a full-screen page with a centred panel at
  70% width and height, at least 80 columns wide and never wider than the
  terminal. The TUI plugin API has no floating layer above the chat, so the chat
  is hidden while the note is open.
- Loading and writing are bounded. A file load is refused — status line, error
  toast, note left exactly as it was — when the path is not a regular file, is
  larger than 1 MiB, or contains NUL bytes. The note itself is held to the same
  1 MiB: a paste that would grow past it is refused, and text kept in the editor
  past the cap is not written to the store; closing the page discards that text,
  since the toast already fired while typing and the store keeps the last note
  under the cap.
- `Insert` returns to the note's own chat, waits for its prompt to come back, and
  writes into that edit buffer; the note stays there for the next message. When
  no prompt is found the page says so in a toast and inserts nothing — it never
  pastes into another buffer and never opens a different session.
- Closing returns to the exact screen the note was opened over — the route
  snapshot the host's own full-screen pages keep — so no new tab is opened and
  the chat is not re-resolved. One <kbd>Esc</kbd> closes the filename dialog and
  the next closes the note; a press that settles the dialog never also leaves.
- `[s]ave` and `[l]oad` resolve paths against the current chat's working
  directory (the session's `location.directory`, falling back to the project
  directory), never against the directory the TUI was launched in. The dialog
  shows the resolved directory. Default save name is exactly `NOTE.md`.
- Both share one dialog: same box, same title/hint rows, and no
  path completions until something has been typed. While the dialog is open it
  owns the keyboard — the note's textarea is blurred and not focusable. Clicking
  a completion row fills the field with that row's path and leaves the dialog
  open; only <kbd>Return</kbd> or <kbd>Tab</kbd> commits.
- A brand-new chat has no session yet; opening the note commits one through the
  API (no prompt, no model call) so the note has somewhere stable to live.
  Leaving a note that is still empty (not a single character) deletes that chat
  again and returns to the new-chat screen; leaving any note with text — even
  only whitespace — opens the chat the note belongs to, the same chat `Insert`
  targets, without pasting, so the text stays reachable. That chat
  is remembered as chat-less: if you close its tab before ever sending a
  message, the note asks whether to delete the chat and its note (No keeps both
  and leaves the tab closed). Chatting in it, or inserting the note, forgets the
  question silently. The list is stored beside the notes and survives a restart,
  so it can never delete a chat you have since used.
- Deleting a chat empties its note record. The record itself stays on disk as an
  empty store file: the TUI storage API can read, write and overwrite a key but
  has no `remove`, so one (empty) file per session is retained. Notes written
  under the old, lossy key layout are copied into the reversible key the first
  time their session is opened, and the old record is emptied the same way —
  only for session IDs the old encoding could represent without loss.
- **Known limitation: clipboard keys on Windows terminals.** Copy writes the
  selection to the Windows clipboard (`Set-Clipboard`, with OSC 52 alongside it)
  and paste reads that clipboard back (with OSC 52 as the fallback), so the two
  directions use the same store. What the page cannot control is the terminal:
  Windows Terminal, conhost and ThinkTerm each claim
  <kbd>Ctrl</kbd>+<kbd>Insert</kbd> (their own copy) and
  <kbd>Shift</kbd>+<kbd>Insert</kbd> (their own paste) before the application
  sees them. In ThinkTerm that terminal-side copy has no terminal selection to
  take and empties the clipboard, which reads as the note wiping it; the note
  never receives the key at all. Use <kbd>Ctrl</kbd>+<kbd>C</kbd> and
  <kbd>Ctrl</kbd>+<kbd>V</kbd>, which are not claimed by the terminal and always
  reach the page. <kbd>Shift</kbd>+<kbd>Insert</kbd> pastes through the
  terminal's own path and is expected to work everywhere; that has only been
  observed on ThinkTerm so far.
  - *Issue note:* confirmed on Windows only (cmd/PowerShell for
    <kbd>Ctrl</kbd>+<kbd>Insert</kbd>, ThinkTerm for <kbd>Shift</kbd>+<kbd>Insert</kbd>).
    Needs verification on a POSIX terminal and on a ThinkTerm build with a real
    selection. If a terminal does forward the keys, they reach the page: both
    <kbd>Ctrl</kbd>+<kbd>Insert</kbd> and <kbd>Ctrl</kbd>+<kbd>C</kbd> are bound
    to the same copy, and <kbd>Shift</kbd>+<kbd>Insert</kbd> is not bound at all.

## Development

```sh
npm install
npm run typecheck
npm test
npm run build      # tsup: src/index.ts + src/tui.tsx -> dist/ (gitignored)
npm run release-check   # build, pack and install the tarball as a consumer does
```

`src/tui.tsx` is compiled with the same Solid transform OpenCode applies when it
loads a `.tsx` plugin (`babel-preset-solid`, universal mode, `@opentui/solid`),
so the built `dist/tui.js` is the JS the host used to produce at load time.

## License

MIT
