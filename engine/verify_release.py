"""Offline byte integrity, frozen-source round trip, and local contract checks. No clinical testing."""
from pathlib import Path
import json, hashlib, zipfile, tempfile, subprocess, sys, unittest
P=Path(__file__).resolve().parent
m=json.loads((P/'manifest.json').read_text())
for x in m['files']:
 f=P/x['path']; b=f.read_bytes(); assert len(b)==x['bytes'] and hashlib.sha256(b).hexdigest()==x['sha256'],x['path']
 if f.suffix=='.json':json.loads(b)
with tempfile.TemporaryDirectory() as td:
 with zipfile.ZipFile(P/'audit/frozen_v2.1_source.zip') as z:
  assert z.testzip() is None
  z.extractall(td)
 script=next(Path(td).rglob('verify_pack.py'))
 subprocess.run([sys.executable,str(script)],check=True)
from test_release import ReleaseTests
r=unittest.TextTestRunner(verbosity=1).run(unittest.defaultTestLoader.loadTestsFromTestCase(ReleaseTests))
if not r.wasSuccessful():sys.exit(1)
print('PASS: release hashes, original-source integrity, active-data consistency and reference interface checks. Not clinical validation.')
