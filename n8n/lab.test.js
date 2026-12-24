'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const {test}=require('node:test');
const {output}=require('./build-lab');
const text=fs.readFileSync(path.join(__dirname,'central-vagas-laboratorio.json'),'utf8');
const graph=JSON.parse(text);
function run(name,items=[]){
 const fn=graph.nodes.find(n=>n.name===name).parameters.jsCode;
 // Execute the exact exported Code node program with a minimal n8n input stub.
 return JSON.parse(JSON.stringify(vm.runInNewContext('(function(){'+fn+'})()',{$input:{all:()=>structuredClone(items)}},{timeout:1000})));
}
function classify(messages){return run('Classificar mensagens',messages.map(json=>({json})))}
function consolidate(rows){return run('Consolidar candidaturas',rows)}
const base={company:'Empresa fictícia',role:'Analista',received_at:'2026-12-03T10:00:00-03:00',source:'Gmail'};
test('export is reproducible, inactive, contains only local test nodes and valid connections',()=>{
 assert.equal(text,output); assert.equal(graph.active,false);
 assert.equal(graph.nodes.filter(n=>n.type!=='n8n-nodes-base.stickyNote').length,7);
 for(const n of graph.nodes)assert.ok(['n8n-nodes-base.manualTrigger','n8n-nodes-base.code','n8n-nodes-base.merge','n8n-nodes-base.stickyNote'].includes(n.type)&&!n.credentials&&!n.webhookId);
 for(const [from,edges] of Object.entries(graph.connections)){assert.ok(graph.nodes.some(n=>n.name===from));for(const edge of edges.main.flat())assert.ok(graph.nodes.some(n=>n.name===edge.node))}
 assert.equal(graph.connections['Outlook - amostras'].main[0][0].index,1);
});
test('fixture end-to-end: two sources, duplicates, interview followed by rejection, test, ambiguity, ignored recommendations',()=>{
 const rows=[...run('Gmail - amostras'),...run('Outlook - amostras')];
 const out=run('Prévia privada (sem gravação)',consolidate(run('Classificar mensagens',rows)))[0].json;
 assert.equal(rows.length,8);assert.equal(out.mode,'LAB_ONLY');assert.equal(out.writes,0);assert.equal(out.emails_sent,0);
 assert.equal(out.applications.length,4);assert.equal(out.ignored,1);assert.equal(out.duplicates,3);assert.equal(out.unresolved,0);
 assert.deepEqual(out.counts,{Enviada:1,Entrevista:0,Teste:1,Encerrada:1,Revisar:1});assert.equal(out.pending.length,2);
});
test('same timestamp conflicting statuses are reviewed and older replies cannot undo newer status',()=>{
 const rows=classify([{...base,subject:'Convite para entrevista'},{...base,subject:'Não seguiremos com sua candidatura'},{...base,subject:'Candidatura confirmada',received_at:'2026-12-01T10:00:00-03:00'}]);
 assert.equal(consolidate(rows)[0].json.candidates[0].status,'Revisar');
 const rows2=classify([{...base,subject:'Não seguiremos com sua candidatura'},{...base,subject:'Candidatura confirmada',received_at:'2026-12-01T10:00:00-03:00'}]);
 assert.equal(consolidate(rows2)[0].json.candidates[0].status,'Encerrada');
});
test('ambiguous/cancelled subjects do not assert interview, missing identity/date is unresolved and recommendations ignored',()=>{
 const rows=classify([{...base,subject:'Entrevista agendada - cancelada'},{...base,subject:'Candidatura confirmada',role:''},{...base,subject:'Convite para entrevista',received_at:'invalid'},{...base,subject:'Alerta de vagas recomendadas'},{...base,subject:'Convite para entrevista e teste técnico disponível'}]);
 assert.deepEqual(rows.map(x=>[x.json.kind,x.json.status??null]),[['candidate','Revisar'],['unresolved',null],['unresolved',null],['ignored',null],['candidate','Revisar']]);
});
test('distinct known vacancy identifiers do not merge; normalized orthography deduplicates',()=>{
 const rows=classify([{...base,company:'  EMPRESA FICTICIA  ',role:'Analista',vacancy_id:'A',subject:'Candidatura confirmada'},{...base,vacancy_id:'A',subject:'Convite para entrevista',received_at:'2026-12-04T10:00:00-03:00'},{...base,vacancy_id:'B',subject:'Candidatura confirmada'}]);
 const out=consolidate(rows)[0].json;assert.equal(out.total,2);assert.equal(out.duplicates,1);assert.ok(out.candidates.some(x=>x.status==='Entrevista'));
});
