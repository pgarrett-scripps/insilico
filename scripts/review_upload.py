"""Carry one finished review bundle to a pull request, and nothing else with it.

`scripts/local_review.py upload` is the command. This module is the part of it
that talks to git, npm and gh. It works in a temporary worktree cut from a fresh
`origin/main`, so the checkout the command is run from keeps its branch, its
index and every uncommitted file exactly as they were.

It never merges. Merging the pull request is what publishes the review, and that
stays with the editor.
"""

from __future__ import annotations

import contextlib
import hashlib
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
from collections.abc import Iterator, Sequence
from pathlib import Path
from typing import NamedTuple

sys.path.insert(0, str(Path(__file__).resolve().parent))

from check_review_manifests import verify  # noqa: E402
from review_commands import CommandError  # noqa: E402

BASE = "main"
TRACKING = f"refs/remotes/origin/{BASE}"
ROUTE = re.compile(r"docs/reviews/(\d{4})/([a-z0-9][a-z0-9-]*)/v(\d+)/r(\d+)")

# The packages are installed in the worktree from the lock on main rather than
# borrowed from the caller, because a build writes its cache into their folder.
INSTALL = ("npm", "ci", "--no-audit", "--no-fund")

# Everything CI's Pipeline and Site jobs run, in their order, and a check holds
# the two lists together. CI's runtime job is not here: it installs the locked
# engine and tests that environment, which no bundle can change.
CHECKS = (
    ("python", "scripts/smoke_test.py"),
    ("python", "scripts/check_review_manifests.py"),
    ("npm", "run", "check"),
    ("npm", "run", "check:schema"),
    ("npm", "run", "check:local"),
    ("npm", "run", "check:markdown"),
    ("npm", "run", "check:attempts"),
    ("npm", "run", "build"),
    ("npm", "run", "check:pages"),
    ("npm", "run", "check:punctuation"),
    ("npm", "run", "check:rendered"),
    ("npm", "run", "check:review-pages"),
)

NOTHING_PUSHED = "Nothing was pushed."


class Request(NamedTuple):
    """One bundle and the words its commit and pull request carry."""

    bundle: Path
    route: str
    title: str
    body: str


class Account(NamedTuple):
    """The GitHub account gh is signed in to, which is who the commit is by."""

    login: str
    name: str
    email: str

    def variables(self) -> dict[str, str]:
        """What git reads an identity from before any configuration of its own."""
        return {
            f"GIT_{role}_{field}": value
            for role in ("AUTHOR", "COMMITTER")
            for field, value in (("NAME", self.name), ("EMAIL", self.email))
        }


def environment() -> dict[str, str]:
    """The caller's environment, without what would aim git at the caller's index.

    Git exports `GIT_DIR` and `GIT_INDEX_FILE` to anything it starts, so a
    command run from a hook or an alias would otherwise stage into the very
    checkout this module promises to leave alone.
    """
    env = {
        key: value
        for key, value in os.environ.items()
        if key not in {"GIT_DIR", "GIT_WORK_TREE", "GIT_INDEX_FILE", "GIT_PREFIX",
                       "GIT_COMMON_DIR", "GIT_OBJECT_DIRECTORY"}
    }
    # A question nobody can see is a hang. Both programs fail instead.
    env.update(GIT_TERMINAL_PROMPT="0", GH_PROMPT_DISABLED="1")
    return env


def attempt(
    command: Sequence[str], cwd: Path, **variables: str
) -> subprocess.CompletedProcess:
    """Run one command and hand back whatever happened."""
    try:
        return subprocess.run(
            list(command), cwd=cwd, env=environment() | variables, capture_output=True,
            text=True, encoding="utf-8", errors="replace", check=False,
        )
    except FileNotFoundError as error:
        raise CommandError(
            f"{command[0]} is not on PATH. Install it and run upload again."
        ) from error


def said(result: subprocess.CompletedProcess, lines: int = 3) -> str:
    """The end of what a failed command printed, on one line."""
    text = (result.stderr or "").strip() or (result.stdout or "").strip()
    return " ".join(" ".join(text.splitlines()[-lines:]).split()) or "it printed nothing"


