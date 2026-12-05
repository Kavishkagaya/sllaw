#!/usr/bin/env python3
"""Checks for guard.py: python3 .claude/hooks/test_guard.py. A new rule gets a case here."""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from guard import decide  # noqa: E402


def bash(cmd):
    r = decide({"tool_name": "Bash", "tool_input": {"command": cmd}, "cwd": "/nonexistent"})
    return r[0] if r else None


CASES = [
    ("git worktree add -b app/x ../sllaw-x origin/main", "deny"),
    ("git worktree list", None),
    ("git stash pop", "deny"),
    ("git stash -q && git rebase -i origin/main; git stash pop -q", "deny"),
    ("git stash apply", "deny"),
    ("git stash pop stash@{1}", None),
    ("git stash list", None),
    ("gh pr merge 41", "deny"),
    ("agent-browser open http://localhost:3000", "deny"),
    ("agent-browser --headed open http://localhost:3000", None),
    ("agent-browser --cdp 9222 open https://www.linkedin.com/messaging/", None),
    ("agent-browser snapshot", None),
    ("agent-browser --session mine snapshot -i | grep textbox", "deny"),
    ("A=\"agent-browser --session mine\"; $A snapshot -i | head", "deny"),
    ("A=\"agent-browser --session mine\"; $A snapshot -i | python3 ~/sllaw/.claude/hooks/mask.py | grep ref", None),
    ("A=\"agent-browser --session mine\"; $A snapshot -i | python3 .claude/hooks/mask.py; $A snapshot -i", "deny"),
    ("vercel rollback", "ask"),
    ("gh workflow run release --ref main", "ask"),
    ("gh workflow run release.yml", "ask"),
    ("gh api -X POST repos/o/r/actions/workflows/release.yml/dispatches -f ref=main", "ask"),
    ("gh workflow list", None),
    ("gh run list --workflow release", None),
    ("gh secret set VERCEL_TOKEN --env production", "ask"),
    ("gh secret list --env production", None),
    ("gh api -X PUT repos/o/r/environments/production --input -", "ask"),
    ("gh api repos/o/r/environments", None),
    ("gh workflow run 212345678 --ref main", "ask"),
    ("gh workflow run staging", "ask"),
    ("gh api repos/o/r/actions/workflows/212345678/dispatches -f ref=main", "ask"),
    ("gh api repos/o/r/actions/runs/9/pending_deployments -F 'environment_ids[]=1' -f state=approved", "ask"),
    ("gh api -X POST repos/o/r/actions/runs/9/pending_deployments --input a.json", "ask"),
    ("gh api repos/o/r/actions/runs/9/pending_deployments", "ask"),
    ("gh run rerun 9", "ask"),
    ("gh run rerun 9 --failed", "ask"),
    ("gh run view 9 --log-failed", None),
    ("gh run watch 9", None),
    ("gh api --method=PUT repos/o/r/environments/production", "ask"),
    ("gh api -X put repos/o/r/environments/production", "ask"),
    ("gh api repos/o/r/environments/production -f wait_timer=0", "ask"),
    ("gh api -X DELETE repos/o/r/environments/production/deployment-branch-policies/1", "ask"),
    ("gh api -X PUT repos/o/r/actions/secrets/X --input s.json", "ask"),
    ("gh api -X PUT repos/o/r/actions/permissions/workflow -f default_workflow_permissions=write", "ask"),
    ("gh api -X PUT repos/o/r/branches/main/protection --input p.json", "ask"),
    ("gh api -X GET repos/o/r/branches/main/protection", None),
    ("gh api repos/o/r/environments/production/deployment-branch-policies", None),
    ("gh api repos/o/r/actions/secrets", None),
    ("gh variable set X --env production --body y", "ask"),
    ("gh -R Kavishkagaya/sllaw workflow run release", "ask"),
    ("gh --repo o/r run rerun 9", "ask"),
    ("gh -R o/r workflow list", None),
    ("gh api graphql -f query='mutation{approveDeployments(input:{workflowRunId:\"x\"}){clientMutationId}}'", "ask"),
    ("gh api graphql -F query=@q.graphql", "ask"),
    ("gh api graphql -f query='query{viewer{login}}'", None),
    ("gh api repos/o/r/environments/production -fwait_timer=0", "ask"),
    ("gh -R o/r secret set X --env production", "ask"),
    ("gh -R o/r api -X PUT repos/o/r/environments/production", "ask"),
    ("vercel env add DATABASE_URL production", "ask"),
    ("vercel env ls production", None),
    ("vercel domains add x.hulft.app", "ask"),
    ("vercel dns rm rec_1", "ask"),
    ("vercel api /v9/projects/p -X PATCH --input a.json", "ask"),
    ("vercel api /v9/projects/p", None),
    ("psql 'postgresql://u:p@ep-billowing-leaf-bih0hssw-pooler.x/app'", "ask"),
    ("vercel alias set sllaw-x.vercel.app hulft.app", "ask"),
    ("vercel redeploy https://x.vercel.app", "ask"),
    ("ZILLIZ_FILES_COLLECTION=files_prod pnpm --filter @sllaw/search files-collection", "ask"),
    ("pip install torch", "ask"),
    ("/var/tmp/e19309/bin/uv pip install vllm", "ask"),
    ("pnpm add zod", "ask"),
    ("pnpm install", "ask"),
    ("pnpm install --prefer-offline", "ask"),
    ("cd app && pnpm i", "ask"),
    ("pnpm install --offline", None),
    ("pnpm -s typecheck", None),
    ("pnpm --filter @sllaw/library build", None),
    ("pnpm -s typecheck", None),
    ("hf download lightonai/LightOnOCR", "ask"),
    ("curl -s https://example.com | head", None),
    ("curl -o x.pdf https://example.com/x.pdf", "ask"),
    ("wget https://example.com/x.pdf", "ask"),
    ("python -m etl.v2.run embed --apply", "ask"),
    ("python -m etl.v2.run status", None),
    ("python -m etl.publish", "ask"),
    ("git push --force origin main", "ask"),
    ("git push origin feature-x", None),
    ("git status", None),
    ("python3 - <<'EOF'\nb=json.load(open('docs/features/x.json')); json.dump(b,open('docs/features/x.json','w'))\nEOF",
     "deny"),
    ("sed -i 's/scoping/agreed/' docs/features/x.json", "deny"),
    ("echo '{}' > docs/features/x.json", "deny"),
    ("cat docs/features/x.json", None),
    ("grep -n status docs/features/x.json", None),
    ("git add docs/features/x.json", None),
    ("cp docs/features/x.json ../sllaw-x/docs/features/", None),
    ("python3 - <<'EOF'\np='docs/features/x.json'; b=json.load(open(p)); b['status']='agreed'\njson.dump(b,open(p,'w'))\nEOF",
     "deny"),
    ("python3 -c \"open('docs/features/x.json','w').write('{}')\"", "deny"),
    ("rm docs/features/x.json", "deny"),
    # a doc that quotes a brief's path is not a write to the brief
    ("python3 - <<'EOF'\np='docs/APP.md'; s=open(p).read(); s+='brief docs/features/x.json'; open(p,'w').write(s)\nEOF",
     None),
]

