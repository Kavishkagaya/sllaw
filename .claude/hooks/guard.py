#!/usr/bin/env python3
"""PreToolUse guard: the repo's rules that a machine can check (CLAUDE.md, "Rules").

Each rule is one function: it gets the tool call and returns None (fine) or (decision, reason), where decision is
"deny" (never do this) or "ask" (only with the user's yes). A correction from the user that can be checked becomes a
new rule here, with the date it was given. Test: python3 .claude/hooks/test_guard.py
"""
import json
import os
import re
import subprocess
import sys

def has(cmd, pattern):
    return re.search(pattern, cmd) is not None


# ---- Bash rules -------------------------------------------------------------------------------------------------

def merge_rebase(cmd):
    # 2026-10-26: sllaw PRs merge with "Rebase and merge" only, for a linear main.
    if has(cmd, r"\bgh\s+pr\s+merge\b") and "--rebase" not in cmd:
        return "deny", "PRs merge with `gh pr merge <n> --rebase` only (rule: linear main)."


def headed_browser(cmd):
    # 2026-10-27: browser tests run headed; the user watches them (and Clerk blocks headless sign-up).
    # 2026-11-15 (user): in the user's own Chrome (`--cdp`/`--auto-connect`), `--headed` launches a second, empty
    # browser instead; that window is already headed, so those commands pass without it.
    if has(cmd, r"\bagent-browser\b.*\bopen\b") and "--headed" not in cmd and not has(cmd, r"--(cdp|auto-connect)\b"):
        return "deny", ("Browser tests run headed: add `--headed` to `agent-browser ... open`. In the user's own Chrome "
                        "use `agent-browser --cdp <port|ws-url> open ...` instead (`--headed` opens a separate browser).")


def own_browser_snapshot(cmd):
    # 2026-12-05: a snapshot of Clerk's "key created" dialog printed a production secret key into the chat. In the
    # user's own signed-in browser (`--cdp`, `--auto-connect`, the session `mine`), every snapshot goes through mask.py.
    if has(cmd, r"--(cdp|auto-connect)\b|--session[=\s]+mine\b"):
        snaps = len(re.findall(r"(?:\bagent-browser\b[^|;&\n]*|\$\{?A\}?\s+)\bsnapshot\b", cmd))
        if snaps > len(re.findall(r"mask\.py", cmd)):
            return "deny", ("In the user's own browser a snapshot can show secrets: pipe it through "
                            "`python3 ~/sllaw/.claude/hooks/mask.py` first (every snapshot in the command).")


DOWNLOADS = [
    r"\b(pip|pip3|uv\s+pip)\s+install\b",
    r"\buv\s+add\b",
    # any install but `--offline` (2026-12-01: a plain `pnpm install --prefer-offline` after a new package.json fetched 7)
    r"\b(pnpm|npm|yarn)\s+(add|install|i)\b(?!.*--offline\b)",
    r"\bhuggingface-cli\s+download\b",
    r"\bhf\s+download\b",
    r"\bsnapshot_download\b",
    r"\bwget\s",
    r"\bcurl\b[^|;&]*\s-(o|O|-output|-remote-name)\b",
    r"\bgit\s+lfs\s+pull\b",
]


def downloads(cmd):
    # 2026-10-09 (no model or package download without a yes). The ban on downloads to the laptop ended 2026-12-05.
    for p in DOWNLOADS:
        if has(cmd, p):
            return "ask", ("This downloads or installs something. Rule: no downloads without the user's yes; say what, "
                           "how big and how long.")


def production_writes(cmd):
    # Writes to shared production systems (kb, Zilliz, R2) need the user's go-ahead (PIPELINE_V2 deploy checklist).
    if has(cmd, r"\betl\.v2\.run\b") and "--apply" in cmd:
        return "ask", "`--apply` writes production (kb in Neon, Zilliz or R2). Needs the user's go-ahead."
    if has(cmd, r"\betl\.(publish|embed)\b") or has(cmd, r"\betl/(publish|embed)\.py\b"):
        return "ask", "v1 publish/embed writes shared systems and is retired since 2026-11-08 (v2 does it)."


def no_worktree(cmd):
    # user, 2026-11-11: brief branches are checked out in ~/sllaw itself, never a separate worktree.
    if has(cmd, r"\bgit\s+(-C\s+\S+\s+)?worktree\s+add\b"):
        return "deny", "No worktrees: `git checkout -b app/<slug> origin/main` here in ~/sllaw (CLAUDE.md, Branches)."


