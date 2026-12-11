import test from 'node:test';import assert from 'node:assert/strict';
import {api,apiTimeoutMs} from '../frontend/src/services/api.ts';
test('AI calls wait beyond maximum server budget; structured upstream and timeout errors remain distinct',async(t)=>{
 assert.ok(apiTimeoutMs('/topics/generate')>120000);assert.ok(apiTimeoutMs('/reports')>120000);assert.equal(apiTimeoutMs('/health'),35000);
 t.mock.method(globalThis,'fetch',async()=>new Response(JSON.stringify({error:{message:'模型接口鉴权失败',details:{upstream_status:401}}}),{status:503}));
 await assert.rejects(()=>api('/reports',{}),/鉴权失败（HTTP 401）/);
 globalThis.fetch=async()=>{throw Object.assign(new Error('timed out'),{name:'TimeoutError'});};await assert.rejects(()=>api('/topics/generate',{}),/先刷新历史记录/);
 globalThis.fetch=async()=>{throw new TypeError('connection refused');};await assert.rejects(()=>api('/health'),/本地服务/);
});
