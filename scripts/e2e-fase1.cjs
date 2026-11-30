// Fase 1: combo, avaliacao, lista de espera, protecao contra faltas, divulgar. Rode depois de scripts/e2e.cjs.
const { chromium } = require('playwright');
const { execSync } = require('child_process');
const B = process.env.E2E_URL || 'http://localhost:3000';
require('fs').mkdirSync('e2e-screens', { recursive: true });
const shot = async (p, n) => { await p.waitForLoadState('networkidle'); await p.waitForTimeout(400); await p.screenshot({ path: `e2e-screens/${n}.png`, fullPage: true }); };
const sql = (q) => execSync(`psql postgresql://postgres:postgres@127.0.0.1:54322/postgres -tAc "${q}"`).toString().trim();
const log = (...a) => console.log(...a);
const assert = (ok, msg) => { if (!ok) throw new Error('ASSERT ' + msg); log('ok -', msg); };

(async () => {
  const br = await chromium.launch({ args: ['--no-proxy-server'] });
  const errors = [];
  const mk = async (vp) => { const c = await br.newContext({ viewport: vp }); const p = await c.newPage(); p.on('pageerror', e => errors.push(e.message)); p.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); }); return p; };
  const desk = { width: 1440, height: 1000 }, mob = { width: 390, height: 844 };
  const login = async (p, email) => {
    await p.goto(B + '/login'); await p.fill('input[name=email]', email); await p.fill('input[name=password]', 'senha123');
    await p.click('button[type=submit]'); await p.waitForURL((u) => !u.pathname.startsWith('/login'));
  };
  const pickDay = async (p, idx) => {
    const days = p.locator('button[aria-pressed]:has(span.font-display)');
    let seen = 0;
    for (let i = 1; i < await days.count(); i++) if (await days.nth(i).isEnabled()) { if (seen++ === idx) { await days.nth(i).click(); break; } }
    await p.waitForTimeout(1000);
  };

  const a = await mk(desk); await login(a, 'admin@teste.local');
  const c = await mk(mob); await login(c, 'cliente@teste.local');

  // 1. combo
  await c.goto(B + '/agendar');
  await c.click('button:has(b:text-is("Corte"))');
  await c.click('button:has(b:text-is("Barba"))');
  await shot(c, '40-combo');
  await c.click('button:has-text("Continuar")');
  await c.click('button:has-text("Rafael Souza")');
  await pickDay(c, 2);
  await c.locator('div.grid-cols-4 button:enabled').nth(2).click();
  await shot(c, '41-combo-resumo');
  await c.click('button:has-text("Confirmar ·")');
  await c.waitForURL(/ok=agendado/);
  const combo = sql("select services_label||'|'||price_cents||'|'||(extract(epoch from ends_at-starts_at)/60)::int from appointments where services_label like '%+%' and array_length(extra_service_ids,1)=1");
  assert(combo === 'Corte + Barba|8000|70', 'combo salvo com soma de preço e tempo: ' + combo);
  await shot(c, '42-combo-meus');

  // 2. avaliacao
  const comboId = sql("select id from appointments where array_length(extra_service_ids,1)=1 limit 1");
  sql(`update appointments set status='completed' where id='${comboId}'`);
  assert(sql(`select count(*) from notifications where kind='review' and appointment_id='${comboId}'`) === '1', 'pedido de avaliação criado');
  await c.goto(B + '/meus-agendamentos?avaliar=' + comboId);
  await c.click(`#avaliar-${comboId} button[aria-label="5 estrelas"]`);
  await c.fill(`#avaliar-${comboId} textarea`, 'Degradê perfeito, atendimento nota 10.');
  await shot(c, '43-avaliar');
  await c.click('button:has-text("Enviar avaliação")');
  await c.waitForSelector('text=Obrigado pela avaliação');
  assert(sql('select rating from reviews') === '5', 'avaliação salva');
  await c.goto(B + '/agendar');
  await c.click('button:has(b:text-is("Corte"))'); await c.click('button:has-text("Continuar")');
  await c.waitForSelector('text=★ 5,0');
  await shot(c, '44-barbeiro-com-nota');
  await a.goto(B + '/admin/avaliacoes'); await shot(a, '45-admin-avaliacoes');

  // 3. lista de espera: cliente 2 entra na lista do dia de um horario do cliente 1, cliente 1 cancela
  const c2 = await mk(mob);
  await c2.goto(B + '/login?modo=cadastro');
  await c2.fill('input[name=full_name]', 'Diego Alves'); await c2.fill('input[name=phone]', '11 97777-0000');
  await c2.fill('input[name=email]', 'cliente2@teste.local'); await c2.fill('input[name=password]', 'senha123');
  await c2.click('button[type=submit]'); await c2.waitForURL(B + '/');
  // cliente 1 marca um horario com Rafael no 4o dia aberto
  await c.goto(B + '/agendar');
  await c.click('button:has(b:text-is("Barba"))'); await c.click('button:has-text("Continuar")');
  await c.click('button:has-text("Rafael Souza")'); await pickDay(c, 4);
  await c.locator('div.grid-cols-4 button:enabled').nth(1).click();
  await c.click('button:has-text("Confirmar ·")'); await c.waitForURL(/ok=agendado/);
  // cliente 2 entra na lista de espera do mesmo dia
  await c2.goto(B + '/agendar');
  await c2.click('button:has(b:text-is("Barba"))'); await c2.click('button:has-text("Continuar")');
  await c2.click('button:has-text("Rafael Souza")'); await pickDay(c2, 4);
  await c2.click('button:has-text("Não achou o horário")');
  await c2.waitForSelector('text=Você está na lista de espera');
  await shot(c2, '46-lista-espera');
  assert(sql('select count(*) from waitlist') === '1', 'entrou na lista de espera');
  await c2.goto(B + '/meus-agendamentos'); await shot(c2, '47-meus-lista-espera');
  // cliente 1 cancela
  c.on('dialog', d => d.accept());
  await c.goto(B + '/meus-agendamentos');
  await c.locator('button:has-text("Cancelar")').last().click(); await c.waitForURL(/ok=cancelado/);
  const wl = sql("select title||' | '||body||' | '||url from notifications where kind='waitlist'");
  log('waitlist notification:', wl);
  assert(wl.includes('Abriu um horário'), 'quem está na lista de espera foi avisado');
  await c2.goto(B + '/notificacoes'); await shot(c2, '48-aviso-vaga');

  // 4. protecao contra faltas
  const c2id = sql("select id from profiles where full_name='Diego Alves'");
  const bid = sql("select id from barbers where name='Marcos Lima'");
  const sid = sql("select id from services where name='Corte'");
  for (const d of [10, 9]) sql(`insert into appointments (client_id, client_name, barber_id, service_id, starts_at, ends_at, price_cents, status) values ('${c2id}','Diego Alves','${bid}','${sid}', now() - interval '${d} days', now(), 0, 'no_show')`);
  await c2.goto(B + '/agendar');
  await c2.waitForSelector('text=agendamento online está pausado');
  await shot(c2, '49-bloqueado-faltas');
  // banco tambem bloqueia
  let blocked = false;
  try { execSync(`psql postgresql://postgres:postgres@127.0.0.1:54322/postgres -v ON_ERROR_STOP=1 -c "set role authenticated; select set_config('request.jwt.claims', '{\\"sub\\":\\"${c2id}\\",\\"role\\":\\"authenticated\\"}', false); insert into appointments (client_id, client_name, barber_id, service_id, starts_at, ends_at, price_cents) values ('${c2id}','x','${bid}','${sid}', now() + interval '3 days', now(), 0);"`, { stdio: 'pipe' }); } catch (e) { blocked = String(e.stderr).includes('bloqueado por faltas'); }
  assert(blocked, 'banco recusa agendamento de cliente com faltas');
  await a.goto(B + '/admin/clientes'); await shot(a, '50-clientes-faltas');
  await a.click('button:has-text("Zerar faltas")'); await a.waitForURL(/ok=/);
  await c2.goto(B + '/agendar'); await c2.waitForTimeout(800);
  assert(!(await c2.content()).includes('agendamento online está pausado'), 'cliente liberado depois de zerar faltas');

  // 5. divulgar e balcao com combo
  await a.goto(B + '/admin/divulgar'); await shot(a, '51-divulgar');
  assert(await a.locator('svg').count() > 2, 'QR codes gerados');
  await a.goto(B + '/admin/cadastros?aba=barbearia'); await shot(a, '52-barbearia');
  await a.goto(B + '/login'); await shot(a, '53-login');

  log('errors', errors);
  await br.close();
  if (errors.length) process.exit(1);
})().catch(e => { console.error('FAIL', e.message); process.exit(1); });
