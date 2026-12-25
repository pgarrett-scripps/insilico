---
name: local-review
description: Generate an In Silico peer review locally on a Claude Code subscription and upload it as a pull request. Use when asked to review, referee or run the panel on a preprint given as an arXiv id, a bioRxiv or medRxiv DOI, an archive URL, or a local PDF.
---

# Generate a review locally

Produce one review of one preprint with the PeerReviewAgents engine, on this
machine, on the Claude Code subscription, and upload it as a pull request. The
route is run, read, decide, publish, upload. The user reads the review, makes
the decision and says yes to the upload. Merging the pull request is what
publishes the review on the site, and nothing here merges it.

No paid API key is involved at any point. Engine 0.10 is a Claude Code plugin:
the review runs as a headless Claude Code session on the signed-in
subscription, and the starter clears `ANTHROPIC_API_KEY` and
`ANTHROPIC_AUTH_TOKEN` from the environment it launches before it starts, so a
key that happens to be exported cannot pay for a review. Claude Code is the
only transport, there is no Codex path, and publish refuses a run whose
`protocol.json` names anything else. It also refuses a run where any agent ran
on another program or did not record which program ran it.

## What the engine actually runs

One review is several agents in one session, each pinned to a model by its own
agent file in the plugin:

- N core reviewers, two by default, reading the whole manuscript
  independently and writing up their findings separately
- six specialist readers, one dimension each: `stats`, `figures-tables`,
  `methods-reporting`, `citations`, `numbers`, `field`
- one editor agent, which pools every finding, rules on the ones a reviewer
  escalated, and writes the numbered issues the letter asks for
- a citation lane of worker slots, `cite-1` upward, which reads the reference
  list, looks each entry up and checks in-text uses against the source each one
  names. The workers write a ledger and no part of the review, so they are
  never counted among the readers, and a worker that ran a different model
  family is recorded as a problem rather than treated as a reason to withhold
  the review

There is no desk screen and no debate stage. Agents that share a model are not
independent corroboration of one another, and the published summary says so.

## What you need from the user

One paper, in any of these forms:

- an arXiv id, such as `2501.01234`
- a bioRxiv or medRxiv DOI, such as `10.1101/2026.03.12.711120`
- an archive URL for either
- a local PDF path

An arXiv id, a DOI or an archive URL is a permanent identity, and only those can
be published. A bare PDF names no revision, so a review of one lands in `runs/`
and is marked unpublishable. If the user has a PDF *and* an identifier, pass
both: the identifier is the identity and the PDF supplies the exact bytes.

Ask for the decision later, never now. You cannot choose it, and neither can the
engine.

## Step 1. The queue

Unless the user named a paper outright, start here: the papers waiting are the
open issues labelled `submission`, oldest first, and the editor picks one off
that list.

```bash
gh issue list --label submission --state open --json number,title,createdAt,body
```

Sort that by `createdAt` yourself and read the oldest first. Then, for the ones
you are listing, read the preview comment the submission workflow already
posted. It is the comment carrying the marker `insilico-submission-preview`, and
it holds the resolved metadata, the preprint link, the code link if one was
offered, the current draft and which drafts this repository has already
published a review of, so none of that has to be worked out again:

```bash
gh issue view <number> --json comments
```

If an issue has no preview comment, build the same table locally from its body
instead of guessing:

```bash
.venv/bin/python scripts/preview_submission.py --issue-body "<the issue body>"
```

Report the list to the user as one line per issue: the number, the date it was
opened, the title, the preprint link, and the code link or `no code`. Say which
ones already have a published review of the current draft, because those are not
waiting on anything. Then let the user pick one, or run the oldest if they say to
run the next one. Keep the issue number: step 9 comments on it.

## Step 2. Preflight

Run from the repository root:

```bash
.venv/bin/python scripts/local_review.py fingerprint
```

Use whichever interpreter has `peerreviewagents` 0.10.0 or newer importable. It
is often a virtual environment outside this checkout rather than the `.venv`
here, and the `peerreview` command used in step 4 is the console script beside
it. Ask the operator which interpreter that is rather than guessing.

