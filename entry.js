const {createClient}=require('@supabase/supabase-js');
const {createPrivateStore}=require('./private-store');
const {mount}=require('./app');
const client=createClient('https://vnofwzcxicqqgbjrkdds.supabase.co','sb_publishable_zrp81x-nfRJY_ShQONJV-A_5PNqJXAJ',{auth:{persistSession:false,autoRefreshToken:true,detectSessionInUrl:true}});
mount(createPrivateStore(client),document,window);
