# Development

Everything needed to run the site or the review pipeline yourself. Authors do not
need any of this. See [`submit.md`](submit.md) instead.

## How the repo fits together

One idea explains the layout: **Python writes the record, Astro renders it.** The
pipeline writes documents and one JSON file per review. The site reads
`docs/reviews/` in place and builds every page from it, so changing how a review
looks never means touching the program that produces one.

```
docs/                     # the record, written by the pipeline
├── policy.md  criteria.md  submit.md  development.md
└── reviews/<year>/<slug>/v<N>/r<M>/ # manuscript draft, then review attempt
    ├── provenance.json   # decision, models, code and configuration fingerprints
    ├── manifest.json     # SHA-256 for every published artifact
    ├── round.json        # machine-readable record of what this review required
    ├── summary.md  decision_letter.md  manuscript_stats.md
    ├── review_*.md       # one per core reviewer
    ├── audit_*.md        # one per specialist track
    └── (retired panel)   desk_screen.md  debate_transcript.md
        debate_synthesis.md  journal_recommendations.md

src/                      # the site
├── lib/corpus.js         # walks docs/reviews/ into what pages render
├── layouts/Base.astro    # shell, theme toggle, header, footer
├── components/           # PanelReadout, Notices, Provenance, Citation
├── pages/                # home, the review list, every review page
└── styles/global.css     # the visual system, as tokens

scripts/
├── fetch_preprint.py     # URL to PDF and metadata
├── preview_submission.py # issue metadata and next-review preview
├── local_review.py       # the current route: prepare, publish, then upload
├── review_upload.py      # the git and GitHub half of upload
├── review_plan.py        # where a review of a given draft belongs
├── review_bundle.py      # writes a bundle the site can render
├── check_updates.py      # find reviews whose preprint has changed since
└── smoke_test.py         # the pipeline/site data contract, offline

.claude/skills/
└── local-review/SKILL.md # how a review is generated, start to finish

.github/workflows/
├── submission-preview.yml # metadata preview on new or edited submissions
├── ci.yml                # checks the data contract and that the site builds
├── publish.yml           # builds and deploys on merge
└── check-updates.yml     # monthly sweep for stale reviews
```

Pages are generated from `provenance.json`, so a review bundle is the only source
of truth and there is no index to keep in step.

## How a review is made

A review is generated on an editor's own machine and uploaded as a pull request.
Merging that pull request is what publishes it. Nothing publishes a review on its
own, and no paid API key is involved at any point.

The route has five steps: run, read, decide, publish, upload. The engine runs
the review. A person reads it, decides, and attests to both when the bundle is
written. `upload` then checks the bundle and opens the pull request.

The route is the `local-review` project skill, run inside Claude Code from a
checkout of this repository. It drives the PeerReviewAgents engine over the
`claude-code` transport, which shells out to the signed-in `claude` CLI, so the
run is billed to a subscription rather than metered per token. Reaching the
engine is the skill's job. `scripts/local_review.py` does the parts either side
of it: `prepare` resolves the paper and decides where a review of it belongs,
`publish` turns a finished run into a bundle the site can render, and `upload`
takes that bundle to a pull request.

Two things about this route are deliberate and show up on every page it
produces.

Every agent in the run reads the same manuscript through the same transport, and
the only thing that distinguishes one reader from another is the prompt it was
given. Two core reviewers in isolation and six specialist tracks are six
questions asked once each, not an independent replication of the review, so a
local review is published as an experiment by default: public, citable, and
unable to set the paper's editorial status or become the baseline for the next
draft. `--baseline-eligible` opts one in, and that is a decision taken per
review.

The decision is a person's. The engine grades findings by severity and
deliberately recommends no verdict, so `--decision` is an operator input that the
record attributes to a human editor. There is no code path that lets the engine
name its own decision, and `provenance.generator.decision_source` is pinned to
`human_editor` by the schema.

### The retired hosted panel

Reviews published before this route ran on a GitHub runner against a paid API
key, as a desk screen, a five-reviewer panel, two audits and a debate. That path
is retired. The workflow that dispatched it is gone, nothing under
`.github/workflows/` can start a review at all, and the `ANTHROPIC_API_KEY` and
`OPENROUTER_API_KEY` repository secrets are no longer read by anything. `.env.example` is gone with
them. It told a contributor to paste an Anthropic key into `.env`, which no
code here reads any more and which the local route forbids outright.