def stash_pop(cmd):
    # 2026-12-01: a bare `git stash pop` after a skipped `git stash` popped another session's stash (it shares this
    # checkout) onto a brief's branch. Name the stash you made, or use `git rebase --autostash`.
    if has(cmd, r"\bgit\s+stash\s+(pop|apply)\b(?!\s+(stash@\{\d+\}|\d+))"):
        return "deny", ("Name the stash: `git stash pop stash@{N}` after `git stash list` (other sessions stash in this "
                        "checkout too), or use `git rebase -i --autosquash --autostash` instead of stashing by hand.")


def force_push(cmd):
    if has(cmd, r"\bgit\s+push\b") and (has(cmd, r"\s(-f|--force)(\s|$)") or "--force-with-lease" in cmd):
        return "ask", "Force push rewrites shared history. Needs the user's yes."


def commit_checks(cmd, cwd):
    # A commit is "done" only when the checks pass: app (biome on staged files, typecheck, unit tests), etl (tests).
    if not has(cmd, r"\bgit\b(\s+-C\s+\S+)?\s+commit\b"):
        return None
    m = re.search(r"\bgit\s+-C\s+(\S+)", cmd)
    where = os.path.join(cwd, m.group(1)) if m else cwd
    git = ["git", "-C", where]
    try:
        top = subprocess.run(git + ["rev-parse", "--show-toplevel"], capture_output=True, text=True,
                             check=True).stdout.strip()
    except (subprocess.CalledProcessError, FileNotFoundError):
        return None
    files = subprocess.run(git + ["diff", "--cached", "--name-only"], capture_output=True, text=True).stdout.split()
    if has(cmd, r"\s(-a|--all|-am)\b"):
        files += subprocess.run(git + ["diff", "--name-only"], capture_output=True, text=True).stdout.split()
    fails = []

    def run(name, argv, cwd_):
        r = subprocess.run(argv, cwd=cwd_, capture_output=True, text=True, timeout=280)
        if r.returncode != 0:
            out = (r.stdout + r.stderr).strip().splitlines()
            fails.append(f"{name} failed:\n" + "\n".join(out[-25:]))

    app = os.path.join(top, "app")
    if any(f.startswith("app/") for f in files) and os.path.isdir(os.path.join(app, "node_modules")):
        run("biome (staged)", ["pnpm", "exec", "biome", "check", "--staged", "--no-errors-on-unmatched",
                               "--diagnostic-level=error"], app)
        run("typecheck", ["pnpm", "-s", "typecheck"], app)
        run("unit tests", ["pnpm", "-s", "test"], app)
    py = os.path.join(top, ".venv", "bin", "python3")
    if any(f.startswith("etl/") and f.endswith(".py") for f in files) and os.path.exists(py):
        for t in ["etl.test_structure", "etl.test_refs", "etl.test_mentions", "etl.v2.test_v2"]:
            run(t, [py, "-m", t], top)
    if fails:
        return "deny", "Checks failed, so this is not done yet. Fix, then commit again.\n\n" + "\n\n".join(fails)


VALIDATORS = ("semantic", "security")


def git_out(where, *args):
    r = subprocess.run(["git", "-C", where, *args], capture_output=True, text=True)
    return r.stdout.strip() if r.returncode == 0 else None


def needed(where, sha):
    # 2026-11-30 (user, public-law): a brief may go out on the security report alone ("semantic": false, set on a
    # permission prompt: the builder's own walks already covered what the semantic validator would re-walk). Read from
    # the briefs in that commit's tree, so the commit carries the user's choice; only a brief this work changed (since its
    # merge-base with origin/main) counts, so another brief's choice never lets this work out (security H1).
    base = git_out(where, "merge-base", "origin/main", sha) or sha
    names = (git_out(where, "diff", "--name-only", base, sha, "--", "docs/features/") or "").split()
    for name in names:
        if name.endswith(".json"):
            try:
                b = json.loads(git_out(where, "show", f"{sha}:{name}") or "")
            except ValueError:
                continue
            if isinstance(b, dict) and b.get("status") == "agreed" and b.get("semantic") is False:
                return ("security",)
    return VALIDATORS


def passed(common, sha, where=None):
    for v in needed(where, sha) if where else VALIDATORS:
        try:
            with open(os.path.join(common, "validation", sha, v + ".md")) as f:
                if f.readline().strip() != "VERDICT: PASS":
                    return False
        except OSError:
            return False
    return True


