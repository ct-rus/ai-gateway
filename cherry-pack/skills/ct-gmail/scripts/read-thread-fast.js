// FAST thread read in ONE request via Gmail's print view (no UI clicks); it may mark the thread read.
// Page-side parsing verified on a sent test thread via CDP 2026-11-17; not yet run in Cherry.
// PARAMS.threadId from search.js results.
var PARAMS = { account: 0, threadId: '<threadId>' }
var { result: text } = await tab.evaluate(`(async () => {
  const r = await fetch('/mail/u/${PARAMS.account}/?ui=2&view=pt&search=all&th=${PARAMS.threadId}', { credentials: 'include' })
  if (!r.ok) return 'HTTP ' + r.status
  const html = await r.text()
  let d
  try {
    const policy = globalThis.trustedTypes?.createPolicy('ctGmail' + Date.now() + Math.random().toString(36).slice(2), { createHTML: s => s })
    d = new DOMParser().parseFromString(policy ? policy.createHTML(html) : html, 'text/html')
  } catch (_) {
    if (typeof Document.parseHTMLUnsafe !== 'function') return 'Unable to parse print view: Trusted Types policy and Document.parseHTMLUnsafe unavailable'
    try { d = Document.parseHTMLUnsafe(html) } catch (_) { return 'Unable to parse print view: Trusted Types policy and Document.parseHTMLUnsafe failed' }
  }
  return (d.body?.innerText || d.body?.textContent || '').replace(/\\n{3,}/g, '\\n\\n').slice(0, 20000)
})()`)
console.log(text)
// If this returns a login page or empty text, fall back to read-thread.js (UI).
