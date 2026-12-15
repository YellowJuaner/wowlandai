import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../..');
const read = (p) => JSON.parse(readFileSync(resolve(root, p), 'utf8'));
export function loadContext(source='demo') {
  const base = source === 'real' ? 'frontend/src/mock/real' : 'frontend/src/mock';
  const context = { source, channels: read(`${base}/channels.json`), cases: read(`${base}/cases.json`), topics: read(`${base}/topics.json`), posts: read(`${base}/posts.json`), metrics: read(`${base}/metrics.json`), plans: read(`${base}/plans.json`) };
  return context;
}
export function loadInstitutionContext(db) {
  const rows = (kind) => db.prepare('SELECT payload FROM institution_rows WHERE kind=? ORDER BY row_num').all(kind).map(row => JSON.parse(row.payload));
  const accounts = rows('accounts');
  const content = rows('content');
  const metrics = rows('metrics');
  const cases = rows('cases');
  return {
    source: 'institution',
    channels: accounts.map(x => ({ channel_id: x.account_id, account_name: x.account_name, platform: x.platform, organization: x.organization, activity_status: x.status, data_status: 'authorized' })),
    posts: content.map(x => ({ post_id: x.content_id, channel_id: x.account_id, title: x.title, publish_time: x.publish_time, content_type: x.content_type, topic: x.topic, source_url: x.url, data_status: 'authorized' })),
    metrics: metrics.map(x => ({ metric_id: x.metric_id, post_id: x.content_id, channel_id: x.account_id, account_id: x.account_id, platform: x.platform, collected_at: x.period_end, period_start: x.period_start, period_end: x.period_end, views: x.views, likes: x.likes, comments: x.comments, shares: x.shares, saves: x.favorites, followers_gained: x.followers_gained, profile_visits: x.profile_visits, donation_clicks: x.donation_clicks, donation_conversions: x.donation_conversions, data_status: 'authorized' })),
    cases: cases.map(x => ({ ...x, topic: x.category, publish_time: x.published_at, organization: null, platform: x.platform ?? null, content_type: null, data_status: 'authorized' })),
    topics: [], plans: []
  };
}
export function loadContextForSource(source, db) {
  return source === 'institution' ? loadInstitutionContext(db) : loadContext(source === 'real' ? 'real' : 'demo');
}
export function promptFile(name) { return readFileSync(resolve(root, `backend/prompts/${name}`), 'utf8'); }
