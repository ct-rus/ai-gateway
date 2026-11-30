/*
Purpose: Найти лиды по строке и фильтрам без открытия карточек.
PARAMS: devExplicit, q, scope, status.
Preconditions: scope history — только при праве audit.read; q обязателен.
Writes: Нет (только GET).
Verification: Все страницы, scope и фильтры включены в результат.
Failure handling: остановиться при ошибке, неоднозначности или несовпадении; не повторять неопределённую запись.
Status: UNTESTED against live CRM — validated against source 2026-11-17.
*/
{
const PARAMS = { devExplicit: false, q: '', scope: 'operational', status: 'all' };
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
if (!PARAMS.q.trim() || PARAMS.q.trim().length > 200 || !['operational','history'].includes(PARAMS.scope)) throw Error('Укажите запрос и допустимый scope');
const query = new URLSearchParams({q: PARAMS.q.trim(), scope: PARAMS.scope, status: PARAMS.status, limit:'2000'});
const leads = await getAll('/api/v1/leads?' + query, 'leads');
console.log({environment: expectedOrigin, scope: PARAMS.scope, query: PARAMS.q, status: PARAMS.status, count: leads.length, leads});
}
