import {getCached} from '../lib/sched-cache.mjs';
export default async function(req,context){
 if(req.method!=='GET')return Response.json({error:'GET required'},{status:405,headers:{Allow:'GET','Cache-Control':'no-store'}});
 try{const cached=await getCached(context);if(cached)return Response.json(cached.data,{headers:{'Cache-Control':cached.cacheControl}})}
 catch{console.error('AI ICON verified schedule cache read failed')}
 return Response.json({error:'Verified schedule temporarily unavailable'},{status:503,headers:{'Cache-Control':'no-store'}});
}