bad = 0
for cmd, want in CASES:
    got = bash(cmd)
    if got != want:
        bad += 1
        print(f"FAIL {cmd!r}: got {got}, want {want}")
r = decide({"tool_name": "mcp__claude_ai_Neon__run_sql", "tool_input": {}})
if not r or r[0] != "ask":
    bad += 1
    print("FAIL neon run_sql should ask")

# release gate, in a throwaway repo: origin/main, then a code commit on a branch
import json  # noqa: E402
import subprocess  # noqa: E402
import tempfile  # noqa: E402

n = len(CASES) + 1
with tempfile.TemporaryDirectory() as d:
    def g(*a):
        return subprocess.run(["git", "-C", d, *a], capture_output=True, text=True, check=True).stdout.strip()

    def gate(cmd):
        r = decide({"tool_name": "Bash", "tool_input": {"command": cmd}, "cwd": d})
        return r[0] if r else None

    def report(sha, v, verdict):
        os.makedirs(os.path.join(d, ".git", "validation", sha), exist_ok=True)
        with open(os.path.join(d, ".git", "validation", sha, v + ".md"), "w") as f:
            f.write(f"VERDICT: {verdict}\n")

    g("init", "-q", "-b", "main")
    g("-c", "user.name=t", "-c", "user.email=t@t", "commit", "-q", "--allow-empty", "-m", "base")
    g("update-ref", "refs/remotes/origin/main", "HEAD")
    g("checkout", "-q", "-b", "feat")
    open(os.path.join(d, "a.ts"), "w").write("x\n")
    g("add", "a.ts")
    g("-c", "user.name=t", "-c", "user.email=t@t", "commit", "-q", "-m", "code")
    sha = g("rev-parse", "HEAD")
    steps = [
        ("gh pr create --fill", "deny", None),                       # no reports
        ("git push origin HEAD:production", "deny", None),           # the production branch deploys hulft.app
        ("gh pr merge 7 --rebase", "deny", None),                    # no --match-head-commit
        ("git push origin HEAD:main", "deny", None),
        ("vercel deploy --prod", "deny", None),
        ("vercel deploy --target=production", "deny", None),
        ("vercel deploy --target production", "deny", None),
        ("git push origin feat", None, None),                        # a branch push is not going out
        ("gh pr create --fill", "deny", ("semantic", "PASS")),       # one of two
        ("gh pr create --fill", "deny", ("security", "FAIL")),       # one failed
        ("gh pr create --fill", None, ("security", "PASS")),         # both pass
        (f"gh pr merge 7 --rebase --match-head-commit {sha}", None, None),
        ("git push origin HEAD:main", None, None),
        ("git push origin HEAD:production", None, None),
    ]
    for cmd, want, rep in steps:
        if rep:
            report(sha, *rep)
        n += 1
        got = gate(cmd)
        if got != want:
            bad += 1
            print(f"FAIL gate {cmd!r} after {rep}: got {got}, want {want}")
    # a brief the user let go out on security alone ("semantic": false, agreed, in the commit's tree)
    g("checkout", "-q", "-b", "feat2", "main")
    os.makedirs(os.path.join(d, "docs", "features"), exist_ok=True)
    for st, want in (("scoping", "deny"), ("agreed", None)):
        open(os.path.join(d, "docs", "features", "f.json"), "w").write(json.dumps({"status": st, "semantic": False}))
        open(os.path.join(d, "b.ts"), "w").write(st)
        g("add", "-A")
        g("-c", "user.name=t", "-c", "user.email=t@t", "commit", "-q", "-m", st)
        report(g("rev-parse", "HEAD"), "security", "PASS")
        n += 1
        if gate("gh pr create --fill") != want:
            bad += 1
            print(f"FAIL gate: security-only brief ({st}) should give {want}")
    # another work's branch, cut after that brief reached main: the brief is in its tree but not its change (H1)
    g("update-ref", "refs/remotes/origin/main", "HEAD")
    g("checkout", "-q", "-b", "feat3")
    open(os.path.join(d, "c.ts"), "w").write("x")
    g("add", "-A")
    g("-c", "user.name=t", "-c", "user.email=t@t", "commit", "-q", "-m", "other work")
    report(g("rev-parse", "HEAD"), "security", "PASS")
    n += 1
    if gate("gh pr create --fill") != "deny":
        bad += 1
        print("FAIL gate: another brief's semantic false must not let other work out")
    g("update-ref", "refs/remotes/origin/main", g("rev-parse", "main"))
    g("checkout", "-q", "feat")
    open(os.path.join(d, "NOTES.md"), "w").write("x\n")             # a new docs-only commit needs no validation
    g("add", "NOTES.md")
    g("-c", "user.name=t", "-c", "user.email=t@t", "commit", "-q", "-m", "docs")
    g("update-ref", "refs/remotes/origin/main", sha)
    n += 1
    if gate("git push origin HEAD:main") is not None:
        bad += 1
        print("FAIL gate: docs-only commit should pass")
    # promotion: origin/main's code must equal a validated commit's (a rebase merge changes the id, not the code)
    g("checkout", "-q", "--detach", sha)
    g("-c", "user.name=r", "-c", "user.email=r@r", "commit", "-q", "--amend", "--no-edit", "--date=2000-01-01")
    open(os.path.join(d, "b.ts"), "w").write("y\n")
    g("add", "b.ts")
    g("-c", "user.name=t", "-c", "user.email=t@t", "commit", "-q", "-m", "more code")
    unvalidated = g("rev-parse", "HEAD")
    for name, ref, want in [("promote rebased validated code asks", "HEAD~1", "ask"),
                            ("promote unvalidated code", unvalidated, "deny")]:
        g("update-ref", "refs/remotes/origin/main", ref)
        n += 1
        got = gate("vercel promote https://x.vercel.app --yes")
        if got != want:
            bad += 1
            print(f"FAIL gate {name}: got {got}, want {want}")

    # wrangler (cloudflare-move d8): staging passes, production asks, an unvalidated production deploy is refused
    g("checkout", "-q", "--detach", sha)
    for name, cmd, want in [
            ("staging deploy", "pnpm exec wrangler deploy --env staging", None),
            ("staging secrets", "npx wrangler secret bulk s.json -e staging", None),
            ("dry run", "wrangler deploy --dry-run --env production", None),
            ("build only", "NODE_ENV=production pnpm exec opennextjs-cloudflare build", None),
            ("reads", "wrangler deployments status && wrangler versions list && wrangler secret list && wrangler tail", None),
            ("quoted words", "git commit -m 'guard: wrangler deploy asks'", None),
            ("validated deploy asks", "pnpm exec wrangler deploy --env production", "ask"),
            ("validated library deploy asks", "cd app/apps/library && npx wrangler deploy", "ask"),
            ("secret put asks", "wrangler secret put CLERK_SECRET_KEY --env production", "ask"),
            ("secret without env asks", "echo x | bunx wrangler secret put X", "ask"),
            ("rollback asks", "wrangler rollback", "ask"),
            ("delete asks", "pnpm --filter @sllaw/web exec wrangler delete", "ask"),
            ("staging with another name asks", "wrangler secret put X --env staging --name hulft-app", "ask"),
            ("second command in a chain", "wrangler deploy --env staging && wrangler secret delete X", "ask"),
            ("versions deploy asks", "wrangler versions deploy --env production", "ask"),
            ("route change asks", "wrangler triggers deploy --env production", "ask"),
            ("staging with a route asks", "wrangler deploy --env staging --route 'hulft.app/*'", "ask"),
            ("staging with another config asks", "wrangler deploy --env staging -c ../other.jsonc", "ask"),
            ("staging with a var asks", "wrangler deploy --env staging --var APP_ENV:production", "ask"),
            ("sh -c", "bash -c 'wrangler secret put X'", "ask")]:
        n += 1
        got = gate(cmd)
        if got != want:
            bad += 1
            print(f"FAIL wrangler {name}: got {got}, want {want}")
    g("checkout", "-q", "--detach", unvalidated)
    for name, cmd in [("unvalidated deploy", "wrangler deploy --env production"),
                      ("unvalidated opennext deploy", "pnpm exec opennextjs-cloudflare deploy")]:
        n += 1
        got = gate(cmd)
        if got != "deny":
            bad += 1
            print(f"FAIL wrangler {name}: got {got}, want deny")

