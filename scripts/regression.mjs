/**
 * Focused regressions for the three behaviours the overlay promises beyond the
 * editor: a clicked completion row fills the filename field (#5), `/note <text>`
 * appends to the session's note within the cap (#6), and a note still under the
 * legacy key is migrated before anything writes over it.
 *
 * Not shipped: `files` in package.json allowlists `dist` only. Run with `npm test`.
 */
import assert from "node:assert/strict"

import { indentFor, insertNewline, leadingWhitespace } from "../src/editor.ts"
import { FLAGS_KEY, legacyNoteKey, noteKey } from "../src/keys.ts"
import { isModelUnavailable, lowestThinkingVariant, formatRequest } from "../src/llm.ts"
import { MAX_NOTE_BYTES, appendNoteText, noteTooLarge, readNote } from "../src/note.ts"
import { pickMatch, pickMatchAt, slashNoteInput, CHAT_MODEL_VALUE, chatModelChoices, configuredFormatModel, filterChoices, formatModelKey } from "../src/rules.ts"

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

// Enter keeps the current line's leading indentation: any run of spaces/tabs
// at the line start is copied onto the new line (and Ctrl+Return adds one more
// level). A fake newline target records exactly what the editor inserts.
function fakeNewline() {
  const state = { lines: [""], inserts: [] }
  return {
    state,
    newLine() {
      state.lines.push("")
      return true
    },
    insertText(text) {
      state.inserts.push(text)
      state.lines[state.lines.length - 1] += text
    },
  }
}
assert.equal(leadingWhitespace("    indented"), "    ")
assert.equal(leadingWhitespace("\t\tnested"), "\t\t")
assert.equal(leadingWhitespace("no indent"), "")
assert.equal(leadingWhitespace(""), "")
const target = fakeNewline()
insertNewline(target, leadingWhitespace("    indented") + indentFor(2))
assert.deepEqual(target.state.lines, ["", "      "])
// No indent stays at column zero.
const flat = fakeNewline()
insertNewline(flat, leadingWhitespace("flat"))
assert.deepEqual(flat.state.lines, ["", ""])

// Format and /btw ask for the lowest thinking level the model offers, from
// either variant shape (`{ id }` records or plain IDs) regardless of casing.
// `low` wins over `minimal`; `none` (thinking off) is never chosen.
assert.equal(lowestThinkingVariant([{ id: "high" }, { id: "low" }, { id: "max" }]), "low")
assert.equal(lowestThinkingVariant(["minimal", "medium", "high"]), "minimal")
assert.equal(lowestThinkingVariant(["none", "high"]), undefined)
assert.equal(lowestThinkingVariant(["LOW", "HIGH"]), "LOW")
assert.equal(lowestThinkingVariant(["high"]), undefined)
assert.equal(lowestThinkingVariant([]), undefined)
// The first-call-after-restart failure is retried once; other errors are not.
assert.equal(isModelUnavailable(new Error("model unavailable")), true)
assert.equal(isModelUnavailable(new Error("Unknown model provider/model")), true)
assert.equal(isModelUnavailable(new Error("rate limit exceeded")), false)
assert.equal(isModelUnavailable(undefined), false)

// The format request is bare: instructions plus the note, never the chat.
const formatted = formatRequest("TODO: fix teh bug")
assert.ok(formatted.includes("--- NOTE ---\nTODO: fix teh bug\n--- END NOTE ---"))
assert.ok(!formatted.includes("CONVERSATION"))
assert.ok(!formatted.includes("User:"))
assert.ok(formatted.length < 400, "format instructions must stay short")

// Settings: the formatting model picker lists enabled chat models only, one
// row per provider/model, sorted by name, and searches by every token.
const models = [
  { providerID: "opencode-go", modelID: "zeta", name: "Zeta", type: "chat", enabled: true },
  { providerID: "opencode-go", modelID: "alpha", name: "Alpha", enabled: true },
  { providerID: "openrouter", modelID: "alpha", name: "Alpha", enabled: true },
  { providerID: "openrouter", modelID: "img", name: "Image", type: "image", enabled: true },
  { providerID: "openrouter", modelID: "off", name: "Off", enabled: false },
]
const choices = chatModelChoices(models)
assert.deepEqual(
  choices.map((choice) => choice.value),
  ["opencode-go/alpha", "openrouter/alpha", "opencode-go/zeta"],
)
assert.equal(choices[0].description, "opencode-go/alpha")
assert.equal(filterChoices(choices, "alpha").length, 2)
assert.deepEqual(filterChoices(choices, "openrouter alpha").map((choice) => choice.value), ["openrouter/alpha"])
assert.equal(filterChoices(choices, "").length, 3)
assert.equal(CHAT_MODEL_VALUE, "")
assert.equal(formatModelKey({ providerID: "p", modelID: "m" }), "p/m")
assert.deepEqual(configuredFormatModel({ formatModel: { providerID: "p", modelID: "m" } }), { providerID: "p", modelID: "m" })
assert.equal(configuredFormatModel({}), undefined)
assert.equal(configuredFormatModel({ formatModel: { providerID: "", modelID: "m" } }), undefined)

console.log("regression ok")