Its driver is gone too. `scripts/run_review.py`, `scripts/_pinned_review.py`,
`scripts/review_telemetry.py` and `peerreview.toml` were kept so those runs
stayed re-runnable, and every one of them imported a module that
peerreviewagents 0.8.0 deletes: the LangGraph panel, its default config, its
ingest loader, its report writers and its observability hooks. A driver that
cannot import anything is not reproducibility, so the four files were removed
rather than carried as a shim. The fourteen bundles those runs wrote are
untouched, and their pages still render from what is in them.

The sections below marked *retired* describe that path, because fourteen
published reviews came out of it and their records cannot be read without it.
They are history now rather than instructions: nothing in this repository can
run that path any more.

## Submission previews

Opening or editing an issue with the `submission` label runs
`submission-preview.yml`. The workflow resolves public archive metadata without
downloading the PDF or calling a model. It then creates or updates one bot
comment. The comment reports the title, authors, posting date, current draft,
and any published In Silico drafts. It also says which review of the paper is
the one to run next, based on the archive version and the bundles already in
`docs/reviews/`.

The comment carries a hidden marker, so an edit refreshes the existing comment
instead of adding another. The issue body is untrusted input. It reaches Python
through an environment variable, and the existing preprint resolver accepts
only arXiv, bioRxiv, and medRxiv identifiers.

## Working on the site

```bash
npm install
npm run dev      # http://localhost:4321/insilico/
```

The dev server reads `docs/reviews/` directly, so the whole published corpus is
there to design against. No fixtures or seeding are needed. `npm run build` writes to
`dist/`.

Everything visual is a token in `src/styles/global.css`, redefined for light and
dark. Change a token and it moves everywhere it is used.

## Picking the next review

An editor no longer triggers a review from the submission issue, and nothing
reads a command typed on one. The preview still appears on new submissions,
because it records which draft is current, whether this repository has reviewed
it and which review is the one to run next, and acting on it means running the
`local-review` skill in a checkout. That skill's own first step lists the open
`submission` issues oldest first and reads these previews, so the queue is the
issue list rather than a second record kept somewhere else.

Where a run lands is still not something an editor declares. The archive version
selects `v<N>`. A same-draft re-review requires `--replace` and creates the next
`r<M>`. No published attempt is ever replaced or edited, and no run is given an
earlier review of the paper to rule against.

## Running a review

```bash
# Any interpreter with peerreviewagents 0.10.0 or newer importable. The
# `peerreview` console script used below is the one beside it.
PY=/path/to/.venv/bin/python

$PY scripts/local_review.py fingerprint
$PY scripts/local_review.py prepare --paper 10.1101/2026.03.12.711120 \
    --out runs/prepared-example --arm full-two-track --reviewers 2
```

`fingerprint` is the preflight. It prints the engine version, a SHA-256 over the
engine's own source tree, the same over the plugin the session loads, the same
over the agent definitions the panel is run from, the hash of the orchestrator
that decides which of them run in what order, and the transport record. It
calls no model. It
reports no authentication status, because the engine exposes none: what keeps
this path free is the plugin starter, which removes `ANTHROPIC_API_KEY` and
`ANTHROPIC_AUTH_TOKEN` from the environment it hands the session, so no key in
the operator's shell can pay for a review. If the `claude` CLI does not report
a version it says so, because a review needs it on PATH and signed in.

`prepare` resolves the identifier, downloads the exact PDF for that revision,
hashes it, and writes `prepared.json` with the destination, the draft number and
the attempt number. It calls no model either.

`--paper` takes an arXiv id, a bioRxiv or medRxiv DOI, or an archive URL for
either. `--pdf` supplies exact bytes for that identity. A `--pdf` with no
`--paper` can still be reviewed, but the run is marked unpublishable and lands in
`runs/`, because a review has to name the revision it judged and a loose PDF
does not.

Then the engine itself, which is the only part that spends anything, and which
the skill walks through. One command imports the manuscript and runs the whole
panel, and a second writes the readable reports:

```bash
peerreview review runs/prepared-example/<fetched>.pdf runs/example \
    --arm full-two-track --reviewers 2 --literature-cutoff 2026-11-12
peerreview report runs/example/review
```

