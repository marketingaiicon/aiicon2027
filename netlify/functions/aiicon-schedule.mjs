import {getCached} from '../lib/sched-cache.mjs';
export default async function(){
 try{const data=await getCached();if(data)return Response.json(data,{headers:{'Cache-Control':'public, max-age=300'}})}
 catch{}
 return Response.json({error:'No public schedule cache yet'},{status:503,headers:{'Cache-Control':'no-store'}});
}
