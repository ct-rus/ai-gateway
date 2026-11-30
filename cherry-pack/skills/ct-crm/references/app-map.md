# Карта приложения

Срез исходников `dev` 8d75ff480, 2026-11-17; наличие страницы и кнопок определяется сессией, ролью и правами. Prod не проверен. Вход CRM собственный (`/login`), не предполагайте автоматического входа через другой сервис.

| Маршрут | Назначение |
| --- | --- |
| `/my-day`, `/calendar` | Персональная работа и календарь. |
| `/inbox`, `/my-telegram` | Входящие, связанные каналы и сообщения. |
| `/leads`, `/leads/$leadId` | Воронка, очереди и карточка возможности: история, этап, участники, действия. |
| `/companies`, `/companies/$companyId` | Компании, домены, контакты, связанные возможности. |
| `/contacts`, `/contacts/$contactId` | Адресная книга и способы связи. |
| `/deals`, `/deals/$dealId` | Сделки и предложения, коммерческий состав и связь с лидом. Этап принадлежит лиду. |
| `/client-service`, `/client-service/accounts/$accountId`, `/client-service/packages/$packageId` | Клиентское сопровождение, аккаунты и пакеты исполнения. |
| `/delivery`, `/delivery/boards`, `/delivery/boards/$teamId`, `/delivery/tasks/$taskId`, `/delivery/deliveries/$deliveryId` | Доски команды, задачи и результаты исполнения. |
| `/delivery/capacity`, `/delivery/knowledge`, `/delivery/setup`, `/delivery/plan`, `/delivery/workload`, `/delivery/reports` | Ресурсы, знания, настройка, план и отчёты исполнения. |
| `/team`, `/catalog`, `/archive`, `/dashboards`, `/exports`, `/reviews`, `/outside-sends`, `/admin`, `/sales-workflow`, `/settings` | Команда, каталог, архив, аналитика, выгрузки, проверки, внешние отправки и конфигурация; часть доступна только определённым ролям. |
| `/recycle-bin`, `/leads/recycle-bin` | Корзина; восстановление ограничено правами. |

Не делайте вывод о полном наборе данных из одной страницы списка: применяйте область доступа, фильтры и пагинацию. Действия с чужими лидами и настройки зависят от RBAC; отказ нельзя обходить.

Источники: `apps/web/src/router.tsx:1123`, `apps/web/src/router.tsx:1233`, `apps/web/src/router.tsx:1328`, `apps/web/src/router.tsx:1408`, `apps/web/src/router.tsx:1488`, `apps/web/src/router.tsx:1529`, `apps/web/src/router.tsx:1667`, `apps/web/src/router.tsx:1827`, `packages/shared/src/product-surfaces.ts:1`.
