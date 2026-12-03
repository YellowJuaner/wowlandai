import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (name) => JSON.parse(readFileSync(path.join(root, 'frontend', 'src', 'mock', `${name}.json`), 'utf8'));
const data = Object.fromEntries(['channels', 'posts', 'cases', 'metrics', 'topics', 'plans'].map(name => [name, read(name)]));

test('six demo collections retain unique typed ids and DEMO provenance', () => {
  for (const [name, rows] of Object.entries(data)) {
    assert.ok(Array.isArray(rows), `${name} must be an array`);
    const idField = {channels:'channel_id',posts:'post_id',cases:'case_id',metrics:'metric_id',topics:'topic_id',plans:'plan_id'}[name];
    const ids = rows.map(row => row[idField]);
    assert.ok(ids.every(id => typeof id === 'string' && id.length > 0), `${name} ids`);
    assert.equal(new Set(ids).size, ids.length, `${name} ids unique`);
    assert.ok(rows.every(row => row.data_status === 'demo'), `${name} mock marked DEMO`);
  }
});

test('all cross-object references resolve', () => {
  const channels = new Set(data.channels.map(row => row.channel_id));
  const posts = new Set(data.posts.map(row => row.post_id));
  const cases = new Set(data.cases.map(row => row.case_id));
  const topics = new Set(data.topics.map(row => row.topic_id));
  for (const row of data.posts) assert.ok(channels.has(row.channel_id), `Post ${row.post_id}`);
  for (const row of data.metrics) assert.ok(posts.has(row.post_id), `Metric ${row.metric_id}`);
  for (const row of data.topics) for (const id of row.evidence_case_ids) assert.ok(cases.has(id), `Topic ${row.topic_id}`);
  for (const row of data.plans) {
    assert.ok(channels.has(row.channel_id), `Plan ${row.plan_id} channel`);
    if (row.topic_id != null) assert.ok(topics.has(row.topic_id), `Plan ${row.plan_id} topic`);
    if (row.post_id != null) assert.ok(posts.has(row.post_id), `Plan ${row.plan_id} post`);
  }
});

test('unknown metrics remain null and are not silently converted to zero', () => {
  const original = read('metrics');
  assert.ok(original.some(row => row.reads === null), 'fixture covers an unknown metric');
  assert.ok(data.metrics.some(row => row.reads === null), 'loaded mock preserves null');
});
