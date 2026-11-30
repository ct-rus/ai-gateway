// Helper: find controls by role and a name pattern (Gmail names carry invisible chars and shortcuts).
// Run once per session; `findByPattern` stays bound in the REPL.
// Status: written 2026-11-17 against Cherry cherry-browser API; untested in Cherry.
var clean = (s) => (s || '').replace(/[‎‏‪-‮]/g, '').trim()
var findByPattern = async (role, pattern) => {
  const { matches } = await tab.find({ role })
  const hit = matches.filter((m) => pattern.test(clean(m.name)))
  return hit
}
var findOne = async (role, pattern, label) => {
  const hit = await findByPattern(role, pattern)
  if (hit.length === 0) throw new Error(`not found: ${label ?? pattern}`)
  return hit[0].ref
}
