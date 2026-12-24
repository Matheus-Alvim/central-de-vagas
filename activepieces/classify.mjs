// Pure, deterministic classifier for a private intake queue. Not an AI prompt.
// Never copies bodies, subjects, attachments, addresses, URLs or provider IDs to storage.
const fold = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/\s+/g,' ').trim();
const field = value => typeof value === 'string' ? value.trim() : '';
const lexical = value => /^[\p{L}\p{N}][\p{L}\p{N}\p{M} .,&+()'’/\-]{0,199}$/u.test(value);
const digest = async value => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value))), b=>b.toString(16).padStart(2,'0')).join('');
const SOURCES = new Set(['Gmail','Outlook']);
const signals = subject => {
  const s = fold(subject);
  if (/novas vagas|vagas recomendadas|alerta de vagas|job alert/.test(s)) return null;
  if (!/candidatur|processo seletivo|entrevista|teste tecnico|avaliacao|etapa|application|interview/.test(s)) return null;
  const choices = [
    [/(nao seguiremos|nao avancara|nao (?:foi|sera) selecionad|candidatura (?:encerrada|reprovada)|processo seletivo encerrado|not selected|unsuccessful application)/,'Encerrada'],
    [/(convite para (?:uma )?entrevista|entrevista agendada|agendamento de entrevista|interview invitation)/,'Entrevista'],
    [/(convite para (?:realizar |fazer )?(?:um )?teste|teste tecnico disponivel|avaliacao disponivel)/,'Teste'],
    [/(candidatura (?:confirmada|recebida|enviada)|recebemos sua candidatura|application received)/,'Enviada'],
  ].filter(([pattern])=>pattern.test(s)).map(([,label])=>label);
  // Negations or changed schedules must be verified rather than interpreted as acceptance.
  if (choices.length!==1 || /cancelad|adiad|remarcad|reagendad|recusad/.test(s) || (choices[0]!=='Encerrada' && /\bnao\b/.test(s))) return 'Revisar';
  return choices[0];
};
function identity(message,subject) {
  const explicit = /(?:^|\|)\s*empresa:\s*([^|]+)\|\s*(?:vaga|cargo):\s*([^|]+)\s*$/iu.exec(subject);
  const company = field(message.company) || field(explicit?.[1]);
  const role = field(message.role) || field(explicit?.[2]);
  return lexical(company)&&lexical(role) ? {company,role} : null;
}
export async function classifyBatch({source,messages,now = Date.now()}) {
  if(!SOURCES.has(source) || !Array.isArray(messages) || messages.length>100) throw new Error('Lote inválido');
  const byKey=new Map(), conflicts=new Set();
  let ignored=0, unresolved=0, duplicated=0;
  for(const message of messages){
    if(!message || typeof message!=='object'){unresolved++;continue;}
    const subject=field(message.subject);
    if(!subject || subject.length>1000){unresolved++;continue;}
    const status=signals(subject);
    if(status===null){ignored++;continue;}
    const details=identity(message,subject);
    const id=field(message.message_id);
    const date=Date.parse(field(message.received_at));
    if(!details||!id||id.length>2000||!Number.isFinite(date)||date<946684800000||date>now+300000){unresolved++;continue;}
    const event_key=await digest(source+'\u0000'+id);
    if(conflicts.has(event_key)){unresolved++;continue;}
    const event={source,event_key,...details,status,event_at:new Date(date).toISOString()};
    if(byKey.has(event_key)){
      duplicated++;
      if(JSON.stringify(byKey.get(event_key))!==JSON.stringify(event)){byKey.delete(event_key);conflicts.add(event_key);unresolved++;}
      continue;
    }
    byKey.set(event_key,event);
  }
  return {events:[...byKey.values()],counts:{received:messages.length,ignored,unresolved,duplicated}};
}