def validated_code(where, rev):
    """True when some commit that passed its validators has the same code (docs and .md aside) as `rev`; None if `rev`
    can't be resolved."""
    common = git_out(where, "rev-parse", "--path-format=absolute", "--git-common-dir")
    head = git_out(where, "rev-parse", "--verify", "--quiet", rev + "^{commit}")
    if not common or not head:
        return None
    vdir = os.path.join(common, "validation")
    for sha in os.listdir(vdir) if os.path.isdir(vdir) else []:
        if passed(common, sha, where) and subprocess.run(
                ["git", "-C", where, "diff", "--quiet", sha, head, "--", *CODE_PATHS], capture_output=True).returncode == 0:
            return True
    return False


CODE_PATHS = (":/", ":(top,exclude)docs", ":(exclude)*.md")


def promote_gate(where):
    ok = validated_code(where, "origin/main")
    if ok is None:
        return "deny", "Could not resolve origin/main to check its validation. Fetch it first."
    if not ok:
        return "deny", ("Not validated, so promoting staging to production is refused: no commit that passed both "
                        "validators has the code of origin/main. Run /validate on it, then promote.")


# 2026-12-05 (cloudflare-move d8): nothing guarded wrangler, which deploys hulft.app, its secrets and routes, and the
# library. Anything that changes a Worker asks unless it names staging; a production deploy by hand also needs the code
# to be validated and committed. Releases go through the release workflow (it runs in CI, outside this guard).
CF_DEPLOY = (r"\bwrangler(@\S+)?\b.*?\s(deploy|publish|versions\s+(upload|deploy))(?![\w:-])"
             r"|\bopennextjs-cloudflare\b.*?\s(deploy|upload)(?![\w:-])")
# options that point a "staging" command at something else (another Worker, address, config or setting)
CF_ELSEWHERE = r"\bwrangler\b.*\s(--name|--routes?|--domains?|--config|-c|--var)(?![\w-])"
CF_OTHER = r"\bwrangler(@\S+)?\b.*?\s(rollback|delete|secret\s+(put|bulk|delete)|versions\s+secret|triggers\s+deploy|preview)(?![\w:-])"


def cloudflare_gate(cmd, cwd):
    flat = cmd.replace("\\\n", " ")
    if not has(flat, r"\b(ba)?sh\s+-\w*c\b"):  # words inside quotes (a commit message, a grep) are not commands
        flat = re.sub(r"'[^']*'|\"[^\"$`]*\"", " Q ", flat)
    result = None
    for part in re.split(r"&&|\|\||[;\n|&]", flat):
        deploy = has(part, CF_DEPLOY)
        if not (deploy or has(part, CF_OTHER)) or "--dry-run" in part:
            continue
        envs = re.findall(r"(?:--env[=\s]+|(?<![\w-])-e[=\s]+)(\S+)", part)
        if envs and all(e == "staging" for e in envs) and not has(part, CF_ELSEWHERE):
            continue
        if deploy:
            dirty = subprocess.run(["git", "-C", cwd, "diff", "--quiet", "HEAD", "--", *CODE_PATHS],
                                   capture_output=True).returncode
            if dirty or not validated_code(cwd, "HEAD"):
                return "deny", ("A production deploy by hand is refused: HEAD's code must be committed and have passed "
                                "its validators (/validate). For staging name it: `--env staging`.")
        result = "ask", ("This changes a production Cloudflare Worker (deploy, secrets, routes or rollback). Needs the "
                         "user's yes. For staging name it: `--env staging`.")
    return result


