/*
Purpose: Открыть CRM и проверить текущую сессию.
PARAMS: devExplicit — только при явном выборе Dev.
Preconditions: Первую ячейку Cherry выполните отдельно: var tab = await browser.getTab().
Writes: Навигация вкладки; данных CRM не меняет.
Verification: GET /api/v1/auth/me, проверка пользователя и среды.
Failure handling: остановиться при ошибке, неоднозначности или несовпадении; не повторять неопределённую запись.
Status: UNTESTED against live CRM — validated against source 2026-11-17.
*/
{
const PARAMS = { devExplicit: false };
const target = PARAMS.devExplicit ? 'https://crm-dev.ctcrm.net' : 'https://crm.ctcrm.net';
const navigation = await tab.goto(target + '/');
if (navigation.handleInvalidated) tab = await browser.getTab({tabId: navigation.tabId});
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
console.log({ environment: expectedOrigin, user: { id: me.user.id, name: me.user.name, roleId: me.user.roleId } });
}
