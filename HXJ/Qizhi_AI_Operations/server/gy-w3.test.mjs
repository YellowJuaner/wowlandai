import test from 'node:test';
import assert from 'node:assert/strict';
import {openStore} from './store.mjs';
import {readFileSync,mkdtempSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {DatabaseSync} from 'node:sqlite';
test('GY W3 public metrics preserve measured zero, unknown values and missing observation windows',()=>{
 const s=openStore(':memory:');try{const d=s.read('real');assert.equal(d.posts.length,8);assert.equal(d.metrics.length,8);assert.equal(d.window_metrics.length,0);assert.equal(d.plans.length,0);
 assert.equal(d.metrics.find(m=>m.metric_id==='METRIC_W3_001').likes,0);
 assert.equal(d.metrics.find(m=>m.metric_id==='METRIC_W3_005').views,null);
 assert.ok(d.posts.every(p=>d.channels.some(c=>c.channel_id===p.channel_id)));
 assert.equal(d.channels.find(c=>c.channel_id==='GY_CHANNEL_002').profile_url,null);
 }finally{s.close();}
});
test('reviewed channel migration updates exact prior seeds and preserves locally changed rows',()=>{
 const dir=mkdtempSync(join(tmpdir(),'qizhi-gyw3-')),file=join(dir,'test.sqlite');
 let s=openStore(file);s.close();
 const db=new DatabaseSync(file),updates=JSON.parse(readFileSync(new URL('../frontend/src/mock/real/gy-w3-channel-updates.json',import.meta.url),'utf8'));
 db.exec('DELETE FROM seed_updates');
 for(const u of updates)db.prepare("UPDATE records SET body=? WHERE space='real' AND kind='channels' AND id=?").run(JSON.stringify(u.before),u.before.channel_id);
 const custom={...updates[0].before,account_name:'本地自定义账号名称'};
 db.prepare("UPDATE records SET body=? WHERE space='real' AND kind='channels' AND id=?").run(JSON.stringify(custom),custom.channel_id);db.close();
 try{s=openStore(file);assert.equal(s.read('real').channels.find(c=>c.channel_id===custom.channel_id).account_name,custom.account_name);
 assert.equal(s.db.prepare("SELECT status FROM seed_updates WHERE id=?").get(`gy-w3:${custom.channel_id}`).status,'conflict_preserved');
 assert.equal(s.read('real').channels.find(c=>c.channel_id==='GY_CHANNEL_012').profile_url,updates.find(u=>u.after.channel_id==='GY_CHANNEL_012').after.profile_url);
 }finally{s.close();assert.ok(dir.startsWith(join(tmpdir(),'qizhi-gyw3-')));rmSync(dir,{recursive:true,force:true});}
});
