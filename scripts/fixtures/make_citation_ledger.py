#!/usr/bin/env python3
"""Build the citation lane the engine itself writes with no route out.

The smoke suite needs a `citations/` folder that looks exactly like one a run
leaves, because the record builder and the published page read it. This used to
be written here row by row, which meant this repository's copy of a shape the
engine owns: the rows claimed line numbers of a `paper.md` that was never
converted, and the fields a release added arrived here only when somebody
noticed.

So the lane is run instead. `peerreviewagents.scripted_review` with
`offline=True` is the engine's own supported way to cover the lane: it hands
that one run an opener that fails every lookup the way a machine with no route
out fails, so nothing leaves this process, the lane ends in seconds rather than
waiting out its retry gaps, and what it writes is the folder a user offline or
behind a firewall gets. `docs/INTEGRATIONS.md` names that folder as the one to
render against.

What the lane says here, therefore, is that the references are *not checked*:
the four printed identifiers were never looked up successfully, which says
nothing at all about whether the works exist. `citations/stages.json` carries
`hosts_reached: false` with the engine's own sentence for why under
`unchecked_reason`, and the reading's `problems` lines say it in words. A
fixture whose references resolved would need lookup answers, and the engine has
no public way to supply them without a network.

The four in-text uses are the engine's own rows, placed by its own anchor rule
against the manuscript it converted. Three are judged and the fourth is left
owed on purpose, by the one citation worker this run plans, which is scripted
here rather than run by a model: an unfinished stage is reported beside the
findings and never as a reason to withhold the review, and a fixture where
every stage finished could not test that. Offline there is no stored source
text for any reference, so "cannot tell" is the only verdict the engine allows,
and it is the honest one.

`counts` reads the table back through `read_citation_ledger`, the public
reader, so the tallies every check compares against are the engine's reading of
the engine's own rows.

Running it:

    python3 scripts/fixtures/make_citation_ledger.py --out /tmp/ledger

It prints the tallies, the engine's summary line and every problem line, and
copies the two lane files out beside the run it built.
"""

from __future__ import annotations

import argparse
import atexit
import json
import shutil
import sys
import tempfile
import textwrap
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

from make_engine_rounds import pdf_bytes  # noqa: E402

# Where a run keeps the lane, from `docs/INTEGRATIONS.md`.
LEDGER_PATH = "citations/ledger.jsonl"
STATE_PATH = "citations/stages.json"
CACHE_PATH = "citations/lookups"

# The one citation worker this run plans. The engine names them `cite-1`,
# `cite-2`, and a one worker run has the first of them and no other.
WORKER = "cite-1"

# The arm that runs a citations lane at all, and the one track this run asks
# for. An arm with no citations specialist plans no workers and keeps no table.
ARM = "full-two-track"
TRACKS = ("citations",)

# How many of the four uses the worker answers, and with what. Offline the
# ledger holds no source text for any reference, and "cannot tell" is the only
# verdict the engine accepts for a row with none, as well as the only one that
# takes no quoted passage.
JUDGED = 3
VERDICT = "cannot tell"
NOTE = (
    "No source text was stored for this reference, because the lookups never "
    "answered, so the sentence cannot be judged against the work it cites."
)

# A phrase that is in the lane's folder and nowhere else in the run. The
# lookups cache of an offline run holds no fetched bodies, because nothing
# answered, but it does hold the receipts: one line per request with the URL
# the lane asked for. A check publishes this run and proves that none of the
# lane's own folder travels, and this is the string it looks for.
LOOKUP_PHRASE = "query.bibliographic=Cryostasis+artefacts"

TITLE = "Uniporter flux and what was cited for it"

# The manuscript, as pages of plain text. Four citing sentences and a reference
# list of four entries: one with a DOI, one with a DOI no agency would hold, a
# textbook with no DOI at all, and a journal article with none. Offline every
# one of them ends in the same state, and the four are kept as they are because
# the lane reads the printed fields off them either way, and a fixture with one
# reference could not carry a table of several.
BODY = (
    ("Results", (
        "Calcium entry through the uniporter saturates above two micromolar in "
        "isolated myocytes [1].",
        "The nucleolus has been modelled as a phase separated compartment [2].",
    )),
    ("Methods", (
        "Physiological constants were taken from the standard handbook [3].",
        "Tomography of mitochondria is prone to freezing artefacts [4].",
    )),
    ("References", (
        "[1] Okafor A, Beaulieu M. Mitochondrial calcium uniporter kinetics in "
        "cardiac myocytes. Journal of Cell Biology 2024. doi:10.1234/jcb.2024.0001",
        "[2] Lindqvist H. A phase separation model of nucleolar assembly. Cell "
        "Reports 2023. doi:10.5555/nucleolar-phase-2023-0002",
        "[3] Marchetti L. Handbook of quantitative cell physiology, third "
        "edition. Universitat Press 2019.",
        "[4] Sorensen K. Cryostasis artefacts in cryo-electron tomography of "
        "mitochondria. Ultramicroscopy 2022.",
    )),
)

# One built lane per process, by worker slot. Every check that wants a lane
# wants the same lane, and the run that writes it is an orchestrated run: once
# is enough, and twice would be the same bytes for a second few seconds.
_BUILT: dict[str, Path] = {}


