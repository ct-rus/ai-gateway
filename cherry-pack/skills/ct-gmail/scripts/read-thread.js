// Open one thread and return subject and message texts. NOTE: opening marks the thread as read.
// PARAMS.threadId from search.js; PARAMS.keepUnread restores unread state afterwards.
// Status: untested in Cherry (2026-11-17).
var PARAMS = { account: 0, threadId: '<threadId>', keepUnread: false }
await tab.goto(`https://mail.google.com/mail/u/${PARAMS.account}/#all/${PARAMS.threadId}`)
await tab.waitFor({ text: 'Reply', timeoutMs: 15000 }).catch(() => tab.waitFor({ text: 'Ответить', timeoutMs: 5000 }))
var { result: thread } = await tab.evaluate(`(() => ({
  subject: (document.querySelector('h2.hP') || {}).textContent || '',
  messages: [...document.querySelectorAll('[role=main] .adn')].map(m => ({
    from: (m.querySelector('.gD') || {}).textContent + ' <' + ((m.querySelector('.gD') || {}).getAttribute?.('email') || '') + '>',
    date: (m.querySelector('.g3') || {}).title || '',
    text: ((m.querySelector('.a3s') || {}).innerText || '').slice(0, 6000)
  }))
}))()`)
console.log(JSON.stringify(thread, null, 1))
if (PARAMS.keepUnread) {
  await tab.click(await findOne('button', /^(Mark as unread|Отметить как непрочитанное)/, 'Mark as unread'))
}
