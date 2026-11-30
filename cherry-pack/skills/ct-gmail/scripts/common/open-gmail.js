// Open Gmail and report the signed-in account. Writes nothing.
// PARAMS.account: 0 for the first signed-in account, 1 for the second, …
// Status: untested in Cherry (2026-11-17).
var PARAMS = { account: 0, view: 'inbox' }
var tab = await browser.getTab()
await tab.goto(`https://mail.google.com/mail/u/${PARAMS.account}/#${PARAMS.view}`)
await tab.waitFor({ text: 'Compose', timeoutMs: 20000 }).catch(() => tab.waitFor({ text: 'Написать', timeoutMs: 5000 }))
var acct = (await findByPattern('button', /^(Google Account|Аккаунт Google)/))[0]
console.log('account:', acct ? clean(acct.name) : 'NOT SIGNED IN — ask the user to sign in and reply "готово"')
