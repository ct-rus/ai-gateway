// Reply (or reply all / forward) in an opened thread. Sends only when PARAMS.send is true.
// Requires common/find.js and the thread opened (read-thread.js). Status: untested in Cherry (2026-11-17).
var PARAMS = { mode: 'reply', body: 'Текст ответа', forwardTo: [], send: false } // mode: reply | replyAll | forward
var label = { reply: /^(Reply|Ответить)$/, replyAll: /^(Reply all|Ответить всем)$/, forward: /^(Forward|Переслать)$/ }[PARAMS.mode]
var btn = (await findByPattern('link', label))[0] || (await findByPattern('button', label))[0]
if (!btn) throw new Error('reply control not found: ' + PARAMS.mode)
await tab.click(btn.ref)
if (PARAMS.mode === 'forward') {
  var fwdTo = await findOne('combobox', /^(To recipients|To|Кому)/, 'To')
  for (const addr of PARAMS.forwardTo) { await tab.type(fwdTo, addr); await tab.pressKey('Enter') }
}
await tab.type(await findOne('textbox', /^(Message Body|Текст письма|Тело письма)/, 'Body'), PARAMS.body)
await tab.getAXState({ maxChars: 4000 })
if (PARAMS.send) {
  await tab.click(await findOne('button', /^(Send|Отправить)\b/, 'Send'))
  await tab.waitFor({ text: 'Message sent', timeoutMs: 15000 }).catch(() => tab.waitFor({ text: 'Письмо отправлено', timeoutMs: 5000 }))
  console.log('sent — now run verify-sent.js')
} else {
  console.log('reply left as a draft in the thread (Gmail autosaves); tell the user')
}