# scope rules: brief lifecycle and the code-edit gate
import json  # noqa: E402

with tempfile.TemporaryDirectory() as d:
    subprocess.run(["git", "-C", d, "init", "-q", "-b", "app/x"], check=True)
    os.makedirs(os.path.join(d, "docs", "features"))
    os.makedirs(os.path.join(d, "app"))
    bp = os.path.join(d, "docs", "features", "x.json")
    code = os.path.join(d, "app", "a.ts")
    brief = {"title": "X", "status": "scoping", "branch": "app/x", "goal": "g", "done_check": [{"id": "d1", "check": "c"}],
             "scenarios": [], "out_of_scope": [], "progress": []}

    def edit(tool, path, **kw):
        r = decide({"tool_name": tool, "tool_input": {"file_path": path, **kw}, "cwd": d})
        return r[0] if r else None

    def put(b):
        with open(bp, "w") as f:
            json.dump(b, f)

    checks = [
        ("code edit, no brief", edit("Write", code, content="x"), "deny"),
        ("doc edit, no brief", edit("Write", os.path.join(d, "app", "README.md"), content="x"), None),
        ("new brief agreed at once", edit("Write", bp, content=json.dumps({**brief, "status": "agreed"})), "deny"),
        ("new brief in scoping", edit("Write", bp, content=json.dumps(brief)), None),
        ("new brief with a preview asks", edit("Write", bp, content=json.dumps({**brief, "preview": True})), "ask"),
        ("brief not JSON", edit("Write", bp, content="{"), "deny"),
    ]
    put(brief)
    checks += [
        ("scoping edits goal freely", edit("Write", bp, content=json.dumps({**brief, "goal": "g2"})), None),
        ("code edit while scoping", edit("Write", code, content="x"), "deny"),
        ("sign-off asks the user", edit("Write", bp, content=json.dumps({**brief, "status": "agreed"})), "ask"),
        ("preview asks the user", edit("Write", bp, content=json.dumps({**brief, "preview": True})), "ask"),
        ("no semantic validation asks", edit("Write", bp, content=json.dumps({**brief, "semantic": False})), "ask"),
    ]
    put({**brief, "preview": True})
    checks.append(("code edit in a preview", edit("Write", code, content="x"), None))
    put(brief)
    put({**brief, "status": "agreed"})
    agreed = {**brief, "status": "agreed"}
    checks += [
        ("code edit when agreed", edit("Write", code, content="x"), None),
        ("frozen goal", edit("Write", bp, content=json.dumps({**agreed, "goal": "other"})), "deny"),
        ("frozen via Edit", edit("Edit", bp, old_string='"c"', new_string='"easier"'), "deny"),
        ("progress may grow", edit("Write", bp, content=json.dumps({**agreed, "progress": [{"note": "n"}]})), None),
        ("reopen asks", edit("Write", bp, content=json.dumps({**agreed, "status": "scoping"})), "ask"),
        ("merged ok", edit("Write", bp, content=json.dumps({**agreed, "status": "merged"})), None),
        ("no database branch asks", edit("Write", bp, content=json.dumps({**agreed, "neon_branch": False})), "ask"),
        ("new brief without db asks",
         edit("Write", os.path.join(d, "docs", "features", "y.json"), content=json.dumps({**brief, "neon_branch": False})),
         "ask"),
    ]
    put({**brief, "status": "merged"})
    checks.append(("code edit after merge", edit("Write", code, content="x"), "deny"))
    for name, got, want in checks:
        n += 1
        if got != want:
            bad += 1
            print(f"FAIL scope {name}: got {got}, want {want}")

