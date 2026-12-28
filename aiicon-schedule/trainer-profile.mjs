// One link: prefer explicit organizer-supplied LinkedIn; otherwise use Sched’s public URL.
import {organizerLinkedIn} from "./trainer-links.mjs";
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function secureUrl(value){
 try{const u=new URL(String(value??'').trim());return u.protocol==='https:'&&!u.username&&!u.password?u:null}catch{return null}
}
export function publicProfileUrl(value){
 return secureUrl(value)?.href||'';
}
export function profileIcon(t){
 const url=publicProfileUrl(organizerLinkedIn(t))||publicProfileUrl(t.url);
 if(!url)return '';
 const parsed=new URL(url);
 const isLinkedIn=['linkedin.com','www.linkedin.com'].includes(parsed.hostname)&&parsed.pathname.startsWith('/in/');
 const label=(isLinkedIn?'View '+t.name+'’s LinkedIn profile':'Visit '+t.name+'’s website')+' (opens in a new tab)';
 const icon=isLinkedIn?'<span class="trainer-linkedin-mark" aria-hidden="true">in</span>':'<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M13 5h6v6M19 5l-9 9"/><path d="M11 5H6a1 1 0 0 0-1 1v12a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-5"/></svg>';
 return '<a class="trainer-profile-icon" href="'+esc(url)+'" rel="noopener noreferrer" target="_blank" aria-label="'+esc(label)+'" title="'+esc(label)+'">'+icon+'</a>';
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

// Conference appearances retain their real event type instead of being mislabeled as workshops.
export const isWorkshop=s=>['workshop','masterclass'].includes(String(s?.subtype||'').trim().toLowerCase());
export const eventNoun=s=>isWorkshop(s)?'workshop':'event';