Read the output. It prints the engine version, the fingerprint of the installed
engine, the fingerprint of the plugin and the hash of its review workflow, the
transport record, and whether `pdftotext` is on PATH. Stop and report if it
errors.

Two outside programs have to be there before step 3, and the preflight names
both. `claude` is the transport. `pdftotext` is Poppler, which the engine
converts the manuscript with, so a checkout without it fails inside the
engine's converter partway through a prepared run rather than up front:

```bash
pdftotext -v
```

Install Poppler if that prints nothing: `sudo apt install poppler-utils` on
Debian or Ubuntu, `brew install poppler` on macOS. Stop and report if the
preflight says either program is missing.

## Step 3. Prepare the paper

```bash
.venv/bin/python scripts/local_review.py prepare \
  --paper <id-or-doi-or-url> \
  --out runs/prepared-<short-slug> \
  --arm full-two-track \
  --reviewers 2
```

Add `--pdf <path>` when the user supplied the bytes. Add `--replace` only when
the user explicitly asks for a second review of a draft this repository has
already reviewed: without it, an already reviewed draft is refused, which is
the correct default.

This resolves the paper, downloads the exact PDF for that revision, hashes it,
and decides where a review of it belongs. It calls no model. The arm and the
reviewer count are recorded here so the plan and the run can be compared, and
the published record takes both from the run rather than from this plan. Read
the printed plan back to the user: the destination path, the draft number, the
attempt number, and whether this is a review of this draft or a re-review of a
draft already reviewed.

## Step 4. Review

One command. It imports the manuscript and runs the whole panel.

```bash
peerreview review \
  runs/prepared-<slug>/<fetched>.pdf \
  runs/<work> \
  --arm full-two-track \
  --reviewers 2 \
  --literature-cutoff <today, YYYY-MM-DD>
```

Use the `peerreview` console script from the environment in step 2. Calling it
by its full path, `<that environment>/bin/peerreview`, is the same command.

Both positionals are required and in this order: the manuscript PDF, then the
run folder to write. Every option belongs after `review`, because `peerreview`
itself carries no options and each command parses its own. The engine writes
two folders under the one you name: `<out>/manuscript`, the imported
manuscript, and `<out>/review`, the run. Add `--plugin-dir <path>` only when
the plugin is not where the installed engine expects it.

`scripts/check_skill_commands.py` parses every `peerreview` command on this
page against the engine's own parser, without executing any of them.

This is the only command that spends anything. Tell the user it is starting and
roughly how long it will take. Do not run it twice on the same output folder:
the engine refuses an existing run folder on purpose, so a retry needs a new
one.

A paper this repository has reviewed before is reviewed by exactly that command.
Every review reads the draft in front of it and no earlier review of the paper,
mints its own issue ids and writes its own letter, so there is no earlier bundle
to hand the engine and nothing to tell the panel about a review before this one.
The paper's page lists every review of it by date.

### Reviewing the code behind the paper

When a submission offered a code repository, or the user asks for the code to
be read, add `--code`:

```bash
peerreview review \
  runs/prepared-<slug>/<fetched>.pdf \
  runs/<work> \
  --arm full-two-track \
  --reviewers 2 \
  --literature-cutoff <today, YYYY-MM-DD> \
  --code 'https://github.com/<owner>/<name>'
```

One more lane joins the run and reads the paper's methods against the code,
quoting both sides. The engine takes its own snapshot of the code's text into
`<out>/code`, runs nothing in it, and skips files that look like they hold
secrets. The published record names the link and the exact commit the snapshot
was taken at, so a reader knows which code was reviewed.

Five rules, and none of them bends:

1. **The engine is the only thing that clones.** Do not run `git clone`,
   `curl` or `gh repo clone` on a submitted link, and do not go browsing in
   the snapshot folder. Pass the link to `--code` and let the engine fetch it.
2. **From a submission, only an `https://` link.** The submission preview
   prints the link it accepted. An SSH link, a `file://` URL and a local path
   are refused at submission, so there is nothing to pass on. A local folder is
   fine only when the user is reviewing their own code and names the path
   themselves.