def release_gate(cmd, cwd):
    # 2026-11-10 (user): nothing goes out (PR, merge, push to main, production deploy) until the semantic and security
    # validators both passed on that exact commit. Reports: <git-common-dir>/validation/<sha>/<validator>.md (/validate).
    m = re.search(r"\bgit\s+-C\s+(\S+)", cmd)
    where = os.path.join(cwd, m.group(1)) if m else cwd
    rev = "HEAD"
    if has(cmd, r"\bgh\s+pr\s+create\b"):
        what = "opening a PR"
    elif has(cmd, r"\bgh\s+pr\s+merge\b"):
        what = "merging a PR"
        m = re.search(r"--match-head-commit[\s=](\S+)", cmd)
        if not m:
            return "deny", "Merge with `--match-head-commit <full sha>`, so the commit merged is the one validated."
        rev = m.group(1)
    elif has(cmd, r"\bgit\b.*\bpush\b.*\s(\S+:)?(refs/heads/)?main(\s|$)"):
        what = "pushing to main"
        m = re.search(r"\s(\S+):(refs/heads/)?main(\s|$)", cmd)
        if m and m.group(1) not in ("+", ""):
            rev = m.group(1).lstrip("+")
    elif has(cmd, r"\bgit\b.*\bpush\b.*\s(\S+:)?(refs/heads/)?production(\s|$)"):
        what = "pushing to the production branch (it deploys hulft.app)"
        m = re.search(r"\s(\S+):(refs/heads/)?production(\s|$)", cmd)
        if m and m.group(1) not in ("+", ""):
            rev = m.group(1).lstrip("+")
    elif has(cmd, r"\bvercel\b.*(--prod\b|--(target|environment)[=\s]+production\b)"):
        what = "a production deploy"
    elif has(cmd, r"\bvercel\b.*\bpromote\b"):
        # 2026-11-29 (user): main deploys staging.hulft.app; hulft.app changes only when the latest staging build (the
        # head of origin/main) is promoted by hand. A rebase merge gives new commit ids, so the check is by content: some
        # commit that passed both validators has the same code (docs and .md aside) as origin/main. The command names a
        # deployment, not a commit, so it also asks: the user confirms it is the latest staging build (security H1).
        return promote_gate(where) or ("ask", "Promoting to hulft.app (production). Is this the latest staging build "
                                       "of main? The guard checked origin/main's code was validated, not the URL.")
    elif has(cmd, GH_RUNS_WORKFLOW):
        # 2026-11-29 (user, ci-release #90): production releases go through the release workflow; the gate is the
        # user's approval in GitHub's `production` environment. The agent's gh holds the user's token, which can also
        # approve, so starting any workflow (by name or id), re-running one, or answering an approval asks (security H1).
        return "ask", ("This starts, re-runs or approves a GitHub workflow (the release migrates hulft-prod and promotes "
                       "to hulft.app). Needs the user's yes.")
    elif has(cmd, GH_SETTINGS_WRITES) or has(cmd, GH_API_SETTINGS) and has(cmd, GH_API_WRITE):
        return "ask", ("This changes GitHub's release environments, secrets, variables, Actions permissions or branch "
                       "protection. Needs the user's yes.")
    elif has(cmd, r"\bvercel\b.*\b(rollback|alias|redeploy)\b"):
        return "ask", "This changes what hulft.app serves (rollback, alias or redeploy). Needs the user's yes."
    elif has(cmd, VERCEL_SHELL_WRITES):
        return "ask", "This changes Vercel settings, variables, domains or DNS. Needs the user's yes."
    else:
        return None
    sha = git_out(where, "rev-parse", "--verify", "--quiet", rev + "^{commit}")
    common = git_out(where, "rev-parse", "--path-format=absolute", "--git-common-dir")
    if not sha or not common:
        return "deny", f"Could not resolve {rev} in {where} to check its validation. Fetch it first."
    base = git_out(where, "merge-base", "origin/main", sha) or sha
    files = (git_out(where, "diff", "--name-only", base, sha) or "").split()
    if not files or all(f.endswith(".md") or f.startswith("docs/") for f in files):
        return None  # nothing new, or only docs and briefs: no feature to validate
    missing = []
    for v in needed(where, sha):
        path = os.path.join(common, "validation", sha, v + ".md")
        try:
            with open(path) as f:
                first = f.readline().strip()
        except OSError:
            missing.append(f"{v}: no report")
            continue
        if first != "VERDICT: PASS":
            missing.append(f"{v}: {first or 'empty report'}")
    if missing:
        return "deny", (f"Not validated, so {what} is refused for {sha[:12]}: " + "; ".join(missing) +
                        ". Run /validate (both validators on this commit), fix what fails, then try again.")


# ---- Agent databases ---------------------------------------------------------------------------------------------
# 2026-11-10 (user): the app's database is also production, so each brief gets its own Neon branch of sllaw-app
# (`agent/<slug>`), its worktree's .env.local points at it, and it is deleted at merge or drop. A production migration
# needs the user's yes on the prompt, just before the merge.

