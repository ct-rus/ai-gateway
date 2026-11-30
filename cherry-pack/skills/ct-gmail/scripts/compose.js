// FAST compose in ONE cell: prefilled compose URL → optional rich HTML body → optional SVG charts as PNG attachments → send or keep draft.
// Verified 2026-11-17 in Chrome on a real Gmail (sent to self, checked in Sent): prefilled To/Subject, HTML body
// (headings, tables, inline styles) via a Trusted Types policy, SVG→PNG attachments via Gmail's file input, Send click.
// NOT supported: images embedded inside the HTML (Gmail strips data: images) — send charts as attachments,
// or as <img src="https://…"> hosted on a public URL. Not yet run inside Cherry.
// PARAMS.send=true only on a clear "send" instruction. Prices must be user-confirmed (rule 3).
var PARAMS = {
  account: 0,
  to: ['name@example.com'], cc: [], bcc: [],
  subject: 'Тема',
  text: 'Текст письма',          // plain text; ignored when html is set
  html: '',                      // e.g. '<h2>…</h2><table style="border-collapse:collapse">…</table>' — inline styles only
  svgAttachments: [],            // [{ name: 'chart.png', svg: '<svg xmlns=…>…</svg>', scale: 2 }]
  send: false
}
var q = new URLSearchParams({ view: 'cm', fs: '1', tf: '1', to: PARAMS.to.join(','), su: PARAMS.subject })
if (!PARAMS.html) q.set('body', PARAMS.text)
if (PARAMS.cc.length) q.set('cc', PARAMS.cc.join(','))
if (PARAMS.bcc.length) q.set('bcc', PARAMS.bcc.join(','))
await tab.goto(`https://mail.google.com/mail/u/${PARAMS.account}/?${q}`)
var { result: state } = await tab.evaluate(`(async () => {
  const P = ${JSON.stringify(PARAMS)}
  const clean = s => (s || '').replace(/[\\u200e\\u200f\\u202a-\\u202e]/g, '').trim()
  const wait = async (fn, ms = 20000) => { const t = Date.now(); while (Date.now() - t < ms) { const v = fn(); if (v) return v; await new Promise(r => setTimeout(r, 200)) } return null }
  const body = await wait(() => document.querySelector('div[contenteditable=true][aria-label]'))
  if (!body) return { error: 'compose did not open (signed in?)', url: location.href }
  await new Promise(r => setTimeout(r, 800))
  const out = {}
  if (P.html) {
    const pol = trustedTypes.createPolicy('ctMail' + Date.now(), { createHTML: s => s })
    body.focus()
    out.htmlInserted = document.execCommand('insertHTML', false, pol.createHTML(P.html))
  }
  for (const a of P.svgAttachments) {
    const im = new Image(); im.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(a.svg); await im.decode()
    const k = a.scale || 2, cv = document.createElement('canvas'); cv.width = im.width * k; cv.height = im.height * k
    const g = cv.getContext('2d'); g.scale(k, k); g.drawImage(im, 0, 0)
    const blob = await new Promise(r => cv.toBlob(r, 'image/png'))
    const inp = document.querySelector('input[type=file][name=Filedata]')
    if (!inp) { out.attachError = 'file input not found'; break }
    const dt = new DataTransfer(); dt.items.add(new File([blob], a.name || 'chart.png', { type: 'image/png' }))
    inp.files = dt.files; inp.dispatchEvent(new Event('change', { bubbles: true }))
    const chip = await wait(() => document.body.innerText.includes(a.name || 'chart.png') && 'ok', 15000)
    ;(out.attached ??= []).push((a.name || 'chart.png') + (chip ? '' : ' (not confirmed)'))
  }
  out.to = [...new Set([...document.querySelectorAll('[data-hovercard-id]')].map(e => e.getAttribute('data-hovercard-id')))]
  out.subject = (document.querySelector('input[name=subjectbox]') || {}).value
  out.bodyStart = body.innerText.slice(0, 120)
  if (P.send) {
    const btn = [...document.querySelectorAll('[role=button]')].find(b => /^(Send|Отправить)\\b/.test(clean(b.getAttribute('aria-label') || b.getAttribute('data-tooltip'))))
    if (!btn) return { ...out, error: 'Send button not found' }
    for (const type of ['mousedown', 'mouseup', 'click']) btn.dispatchEvent(new MouseEvent(type, { bubbles: true, view: window }))
    out.sent = !!(await wait(() => /Message sent|Письмо отправлено/.test(document.body.innerText) && 'sent', 20000))
  } else {
    out.draft = 'left open as a draft (Gmail autosaves)'
  }
  return out
})()`)
console.log(JSON.stringify(state, null, 1))
// After send: run verify-sent.js. If sent=false — check Sent before any retry (never send twice).
