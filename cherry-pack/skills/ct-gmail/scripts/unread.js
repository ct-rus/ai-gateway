// FAST unread overview in ONE request (no UI, does not mark mail read): Gmail Atom feed of unread Inbox.
// Returns count + latest unread (sender, subject, summary, link). Limited to ~20 newest; for more use search.js.
// Page-side parsing verified on signed-in Gmail via CDP 2026-11-17; not yet run in Cherry.
var PARAMS = { account: 0, label: '' } // label: '' = inbox, or e.g. 'important'
var { result: unread } = await tab.evaluate(`(async () => {
  const r = await fetch('/mail/u/${PARAMS.account}/feed/atom/${PARAMS.label}', { credentials: 'include' })
  if (!r.ok) return { error: r.status }
  const text = await r.text()
  let x
  try {
    const policy = globalThis.trustedTypes?.createPolicy('ctGmail' + Date.now() + Math.random().toString(36).slice(2), { createHTML: s => s })
    x = new DOMParser().parseFromString(policy ? policy.createHTML(text) : text, 'application/xml')
    if (x.querySelector('parsererror')) throw new Error('Invalid Atom XML')
  } catch (_) {
    // Atom's fields are text; decode XML entities without creating an HTML sink.
    const decode = s => s.split(/(<!\\[CDATA\\[[\\s\\S]*?\\]\\]>)/g).map(part => part.startsWith('<![CDATA[') ? part.slice(9, -3) : part.replace(/<[^>]*>/g, '').replace(/&(#x[0-9a-f]+|#\\d+|amp|lt|gt|quot|apos);/gi, (m, entity) => {
      const named = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }
      if (entity[0] !== '#') return named[entity.toLowerCase()] || m
      const n = entity[1].toLowerCase() === 'x' ? parseInt(entity.slice(2), 16) : parseInt(entity.slice(1), 10)
      return n > 0 && n <= 0x10ffff && !(n >= 0xd800 && n <= 0xdfff) ? String.fromCodePoint(n) : m
    })).join('')
    const field = (s, name) => decode((s.match(new RegExp('<' + name + '(?:\\\\s[^>]*)?>([\\\\s\\\\S]*?)</' + name + '\\\\s*>', 'i')) || [])[1] || '')
    return { fullcount: field(text, 'fullcount'), entries: [...text.matchAll(/<entry(?:\\s[^>]*)?>([\\s\\S]*?)<\\/entry\\s*>/gi)].map(([, e]) => {
      const author = (e.match(/<author(?:\\s[^>]*)?>([\\s\\S]*?)<\\/author\\s*>/i) || [])[1] || ''
      const linkTag = (e.match(/<link\\b[^>]*>/i) || [])[0] || ''
      const href = (linkTag.match(/\\bhref\\s*=\\s*(["'])(.*?)\\1/i) || [])[2] || ''
      return { from: field(author, 'name') + ' <' + field(author, 'email') + '>', subject: field(e, 'title'), summary: field(e, 'summary'), issued: field(e, 'issued'), link: decode(href) }
    }) }
  }
  const t = (n, s) => (n.querySelector(s) || {}).textContent || ''
  return { fullcount: t(x, 'fullcount'), entries: [...x.querySelectorAll('entry')].map(e => ({ from: t(e, 'author name') + ' <' + t(e, 'author email') + '>', subject: t(e, 'title'), summary: t(e, 'summary'), issued: t(e, 'issued'), link: (e.querySelector('link') || {}).getAttribute?.('href') })) }
})()`)
console.log(JSON.stringify(unread, null, 1))
