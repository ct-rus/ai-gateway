/*
Purpose: Найти события входа в Won/Lost за интервал.
PARAMS: devExplicit, start и endExclusive — ISO с часовым поясом, scope.
Preconditions: Перебираются все лиды выбранной области включая переоткрытые; history требует audit.read.
Writes: Нет (только GET).
Verification: Все страницы лидов и полные stage-events; интервал [start, endExclusive).
Failure handling: остановиться при ошибке, неоднозначности или несовпадении; не повторять неопределённую запись.
Status: UNTESTED against live CRM — validated against source 2026-11-17.
*/
{
const PARAMS = { devExplicit:false, start:'', endExclusive:'', scope:'operational' };
const state = await tab.getAXState();
const expectedOrigin = PARAMS.devExplicit ? 'https://crm-dev.ctcrm.net' : 'https://crm.ctcrm.net';
if (new URL(state.url).origin !== expectedOrigin) throw Error('Неверная среда; Dev только по явному запросу');
const get = async (path) => {
  if (typeof path !== 'string' || !path.startsWith('/api/v1/') || path.startsWith('//')) throw Error('Нужен относительный путь /api/v1/');
  const response = await tab.evaluate(`(async () => {
    const url = new URL(${JSON.stringify(path)}, location.origin);
    if (url.origin !== location.origin || !url.pathname.startsWith('/api/v1/')) throw Error('Недопустимый URL');
    const r = await fetch(url.href, {method:'GET', credentials:'same-origin', redirect:'error', cache:'no-store'});
    if (!r.ok) throw Error('GET ' + url.pathname + ': HTTP ' + r.status);
    if (!(r.headers.get('content-type') || '').includes('json')) throw Error('Ожидался JSON');
    return await r.json();
  })()`);
  return response.result;
};
const me = await get('/api/v1/auth/me');
if (!me || !me.user || !me.user.id) throw Error('Нет подтверждённой сессии');
const getAll = async (path, key) => {
  const u = new URL(path, expectedOrigin);
  if (u.origin !== expectedOrigin || !u.pathname.startsWith('/api/v1/') || u.searchParams.has('cursor')) throw Error('Проверьте путь и начальный cursor');
  let cursor = null, seen = new Set(), out = [];
  do {
    if (cursor !== null) u.searchParams.set('cursor', cursor);
    const page = await get(u.pathname + u.search);
    if (!page || !Array.isArray(page[key])) throw Error('Неожиданная форма списка: ' + key);
    out.push(...page[key]);
    if (['/api/v1/leads','/api/v1/companies','/api/v1/contacts/directory'].includes(u.pathname) && !Object.hasOwn(page, 'nextCursor')) throw Error('Отсутствует nextCursor в пагинированном списке');
    cursor = page.nextCursor ?? null;
    if (cursor !== null && (typeof cursor !== 'string' || !cursor || seen.has(cursor))) throw Error('Некорректный или повторный cursor');
    if (cursor !== null) seen.add(cursor);
  } while (cursor !== null);
  return out;
};
const zoned = s => /^\d{4}-\d\d-\d\dT\d\d:\d\d(?::\d\d(?:\.\d+)?)?(?:Z|[+-]\d\d:\d\d)$/.test(s) && Number.isFinite(Date.parse(s));
if (!zoned(PARAMS.start) || !zoned(PARAMS.endExclusive) || Date.parse(PARAMS.start) >= Date.parse(PARAMS.endExclusive) || !['operational','history'].includes(PARAMS.scope)) throw Error('Укажите корректный полуоткрытый интервал с часовым поясом и scope');
const leads = await getAll('/api/v1/leads?' + new URLSearchParams({scope:PARAMS.scope,status:'all',limit:'2000'}), 'leads');
const events = [];
for (const lead of leads) {
  const data = await get('/api/v1/leads/' + encodeURIComponent(lead.id) + '/stage-events');
  if (!Array.isArray(data.stageEvents)) throw Error('Неожиданный формат stageEvents для ' + lead.id);
  for (const event of data.stageEvents) {
    const at = Date.parse(event.changedAt);
    if (!Number.isFinite(at)) throw Error('Некорректная дата stage event');
    if (['won','lost'].includes(event.toStatus) && at >= Date.parse(PARAMS.start) && at < Date.parse(PARAMS.endExclusive)) events.push({leadId:lead.id, currentStatus:lead.status, event});
  }
}
console.log({environment:expectedOrigin, scope:PARAMS.scope, start:PARAMS.start, endExclusive:PARAMS.endExclusive, leadsScanned:leads.length, count:events.length, events, limitation:'Считаются события входа, включая повторные и начальные; это не число уникальных текущих закрытий. Удалённые лиды исключены; импортированные даты событий могут быть техническими. Operational и history — разные области, не объединены; данные могут измениться во время обхода.'});
}
