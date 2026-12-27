// Present the strongest match reasons without showing the internal scoring/rank language.
// Leave the complete scoring result untouched so recommendations and swaps do not change.
export function cardMatches(reasons=[],interests=[]){
 const capitalize=value=>value.charAt(0).toUpperCase()+value.slice(1);
 const labels=new Map(interests.map(interest=>[String(interest.label).toLowerCase(),String(interest.label)]));
 const fit=[],tools=[];
 for(const reason of reasons){
  if(typeof reason!=='string'||!reason.trim())continue;
  const text=reason.trim();
  if(/^uses\s+/i.test(text)){tools.push(text.replace(/^uses\s+/i,''));continue;}
  const interest=text.match(/^your #\d+:\s*(.+)$/i);
  fit.push(interest?(labels.get(interest[1].toLowerCase())||capitalize(interest[1])):capitalize(text));
 }
 return {fit:[...new Set(fit)].slice(0,3),uses:tools.join(', ')};
}
