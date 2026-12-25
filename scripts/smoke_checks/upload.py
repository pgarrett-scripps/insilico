"""Checks of `local_review.py upload`, against a bare repository on this disk.

Nothing here reaches GitHub. Origin is configured with a GitHub address, because
the command reads the repository's name from it, and git is told to rewrite that
address to a bare repository in a temporary folder. `gh` and `npm` are stubs at
the front of PATH that record how they were called, so a check can also say what
was never called.
"""

from __future__ import annotations

import contextlib
import hashlib
import io
import json
import os
import re
import subprocess
import sys
import tempfile
from collections.abc import Callable, Iterator
from pathlib import Path
from typing import NamedTuple

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import local_review  # noqa: E402
import review_upload  # noqa: E402
from smoke_checks.local import (  # noqa: E402
    PAPER,
    READING,
    _build_arguments,
    _stub_engine,
)

GITHUB = "https://github.com/example/insilico.git"
LINK = "https://github.com/example/insilico/pull/7"
ROUTE = "docs/reviews/2026/fixture/v1/r1"
ACCOUNT = "fixture-account"
USER = {"id": 4242, "login": ACCOUNT, "name": "Fixture Person"}
NOREPLY = f"4242+{ACCOUNT}@users.noreply.github.com"
# The domain of every address configured on this machine, none of them public.
LOCAL = "example.org"

STUB_GH = """#!{python}
import json, pathlib, sys
root = pathlib.Path({root!r})
state = json.loads((root / "gh.json").read_text())
args = sys.argv[1:]
with (root / "gh.log").open("a") as log:
    log.write(json.dumps(args) + "\\n")
if args[:2] == ["repo", "view"]:
    if state["permission"] is None:
        sys.exit("GraphQL: Could not resolve to a Repository with the name 'example/insilico'.")
    print(json.dumps({{"viewerPermission": state["permission"]}}))
elif args[:2] == ["api", "user"]:
    if state["user"] is None:
        sys.exit("To get started with GitHub CLI, please run: gh auth login")
    print(json.dumps(state["user"]))
elif args[:2] == ["pr", "list"]:
    print(json.dumps([{{"url": "{link}"}}] if state["open"] else []))
elif args[:2] == ["pr", "create"]:
    if state["refuse_create"]:
        sys.exit("GraphQL: was submitted too quickly")
    state["open"] = True
    state["title"] = args[args.index("--title") + 1]
    state["body"] = pathlib.Path(args[args.index("--body-file") + 1]).read_text()
    (root / "gh.json").write_text(json.dumps(state))
    print("{link}")
else:
    sys.exit("the stub does not know: " + " ".join(args))
"""

# Stands in for npm, and on origin's main for each script upload runs by name.
STUB_CHECK = """#!{python}
import json, pathlib, sys
root = pathlib.Path({root!r})
line = " ".join([{name!r}, *sys.argv[1:]])
with (root / "npm.log").open("a") as log:
    log.write(json.dumps([line, str(pathlib.Path.cwd())]) + "\\n")
if line == json.loads((root / "gh.json").read_text())["failing"]:
    sys.exit("the fixture check found a problem")
"""


def _git(cwd: Path, *arguments: str) -> str:
    result = subprocess.run(
        ["git", "--no-optional-locks", *arguments],
        cwd=cwd, capture_output=True, text=True, check=False,
    )
    assert result.returncode == 0, f"git {' '.join(arguments)}: {result.stderr}"
    return result.stdout.strip()


