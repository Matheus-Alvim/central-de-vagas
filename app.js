'use strict';
function safeUrl(value){try{const u=new URL(value);return u.protocol==='https:'||u.protocol==='http:'?u.href:null}catch{return null}}
function mount(store,doc,win){
 const $=s=>doc.querySelector(s),el=(tag,text,cls)=>{const n=doc.createElement(tag);n.textContent=text;if(cls)n.className=cls;return n};
 let data=[],jobs=[],tab='apps',editing=null,session=null,generation=0,busy=false;
 const message=(s)=>$('#status').textContent=s;
 const loginMessage=s=>$('#loginStatus').textContent=s;
 const clear=()=>{data=[];jobs=[];editing=null;$('#form').reset();$('#passwordForm').reset();$('#account').textContent='';$('#list').replaceChildren();$('#stats').replaceChildren();if($('#modal').open)$('#modal').close()};
 function render(){
  if(!session)return;
  const apps=tab==='apps';$('#appsTab').classList.toggle('active',apps);$('#jobsTab').classList.toggle('active',!apps);$('#filter').hidden=!apps;$('#add').hidden=!apps;$('#stats').replaceChildren();$('#list').replaceChildren();
  if(apps)for(const [label,count] of [['Candidaturas',data.length],['Entrevistas',data.filter(x=>x.status==='Entrevista').length],['A revisar',data.filter(x=>x.status==='Revisar').length],['Encerradas',data.filter(x=>x.status==='Encerrada').length]]){let d=el('div','');d.append(el('strong',String(count)),el('span',label));$('#stats').append(d)}
  const q=$('#search').value.toLocaleLowerCase('pt-BR'),f=$('#filter').value;
  const rows=(apps?data:jobs).filter(x=>(x.company+' '+x.role+' '+(x.location||'')).toLocaleLowerCase('pt-BR').includes(q)&&(!apps||!f||x.status===f));
  if(!rows.length)$('#list').append(el('p',apps?'Nenhuma candidatura encontrada.':'Nenhuma oportunidade encontrada. As vagas sincronizadas aparecerão aqui.'));
  for(const x of rows){
   const c=el('article','','card');c.append(el('small',x.company),el('h2',x.role),el('span',apps?x.status:(x.location||'Local não informado'),'tag'),el('p',x.description||'Descrição não disponível.'));
   if(x.source)c.append(el('div','Origem: '+x.source,'meta'));
   if(x.event_at)c.append(el('div','Atualização: '+new Date(x.event_at).toLocaleString('pt-BR',{timeZone:'America/Sao_Paulo'}),'meta'));
   if(x.next_step)c.append(el('p','Próximo passo: '+x.next_step,'next'));
   if(x.fit)c.append(el('p','Compatibilidade: '+x.fit,'next'));
   const url=safeUrl(x.url);if(url){const a=el('a','Abrir vaga');a.href=url;a.target='_blank';a.rel='noopener noreferrer';c.append(a)}
   const actions=el('div','','actions');
   if(apps){const edit=el('button','Editar'),del=el('button','Excluir');edit.onclick=()=>openForm(x);del.onclick=async()=>{if(!session||busy||!win.confirm('Excluir esta candidatura?'))return;await mutate(()=>store.remove(x.id))};actions.append(edit,del)}
   else{const add=el('button','Registrar candidatura');add.onclick=()=>openForm({...x,id:null,status:'Enviada',source:'Vaga sugerida'});actions.append(add)}
   c.append(actions);$('#list').append(c)
  }
 }
 async function refresh(){if(!session)return;const g=generation;message('Atualizando…');try{const [a,j]=await Promise.all([store.list(),store.opportunities()]);if(g!==generation||!session)return;data=a||[];jobs=j||[];render();message('Dados privados atualizados.')}catch{if(g===generation){data=[];jobs=[];render();message('Não foi possível carregar os dados. Tente atualizar.')}}}
 async function applySession(next){const old=session?.user?.id; if(next?.user?.id===old&&session&&next){session=next;return}generation++;session=next||null;clear();$('#login').hidden=!!session;$('#dashboard').hidden=!session;if(session){$('#badge').textContent='SESSÃO PRIVADA';$('#account').textContent=session.user.email||'Conta autorizada';await refresh()}else{$('#badge').textContent='ACESSO PRIVADO';loginMessage('Entre para continuar.');message('')}}
 async function mutate(work){if(!session||busy)return;busy=true;const g=generation;try{await work();if(g!==generation)return;$('#modal').close();await refresh()}catch{if(g===generation){const error='Não foi possível salvar a alteração. Tente novamente.';message(error);$('#formStatus').textContent=error}}finally{busy=false}}
 function openForm(x){if(!session||busy)return;editing=x?.id||null;$('#form').reset();$('#formStatus').textContent='';for(const k of ['company','role','status','description','url','source','next_step'])if(x&&x[k]!=null)$('#form').elements[k].value=x[k];$('#formTitle').textContent=editing?'Editar candidatura':'Adicionar candidatura';$('#modal').showModal()}
 $('#appsTab').onclick=()=>{tab='apps';render()};$('#jobsTab').onclick=()=>{tab='jobs';render()};$('#search').oninput=render;$('#filter').onchange=render;$('#add').onclick=()=>openForm();$('#reload').onclick=refresh;$('#cancel').onclick=()=>$('#modal').close();
 $('#form').onsubmit=async e=>{e.preventDefault();if(!session)return;const f=e.target.elements,x={};for(const k of ['company','role','status','description','url','source','next_step'])x[k]=f[k].value.trim();if(!x.company||!x.role||x.url&&!safeUrl(x.url)){$('#formStatus').textContent='Informe empresa, cargo e um link HTTP(S) válido, se houver.';return}const id=editing;await mutate(()=>id?store.update(id,x):store.create(x))};
 $('#loginForm').onsubmit=async e=>{e.preventDefault();const f=e.target.elements;if(!f.password.value){loginMessage('Informe sua senha ou solicite um link.');return}loginMessage('Entrando…');try{await store.passwordLogin(f.email.value.trim(),f.password.value);await applySession(await store.session())}catch{loginMessage('Não foi possível entrar. Confira suas credenciais.')}finally{f.password.value=''}};
 $('#magic').onclick=async()=>{const f=$('#loginForm').elements;if(!f.email.checkValidity()){f.email.reportValidity();return}$('#magic').disabled=true;loginMessage('Solicitando link…');try{await store.signIn(f.email.value.trim(),win.location.origin+win.location.pathname);loginMessage('Se seu e-mail estiver autorizado, verifique sua caixa de entrada.')}catch{loginMessage('Não foi possível enviar o link. Aguarde antes de tentar novamente.')}finally{$('#magic').disabled=false}};
 $('#passwordForm').onsubmit=async e=>{e.preventDefault();if(!session)return;const f=e.target.elements;if(f.password.value.length<14)return;try{await store.setPassword(f.password.value);message('Senha atualizada.')}catch{message('Não foi possível atualizar a senha.')}finally{f.password.value=''}};
 $('#logout').onclick=async()=>{await applySession(null);$('#loginForm').reset();try{await store.signOut()}catch{loginMessage('Sessão local encerrada. Não foi possível confirmar a revogação remota.')}};
 store.observe(next=>win.setTimeout(()=>applySession(next),0));
 return store.session().then(applySession).catch(()=>{clear();loginMessage('Serviço de acesso indisponível. Atualize a página.')});
}
module.exports={mount,safeUrl};
