/**
 * Focused regressions for the two behaviours the overlay promises beyond the
 * editor: a clicked completion row fills the filename field (#5), and
 * `/note <text>` appends to the session's note within the cap (#6).
 *
 * Not shipped: `files` in package.json lists src only. Run with `npm test`.
 */
import assert from "node:assert/strict"

import { MAX_NOTE_BYTES, appendNoteText, noteTooLarge } from "../src/note.ts"
import { pickMatch } from "../src/rules.ts"

// #5 A click fills the field exactly as Tab settles it: the row's label is the
// input text, the caret sits after it, and nothing is submitted (this function
// only returns a field state).
const file = { path: "/w/notes/today.md", label: "notes/today.md", directory: false }
const picked = pickMatch("notes/tod", file)
assert.equal(picked.text, "notes/today.md")
assert.equal(picked.caret, picked.text.length)
// A row picked from an `@`-decorated query keeps the decoration.
assert.equal(pickMatch("@./sr", { path: "/w/src/", label: "./src/", directory: true }).text, "@./src/")

// #6 Appending separates with one newline when the note is not empty, and adds
// none to an empty note.
assert.equal(appendNoteText("", "hello"), "hello")
assert.equal(appendNoteText("note", "more"), "note\nmore")
assert.equal(appendNoteText("note\n", "more"), "note\nmore")
// The cap is measured on the appended result: an append that would cross it is
// refused, leaving the note as it was.
assert.equal(noteTooLarge(appendNoteText("x".repeat(MAX_NOTE_BYTES), "more")), true)
assert.equal(noteTooLarge(appendNoteText("", "x".repeat(MAX_NOTE_BYTES))), false)

console.log("regression ok")