AGENT_DB = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "agent-db.json")
RUNS_APP = r"\bpnpm\b.*\b(dev|start|eval-chat|eval-agent|eval|check-accounts|check-cases|check-files|tool)\b|\bnext\s+(dev|start)\b"
MIGRATES = r"\bdrizzle-kit\s+(push|migrate)\b|@sllaw/db\s+migrate\b|\bpnpm\b.*\bmigrate\b"


def agent_db():
    try:
        with open(AGENT_DB) as f:
            return json.load(f)
    except (OSError, ValueError):
        return None


def db_url_of(top):
    try:
        with open(os.path.join(top, "app", "apps", "web", ".env.local")) as f:
            for line in f:
                if line.startswith("DATABASE_URL="):
                    return line.split("=", 1)[1].strip().strip('"')
    except OSError:
        pass
    return ""


def no_db_branch(top, branch):
    # 2026-11-15 (user): a brief can go without its own database ("neon_branch": false, the user's choice, e.g. a
    # UI-only change); its branch may then run the app on the main database. Migrations still ask.
    feats = os.path.join(top, "docs", "features")
    for name in os.listdir(feats) if os.path.isdir(feats) else []:
        try:
            with open(os.path.join(feats, name)) as f:
                b = json.load(f)
        except (OSError, ValueError):
            continue
        # only an agreed brief: setting the flag asks the user (brief_edit), and the sign-off prompt shows it
        if b.get("branch") == branch and b.get("neon_branch") is False and b.get("status") == "agreed":
            return True
    return False


def app_db(cmd, cwd):
    # 2026-11-29 (prod-infra, security M1): production's file index shares the Zilliz cluster and token with staging;
    # a local command that points at it asks.
    if has(cmd, r"\bZILLIZ_FILES_COLLECTION=['\"]?files_prod\b"):
        return "ask", "That command uses files_prod, production's file index (lawyers' file text). Needs the user's yes."
    runs, migrates = has(cmd, RUNS_APP), has(cmd, MIGRATES)
    cfg0 = agent_db() or {}
    # security M3: any other command that names production's database endpoint (psql, node -e, ...) asks
    if cfg0.get("prod_endpoint") and cfg0["prod_endpoint"] in cmd and not (runs or migrates):
        return "ask", f"That command reaches {cfg0['prod_project']}, production (real lawyers' data). Needs the user's yes."
    if not (runs or migrates):
        return None
    cfg = agent_db()
    if not cfg:
        return None
    m = re.match(r"\s*cd\s+(\S+)\s*&&", cmd) or re.search(r"\b(?:-C|--dir)\s+(\S+)", cmd)
    where = os.path.join(cwd, os.path.expanduser(m.group(1))) if m else cwd
    top = git_out(where, "rev-parse", "--show-toplevel") if os.path.isdir(where) else None
    if not top:
        return None
    inline = re.search(r"\bDATABASE_URL=(\S+)", cmd)
    url = inline.group(1) if inline else db_url_of(top)
    # 2026-11-29 (prod-infra): production is its own project, hulft-prod. Nothing local runs against it; a migration
    # there asks, as the last step before a release that needs it.
    if cfg.get("prod_endpoint") and cfg["prod_endpoint"] in url:
        if migrates:
            return "ask", f"PRODUCTION migration on {cfg['prod_project']} (real lawyers' data). Yes only at release."
        return "deny", (f"That URL is {cfg['prod_project']}, production. Run the app and evals on staging "
                        f"({cfg['neon_project']}) or a brief's `{cfg['branch_prefix']}<slug>` branch.")
    prod = cfg["main_endpoint"] in url
    branch = git_out(top, "branch", "--show-current") or ""
    if prod and branch != "main" and not (runs and not migrates and no_db_branch(top, branch)):
        return "deny", (f"This worktree ({branch or 'detached'}) points at the production database "
                        f"({cfg['neon_project']} main). Agents test on their brief's Neon branch: create "
                        f"`{cfg['branch_prefix']}<slug>` from main and put its URL in app/apps/web/.env.local (/scope).")
    if prod and migrates:
        return "ask", ("PRODUCTION migration on the app database (dev and production are one database): it is live at "
                       "once. Yes only right before merging the feature that needs it.")
    return None


