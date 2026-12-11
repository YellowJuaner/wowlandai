/** Model calls share the server's total budget (up to 120s) plus response overhead. */
export const apiTimeoutMs=(path:string)=>['/reports','/topics/generate','/topics/run'].includes(path.split('?')[0])?130000:35000;
export async function api<T>(path: string, body?: unknown): Promise<T> {
 let response:Response;
 try {
  response=await fetch('/api'+path,{method:body===undefined?'GET':'POST',headers:body===undefined?undefined:{'Content-Type':'application/json'},body:body===undefined?undefined:JSON.stringify(body),signal:AbortSignal.timeout(apiTimeoutMs(path))});
 } catch(e) {
  if(e instanceof Error&&['TimeoutError','AbortError'].includes(e.name))throw new Error('等待响应超时，请先刷新历史记录确认结果，避免重复生成。');
  throw new Error('无法连接工作台服务，请确认本地服务正在运行。');
 }
 let value;
 try{value=await response.json();}catch{throw new Error('工作台未返回有效数据，请检查本地服务或代理。');}
 if(!response.ok){const error=value.error;throw new Error((error?.message||'服务请求失败')+(error?.details?.upstream_status?'（HTTP '+error.details.upstream_status+'）':''));}
 return value as T;
}
