"""Run a redacted secret check. Public Firebase client identifiers are reviewed narrowly."""
import pathlib
import json
import sys
from scan_repo import scan
ROOT=pathlib.Path(__file__).resolve().parent.parent
ALLOW_PUBLIC_FIREBASE = []
report=scan(ROOT,False,2000000)
findings=[]
for result in report["findings"]:
    path=result["path"]
    if result["category"]=="google_key_review" and path in ALLOW_PUBLIC_FIREBASE:
        lines=(ROOT/path).read_text().splitlines()
        if result["line"] and lines[result["line"]-1].strip().startswith("apiKey:"):
            continue
    findings.append(result)
report["findings"]=findings
print(json.dumps(report,indent=2))
sys.exit(1 if findings else 0)
