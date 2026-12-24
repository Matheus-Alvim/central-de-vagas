import test from 'node:test';
import assert from 'node:assert/strict';
import {classifyBatch} from './classify.mjs';
import {createIngestHandler} from './ingest-handler.mjs';
const now=Date.parse('2026-12-24T10:00:00Z');
const msg={message_id:'fixture-1',company:'Empresa Exemplo',role:'Analista de Processos',subject:'Candidatura confirmada',received_at:'2026-12-23T10:00:00Z'};
const secret='a'.repeat(64); // Synthetic test fixture, never used outside tests.
const classify=(messages,source='Gmail')=>classifyBatch({messages,source,now});
test('classifies and strips private message content, id, and attachments',async()=>{
 const {events}=await classify([{...msg,body:'private fixture',attachments:[{name:'file'}],from:'example@example.com',link:'https://example.com'}]);
 assert.equal(events.length,1);assert.equal(events[0].status,'Enviada');assert.match(events[0].event_key,/^[a-f0-9]{64}$/);
 assert.deepEqual(Object.keys(events[0]).sort(),['company','event_at','event_key','role','source','status']);
 assert.ok(!JSON.stringify(events).includes('private fixture'));assert.ok(!JSON.stringify(events).includes('fixture-1'));
});
test('rejects recommendations, ambiguous identity, invalid dates, suspicious text',async()=>{
 const result=await classify([{...msg,subject:'Novas vagas recomendadas'},{...msg,company:'',role:''},{...msg,received_at:'2027-01-01T10:00:00Z'},{...msg,company:'<script>alert(1)</script>'},{...msg,subject:'Entrevista agendada, cancelada'}]);
 assert.equal(result.counts.ignored,1);assert.equal(result.counts.unresolved,3);
 assert.equal(result.events.length,1);assert.equal(result.events[0].status,'Revisar');
});
test('recognizes explicit subject identity, test, rejection, uncertain conflict',async()=>{
 const r=await classify([{...msg,message_id:'a',company:'',role:'',subject:'Convite para realizar teste técnico | Empresa: Empresa Exemplo | Cargo: Analista QA'},{...msg,message_id:'b',subject:'Não seguiremos com sua candidatura'},{...msg,message_id:'c',subject:'Convite para entrevista e teste técnico disponível'}]);
 assert.deepEqual(r.events.map(e=>e.status),['Teste','Encerrada','Revisar']);
});
test('provider ids are deduplicated; conflicting duplicates never leave the batch',async()=>{
 const r=await classify([msg,msg,{...msg,subject:'Convite para entrevista'}]);assert.equal(r.events.length,0);assert.equal(r.counts.duplicated,2);
 const a=(await classify([msg],'Gmail')).events[0];const b=(await classify([msg],'Outlook')).events[0];assert.notEqual(a.event_key,b.event_key);
});
test('limits batch and requires a known connected provider',async()=>{await assert.rejects(classify(Array(101).fill(msg)));await assert.rejects(classify([msg],'Other'));});
const request=(payload,token=secret,method='POST',type='application/json')=>new Request('https://example.test/intake',{method,headers:{'x-central-ingest':token,'content-type':type},...(method==='POST'?{body:JSON.stringify(payload)}:{})});
const event=async()=>(await classify([msg])).events[0];
test('intake rejects missing or wrong credentials before calling database',async()=>{
 let writes=0;const handler=createIngestHandler({secret,writeQueue:async()=>++writes,clock:()=>now});
 assert.equal((await handler(request({events:[await event()]},'b'.repeat(64)))).status,401);
 assert.equal((await handler(request({events:[]},''))).status,401);
 assert.equal(writes,0);
 assert.equal((await createIngestHandler({secret:'',writeQueue:async()=>++writes})(request({events:[]}))).status,503);
 assert.equal(writes,0);
});
test('intake accepts only exact allowlisted fields and rejects injected owner, URLs, duplicate, oversized data',async()=>{
 let writes=0;const handler=createIngestHandler({secret,writeQueue:async events=>{writes++;return events.length},clock:()=>now});const e=await event();
 for(const invalid of [{events:[{...e,user_id:'fake'}]},{events:[{...e,url:'https://example.test'}]},{events:[{...e,status:'anything'}]},{events:[{...e,company:'<svg>'}]},{events:[e,e]},{events:Array(101).fill(e)}])assert.equal((await handler(request(invalid))).status,400);
 assert.equal((await handler(request({events:[]},secret,'GET'))).status,405);
 assert.equal((await handler(request({events:[]},secret,'POST','text/plain'))).status,415);
 assert.equal((await handler(request({events:[{...e,company:'X'.repeat(70000)}]}))).status,413);
 assert.equal(writes,0);
});
test('intake accepts valid compact events and returns counts only',async()=>{
 let received;const handler=createIngestHandler({secret,writeQueue:async events=>{received=events;return 1},clock:()=>now});const e=await event();
 const response=await handler(request({events:[e]}));assert.equal(response.status,200);assert.deepEqual(await response.json(),{ok:true,accepted:1});assert.deepEqual(received,[e]);assert.equal(response.headers.get('cache-control'),'no-store');
});
test('queue error is redacted and does not report a successful write',async()=>{
 const h=createIngestHandler({secret,writeQueue:async()=>{throw Error('internal fixture detail')},clock:()=>now});
 const r=await h(request({events:[await event()]}));assert.equal(r.status,503);assert.deepEqual(await r.json(),{ok:false,error:'queue_unavailable'});
});
