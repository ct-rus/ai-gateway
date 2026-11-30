/*
Purpose: Прочитать сделку и её связанный лид без открытия карточек.
PARAMS: devExplicit, dealId — UUID.
Preconditions: Права deal.read и lead.read; первый bind выполнен.
Writes: Нет (только GET).
Verification: Сопоставление deal.leadId и lead.id.
Failure handling: остановиться при ошибке, неоднозначности или несовпадении; не повторять неопределённую запись.
Status: UNTESTED against live CRM — validated against source 2026-11-17.
*/
{
const PARAMS = { devExplicit:false, dealId:'' };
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
if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(PARAMS.dealId)) throw Error('Укажите UUID сделки');
const dealData = await get('/api/v1/deals/' + encodeURIComponent(PARAMS.dealId));
if (!dealData.deal || dealData.deal.id !== PARAMS.dealId || !dealData.deal.leadId) throw Error('Сделка или связанный лид не подтверждены');
const leadData = await get('/api/v1/leads/' + encodeURIComponent(dealData.deal.leadId));
if (!leadData.lead || leadData.lead.id !== dealData.deal.leadId) throw Error('Связь сделки с лидом не подтверждена');
console.log({environment:expectedOrigin, deal:dealData.deal, lead:leadData.lead, dealUrl:expectedOrigin+'/deals/'+PARAMS.dealId, leadUrl:expectedOrigin+'/leads/'+leadData.lead.id});
}
