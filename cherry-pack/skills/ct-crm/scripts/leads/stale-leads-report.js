/*
Purpose: Отчёт по Stuck, Needs action или Past stage target.
PARAMS: devExplicit, kind: stuck | needsAction | stageOverdue, owner: me | all.
Preconditions: Флаги и область operational определяет сервер; данные зависят от прав.
Writes: Нет (только GET).
Verification: Все страницы; серверный критерий и ограничения в отчёте.
Failure handling: остановиться при ошибке, неоднозначности или несовпадении; не повторять неопределённую запись.
Status: UNTESTED against live CRM — validated against source 2026-11-17.
*/
{
const PARAMS = { devExplicit: false, kind: 'stuck', owner: 'all' };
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
if (!['stuck','needsAction','stageOverdue'].includes(PARAMS.kind) || !['me','all'].includes(PARAMS.owner)) throw Error('Недопустимый критерий');
const query = new URLSearchParams({scope:'operational', status:'active', owner:PARAMS.owner, limit:'2000'});
query.set(PARAMS.kind, 'true');
const leads = await getAll('/api/v1/leads?' + query, 'leads');
console.log({environment:expectedOrigin, scope:'operational', kind:PARAMS.kind, owner:PARAMS.owner, count:leads.length, leads, limitation:'Флаги и доступ определяются сервером; stuck обновляется сканером, stageOverdue вычисляется при чтении.'});
}
