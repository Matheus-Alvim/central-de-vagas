'use strict';
const fields='id,company,role,status,description,url,created_at,updated_at,source,next_step,event_at';
function createPrivateStore(client) {
  if (!client || !client.auth || typeof client.from !== 'function') throw new Error('Cliente indisponível');
  const unwrap = ({data,error}) => { if(error) throw new Error(error.message || 'Falha de acesso'); return data; };
  const recordFields = ({company,role,status,description,url,source,next_step}) => ({company,role,status,description,url:url||null,source:source||'Manual',next_step:next_step||''});
  return {
    async session() { const data=unwrap(await client.auth.getSession());return data.session; },
    observe(callback) { return client.auth.onAuthStateChange((_event,session)=>callback(session)); },
    async signIn(email, redirectTo) { unwrap(await client.auth.signInWithOtp({email,options:{shouldCreateUser:false,emailRedirectTo:redirectTo}})); },
    async passwordLogin(email,password) { unwrap(await client.auth.signInWithPassword({email,password})); },
    async setPassword(password) { unwrap(await client.auth.updateUser({password})); },
    async signOut() { unwrap(await client.auth.signOut()); },
    async list() { return unwrap(await client.from('applications').select(fields).order('created_at',{ascending:false})); },
    async syncStatus() { return unwrap(await client.from('lupinha_sync_status').select('source,checked_at,mode,changes').order('source',{ascending:true})); },
    async opportunities() { return unwrap(await client.from('opportunities').select('id,company,role,description,url,source,location,fit,found_at').order('found_at',{ascending:false})); },
    async create(record) { return unwrap(await client.from('applications').insert(recordFields(record)).select(fields).single()); },
    async update(id,record) { return unwrap(await client.from('applications').update(recordFields(record)).eq('id',id).select(fields).single()); },
    async remove(id) { return unwrap(await client.from('applications').delete().eq('id',id).select('id').single()); }
  };
}
module.exports={createPrivateStore};
