/*
Purpose: Найти дубли компании и при их отсутствии создать компанию.
PARAMS: devExplicit, approved, recordPath, pagePath, identityChecks, actions, verifyTargets; примеры структуры — scripts/README.md.
Preconditions: До запуска полностью найдите совпадения по имени, альтернативным именам и домену через GET /companies со всеми страницами; подтвердите отсутствие дублей. Домен обязателен.
Writes: Только действия UI: click, type, selectOption; последний click — отправка. Никаких API-записей.
Verification: После UI GET всех verifyTargets с пагинацией; все указанные проверки должны совпасть.
Failure handling: остановиться при ошибке, неоднозначности или несовпадении; не повторять неопределённую запись.
Status: UNTESTED against live CRM — validated against source 2026-11-17.
*/
{
const PARAMS = {
  devExplicit: false, approved: false,
  recordPath: '', pagePath: '', identityChecks: [],
  actions: [], // {op:'click'|'type'|'select', role:'...', name:'...', value?:'...'}
  verifyTargets: [] // [{path:'/api/v1/...', arrayKey?:'leads', checks:[...], absentBefore?:true}]
};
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
if (!PARAMS.approved || !PARAMS.recordPath || !PARAMS.pagePath || !PARAMS.identityChecks.length || !PARAMS.verifyTargets.length || !PARAMS.actions.length) throw Error('Подготовьте подтверждённую запись, действия UI и проверки GET');
const field = (o, path) => {
  if (!Array.isArray(path) || !path.length) throw Error('Нужен непустой путь поля');
  return path.reduce((v,k) => v == null ? undefined : v[k], o);
};
const matches = (value, checks) => checks.every(c => JSON.stringify(field(value,c.path)) === JSON.stringify(c.value));
if (new URL(state.url).pathname !== PARAMS.pagePath) throw Error('Открыта не подтверждённая страница');
const getTarget = async target => {
  if (!target.arrayKey) return await get(target.path);
  const u = new URL(target.path, expectedOrigin);
  if (u.origin !== expectedOrigin || !u.pathname.startsWith('/api/v1/') || u.searchParams.has('cursor')) throw Error('Недопустимый путь списка');
  const items = [], seen = new Set(); let cursor = null;
  do {
    if (cursor !== null) u.searchParams.set('cursor', cursor);
    const page = await get(u.pathname + u.search);
    if (!page || !Array.isArray(page[target.arrayKey])) throw Error('Неожиданная форма списка');
    items.push(...page[target.arrayKey]);
    if (['/api/v1/leads','/api/v1/companies','/api/v1/contacts/directory'].includes(u.pathname) && !Object.hasOwn(page, 'nextCursor')) throw Error('Отсутствует nextCursor в пагинированном списке');
    cursor = page.nextCursor ?? null;
    if (cursor !== null && (typeof cursor !== 'string' || !cursor || seen.has(cursor))) throw Error('Некорректный cursor');
    if (cursor !== null) seen.add(cursor);
  } while (cursor !== null);
  return {[target.arrayKey]: items};
};
const countMatches = (data, check) => {
  const items = field(data, check.arrayPath);
  if (!Array.isArray(items) || !Array.isArray(check.match) || !check.match.length) throw Error('Некорректная проверка массива');
  return items.filter(x => matches(x, check.match)).length;
};
for (const target of PARAMS.verifyTargets) {
  if (!target.path || !Array.isArray(target.checks) || !target.checks.length) throw Error('Не задана проверка GET');
  if (target.absentBefore) {
    const data = await getTarget(target);
    for (const check of target.checks) {
      if (!check.arrayPath || countMatches(data, check) !== 0) throw Error('Запись уже существует или проверка неоднозначна');
    }
  }
}
const before = await get(PARAMS.recordPath);
if (!matches(before, PARAMS.identityChecks)) throw Error('Запись не подтверждена GET');
if (PARAMS.actions.at(-1).op !== 'click') throw Error('Последнее действие должно быть подтверждённой кнопкой отправки');
for (const action of PARAMS.actions) {
  if (!['click','type','select'].includes(action.op) || !action.role || !action.name) throw Error('Не задано действие с точной ролью и именем');
  const current = await tab.getAXState();
  if (new URL(current.url).origin !== expectedOrigin) throw Error('Среда изменилась');
  const found = await tab.find({role: action.role, name: action.name});
  if (found.truncated || found.matches.length !== 1) throw Error('Элемент отсутствует или неоднозначен: ' + action.name);
  const ref = found.matches[0].ref;
  if (action.op === 'click') await tab.click(ref);
  else if (action.op === 'type') await tab.type(ref, String(action.value), {clear:true});
  else await tab.selectOption(ref, [String(action.value)]);
}
// После таймаута на submit этот код может не выполниться: сначала GET, не повторяйте submit.
for (const target of PARAMS.verifyTargets) {
  const after = await getTarget(target);
  for (const check of target.checks) {
    if (check.arrayPath) {
      if (countMatches(after, check) !== 1) throw Error('Не найден единственный проверенный элемент');
    } else if (!matches(after,[check])) throw Error('Поле после записи не совпало: ' + check.path.join('.'));
  }
}
console.log({environment:expectedOrigin, result:'GET-проверки пройдены', targets:PARAMS.verifyTargets.map(t => t.path)});
}