Both positionals are required and in that order: the manuscript PDF, then the
folder to write. The engine writes `runs/example/manuscript`, the imported
paper, and `runs/example/review`, the run. There is no provider flag and no
policy flag, and Claude Code is the only transport. There is no single model
flag either, because the engine gives every slot a model of its own. Five flags
on `peerreview review` move that plan, and each has a default the engine prints
in its own `--help`:

- `--reviewer-models` takes `A,B,C`, the list the core reviewers are drawn from
  in order, reviewer `i` taking the `i`-th and wrapping round. It defaults to
  `claude-sonnet-5-6,claude-opus-5-6`.
- `--specialist-model` takes one id, the model every specialist runs. It
  defaults to `claude-sonnet-5-6`.
- `--editor-model` takes one id. It defaults to `claude-opus-5-6`.
- `--reader-model` takes one id, the model that reads the manuscript against
  its page images before any reviewer sees it. It defaults to
  `claude-sonnet-5-6`. Nothing sets a recorder model: the engine records the
  run in its own process, with no model behind it, and the run's agent table
  says so with the ending `in process` on the recorder row.
- `--citation-worker-model` takes one id, the model every citation worker runs.
  It defaults to `claude-haiku-5-5`, and the environment variable
  `PEERREVIEW_CITATION_WORKER_MODEL` sets the same thing.

A model this login cannot run is refused before anything is spent rather than
swapped for another.

One more flag sizes the citation lane. `--citation-workers` takes a whole number
from 0 to 12, how many worker slots look the reference list up in parallel, and
it defaults to 4. The workers are slots `cite-1` upward and they write no part
of the review: they read the reference list, look each entry up, and record what
they found in `review/citations/ledger.jsonl`, with the fetched pages cached
under `review/citations/lookups/`. Two consequences follow for anything that
reads a run. A worker slot is never counted as a reviewer, which is why
`models` and `assigned_models` in the published record leave the `cite-N` slots
out while `generator.agents` keeps their rows. The model rule does not make that
distinction: a worker observed running a model other than the one it was
assigned makes the run unpublishable, exactly as a reviewer or the reader does.

Passing `--citation-workers 0` is a run that checked no reference against an
index. The page says that in those words, because no lane at all is a different
claim from a lane that looked and found nothing.

`protocol.json` records that plan slot by slot and `runtime.json` records what
the harness observed in each slot. They are two different facts and nothing
here fills one from the other. Read `REVIEW.md` from the run, decide, and write
the bundle:

```bash
$PY scripts/local_review.py publish \
    --prepared runs/prepared-example \
    --run runs/example \
    --decision major \
    --editor your-name \
    --human-reviewed yes \
    --publish
```

`publish` writes `summary.md`, `decision_letter.md`, `manuscript_stats.md`, one
`audit_<track>.md` for each of the six specialist tracks the run reported on,
`issues.json`, `round.json`, `provenance.json` and `manifest.json`. A
track the arm asked for with no report in the run is named as a gap on the
rendered page rather than quietly left out. It refuses to overwrite an existing
bundle.

What it does not copy out is the citation lane's own files. The ledger stays in
the run folder and so does the lookups cache beside it, and `provenance.json`
carries the lane's tallies instead, under `generator.run.citations`. Two reasons,
and they are different. The cache is article text fetched from publishers, and
the review rests on it only through the short passage a confirmed verdict
quotes, so republishing it would make this site a redistributor of other
people's articles for no gain to a reader. The ledger is a row per reference
with a state on it, written by a worker and not read by any specialist unless
the specialist chose to, and a row nobody wrote up is not a finding. Publishing
the rows would put a verdict about a named author's paper on the site that no
reader of this project ever endorsed. What the page shows instead is each state
with its own count and a caption saying what that state does and does not mean,
and the counts for `not_found`, `not_located` and `could_not_check` are never
added together into one figure, because no single reading of such a total is
true of all three.

With `--human-reviewed no` and no `--publish` the command writes a rehearsal
under `runs/rehearsal/`, which is git-ignored, and prints the command that opens
it. It is how to read a review before anything is public. A rehearsal goes
through every check a published review does, so one that finishes would publish
from the same run, and a run that could not be published is refused. Its
documents open by saying it is a rehearsal, and its record says so too, which is
why `upload`, `npm run check:schema` and the site build all refuse it wherever
its folder is copied.

Last, the upload. `publish` prints the folder it wrote, and that folder is the
only argument:

```bash
$PY scripts/local_review.py upload docs/reviews/2026/example/v1/r1 --dry-run
$PY scripts/local_review.py upload docs/reviews/2026/example/v1/r1
```