VERCEL_READS = r"__(get_|list_|search_|filter_|aggregate_|count_|web_fetch_vercel_url$|open_deployments$)"
# GitHub Actions (ci-release #90, security H1 M1): what starts or approves a workflow, and what changes its settings.
# `\bgh\b.*` and not `gh\s+`: global flags (-R o/r, --repo) may come before the subcommand (round 2). Any GraphQL
# mutation, or a query read from a file the guard can't see, asks: approveDeployments is one (round 2).
GH_RUNS_WORKFLOW = (r"\bgh\b.*\b(workflow\s+(run|enable)|run\s+rerun)\b"
                    r"|\bgh\b.*\bapi\b.*(/dispatches|/pending_deployments|/rerun|/approve)\b"
                    r"|\bgh\b.*\bapi\b.*\bgraphql\b.*(\bmutation\b|=@|--input\b)")
GH_SETTINGS_WRITES = r"\bgh\b.*\b((secret|variable)\s+(set|delete|remove)|ruleset\s+(create|edit|delete))\b"
GH_API_SETTINGS = (r"\bgh\b.*\bapi\b.*(/environments\b|/actions/(secrets|variables|permissions)\b|/branches/[^/\s]+/"
                   r"protection\b|/rulesets\b|/collaborators\b|/hooks\b|/keys\b)")
GH_API_WRITE = r"(?i)(\s(-X|--method)[=\s]*['\"]?(?!GET\b)[A-Z]+|\s(-f|-F)\S*|\s(--field|--raw-field|--input)\b)"

VERCEL_SHELL_WRITES = (r"\bvercel\b.*\b(env\s+(add|rm|remove|update)|(domains|dns|certs)\s+(add|rm|remove|buy|move|"
                       r"transfer-in|issue)|project\s+(add|rm|remove)|git\s+(connect|disconnect)|teams\s+\w+)\b"
                       r"|\bvercel\b.*\bapi\b.*(-X|--method)\s*(POST|PATCH|PUT|DELETE)\b")


def vercel_ops(tool, inp):
    # 2026-11-29 (prod-infra, security H1): any Vercel tool that is not a read can change what hulft.app serves, its
    # settings, DNS or secrets; it asks, as the shell's promote, rollback and alias do.
    if tool.startswith("mcp__claude_ai_Vercel__") and not re.search(VERCEL_READS, tool):
        return "ask", "This Vercel tool changes the project, its domains, DNS, routes or secrets. Needs the user's yes."
    return None


NEON_READS = r"__(get_|list_|describe_|search|fetch|count_|explain_|compare_|inspect_|query_)"


def neon_branch_ops(tool, inp):
    cfg = agent_db() or {}
    bid = inp.get("branch_id", "")
    if tool.endswith("__delete_project"):
        return "deny", "Projects are never deleted by an agent."
    # 2026-11-29 (prod-infra, security M2): production's project gets the same care as sllaw-app main, for every tool.
    if cfg.get("prod_project_id") and inp.get("project_id") == cfg["prod_project_id"] and tool.startswith("mcp__claude_ai_Neon__"):
        if tool.endswith(("__delete_branch", "__reset_from_parent", "__restore_snapshot", "__finalize_branch_restore")):
            return "deny", f"That would destroy or overwrite {cfg['prod_project']} (production) data."
        if tool.endswith("__get_connection_string"):  # security M3: it prints production's password
            return "ask", f"That prints {cfg['prod_project']}'s (production) password into the session. Needs a yes."
        if not re.search(NEON_READS, tool) and "run_sql" not in tool:
            return "ask", f"A write on {cfg['prod_project']}, production (real lawyers' data). Needs the user's yes."
    if tool.endswith(("__delete_branch", "__reset_from_parent")) and bid and bid == cfg.get("main_branch_id"):
        return "deny", "That is the app's main (production) branch."
    return None  # agent branches are deleted at merge or drop (user, 2026-11-10); Neon refuses the default branch


# ---- Agent rules ------------------------------------------------------------------------------------------------

def agent_model(tool, inp):
    """A subagent runs on the cheapest model that can do its job (user, 2026-11-11): every spawn names one, unless
    its definition in .claude/agents/ already sets it. A fork inherits this session's model by design."""
    if tool != "Agent" or inp.get("model"):
        return None
    kind = inp.get("subagent_type") or "general-purpose"
    if kind == "fork":
        return None
    path = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "agents", f"{kind}.md")
    try:
        head = open(path).read().split("---")[1]
        if re.search(r"^model:\s*\S", head, re.M):
            return None
    except (OSError, IndexError):
        pass
    return "deny", ("Name the cheapest model that can do this job (haiku for search, reading, summaries; sonnet for "
                    "ordinary code; opus only for hard judgement) in `model`, and say why in one line.")


