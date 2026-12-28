const {test}=require('node:test');const assert=require('node:assert/strict');const {chromium,firefox}=require('playwright');const http=require('node:http');const fs=require('node:fs');
test('Navegador: login, isolamento visual, navegação e layout em 3 tamanhos (API simulada)',async()=>{
 const server=http.createServer((req,res)=>{const f=req.url==='/'?'index.html':req.url==='/bundle.js'?'bundle.js':null;if(!f){res.writeHead(404).end();return}res.setHeader('Content-Type',f.endsWith('.js')?'text/javascript':'text/html');res.end(fs.readFileSync('dist/'+f))});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 let browser;
 try{
 browser=process.env.TEST_FIREFOX==='1'?await firefox.launch({headless:true,...(process.env.FIREFOX_PATH?{executablePath:process.env.FIREFOX_PATH}:{})}):await chromium.launch({headless:true,...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{}),args:['--no-sandbox']});
 const p=await browser.newPage();let reads=0,rows=[{id:'closed',company:'Empresa encerrada fictícia',role:'Analista antigo',status:'Encerrada',updated_at:'2026-12-28T15:48:24Z'}];
 const user={id:'11111111-1111-4111-8111-111111111111',email:'teste@example.invalid',aud:'authenticated',role:'authenticated',app_metadata:{},user_metadata:{},created_at:new Date().toISOString()};
 const expires=Math.floor(Date.now()/1000)+3600,enc=x=>Buffer.from(JSON.stringify(x)).toString('base64url'),token=enc({alg:'HS256',typ:'JWT'})+'.'+enc({sub:user.id,exp:expires,role:'authenticated'})+'.'+'mock';
 await p.route('https://vnofwzcxicqqgbjrkdds.supabase.co/**',async r=>{
 const req=r.request(),url=new URL(req.url()),method=req.method(),body=req.postDataJSON?.(); let json={};
 if(url.pathname.includes('/auth/v1/token'))json={access_token:token,refresh_token:'mock-refresh-token',token_type:'bearer',expires_in:3600,expires_at:expires,user};
 else if(url.pathname.endsWith('/auth/v1/logout'))return r.fulfill({status:204,headers:{'access-control-allow-origin':'*'}});
 else if(url.pathname.endsWith('/applications')){reads++;assert.ok(req.headers().authorization?.includes(token));if(method==='GET')json=rows;else if(method==='POST'){json={...body,id:'mock-id',updated_at:'2026-12-28T15:48:24Z'};rows.unshift(json)}else if(method==='PATCH'){json={...rows[0],...body};rows[0]=json}else if(method==='DELETE'){json={id:'mock-id'};rows=[]}}
 else if(url.pathname.endsWith('/lupinha_sync_status'))json=[{source:'Gmail',checked_at:'2026-12-28T15:48:24Z',mode:'Manual',changes:1}];
 else if(url.pathname.endsWith('/opportunities'))json=[{id:'mock-job',company:'Exemplo',role:'Analista de Qualidade',url:'https://example.com',fit:'Qualidade',location:'Remoto'}];
 else if(url.pathname.endsWith('/user'))json=user;
 return r.fulfill({status:200,headers:{'access-control-allow-origin':'*','content-type':'application/json'},body:JSON.stringify(json)});
 });
 await p.goto('http://127.0.0.1:'+server.address().port);
 await p.getByText('Entre para continuar.').waitFor();assert.equal(reads,0);assert.equal(await p.locator('#dashboard').isVisible(),false);
 for(const [width,height] of [[390,844],[768,1024],[1440,900]]){await p.setViewportSize({width,height});assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))}
 await p.locator('#loginForm [name=email]').fill(user.email);await p.locator('#loginForm [name=password]').fill('fake-password-only');await p.getByRole('button',{name:'Entrar',exact:true}).click();
 await p.getByText('Dados privados atualizados.').waitFor();
 assert.ok(reads>0);assert.equal(await p.locator('#list article').count(),0);await p.locator('#filter').selectOption('Encerrada');await p.getByText('Empresa encerrada fictícia',{exact:true}).waitFor();await p.locator('#filter').selectOption('active');assert.equal(await p.locator('#list article').count(),0);assert.match(await p.locator('#syncInfo').innerText(),/Gmail:.*12:48/);
 await p.getByRole('button',{name:'+ Adicionar candidatura'}).click();await p.getByLabel('Empresa',{exact:true}).fill('Registro fictício');await p.getByLabel('Cargo',{exact:true}).fill('Analista');await p.getByRole('button',{name:'Salvar',exact:true}).click();await p.getByText('Registro fictício',{exact:true}).waitFor();
 await p.getByRole('button',{name:'Compacto',exact:true}).click();
 assert.equal(await p.locator('#stats').isVisible(),false);assert.equal(await p.locator('.card-details').isVisible(),false);assert.match(await p.locator('.update-stamp').innerText(),/12:48/);
 for(const [width,height] of [[390,844],[768,1024],[1440,900]]){await p.setViewportSize({width,height});assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))}
 await p.getByRole('button',{name:'Detalhes: Analista — Registro fictício'}).click();assert.equal(await p.locator('.card-details').isVisible(),true);assert.equal(await p.getByRole('button',{name:'Editar',exact:true}).isVisible(),true);
 await p.getByRole('button',{name:'Completo',exact:true}).click();assert.equal(await p.locator('#stats').isVisible(),true);
 await p.getByRole('button',{name:'Compacto',exact:true}).click();await p.locator('#filter').selectOption('pending');assert.equal(await p.locator('#list article').count(),0);await p.locator('#filter').selectOption('active');

 await p.getByRole('button',{name:'Vagas para mim'}).click();await p.getByText('Analista de Qualidade',{exact:true}).waitFor();
 await p.getByRole('button',{name:'Detalhes: Analista de Qualidade — Exemplo'}).click();assert.equal(await p.getByRole('button',{name:'Registrar candidatura'}).isVisible(),true);
 await p.getByRole('button',{name:'Completo',exact:true}).click();

 for(const [width,height] of [[390,844],[768,1024],[1440,900]]){await p.setViewportSize({width,height});assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))}
 await p.getByRole('button',{name:'Sair',exact:true}).click();await p.getByText('Entre para continuar.').waitFor();assert.equal(await p.locator('#dashboard').isVisible(),false);assert.equal(await p.locator('#list article').count(),0);
 assert.deepEqual(await p.evaluate(()=>Object.keys(localStorage)),['central-vagas-layout']);
 }finally{await browser?.close();await new Promise(r=>server.close(r))}
});
