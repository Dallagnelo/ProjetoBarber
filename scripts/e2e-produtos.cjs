const { chromium } = require('playwright');
(async()=>{const br=await chromium.launch();const B=process.env.E2E_URL || 'http://localhost:3000';const errs=[];
const login=async(vp,email)=>{const c=await br.newContext({viewport:vp,locale:'pt-BR'});const p=await c.newPage();p.on('pageerror',e=>errs.push(e.message));p.on('console',m=>m.type()==='error'&&errs.push(m.text()));p.on('dialog',d=>d.accept());await p.goto(B+'/login');await p.fill('input[name=email]',email);await p.fill('input[name=password]','senha123');await p.click('button[type=submit]');await p.waitForURL(B+'/');return p;};
const a=await login({width:1440,height:900},'admin@teste.local');
await a.goto(B+'/admin/produtos');await a.screenshot({path:'e2e-screens/p-empty.png'});
const items=[['Pomada Matte','Fixação forte, efeito seco. 120 g.','39,90','Cabelo',true,true],['Óleo para Barba','Amadeirado. 30 ml.','49,90','Barba',true,true],['Shampoo Mentolado','Refrescante, uso diário.','34,90','Cabelo',false,false]];
for (const [n,d,pr,cat,photo,stock] of items){
  await a.click('a:has-text("Novo produto")');await a.waitForSelector('[role=dialog] input[name=name]');
  if(photo){await a.setInputFiles('input[name=image]',process.env.E2E_IMAGE || 'e2e-screens/pomada.jpg');await a.waitForSelector('img[alt="Prévia da foto"]');await a.waitForTimeout(300);}
  await a.fill('input[name=name]',n);await a.fill('textarea[name=description]',d);await a.fill('input[name=price]',pr);await a.fill('input[name=category]',cat);
  if(!stock) await a.uncheck('input[name=in_stock]');
  if(n.startsWith('Óleo')) await a.screenshot({path:'e2e-screens/p-modal.png'});
  await a.click('button:has-text("Salvar produto")');await a.waitForURL(/ok=/);console.log('saved',n,decodeURIComponent(a.url().split('?')[1]));
}
await a.screenshot({path:'e2e-screens/p-admin.png'});
// edit: delete check
await a.click('a:has-text("Shampoo")');await a.waitForSelector('[role=dialog]');await a.click('button:has-text("Excluir produto")');await a.waitForURL(/ok=/);console.log('delete',decodeURIComponent(a.url().split('?')[1]));
const c=await login({width:390,height:844},'cliente@teste.local');
await c.waitForLoadState('networkidle');await c.screenshot({path:'e2e-screens/p-home-m.png',fullPage:true});
await c.goto(B+'/produtos');await c.waitForLoadState('networkidle');await c.screenshot({path:'e2e-screens/p-vitrine-m.png',fullPage:true});
console.log('imgs loaded',await c.evaluate(()=>[...document.images].map(i=>i.naturalWidth)));
const d=await login({width:1440,height:900},'cliente@teste.local');await d.goto(B+'/produtos');await d.waitForLoadState('networkidle');await d.screenshot({path:'e2e-screens/p-vitrine-d.png'});
console.log('quero link',await d.locator('a:has-text("Quero")').first().getAttribute('href'));
console.log('errors',errs);await br.close();})();