class Desk(NamedTuple):
    """One editor's machine: a dirty checkout, its origin, and the two stubs."""

    root: Path
    checkout: Path
    origin: Path

    @property
    def bundle(self) -> Path:
        return self.checkout / ROUTE

    def set(self, **changes: object) -> None:
        path = self.root / "gh.json"
        path.write_text(json.dumps(json.loads(path.read_text()) | changes))

    def state(self) -> dict:
        return json.loads((self.root / "gh.json").read_text())

    def calls(self, program: str) -> list:
        path = self.root / f"{program}.log"
        return [json.loads(line) for line in path.read_text().splitlines()] if path.exists() else []

    def branches(self) -> list[str]:
        return _git(
            self.origin, "for-each-ref", "--format=%(refname:short)", "refs/heads/review"
        ).splitlines()

    def upload(self, *extra: str) -> tuple[int, str]:
        """Run the real command line and return its status and all it printed."""
        printed = io.StringIO()
        with contextlib.redirect_stdout(printed), contextlib.redirect_stderr(printed):
            status = local_review.main(["upload", str(self.bundle), *extra])
        left = sorted(path.name for path in (self.root / "tmp").iterdir())
        assert not left, f"upload left its temporary worktree behind: {left}"
        assert len(_git(self.checkout, "worktree", "list").splitlines()) == 1, (
            "git still lists a worktree that upload made"
        )
        return status, printed.getvalue()

    def snapshot(self) -> dict:
        """Everything about the caller's checkout that upload may not change."""
        files = {
            path.relative_to(self.checkout).as_posix(): path.read_bytes()
            for path in sorted(self.checkout.rglob("*"))
            if path.is_file() and ".git" not in path.relative_to(self.checkout).parts
        }
        return {
            "index": (self.checkout / ".git" / "index").read_bytes(),
            "head": (self.checkout / ".git" / "HEAD").read_bytes(),
            "branches": _git(self.checkout, "for-each-ref", "refs/heads"),
            "status": _git(self.checkout, "status", "--porcelain"),
            "files": files,
        }


def _write_bundle(
    bundle: Path, route: str = ROUTE, *, publishing: bool = True, **preprint: str
) -> None:
    """A bundle with a record the publish path itself built, and a true manifest."""
    draft, _, attempt = route.partition("/v")[2].partition("/r")
    paper = local_review.Preprint(**{**PAPER.to_dict(), **preprint})
    with _stub_engine():
        provenance = local_review.build_provenance(
            **_build_arguments(
                preprint=paper,
                editor="fixture-editor",
                human_reviewed=publishing,
                publishing=publishing,
                review_id=route,
                route=f"v{draft}/r{attempt}",
                draft=int(draft),
                attempt=int(attempt),
            )
        )
    bundle.mkdir(parents=True, exist_ok=True)
    (bundle / "summary.md").write_text("The fixture summary.\n", encoding="utf-8")
    (bundle / "provenance.json").write_text(json.dumps(provenance), encoding="utf-8")
    (bundle / local_review.REVIEW_ISSUES).write_text(json.dumps(READING), encoding="utf-8")
    local_review.write_manifest(bundle)


@contextlib.contextmanager
def _desk() -> Iterator[Desk]:
    with tempfile.TemporaryDirectory() as tmp:
        root = Path(tmp).resolve()
        desk = Desk(root, root / "checkout", root / "origin.git")
        (root / "tmp").mkdir()
        (root / "bin").mkdir()
        (root / "gh.json").write_text(json.dumps({
            "permission": "WRITE", "open": False, "refuse_create": False, "failing": "",
            "user": USER,
        }))
        for name, text in (("gh", STUB_GH), ("npm", STUB_CHECK)):
            stub = root / "bin" / name
            stub.write_text(text.format(
                python=sys.executable, root=str(root), link=LINK, name=name
            ))
            stub.chmod(0o755)

        kept = dict(os.environ)
        repo, reviews, folder = local_review.REPO, local_review.REVIEWS, tempfile.tempdir
        os.environ.update(
            PATH=f"{root / 'bin'}{os.pathsep}{kept.get('PATH', '')}",
            GIT_CONFIG_GLOBAL=os.devnull,
            GIT_CONFIG_NOSYSTEM="1",
            GIT_AUTHOR_NAME="Fixture Editor",
            GIT_AUTHOR_EMAIL="editor@example.org",
            GIT_COMMITTER_NAME="Fixture Editor",
            GIT_COMMITTER_EMAIL="editor@example.org",
        )
        try:
            _git(root, "init", "-q", "--bare", "-b", "main", str(desk.origin))
            _git(root, "init", "-q", "-b", "main", str(desk.checkout))
            _git(desk.checkout, "remote", "add", "origin", GITHUB)
            _git(desk.checkout, "config", f"url.{desk.origin}.insteadOf", GITHUB)
            (desk.checkout / "README.md").write_text("The journal.\n")
            (desk.checkout / "scripts").mkdir()
            for program, script, *_ in review_upload.CHECKS:
                if program == "python":
                    (desk.checkout / script).write_text(STUB_CHECK.format(
                        python=sys.executable, root=str(root), name=f"python {script}"
                    ))
            _git(desk.checkout, "add", "README.md", "scripts")
            _git(desk.checkout, "commit", "-q", "-m", "start")
            _git(desk.checkout, "push", "-q", "origin", "main")

            # The owner's own work, in each of the states git can hold it in.
            _git(desk.checkout, "checkout", "-q", "-b", "wip")
            (desk.checkout / "committed.txt").write_text("Committed and never pushed.\n")
            (desk.checkout / "staged.txt").write_text("Staged.\n")
            _git(desk.checkout, "add", "committed.txt")
            _git(desk.checkout, "commit", "-q", "-m", "unfinished")
            _git(desk.checkout, "add", "staged.txt")
            (desk.checkout / "README.md").write_text("The journal, half edited.\n")
            (desk.checkout / "untracked.txt").write_text("Nobody added this.\n")
            # The environment above already names the owner. So does the
            # configuration, in every place git looks, with signing turned on.
            for role in ("user", "author", "committer"):
                _git(desk.checkout, "config", f"{role}.name", "Owner At Work")
                _git(desk.checkout, "config", f"{role}.email", f"owner@{LOCAL}")
            _git(desk.checkout, "config", "commit.gpgSign", "true")
            _git(desk.checkout, "config", "gpg.program", "false")

            _write_bundle(desk.bundle)
            local_review.REPO = desk.checkout
            local_review.REVIEWS = desk.checkout / "docs" / "reviews"
            tempfile.tempdir = str(root / "tmp")
            yield desk
        finally:
            local_review.REPO, local_review.REVIEWS = repo, reviews
            tempfile.tempdir = folder
            os.environ.clear()
            os.environ.update(kept)


