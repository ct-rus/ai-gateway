# ct-gmail scripts

Cells for the Cherry Automation REPL (`mcp__automation__js`). Run `common/find.js` once per
session, then `common/open-gmail.js`; other cells reuse the bound `tab` and helpers.
Templates were written from a live Gmail UI inspection (English UI) and the Cherry
`cherry-browser` API. Page-side checks below used signed-in Gmail via CDP on 2026-11-17;
the cells themselves have **not yet been run inside Cherry**. Edit `PARAMS` at the top.

| Path | Purpose | Writes? |
| --- | --- | --- |
| common/find.js | `findByPattern` / `findOne` helpers (role + name regex) | no |
| common/open-gmail.js | open Gmail, report signed-in account | no |
| search.js | search with Gmail operators, list results without opening; extraction verified via CDP | no |
| read-thread.js | read one thread (marks it read; can restore unread) | read-state only |
| compose.js | ONE cell: prefilled compose, HTML body, SVG→PNG attachments, draft or send; previously verified on real Gmail | yes |
| unread.js | unread Inbox via Atom feed, one request, nothing marked read; policy and text fallback verified via CDP | no |
| read-thread-fast.js | thread text via print view; policy path verified on a Sent test thread via CDP; may affect read state | may affect read state |
| reply.js | reply / reply all / forward → draft, or send | yes |
| verify-sent.js | confirm the message is at the top of Sent | no |

If policy creation is blocked, the Atom text fallback was verified; Gmail also blocked
`Document.parseHTMLUnsafe` without a policy in the print-view fallback. In that case
use `read-thread.js` and account for its read-state effect. Other scripts have not been
verified in this CDP check.