def pages() -> list[list[str]]:
    """The manuscript's pages, one section to a page, wrapped to the column."""
    out: list[list[str]] = []
    head = [TITLE, ""]
    for heading, lines in BODY:
        page = list(head) + [heading, ""]
        head = []
        for line in lines:
            page += textwrap.wrap(line, width=78)
            page.append("")
        out.append(page)
    return out


def worker_script(slot) -> None:
    """The citation worker's seat, as a script: claim the batch, judge most of it.

    The worker claims every waiting use in one batch, answers all but the last
    and stops. The row it leaves is what makes the judge stage unfinished, and
    the model it passes is what the run records as the worker that ran, since a
    worker files no report and that call is the only place the run learns it.
    """
    batch = slot.claim_citation_batch(size=10, model=slot.model)
    claimed = list(batch.get("rows") or ())
    if len(claimed) <= JUDGED:
        raise SystemExit(
            f"the lane offered {len(claimed)} use(s) to judge, which is not more than "
            f"the {JUDGED} this fixture answers"
        )
    for row in claimed[:JUDGED]:
        slot.submit_citation_verdict(row_id=row["row_id"], verdict=VERDICT, note=NOTE)


def build_run(out: Path, slot: str = WORKER) -> dict:
    """Run the offline citations lane under *out*, and read it back.

    The run folder is the engine's: `scripted_review` converts the PDF, plans
    the arm, runs every seat and writes the review, with the citation worker
    driven by the script above and every other seat by the engine's own
    default. Nothing here writes a file inside it.
    """
    import peerreviewagents as engine

    out = Path(out)
    out.mkdir(parents=True, exist_ok=True)
    pdf = out / "cited.pdf"
    pdf.write_bytes(pdf_bytes(pages()))
    folder = out / "run"
    review = engine.scripted_review(
        pdf,
        folder,
        {slot: worker_script},
        arm=ARM,
        reviewers=1,
        tracks=list(TRACKS),
        citation_workers=1,
        offline=True,
    )
    whole = reading(folder)
    run = review.read()
    return {
        "run": str(folder),
        "review": str(folder / "review"),
        "pdf": str(pdf),
        "ran": list(review.ran),
        "status": run["status"],
        "publishable": run["publishable"],
        "counts": whole["counts"],
        "summary": whole["summary"],
        "problems": list(whole["problems"]),
        "stages": whole["counts"]["stages"],
    }


def _built_lane(slot: str = WORKER) -> Path:
    """The review folder of a lane built once in this process, under a temp root."""
    if slot not in _BUILT:
        root = Path(tempfile.mkdtemp(prefix="citation-lane-fixture-"))
        atexit.register(shutil.rmtree, root, True)
        build_run(root, slot)
        _BUILT[slot] = root / "run" / "review"
    return _BUILT[slot]


def fill(review: Path, slot: str = WORKER) -> tuple[dict, ...]:
    """Copy the built lane into *review*, and hand back the rows it holds.

    Everything the lane wrote lands where the run put it, under `citations/`:
    the table, the stage record, the lookups cache with the receipts of every
    request that failed, and the lock sentinels the engine holds the two files
    on. A caller that wants a run folder with a citation lane in it points this
    at the folder.

    Nothing is counted here. `read_citation_ledger` reads a run folder, and a
    folder with only a ledger in it is not one yet: a caller writes the run's
    own files and then asks `counts`.
    """
    lane = _built_lane(slot) / "citations"
    review = Path(review)
    for source in sorted(lane.rglob("*")):
        if not source.is_file():
            continue
        target = review / "citations" / source.relative_to(lane)
        target.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(source, target)
    return rows(review)


def rows(review: Path) -> tuple[dict, ...]:
    """Every row in the table under this review folder, in the order written."""
    text = (Path(review) / LEDGER_PATH).read_text(encoding="utf-8")
    return tuple(json.loads(line) for line in text.splitlines() if line.strip())


def counts(review: Path) -> dict:
    """The tallies the engine reads off the ledger written under this run folder.

    Through `read_citation_ledger`, the public reader, rather than off the rows:
    a fixture that counted itself would agree with itself no matter what the
    engine does with these rows, and agreeing with the engine is the whole point
    of the fixture.
    """
    return reading(review)["counts"]


def reading(review: Path) -> dict:
    """The public reader's whole reading of this run's citation ledger."""
    from peerreviewagents import read_citation_ledger

    return read_citation_ledger(Path(review))


def build(out: Path, slot: str = WORKER) -> dict:
    """Build the lane under *out* and copy the two lane files out beside it."""
    out = Path(out)
    built = build_run(out, slot)
    review = Path(built["review"])
    shutil.copyfile(review / LEDGER_PATH, out / "citation-ledger.jsonl")
    shutil.copyfile(review / STATE_PATH, out / "citation-stages.json")
    return built


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--out", required=True,
                        help="Directory the run and the two fixture files are written to")
    args = parser.parse_args(argv)
    built = build(Path(args.out).resolve())
    totals = built["counts"]
    for key in sorted(totals):
        print(f"{key:18} {totals[key]}")
    print("status   " + built["status"] + ", publishable " + str(built["publishable"]))
    print("summary  " + built["summary"])
    for line in built["problems"]:
        print("problem  " + line)
    print("stages   " + json.dumps(built["stages"]))
    return 0


if __name__ == "__main__":
    sys.exit(main())
