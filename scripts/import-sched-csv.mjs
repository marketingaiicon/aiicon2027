import fs from 'node:fs/promises';
import {parseCsv,normalizeSched} from '../netlify/lib/sched-normalize.mjs';
const [input,output,trainerInput]=process.argv.slice(2);
if(!input||!output){console.error('Usage: node scripts/import-sched-csv.mjs sessions.csv path/to/schedule.json [speakers.csv]');process.exit(2)}
const rows=parseCsv(await fs.readFile(input,'utf8'));
const trainers=trainerInput?parseCsv(await fs.readFile(trainerInput,'utf8')):[];
const data=normalizeSched(rows,trainers,{source:'csv'});
await fs.writeFile(output,JSON.stringify(data,null,2)+'\n');
console.log('Imported:',data.summary);
