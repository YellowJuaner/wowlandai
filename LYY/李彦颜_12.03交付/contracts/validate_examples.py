# 依赖：jsonschema >= 4.18（支持 Draft 2020-12）。安装：pip install "jsonschema>=4.18"
# 用法：python validate_examples.py
from pathlib import Path
import json
from jsonschema import validate
root = Path(__file__).resolve().parent
objects = ['channel', 'post', 'case', 'metric', 'topic', 'plan']
rows = {}
for obj in objects:
    schema = json.loads((root / 'schemas' / f'{obj}.schema.json').read_text(encoding='utf-8'))
    data = json.loads((root / 'examples' / f'{obj}s.json').read_text(encoding='utf-8'))
    for item in data:
        validate(instance=item, schema=schema)
    ids = [item[f'{obj}_id'] for item in data]
    assert len(ids) == len(set(ids)), f'duplicate {obj} ID'
    rows[obj] = set(ids)
    for item in data:
        for field, target in [('channel_id','channel'), ('post_id','post'), ('topic_id','topic')]:
            if field != f'{obj}_id' and item.get(field) is not None:
                assert item[field] in rows[target], f'missing {field}'
        for case_id in item.get('evidence_case_ids', []):
            assert case_id in rows['case'], 'missing case ID'
print('DEMO schema and reference checks passed.')
