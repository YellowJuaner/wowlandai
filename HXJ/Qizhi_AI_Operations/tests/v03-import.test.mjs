import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { IMPORT_SPECS, templateCsv, validateImport } from '../frontend/src/services/importer.ts';

const canonical=resolve(import.meta.dirname,'../../../LYY/李彦颜_12.03交付/contracts');
const mapping={window_metrics:'post_window_metrics',snapshots:'channel_snapshots',donations:'donation_sources'};
test('nine import templates retain official frozen V0.3 column order',()=>{
 assert.equal(IMPORT_SPECS.length,9);
 for(const spec of IMPORT_SPECS){
  const source=readFileSync(resolve(canonical,'templates',`${mapping[spec.key]||spec.key}.csv`),'utf8').replace(/^\uFEFF/,'').trim();
  assert.equal(templateCsv(spec).replace(/^\uFEFF/,'').trim(),source,spec.key);
  assert.equal(spec.contract,true);
 }
});
test('V0.3 window and JSON ratios enforce frozen semantics',()=>{
 const spec=IMPORT_SPECS.find(x=>x.key==='window_metrics');
 const refs={posts:new Set(['P1']),channels:new Set(),topics:new Set()};
 const csv='window_metric_id,post_id,window,collected_at,traffic_source,data_status\nM1,P1,cumulative,2026-12-04T12:00:00+08:00,"{""推荐"":0.5}",authorized';
 assert.ok(validateImport(csv,spec,refs).issues.some(x=>x.field==='window'&&x.level==='error'));
 const good=validateImport(csv.replace('cumulative','7d'),spec,refs);
 assert.equal(good.errorRows,0);
 assert.deepEqual(good.records[0].traffic_source,{'推荐':0.5});
 assert.ok(good.issues.some(x=>x.field==='traffic_source'&&x.level==='warning'));
});