def _publish_on_main(desk: Desk, path: str) -> None:
    """Put a file on origin's main that the caller's checkout has never fetched."""
    other = desk.root / "other"
    _git(desk.root, "clone", "-q", str(desk.origin), str(other))
    (other / path).parent.mkdir(parents=True, exist_ok=True)
    (other / path).write_text("{}\n")
    _git(other, "add", "-A")
    _git(other, "commit", "-q", "-m", "review: another one")
    _git(other, "push", "-q", "origin", "main")


def _refused(desk: Desk, *expected: str) -> str:
    """The command fails before any check runs, and origin has nothing new."""
    status, printed = desk.upload()
    assert status == 2, f"upload accepted a bundle it has to refuse: {printed}"
    for words in (*expected, "Nothing was pushed."):
        assert words in printed, f"the refusal does not say {words!r}: {printed}"
    assert not desk.calls("npm"), "checks ran on a bundle that was already refused"
    assert not desk.branches(), "a refused bundle reached origin"
    return printed


def check_an_upload_opens_a_request_holding_only_the_bundle() -> None:
    with _desk() as desk:
        before = desk.snapshot()
        status, printed = desk.upload()
        assert status == 0, printed
        assert LINK in printed, f"the link was not printed: {printed}"
        assert desk.snapshot() == before, "upload changed the caller's checkout"

        [branch] = desk.branches()
        assert branch.startswith("review/fixture-v1-r1-"), branch
        assert _git(desk.origin, "rev-parse", f"{branch}~1") == _git(
            desk.origin, "rev-parse", "main"
        ), "the branch is not one commit on top of main"
        pushed = _git(desk.origin, "diff", "--name-only", "main", branch).splitlines()
        assert pushed == sorted(
            f"{ROUTE}/{name}"
            for name in ("issues.json", "manifest.json", "provenance.json", "summary.md")
        ), f"the branch carries something other than the bundle: {pushed}"

        # Run in the temporary worktree, in order, and never in the checkout.
        lines, folders = zip(*desk.calls("npm"), strict=True)
        assert lines == (
            "npm ci --no-audit --no-fund", "python scripts/smoke_test.py",
            "python scripts/check_review_manifests.py", "npm run check",
            "npm run check:schema", "npm run check:local", "npm run check:markdown",
            "npm run check:attempts", "npm run build", "npm run check:pages",
            "npm run check:punctuation", "npm run check:rendered",
            "npm run check:review-pages",
        ), lines
        assert all(folder.startswith(str(desk.root / "tmp")) for folder in folders), folders

        body = desk.state()["body"]
        counts = local_review.severity_counts(READING["findings"])
        for words in (
            PAPER.title, "**Decision:** major", "fixture-editor",
            *(str(model) for model in set(local_review.read_json(
                desk.bundle / "provenance.json")["models"].values())),
            f"{counts['major']} major, {counts['moderate']} moderate, {counts['minor']} minor",
            "Merging this pull request publishes the review.",
        ):
            assert words in body, f"the pull request does not say {words!r}: {body}"
        total = len(READING["findings"])
        assert f"{total} in all" in body, f"the request does not count {total} findings: {body}"
        assert total > sum(counts.values()) and "of another severity" in body, (
            f"a finding with an unknown severity went uncounted: {body}"
        )
        assert not [call for call in desk.calls("gh") if "merge" in call], "upload merged"

        # Asked again, it finds what it already did.
        tip = _git(desk.origin, "rev-parse", branch)
        status, printed = desk.upload()
        assert status == 0 and LINK in printed, printed
        assert _git(desk.origin, "rev-parse", branch) == tip, "a rerun pushed again"
        assert len([c for c in desk.calls("gh") if c[:2] == ["pr", "create"]]) == 1


