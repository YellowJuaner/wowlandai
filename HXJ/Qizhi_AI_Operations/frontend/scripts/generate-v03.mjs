import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
const root=resolve(import.meta.dirname,'../../../..');
const schemas=resolve(root,'LYY/李彦颜_12.03交付/contracts/schemas');
const names={channel:'Channel',post:'Post',case:'Case',metric:'Metric',topic:'Topic',plan:'Plan',post_window_metric:'PostWindowMetric',channel_snapshot:'ChannelSnapshot',donation_source:'DonationSource'};
function type(s){
 if(s.anyOf)return s.anyOf.map(type).join(' | ');
 if(s.enum)return s.enum.map(JSON.stringify).join(' | ');
 if(Array.isArray(s.type))return s.type.map(t=>type({...s,type:t})).join(' | ');
 if(s.type==='array')return `(${type(s.items)})[]`;
 if(s.type==='object')return `Record<string, ${s.additionalProperties&&typeof s.additionalProperties==='object'?type(s.additionalProperties):'unknown'}>`;
 return ({integer:'number',number:'number',string:'string',boolean:'boolean',null:'null'})[s.type]||'unknown';
}
let output='/** Generated from LYY/李彦颜_12.03交付/contracts V0.3; do not edit by hand. */\nexport type DataStatus = "public" | "authorized" | "demo";\nexport type Optional<T> = T | null;\n';
for(const [file,name]of Object.entries(names)){
 const schema=JSON.parse(readFileSync(resolve(schemas,`${file}.schema.json`),'utf8'));
 output+=`export interface ${name} {\n`+Object.entries(schema.properties).map(([key,value])=>`  ${key}${schema.required?.includes(key)?'':'?'}: ${type(value)};`).join('\n')+'\n}\n';
}
output+='export interface ContractData { channels: Channel[]; posts: Post[]; cases: Case[]; metrics: Metric[]; topics: Topic[]; plans: Plan[]; }\n';
writeFileSync(resolve(import.meta.dirname,'../src/types/contract.ts'),output);
const specsPath=resolve(import.meta.dirname,'../src/services/import-specs-v03.json');
const specs=JSON.parse(readFileSync(specsPath,'utf8'));
const mapping={window_metrics:['post_window_metric','post_window_metrics'],snapshots:['channel_snapshot','channel_snapshots'],donations:['donation_source','donation_sources'],channels:['channel','channels'],posts:['post','posts'],cases:['case','cases'],metrics:['metric','metrics'],topics:['topic','topics'],plans:['plan','plans']};
for(const spec of specs){
 const pair=mapping[spec.key];if(!pair)throw new Error(`Unknown import spec ${spec.key}`);
 const s=JSON.parse(readFileSync(resolve(schemas,`${pair[0]}.schema.json`),'utf8'));
 spec.columns=readFileSync(resolve(schemas,'../templates',`${pair[1]}.csv`),'utf8').replace(/^\uFEFF/,'').trim().split(',');spec.required=s.required||[];spec.enums={};spec.intFields=[];spec.decimalFields=[];spec.ratioFields=[];spec.jsonFields=[];
 for(const [key,value]of Object.entries(s.properties)){
  const field=value.anyOf?.find(v=>v.type!=='null')||value;
  if(field.enum)spec.enums[key]=field.enum;
  if(field.type==='integer')spec.intFields.push(key);
  if(field.type==='number') (field.maximum===1&&field.minimum===0?spec.ratioFields:spec.decimalFields).push(key);
  if(['array','object'].includes(field.type))spec.jsonFields.push(key);
 }
}
writeFileSync(specsPath,JSON.stringify(specs,null,2)+'\n');