3. **Never paste a link straight from the issue into a command.** The value in
   the issue is text a stranger wrote, and `--code` goes into a command this
   session runs. Take the link from the preview comment's "Code offered for
   review" row, which is the value `check_code_link` in
   `scripts/fetch_preprint.py` accepted, or run `preview_submission.py` on the
   body to get it. If you only have the raw body, pass it through
   `extract_code_link` and use what comes back. A link that function refused is
   not a link to work around, and a link holding a space, a newline, a quote, a
   `$`, a `;`, a query or a fragment is refused. Write it in the command as one
   single-quoted argument, exactly as it came back.
4. **The arm has to run specialists.** `--code` on `single`,
   `manuscript-only` or `reviewers-only` is refused by name. The default
   `full-two-track` runs them.
5. **Nothing of the snapshot is published but the lines a finding quotes.**
   The bundle carries the link, the commit and those lines. Do not paste code
   into the pull request or into your report to the user.

There is no `--provider`, no single `--model` and no policy flag. The engine
gives every slot a model of its own, and five flags move that plan:

- `--reviewer-models` takes `A,B,C`, the list the core reviewers are drawn
  from, in order, with reviewer `i` taking the `i`-th and wrapping round. The
  default is `claude-sonnet-5-6,claude-opus-5-6`.
- `--specialist-model` takes one id, the model every specialist runs. The
  default is `claude-sonnet-5-6`.
- `--editor-model` takes one id, the model the editor runs. The default is
  `claude-opus-5-6`.
- `--reader-model` takes one id, the model that reads the manuscript against
  its page images before any reviewer sees it, repairing the equations and
  tables the converter garbled and describing the figures. The default is
  `claude-sonnet-5-6`. There is no recorder model to set: the engine records
  the run in its own process, with no model behind it.
- `--citation-worker-model` takes one id, the model every citation worker runs.
  The default is `claude-haiku-5-5`, and
  `PEERREVIEW_CITATION_WORKER_MODEL` sets the same thing from the environment.

One more flag sizes the citation lane rather than moving a model:

- `--citation-workers` takes a whole number from 0 to 12, how many worker slots
  look the reference list up in parallel. The default is 4, and 0 turns the
  lane off, which is a run that checked no reference against an index. The
  published page says so in those words, because no lane is not the same claim
  as a lane that found nothing.

Pass them only when the user asks for a panel other than the default one:

```bash
peerreview review \
  runs/prepared-<slug>/<fetched>.pdf \
  runs/<work> \
  --arm full-two-track \
  --reviewers 3 \
  --reviewer-models claude-opus-5-6,claude-sonnet-5-6,claude-haiku-5-5 \
  --specialist-model claude-sonnet-5-6 \
  --editor-model claude-opus-5-6 \
  --reader-model claude-sonnet-5-6 \
  --citation-workers 4 \
  --citation-worker-model claude-haiku-5-5
```

A model this login cannot run is refused before the run starts rather than
quietly swapped, and nothing is spent on it.

What a slot was asked to run and what it was seen running are two different
facts, and they stay apart the whole way through. `protocol.json` records the
plan slot by slot, `runtime.json` records what the harness observed, and the
published record and the review page carry both, per report. A slot nobody was
observed running reads as unrecorded, never as the model it was assigned, and
that alone withholds nothing. If any slot was observed running a model other
than the one it was assigned, the engine reads the run as not publishable, and
the publish step refuses it in the engine's own words. That covers the reader
and the citation workers as well as the reviewers, and a newer or older version
of the same model is a different model. Only a date or a `[1m]` ending on the
assigned id is read as the same one.

Then write the readable reports, which costs nothing:

```bash
peerreview report runs/<work>/review
```

## Step 5. Read the review, then ask for the decision