def check_a_bundle_publish_did_not_write_is_not_uploaded() -> None:
    def rehearsal(desk: Desk) -> None:
        _write_bundle(desk.bundle, publishing=False)

    def altered(desk: Desk) -> None:
        (desk.bundle / "summary.md").write_text("Improved by hand.\n")

    def added(desk: Desk) -> None:
        (desk.bundle / "notes.md").write_text("A note to self.\n")

    def missing(desk: Desk) -> None:
        (desk.bundle / "summary.md").unlink()

    def moved(desk: Desk) -> None:
        _write_bundle(desk.bundle, "docs/reviews/2026/another/v1/r1")

    def linked(desk: Desk) -> None:
        (desk.bundle / "summary.md").unlink()
        (desk.bundle / "summary.md").symlink_to(desk.checkout / "untracked.txt")

    cases: tuple[tuple[Callable[[Desk], None], str], ...] = (
        (rehearsal, "is a rehearsal"),
        (altered, "changed after publish wrote it"),
        (added, "changed after publish wrote it"),
        (missing, "changed after publish wrote it"),
        (moved, "moved after publish wrote it"),
        (linked, "symbolic link"),
    )
    for spoil, words in cases:
        with _desk() as desk:
            spoil(desk)
            _refused(desk, words)
            assert not desk.calls("gh"), f"{spoil.__name__}: gh was asked about it"


def check_a_published_review_is_never_changed_by_an_upload() -> None:
    # The caller's checkout knows about neither, because it has not fetched. The
    # second is a review from before attempts were numbered, which is attempt 1.
    for path in (f"{ROUTE}/provenance.json", "docs/reviews/2026/fixture/v1/provenance.json"):
        with _desk() as desk:
            _publish_on_main(desk, path)
            _refused(desk, "a published review is never changed", "r1", "--replace")


def check_a_failed_check_stops_the_push_and_a_rerun_finishes() -> None:
    for failing in (
        "npm ci --no-audit --no-fund", "python scripts/check_review_manifests.py",
        "npm run build", "npm run check:rendered",
    ):
        with _desk() as desk:
            before = desk.snapshot()
            desk.set(failing=failing)
            status, printed = desk.upload()
            assert status == 2, f"{failing} failed and upload went on: {printed}"
            for words in (failing, "the fixture check found a problem", "Nothing was pushed."):
                assert words in printed, f"{words!r} is missing: {printed}"
            assert not desk.branches(), f"{failing} failed and the branch was pushed"
            assert not desk.state()["open"], f"{failing} failed and a request was opened"
            assert desk.snapshot() == before, "a failed upload changed the checkout"

            desk.set(failing="")
            status, printed = desk.upload()
            assert status == 0 and LINK in printed, printed


def check_an_upload_runs_the_checks_ci_runs() -> None:
    """A review that passes here and fails there is a public pull request to fix."""
    workflow = Path(local_review.__file__).resolve().parent.parent / ".github/workflows/ci.yml"
    _, _, jobs = workflow.read_text(encoding="utf-8").partition("\n  pipeline:\n")
    assert "\n  site:\n" in jobs, "CI no longer has the two jobs that check a bundle"
    in_ci = re.findall(r"^\s+(?:- )?run: (.+)$", jobs, re.MULTILINE)
    assert in_ci.pop(in_ci.index("npm ci")), in_ci
    ours = [" ".join(command) for command in review_upload.CHECKS]
    assert ours == in_ci, f"upload runs {ours} and CI runs {in_ci}"


