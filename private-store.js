'use strict';
// The client is supplied by the application; this module never accepts a service key.
function createPrivateStore(client) {
  if (!client || !client.auth || typeof client.from !== 'function') throw new Error('Cliente indisponível');
  const unwrap = ({data,error}) => { if(error) throw new Error(error.message || 'Falha de acesso'); return data; };
  return {
    async session() { const {data,error}=await client.auth.getSession(); if(error) throw new Error(error.message); return data.session; },
    async signIn(email, redirectTo) { const {error}=await client.auth.signInWithOtp({email,options:{shouldCreateUser:false,emailRedirectTo:redirectTo}}); if(error) throw new Error(error.message); },
    async signOut() { const {error}=await client.auth.signOut(); if(error) throw new Error(error.message); },
    async list() { return unwrap(await client.from('applications').select('id,company,role,status,description,url,created_at').order('created_at',{ascending:false})); },
    async create(record) { const {company,role,status,description,url}=record; return unwrap(await client.from('applications').insert({company,role,status,description,url:url||null}).select().single()); },
    async update(id,record) { const {company,role,status,description,url}=record; return unwrap(await client.from('applications').update({company,role,status,description,url:url||null}).eq('id',id).select().single()); },
    async remove(id) { return unwrap(await client.from('applications').delete().eq('id',id).select().single()); }
  };
}
if(typeof module!=='undefined') module.exports={createPrivateStore};
