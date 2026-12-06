/**
 * Prompts for the two model-backed buttons.
 *
 * Both use the stateless generation endpoint (`experimental.generate.text`), so
 * neither call creates a session message: the note never leaks into the chat
 * transcript and the answer never appears as an assistant turn.
 */

export interface ChatMessageLike {
  readonly type?: string
  readonly text?: string
  readonly content?: ReadonlyArray<{ readonly type?: string; readonly text?: string }>
}

function messageText(message: ChatMessageLike): string | undefined {
  if (typeof message.text === "string") return message.text
  if (!Array.isArray(message.content)) return undefined
  const parts = message.content.filter((part) => part.type === "text" && typeof part.text === "string").map((part) => part.text as string)
  return parts.length ? parts.join("\n") : undefined
}

/**
 * Renders the session's messages as a plain transcript. Tool calls and
 * reasoning are dropped: /btw wants the conversation, not the machinery.
 * Only the tail is kept so a long session cannot blow the prompt up.
 */
export function transcriptOf(messages: readonly ChatMessageLike[], limit = 12_000): string {
  const lines: string[] = []
  for (const message of messages) {
    const text = messageText(message)?.trim()
    if (!text) continue
    const role =
      message.type === "user" ? "User" : message.type === "assistant" ? "Assistant" : message.type === "system" ? "System" : undefined
    if (!role) continue
    lines.push(`${role}: ${text}`)
  }
  const joined = lines.join("\n\n")
  if (joined.length <= limit) return joined
  return `…\n${joined.slice(joined.length - limit)}`
}

/**
 * The /format prompt: bare instructions plus the note, nothing else. The chat
 * transcript is never part of it — formatting is a self-contained copy-edit,
 * so the request stays small and the model has no conversation to consider.
 * The instructions deliberately ask for a light edit (spelling, grammar,
 * punctuation) instead of a rewrite: rewriting produces a longer answer and
 * takes far longer than the note itself.
 */
export function formatRequest(note: string): string {
  return [
    "Fix the spelling, grammar and punctuation in the note below.",
    "Keep its meaning, language, wording, line breaks and Markdown formatting.",
    "Return only the corrected note, with no preamble or commentary.",
    "",
    "--- NOTE ---",
    note,
    "--- END NOTE ---",
  ].join("\n")
}

/**
 * The /btw prompt: the chat transcript first as a stable prefix, then the note,
 * then the instruction as the final block. Provider prompt caching keys on the
 * leading bytes, so the conversation keeps its cache across questions while the
 * note - the only part that changes - sits next to the instruction.
 */
export function btwRequest(question: string, conversation: string): string {
  const parts: string[] = []
  if (conversation.trim()) parts.push("--- CONVERSATION ---", conversation, "--- END CONVERSATION ---", "")
  parts.push("--- NOTE ---", question, "--- END NOTE ---", "")
  parts.push(
    "You are answering a side question (/btw) about the coding session above.",
    "Answer the note using the conversation as context. Be direct and brief; do not restate the question.",
    "Return only the answer.",
  )
  return parts.join("\n")
}

/**
 * Model variants that mean "think at the lowest level", best first. Format and
 * /btw are summary work, so they ask for the lowest effort rather than the
 * user's selected (often deeper) effort. `none` is deliberately excluded:
 * disabling thinking entirely is never what these buttons want.
 */
const LOW_EFFORT_VARIANTS = ["low", "minimal"] as const

/**
 * The cheapest thinking variant a model offers, or undefined when it has none
 * (or only deeper ones). IDs keep their original spelling; matching is
 * case-insensitive because providers are not consistent about it.
 */
export function lowestThinkingVariant(
  variants: readonly (string | { readonly id?: string })[],
): string | undefined {
  const ids = variants
    .map((variant) => (typeof variant === "string" ? variant : variant.id))
    .filter((id): id is string => typeof id === "string" && id.length > 0)
  for (const wanted of LOW_EFFORT_VARIANTS) {
    const found = ids.find((id) => id.toLowerCase() === wanted)
    if (found) return found
  }
  return undefined
}

/**
 * Whether a failed generation looks like the model registry was not ready yet.
 * The stateless endpoint can reject the first call after a restart with an
 * unavailable/unknown model and accept the next one, so this is what decides
 * whether one automatic retry is worth it.
 */
export function isModelUnavailable(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error)
  return /unavailable|not available|unknown model|no such model|model[^.\n]*not found/i.test(message)
}
