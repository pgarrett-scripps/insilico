# What the panel looks for

The pipeline reads
[`journals/insilico.toml`](https://github.com/pgarrett-scripps/insilico/blob/main/journals/insilico.toml).
This page is the readable version. That file is the real instruction, and every
review records the commit it ran at.

## The five things, in order

The order is the point. It stops a well-written paper with an overreaching
conclusion from outscoring a plainly-written one that is right.

1. **Are the conclusions supported by the evidence?** The central question. A
   modest claim fully supported is better work than an important claim that is
   not. Reports must name which claim outruns its evidence.
2. **Is the method sound for the question asked?** Design, controls, statistics.
   A defensible but unusual choice is called unusual, not marked wrong.
3. **Can the work be checked and built on?** Scored on what the manuscript
   provides, not on what a referee assumes exists somewhere.
4. **What does it add?** Incremental is not a criticism. Unacknowledged
   duplication is.
5. **Is it clearly and honestly reported?** A weakness the authors flag
   themselves is not counted twice.

## What referees are told not to penalise

These are the failure modes a language model falls into by default.

- **Formatting, house style, word counts, reference style.** We have no house
  format, and another journal's word limit is a rule your preprint was never
  under.
- **Language fluency**, as distinct from clarity of argument.
- **Unfashionable topics, unfamiliar methods, small labs, unknown authors.**
- **Preliminary scope**, where the claims are scaled to match.
- **Being outside the referees' expertise.** That lowers confidence, and the
  report has to say so. It is not a reason to reject.

## Calibration

**Score the paper, not your memory of it.** On *Attention Is All You Need* the
panel returned a mean of 4.88. On an obscure TB preprint, it returned 2.5. Some
of that gap is real and some is very likely recognition. Familiarity is a reason
to re-check the reasoning against the text, not a reason to score high.

**Use the whole scale.** Left alone, LLM referees compress everything into 4s
and 5s, which makes a score meaningless.

## When a dimension doesn't apply

Every manuscript gets all five referees, and some contain nothing in a given
dimension. A qualitative interview study has no statistics to judge. Those
referees return **not applicable**, which is left out of the mean rather than
counted as a good score, and the page says how many referees the mean covers.

We measured the alternative. Forced to produce a number, the data-analysis
reviewer wrote that a paper had no statistical claims to evaluate and then
scored it 5 out of 5, the highest data-analysis score in the corpus. A forced
score is not neutral, it is generous.

n/a is not a quiet way of marking work down. Thin or missing evidence is a low
score. Only a dimension the paper contains nothing of gets n/a.

## What the panel cannot do

Referees are told to distinguish "this is unsupported" from "I could not verify
this", and to say which they mean.

| Limit | Consequence |
|---|---|
| Cannot run code | Reproducibility reflects what the paper *claims* about availability |
| Cannot execute experiments | Wet-lab claims judged on internal consistency and reporting |
| Cannot check derivations | Maths assessed for plausibility and presentation |
| Cannot see figures | Ingest is text-only. A claim resting on a figure is under-assessed |
| Search is not exhaustive | Absence of a literature hit is not evidence of novelty |

## Who does what

| Stage | Agents | Produces |
|---|---|---|
| Review | Two core reviewers by default, each reading the whole manuscript in isolation | One report per reviewer |
| Specialists | Statistics, Figures and tables, Methods and reporting, Citations, Numbers, Field context | 6 track reports, straight to the editor |
| Guards | The evidence guards, over every finding | A quote check per finding, and a count of what they held back |
| Editor | Editor | The decision letter, and the findings it kept |

The Field Context specialist queries arXiv, Semantic Scholar, PubMed and
bioRxiv live, so claims about prior work rest on search results rather than
recall. No agent argues with another. A core reviewer cannot see another core
reviewer's report, and a specialist reads for one thing only, so a concern two
of them raise is two independent reads rather than one read amplified by
agreement. The editor reads every report itself and decides what the review
says.

Each finding carries the track that raised it and the basis it rests on. The
guards check that a finding's quoted evidence really is in the manuscript, and
a finding whose quote cannot be matched is held back rather than published. A
review that lost a finding that way still publishes, and its page says how many
were held back.

Reviews published before November 2026 came from an earlier panel, which had a
desk screen, five named specialists and a recorded argument between an advocate
and a skeptic. A published bundle is never edited, so those reviews still carry
those documents and their pages name them as they are.

## Reviewing a revised draft

**Every review is independent.** A review of a revised draft asks exactly what
the first review asked: read this manuscript. No reviewer, no specialist and
not the editor either is told that an earlier review of the paper exists, shown
its own earlier report, or shown what changed. Within a review they still never
see each other's reports.

That is a correction, not an economy. Referees used to be handed their prior
critique and asked to rule on a revision, and a panel told it is judging a
revision is a panel given a reason to find progress. On a resubmission that was
byte-identical to the draft before it, one referee raised its score from 3 to 5
"because the revision successfully addresses the concerns", an audit described
an expanded methods section that was not in the paper, and the editor rejected
the manuscript for disregarding a review process nobody had gone through.

The editor used to carry the asks over instead, ruling on every issue of the
earlier review as persisting, resolved or unverified. That has gone the same
way, for the same reason. A ruling that an item was fixed, or that nobody could
tell, is a judgement about a review the panel making it never read, and the one
direction the engine could check it in covered a single case: the quoted text
still being there word for word.

So the paper's page lists every review of the paper by date, and the comparison
is the reader's to make from two decision letters published in full. That is
also what a reader should make of a concern raised twice. Each review is an
independent read of the paper as it stands, so a referee restating a concern is
not evidence the authors ignored it, and score movement between reviews
includes the resampling noise of a fresh panel.

An issue id belongs to the review that minted it. The id is the engine's own,
of the form `i03`, and this site publishes it unchanged rather than renumbering
it for the page, so the `i03` of a decision letter is the `i03` of the issue
list beside it. A second review of the same paper mints its own ids and matches
none of them to anything earlier.

Nothing is inferred about whether a draft changed. The archive's version number
decides which folder a review lands in, a second review of a version this site
has already reviewed has to be asked for outright and becomes another attempt
rather than an edit of the first, and the monthly scan compares each published
review's recorded manuscript SHA-256 against the file the archive serves now,
so a draft replaced in place is reported rather than missed. This pipeline
reviews whatever draft an archive serves it, and the authors have usually never
seen the decision letter.

### Why the panel does not receive response letters

A response letter gives the panel an account of the revision that may not match
the manuscript. In one test, a compliance auditor confirmed four claimed
changes and cited a statistical test it said appeared in a figure legend. The
test was not in the paper. The editor then changed the verdict on that invented
evidence. Without the letter, the same auditor evaluated all ten items against
the manuscript correctly.

The panel therefore receives the new draft and nothing written about it. If you
want a change noticed, put it in the manuscript.

If you think this page describes the wrong criteria, open an issue against
`journals/insilico.toml`. That is a more interesting argument and we would
rather have it in the open.
