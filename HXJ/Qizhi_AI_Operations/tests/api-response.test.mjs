import test from 'node:test';
import assert from 'node:assert/strict';
import { ApiClientError, formatApiError, readResponse } from '../frontend/src/services/apiResponse.ts';

test('frontend unwraps only confirmed v1 successes',async()=>{
  assert.deepEqual(await readResponse(Response.json({success:true,meta:{request_id:'req_1'},data:{items:[]}})),{items:[]});
  await assert.rejects(()=>readResponse(Response.json({items:[]})),/服务响应格式异常/);
});
test('frontend maps model, validation and gateway errors to Chinese hints with trace IDs',async()=>{
  for(const [status,hint] of [[401,'认证'],[422,'校验'],[502,'暂时不可用'],[504,'超时']]) {
    const response=Response.json({success:false,error:{code:'TEST',details:[{row:2,field:'views',reason:'invalid'}]},meta:{request_id:'req_trace'}},{status});
    await assert.rejects(()=>readResponse(response),error=>{
      assert.ok(error instanceof ApiClientError); const message=formatApiError(error);
      return message.includes(hint) && message.includes('req_trace') && message.includes('第 2 行 views invalid');
    });
  }
  await assert.rejects(()=>readResponse(new Response('<html>',{status:502,headers:{'X-Request-ID':'req_proxy'}})),e=>formatApiError(e).includes('req_proxy'));
});

test('import errors give row-level guidance and preserve unknown reasons', () => {
  const message = formatApiError(new ApiClientError('VALIDATION_ERROR', 422, '校验失败', 'req_x', [
    { row: 3, field: 'metric_id', reason: 'duplicate_or_existing_id' },
    { field: 'title', reason: 'missing_required_column' }, { reason: 'new_reason' },
  ]));
  assert.match(message, /第 3 行 metric_id ID 在文件中重复或已入库/);
  assert.match(message, /title 缺少必填列/);
  assert.match(message, /new_reason.*req_x/);
});