def git(cwd: Path, *arguments: str, **variables: str) -> str:
    result = attempt(("git", *arguments), cwd, **variables)
    if result.returncode:
        raise CommandError(f"git {arguments[0]} failed: {said(result)}")
    return result.stdout.strip()


def github_repository(repo: Path) -> str:
    """`owner/name` for origin, read from the address as it was configured."""
    addresses = [
        attempt(("git", "config", "--get", "remote.origin.url"), repo).stdout.strip(),
        attempt(("git", "remote", "get-url", "origin"), repo).stdout.strip(),
    ]
    for address in addresses:
        found = re.search(r"github\.com[:/]([\w.-]+/[\w.-]+?)(?:\.git)?/?$", address)
        if found:
            return found[1]
    raise CommandError(
        "origin is not a GitHub repository, so there is nowhere to open a pull "
        "request. Fix: set origin to the In Silico repository on GitHub."
    )


def signed_in(repo: Path) -> Account:
    """The active gh account, with the noreply address GitHub gives it.

    The commit is public, so the address on it never comes from this machine.
    There is no fallback to the local git identity, because that is where a
    personal or work address would come from.
    """
    asked = attempt(("gh", "api", "user"), repo)
    try:
        user = json.loads(asked.stdout) if asked.returncode == 0 else {}
        number, login = user.get("id"), user.get("login")
    except (ValueError, AttributeError):
        user, number, login = {}, None, None
    if (
        type(number) is not int or number <= 0
        or not isinstance(login, str) or not re.fullmatch(r"[A-Za-z0-9_-]+", login)
    ):
        reason = f": {said(asked).rstrip('.')}" if asked.returncode else ""
        raise CommandError(
            "gh did not give the id and login of its active account, and the "
            f"address on the public commit is made from them{reason}. Fix: run "
            "`gh auth login`, or set GH_TOKEN to a token of a user account, then "
            "run upload again."
        )
    name = " ".join(str(user.get("name") or "").split())
    # git refuses a name with nothing but punctuation in it.
    if not any(character.isalnum() for character in name):
        name = login
    return Account(login, name, f"{number}+{login}@users.noreply.github.com")


def access_problem(repo: Path, repository: str, login: str) -> str | None:
    """Why the active gh account cannot push here, with the fix, or None."""
    fix = (
        "Fix: run `gh auth switch` to an account with write access, or set "
        "GH_TOKEN to its token, then run upload again."
    )
    seen = attempt(
        ("gh", "repo", "view", repository, "--json", "viewerPermission"), repo
    )
    account = f"The active gh account {login}"
    if seen.returncode:
        reason = said(seen)
        if re.search(r"could not resolve|not found|404", reason, re.I):
            return f"{account} cannot see {repository}. {fix}"
        return f"gh could not read {repository}: {reason}. {fix}"
    try:
        permission = str(json.loads(seen.stdout).get("viewerPermission") or "")
    except (ValueError, AttributeError):
        permission = ""
    if permission not in {"ADMIN", "MAINTAIN", "WRITE"}:
        return (
            f"{account} can see {repository} but cannot push to it "
            f"(permission: {permission.lower() or 'none'}). {fix}"
        )
    return None


def fetch_main(repo: Path) -> str:
    """Bring origin's main up to date and return the commit it is at."""
    git(repo, "fetch", "--no-tags", "--no-write-fetch-head", "origin",
        f"+refs/heads/{BASE}:{TRACKING}")
    return git(repo, "rev-parse", TRACKING)


def refuse_published(repo: Path, main: str, route: str) -> None:
    """Refuse a bundle that would land on, or underneath, a published review.

    Published attempts are immutable, so this reads main and not the caller's
    checkout, which may be behind. A review from before attempts were numbered
    sits directly in `v<N>` and counts as the first attempt at that draft.
    """
    draft, _, number = route.rpartition("/r")
    names = git(repo, "-c", "core.quotePath=false", "ls-tree", "-r", "--name-only",
                main, "--", f"{draft}/").splitlines()
    attempts = {1 for name in names if name == f"{draft}/provenance.json"}
    attempts |= {
        int(found[1])
        for name in names
        if (found := re.match(re.escape(draft) + r"/r(\d+)/", name))
    }
    if attempts and int(number) <= max(attempts):
        raise CommandError(
            f"main already holds a review at {draft}, up to attempt "
            f"r{max(attempts)}, and a published review is never changed. Fix: "
            "update this checkout to origin/main, then run prepare with "
            "--replace and publish again."
        )