# ---- MCP rules --------------------------------------------------------------------------------------------------

def neon_sql(tool, inp):
    # 2026-10-10: Neon's egress quota was hit by bulk reads; 2026-10-16: tests don't go to the app's Neon.
    if tool.startswith("mcp__claude_ai_Neon__run_sql"):
        bid = inp.get("branch_id")
        if bid and bid != (agent_db() or {}).get("main_branch_id") and inp.get("project_id") == (agent_db() or {}).get("project_id"):
            return None  # an agent's own branch of the app database
        return "ask", ("SQL on Neon. Rules: small rows only, never bulk doc/chunk text (egress quota); joins stay in "
                       "the database; ETL inspection reads the ETL state DB, never the app's database.")


BRIEF_PATH = r"docs/features/[^/\s'\"]+\.json"
Q = r"['\"]"


def brief_targets(cmd):
    """Does the command write to a brief? The brief must be the target of the write, not merely mentioned (a doc may
    quote a brief's path)."""
    direct = [
        r"open\(\s*" + Q + r"[^'\"]*" + BRIEF_PATH + Q + r"[^)]*" + Q + r"[wa]\+?" + Q,  # open('docs/features/x.json', 'w')
        r"\bsed\s+(-\S+\s+)*-i\b[^|;&]*" + BRIEF_PATH,
        r"\btee\b[^|;&]*" + BRIEF_PATH,
        r">>?\s*" + Q + r"?\S*" + BRIEF_PATH,
        r"\b(rm|mv|truncate)\b[^|;&]*" + BRIEF_PATH,
        r"Path\(\s*" + Q + r"[^'\"]*" + BRIEF_PATH + Q + r"\s*\)\.write_text",
    ]
    if any(has(cmd, p) for p in direct):
        return True
    # p = 'docs/features/x.json' ... open(p, 'w')
    for var in re.findall(r"\b(\w+)\s*=\s*" + Q + r"[^'\"]*" + BRIEF_PATH + Q, cmd):
        if has(cmd, r"open\(\s*" + re.escape(var) + r"\s*,\s*" + Q + r"[wa]\+?" + Q):
            return True
    return False


def brief_shell(cmd):
    # 2026-11-10 (agent's own slip): a brief set to "agreed" by a python one-liner skipped the user's sign-off,
    # because the brief rules watch only Edit/Write. Reading a brief in the shell is fine; changing it is not.
    # Refined the same day: a docs edit that only quoted a brief's path was refused; now only a write to one is.
    if brief_targets(cmd):
        return "deny", ("Change a brief (docs/features/*.json) with Edit or Write, not the shell, so the guard can ask "
                        "the user for sign-off and keep an agreed scope frozen.")


BASH_RULES = [merge_rebase, no_worktree, stash_pop, headed_browser, own_browser_snapshot, downloads, production_writes, force_push, brief_shell]


# ---- Scope rules (file edits) -----------------------------------------------------------------------------------
# 2026-11-10 (user): scope together first, then build. A brief (docs/features/<slug>.json) starts in "scoping"; the
# user's yes on the permission prompt moves it to "agreed"; after that its scope is frozen, and code under app/ or
# etl/ can only be edited on a branch whose brief is agreed. 2026-11-14 (user: "I can't agree to scope till I see the
# result"): a scoping brief with "preview": true (turning it on asks the user) also opens its branch for a preview.

BRIEF = re.compile(r"(^|/)docs/features/[^/]+\.json$")
FROZEN = ("goal", "for_whom", "done_check", "scenarios", "out_of_scope")
STATUSES = ("scoping", "agreed", "merged", "dropped")


def toplevel(path):
    d = os.path.dirname(os.path.abspath(path))
    while d and not os.path.isdir(d):
        d = os.path.dirname(d)
    return git_out(d, "rev-parse", "--show-toplevel") if d else None


def edited_text(tool, inp, old):
    if tool == "Write":
        return inp.get("content", "")
    if old is None:
        return None
    a, b = inp.get("old_string", ""), inp.get("new_string", "")
    return old.replace(a, b) if inp.get("replace_all") else old.replace(a, b, 1)


