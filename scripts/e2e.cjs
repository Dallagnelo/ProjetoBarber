const { chromium } = require('playwright');
const { execSync } = require('child_process');
const B = process.env.E2E_URL || 'http://localhost:3000';
require('fs').mkdirSync('e2e-screens', { recursive: true });
const shot = async (p, n) => { await p.waitForLoadState('networkidle'); await p.waitForFunction(() => !document.body.innerText.includes('Carregando'), null, { timeout: 15000 }).catch(() => console.log('still loading', n)); await p.waitForTimeout(300); await p.screenshot({ path: `e2e-screens/${n}.png`, fullPage: true }); };
const sql = (q) => execSync(`psql postgresql://postgres:postgres@127.0.0.1:54322/postgres -tAc "${q}"`).toString().trim();
const log = (...a) => console.log(...a);
(async () => {
  const br = await chromium.launch({ args: ['--no-proxy-server'] });
  const errors = [];
  const mk = async (vp) => { const c = await br.newContext({ viewport: vp }); const p = await c.newPage(); p.on('pageerror', e => errors.push(e.message)); p.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); }); return p; };
  const desk = { width: 1440, height: 1000 }, mob = { width: 390, height: 844 };

  // --- admin signup
  const a = await mk(desk);
  await a.goto(B + '/login?modo=cadastro');
  await a.fill('input[name=full_name]', 'Vitor Dallagnelo');
  await a.fill('input[name=phone]', '(11) 98888-7777');
  await a.fill('input[name=email]', 'admin@teste.local');
  await a.fill('input[name=password]', 'senha123');
  await a.click('button[type=submit]');
  await a.waitForURL(B + '/');
  log('admin signed up', sql("select role from profiles where full_name='Vitor Dallagnelo'"));
  sql("update profiles set role='admin' where full_name='Vitor Dallagnelo'");

  await a.goto(B + '/admin/cadastros?aba=barbearia');
  await a.fill('input[name=name]', 'Barbearia do Vitor');
  await a.fill('input[name=phone]', '(11) 3333-4444');
  await a.fill('input[name=address]', 'Rua das Tesouras, 123');
  await a.click('text=Salvar');
  await a.waitForURL(/ok=/); log('shop saved');

  for (const [n, d, pr, du] of [['Corte', 'Tesoura ou máquina', '45,00', '40'], ['Barba', 'Toalha quente e navalha', '35', '30'], ['Corte + Barba', 'Combo completo', '70', '60']]) {
    await a.goto(B + '/admin/cadastros?aba=servicos&novo=1');
    await a.fill('input[name=name]', n); await a.fill('input[name=description]', d);
    await a.fill('input[name=price]', pr); await a.fill('input[name=duration]', du);
    await a.click('text=Salvar serviço'); await a.waitForURL(/ok=/);
  }
  log('services', sql('select string_agg(name||\':\'||price_cents||\':\'||duration_minutes, \', \') from services'));
  await shot(a, '10-cadastros-servicos');

  for (const [n, bio] of [['Rafael Souza', 'Degradê e barba'], ['Marcos Lima', 'Clássico e navalha']]) {
    await a.goto(B + '/admin/cadastros?aba=barbeiros&novo=1');
    await a.fill('input[name=name]', n); await a.fill('input[name=bio]', bio);
    await a.click('text=Salvar barbeiro'); await a.waitForURL(/ok=/);
  }
  await shot(a, '11-cadastros-barbeiros');
  await a.goto(B + '/admin/cadastros?aba=horarios');
  await a.check('input[name=all]');
  await a.click('text=Salvar horários'); await a.waitForURL(/ok=/);
  log('hours rows', sql('select count(*) from working_hours'));
  await shot(a, '12-cadastros-horarios');

  // --- client
  const c = await mk(mob);
  await c.goto(B + '/agendar');
  log('client redirected to', c.url());
  await c.click('text=Criar conta');
  await c.fill('input[name=full_name]', 'Bruno Costa');
  await c.fill('input[name=phone]', '11 90000-0000');
  await c.fill('input[name=email]', 'cliente@teste.local');
  await c.fill('input[name=password]', 'senha123');
  await c.click('button[type=submit]');
  await c.waitForURL(/\/agendar/);
  await shot(c, '20-passo1');
  await c.click('button:has-text("Corte + Barba")');
  await c.click('button:has-text("Continuar")');
  await shot(c, '21-passo2');
  await c.click('button:has-text("Qualquer barbeiro")');
  await c.click('button:has-text("Continuar")');
  await c.waitForSelector('button:has-text(":")');
  await c.waitForTimeout(800);
  await shot(c, '22-passo3');
  // pick tomorrow's first free slot to be safe
  const dayBtns = c.locator('button[aria-pressed]:has(span.font-display)');
  const n = await dayBtns.count();
  for (let i = 1; i < n; i++) { if (await dayBtns.nth(i).isEnabled()) { await dayBtns.nth(i).click(); break; } }
  await c.waitForTimeout(800);
  const slot = c.locator('div.grid-cols-4 button:enabled').first();
  const slotText = await slot.textContent(); await slot.click();
  log('picked slot', slotText);
  await c.click('button:has-text("Continuar ·")');
  await c.fill('#obs', 'Degradê baixo, manter o topo');
  await shot(c, '23-passo4');
  await c.click('button:has-text("Confirmar agendamento")');
  await c.waitForURL(/meus-agendamentos\?ok=agendado/);
  await shot(c, '24-meus');
  log('appointments', sql("select client_name||' '||status||' '||price_cents||' '||to_char(starts_at at time zone 'America/Sao_Paulo','DD HH24:MI') from appointments"));

  // second booking same slot same barber should be blocked -> try booking again same slot via wizard
  await c.goto(B + '/'); await shot(c, '25-home-logado');
  // ics
  const apptId = sql('select id from appointments limit 1');
  const ics = await c.request.get(B + '/meus-agendamentos/calendario/' + apptId);
  log('ics', ics.status(), (await ics.text()).includes('TRIGGER:-PT1H'));

  // book a second one then cancel it
  await c.goto(B + '/agendar');
  await c.click('button:has-text("Barba")'); await c.click('button:has-text("Continuar")');
  await c.click('button:has-text("Marcos Lima")'); await c.click('button:has-text("Continuar")');
  await c.waitForTimeout(1200);
  for (let i = 1; i < n; i++) { const d = c.locator('button[aria-pressed]:has(span.font-display)').nth(i); if (await d.isEnabled()) { await d.click(); break; } }
  await c.waitForTimeout(1000);
  await c.locator('div.grid-cols-4 button:enabled').nth(3).click();
  await c.click('button:has-text("Continuar ·")');
  await c.click('button:has-text("Confirmar agendamento")');
  await c.waitForURL(/ok=agendado/);
  c.on('dialog', d => d.accept());
  await c.locator('button:has-text("Cancelar")').last().click();
  await c.waitForURL(/ok=cancelado/);
  log('after cancel', sql("select string_agg(status::text, ',') from appointments"));
  await c.goto(B + '/meus-agendamentos?aba=historico'); await shot(c, '26-historico');
  await c.goto(B + '/perfil'); await shot(c, '27-perfil');
  // client blocked from admin
  await c.goto(B + '/admin'); await c.waitForLoadState('networkidle'); await c.waitForTimeout(1500); log('client /admin ->', c.url(), (await c.content()).includes('AGENDA DO DIA'));

  // --- admin agenda
  const d = sql("select to_char(starts_at at time zone 'America/Sao_Paulo','YYYY-MM-DD') from appointments where status='scheduled' limit 1");
  await a.goto(B + '/admin?data=' + d);
  await shot(a, '30-agenda');
  await a.click('a:has-text("Bruno Costa")');
  await a.waitForURL(/sel=/);
  await shot(a, '31-agenda-sel');
  await a.click('button:has-text("Marcar como atendido")');
  await a.waitForURL(/ok=/);
  log('after atendido', sql("select string_agg(status::text, ',') from appointments"));
  await a.goto(B + '/admin?data=' + d + '&novo=1');
  await a.fill('input[name=client_name]', 'Cliente Balcão');
  await a.fill('input[name=time]', '15:00');
  await a.click('button:has-text("Salvar agendamento")');
  await a.waitForURL(/ok=|erro=/); log('walk-in ->', decodeURIComponent(a.url().split('?')[1]));
  await a.goto(B + '/admin?data=' + d + '&visao=semana'); await shot(a, '32-semana');
  await a.goto(B + '/admin/faturamento?periodo=ano'); await shot(a, '33-faturamento');
  const csv = await a.request.get(B + '/admin/faturamento/csv?periodo=ano');
  log('csv', csv.status(), (await csv.text()).split('\n').length, 'lines');
  await a.goto(B + '/admin/clientes'); await shot(a, '34-clientes');
  await a.goto(B + '/admin/cadastros?aba=folgas');
  await a.fill('input[name=from]', d); await a.selectOption('select[name=barber_id]', { label: 'Marcos Lima' });
  await a.fill('input[name=reason]', 'Consulta');
  await a.click('text=Salvar folga'); await a.waitForURL(/ok=|erro=/); log('folga ->', decodeURIComponent(a.url().split('ok=')[1] || a.url()));
  await a.goto(B + '/admin/cadastros'); await shot(a, '35-cadastros');
  const am = await mk(mob); 
  await am.context().addCookies(await a.context().cookies());
  await am.goto(B + '/admin?data=' + d); await shot(am, '36-agenda-mobile');
  await am.goto(B + '/recuperar-senha'); await shot(am, '37-recuperar');
  log('errors', errors);
  await br.close();
})().catch(e => { console.error('FAIL', e.message); process.exit(1); });