def branch_name(bundle: Path, route: str) -> str:
    """A branch named after the bundle's own content.

    The same bundle always gets the same branch, which is what lets a second run
    recognise what the first one pushed. A bundle published again with another
    decision has another manifest and so another branch.
    """
    found = ROUTE.fullmatch(route)
    assert found, f"{route} was checked before it got here"
    mark = hashlib.sha256((bundle / "manifest.json").read_bytes()).hexdigest()[:12]
    return f"review/{found[2]}-v{found[3]}-r{found[4]}-{mark}"


def pushed_branches(repo: Path, branch: str) -> dict[str, str]:
    """Every branch on origin that carries this same attempt, with its commit."""
    stem = branch.rpartition("-")[0]
    listed = git(repo, "ls-remote", "--heads", "origin", f"refs/heads/{stem}-*")
    rows = (line.split("\t", 1) for line in listed.splitlines() if "\t" in line)
    return {name.removeprefix("refs/heads/"): commit for commit, name in rows}


def open_request(repo: Path, repository: str, branch: str) -> str:
    """The link of the open pull request from this branch, or nothing."""
    listed = attempt(
        ("gh", "pr", "list", "--repo", repository, "--head", branch,
         "--state", "open", "--json", "url"), repo,
    )
    if listed.returncode:
        raise CommandError(f"gh could not list pull requests: {said(listed)}.")
    try:
        rows = json.loads(listed.stdout or "[]")
        return str(rows[0]["url"]) if rows else ""
    except (ValueError, LookupError, TypeError) as error:
        raise CommandError("gh listed pull requests in a form this cannot read.") from error


@contextlib.contextmanager
def temporary_worktree(repo: Path, commit: str) -> Iterator[Path]:
    """A detached checkout of one commit, gone again however the block ends."""
    parent = Path(tempfile.mkdtemp(prefix="insilico-upload-"))
    tree = parent / "checkout"
    try:
        git(repo, "worktree", "add", "--detach", str(tree), commit)
        yield tree
    finally:
        # Only this worktree is named. `git worktree prune` would also forget
        # any other worktree whose disk happens to be unmounted today.
        removed = attempt(("git", "worktree", "remove", "--force", str(tree)), repo)
        shutil.rmtree(parent, ignore_errors=True)
        listed = attempt(("git", "worktree", "list", "--porcelain"), repo).stdout
        if removed.returncode and str(tree) in listed:
            print(
                f"warning  git still lists the temporary worktree {tree}. "
                f"Remove it with: git worktree remove --force {tree}",
                file=sys.stderr,
            )


def run_checks(tree: Path) -> None:
    """The checks a review has to pass before anybody else sees it."""
    for command in (INSTALL, *CHECKS):
        line = " ".join(command)
        if command[0] == "python":
            command = (sys.executable, *command[1:])
        # Waived the way CI's Pipeline job waives it, so an editor whose Python
        # holds no engine can still upload.
        result = attempt(command, tree, INSILICO_REQUIRE_ENGINE="0")
        if result.returncode:
            output = f"{result.stdout}\n{result.stderr}".strip().splitlines()[-40:]
            print("\n".join(output), file=sys.stderr)
            raise CommandError(f"`{line}` failed on this bundle.")
        print(f"passed   {line}", flush=True)


def bundle_files(bundle: Path) -> dict[str, str]:
    """Every file of a verified bundle with its digest, the manifest included."""
    manifest = (bundle / "manifest.json").read_bytes()
    files = dict(json.loads(manifest)["files"])
    files["manifest.json"] = hashlib.sha256(manifest).hexdigest()
    return files


