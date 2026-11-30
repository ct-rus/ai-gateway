// Search mail and list results (sender, subject, date, snippet, thread link) WITHOUT opening threads.
// Writes nothing; does not mark mail as read.
// PARAMS.query uses Gmail operators (from:, subject:, newer_than:7d, is:unread, has:attachment…).
// Requires: common/find.js, common/open-gmail.js already run (tab bound).
// Search and extraction verified via signed-in Gmail CDP 2026-11-17; not yet run in Cherry. Gmail DOM classes may change.
var PARAMS = { account: 0, query: 'is:unread newer_than:7d', limit: 30 }
await tab.goto(`https://mail.google.com/mail/u/${PARAMS.account}/#search/${encodeURIComponent(PARAMS.query)}`)
await tab.waitFor({ text: 'Search', timeoutMs: 15000 }).catch(() => {})
var { result: rows } = await tab.evaluate(`(() => {
  const out = []
  for (const r of document.querySelectorAll('[role=main] tr.zA')) {
    const sender = r.querySelector('[email]')
    out.push({
      unread: r.classList.contains('zE'),
      from: sender ? (sender.getAttribute('name') || sender.textContent) + ' <' + sender.getAttribute('email') + '>' : '',
      subject: (r.querySelector('.bog') || {}).textContent || '',
      snippet: ((r.querySelector('.y2') || {}).textContent || '').replace(/^\\s*-\\s*/, ''),
      date: (r.querySelector('td.xW span[title]') || {}).title || '',
      threadId: (r.querySelector('[data-legacy-thread-id]') || {}).dataset?.legacyThreadId || ''
    })
  }
  return out.slice(0, ${PARAMS.limit})
})()`)
console.log(JSON.stringify(rows, null, 1))
// Thread link: https://mail.google.com/mail/u/<account>/#all/<threadId>
