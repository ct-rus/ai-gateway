// Confirm a sent message appears at the top of Sent with the expected subject. Writes nothing.
// Status: untested in Cherry (2026-11-17).
var PARAMS = { account: 0, subject: 'Тема' }
await tab.goto(`https://mail.google.com/mail/u/${PARAMS.account}/#sent`)
await new Promise((r) => setTimeout(r, 2500))
var { result: top } = await tab.evaluate(`[...document.querySelectorAll('[role=main] tr.zA')].slice(0, 5).map(r => (r.querySelector('.bog') || {}).textContent || '')`)
console.log(top.some((s) => s.includes(PARAMS.subject)) ? 'VERIFIED in Sent' : 'NOT FOUND in Sent top 5: ' + JSON.stringify(top))
