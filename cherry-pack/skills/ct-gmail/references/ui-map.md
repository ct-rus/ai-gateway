# Gmail web UI map (observed 2026-11-17, English UI, desktop Chrome)

Observed by role + accessible name on a signed-in Gmail. Russian names are Gmail's usual
RU translations, NOT verified on a live RU interface — confirm with a fresh AX state.
Gmail changes its UI without notice; trust the live AX tree over this file.

## URLs (hash navigation)

| Purpose | URL |
| --- | --- |
| Inbox | `https://mail.google.com/mail/u/0/#inbox` |
| Sent | `…/#sent` |
| Drafts | `…/#drafts` |
| Starred | `…/#starred` |
| All mail | `…/#all` |
| Search | `…/#search/<encodeURIComponent(query)>` (spaces may appear as `+`) |
| Thread | `…/#inbox/<threadId>` (or `#search/<q>/<threadId>`, `#sent/<threadId>`) |
| Other account | replace `/u/0/` with `/u/1/`, … |

Gmail search operators: `from:` `to:` `subject:` `has:attachment` `is:unread` `newer_than:7d`
`older_than:` `after:2026/11/01` `before:` `label:` `in:sent` `"exact phrase"` `OR` `-word`.

## Main view

| Role | EN name | RU name (unverified) |
| --- | --- | --- |
| button | Compose | Написать |
| combobox | Search mail | Поиск в почте |
| button | Search mail | Поиск в почте |
| button | Advanced search options | Показать параметры поиска |
| button | Refresh | Обновить |
| button | Older / Newer | Более старые / Более новые |
| button | Select | Выбрать |
| button | Main menu | Главное меню |
| button | Google Account: <name> (<email>) | Аккаунт Google: … |
| tab | Primary / Promotions / Social / Updates | Несортированные / Промоакции / Соцсети / Оповещения |
| link | Sent, Starred, Snoozed, Important, All Mail, Spam | Отправленные, Помеченные, Отложенные, Важное, Вся почта, Спам |
| grid | (message list) | |

Message list rows: `tr.zA` inside `[role=main]`; unread rows also have class `zE`
(DOM detail — read-only use via `tab.evaluate`, may change).

## Thread view

| Role | EN name | RU name (unverified) |
| --- | --- | --- |
| button | Archive | Архивировать |
| button | Delete | Удалить |
| button | Report spam | В спам |
| button | Mark as unread / Mark as read | Отметить как непрочитанное / прочитанное |
| button | Move to | Переместить в |
| button | More labels | Ярлыки |
| link (span role=link) | Reply | Ответить |
| link (span role=link) | Forward | Переслать |
| (menu) | Reply all | Ответить всем |

Subject: `h2.hP`; message bodies: `.a3s` (read-only DOM hints).

## Compose dialog

Dialog: role `dialog`, heading `Compose: New Message` / «Новое сообщение».

| Role | EN name | RU name (unverified) |
| --- | --- | --- |
| combobox | To recipients | Кому |
| textbox (input name=subjectbox) | Subject | Тема |
| textbox (contenteditable) | Message Body | Текст письма |
| button | Send ‪(Ctrl-Enter)‬ | Отправить ‪(Ctrl-Enter)‬ |
| button | More send options | Другие параметры отправки |
| button | Attach files | Прикрепить файлы |
| button | Insert link ‪(Ctrl-K)‬ | Вставить ссылку |
| button | Save & close | Сохранить и закрыть |
| button | Discard draft ‪(Ctrl-Shift-D)‬ | Удалить черновик |
| button | Full screen / Maximize | Во весь экран |

Cc/Bcc: links «Cc» / «Bcc» («Копия» / «Скрытая копия») next to the To field reveal extra
comboboxes. After typing an address in «To recipients», press Enter or Tab so it becomes a
recipient chip; verify the chip text.

Success notices after Send: «Message sent» / «Письмо отправлено» (with «Undo» / «Отменить»).
Attachments: the file chooser is native — use only files the user provided in the workspace;
if attaching is not possible, say so and leave the draft for the user.
