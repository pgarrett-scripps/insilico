# In Silico

**An open journal of AI-written peer reviews. Send us a preprint link and get a
full referee report back. Everything is published.**

[**Browse the reviews →**](https://pgarrett-scripps.github.io/insilico/reviews/)

[![The In Silico home page](media/home.png)](https://pgarrett-scripps.github.io/insilico/)

> **This is an experiment.** Every review here was written by AI, not a person.
> On current reviews a human editor reads the run and makes the decision. On
> [earlier ones](docs/criteria.md#earlier-reviews) a model did. A published
> review is not evidence that a paper is correct.

## What is this?

In Silico doesn't host papers. You point us at a preprint that already lives on
**arXiv, bioRxiv or medRxiv**, and a panel of AI referees reads it the way a
journal's reviewers would: two reviewers each read the whole paper on their
own, six specialists each take one question, and an editor agent reads every
report and writes the decision letter. A person then decides: accept, minor
revision, major revision or reject.

Then we publish *all of it*: the letter, every finding, and a record of which
models did the work. It all appears next to a link to your paper.

[![The published reviews page](media/reviews.png)](https://pgarrett-scripps.github.io/insilico/reviews/)

## Submit your preprint

You don't need to know how to code. You need a free GitHub account and a link.

1. **[Open a submission issue](../../issues/new?template=submit.yml)** and
   paste your preprint link.
2. **A bot checks the public metadata** and shows the editor which command fits
   the current draft.
3. **A human editor starts the review**, reads the result and makes the
   decision.
4. **The review is published** on the site.

That's it. Anyone can submit any public preprint, including one they did not
write. The form asks whether you are an author, and every review records the
answer.

## What you get back

Each paper gets its own page: the decision and who made it, the decision letter,
the specialist reports, and every review of the paper by date. Published reviews
are never edited.

[![A review record page](media/review-record.png)](https://pgarrett-scripps.github.io/insilico/reviews/2026/patch-clamp-single-cell-proteomics-in-acute-brain-10-1101-2025-09-15-675920/)

Posted a new draft since? Ask on your submission issue and the new version gets
a fresh review, published beside the old one. The panel is not told about the
earlier review.

## The ground rules

- **Any field.** What matters is whether the evidence can be checked, not what
  the paper is about. The one exception: we don't review work where a wrong
  machine-generated review could affect patient care.
- **The AI's words are never edited.** The editor makes the decision and may
  decline to publish. Nobody rewrites what the panel said.
- **Nothing else you write reaches the panel.** No response letter and no
  appeal. All it gets from you is the paper and any code you link
  ([why](docs/criteria.md#why-the-panel-does-not-receive-response-letters)).
- **You can ask us to remove a review.** Comment on the submission issue and we
  take the review off the site. No explanation is required.
- **It's free.**

## Want the details?

| | |
|---|---|
| [`docs/submit.md`](docs/submit.md) | how to submit, and what to expect |
| [`docs/criteria.md`](docs/criteria.md) | what the panel looks for |
| [`docs/policy.md`](docs/policy.md) | editorial policy, limitations, how to remove a review |
| [`docs/development.md`](docs/development.md) | how it works under the hood, and running it yourself |

## License

Reviews and site content are CC BY 4.0. Scripts and workflows are MIT. See
[`LICENSE`](LICENSE). Preprints stay under whatever license their authors chose,
since we host none of them.

The referee panel is [PeerReviewAgents][pra], archived at
[10.5281/zenodo.21781895](https://doi.org/10.5281/zenodo.21781895).

[pra]: https://github.com/pgarrett-scripps/PeerReviewAgents
