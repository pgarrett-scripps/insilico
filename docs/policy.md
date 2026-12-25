# Editorial policy

## Standing

In Silico is an experiment in open machine-generated peer review. It is not
accredited, not indexed, and not a substitute for conventional peer review.
Do not cite an In Silico listing as evidence that a result is correct.

What the panel looks for, and what it cannot do, is under
[Criteria](criteria.md).

## Authority

**A person makes the decision. The panel advises.**

The panel writes the findings and the decision letter. Its editor agent also
judges, in words, how significant the paper is and how strong its evidence is.
It gives no score and does not say accept or reject.

A human editor then reads the run and chooses accept, minor revision, major
revision or reject. The review page names that editor.

We do not edit the panel's words. The decision binds nobody. Merging the pull
request is the decision to publish. The editor may decline to publish a review
that is incoherent, that misreads the paper badly enough to mislead, or that
came from badly converted text.

[Earlier reviews](criteria.md#earlier-reviews) were decided differently, and
their pages say so.

## What acceptance means

**In Silico accepts a paper whose decision is accept or minor revision, and
declines the rest.**

The editor knows this rule when choosing.

We say "declined" rather than "rejected" because most declined papers carry a
letter setting out what would fix them. Anyone can submit a preprint they did
not write, and we will not attach a permanent "rejected" to a stranger's work on
this evidence.

A review counts toward a paper's status only if the editor says so when
publishing it. Any other review is public but marked as an experiment. If
several count, the newest sets the status.

## Scope

**In scope.** Any original research manuscript, in any discipline, whose claims
a careful reader can evaluate from the manuscript and what it cites or deposits.
Empirical, theoretical, computational and methodological work all qualify, as do
negative results, replications and reanalyses. What matters is whether the
evidence can be checked, not the field.

**Out of scope.**

- **Anything where a wrong machine-generated review could affect patient care**:
  clinical trial reports, diagnostic or treatment guidance, dosing
  recommendations. This is the one hard line, and it is not about field: a
  computational paper that outputs a dosing recommendation is out, a
  clinical-adjacent methods paper that does not is in.
- **Work whose central evidence cannot be checked at all.**
- **Anything that is not a research manuscript.** Editorials, press releases,
  marketing, or text making no checkable claim.

The editor declines out-of-scope submissions without running the panel.

## Who may submit

Anyone may submit any public preprint, including one they did not write.

**Every review says which it was.** The form asks one question: are you an
author of, or affiliated with, this paper? Where the answer is no, the review
carries a notice that the authors did not request it and have not replied.
Older reviews say "solicitation unrecorded" rather than passing for requested.
We do not verify the claim, and we say we don't.

Submitting a rival's work to attach a public criticism to it is not a use we
support. An editor reads every submission before starting a run, and declines
any that reads as score-settling.

If you find an unrequested review of your work, you can
[request its removal](#removing-a-review).

## The desk

Two things happen before a review starts.

1. **A bot looks up the preprint** and posts its public metadata on your issue.
   It does not judge the paper.
2. **An editor reads the submission** and decides whether to start a run. No
   model screens submissions.

A run also stops if no text can be read from the paper's PDF.

### We do not screen for prompt injection

Our reviewers are all AI, so a hidden paragraph telling them to praise the paper
would reach every one of them. We do not look for hidden text. A scan we once
used accused honest authors and missed reworded attacks, so we removed it and
have not replaced it.

## Publication record and reproducibility

A published review contains the panel output described under
[Who does what](criteria.md#who-does-what), plus the decision letter. It also
contains `manuscript_stats.md`, which records counts over the text the panel
read so a reader can compare that text with the selected archive source.

Some of that text is not the authors' own. Before any reviewer sees a paper, a
model reads it against its page images: it repairs an equation or a table the
converter mangled, writes a description under every figure, and transcribes a
page the converter returned no text from at all. Those lines are quoted in the
letter like any other, so `manuscript_stats.md` names them. It says which model
read the pages, how many pieces came from the converter and how many from the
model, which lines the model wrote, and which pages reached the review only
because the model read them off the image, naming for each of those pages the
lines of the manuscript its transcription became. It also names the lines that
came out of a single piece the converter had labelled as the wrong kind, a table
emitted as a paragraph of run-together cells or an equation left in the prose
after it, which the model read as the pieces the page actually prints, and says
where such a line took in what the converter had emitted beside it as a piece of
its own. Where one of those parts is prose, the model wrote none of it: it named
the spans to cut and the engine cut them, so the words are the authors' as the
converter read them, and the page says so rather than listing the line as one a
model wrote. A review of a paper no model read says that instead, and says why.
Where a quoted line is one a model wrote, the letter says so under the quotation
rather than leaving an author to find out from the record.

Pieces also leave the manuscript, and the page counts those too. A piece the
converter emitted beside a displayed equation and the model read as part of it
is in no line of its own afterwards, the halves of an equation the converter
split are one piece again once the model puts them back together, and a piece
the stage added can be taken out again. The page counts the pieces of the sealed
manuscript by what the model did to each, and counts these separately as they
left it, saying why each one did. The two counts do not add up with one another
and the page says so, because a reader adding them and finding a disagreement
would have no way to tell which of the two was wrong. An author comparing the
reviewed text against their own PDF would otherwise find a heading of theirs
missing from it with no number anywhere saying it had gone.

The model that reads the pages may also leave a note on the document, and we
publish it. What a reading model learns from the page images is what no reviewer
can work out from the text: that the converter dropped a table, that two more
came out garbled, that a footnote letter on a sideways page is a best guess. The
note is printed under a label saying it is that model's account of the document,
not the authors' text and not a finding of the review, and it is published whole
rather than summarised by us.

Every review ships a `provenance.json`: the transport that ran it, one row per
agent with the model that agent ran on, the arm and workflow the run was asked
for, the PeerReviewAgents release with the hash of each plugin and workflow file
that did the work, the In Silico commit SHA, which stages reported and which
were retried, how many findings the guards held back, who made the decision, and
the resolved preprint metadata. A `manifest.json` fingerprints every artifact in
the bundle. You can re-run the panel yourself. Output will not be
identical, because the models are not deterministic, but the inputs are
disclosed.

A published bundle is never edited. Records use two coordinates. `v<N>` is the
manuscript version and `r<M>` is an independent review attempt of that version.
A same-version re-review creates a new attempt and does not inherit the earlier
attempt's decision.

No attempt is an input to any other. A
[review of a revised draft](criteria.md#reviewing-a-revised-draft) reads that
draft and nothing published about the paper before it, and every review of a
paper is listed on the paper's page by date. Every published review includes a
`round.json` record of the items it required, named by the ids its own decision
letter uses.

## Removing a review

Anyone who submitted the paper, or an author of the paper, can ask us to remove
the review. Comment on the review pull request or submission issue. Before
publication, we close it. After publication, we remove the review from the
site. No explanation is required.

## Conflicts and cost

The editor is one person. Reviews run on that person's Claude subscription, so
no review has its own bill, and usage limits decide how many can run. The editor
starts each one by hand. We do not promise a turnaround time, or that the
project will outlive its editor's interest in it.

## Data

We store the preprint URL and its public metadata, the review bundle, the GitHub
issue thread, and your reply if you send one. We never publish the PDF. A copy
stays in the run folder on the editor's own machine.

Paper text is sent to a third-party AI provider, currently Anthropic. Since we
only take already-public preprints, this should not come up.

## License

Reviews and site content are CC BY 4.0. Preprints stay under whatever license
their authors chose. We host none of them.
