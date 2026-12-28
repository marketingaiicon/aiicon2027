// Organizer-provided public LinkedIn links (2027). Keep independent of the Sched feed.
// Match the verified Sched account ID (or historical fixture ID) AND approved display name.
// Unknown, renamed or newly added presenters fall back to the public Sched URL.
const links=[
 ['Justin Burns',['justin_burns.2agtbw9a','justin'],'https://www.linkedin.com/in/justinburnsofficial/'],
 ['Divine Devon',['theaiconsultantpros1','divine'],'https://www.linkedin.com/in/aiconsultant'],
 ['Gibran Jones',['gibranjones','gibran'],'https://www.linkedin.com/in/gibranjones'],
 ['Teri Moten',['teri132','teri'],'https://www.linkedin.com/in/terimoten/'],
 ['Maria Elena Duron',['maria_elena_duron_google.2ajug56c','maria'],'https://linkedin.com/in/mariaduron'],
 ['Christina Friloux',['christina_friloux.2ajufrdd','christina'],'https://www.linkedin.com/in/christinafriloux'],
 ['Dr. Omai Kofi',['omaikofi','omai'],'https://www.linkedin.com/in/dr-omai-kofi%E2%84%A2%EF%B8%8F-743622191/'],
 ['Rahgna J. Lewis',['rahgna_j_lewis.2ajufem8','rj'],'https://www.linkedin.com/in/justrjlewis/', ['Rahgna "RJ" Lewis']],
 ['Minu Mohan',['minu_mohan.2aia3l5o','minu'],'https://www.linkedin.com/in/minu-mohan-tx'],
 ['Michelle Ousley',['bossupcoaching','michelle'],'https://www.linkedin.com/in/michelleousley/'],
 ['Silvana Pimentel',['silvana_pimentel.2aia4abc','silvana'],'https://www.linkedin.com/in/silvana-pimentel1'],
 ['Staci Williams',['staci_williams.896n5sz','staci'],'https://www.linkedin.com/in/staci-williams1/']
];
const normalized=value=>String(value??'').trim().replace(/\s+/g,' ').toLowerCase();
export function organizerLinkedIn(t){
 const match=links.find(([name,ids,url,aliases=[]])=>ids.includes(t?.id)&&[name,...aliases].some(n=>normalized(n)===normalized(t?.name)));
 return match?.[2]||'';
}