def place(request: Request, tree: Path) -> dict[str, str]:
    """Copy the bundle into the worktree and check the copy, not the original."""
    destination = tree / request.route
    shutil.copytree(request.bundle, destination)
    problems = verify(destination / "manifest.json")
    if problems:
        raise CommandError(f"The bundle changed while it was copied: {problems[0]}")
    return bundle_files(destination)


def commit_bundle(
    request: Request, tree: Path, files: dict[str, str], account: Account
) -> str:
    """Commit the bundle alone, and read the commit back to prove it."""
    # `-f` because an ignore rule on this machine must not drop a file the
    # manifest names. No line ending conversion, because the manifest hashes
    # the bytes as they are.
    git(tree, "-c", "core.autocrlf=false", "add", "-f", "--", request.route)
    # Unsigned, because a signing key belongs to the local identity and can name
    # its address inside the signature.
    git(tree, "commit", "--no-gpg-sign", "-m", request.title, **account.variables())
    head = git(tree, "rev-parse", "HEAD")
    if addresses(tree, head) != {account.email}:
        raise CommandError(f"The commit does not carry {account.email} as its only address.")
    # A commit hook on this machine can sign the message with a local address.
    if git(tree, "log", "-1", "--no-show-signature", "--format=%B", head) != request.title:
        raise CommandError(
            "A git hook on this machine changed the commit message, which could "
            "put a local address in it. Fix: turn that hook off and run upload again."
        )
    changed = set(changed_paths(tree, "HEAD~1", head))
    if changed != {f"{request.route}/{name}" for name in files}:
        raise CommandError("The commit does not hold exactly the files of this bundle.")
    for name, digest in files.items():
        blob = subprocess.run(
            ["git", "cat-file", "blob", f"{head}:{request.route}/{name}"],
            cwd=tree, env=environment(), capture_output=True, check=False,
        )
        if hashlib.sha256(blob.stdout).hexdigest() != digest:
            raise CommandError(f"git changed the bytes of {name} when it was committed.")
    return head


def addresses(tree: Path, *revisions: str) -> set[str]:
    """Every author and committer address on the last of these commits, as written."""
    span = revisions if len(revisions) > 1 else ("-1", *revisions)
    return set(git(tree, "log", "--no-show-signature", "--format=%ae%n%ce", *span).splitlines())


def changed_paths(tree: Path, before: str, after: str) -> list[str]:
    listed = git(tree, "diff", "--name-only", "--no-renames", "-z", before, after)
    return [name for name in listed.split("\0") if name]


def confirm_pushed(tree: Path, route: str, main: str, head: str, branch: str, there: str) -> None:
    """A branch an earlier run pushed has to hold this bundle and only this."""
    git(tree, "fetch", "--no-tags", "--no-write-fetch-head", "origin",
        f"refs/heads/{branch}")
    base = git(tree, "merge-base", main, there)
    same = git(tree, "rev-parse", f"{there}:{route}") == git(tree, "rev-parse", f"{head}:{route}")
    alone = set(changed_paths(tree, base, there)) == set(changed_paths(tree, main, head))
    if not (same and alone):
        raise CommandError(
            f"{branch} is already on origin and holds something other than this "
            f"bundle. Fix: look at it, then delete it with `git push origin "
            f"--delete {branch}` and run upload again."
        )
    # Another account may have pushed it, so any noreply address will do.
    if not all(
        address.endswith("@users.noreply.github.com")
        for address in addresses(tree, there, f"^{base}")
    ):
        raise CommandError(
            f"{branch} is already on origin with a commit address that is not a "
            f"GitHub noreply one. Fix: delete it with `git push origin --delete "
            f"{branch}` and run upload again."
        )


def push(tree: Path, branch: str, head: str) -> tuple[bool | None, str]:
    """Whether the branch reached origin, None when nobody can say, and why not."""
    # Over https the push signs in through gh, so the account whose access was
    # checked is the account that pushes, whatever git has stored for GitHub.
    # An ssh origin ignores both settings and uses its own key.
    helper = "credential.https://github.com.helper"
    result = attempt(
        ("git", "-c", f"{helper}=", "-c", f"{helper}=!gh auth git-credential",
         "push", "origin", f"{head}:refs/heads/{branch}"), tree,
    )
    if result.returncode == 0:
        return True, ""
    # A push can fail on this side after origin took it, so origin is asked.
    asked = attempt(("git", "ls-remote", "origin", f"refs/heads/{branch}"), tree)
    arrived = asked.stdout.startswith(head) if asked.returncode == 0 else None
    return arrived, f"git push failed: {said(result)}."


