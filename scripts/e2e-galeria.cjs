// Galeria de fotos do produto: admin cadastra foto principal + 2 extras, cliente abre o detalhe. Rode depois de scripts/e2e.cjs.
const { chromium } = require('playwright');
const { execSync } = require('child_process');
const B = process.env.E2E_URL || 'http://localhost:3000';
const sql = (q) => execSync(`psql postgresql://postgres:postgres@127.0.0.1:54322/postgres -tAc "${q}"`).toString().trim();
const assert = (ok, m) => { if (!ok) throw new Error('ASSERT ' + m); console.log('ok -', m); };
(async () => {
  const br = await chromium.launch({ args: ['--no-proxy-server'] });
  const errs = [];
  const login = async (vp, email) => { const c = await br.newContext({ viewport: vp }); const p = await c.newPage(); p.on('pageerror', e => errs.push(e.message)); await p.goto(B + '/login'); await p.fill('input[name=email]', email); await p.fill('input[name=password]', 'senha123'); await p.click('button[type=submit]'); await p.waitForURL((u) => !u.pathname.startsWith('/login')); return p; };
  sql("update shop_settings set phone='11999998888'"); sql("delete from products where name='Pomada modeladora'");
  const a = await login({ width: 1440, height: 1000 }, 'admin@teste.local');
  await a.goto(B + '/admin/produtos?novo=1');
  await a.waitForSelector('input[name=image]', { state: 'attached' }); await a.setInputFiles('input[name=image]', 'e2e-screens/g0.jpg'); await a.waitForTimeout(1500);
  await a.setInputFiles('input[type=file][multiple]:not([name])', ['e2e-screens/g1.jpg', 'e2e-screens/g2.jpg']);
  await a.waitForFunction(() => document.querySelector('input[name=gallery]').files.length === 2);
  await a.fill('input[name=name]', 'Pomada modeladora'); await a.fill('textarea[name=description]', 'Fixação forte e efeito seco.\nRende 3 meses.'); await a.fill('input[name=price]', '49,90');
  await a.screenshot({ path: 'e2e-screens/g-admin.png' });
  await a.click('button:has-text("Salvar produto")'); await a.waitForURL(/ok=/);
  const g = sql("select array_length(gallery_paths,1) from products where name='Pomada modeladora'");
  assert(g === '2', 'duas fotos extras salvas');
  // remover uma foto extra
  const id = sql("select id from products where name='Pomada modeladora'");
  await a.goto(B + '/admin/produtos?editar=' + id);
  await a.locator('button[aria-label="Remover foto"]').first().click();
  await a.click('button:has-text("Salvar produto")'); await a.waitForURL(/ok=/);
  assert(sql(`select array_length(gallery_paths,1) from products where id='${id}'`) === '1', 'foto extra removida');
  const c = await login({ width: 412, height: 922 }, 'cliente@teste.local');
  await c.goto(B + '/produtos'); await c.waitForLoadState('networkidle'); await c.screenshot({ path: 'e2e-screens/g-vitrine.png' });
  await c.click('a[aria-label="Ver Pomada modeladora"]'); await c.waitForURL(/\/produtos\/.+/);
  await c.waitForLoadState('networkidle'); await c.waitForTimeout(800);
  assert(await c.locator('main img[alt*="foto"]').count() === 2, 'detalhe mostra 2 fotos');
  assert((await c.locator('main a.btn-primary:has-text("Quero")').last().getAttribute('href')).includes('wa.me'), 'Quero abre WhatsApp');
  await c.screenshot({ path: 'e2e-screens/g-detalhe.png', fullPage: true });
  console.log('errors', errs); await br.close(); if (errs.length) process.exit(1);
})().catch(e => { console.error('FAIL', e.message); process.exit(1); });