import guard  # noqa: E402

cfg = guard.agent_db()
with tempfile.TemporaryDirectory() as d:
    subprocess.run(["git", "-C", d, "init", "-q", "-b", "main"], check=True)
    env = os.path.join(d, "app", "apps", "web")
    os.makedirs(env)
    prod = f"postgresql://u:p@{cfg['main_endpoint']}-pooler.x.neon.tech/app"
    other = "postgresql://u:p@ep-agent-branch-123.x.neon.tech/app"

    def setenv(url):
        with open(os.path.join(env, ".env.local"), "w") as f:
            f.write(f"DATABASE_URL={url}\n")

    def run(cmd):
        r = decide({"tool_name": "Bash", "tool_input": {"command": cmd}, "cwd": d})
        return r[0] if r else None

    setenv(prod)
    cases = [("main: dev on prod", run("pnpm dev"), None),
             ("main: migrate on prod", run("pnpm --filter @sllaw/db migrate"), "ask")]
    subprocess.run(["git", "-C", d, "checkout", "-q", "-b", "app/x"], check=True)
    cases += [("brief: dev on prod", run("pnpm dev"), "deny"),
              ("brief: eval on prod", run("cd app && pnpm --filter @sllaw/services eval-agent"), "deny")]
    os.makedirs(os.path.join(d, "docs", "features"))
    with open(os.path.join(d, "docs", "features", "x.json"), "w") as f:
        json.dump({"branch": "app/x", "neon_branch": False, "status": "scoping"}, f)
    cases += [("unagreed brief without db: dev on prod", run("pnpm dev"), "deny")]
    with open(os.path.join(d, "docs", "features", "x.json"), "w") as f:
        json.dump({"branch": "app/x", "neon_branch": False, "status": "agreed"}, f)
    cases += [("brief without db: dev on prod", run("pnpm dev"), None),
              ("brief without db: migrate on prod", run("pnpm --filter @sllaw/db migrate"), "deny")]
    os.remove(os.path.join(d, "docs", "features", "x.json"))
    setenv(other)
    cases += [("brief: dev on branch", run("pnpm dev"), None),
              ("brief: migrate on branch", run("pnpm --filter @sllaw/db migrate"), None),
              ("brief: inline prod url", run(f"DATABASE_URL={prod} pnpm --filter @sllaw/db migrate"), "deny")]
    live = f"postgresql://u:p@{cfg['prod_endpoint']}-pooler.x.neon.tech/app"
    cases += [("sllaw-prod: migrate asks", run(f"DATABASE_URL={live} pnpm --filter @sllaw/db migrate"), "ask"),
              ("sllaw-prod: dev refused", run(f"DATABASE_URL={live} pnpm dev"), "deny"),
              ("sllaw-prod: sql asks", (lambda r: r[0] if r else None)(decide({
                  "tool_name": "mcp__claude_ai_Neon__run_sql",
                  "tool_input": {"project_id": cfg["prod_project_id"], "branch_id": "br-x"}})), "ask")]
    nb = lambda tool, **kw: (lambda r: r[0] if r else None)(decide({"tool_name": tool, "tool_input": kw}))  # noqa: E731
    cases += [("delete main branch", nb("mcp__claude_ai_Neon__delete_branch", branch_id=cfg["main_branch_id"]), "deny"),
              ("delete agent branch", nb("mcp__claude_ai_Neon__delete_branch", branch_id="br-agent-1"), None),
              ("delete project", nb("mcp__claude_ai_Neon__delete_project", project_id="x"), "deny"),
              ("sql on agent branch", nb("mcp__claude_ai_Neon__run_sql", project_id=cfg["project_id"],
                                         branch_id="br-agent-1"), None),
              ("sql on main", nb("mcp__claude_ai_Neon__run_sql", project_id=cfg["project_id"]), "ask"),
              ("prod: mcp migration asks", nb("mcp__claude_ai_Neon__complete_database_migration",
                                              project_id=cfg["prod_project_id"]), "ask"),
              ("prod: delete branch refused", nb("mcp__claude_ai_Neon__delete_branch",
                                                 project_id=cfg["prod_project_id"], branch_id="br-x"), "deny"),
              ("prod: list branches passes", nb("mcp__claude_ai_Neon__list_branches",
                                                project_id=cfg["prod_project_id"]), None),
              ("vercel mcp promote asks", nb("mcp__claude_ai_Vercel__request_promote"), "ask"),
              ("vercel mcp env edit asks", nb("mcp__claude_ai_Vercel__edit_project_env"), "ask"),
              ("vercel mcp read passes", nb("mcp__claude_ai_Vercel__list_deployments"), None),
              ("vercel mcp update_project asks", nb("mcp__claude_ai_Vercel__update_project"), "ask"),
              ("vercel mcp dns record asks", nb("mcp__claude_ai_Vercel__create_record"), "ask"),
              ("vercel mcp route asks", nb("mcp__claude_ai_Vercel__add_route"), "ask"),
              ("prod: connection string asks", nb("mcp__claude_ai_Neon__get_connection_string",
                                                  project_id=cfg["prod_project_id"]), "ask")]
    ag = lambda **kw: (lambda r: r[0] if r else None)(decide({"tool_name": "Agent", "tool_input": kw}))  # noqa: E731
    cases += [("agent without model", ag(subagent_type="Explore", prompt="x"), "deny"),
              ("agent default type without model", ag(prompt="x"), "deny"),
              ("agent with model", ag(subagent_type="Explore", prompt="x", model="haiku"), None),
              ("validator without model", ag(subagent_type="semantic-validator", prompt="x"), "deny"),
              ("fork", ag(subagent_type="fork", prompt="x"), None)]
    for name, got, want in cases:
        n += 1
        if got != want:
            bad += 1
            print(f"FAIL db {name}: got {got}, want {want}")

print(f"{n - bad}/{n} ok")
sys.exit(1 if bad else 0)