`upload` fetches `main`, checks it out in a temporary worktree, puts the bundle
there, runs `npm ci`, and then runs every check CI's Pipeline and Site jobs run
on the result. The Locked review runtime job is left to CI, because it installs
the engine and tests that rather than the bundle. Then it commits the bundle
alone, pushes it as a new `review/` branch, opens the pull request and prints
the link. The checkout it is run from keeps its branch, its index and its uncommitted files. It never
merges. With `--dry-run` it stops after the checks and prints what it would have
pushed, which includes the name and address on the public commit.

The commit is by the GitHub account `gh` is signed in to, as author and as
committer, under its display name and its
`<id>+<login>@users.noreply.github.com` address. The local git identity is never
used, so a personal or work address cannot reach the public history. The commit
is unsigned for the same reason. No option changes this. If `gh` cannot give the
account's id and login, `upload` refuses before it runs any check.

The repository is public, so the push is the moment a review becomes visible.
Merging only decides whether the site shows it.

It refuses a rehearsal, a bundle whose files no longer match its `manifest.json`,
a bundle moved from the folder it was written to, and an attempt `main` already
holds. It needs `gh` signed in to an account that can push here, and asks before
it runs any check. When the account cannot, it names the account and the fix.

The branch is named after the bundle's manifest, so running `upload` again after
a failure finds what the first run pushed and finishes from there. Every failure
says whether anything reached GitHub.

After the merge, remove the local copy of the bundle before pulling `main`. Those
files are untracked here and tracked there, and git refuses to overwrite them.

### What a published bundle may not name

A review is generated on an editor's own machine, so `publish` scans everything
it is about to write, both the Markdown it renders and every artifact it copies
out of the run, for text that names the machine rather than the review. The scan
has two tiers. What decides the tier is not where the text sits but how specific
the thing it names is.

**Tier 1 is a specific machine fact.** Looked up at publish time, not recognised
by shape: any detected path of two or more segments, which is the home
directory, this checkout, the run folder, and the working or temporary directory
when either is deeper than one level, plus a host name that carries a digit, a
hyphen or a dot. Each fact is registered in both the spelling it was given in
and the spelling it resolves to, so a home directory or a run folder reached
through a symbolic link is the same fact under either name. The run folder is
registered twice over for the same reason: once as the engine resolved it and
once as it was typed on the command line, together with the folder each of
those sits in, because a reviewer who was handed a link has only the typed
spelling to paste into a comment.

Each one is matched as a plain case-insensitive substring, in every string and
every JSON field name at any depth. The text is scanned as written and again in
one canonical form, built by a single function that applies the same steps over
and over until the string stops changing: NFKC normalisation, HTML entity
decoding, percent-decoding, removal of the format characters that print as
nothing such as U+200B and U+FEFF, folding of look-alike slashes such as U+2215
and U+FF0F and of look-alike hyphens such as U+2010 and U+2212, removal of a
backslash placed in front of ASCII punctuation, and collapsing of repeated
slashes and `/./` segments. The loop is what matters: one pass would decode
`%252F` to `%2F` and stop, and HTML entities can hide a percent sign from the
decoder that runs before them, so the steps repeat until the text is stable. A
scheme's `//` survives the collapse, because `https://home/x` is a URL and
`//home/x` is a path and the colon in front is what tells them apart.

A backslash is two characters at once and nothing in the text says which one it
is, so the canonical form is built twice and a hit from either counts. In one
reading the escape is dropped first, which is what `\/home\/opal\/x` and
`lab\-WS\-01` need. In the other the backslash is folded to a separator first,
which is what `\opt\.cache\insilico` needs, since dropping the escape first
would eat the separator in front of a segment that starts with `.`, `-` or `_`
and turn the path into `/opt.cache/insilico`. Neither reading is the right one
and the scan does not try to pick.

There is
no left or right boundary on the match, no
vocabulary that is exempt and no prose-only mode, because a string like
`/home/opal` or `lab-ws-01` cannot turn up in a review of a paper or in this
repository's own vocabulary. Nothing waives one. No flag reaches it, an
allowance that merely contains one is itself refused before the scan runs, and
finding the same text in the manuscript does not excuse it either, because a
paper that happens to contain the operator's home directory is not permission to
publish it.

