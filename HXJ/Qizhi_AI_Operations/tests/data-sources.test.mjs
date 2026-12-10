import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (name) => JSON.parse(readFileSync(path.join(root, 'frontend', 'src', 'mock', 'real', `${name}.json`), 'utf8'));
const real = Object.fromEntries(['channels', 'posts', 'cases', 'metrics', 'topics', 'plans'].map(name => [name, read(name)]));

test('V0.2 real snapshot has expected counts and public provenance', () => {
  assert.equal(real.channels.length, 15);
  assert.equal(real.cases.length, 15);
  assert.equal(real.topics.length, 3);
  assert.equal(real.posts.length, 8);
  assert.equal(real.metrics.length, 8);
  assert.equal(real.plans.length, 0);
  for (const [name, rows] of Object.entries(real)) {
    assert.ok(rows.every(row => row.data_status === 'public'), `${name} must be public`);
  }
});

test('V0.2 real ids are unique and cross-references resolve', () => {
  const idField = { channels: 'channel_id', posts: 'post_id', cases: 'case_id', metrics: 'metric_id', topics: 'topic_id', plans: 'plan_id' };
  for (const [name, rows] of Object.entries(real)) {
    const ids = rows.map(row => row[idField[name]]);
    assert.equal(new Set(ids).size, ids.length, `${name} ids unique`);
  }
  const caseIds = new Set(real.cases.map(row => row.case_id));
  for (const topic of real.topics) {
    assert.ok(topic.evidence_case_ids.length > 0, `${topic.topic_id} evidence`);
    for (const id of topic.evidence_case_ids) assert.ok(caseIds.has(id), `${topic.topic_id} -> ${id}`);
  }
});

test('V0.2 real cases preserve provenance and null discipline', () => {
  for (const row of real.cases) {
    assert.ok(row.source_url, `${row.case_id} source_url`);
    assert.ok(row.collected_at, `${row.case_id} collected_at`);
    assert.equal(row.data_status, 'public');
    assert.notEqual(row.views, 0, `${row.case_id} views must stay null when unknown`);
    assert.notEqual(row.reads, 0, `${row.case_id} reads must stay null when unknown`);
  }
  for (const topic of real.topics) {
    assert.ok(['pending', 'rejected'].includes(topic.review_status));
    assert.equal(topic.validation_result, 'untested');
    assert.ok(topic.limitations.length > 0);
  }
});
