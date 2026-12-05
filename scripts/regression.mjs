/**
 * Focused regressions for the three behaviours the overlay promises beyond the
 * editor: a clicked completion row fills the filename field (#5), `/note <text>`
 * appends to the session's note within the cap (#6), and a note still under the
 * legacy key is migrated before anything writes over it.
 *
 * Not shipped: `files` in package.json lists src only. Run with `npm test`.
 */
import assert from "node:assert/strict"

import { FLAGS_KEY, homeAppendKey, legacyNoteKey, noteKey } from "../src/keys.ts"
import { MAX_NOTE_BYTES, appendNoteText, noteTooLarge, readNote } from "../src/note.ts"
import { pickMatch, pickMatchAt, slashNoteInput } from "../src/rules.ts"

// #5 A click fills the field exactly as Tab settles it: the row's label is the
// input text, the caret sits after it, and nothing is submitted (this function
// only returns a field state).
const file = { path: "/w/notes/today.md", label: "notes/today.md", directory: false }
const picked = pickMatch("notes/tod", file)
assert.equal(picked.text, "notes/today.md")
assert.equal(picked.caret, picked.text.length)
// A row picked from an `@`-decorated query keeps the decoration.
assert.equal(pickMatch("@./sr", { path: "/w/src/", label: "./src/", directory: true }).text, "@./src/")
// A click names its row; a row that is no longer listed is a no-op.
assert.deepEqual(pickMatchAt([file], 0, "notes/tod"), picked)
assert.equal(pickMatchAt([file], 1, "notes/tod"), undefined)
assert.equal(pickMatchAt([], 0, "notes/tod"), undefined)

// `/note` with text appends, a bare `/note` opens the page.
assert.deepEqual(slashNoteInput(undefined), { kind: "open" })
assert.deepEqual(slashNoteInput("   "), { kind: "open" })
assert.deepEqual(slashNoteInput("  hello  "), { kind: "append", text: "hello" })

// The home-screen append record is per directory and namespaces nothing else:
// two projects never share a chat, and the key can never be read as a note.
assert.notEqual(homeAppendKey("/work/a"), homeAppendKey("/work/b"))
// Encoding the directory, not sanitising it, keeps "a b" and "a-b" apart.
assert.notEqual(homeAppendKey("/work/a b"), homeAppendKey("/work/a-b"))
assert.notEqual(homeAppendKey("/work/a"), noteKey("/work/a"))
assert.notEqual(homeAppendKey("/work/a"), FLAGS_KEY)

// #6 Appending separates with one newline when the note is not empty, and adds
// none to an empty note.
assert.equal(appendNoteText("", "hello"), "hello")
assert.equal(appendNoteText("note", "more"), "note\nmore")
assert.equal(appendNoteText("note\n", "more"), "note\nmore")
// The cap is measured on the appended result: an append that would cross it is
// refused, leaving the note as it was.
assert.equal(noteTooLarge(appendNoteText("x".repeat(MAX_NOTE_BYTES), "more")), true)
assert.equal(noteTooLarge(appendNoteText("", "x".repeat(MAX_NOTE_BYTES))), false)

// Legacy migration: a session whose text exists only under the old key must be
// migrated by the same read `/note <text>` uses, or the append lands on an
// empty note and strands the old text. A minimal stand-in for the host's store.
function fakeStorage(records) {
  const map = new Map(Object.entries(records))
  return {
    map,
    store(key, options) {
      if (!map.has(key)) map.set(key, { ...options.initial })
      const record = map.get(key)
      return [
        record,
        async (mutation) => {
          mutation(record)
        },
      ]
    },
  }
}

const sessionID = "ses_legacynote"
const storage = fakeStorage({ [legacyNoteKey(sessionID)]: { text: "old text" } })
const read = readNote(storage, sessionID)
assert.equal(read.text, "old text")
assert.ok(read.migration, "a legacy-only note must report its migration")
await read.migration
assert.equal(storage.map.get(noteKey(sessionID)).text, "old text")
assert.equal(storage.map.get(legacyNoteKey(sessionID)).text, "")

// `/note more` on top of that read: the append keeps the old text, in order.
assert.equal(appendNoteText(read.text, "more"), "old text\nmore")

// The migration happens once: the next read comes from the new key alone.
const again = readNote(storage, sessionID)
assert.equal(again.text, "old text")
assert.equal(again.migration, undefined)

console.log("regression ok")