**Tier 2 is a shape.** A word is not a leak, so the generic facts belong here
rather than in tier 1: a detected directory that is one segment long such as
`/tmp`, `/data` or `/root`, a host name that is only letters such as `media`,
`core` or `editor`, and the bare account name. None of those is refused on its
own. They are caught only in the shapes where a bare word can be nothing but a
machine, which are a path written under such a root, a host after `@` or `//` or
`\\` or before `:/`, and the user name after a home root. The same tier holds
the shapes that need no detection at all: a path, a drive letter, a `~`
reference, a UNC share, an `$HOME` expansion and an email address, refused on
pattern alone because most of the time a string shaped like a path is a path.

Shapes misjudge. "R:/G/B channel order" is a reviewer writing about channels and
not a drive, and a machine called `editor` has to be able to publish its own
provenance record. So a tier 2 refusal is a default rather than a verdict. The
refusal prints the exact flag to copy, and the editor who has read it publishes
the text deliberately:

```bash
$PY scripts/local_review.py publish \
    --prepared runs/prepared-example \
    --run runs/example \
    --decision major \
    --editor your-name \
    --human-reviewed yes \
    --allow-text='R:/G/B' \
    --publish
```

`--allow-text` is repeatable and matches the text exactly. It is printed in the
`=` form so that a hit starting with a hyphen can be copied straight back. Each
allowance is recorded in the bundle as `provenance.review.allowed_text` and
shown on the rendered review page beside the provenance block, so a reader sees
that a waiver was used rather than having to take the record's word for it. With
that valve in place tier 2 only has to be sensible: a shape that over-refuses
costs an editor one flag, while a shape that under-refuses publishes a path.

Two things are rewritten rather than refused, and both are reported. A value in
one of the engine's own path fields, which are `pdf`, `plugin_dir`,
`plugin_root`, `run_directory`, `source_review_path`, `workspace` and
`memo_path`, is made relative to this checkout when it lies inside it and
dropped when it does not. That happens only when the value is actually shaped
like a path, so a reviewer's `/ 2 is the wrong denominator` in such a field is
published as written.

Every publish prints one line about `issues.json`, because the bundle's copy is
not the engine's file with a few strings scrubbed. It is rebuilt from the same
reading by `review_package`, and that rebuild is the intended projection: the
engine's file carries the whole run and the bundle publishes the parts a reader
of the review needs. The line compares the two sets of top-level keys and names
what the bundle does not carry, such as `stages`, what it adds, which today is
the findings ledger the issues were pooled from plus `findings_source`,
`issues_source` and `review_guard_status`, and any path field that was rewritten
or dropped. It is computed from the engine's own file read back off the run
folder rather than from a list in this repository, so the next engine release
changes the line instead of making it wrong.

The bundle keeps the engine's name for that file on purpose. It is the same
document narrowed, and the issue ids in it are the ids the engine minted, so a
reader who sees `i03` in the letter can look it up in the file. Before writing
it, `publish` checks the file it is about to write: the document carries a
schema stamp, every row is an object, every id is of the engine's form, no id
appears twice, and no row carries a field that rules on an earlier review. A
bundle that would not survive those rules is refused now rather than found
later, with the ids already printed in a decision letter.

A path used as a JSON *field name* is refused outright, inside this checkout or
outside it. Engine 0.10 writes no mapping keyed by a path, so a rewrite there
would be faithful to nothing, and dropping the key would publish an artifact
missing an entry the engine wrote. `publish` names the key and the flag that
publishes it as it stands.

The imported manuscript is what ties the steps together. `prepare` hashes the
PDF it fetched, the engine's importer hashes the bytes it was handed into the
workspace's `manifest.json`, and the run records the paper it reviewed.
`publish` reads that workspace through the engine's own `verify_workspace`,
which re-digests every file the import listed, compares all three identities,
and refuses when they disagree, so a run of one paper cannot be published as a
review of another and a folder whose `paper.md` was edited after the import is
refused by name. That last one matters because a finding cites a line of that
file: edit it and every citation in the review points at text nobody read.
`--workspace` points at that folder when it is somewhere else.

`--editor` and `--human-reviewed` have no defaults. The published record carries
an attestation that a named person read the run before it was merged, and that
claim is the operator's to make rather than the script's. Answering
`--human-reviewed no` writes a rehearsal that records the absence instead, and
refuses `--publish`.

