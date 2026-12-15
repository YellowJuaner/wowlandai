import { z } from 'zod';
import registry from '../../frontend/src/mock/platforms.json' with { type: 'json' };
import { ApiError } from './errors.mjs';

const mapPlatforms = fn => Object.fromEntries(registry.map(p => [p.key, fn(p)]));
const rules = z.strictObject({ import:z.boolean(), topic:z.boolean(), report:z.boolean() });
export const platformInput = z.strictObject({
  revision:z.number().int().nonnegative(),
  endpoints:z.strictObject(mapPlatforms(() => z.string().trim().max(512))),
  permissions:z.strictObject(mapPlatforms(() => rules)),
});
const normalize = text => String(text ?? '').normalize('NFKC').toLowerCase().replace(/\s/g,'');
const identities = registry.map(p => ({...p, names:[p.name,p.key,...p.aliases].map(normalize)}));
const actions = { import:'数据导入', topic:'AI 公益选题', report:'AI 运营报告' };

export function platformSettings(db) {
  const row = db.prepare("SELECT revision,payload FROM local_settings WHERE name='platforms'").get();
  const {endpoints={},permissions={}} = row ? JSON.parse(row.payload) : {};
  // Resolve legacy settings on read. An explicitly emptied address stays empty.
  return platformInput.parse({revision:row?.revision ?? 0,
    endpoints:mapPlatforms(p => endpoints[p.key] ?? (p.aliases.includes('wechat') ? endpoints.wechat : '') ?? ''),
    permissions:mapPlatforms(p => permissions[p.key] ?? { import:true, topic:true, report:true }),
  });
}
export function initializePlatforms(db) {
  db.exec('CREATE TABLE IF NOT EXISTS local_settings (name TEXT PRIMARY KEY, revision INTEGER, payload TEXT)');
}
export function policy(db) {
  const {permissions,revision} = platformSettings(db);
  // Legacy institutional datasets may contain custom names outside the registry.
  function denied(action, values) {
    const names = values.map(normalize);
    return identities.find(p => !permissions[p.key][action] && names.some(n => p.names.includes(n)));
  }
  function check(action, values) {
    const blocked = denied(action, values);
    if (blocked) throw new ApiError(403,'PLATFORM_PERMISSION_DENIED',`${blocked.name}的${actions[action]}权限已关闭，请检查系统配置。`);
  }
  function topicContext(context) {
    const owners = new Map(context.channels.map(c => [c.channel_id,c.platform]));
    const posts = new Map(context.posts.map(p => [p.post_id,owners.get(p.channel_id)]));
    const allowed = row => !denied('topic',[row.platform,row.source,owners.get(row.channel_id),owners.get(row.account_id),posts.get(row.post_id)]);
    return {...context,cases:context.cases.filter(allowed),metrics:context.metrics.filter(allowed)};
  }
  return {permissions,revision,check,topicContext};
}
