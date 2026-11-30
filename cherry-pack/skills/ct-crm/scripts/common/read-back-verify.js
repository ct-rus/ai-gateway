/*
Purpose: Прочитать объект после записи и сравнить точные поля.
PARAMS: devExplicit, path, checks: массив {path: [ключи], value}.
Preconditions: GET endpoint и ожидаемые значения известны; не включайте секреты.
Writes: Нет (только GET).
Verification: Все поля сравниваются с ожидаемым JSON-значением.
Failure handling: остановиться при ошибке, неоднозначности или несовпадении; не повторять неопределённую запись.
Status: UNTESTED against live CRM — validated against source 2026-11-17.
*/
{
const PARAMS = { devExplicit: false, path: '', checks: [] };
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
if (!PARAMS.path || !PARAMS.checks.length) throw Error('Укажите GET и проверяемые поля');
const data = await get(PARAMS.path);
const checks = PARAMS.checks.map(c => {
  if (!Array.isArray(c.path) || !c.path.length) throw Error('Пустой путь поля');
  const actual = c.path.reduce((o, k) => o == null ? undefined : o[k], data);
  return {path: c.path, actual, expected: c.value, ok: JSON.stringify(actual) === JSON.stringify(c.value)};
});
console.log({environment: expectedOrigin, checks});
if (checks.some(c => !c.ok)) throw Error('Проверка не пройдена; запись не считать подтверждённой');
}
