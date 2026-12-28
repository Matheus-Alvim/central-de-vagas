const MAX_JOBS = 25;
export const boards = Object.freeze([
  {kind:'lever',slug:'ciandt',company:'CI&T'},
  {kind:'lever',slug:'loadsmart',company:'Loadsmart'},
  {kind:'greenhouse',slug:'gympass',company:'Wellhub'},
  {kind:'greenhouse',slug:'valtech',company:'Valtech'},
  {kind:'greenhouse',slug:'quintoandar',company:'Grupo QuintoAndar'},
]);
const norm = value => String(value ?? '').normalize('NFD').replace(/\p{Diacritic}/gu,'').toLowerCase();
const clean = (value, n) => String(value ?? '').slice(0, 24000)
  .replace(/<script\b[^>]*>[\s\S]*?<\/script\s*>/gi,' ')
  .replace(/<style\b[^>]*>[\s\S]*?<\/style\s*>/gi,' ')
  .replace(/&lt;/gi,'<').replace(/&gt;/gi,'>')
  .replace(/<[^>]*>/g,' ').replace(/&nbsp;|&#160;/gi,' ')
  .replace(/&amp;/gi,'&').replace(/&quot;/gi,'"').replace(/&#39;|&apos;/gi,"'")
  .replace(/[<>\u0000-\u001f\u007f]/g,' ').replace(/\s+/g,' ').trim().slice(0,n);
const priorities = [
  [/\b(?:analista (?:de |da )?processos|process analyst|business process|melhoria continua|continuous improvement|process improvement|operational excellence|excelencia operacional)\b/,'Processos e melhoria contínua',5],
  [/\b(?:analista (?:de |da )?qualidade|quality analyst|quality management|gestao da qualidade)\b/,'Gestão da qualidade',5],
  [/\b(?:automation analyst|analista (?:de )?automacao|process automation|rpa analyst|analista (?:de )?rpa|ai analyst|analista (?:de )?(?:ia|inteligencia artificial)|ai orchestrator)\b/,'IA e automação',5],
  [/\b(?:implementation (?:analyst|specialist|consultant)|analista (?:de )?implantacao|consultor (?:de )?implantacao|business analyst|analista (?:de )?negocios|operations analyst|analista (?:de )?operacoes|analista (?:de )?projetos|project analyst)\b/,'Implantação, negócios e operações',3],
];
export function mapJob(board, item) {
  if (!item || typeof item !== 'object') return null;
  const role = clean(board.kind==='lever' ? item.text : item.title,180);
  const location = clean(board.kind==='lever' ? item.categories?.location : item.location?.name,180);
  const rawDescription = board.kind==='lever' ? item.descriptionPlain || item.description : item.content;
  const description = clean(rawDescription,1800);
  const workplace = clean(item.workplaceType,60);
  const t = norm(role);
  const l = norm(location+' '+workplace);
  const d = norm(clean(rawDescription,12000));
  if (!role || !location || !description) return null;
  if (/\b(?:senior|sr|staff|principal|manager|gerente|coordenador|head|director|diretor|lead|estagio|estagiario|internship|trainee|qa engineer|test engineer|software engineer|developer|desenvolvedor)\b/.test(t)) return null;
  const local = /\b(?:blumenau|gaspar|indaial|timb[oó]|pomerode|maringa|sarandi|marialva|pai[cç]andu)\b/.test(l);
  const remote = /\b(?:remote|remoto|remota|homeoffice|home office|teletrabalho)\b/.test(l)
    && !/\b(?:hybrid|hibrido|hibrida|on.site|presencial)\b/.test(l);
  const country = /\b(?:brazil|brasil|latam|latin america|america latina|worldwide|global)\b/.test(l+' '+t)
    || /\b(?:remote from anywhere in brazil|anywhere in brazil|qualquer lugar do brasil|remoto em todo o brasil)\b/.test(d);
  if (!local && !(remote && country)) return null;
  const match = priorities.find(([regex])=>regex.test(t));
  if (!match) return null;
  const id = String(item.id ?? '');
  const path = board.kind==='lever' && /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(id)
    ? 'https://jobs.lever.co/'+board.slug+'/'+id
    : board.kind==='greenhouse' && /^\d{1,15}$/.test(id)
      ? 'https://job-boards.greenhouse.io/'+board.slug+'/jobs/'+id : null;
  if (!path) return null;
  return {company:board.company,role,description,url:path,source:'Lupinha • '+board.company,location:location+(remote&&!/remot|homeoffice/i.test(location)?' · Remoto':''),fit:match[1]+' — verificar requisitos e salário',score:match[2]};
}
async function readLimited(response,max=6*1024*1024) {
  if (!response.ok || !response.body) throw new Error('feed_unavailable');
  const reader = response.body.getReader(), decoder=new TextDecoder();
  let total=0, out='';
  try {
    while(true) {
      const {value,done}=await reader.read();
      if(done) break;
      total += value.byteLength;
      if(total>max) throw new Error('feed_too_large');
      out+=decoder.decode(value,{stream:true});
    }
    return JSON.parse(out+decoder.decode());
  } finally { await reader.cancel().catch(()=>{}); }
}
export async function scan(fetcher=fetch) {
  const results=await Promise.allSettled(boards.map(async board=>{
    const url=board.kind==='lever'
      ? 'https://api.lever.co/v0/postings/'+board.slug+'?mode=json'
      : 'https://boards-api.greenhouse.io/v1/boards/'+board.slug+'/jobs?content=true';
    const json=await readLimited(await fetcher(url,{signal:AbortSignal.timeout(9000),redirect:'error',headers:{Accept:'application/json'}}));
    const rows=board.kind==='lever'?json:json.jobs;
    if(!Array.isArray(rows)) throw new Error('invalid_feed');
    return rows.slice(0,1500).map(row=>mapJob(board,row)).filter(Boolean);
  }));
  const seen=new Map();
  for (const result of results) if(result.status==='fulfilled') for(const job of result.value) seen.set(job.url,job);
  const matches=[...seen.values()].sort((a,b)=>b.score-a.score).slice(0,MAX_JOBS).map(({score,...job})=>job);
  return {jobs:matches,sourcesOk:results.filter(r=>r.status==='fulfilled').length,sourcesFailed:results.filter(r=>r.status==='rejected').length};
}
const hash = async input => new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(input)));
export function makeHandler({credentialDigest,claim,search,insert}) {
  const expected = /^[a-f0-9]{64}$/.test(credentialDigest) ? Uint8Array.from(credentialDigest.match(/../g),x=>parseInt(x,16)) : null;
  const response=(status,payload)=>new Response(JSON.stringify(payload),{status,headers:{'Content-Type':'application/json','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
  return async request=>{
    if(request.method!=='POST') return response(405,{error:'method'});
    const auth=request.headers.get('authorization') || '';
    if(!expected || !/^Bearer [a-f0-9]{64}$/.test(auth)) return response(401,{error:'unauthorized'});
    const received=await hash(auth.slice(7));
    let diff=0; for(let i=0;i<32;i++) diff|=received[i]^expected[i];
    if(diff!==0) return response(401,{error:'unauthorized'});
    if(new URL(request.url).search) return response(400,{error:'no_input'});
    if(request.body!==null) {
      const reader=request.body.getReader();
      try { const first=await reader.read(); if(!first.done) return response(400,{error:'no_input'}); }
      catch { return response(400,{error:'no_input'}); }
      finally { await reader.cancel().catch(()=>{}); }
    }
    try {
      if(!await claim()) return response(429,{error:'daily_limit'});
      const found=await search();
      if(!found.sourcesOk) return response(502,{error:'feeds_unavailable',sourcesFailed:found.sourcesFailed});
      const inserted=found.jobs.length ? await insert(found.jobs) : 0;
      if(!Number.isInteger(inserted)||inserted<0||inserted>found.jobs.length) throw new Error('invalid_count');
      return response(200,{inserted,matches:found.jobs.length,sourcesOk:found.sourcesOk,sourcesFailed:found.sourcesFailed});
    } catch { return response(503,{error:'radar_unavailable'}); }
  };
}