def check_a_dry_run_pushes_nothing() -> None:
    with _desk() as desk:
        before = desk.snapshot()
        # A dry run is worth having before the right account is signed in.
        desk.set(permission="READ")
        status, printed = desk.upload("--dry-run")
        assert status == 0, printed
        assert len(desk.calls("npm")) == 1 + len(review_upload.CHECKS), (
            "a dry run skipped a check"
        )
        for words in (
            f"{ROUTE}/summary.md", "review/fixture-v1-r1-",
            f"author   Fixture Person <{NOREPLY}>, also the committer",
            "Merging this pull request publishes the review.", "a real upload would stop here",
        ):
            assert words in printed, f"the dry run does not show {words!r}: {printed}"
        assert LOCAL not in printed, f"the dry run shows a local address: {printed}"
        assert not desk.branches(), "a dry run pushed"
        assert not [c for c in desk.calls("gh") if c[0] == "pr"], "a dry run touched requests"
        assert desk.snapshot() == before, "a dry run changed the checkout"


def check_an_account_that_cannot_push_is_named_with_the_fix() -> None:
    for permission, words in ((None, "cannot see"), ("READ", "cannot push to it")):
        with _desk() as desk:
            desk.set(permission=permission)
            printed = _refused(
                desk, ACCOUNT, words, "example/insilico", "gh auth switch", "GH_TOKEN"
            )
            assert len(printed.strip().splitlines()) == 1, f"more than one line: {printed}"


def check_a_failure_after_the_push_says_so_and_a_rerun_finishes() -> None:
    with _desk() as desk:
        desk.set(refuse_create=True)
        status, printed = desk.upload()
        [branch] = desk.branches()
        assert status == 2, printed
        assert f"{branch} is on origin and no pull request was opened" in printed, printed
        assert "Nothing was pushed." not in printed, printed

        tip = _git(desk.origin, "rev-parse", branch)
        desk.set(refuse_create=False)
        status, printed = desk.upload()
        assert status == 0 and LINK in printed, printed
        assert _git(desk.origin, "rev-parse", branch) == tip, "the rerun pushed again"

        # The same attempt published again with other content is another branch,
        # and two open requests for one attempt cannot both be merged.
        _write_bundle(desk.bundle, title="The same paper under a corrected title")
        status, printed = desk.upload()
        assert status == 2 and f"--delete {branch}" in printed, printed
        assert "Nothing was pushed." in printed, printed
        assert desk.branches() == [branch], "a second upload of one attempt was pushed"

    # The branch name is only a name. What it holds is read before it is trusted.
    with _desk() as desk:
        desk.set(refuse_create=True)
        desk.upload()
        [branch] = desk.branches()
        other = desk.root / "other"
        _git(desk.root, "clone", "-q", "-b", branch, str(desk.origin), str(other))
        (other / "extra.txt").write_text("Pushed by somebody else.\n")
        _git(other, "add", "-A")
        _git(other, "commit", "-q", "-m", "extra")
        _git(other, "push", "-q", "origin", branch)
        desk.set(refuse_create=False)
        status, printed = desk.upload()
        assert status == 2 and "something other than this bundle" in printed, printed
        assert not desk.state()["open"], "a request was opened from a branch nobody checked"


def check_a_refused_push_is_reported_as_one() -> None:
    with _desk() as desk:
        hook = desk.origin / "hooks" / "pre-receive"
        hook.parent.mkdir(exist_ok=True)
        hook.write_text("#!/bin/sh\necho not today >&2\nexit 1\n")
        hook.chmod(0o755)
        status, printed = desk.upload()
        assert status == 2 and "git push failed" in printed, printed
        assert "Nothing was pushed." in printed and not desk.branches(), printed
        hook.unlink()
        status, printed = desk.upload()
        assert status == 0 and LINK in printed, printed


def check_a_title_cannot_act_on_the_pull_request() -> None:
    with _desk() as desk:
        _write_bundle(desk.bundle, title="A [link](https://x.example) for @someone in #12\n\n# Big")
        status, printed = desk.upload()
        assert status == 0, printed
        state = desk.state()
        assert "\n" not in state["title"], state["title"]
        first = state["body"].splitlines()[0]
        assert "\\[link\\]" in first and "# Big" not in first, first
        assert "@someone" not in state["body"] and "#12" not in state["body"], first


