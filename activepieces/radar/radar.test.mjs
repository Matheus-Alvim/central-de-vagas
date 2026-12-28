import {test} from 'node:test';
import assert from 'node:assert/strict';
import {boards,mapJob,scan,makeHandler} from './radar.mjs';
const good = {id:'11111111-1111-4111-8111-111111111111',text:'Analista de Processos',categories:{location:'Brazil'},workplaceType:'remote',descriptionPlain:'Melhoria contínua e automação de processos.'};
test('inclui perfil e geografia, constrói URL oficial e ignora URL da fonte',()=>{
 const job=mapJob(boards[0],{...good,hostedUrl:'https://malicious.example'});
 assert.equal(job.url,'https://jobs.lever.co/ciandt/'+good.id);
 assert.match(job.fit,/Processos/);
 assert.equal(mapJob(boards[0],{...good,categories:{location:'Canada'}}),null);
 assert.equal(mapJob(boards[0],{...good,workplaceType:'hybrid'}),null);
 assert.equal(mapJob(boards[0],{...good,text:'Senior Process Analyst'}),null);
 assert.equal(mapJob(boards[0],{...good,text:'Analista de Contabilidade'}),null);
 assert.equal(mapJob(boards[0],{...good,id:'../../evil'}),null);
 assert.ok(mapJob(boards[0],{...good,categories:{location:'Maringá'},workplaceType:'on-site'}));
});
test('Greenhouse: higieniza HTML, descarta identificador inválido e limita texto',()=>{
 const item={id:123,title:'Analista de Qualidade',location:{name:'Brazil (Remote)'},content:'<p>Controle de qualidade</p><script>alert(1)</script>'+ 'X'.repeat(4000)};
 const job=mapJob(boards[2],item);
 assert.equal(job.url,'https://job-boards.greenhouse.io/gympass/jobs/123');
 assert.ok(job.description.length<=1800);
 assert.ok(!job.description.includes('<')&&!job.description.includes('alert(1)'));
 assert.equal(mapJob(boards[2],{...item,id:'123?evil'}),null);
});
test('varredura usa destinos fixos, tolera falhas, deduplica e limita',async()=>{
 let calls=0;
 const result=await scan(async (url,options)=>{
   calls++;assert.equal(options.redirect,'error');
   if(url.includes('ciandt'))return Response.json([good,good]);
   if(url.includes('loadsmart'))return Response.json([]);
   return new Response('error',{status:503});
 });
 assert.equal(calls,boards.length); assert.equal(result.sourcesOk,2);
 assert.equal(result.sourcesFailed,3);assert.equal(result.jobs.length,1);
 assert.equal('score' in result.jobs[0],false);
});
const token='f'.repeat(64);
const digest=Buffer.from(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(token))).toString('hex');
const request=(auth=token,opts={})=>new Request('https://example.invalid/radar',{method:'POST',headers:{Authorization:'Bearer '+auth},...opts});
test('nega método, credencial errada, parâmetros e corpo antes de qualquer efeito',async()=>{
 const handler=makeHandler({credentialDigest:digest,claim:()=>assert.fail('claim'),search:()=>assert.fail('search'),insert:()=>assert.fail('insert')});
 assert.equal((await handler(request('0'.repeat(64)))).status,401);
 assert.equal((await handler(new Request('https://example.invalid/radar'))).status,405);
 assert.equal((await handler(request(token,{body:'{}'}))).status,400);
 assert.equal((await handler(new Request('https://example.invalid/radar?owner=x',{method:'POST',headers:{Authorization:'Bearer '+token}}))).status,400);
});
test('limite, falha total de fontes e sucesso sem vazar dados',async()=>{
 const job=mapJob(boards[0],good);
 const result={jobs:[job],sourcesOk:1,sourcesFailed:4};
 assert.equal((await makeHandler({credentialDigest:digest,claim:async()=>false,search:()=>assert.fail(),insert:()=>assert.fail()})(request())).status,429);
 assert.equal((await makeHandler({credentialDigest:digest,claim:async()=>true,search:async()=>({jobs:[],sourcesOk:0,sourcesFailed:5}),insert:()=>assert.fail()})(request())).status,502);
 const success=await makeHandler({credentialDigest:digest,claim:async()=>true,search:async()=>result,insert:async jobs=>{assert.deepEqual(jobs,[job]);return 1}})(request());
 assert.equal(success.status,200);
 assert.deepEqual(await success.json(),{inserted:1,matches:1,sourcesOk:1,sourcesFailed:4});
 const fail=await makeHandler({credentialDigest:digest,claim:async()=>true,search:async()=>result,insert:async()=>{throw Error('secret')}})(request());
 assert.deepEqual(await fail.json(),{error:'radar_unavailable'});
});
