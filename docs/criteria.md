# What the panel looks for

The criteria are the agents' own prompts, which ship with
[PeerReviewAgents](https://github.com/pgarrett-scripps/PeerReviewAgents). This
page is the readable version. Every review records the release it ran on.

## What the core reviewers ask

Two core reviewers each read the whole manuscript alone. They ask five
questions, in this order.

1. **Does the central claim follow from the data shown?**
2. **Is a control or comparison missing** that the claim needs?
3. **Is another explanation left open?**
4. **Does the main result survive the obvious analysis choice** going the other
   way?
5. **Does anything in the paper contradict the central claim?**

A limitation the authors admit lowers the severity of a problem and is not a
problem in itself. There is no quota, so a reviewer who finds nothing says so.

## What the specialists ask

Six specialists each read the whole manuscript for one thing.

| Specialist | Question |
|---|---|
| Statistics | Is the inference valid for this design? |
| Figures and tables | Does each display show what the text says it shows? |
| Methods and reporting | Could a reader repeat the work from what is written? |
| Citations | Does each cited work exist, and does it support its sentence? |
| Numbers | Do the paper's own numbers agree and add up? |
| Field context | Does it have the controls, validation and metrics this kind of study owes? |

If the submission links to public code, one more specialist compares the methods
section with what the code does.

## How problems are reported

Each problem has a severity.

- **Major** undermines a central claim as stated.
- **Moderate** needs work before the claim stands as written.
- **Minor** would improve the paper.

Major and moderate problems are **required changes**. Minor ones are
**suggestions**. The editor agent joins findings about the same problem into one
issue and lists the issues in the order it would fix them. None is left out to
keep the list short.

A finding that quotes the paper must quote it exactly. The engine checks each
quote against the manuscript and holds back a finding whose quote does not
match. The review page says how many were held back.

There are no scores. The editor agent also gives a short judgement, in words, on
the significance of the paper and the strength of its evidence. That judgement
is advice. [A person makes the decision](policy.md#authority).

## What the panel cannot do

| Limit | Consequence |
|---|---|
| Cannot run code | Linked code is read, never run |
| Cannot repeat experiments | Lab work is judged on what the paper reports |
| Cannot prove a derivation | Equations are read, not formally checked |
| Reads plots by eye | A value read off a plot is a judgement, not a measurement |
| Opens only some pages as images | Reviewers have a limited number of tool calls and choose which figures to look at |
| Searches little of the literature | A missing search result is not evidence of novelty |

Before the review, a reader model looks at every page image, repairs equations
and tables, and writes a description of each figure. The core reviewers and
every specialist except Citations can also open a page image themselves. The
Citations specialist and the editor agent work from text alone.

## Who does what

| Stage | Who | Produces |
|---|---|---|
| Read | A reader model | The manuscript text, with figures described |
| Review | Two core reviewers | Findings |
| Specialists | Six specialists, plus one for linked code | Findings and one report each |
| Guards | Code, not a model | A quote check on every finding |
| Editor | An editor agent | The decision letter and its judgement |
| Decision | A person, after reading the run | Accept, minor revision, major revision or reject |

The reviewers never see each other's reports. The editor agent reads all of
them.

## Reviewing a revised draft

**Every review is independent.** A review of a revised draft asks what the first
one asked: read this manuscript. No agent is told that an earlier review exists.

The paper's page lists every review by date, and comparing them is up to the
reader. A concern raised twice is not evidence that the authors ignored it, and
two reviews of the same draft can differ. Issue ids such as `i03` belong to one
review and do not carry over to the next.

### Why the panel does not receive response letters

A response letter says what changed, and the manuscript may not agree. The panel
judges the manuscript alone. If you want a change noticed, put it in the
manuscript.

## Earlier reviews

Reviews marked "Earlier panel" were made in September 2026 by a process we no
longer use.

- **A model chose the decision.** On current reviews a person does.
- **Five referees scored the paper from 1 to 5.** Their pages show the mean
  scaled to 100. Two reviews also have a readiness score out of 100. Current
  reviews have no scores, so the two kinds cannot be compared by number.
- **The panel had other stages**, including a desk screen and a debate between
  an advocate and a skeptic.
- **Nobody recorded who asked for the review** on some of them. Those say
  "solicitation unrecorded".

We never edit a published review, so these keep their scores and documents.

If you think the panel uses the wrong criteria,
[open an issue](https://github.com/pgarrett-scripps/insilico/issues).