Read `runs/<work>/review/REVIEW.md` yourself, and the `audit_<track>.md` file
of any specialist whose findings matter to the decision. Summarise for the
user: the editor agent's assessment, how many findings there are at each
severity, which ones a reviewer escalated and how the editor ruled on them, and
anything that looks wrong or unsupported. A review with no findings is a real
outcome, not a failed run. Say so plainly and go on to the decision.

Then ask the user for the decision. It is one of `accept`, `minor`, `major`,
`reject`. You may say which one the findings point toward and why, but the
choice is theirs, and the published record attributes it to a human editor. Do
not pick one on their behalf, and do not proceed without an answer.

The engine's editor agent records a judgement of its own, on significance and
strength of evidence. It is published, labelled as advisory, and it recommends
no decision. It is not an answer to this question.

Ask also whether this review should set the paper's editorial status. The
default is no. Agents wrote all of it, so by default it is published as an
experiment with a public record and no editorial weight, which is what
`baseline_eligible: false` means. Pass `--baseline-eligible` only if the user
says yes.

## Step 6. Write the bundle

```bash
.venv/bin/python scripts/local_review.py publish \
  --prepared runs/prepared-<slug> \
  --run runs/<work> \
  --decision <the user's answer> \
  --editor <the user's name or GitHub login> \
  --human-reviewed yes \
  --publish
```

`--editor` and `--human-reviewed` are required and have no defaults. `--editor`
names whoever read the run, because the attestation on the page is a claim
about a person. Pass `--human-reviewed yes` only after the user has read step
4's review and given a decision. Answering `no` and leaving off `--publish`
writes a rehearsal under `runs/rehearsal/` instead and prints the command that
opens it. It goes through every check publishing does, and it can never be
published without a fresh run of this command. `yes` without `--publish`, and
`no` with it, are both refused.

`--run` takes either the folder you gave the engine or the `review` folder
inside it. The manuscript workspace is found beside the run, and
`--workspace <path>` is only for a workspace that is somewhere else. The
workspace is what ties the run to the paper that was prepared: publish compares
the hash prepare took of the PDF against the hash the importer recorded, and
refuses when they differ.

Publish requires a run the engine itself reads as publishable, which is the
flag `read_run` sets and the reasons it lists beside it. A run that stopped part
way cannot become a bundle that looks whole, and a `blocked` run is refused with
the cause the run recorded. Nothing here reads the status word to decide, so a
refusal prints the engine's own reasons rather than a second copy of its rules.
Publish also requires every stage the arm asked for to have reported: a
specialist that never answered is refused by name, because a bundle saying six
specialist readers over such a run describes a reader that did not report.

A review that raised nothing publishes. Two reviewers and six specialists can
read a manuscript end to end and find nothing that has to be fixed before the
paper stands, and the engine finishes that run as
`complete-without-findings` with `review_guard_status: clean` and nothing
quarantined. The bundle says so in plain words, in the letter, the summary and
on the page. Do not re-run a review to try for findings.

The same status covers the opposite outcome, and the held-back count is what
tells them apart. A review the evidence guards emptied, where every finding the
reviewers raised failed its guard and was quarantined, is held back by the
engine with a reason naming how many it took, and publish prints that reason
and writes nothing. Such a review endorses none of its own work, which is a
different claim from a manuscript found sound, and the letter would tell the
authors the wrong one. Read the quarantined findings in `issues.json` before
deciding what to do next.

Add `--baseline-eligible` if the user said yes in step 5. When a submission
issue named a submitter, add `--submitter <login>` and, if that issue stated
whether they are connected to the paper, `--submitter-is-author yes` or
`--submitter-is-author no`. Leave all three off for a paper the editor picked up
themselves: the page then says nobody solicited the review, which is true.

This writes `summary.md`, `decision_letter.md`, `manuscript_stats.md`, one
`audit_<track>.md` per specialist reader copied out of the run,
`issues.json`, `round.json`, `provenance.json` (schema version 4) and
`manifest.json` into the destination from step 3. It refuses to overwrite an
existing bundle, and it prints which specialist readers wrote no report.

