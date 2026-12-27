// One public professional URL, preferring LinkedIn over another HTTPS website.
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function secureUrl(value){
 try{const u=new URL(String(value??'').trim());return u.protocol==='https:'&&!u.username&&!u.password?u:null}catch{return null}
}
function isLinkedIn(u){return /(^|\.)linkedin\.com$/i.test(u.hostname)}
export function preferredProfileUrl(...values){
 const urls=values.map(secureUrl).filter(Boolean);
 return (urls.find(isLinkedIn)||urls[0])?.href||'';
}
export function profileIcon(t){
 const u=secureUrl(preferredProfileUrl(t.linkedin,t.url,t.website));
 if(!u)return '';
 const linkedin=isLinkedIn(u),label=t.name+(linkedin?' on LinkedIn':' — website');
 const icon=linkedin?'<span class="linkedin-mark" aria-hidden="true">in</span>':'<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3 4.5 6 4.5 9S15 18 12 21c-3-3-4.5-6-4.5-9S9 6 12 3Z"/></svg>';
 return '<a class="trainer-profile-icon'+(linkedin?' is-linkedin':'')+'" href="'+esc(u.href)+'" rel="noopener noreferrer" target="_blank" aria-label="'+esc(label)+'" title="'+esc(label)+'">'+icon+'</a>';
}
// Show an excerpt of the real description, not a generated summary or the expanded tools list.
export function shortDescription(value,limit=240){
 const text=String(value??'').replace(/\s+/g,' ').trim();
 if(text.length<=limit)return text;
 const prefix=text.slice(0,limit+1);
 const sentences=[...prefix.matchAll(/[.!?](?=\s|$)/g)];
 const end=sentences.at(-1)?.index??-1;
 if(end>=Math.floor(limit*.55))return prefix.slice(0,end+1);
 const word=prefix.lastIndexOf(' ');
 return text.slice(0,word>0?word:limit).trimEnd()+'…';
}
