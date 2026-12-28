import {refresh} from '../lib/sched-cache.mjs';
export default async function(req,context){
 try{const result=await refresh(context);console.log('AI ICON schedule cache refreshed',result);return Response.json(result)}
 catch(e){console.error('AI ICON refresh failed:',e.message);return Response.json({error:e.message},{status:503})}
}
export const config={schedule:'0 4,12,20 * * *'};