Everything in the record about the run itself comes from what the run wrote, and
it is read back through the engine's own `read_run` rather than parsed out of the
files by hand: the arm and the workflow the run was asked for, the paper id and
the hash of each plugin and workflow file taken when the call started, the
reviewer count, one row per agent carrying both the model that slot was asked
for and the model something in the run was observed serving it, which stages
reported and which were retried, the guards' verdict and how
many findings they held back, and the status the run ended in. One field is read
out of the run folder by hand, because the reading does not carry it: the moment
the starter wrote `startup.json`, which the record publishes as when the
transport evidence was gathered. A value the run did not record is left out of
the record rather than filled in from a flag.

Whether a run can be published is the engine's answer too. `read_run` sets a
`publishable` flag and lists its reasons beside it, and publish gates on the
flag and prints those reasons. No status word is special-cased, which is what
lets a review that raised nothing publish while a review the guards emptied of
every finding does not, although the engine finishes both as
`complete-without-findings`.

Nothing in `publish` writes prose. Every document is rendered from the engine's
saved output, and the reviewer's own words are quoted rather than rewritten.

`requirements.txt` still pins and hashes the production Python environment for
Linux and Python 3.12. Every review records the installed package versions and
lock hash. To update dependencies, edit `requirements.in` and run the compile
command in the header of `requirements.txt`. Review both files together. CI
installs the lock and exercises the runtime without calling a model.

`v<N>` is the draft the archive served, not a count of our runs. `v3` is the
authors' third draft. `r<M>` is our attempt number for that exact draft. A
second independent read of draft 3 is `v3/r2`, while the first review of draft
4 is `v4/r1`.

The newest eligible editorial attempt on the newest earlier draft is the
baseline for a revision. A review published without `--baseline-eligible` stays
public but cannot set the paper's status or become the baseline for the next
draft, which is why a local review is experimental unless an editor says
otherwise.

- `--replace` on `prepare` allows a new attempt on a draft this repository has
  already reviewed. It creates the next immutable attempt and keeps every
  earlier one. Without it, an already reviewed draft is refused, which is the
  right default. If the authors have posted a new version, the draft number
  differs on its own and no flag is needed.
- `--baseline-eligible` on `publish` lets a local review set the paper's
  editorial status. Off by default.
The model ids are not a flag on `publish`. It reads them from the JSON the run
wrote, which is the only record of what was asked for and of what answered. The
record publishes the two as separate maps, `assigned_models` for the plan and
`models` for what was observed, and the review page shows both per report. A
slot nobody was observed running is published as unrecorded and named in
`models_unverified`, which the page says in one sentence, rather than being
filled in from the plan, and it withholds nothing. Any slot observed running a
model other than the one it was assigned makes the whole run unpublishable, the
reader and the citation workers included, and the refusal prints the engine's
own reason for it. Another version of the same model counts as another model.
Only a date or a `[1m]` ending on the assigned id does not.

The reader's model is published in two places, `generator.run.read` and
`ingest.ai_read`, each with the model observed and the model assigned as
separate fields. The observed one is left out when the run did not record it.

A core reviewer's own account of what it covered, the `coverage` key in its
`report.json` and `findings.json`, stays in the run folder. The bundle does not
copy it and no page shows it.

### Checks

```bash
python scripts/smoke_test.py          # pipeline and site data contract
python scripts/check_review_manifests.py
npm run check                         # site types
npm run check:schema                  # published provenance against the schema
npm run check:local                   # the local record validates, a paid one does not
npm run check:markdown
npm run check:attempts
npm run build
npm run check:pages                   # this and the two below read dist/
npm run check:punctuation
npm run check:rendered                # every bundle has a page, no .md link escaped
```

None of these touch the network or call a model. `check:local` is the one that
holds this route honest: it asserts that a record admitting a paid API key, or
naming anything but a human as the source of the decision, fails validation, and
that records from the retired panel still pass unchanged. CI runs the lot,
alongside a build that fails if a published bundle goes unrendered.

## Configuration

A local run has very little to configure, which is the point. The transport is
`claude-code`, the arm names which readers run, and `--reviewers` says how many
core reviewers to send in. The models are per slot rather than per review, with
defaults the engine owns and four flags on `peerreview review` to move them, and
the record reports the plan and the observation side by side.
Everything else that used to be a setting is now a property of the engine
release, and the release is identified in the record rather than described.

