export async function api<T>(path: string, body?: unknown): Promise<T> {
  const response = await fetch(`/api${path}`, {method:body === undefined ? 'GET' : 'POST',headers:body === undefined ? undefined : {'Content-Type':'application/json'},body:body === undefined ? undefined : JSON.stringify(body),signal:AbortSignal.timeout(35000)});
  const value = await response.json();
  if (!response.ok) throw new Error(value.error?.message || '服务请求失败');
  return value as T;
}
