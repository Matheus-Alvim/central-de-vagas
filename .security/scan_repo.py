#!/usr/bin/env python3
"""Redacted, read-only heuristic scan of local Git worktree and reachable history."""
import argparse
import json
import re
import subprocess
import pathlib
import sys

PATTERNS = {
    "private_key": rb"-----BEGIN (?:RSA |EC |OPENSSH |DSA )?PRIVATE KEY-----",
    "supabase_secret": rb"\bsb_secret_[A-Za-z0-9_-]{15,}",
    "github_token": rb"\b(?:gh[pousr]_[A-Za-z0-9]{25,}|github_pat_[A-Za-z0-9_]{30,})\b",
    "openrouter_key": rb"\bsk-or-v1-[A-Za-z0-9_-]{30,}",
    "groq_key": rb"\bgsk_[A-Za-z0-9]{25,}",
    "google_key_review": rb"\bAIza[A-Za-z0-9_-]{30,}",
    "openai_key_review": rb"\bsk-(?!or-v1-)(?:proj-)?[A-Za-z0-9_-]{25,}",
    "aws_access_key": rb"\b(?:AKIA|ASIA)[A-Z0-9]{16}\b",
    "jwt_review": rb"\beyJ[A-Za-z0-9_-]{12,}\.[A-Za-z0-9_-]{12,}\.[A-Za-z0-9_-]{12,}\b",
    "database_url_credential": rb"\b(?:postgres(?:ql)?|mysql|mongodb(?:\+srv)?):\/\/[^:\s/]+:[^@\s/]+@",
    "telegram_token_review": rb"\b\d{7,12}:[A-Za-z0-9_-]{30,}\b",
    "stripe_live_key": rb"\b(?:sk|rk)_live_[A-Za-z0-9]{20,}\b",
    "slack_token": rb"\bxox[baprs]-[A-Za-z0-9-]{20,}\b",
}
COMPILED = {name: re.compile(pattern, re.I if name=="database_url_credential" else 0) for name,pattern in PATTERNS.items()}
ENV = re.compile(rb"^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*(?:KEY|SECRET|TOKEN|PASS(?:WORD)?|CREDENTIAL)[A-Za-z0-9_]*)\s*=\s*(.*?)\s*$", re.I)
PLACEHOLDER = re.compile(rb"^(?:$|[\x22\x27]?$|\$|<|your[_ -]|replace[_ -]|change[_ -]|example|placeholder|xxx|none$|null$)", re.I)

def detect(path, data):
    output=[]
    name = pathlib.PurePosixPath(path).name.lower()
    env = name == ".env" or name.startswith(".env.")
    if env and not re.search(r"(example|sample|template|dist)$",name):
        output.append({"category":"tracked_environment_file","line":None})
    for kind,regex in COMPILED.items():
        for match in regex.finditer(data):
            output.append({"category":kind,"line":data[:match.start()].count(b"\n")+1})
    if env:
        for i,line in enumerate(data.splitlines(),1):
            m=ENV.match(line)
            if m and not PLACEHOLDER.match(m.group(2).strip(b"\x22\x27")):
                output.append({"category":"configured_env_credential_review","line":i})
    return output

def git(repo,*args):
    return subprocess.check_output(["git","-C",str(repo),*args],stderr=subprocess.DEVNULL)

def scan(repo,history,maximum):
    root=pathlib.Path(git(repo,"rev-parse","--show-toplevel").decode().strip()).resolve()
    files=git(root,"ls-files","-co","--exclude-standard","-z").decode("utf-8",errors="replace").split("\x00")
    findings=[];seen=set();skipped={"oversize":0,"binary":0,"unavailable":0,"symlink":0};scanned={"worktree":0,"historical_blob":0}
    def visit(path,data,scope,rev=None):
        if b"\x00" in data[:8192]:
            skipped["binary"]+=1;return
        scanned[scope]+=1
        for hit in detect(path,data):
            findings.append({"scope":scope,"path":path,**({"blob":rev[:12]} if rev else {}),**hit})
    for path in sorted(set(files)-{""}):
        p=root/path
        try:
            if p.is_symlink() or not p.resolve().is_relative_to(root):skipped["symlink"]+=1;continue
            if not p.is_file():skipped["unavailable"]+=1;continue
            if p.stat().st_size>maximum:skipped["oversize"]+=1;continue
            visit(path,p.read_bytes(),"worktree")
        except OSError:skipped["unavailable"]+=1
    if history:
        objects=git(root,"rev-list","--objects","--all").decode("utf-8",errors="replace").splitlines()
        for line in objects:
            oid,sep,path=line.partition(" ")
            if not sep or oid in seen:continue
            seen.add(oid)
            try:
                if git(root,"cat-file","-t",oid).strip()!=b"blob":continue
                if int(git(root,"cat-file","-s",oid))>maximum:skipped["oversize"]+=1;continue
                visit(path,git(root,"cat-file","blob",oid),"historical_blob",oid)
            except (subprocess.CalledProcessError,ValueError):skipped["unavailable"]+=1
    return {"scanned":scanned,"skipped":skipped,"findings":findings,
            "scope":"local_worktree_and_reachable_refs" if history else "local_worktree",
            "note":"Heuristic matches require contextual confirmation. No secret values emitted."}

def main():
    p=argparse.ArgumentParser(description=__doc__);p.add_argument("repo",type=pathlib.Path);p.add_argument("--history",action="store_true");p.add_argument("--max-bytes",type=int,default=2_000_000);p.add_argument("--fail-on-suspect",action="store_true")
    a=p.parse_args()
    try:out=scan(a.repo,a.history,a.max_bytes)
    except (OSError,subprocess.CalledProcessError):
        print(json.dumps({"error":"Repository unavailable or not a Git checkout"}));return 2
    print(json.dumps(out,ensure_ascii=False,indent=2))
    return 1 if a.fail_on_suspect and out["findings"] else 0

if __name__=="__main__":sys.exit(main())