def brief_edit(tool, inp):
    path = inp.get("file_path", "")
    if tool not in ("Write", "Edit") or not BRIEF.search(path):
        return None
    try:
        with open(path) as f:
            old_text = f.read()
        old = json.loads(old_text)
    except (OSError, ValueError):
        old_text, old = None, None
    try:
        new = json.loads(edited_text(tool, inp, old_text) or "")
    except ValueError:
        return "deny", "A brief must stay valid JSON (docs/features/README.md has the shape)."
    status = new.get("status")
    if status not in STATUSES:
        return "deny", f"Brief status must be one of {', '.join(STATUSES)}."
    if old is None:
        if status != "scoping":
            return "deny", "A new brief starts in status \"scoping\"; the user agrees it on the permission prompt."
        old = {"status": "scoping"}
    was = old.get("status")
    if was != "scoping" and any(old.get(k) != new.get(k) for k in FROZEN):
        return "deny", ("This scope was agreed with the user and is frozen (goal, for_whom, done_check, scenarios, "
                        "out_of_scope). To change it, ask the user, then set status back to \"scoping\" first.")
    if new.get("neon_branch") is False and old.get("neon_branch") is not False:
        return "ask", (f"\"{new.get('title')}\" without its own database: its branch would run the app on the main "
                       "(production) database (migrations stay refused). Allow?")
    if new.get("semantic") is False and old.get("semantic") is not False:
        return "ask", (f"\"{new.get('title')}\" goes out on the security validator alone (no semantic validation). "
                       "Allow?")
    if new.get("preview") and not old.get("preview"):
        return "ask", f"Build a preview of \"{new.get('title')}\" for the user to see before agreeing its scope?"
    if was == "scoping" and status == "agreed":
        checks = "; ".join(str(c.get("check", c)) for c in new.get("done_check", []))
        db = " Runs on the MAIN database (no branch of its own)." if new.get("neon_branch") is False else ""
        return "ask", f"USER SIGN-OFF: agree the scope of \"{new.get('title')}\"?{db} Done when: {checks}"
    if was != "scoping" and status == "scoping":
        return "ask", f"Reopen the agreed scope of \"{new.get('title')}\" for changes? (needs the user's yes)"
    return None


def scope_gate(tool, inp):
    path = inp.get("file_path") or inp.get("notebook_path") or ""
    if tool not in ("Write", "Edit", "NotebookEdit") or not path or path.endswith(".md"):
        return None
    top = toplevel(path)
    if not top:
        return None
    rel = os.path.relpath(os.path.abspath(path), top)
    if not (rel.startswith("app/") or rel.startswith("etl/")):
        return None
    branch = git_out(top, "branch", "--show-current") or "(detached)"
    feats = os.path.join(top, "docs", "features")
    for name in sorted(os.listdir(feats)) if os.path.isdir(feats) else []:
        if name.endswith(".json"):
            try:
                with open(os.path.join(feats, name)) as f:
                    b = json.load(f)
            except (OSError, ValueError):
                continue
            if b.get("branch") == branch and (b.get("status") == "agreed" or
                                              (b.get("status") == "scoping" and b.get("preview"))):
                return None
    return "deny", (f"No agreed scope for branch {branch}, so code under app/ or etl/ can't be edited yet. Scope it "
                    "with the user first (/scope), then build on the brief's branch (/build).")


def decide(event):
    tool = event.get("tool_name", "")
    inp = event.get("tool_input", {}) or {}
    if tool in ("Write", "Edit", "NotebookEdit"):
        return brief_edit(tool, inp) or scope_gate(tool, inp)
    if tool == "Bash":
        cmd = inp.get("command", "")
        for rule in BASH_RULES:
            r = rule(cmd)
            if r:
                return r
        cwd = event.get("cwd") or os.getcwd()
        cloud = cloudflare_gate(cmd, cwd)
        if cloud and cloud[0] == "deny":
            return cloud
        return app_db(cmd, cwd) or commit_checks(cmd, cwd) or release_gate(cmd, cwd) or cloud
    if tool == "Agent":
        return agent_model(tool, inp)
    return vercel_ops(tool, inp) or neon_branch_ops(tool, inp) or neon_sql(tool, inp)


def main():
    event = json.load(sys.stdin)
    r = decide(event)
    if r:
        decision, reason = r
        print(json.dumps({"hookSpecificOutput": {"hookEventName": "PreToolUse", "permissionDecision": decision,
                                                 "permissionDecisionReason": reason}}))


if __name__ == "__main__":
    main()