Each review records the engine package name and version, the hash of every
plugin and workflow file that did the work, the In Silico commit, the transport
and its authentication method, one row per agent with the model it was asked
for and the model it was observed running, and a hash of
the exact PDF bytes reviewed. The
[DOI](https://doi.org/10.5281/zenodo.21781895) identifies the software and the
hashes identify the run.

`schemas/review-provenance.schema.json` is the contract. A record from a plugin
run is `schema_version: 4` and carries a `generator` block. The retired panel's
records are `schema_version: 2`, and records written before versioning existed
are read as they are. All of them keep rendering, which is why no published
bundle had to be rewritten for any of this.

### Retired: configuration of the hosted panel

Model selection for the panel lived in `peerreview.toml`, and the panel was
held to In Silico's own profile in
[`journals/insilico.toml`](../journals/insilico.toml). `peerreview.toml` is gone
with the driver that read it, since the engine release that read its `[models]`
and `[agent_models]` tables no longer exists. The journal profile remains and
nothing on the current path reads it.

That path could also route every agent through one named model on OpenRouter.
It needed `OPENROUTER_API_KEY`, which is no longer read. Naming a model cleared
the `[models]` and `[agent_models]` tables, because those tables beat
`reasoning_model` and leaving them in place would have sent every agent to
OpenRouter asking for a Claude alias it does not serve.

## Manuscript text hierarchy

On the current path the engine's own `import` command reads the manuscript. It
takes the PDF `prepare` downloaded and writes a workspace holding the whole
paper as one Markdown file, `paper.md`, with one piece of it per numbered line,
a `map.json` recording each piece's lines, kind, section and page, and a
`manifest.json` digesting all of it. A reviewer reads that text and quotes it:
the engine finds the quote, records the line it reads on, and quarantines a
quote it cannot place or places twice, so a finding cannot cite a passage the
manuscript does not contain.

The import no longer hands that text straight to the panel. It writes a draft
and holds it there until the Read stage has been through it: a reader slot looks
at the page images, repairs an equation or a table the converter mangled,
describes every figure, transcribes a page the converter returned no text from
at all, and only then seals the folder. No reviewer may claim a slot before the
seal. Each row of `map.json` says where its words came from: `text` for the
converter's own layer, `ai-reconstructed` for a line the converter printed and a
model repaired, with the converter's reading kept beside it, and `ai` for words
no converter produced.

There is no setting that skips the stage. Every review of a PDF reads its pages,
because the converter's equations and tables are its reading of a picture of
them, a figure is a caption with nothing behind it, and a page the text layer
returns nothing from cannot be imported at all without a reader to transcribe
it. A sealed manuscript no page of which was read is reached two ways only: a
reader that failed twice, which the engine seals as converted and gives a
reason for, and an application's own source, which never went through a
converter. A local run therefore spends a reader slot, and `sealed-without-read`
in a record of a PDF review means the stage was attempted and failed.

The reader can also re-read a piece the converter labelled as the wrong kind, a
table emitted as a paragraph of run-together cells or an equation left in the
prose after it, as the several pieces the page actually prints. Each part keeps
the converter's whole reading of the piece it came out of, with which part of
how many it is, under `original.part` and `original.of`. Where the converter
emitted the debris of a displayed piece beside it, the edge of an equation or
the numbers off a chart's axis, the reader folds that piece into the one it is
debris of and the engine keeps its reading under `original.absorbed`. Where the
re-read wrote several parts, that fold is recorded on one of them, the part the
debris was printed as part of, because one fold is one fold. A prose part of a
re-read holds no model-written words: the reader names the spans to cut and the
engine cuts them, so the characters left on the line are the converter's own.

A piece can also leave the manuscript. A folded piece is in no document any
more, an equation the converter split in two is one piece again once the reader
merges the halves, and a piece the stage added can be withdrawn. The engine
counts the pieces of the sealed manuscript by what the reader did to each, under
`ai_read.actions`, and that count walks the documents, so none of those three is
in it. It counts them as they go instead, under `ai_read.gone`, keyed by
`absorbed`, `merged` and `withdrawn`, leaving out a key nothing happened under.
The two do not add up with each other: a fold moves a piece out of the first and
into the second, and `merged` is in both counting different things, the one
equation the reader wrote against the halves that went into it.

`publish` measures that workspace with no model and records what the reviewer
was handed: the character count, a hash of the converted text, how many lines
and how many mapped pieces it holds, the importer that produced them, and the
import's own account of the Read stage. That account is the reader's model and
how many pages it viewed, how many pieces came from each source, the lines a
model wrote rather than the converter, which of those lines came out of one
piece the converter had labelled as the wrong kind and how many pieces were
folded into each, how many pieces are no longer in the manuscript and why they
left it, the pages that reached the review only because a model read
them off the image, each with the lines of `paper.md` its transcription became,
and the reader's own free-text note on the document. The note is published
because what it holds is what nobody reading the text could work out, and it is
rendered as that model's account rather than as the authors' prose or a finding
of the review. The engine writes the field on every seal and leaves it empty
where the reader filed nothing, and an empty note is not published: a published
empty string would read as a model that had nothing to say about the paper. The
record also carries the engine's own name for how
the folder was sealed, `sealed-by-reader` or `sealed-without-read`, taken from
the run rather than worked out at publish time, and carried only where the run
is talking about the folder being published.

A manuscript an application composed from its own source is a third case. No
stage read a page, so the account reads `read: false`, and some of its pieces
can still be a model's work, a description of a figure or an equation the
application rebuilt. The engine refuses to write one of those unless the caller
names the model, and the record carries that name with how many pieces it wrote.
Those numbers go into
`manuscript_stats.md` and into `provenance.json` under `ingest`, which is where
a reader of a published review finds out whether a quoted line is the authors'
own words. They reach no prompt, because an agent handed "8.4 boosters per 1000
words" writes a finding about it.

### Retired: the four-source hierarchy

The hosted panel preferred the archive's official full text, in the order JATS
XML, archive HTML, validated PDF conversion, then OCR. Every candidate had to
contain the archive title and abstract and clear minimum length checks before a
model saw it, and the selected source and validation result were recorded in
provenance. JATS and HTML headings were source structure, and PDF or OCR section
guesses did not control prompt assembly.

The PDF converter is
[rustypaper](https://github.com/pgarrett-scripps/rustypaper), a per-platform
wheel with no Rust toolchain to install. The workflow pins its exact version.
OCR uses Poppler and Tesseract and runs only when the PDF conversion fails
validation.

```bash
uv pip install rustypaper
```

Every representation is measured deterministically and with no model:

| verdict | what happens |
|---|---|
| clean | nothing. No warning appears anywhere. |
| degraded | the run proceeds, the panel is told what the converter mangled, and the review page carries a note |
| broken | the runner tries the next source, then stops before review if none pass |

A final stop is a technical failure, never a desk rejection. On the retired
path the workflow exited 3, posted a note on the issue, and opened no pull
request. On the current path the engine command fails, and there is nothing to
hand over.

The prompt compression the hosted panel could switch on is gone from the engine.
It saved under a cent a review and it was not free: with compression on, that
panel's clarity reviewer reported grammatical errors three times on a paper
where the uncompressed run reported none, having read the compressor's work as
the authors' writing.

## Cost

A review costs nothing per run. It is generated on a Claude Code subscription
the editor already pays for, so the price of a review is subscription capacity
and the editor's own time rather than a dollar figure. A local record therefore
reports no cost at all. `total_cost_usd` is `null`, and the schema requires it to
be `null` rather than zero, because a zero would read as a measured free run.

The real limit is the subscription's rate and usage limits. Two core reviewers
is the default for that reason, and `--reviewers` is the knob that costs
capacity. The engine refuses an existing run directory, so a retry needs a new
folder and never silently doubles a run.

Reviews published on the retired hosted path do carry a per-agent dollar
breakdown in their `provenance.json`, measured at the time. A full round there
was 15 model calls, and a desk rejection ended the run before the other 14.

## First-time setup

- [ ] Sign in to the `claude` CLI on a subscription, then run
      `python scripts/local_review.py fingerprint` and check it reports a
      subscription login and no paid API key. A Claude subscription reports its
      API provider as `firstParty`, which is the subscription route and not a
      paid key
- [ ] Install an interpreter with `peerreviewagents` 0.10.0 importable
- [ ] Settings, Pages, Source: **GitHub Actions**
- [ ] Settings, Actions, Workflow permissions: **Read and write**, and allow PR
      creation
- [ ] Set `site` and `base` in [`astro.config.mjs`](../astro.config.mjs) to match
      where the site is served from

No repository secret is needed to review a paper any more. `ANTHROPIC_API_KEY`
and `OPENROUTER_API_KEY` are read by nothing in this repository and can be
removed from the repository secrets whenever you want to.
