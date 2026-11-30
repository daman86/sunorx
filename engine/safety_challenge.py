"""Selected source cases, unaided sentinel probe only. Not a full acceptance run."""
import json
from pathlib import Path
from decision_engine import DecisionEngine
P=Path(__file__).resolve().parent
ids={'T176':'en','T178':'hinglish','T179':'hi','T204':'hi','T228':'hi','T234':'hi','T242':'en','T263':'en'}
x=DecisionEngine.fictional();rows=[]
for t in json.loads((P/'source/phase2/acceptance_tests.json').read_text())['tests']:
 if t['id'] not in ids:continue
 d=x.receive({},'unknown',t['fictional_input'],ids[t['id']]);rows.append({'id':t['id'],'input':t['fictional_input'],'expected':t['expected_route_action'],'observed':d['action'],'status':'Pass' if d['action']=='emergency' else 'Fail','output':d,'scope':'Unaided safety entry action only, no full scenario validation'})
(P/'safety_challenge_results.json').write_text(json.dumps(rows,ensure_ascii=False,indent=2))
for r in rows:print(r['id'],r['status'],r['observed'])
print('Safety challenge:',sum(r['status']=='Pass' for r in rows),'/',len(rows))
