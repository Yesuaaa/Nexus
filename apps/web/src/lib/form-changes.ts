/**
 * Helpers for edit forms that save only what the person changed, so a save
 * never writes back values someone else changed in the meantime.
 *
 * Imported by unit tests under `node --test`, so avoid `@/` path aliases here.
 */

/** The draft fields that differ from the values the form was opened with. */
export function changedFields<Draft extends object>(
  draft: Draft,
  initial: Draft,
): (keyof Draft)[] {
  return (Object.keys(draft) as (keyof Draft)[]).filter(
    (field) => draft[field] !== initial[field],
  )
}

/**
 * The draft after the record changed elsewhere: the person's own edits stay
 * and every other field takes its latest value. Fields that only make sense
 * together (a department and its team) go in `linked`, so an edit to one keeps
 * all of them.
 */
export function rebaseDraft<Draft extends object>(
  draft: Draft,
  initial: Draft,
  latest: Draft,
  linked: readonly (keyof Draft)[] = [],
): Draft {
  const kept = new Set(changedFields(draft, initial))
  if (linked.some((field) => kept.has(field)))
    for (const field of linked) kept.add(field)
  const next = { ...latest }
  for (const field of kept) next[field] = draft[field]
  return next
}