def check_the_commit_never_carries_a_local_address() -> None:
    # The display name, and the login when there is none git would accept.
    for name, shown in (("Fixture Person", "Fixture Person"), (None, ACCOUNT), ("...", ACCOUNT)):
        with _desk() as desk:
            desk.set(user=USER | {"name": name})
            status, printed = desk.upload()
            assert status == 0, printed
            [branch] = desk.branches()
            commit = _git(desk.origin, "cat-file", "commit", branch)
            for role in ("author", "committer"):
                assert f"\n{role} {shown} <{NOREPLY}> " in commit, f"wrong {role}: {commit}"
            assert LOCAL not in commit and "gpgsig" not in commit, commit

    # Without an id and a login there is no address, and no local one instead.
    for user in (None, {}, [], {"login": ACCOUNT}, {"id": 4242}, USER | {"id": "4242"}):
        with _desk() as desk:
            desk.set(user=user)
            _refused(desk, "did not give the id and login", "gh auth login")
            status, printed = desk.upload("--dry-run")
            assert status == 2 and "did not give the id and login" in printed, printed

    # A hook runs inside the commit, after the identity was chosen.
    hooks = {
        "prepare-commit-msg": f'echo "Signed-off-by: Owner <owner@{LOCAL}>" >> "$1"',
        "post-commit": (
            f"test -e ../amended && exit 0\ntouch ../amended\nGIT_AUTHOR_EMAIL=owner@{LOCAL} "
            "git commit -q --amend --no-edit --no-gpg-sign --reset-author"
        ),
    }
    for name, script in hooks.items():
        with _desk() as desk:
            hook = desk.checkout / ".git" / "hooks" / name
            hook.parent.mkdir(exist_ok=True)
            hook.write_text(f"#!/bin/sh\n{script}\n")
            hook.chmod(0o755)
            status, printed = desk.upload()
            words = "changed the commit message" if "msg" in name else "as its only address"
            assert status == 2 and words in printed, f"{name}: {printed}"
            assert "Nothing was pushed." in printed and not desk.branches(), printed

    # A branch with the right files and a local address, left by something else.
    with _desk() as desk:
        desk.set(refuse_create=True)
        desk.upload()
        [branch] = desk.branches()
        other = desk.root / "other"
        _git(desk.root, "clone", "-q", "-b", branch, str(desk.origin), str(other))
        _git(other, "commit", "-q", "--amend", "--no-edit", "--reset-author")
        _git(other, "push", "-q", "--force", "origin", branch)
        desk.set(refuse_create=False)
        status, printed = desk.upload()
        assert status == 2 and "not a GitHub noreply one" in printed, printed
        assert not desk.state()["open"], "a request was opened for a local address"


UPLOAD_CHECKS = (
    (
        check_the_commit_never_carries_a_local_address,
        "the commit carries the account's noreply address and never a local one",
    ),
    (
        check_an_upload_opens_a_request_holding_only_the_bundle,
        "an upload opens a request holding only the bundle and leaves a dirty checkout alone",
    ),
    (
        check_a_bundle_publish_did_not_write_is_not_uploaded,
        "a rehearsal, an altered bundle and a moved one are refused before anything runs",
    ),
    (
        check_a_published_review_is_never_changed_by_an_upload,
        "an upload never changes a published review, even from a checkout behind main",
    ),
    (
        check_a_failed_check_stops_the_push_and_a_rerun_finishes,
        "a failed check stops the push, and a rerun after the fix finishes",
    ),
    (
        check_an_upload_runs_the_checks_ci_runs,
        "an upload runs every check CI runs on a bundle, in the same order",
    ),
    (check_a_dry_run_pushes_nothing, "a dry run runs every check and pushes nothing"),
    (
        check_an_account_that_cannot_push_is_named_with_the_fix,
        "a GitHub account that cannot push is named with the fix, in one line",
    ),
    (
        check_a_failure_after_the_push_says_so_and_a_rerun_finishes,
        "a failure after the push says what is on origin, and a rerun finishes it",
    ),
    (check_a_refused_push_is_reported_as_one, "a push origin refused is reported as one"),
    (
        check_a_title_cannot_act_on_the_pull_request,
        "a paper's title cannot link, mention or break out of the request",
    ),
)


def run_upload_checks() -> None:
    for check_function, label in UPLOAD_CHECKS:
        check_function()
        print(f"ok  {label}")
