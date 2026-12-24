'use strict';
// Generates an inactive n8n workflow containing only synthetic data and pure transformations.
const fs=require('node:fs');
const path=require('node:path');
const fixtures={
 Gmail:[
  {message_id:'g1',company:'Empresa Alfa (Fictícia)',role:'Analista de Processos',subject:'Candidatura confirmada',received_at:'2026-12-01T10:00:00-03:00'},
  {message_id:'g2',company:'Empresa Beta (Fictícia)',role:'Analista da Qualidade',subject:'Convite para entrevista',received_at:'2026-12-02T09:00:00-03:00'},
  {message_id:'g3',company:'Empresa Gama (Fictícia)',role:'Analista de IA',subject:'Novas vagas recomendadas',received_at:'2026-12-03T10:00:00-03:00'},
  {message_id:'g4',company:'Empresa Delta (Fictícia)',role:'Analista de Implantação',subject:'Atualização sobre seu processo seletivo',received_at:'2026-12-03T11:00:00-03:00'}
 ],
 Outlook:[
  {message_id:'o1',company:'Empresa Alfa (Fictícia)',role:'Analista de Processos',subject:'Convite para realizar teste técnico',received_at:'2026-12-04T09:15:00-03:00'},
  {message_id:'o2',company:'Empresa Beta (Fictícia)',role:'Analista da Qualidade',subject:'Não seguiremos com sua candidatura',received_at:'2026-12-05T16:00:00-03:00'},
  {message_id:'o3',company:'Empresa Alfa (Fictícia)',role:'Analista de Processos',subject:'Candidatura confirmada',received_at:'2026-12-01T10:00:00-03:00'},
  {message_id:'o4',company:'Empresa Épsilon (Fictícia)',role:'Analista RPA',subject:'Candidatura recebida',received_at:'2026-12-03T15:00:00-03:00'}
 ]
};
function normalize(items){
 const clean=s=>String(s??'').trim();
 const fold=s=>clean(s).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/\s+/g,' ');
 return items.map(({json:m})=>{
  const subject=fold(m.subject);
  const relevant=/(candidatur|processo seletivo|entrevista|teste tecnico|avaliacao|etapa|contratacao)/.test(subject);
  if(!relevant||/novas vagas|vagas recomendadas|alerta de vagas/.test(subject))return {json:{kind:'ignored',reason:'Não é devolutiva de candidatura'}};
  const company=clean(m.company),role=clean(m.role),event=Date.parse(m.received_at);
  if(!company||!role||!Number.isFinite(event))return {json:{kind:'unresolved',reason:'Identidade da vaga ou data insuficiente'}};
  let status='Revisar';
  // Refuse to infer a positive transition if the subject negates it or contains competing signals.
  const ended=/(nao seguiremos|nao avancara|nao (?:foi|sera) selecionad|candidatura (?:encerrada|reprovada)|processo seletivo encerrado)/.test(subject);
  const interview=/(convite para (?:uma )?entrevista|entrevista agendada|agendamento de entrevista)/.test(subject);
  const test=/(convite para (?:realizar |fazer )?(?:um )?teste|teste tecnico disponivel|avaliacao disponivel)/.test(subject);
  const sent=/(candidatura (?:confirmada|recebida|enviada)|recebemos sua candidatura)/.test(subject);
  const signals=[ended&&'Encerrada',interview&&'Entrevista',test&&'Teste',sent&&'Enviada'].filter(Boolean);
  if(signals.length===1&&!(!ended&&/cancelad|adiad|nao |recusad/.test(subject)))status=signals[0];
  const id=clean(m.vacancy_id);
  const key=fold(company)+'|'+fold(role)+(id?'|'+fold(id):'');
  return {json:{kind:'candidate',source_key:key,company,role,status,event_at:new Date(event).toISOString(),source:clean(m.source),next_step:status==='Teste'?'Conferir instruções e prazo do teste.':status==='Entrevista'?'Conferir convite e confirmar horário, se solicitado.':status==='Revisar'?'Ler devolutiva antes de atualizar a situação.':''}};
 });
}
function consolidate(items){
 const chosen=new Map();let ignored=0,unresolved=0,duplicates=0;
 for(const {json:x} of items){
  if(x.kind==='ignored'){ignored++;continue}
  if(x.kind!=='candidate'){unresolved++;continue}
  const prev=chosen.get(x.source_key);
  if(!prev){chosen.set(x.source_key,x);continue}
  duplicates++;
  if(x.event_at>prev.event_at)chosen.set(x.source_key,x);
  else if(x.event_at===prev.event_at&&x.status!==prev.status)chosen.set(x.source_key,{...prev,status:'Revisar',next_step:'Retornos conflitantes; confirmar manualmente.'});
 }
 const candidates=[...chosen.values()].map(({kind,...x})=>x).sort((a,b)=>a.source_key.localeCompare(b.source_key));
 return [{json:{candidates,total:candidates.length,ignored,unresolved,duplicates}}];
}
function preview(items){
 const x=items[0].json;
 const counts={Enviada:0,Entrevista:0,Teste:0,Encerrada:0,Revisar:0};
 for(const c of x.candidates){if(!Object.hasOwn(counts,c.status))throw new Error('Situação inválida');counts[c.status]++;}
 const pending=x.candidates.filter(c=>['Teste','Entrevista','Revisar'].includes(c.status));
 return [{json:{mode:'LAB_ONLY',writes:0,emails_sent:0,applications:x.candidates,counts,pending,ignored:x.ignored,unresolved:x.unresolved,duplicates:x.duplicates}}];
}
const names=['Iniciar teste','Gmail - amostras','Outlook - amostras','Unir caixas','Classificar mensagens','Consolidar candidaturas','Prévia privada (sem gravação)'];
const node=(id,name,type,typeVersion,position,parameters)=>({id,name,type,typeVersion,position,parameters});
const code=(f)=>({jsCode:'return ('+f.toString()+')($input.all());'});
const sample=(name)=>({jsCode:'return '+JSON.stringify(fixtures[name].map(x=>({json:{...x,source:name}})),null,2)+';'});
const graph={
 name:'Central de Vagas - Laboratório 01',
 active:false,
 nodes:[
  node('00000000-0000-4000-8000-000000000001',names[0],'n8n-nodes-base.manualTrigger',1,[0,240],{}),
  node('00000000-0000-4000-8000-000000000002',names[1],'n8n-nodes-base.code',2,[240,120],sample('Gmail')),
  node('00000000-0000-4000-8000-000000000003',names[2],'n8n-nodes-base.code',2,[240,360],sample('Outlook')),
  node('00000000-0000-4000-8000-000000000004',names[3],'n8n-nodes-base.merge',3,[480,240],{mode:'append',numberInputs:2}),
  node('00000000-0000-4000-8000-000000000005',names[4],'n8n-nodes-base.code',2,[720,240],code(normalize)),
  node('00000000-0000-4000-8000-000000000006',names[5],'n8n-nodes-base.code',2,[960,240],code(consolidate)),
  node('00000000-0000-4000-8000-000000000007',names[6],'n8n-nodes-base.code',2,[1200,240],code(preview)),
  node('00000000-0000-4000-8000-000000000008','Ambiente de testes','n8n-nodes-base.stickyNote',1,[0,-80],{content:'## Central de Vagas — laboratório\nDados 100% fictícios. Nenhuma credencial, conexão externa, gravação ou ativação automática.\nNa próxima etapa: Gmail e Outlook com OAuth somente leitura; extração de empresa/cargo; persistência segura no Supabase.',width:620,height:150})
 ],
 connections:{
  [names[0]]:{main:[[{node:names[1],type:'main',index:0},{node:names[2],type:'main',index:0}]]},
  [names[1]]:{main:[[{node:names[3],type:'main',index:0}]]},
  [names[2]]:{main:[[{node:names[3],type:'main',index:1}]]},
  [names[3]]:{main:[[{node:names[4],type:'main',index:0}]]},
  [names[4]]:{main:[[{node:names[5],type:'main',index:0}]]},
  [names[5]]:{main:[[{node:names[6],type:'main',index:0}]]}
 },
 settings:{executionOrder:'v1',timezone:'America/Sao_Paulo'},
 pinData:{},
 tags:[]
};
const output=JSON.stringify(graph,null,2)+'\n';
if(require.main===module)fs.writeFileSync(path.join(__dirname,'central-vagas-laboratorio.json'),output);
module.exports={graph,output};