def create_request(request: Request, tree: Path, repository: str, branch: str) -> str:
    """Open the pull request and return its link."""
    body = tree.parent / "body.md"
    body.write_text(request.body, encoding="utf-8")
    created = attempt(
        ("gh", "pr", "create", "--repo", repository, "--base", BASE, "--head", branch,
         "--title", request.title, "--body-file", str(body)), tree,
    )
    found = re.search(r"https://\S+/pull/\d+", created.stdout)
    if created.returncode == 0 and found:
        return found[0]
    # The request can exist although gh reported a failure, so look before
    # saying that it does not.
    with contextlib.suppress(CommandError):
        if url := open_request(tree, repository, branch):
            return url
    raise CommandError(f"gh could not open the pull request: {said(created)}.")


def upload(request: Request, repo: Path, *, dry_run: bool = False) -> str:
    """Check one bundle on fresh main, push it alone, and open its pull request.

    Returns the link, or nothing after a dry run. Every failure is a
    `CommandError` that says what reached origin and what did not.
    """
    branch = branch_name(request.bundle, request.route)
    # What a failure from here on has to tell the editor about origin. It is
    # replaced at the moment the answer changes and nowhere else.
    state = NOTHING_PUSHED
    unfinished = (
        f"{branch} is on origin and no pull request was opened. Run the same "
        "command again to finish."
    )
    try:
        repository = github_repository(repo)
        account = signed_in(repo)
        problem = access_problem(repo, repository, account.login)
        if problem and not dry_run:
            raise CommandError(problem)
        if problem:
            print(f"warning  a real upload would stop here. {problem}")

        main = fetch_main(repo)
        refuse_published(repo, main, request.route)
        there = pushed_branches(repo, branch)
        others = sorted(set(there) - {branch})
        if others:
            raise CommandError(
                f"origin already has another upload of this attempt on {others[0]}. "
                "Fix: close its pull request if it has one, delete it with `git push "
                f"origin --delete {others[0]}`, and run upload again."
            )
        if branch in there:
            state = f"This run pushed nothing. {branch} is on origin from an earlier run."
            if not problem and (url := open_request(repo, repository, branch)):
                print(f"already  {branch} has an open pull request")
                return url

        with temporary_worktree(repo, main) as tree:
            files = place(request, tree)
            run_checks(tree)
            if dry_run:
                print(f"\ndry run, {len(files)} file(s) would be pushed to {repository}")
                print(f"branch   {branch}, cut from {BASE} at {main[:12]}")
                # As git itself will write it on the public commit, without the
                # time and zone printed after it.
                author = git(tree, "var", "GIT_AUTHOR_IDENT", **account.variables())
                print(f"author   {author.rsplit(' ', 2)[0]}, also the committer")
                print("\n".join(f"file     {request.route}/{name}" for name in sorted(files)))
                print(f"title    {request.title}\n\n{request.body}")
                return ""
            head = commit_bundle(request, tree, files, account)
            if branch in there:
                confirm_pushed(tree, request.route, main, head, branch, there[branch])
                print(f"already  {branch} was pushed by an earlier run")
            else:
                state = (
                    f"{branch} may or may not have reached origin. Running upload "
                    "again is safe."
                )
                arrived, reason = push(tree, branch, head)
                if arrived is False:
                    state = NOTHING_PUSHED
                if not arrived:
                    raise CommandError(reason)
                print(f"pushed   {branch}")
            state = unfinished
            return create_request(request, tree, repository, branch)
    except (CommandError, OSError, KeyboardInterrupt) as error:
        stopped = isinstance(error, KeyboardInterrupt)
        reason = "Stopped by the keyboard." if stopped else str(error)
        raise CommandError(f"{reason} {state}") from error