The bundle's `issues.json` is the review's items as data, beside the letter that
prints them. The ids in it are the engine's own, they are the numbers the letter
puts beside each request, and publish refuses a bundle whose issues file a reader
could not parse rather than letting the problem surface with the ids already
printed in a decision letter.

It also prints what the citation lane checked, each state with a number of its
own, and anything the lane did not finish, in the engine's own words. An
unfinished ledger does not hold the review back. The ledger itself stays in the
run folder and is not copied into the bundle, and neither is the lookups cache
under `citations/lookups/`: that cache is article text fetched from publishers,
the review rests on it only through the short passage quoted inside a verdict,
and a ledger row the citations specialist never wrote up is not a finding and
must not be published looking like one.

## Step 7. Check it, then ask before uploading

```bash
.venv/bin/python scripts/local_review.py upload \
  docs/reviews/<year>/<slug>/v<N>/r<M> --dry-run
```

This puts the bundle on a fresh copy of `main` in a temporary folder, installs
the site's packages there and runs every bundle and site check CI runs, the
build included. The one CI job it leaves to CI is the one that installs the
locked engine, which tests the environment and not the bundle. Nothing is
pushed, and it never touches this checkout, so the owner's uncommitted work can
stay where it is. It prints the branch, the files, the pull request text, and the name and address
the public commit will carry. Those are the display name and the noreply address
of the GitHub account `gh` is signed in to, never the local git identity.

If a check fails, read the error and report it. Do not edit the bundle, because
its manifest fixes every byte and an edited bundle is refused. Do not edit the
schema to make a bad record pass. If it warns that the GitHub account cannot
push, give the user the fix it prints. Do not switch accounts for them.

Then show the user the paper, the decision, and the name and address on the
commit, and ask whether to upload. The repository is public, so pushing makes
the whole review visible to anyone at once, before any merge, and deleting the
branch later does not take back what was seen. The decision they gave in step 5
is not an answer to this question. Do not go on without a yes.

## Step 8. Upload

```bash
.venv/bin/python scripts/local_review.py upload \
  docs/reviews/<year>/<slug>/v<N>/r<M>
```

It repeats every check, commits the bundle alone on a new `review/` branch,
pushes that branch, opens the pull request and prints its link. It refuses a
rehearsal, a bundle changed after publish wrote it, and an attempt `main`
already holds. A failure says what reached GitHub and what did not, and running
the same command again picks up where it stopped.

Never merge the pull request. Give the user the link and say that merging it is
what publishes the review. The bundle stays in this checkout as untracked files,
so after the merge the user removes that copy before pulling `main`.

## Step 9. Tell the submission issue

Only once the pull request exists, and only if this paper came off the queue in
step 1. Comment the link step 8 printed on the issue the paper came from, so
whoever submitted the paper can follow the review from their own issue. Write
the comment to a file first, three lines, the marker then the link then the
sentence:

```
<!-- insilico-local-review -->
A review of this paper is open as a pull request: <url>
Merging that pull request is what publishes the review.
```

```bash
gh issue comment <number> --body-file <the file you just wrote>
```

The marker line is there so a later review of the same paper can find this
comment and edit it instead of stacking another one, the same way the submission
preview finds its own. Do not close the issue and do not label it: that is the
editor's call, not yours.

## Rules

- Never invent the decision. The engine produces findings, severities and an
  advisory judgement, not a verdict. `provenance.generator.decision_source`
  records `human_editor`, and that has to stay true.
- Never run `upload` without `--dry-run` until the user has said yes to it, and
  never merge the pull request it opens.
- Never pass a paid API key, and never set `ANTHROPIC_API_KEY` or
  `OPENROUTER_API_KEY`. If the engine asks for credentials, stop and report it.
- Never edit a published bundle under `docs/reviews/`. A re-review is a new
  immutable attempt, which is what `--replace` and the `rN` folders are for.
- Never write or reword the reviewer's text. The documents are rendered from the
  saved engine output. If one reads badly, that is a finding about the engine.
- No em dashes and no semicolons in anything you write into the repository
  outside `docs/reviews/`. Reviewer output is exempt, since it is quoted rather
  than authored.
