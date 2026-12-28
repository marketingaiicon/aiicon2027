import {timingSafeEqual} from 'node:crypto';
import {refresh} from '../lib/sched-cache.mjs';
export default async function(req,context){
 const secret=process.env.AIICON_REFRESH_TOKEN||'';
 const incoming=req.headers.get('authorization')||'';
 const expected='Bearer '+secret;
 const same=secret.length>=24&&Buffer.byteLength(incoming)===Buffer.byteLength(expected)&&timingSafeEqual(Buffer.from(incoming),Buffer.from(expected));
 if(req.method!=='POST')return Response.json({error:'POST required'},{status:405,headers:{Allow:'POST','Cache-Control':'no-store'}});
 if(!same)return Response.json({error:'Unauthorized'},{status:401,headers:{'Cache-Control':'no-store'}});
 try{return Response.json({ok:true,...await refresh(context)},{headers:{'Cache-Control':'no-store'}})}
 catch(e){console.error('AI ICON manual refresh failed:',e.message);return Response.json({error:e.message},{status:503,headers:{'Cache-Control':'no-store'}})}
}
