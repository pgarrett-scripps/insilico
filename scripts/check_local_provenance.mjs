#!/usr/bin/env node

// The provenance file carries two record shapes. This checks the one the
// published corpus cannot: a review generated locally by the plugin inside
// peerreviewagents 0.10, which does not exist in docs/reviews yet, and the
// older records the schema has to keep accepting.
//
// The point of the version gate is that neither shape can be satisfied by
// filling the other one's fields with zeros. So these assertions are mostly
// about what the schema REFUSES. A version 4 record with no generator block,
// one admitting a paid API key, one naming a single model over a panel of
// agents that each ran on their own, or one whose stage ledger says a reader
// never reported, is the exact thing that must not be publishable, and a schema
// that accepted it would quietly let an overstated bundle onto the site.

import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { assertValidProvenance } from "../src/lib/reviewSchema.js";

const HASH = "a".repeat(64);
const PLUGIN_HASH = "b".repeat(64);
// The one file that holds the panel's decisions in engine 0.10. The release
// before it kept them in a workflow document, and that document's digest was
// recorded here under workflow_sha256, which nothing writes any more.
const ORCHESTRATOR_HASH = "c".repeat(64);
const AGENTS_HASH = "e".repeat(64);

const TRACKS = [
  "stats",
  "figures-tables",
  "methods-reporting",
  "citations",
  "numbers",
  "field",
];

// The cite-N slots the citation lane runs. They fetch lookups and record rows,
// they write no part of the review, and they are deliberately absent from the
// model tables below: those tables answer who read the manuscript.
const CITATION_WORKERS = ["cite-1", "cite-2"];

// One reference of each state the ledger can hold, and four in-text uses with
// one left unjudged. The numbers are the engine's own, taken from a ledger its
// writer filled, and the Python suite asserts them against a real run.
function citations(overrides = {}) {
  return {
    enabled: true,
    complete: false,
    stages_done: false,
    // The lookups reached a host and some of them answered, which is what
    // makes the one reference that could not be checked a reference the lane
    // tried. A lane that reached nothing says so instead, and the record below
    // covers that run.
    hosts_reached: true,
    counts: {
      references: 4,
      resolved: 1,
      not_found: 1,
      not_located: 1,
      could_not_check: 1,
      no_lookup: 0,
      damaged_dois: 0,
      repaired_dois: 0,
      candidates: 0,
      errors: 0,
      unresolved: 0,
      mismatched: 0,
      retracted: 0,
      with_source_text: 1,
      with_abstract: 1,
      with_full_text: 0,
      uses: 4,
      uses_unmatched: 0,
      uses_judged: 3,
      supported: 1,
      partly_supported: 0,
      not_supported: 0,
      cannot_tell: 2,
      uses_unjudged: 1,
      lookups: 15,
      unreadable_rows: 0,
    },
    problems: [
      "1 reference(s) could not be checked because the lookups did not answer, which says nothing about whether they exist",
      "1 reference(s) are listed in neither Crossref nor Europe PMC, and much of the literature is in neither, so this is weak evidence about the references themselves",
      "1 of 4 in-text citation uses were never judged against the source",
    ],
    summary:
      "4 references: 1 resolved, 0 with a metadata mismatch, 1 with an unregistered DOI, 1 not located in either index, 1 could not be checked, 0 never looked up, 0 retracted. 4 in-text uses, 3 judged (1 supported, 0 partly, 0 not supported, 2 cannot tell).",
    workers: [...CITATION_WORKERS],
    ...overrides,
  };
}

// The code lane, for a run given a repository to read. The clone is the
// engine's own and read-only, and what the record carries about it is where the
// code came from, which revision, how much of it was copied and how much of
// that copy was opened. The copy itself is on the machine that ran the review
// and is published nowhere, so no field here names it.
function code(overrides = {}) {
  return {
    reviewed: true,
    kind: "git-clone",
    source: "https://github.com/fixture-lab/widget-pipeline",
    commit: "d".repeat(40),
    branch: "main",
    dirty: false,
    files_in_snapshot: 12,
    files_skipped: 3,
    opened: 4,
    searches: 6,
    // The copy held all of the program source, and the two data files the
    // repository ships were both listed, one of them fetched, and that one was
    // small enough to come back whole.
    source_cut: 0,
    data_listed: 2,
    data_fetched: 1,
    data_partial: 0,
    data_refused: 0,
    data_bytes: 4096,
    files_opened: [
      "analysis/pipeline.py",
      "analysis/thresholds.py",
      "README.md",
      "tests/test_pipeline.py",
    ],
    ...overrides,
  };
}

// How much of the code check happened, for a run whose check read every finding
// it was handed. The answers themselves are in the issues document and not
// here. This block exists for the runs the fixtures below cover: a stage that
// answered nothing, and a stage that stopped part way, both of which the engine
// publishes as complete with a table of zeroes.
function codeCheck(overrides = {}) {
  return {
    silent: false,
    incomplete: false,
    cap: 12,
    checked: 6,
    not_checked: 0,
    over_cap: 0,
    ...overrides,
  };
}

// Exported for scripts/check_review_pages.mjs, which renders one.
export function localRecord(overrides = {}) {
  return {
    schema_version: 4,
    generated_at: "2026-11-12T00:00:00+00:00",
    pipeline: { version: "0.10.0", sha: "" },
    insilico: { sha: "0".repeat(40) },
    generator: {
      kind: "local-claude-code-plugin",
      engine: { name: "peerreviewagents", version: "0.10.0" },
      engine_fingerprint: {
        algorithm: "sha256",
        file_count: 58,
        sha256: HASH,
        source: "run_manifest",
        matches_installed_engine: true,
      },
      plugin: {
        fingerprint: {
          algorithm: "sha256",
          file_count: 16,
          sha256: PLUGIN_HASH,
          source: "run_manifest",
        },
        // The agent definitions, hashed apart from the plugin tree they sit
        // beside: the plugin says which skills a session loaded and these say
        // what each seat of the panel was told to do.
        agents: {
          algorithm: "sha256",
          file_count: 14,
          sha256: AGENTS_HASH,
          source: "run_manifest",
        },
        orchestrator_sha256: ORCHESTRATOR_HASH,
        workflow_version: "plugin-two-track-v1",
        finding_schema_version: "review-finding-v4",
        matches_installed_plugin: true,
        matches_installed_agents: true,
      },
      transport: {
        provider: "claude-code",
        executable: "claude",
        version: "2.1.322",
        billing_policy: "claude-subscription-v1",
        login_verified: true,
        verified_by: "run_startup_probe",
        verified_at: "2026-11-12T09:14:02+00:00",
        paid_api_key_used: false,
      },
      // One row per seat, as engine 0.10 reports them. Each carries two token
      // numbers under their own names: everything the seat spent, and the
      // largest its context ever was. A seat that answered nothing says so in
      // `ending` with the runner's own sentence in `detail`, which is the only
      // place a reader learns why.
      agents: [
        {
          slot: "reviewer-1",
          role: "reviewer",
          track: "body",
          attempt: 1,
          tool_calls: 18,
          model: "claude-sonnet-5-6",
          assigned_model: "claude-sonnet-5-6",
          state: "done",
          ending: "answered",
          tokens_cumulative: 142000,
          tokens_peak_context: 61000,
          findings: 12,
          none_found: false,
        },
        {
          slot: "audit-stats",
          role: "specialist",
          track: "stats",
          attempt: 1,
          tool_calls: 9,
          model: "claude-sonnet-5-6",
          assigned_model: "claude-sonnet-5-6",
          state: "done",
          ending: "answered",
          tokens_cumulative: 58000,
          tokens_peak_context: 31000,
          findings: 4,
          none_found: false,
        },
        {
          slot: "audit-field",
          role: "specialist",
          track: "field",
          attempt: 1,
          tool_calls: 2,
          model: "claude-sonnet-5-6",
          assigned_model: "claude-sonnet-5-6",
          state: "done",
          ending: "over the token ceiling",
          detail: "the seat reached its token ceiling before it filed a report",
          tokens_cumulative: 94000,
          tokens_peak_context: 47000,
          findings: 0,
          none_found: false,
        },
        {
          slot: "editor",
          role: "editor",
          attempt: 1,
          tool_calls: 6,
          model: "claude-sonnet-5-6",
          assigned_model: "claude-sonnet-5-6",
          state: "done",
          ending: "answered",
          tokens_cumulative: 71000,
          tokens_peak_context: 44000,
        },
        {
          // The recorder of engine 0.10 is the orchestrator itself rather than
          // an agent of its own, and the run reports it with that ending.
          slot: "recorder",
          role: "recorder",
          attempt: 1,
          state: "done",
          ending: "in process",
        },
        {
          slot: "cite-1",
          role: "citation-worker",
          track: "citation-worker",
          attempt: 1,
          tool_calls: 5,
          model: "claude-haiku-5-5",
          assigned_model: "claude-haiku-5-5",
          state: "done",
          ending: "answered",
          tokens_cumulative: 23000,
          tokens_peak_context: 12000,
        },
      ],
      input: {
        kind: "doi",
        identifier: "10.1101/2026.03.12.711120",
        sha256: HASH,
        bytes: 1024,
        local_file: false,
        workspace_manifest_sha256: HASH,
      },
      run: {
        directory: "runs/local/2026/fixture-paper/review",
        arm: "full-two-track",
        provider: "claude-code",
        workflow_version: "plugin-two-track-v1",
        finding_schema_version: "review-finding-v4",
        reviewers: 3,
        specialist_tracks: TRACKS,
        reviewer_models: ["claude-sonnet-5-6", "claude-opus-5-6", "claude-haiku-5-5"],
        models_unverified: [],
        paper_id: "fixture-paper",
        claude_code_version: "2.1.322",
        status: "complete",
        publishable: true,
        findings_source: "issues",
        review_guard_status: "clean",
        completeness: {
          required: ["reviewer-1", "reviewer-2", "reviewer-3", ...TRACKS, "editor"],
          reported: ["reviewer-1", "reviewer-2", "reviewer-3", ...TRACKS, "editor"],
          missing: [],
          none_found: ["numbers"],
          editor_accepted: true,
          attempts: { "reviewer-1": 1, "audit-stats": 2 },
          retried: ["audit-stats"],
        },
        // What the review asks for, counted off the issues the editor wrote.
        // The ledger's own total stays in findings_delivered: 53 findings
        // pooled into 11 issues, of which 7 are required changes and 4 are
        // suggestions.
        issues: 11,
        required: 7,
        suggestions: 4,
        issues_source: "editor",
        issues_schema_version: "review-issues-v4",
        escalated_in_bundle: 4,
        findings_delivered: 53,
        findings_submitted: 53,
        quarantined_findings_count: 0,
        escalated_count: 4,
        findings_by_track: { stats: 9, citations: 7 },
        wall_seconds: 246.5,
        tokens_cumulative: 636299,
        // The Read stage of this run, as the engine reports it: a reader that
        // did its work, so nothing on the page warns about the text the panel
        // was handed.
        read: {
          reader_failed: false,
          sealed: true,
          model: "claude-opus-5-6",
          attempts: 1,
          pages: 4,
          pages_viewed: 4,
          actions: 24,
          tool_calls: 11,
        },
        errors: [],
        problems: [
          "1 reference(s) could not be checked because the lookups did not answer, which says nothing about whether they exist",
        ],
        citations: citations(),
        code: code(),
        code_check: codeCheck(),
      },
      advisory_verdict: {
        significance: "moderate",
        strength_of_evidence: "moderate",
      },
      decision_source: "human_editor",
      attestation: {
        locally_generated: true,
        human_reviewed_before_merge: true,
        rehearsal: false,
        editor: "fixture-editor",
        statement:
          "This review was generated locally on a Claude Code subscription, with no paid API key in the path.",
      },
    },
    review: {
      id: "docs/reviews/2026/fixture-paper/v1/r1",
      manuscript_version: 1,
      attempt: 1,
      kind: "review",
      lifecycle: "active",
      baseline_eligible: false,
      route: "v1/r1",
    },
    provider: "claude-code",
    models: {
      "reviewer-1": "claude-sonnet-5-6",
      "audit-stats": "claude-sonnet-5-6",
      editor: "claude-sonnet-5-6",
      recorder: "claude-haiku-5-5",
    },
    assigned_models: {
      "reviewer-1": "claude-sonnet-5-6",
      "audit-stats": "claude-sonnet-5-6",
      editor: "claude-sonnet-5-6",
      recorder: "claude-haiku-5-5",
    },
    decision: "major",
    desk_rejected: false,
    round: 1,
    // What the panel was handed, and how much of it a model wrote rather than
    // the converter. A record that counted the text without naming the lines a
    // model wrote would describe a review of a document it never described.
    ingest: {
      format: "markdown",
      tool: "peerreviewagents import_paper",
      base_schema_version: "paper-base-v2",
      ai_read: {
        read: true,
        reader_model: "claude-opus-5-6",
        reader_model_assigned: "claude-opus-5-6",
        reader_slot: "reader",
        attempt: 1,
        pages: 4,
        pages_viewed: 4,
        actions: { repaired: 1, confirmed: 18, merged: 0, described: 1, added: 2, reread: 2 },
        // The pieces that are no longer in the manuscript, which the count
        // above cannot hold: it walks the pieces the sealed documents have.
        // One heading was folded into the equation it was the edge of, and one
        // piece this stage added was taken back out. Nothing was merged, so
        // there is no key for it.
        gone: { absorbed: 1, withdrawn: 1 },
        tool_calls: 11,
        // The reader's own account of the document, which the record carries
        // because what it holds is what nobody reading the text could work
        // out. It is published as that model's account rather than as the
        // authors' prose or a finding of the review.
        note: "The equation on page 3 came through as one paragraph with the sentence after it. Page 4 converted to nothing and was read off the image.",
        lost_pages: [
          {
            page: 4,
            words: 0,
            pieces: 2,
            added: [
              { document: "paper.md", lines: [21, 21] },
              { document: "paper.md", lines: [23, 23] },
            ],
          },
        ],
      },
      manuscript_state: "sealed-by-reader",
      pieces_per_source: { text: 19, ai: 1, "ai-reconstructed": 2 },
      source_values: {
        text: "the converter's own text layer",
        ai: "written by a model reading the page image",
        "ai-reconstructed": "a model's repair of a line the converter misread",
      },
      model_written: [
        {
          document: "paper.md",
          lines: [21, 21],
          kind: "figure-description",
          source: "ai",
          page: 3,
        },
        // The two lines the reader read one piece of the converter's as, which
        // it had labelled as a paragraph: the equation it prints and the
        // sentence that follows it. The pair of numbers is the whole fact, and
        // the count of absorbed pieces says that the edge of the equation,
        // emitted beside it as a piece of its own, went in here and is in the
        // manuscript nowhere else.
        {
          document: "paper.md",
          lines: [23, 23],
          kind: "equation",
          source: "ai-reconstructed",
          page: 3,
          part: 1,
          of: 2,
          absorbed: 1,
        },
        {
          document: "paper.md",
          lines: [25, 25],
          kind: "paragraph",
          source: "ai-reconstructed",
          page: 3,
          part: 2,
          of: 2,
        },
      ],
    },
    panel: [],
    total_cost_usd: null,
    errors: [],
    preprint: {
      url: "https://www.biorxiv.org/content/10.1101/2026.03.12.711120v1",
      source: "biorxiv",
      title: "Fixture paper",
    },
    ...overrides,
  };
}

function rejects(record, why) {
  assert.throws(() => assertValidProvenance(record, "fixture"), /invalid review provenance/, why);
}

function accepts(record, why) {
  assert.doesNotThrow(() => assertValidProvenance(record, "fixture"), why);
}

// The shape the local generator writes is publishable.
assertValidProvenance(localRecord(), "fixture");

// A record claiming to be local without saying how it was produced is not.
const noGenerator = localRecord();
delete noGenerator.generator;
rejects(noGenerator, "a version 4 record must carry a generator block");

// The whole point of the retirement. A record that admits a paid key is not a
// local subscription review and cannot pass as one.
const paid = localRecord();
paid.generator.transport.paid_api_key_used = true;
rejects(paid, "a paid API key must not validate as a local review");

// Where the transport claim came from. The run's own start-up probe is the only
// source: the engine proves a Claude Code session loaded the plugin and
// connected the MCP server before it spends anything, and writes that proof
// into startup.json. The publish-time probe asked the installed CLI who was
// logged in at the moment the bundle was written, which is a fact about the
// publishing machine, and the engine exposes no authentication status to ask.
const probed = localRecord();
probed.generator.transport.verified_by = "publish_time_probe";
rejects(probed, "a login read on the publishing machine does not describe the run");

const confirmed = localRecord();
confirmed.generator.transport.verified_by = "run_billing_confirmation";
rejects(confirmed, "a login read from a file the engine never writes is not a source");

const unprobed = localRecord();
delete unprobed.generator.transport.verified_by;
rejects(unprobed, "a record must say where the transport claim was read");

const undated = localRecord();
delete undated.generator.transport.verified_at;
rejects(undated, "a record must say when the run's probe ran");

// This path publishes Claude Code runs only, and every claim the bundle makes
// about how the review was paid for is a claim about a Claude subscription.
const otherTransport = localRecord();
otherTransport.generator.transport.provider = "codex";
rejects(otherTransport, "a run on another transport must not carry the subscription claim");

const otherRunTransport = localRecord();
otherRunTransport.generator.run.provider = "codex";
rejects(otherRunTransport, "the run's own transport is checked as well as the record's");

// The engine offers an advisory judgement and recommends no verdict, so nothing
// else may be named as the author of the decision.
const machineDecision = localRecord();
machineDecision.generator.decision_source = "engine";
rejects(machineDecision, "only a human editor may be recorded as deciding");

// The judgement itself is published rather than discarded, so the record has to
// carry it even when the arm produced an empty one.
const noJudgement = localRecord();
delete noJudgement.generator.advisory_verdict;
rejects(noJudgement, "a record must carry the engine's advisory judgement");

// A model reads the manuscript against its page images before any reviewer sees
// it, and some of the lines the review quotes are lines that model wrote. The
// record has to say so, in all four parts: the shape of the folder, the
// stage's own account, the count by source and the lines themselves.
for (const name of [
  "base_schema_version",
  "ai_read",
  "pieces_per_source",
  "model_written",
]) {
  const missing = localRecord();
  delete missing.ingest[name];
  rejects(missing, `a record must say ${name} about the text its panel read`);
}

// The model observed and the model assigned are two facts. A session that never
// named its model leaves the first unknown, and the record still names the plan.
const unobservedReader = localRecord();
delete unobservedReader.ingest.ai_read.reader_model;
accepts(unobservedReader, "a reader whose model was not observed is published as unknown");

const unnamedReader = localRecord();
delete unnamedReader.ingest.ai_read.reader_model_assigned;
rejects(unnamedReader, "a stage that ran must name the model it was assigned");

const readerRun = localRecord();
readerRun.generator.run.read = {
  reader_failed: false,
  sealed: true,
  assigned_model: "claude-opus-5-6",
};
accepts(readerRun, "the run's own account of the reader may name the plan alone");

// An import nobody read is a publishable state and says so plainly, with no
// model to name and no lines a model wrote.
const unreadPaper = localRecord();
unreadPaper.ingest.ai_read = {
  read: false,
  reason: "the caller asked for no read",
  lost_pages: [],
};
unreadPaper.ingest.pieces_per_source = { text: 21 };
unreadPaper.ingest.model_written = [];
unreadPaper.ingest.manuscript_state = "sealed-without-read";
accepts(unreadPaper, "an import no model read is publishable and says so");

// A manuscript an application composed from its own source: nothing read a
// page, and some of its lines are still a model's. The engine refuses to write
// one of those without naming the model, so the record carries that name and
// how many pieces it wrote beside the same read: false.
const composedPaper = localRecord();
composedPaper.ingest.ai_read = {
  read: false,
  reason: "written from an application's own source, which needs no reading",
  ai_model: "claude-opus-5-6",
  ai_pieces: 2,
  lost_pages: [],
};
composedPaper.ingest.manuscript_state = "sealed-without-read";
accepts(composedPaper, "a manuscript composed from an application's source is publishable");

// What a lost page became. The page number says which page of the authors' own
// PDF nothing was converted from; the lines say which sentences of the review
// came off it, and are what a quotation can be checked against.
const unlocatedLostPage = localRecord();
delete unlocatedLostPage.ingest.ai_read.lost_pages[0].added[0].lines;
rejects(unlocatedLostPage, "a transcribed page must say which lines it became");

const draftPieceId = localRecord();
draftPieceId.ingest.ai_read.lost_pages[0].added[0].piece = "p-21";
rejects(draftPieceId, "a draft's own piece id is not a field a bundle carries");

// The state is the engine's word for how the folder was sealed, and the two
// sealed states are the only ones a published review can stand on: a draft or
// a missing base is refused long before anything is written.
const unsealedState = localRecord();
unsealedState.ingest.manuscript_state = "draft";
rejects(unsealedState, "a review cannot be published over an unsealed manuscript");

const statelessIngest = localRecord();
delete statelessIngest.ingest.manuscript_state;
accepts(statelessIngest, "a record whose run named another workspace claims no state");

// A line is named by where it reads, so a row with no lines or no source is a
// count dressed as a citation.
const unlocatedLine = localRecord();
delete unlocatedLine.ingest.model_written[0].lines;
rejects(unlocatedLine, "a model written row must say which lines it covers");

const unsourcedLine = localRecord();
delete unsourcedLine.ingest.model_written[0].source;
rejects(unsourcedLine, "a model written row must say what wrote it");

// Nothing of the reader's own working is published: the stage's log sits on the
// machine that ran it and would carry a path off it.
const leakedLog = localRecord();
leakedLog.ingest.ai_read.reader_log = "/home/someone/run/reader.jsonl";
rejects(leakedLog, "the reader's log is not a field a published record carries");

const strayLine = localRecord();
strayLine.ingest.model_written[0].fingerprint = "0f0f0f";
rejects(strayLine, "a model written row carries no field beyond where it reads");

// Which part of a piece a line is, and how many parts there were, are each half
// of one fact. A row carrying one of them says nothing a reader can use and
// looks like a row that was edited rather than written.
const halfSplit = localRecord();
delete halfSplit.ingest.model_written[1].of;
rejects(halfSplit, "a part of a re-read piece must say how many parts there were");

const countlessSplit = localRecord();
delete countlessSplit.ingest.model_written[1].part;
rejects(countlessSplit, "a row saying how many parts there were must say which it is");

// A part on its own is not a part. The engine writes the pair only where it read
// one piece as several, so a row claiming to be the only one of one is a row
// that lost the fact it was carrying.
const lonePart = localRecord();
lonePart.ingest.model_written[1].of = 1;
rejects(lonePart, "a piece read as one piece was not read as several");

// And a fold of nothing. The count exists to tell an author that something of
// the converter's went into this line and is in the manuscript nowhere else, so
// a zero is a claim with nothing behind it.
const emptyFold = localRecord();
emptyFold.ingest.model_written[1].absorbed = 0;
rejects(emptyFold, "a line that absorbed nothing carries no count of what it absorbed");

// The reader's note is published where there is one, and an empty string is not
// one: published as a field it would read as a model that had nothing to say
// about the paper rather than one that was never asked for an account.
const emptyNote = localRecord();
emptyNote.ingest.ai_read.note = "";
rejects(emptyNote, "an empty note is not an account of the document");

// And the whole of it travels. The engine caps what a reader may file, and a
// record carrying more than the engine would keep is a record somebody wrote by
// hand.
const overlongNote = localRecord();
overlongNote.ingest.ai_read.note = "a".repeat(2001);
rejects(overlongNote, "a note longer than the engine keeps is not one the engine wrote");

const longestNote = localRecord();
longestNote.ingest.ai_read.note = "a".repeat(2000);
accepts(longestNote, "a note the length the engine caps at is publishable");

// The pieces that left the manuscript are counted where something left it. The
// engine leaves out a reason with no count and the publish path leaves out a
// count that is not a positive number, so a zero here is a stage claiming it
// folded something away and folded nothing.
const emptyDeparture = localRecord();
emptyDeparture.ingest.ai_read.gone.withdrawn = 0;
rejects(emptyDeparture, "a reason no piece left the manuscript for carries no count");

const countlessDeparture = localRecord();
countlessDeparture.ingest.ai_read.gone.absorbed = "one";
rejects(countlessDeparture, "a count of the pieces that left the manuscript is a number");

// A manuscript nothing left is the ordinary case, and it says so by having no
// counts at all rather than by a row of zeroes.
const nothingGone = localRecord();
nothingGone.ingest.ai_read.gone = {};
accepts(nothingGone, "a reader that folded nothing away publishes no departures");

const emptyJudgement = localRecord();
emptyJudgement.generator.advisory_verdict = {};
assertValidProvenance(emptyJudgement, "an arm that runs no editor produces no judgement");

// A zero would read as a measured free run rather than an absent figure.
const zeroCost = localRecord();
zeroCost.total_cost_usd = 0;
rejects(zeroCost, "a subscription run records no dollar figure");

// A truncated hash is the failure mode of a hand-edited record.
const shortHash = localRecord();
shortHash.generator.engine_fingerprint.sha256 = "abc";
rejects(shortHash, "the engine fingerprint must be a full sha256");

// The plugin is what reviews the paper, and the engine release does not
// identify it: two runs can both say plugin-two-track-v1 over different agent
// prompts. Its own bytes, the bytes of the agent definitions beside it, and
// the digest of the one file that decides which agents run are all part of the
// record.
const noPlugin = localRecord();
delete noPlugin.generator.plugin;
rejects(noPlugin, "a plugin run must identify the plugin that ran");

const noOrchestrator = localRecord();
delete noOrchestrator.generator.plugin.orchestrator_sha256;
rejects(noOrchestrator, "the record must say which orchestrator produced the review");

const shortOrchestrator = localRecord();
shortOrchestrator.generator.plugin.orchestrator_sha256 = "abc";
rejects(shortOrchestrator, "the orchestrator digest must be a full sha256");

// The agent definitions are hashed apart from the plugin tree, because a
// plugin that loaded the same skills over rewritten agent prompts is a
// different panel, and one fingerprint over both could not say so.
const noAgentBytes = localRecord();
delete noAgentBytes.generator.plugin.agents;
rejects(noAgentBytes, "the record must say which agent definitions ran");

const unsourcedAgentBytes = localRecord();
delete unsourcedAgentBytes.generator.plugin.agents.source;
rejects(unsourcedAgentBytes, "the agents fingerprint must say where it was measured");

// And the digest of a workflow document is not a field any release writes now.
// Engine 0.10 holds the decisions in the orchestrator above, so a record
// carrying the old field is a record from a pipeline this one is not.
const oldWorkflowHash = localRecord();
oldWorkflowHash.generator.plugin.workflow_sha256 = ORCHESTRATOR_HASH;
rejects(oldWorkflowHash, "no record names a workflow document any more");

const unsourcedPlugin = localRecord();
delete unsourcedPlugin.generator.plugin.fingerprint.source;
rejects(unsourcedPlugin, "the plugin fingerprint must say where it was measured");

// The run gives each slot a model of its own, so the panel is a list of slots
// with their own models. One id at the top would describe a panel that did not
// sit, and an empty table would say nothing wrote the review.
const singleModel = localRecord();
singleModel.model = "claude-sonnet-5-6";
rejects(singleModel, "a plugin run must not name one model for the whole panel");

const noModels = localRecord();
noModels.models = {};
rejects(noModels, "a record naming no model does not say what wrote the review");

// The plan is a second fact and the record has to carry it. An empty map is
// allowed, because a run that assigned nothing has to be able to say so, but
// leaving the key out says neither.
const noPlan = localRecord();
delete noPlan.assigned_models;
rejects(noPlan, "a record must say which model each slot was asked to run");

const emptyPlan = localRecord();
emptyPlan.assigned_models = {};
accepts(emptyPlan, "a run that assigned no models may say so with an empty map");

// A plan with nothing but a blank id in it is not a plan. The engine writes the
// id or writes no entry at all.
const blankPlan = localRecord();
blankPlan.assigned_models = { editor: "" };
rejects(blankPlan, "an empty string is not a model the slot was asked to run");

// Both facts live on the agent row too, and neither is allowed to be blank
// there either.
const blankRowPlan = localRecord();
blankRowPlan.generator.agents[0].assigned_model = "";
rejects(blankRowPlan, "an agent row must not carry an empty assigned model");

// A row may carry the plan with no observation. That is the gap the page
// reports, not a record to refuse.
const unobserved = localRecord();
delete unobserved.generator.agents[1].model;
accepts(unobserved, "a slot nobody observed still records what it was asked to run");

// models_unverified is published even when it is not empty, because the engine
// does not withhold a review for it.
const unverified = localRecord();
unverified.generator.run.models_unverified = ["audit-stats"];
accepts(unverified, "a run with an unobserved slot is still publishable");

const noAgents = localRecord();
noAgents.generator.agents = [];
rejects(noAgents, "a review with no agent that ran is not a review");

const anonymousAgent = localRecord();
delete anonymousAgent.generator.agents[0].slot;
rejects(anonymousAgent, "an agent row must say which slot it was");

// An attestation is a claim about a person. Without the person it is a constant
// the generator wrote before anyone had read anything, which is what it used to
// be.
const anonymous = localRecord();
delete anonymous.generator.attestation.editor;
rejects(anonymous, "an attestation must name the editor who read the run");

const emptyEditor = localRecord();
emptyEditor.generator.attestation.editor = "";
rejects(emptyEditor, "an empty editor name is not an editor");

// A rehearsal says false here. It is not a publishable record.
const unread = localRecord();
unread.generator.attestation.human_reviewed_before_merge = false;
rejects(unread, "a run no editor has read must not validate as published");

// A rehearsal is a rehearsal wherever its folder ends up. Until the record said
// so, the only thing that distinguished one from a published review was which
// directory it sat in, and a directory can be copied.
const rehearsed = localRecord();
rehearsed.generator.attestation.rehearsal = true;
rejects(rehearsed, "a rehearsal must not validate as a published review");

const silentAboutRehearsal = localRecord();
delete silentAboutRehearsal.generator.attestation.rehearsal;
rejects(silentAboutRehearsal, "a record must say whether it was a rehearsal");

// The facts a hand-copied rehearsal gets wrong. Each one is refused on its own,
// so no single omission lets such a bundle through.
const unverifiedLogin = localRecord();
unverifiedLogin.generator.transport.login_verified = false;
rejects(unverifiedLogin, "an unverified login must not validate as published");

const silentAboutLogin = localRecord();
delete silentAboutLogin.generator.transport.login_verified;
rejects(silentAboutLogin, "a record must say whether the login was verified");

const noCliVersion = localRecord();
delete noCliVersion.generator.transport.version;
rejects(noCliVersion, "a record that cannot name the harness version did not come from a session");

const blockedRun = localRecord();
blockedRun.generator.run.status = "blocked";
rejects(blockedRun, "a run that stopped part way is not a review");

const silentAboutStatus = localRecord();
delete silentAboutStatus.generator.run.status;
rejects(silentAboutStatus, "a record must say that the run finished");

// The engine answers the publish question itself, from read_run, and the
// record carries its answer rather than this repository's reading of the same
// files. A record that admits the engine refused the run, or that omits the
// flag, is not a bundle the gate let through.
const unpublishable = localRecord();
unpublishable.generator.run.publishable = false;
rejects(unpublishable, "a run the engine refused must not validate as published");

const silentAboutPublishable = localRecord();
delete silentAboutPublishable.generator.run.publishable;
rejects(silentAboutPublishable, "a record must carry the engine's own publish flag");

// The Read stage, which the panel's whole reading rests on: the reader rewrites
// what the converter mangled and the manuscript is sealed behind it, so a
// reader that failed leaves every quotation in the letter a quotation of the
// converter's text. The engine refuses to publish such a run, and the field is
// in the record anyway, because a bundle written by hand would otherwise look
// like a run whose reader did its work.
const readerFailed = localRecord();
readerFailed.generator.run.read = {
  reader_failed: true,
  sealed: true,
  reason: "the reader ran out of context before it answered for the pages it had viewed",
  model: "claude-opus-5-6",
  attempts: 2,
  pages: 4,
  pages_viewed: 2,
  actions: 3,
  tool_calls: 7,
};
accepts(readerFailed, "a failed reader is a fact the record carries rather than hides");

const readSilentAboutTheReader = localRecord();
delete readSilentAboutTheReader.generator.run.read.reader_failed;
rejects(readSilentAboutTheReader, "a read block must answer whether the reader failed");

const readNamingItsWorkspace = localRecord();
readNamingItsWorkspace.generator.run.read.workspace = "/home/someone/runs/manuscript";
rejects(readNamingItsWorkspace, "a published read block must not name a folder on one machine");

const noReadStage = localRecord();
delete noReadStage.generator.run.read;
accepts(noReadStage, "a folder that arrived already sealed reports no read stage of its own");

// The code check, and the asymmetry that makes its state worth publishing. A
// failed reader makes a run unpublishable. A code check that answered nothing
// leaves a run the engine calls complete, with the same table of zeroes a
// check that agreed with every finding would leave, so the three fields that
// tell those apart are in the record.
const silentCodeCheck = localRecord();
silentCodeCheck.generator.run.code_check = codeCheck({
  silent: true,
  checked: 0,
  not_checked: 6,
});
accepts(silentCodeCheck, "a code check that answered nothing publishes that it answered nothing");

const partCheckedCode = localRecord();
partCheckedCode.generator.run.code_check = codeCheck({
  incomplete: true,
  incomplete_reason: "the code reader stopped after the fourth finding and filed what it had",
  checked: 4,
  not_checked: 2,
});
accepts(partCheckedCode, "a check that stopped part way publishes the engine's reason for it");

const codeCheckWithABlankReason = localRecord();
codeCheckWithABlankReason.generator.run.code_check = codeCheck({
  incomplete: true,
  incomplete_reason: "",
});
rejects(codeCheckWithABlankReason, "an empty reason is not a reason a stage stopped");

const codeCheckSilentAboutSilence = localRecord();
delete codeCheckSilentAboutSilence.generator.run.code_check.silent;
rejects(codeCheckSilentAboutSilence, "a code check block must answer whether the stage answered");

const noCodeCheckStage = localRecord();
delete noCodeCheckStage.generator.run.code_check;
accepts(noCodeCheckStage, "a run that was handed no code reports no code check of its own");

// The two token numbers engine 0.10 separates: what the panel spent and, per
// seat, the largest a context ever grew. The release before it wrote one
// ambiguous figure per run under tokens_total, and the name changed with the
// meaning, so the old name is refused rather than read as the new fact.
const oldTokenName = localRecord();
delete oldTokenName.generator.run.tokens_cumulative;
oldTokenName.generator.run.tokens_total = 636299;
rejects(oldTokenName, "the run-level token total of an older engine is not this number");

// Where the published review came from. The engine reads the raw ledger when
// the issues document is missing or damaged, or when it holds no issue over
// findings that are in the ledger, and what comes back then is a pile of
// findings nobody pooled rather than a review. Publishing it would present the
// raw submissions as the editor's letter.
const rebuiltPool = localRecord();
rebuiltPool.generator.run.findings_source = "ledger";
rejects(rebuiltPool, "findings read off the ledger are not the editor's review");

const silentAboutSource = localRecord();
delete silentAboutSource.generator.run.findings_source;
rejects(silentAboutSource, "a record must say where its review came from");

// Who pooled the findings into issues. `server` is the engine minting one issue
// per finding because no editor claimed the review, which it calls
// unpublishable itself, and a record carrying that word describes a run the
// gate did not let through.
const unpooled = localRecord();
unpooled.generator.run.issues_source = "server";
rejects(unpooled, "a review nobody pooled into issues is not an editor's review");

const silentAboutPooling = localRecord();
delete silentAboutPooling.generator.run.issues_source;
rejects(silentAboutPooling, "a record must say who pooled its findings into issues");

// What the review asks for. A record without the counts cannot say how much was
// required of the authors, and the page prints them.
for (const name of ["issues", "required", "suggestions"]) {
  const missing = localRecord();
  delete missing.generator.run[name];
  rejects(missing, `a record must carry its ${name} count`);
}

// A later review of the same paper carries its position in the paper's page and
// nothing else about the reviews before it: it read the draft in front of it and
// no earlier review, so there is no earlier bundle for the record to name.
const secondReview = localRecord();
secondReview.round = 2;
accepts(secondReview, "a later review of the same paper is a record of its own");

// A review written before a rate limit stopped the session is complete and
// publishable, and the note is the only thing that says the session did not end
// cleanly, so it is published.
const noteworthy = localRecord();
noteworthy.generator.run.note =
  "the review was written and the run was marked blocked afterwards: the token ceiling was reached";
assertValidProvenance(noteworthy, "a run blocked after the review was written still publishes");

// The field the engine sets for a run it could not read as a whole. It cannot be
// true of a run the engine calls publishable, so a record carrying it is a
// record whose own explanation of its failure travelled with it.
const excused = localRecord();
excused.generator.run.cause = "the session ended before the editor wrote the review";
rejects(excused, "a published record must not carry the reason the run stopped");

// `problems` used to mean the same thing and was refused with it. The engine
// appends to that list after it has already decided the run publishable,
// so a clean review carries lines about what a lane did not finish, such as a
// citation stage the lookups never answered. Refusing them now would refuse the
// ordinary record, and dropping them would publish a review whose gaps only the
// generator ever saw.
const unfinishedLane = localRecord();
unfinishedLane.generator.run.problems = [
  "1 of 4 in-text citation uses were never judged against the source",
];
accepts(unfinishedLane, "what a lane did not finish is published beside the review, not refused");

const blankProblem = localRecord();
blankProblem.generator.run.problems = [""];
rejects(blankProblem, "an empty line says nothing about what the run left undone");

// The citation lane. A reference the lookups could not answer for, one no index
// lists, and one whose printed DOI no agency registered are three different
// facts about a reference, and none of them is a finding about the paper. The
// record carries each count separately so that nothing downstream can add them
// up into one number that would read as a charge the specialist never made.
const noLane = localRecord();
delete noLane.generator.run.citations;
accepts(noLane, "a run from before the lane existed still reads");

const laneOff = localRecord();
laneOff.generator.run.citations = {
  enabled: false,
  complete: false,
  counts: {},
  problems: [],
};
accepts(laneOff, "an arm that convened no citation lane says so rather than reporting zeroes");

const lanePlannedEmpty = localRecord();
lanePlannedEmpty.generator.run.citations = citations({
  counts: {},
  problems: [
    "this run planned a citations lane and wrote no citation ledger, so not one reference or in-text use was checked",
  ],
  summary: "No citation ledger was filled for this run.",
});
accepts(lanePlannedEmpty, "a planned lane that wrote no table is published as an empty table with its reason");

// An unfinished ledger does not hold a review back, and the record says plainly
// that it is unfinished rather than letting a reader take the table for the
// whole reference list.
const laneUnfinished = localRecord();
assert.equal(laneUnfinished.generator.run.citations.complete, false);
accepts(laneUnfinished, "an unfinished citation ledger is published and labelled, not withheld");

const laneSilentAboutCompletion = localRecord();
delete laneSilentAboutCompletion.generator.run.citations.complete;
rejects(laneSilentAboutCompletion, "the lane must say whether its table checked anything");

const laneSilentAboutItself = localRecord();
delete laneSilentAboutItself.generator.run.citations.enabled;
rejects(laneSilentAboutItself, "the lane must say whether it was convened at all");

const laneWithoutCounts = localRecord();
delete laneWithoutCounts.generator.run.citations.counts;
rejects(laneWithoutCounts, "a lane without its tallies reports a table nobody can read");

const laneWithoutProblems = localRecord();
delete laneWithoutProblems.generator.run.citations.problems;
rejects(laneWithoutProblems, "the lane must carry its own unfinished-work lines");

// A lane that never reached a host at all, which is the run of somebody
// offline or behind a firewall. Every reference comes back as one the lane
// could not check, which on its own reads like a reference list that was
// checked and came back doubtful, so the record carries the engine's own
// answer to whether anything was reached and its sentence for why not.
const laneReachedNothing = localRecord();
laneReachedNothing.generator.run.citations = citations({
  hosts_reached: false,
  unchecked_reason:
    "no lookup host could be reached, every request failed to connect, so the lookups were not retried",
  counts: {
    references: 4,
    resolved: 0,
    could_not_check: 4,
    with_source_text: 0,
    uses: 4,
    uses_judged: 3,
    cannot_tell: 3,
    uses_unjudged: 1,
    lookups: 10,
  },
  problems: [
    "4 reference(s) could not be checked because the lookups did not answer, which says nothing about whether they exist",
  ],
  summary:
    "4 references: 0 resolved, 0 with a metadata mismatch, 0 with an unregistered DOI, 0 not located in either index, 4 could not be checked, 0 never looked up, 0 retracted. 4 in-text uses, 3 judged (0 supported, 0 partly, 0 not supported, 3 cannot tell).",
});
accepts(laneReachedNothing, "a lane that reached no host publishes that fact with its reason");

const laneWithABlankReason = localRecord();
laneWithABlankReason.generator.run.citations.unchecked_reason = "";
rejects(laneWithABlankReason, "an empty reason explains nothing about what was not checked");

// The bundle does not ship the ledger file, so a path to it in the record points
// at nothing a reader can open, and the lookups cache is third-party publisher
// text this site does not republish. Neither has a key here to travel in.
const laneNamesItsLedger = localRecord();
laneNamesItsLedger.generator.run.citations.ledger = "citations/ledger.jsonl";
rejects(laneNamesItsLedger, "a published record must not point at a ledger the bundle does not carry");

const laneCarriesItsLookups = localRecord();
laneCarriesItsLookups.generator.run.citations.lookups_dir = "citations/lookups";
rejects(laneCarriesItsLookups, "the fetched lookups cache is not part of a published record");

// The stage record is a map, not a count, and it is the one entry of the
// engine's own counts block that is not an integer. Keeping the tallies to
// integers is what lets the page read any of them by name without checking what
// kind of thing came back.
const laneCountsItsStages = localRecord();
laneCountsItsStages.generator.run.citations.counts.stages = { resolve: "done" };
rejects(laneCountsItsStages, "the stage record is not a tally and does not belong in the counts");

const laneCountsAString = localRecord();
laneCountsAString.generator.run.citations.counts.references = "4";
rejects(laneCountsAString, "a count written as text is not a number the page can state");

const laneCountsBelowZero = localRecord();
laneCountsBelowZero.generator.run.citations.counts.not_located = -1;
rejects(laneCountsBelowZero, "no state of a reference can be held by fewer than none of them");

// The workers are named so the page can keep them out of the panel. A blank
// slot name would be a worker nothing can be attributed to.
const laneBlankWorker = localRecord();
laneBlankWorker.generator.run.citations.workers = [""];
rejects(laneBlankWorker, "a worker slot with no name is not a slot");

// The code lane. A review that read the code says where the code came from and
// which revision, because a reader who cannot tell which revision was read
// cannot check anything the review says about it. A review that read none says
// so, in the one field that is required of every record that has the block at
// all.
const noCodeBlock = localRecord();
delete noCodeBlock.generator.run.code;
accepts(noCodeBlock, "a run read by a release that did not answer the question still reads");

const noCodeReviewed = localRecord();
noCodeReviewed.generator.run.code = { reviewed: false };
accepts(noCodeReviewed, "a paper submitted with no code says so and carries nothing else");

const silentAboutCode = localRecord();
delete silentAboutCode.generator.run.code.reviewed;
rejects(silentAboutCode, "a code block that does not say whether code was reviewed says nothing");

const codeFromAFolder = localRecord();
codeFromAFolder.generator.run.code = code({
  kind: "folder",
  source_name: "widget-pipeline",
  commit: "e".repeat(40),
});
delete codeFromAFolder.generator.run.code.source;
accepts(codeFromAFolder, "code read from a folder is published by the folder's own name");

// The copy the engine took sits on the machine that ran the review, under an
// absolute path, and the bundle does not carry it. A record naming it would
// describe a stranger's computer and point at nothing a reader has.
const codeNamesItsSnapshot = localRecord();
codeNamesItsSnapshot.generator.run.code.snapshot =
  "/home/someone/runs/local/fixture-paper/review/code";
rejects(codeNamesItsSnapshot, "the copy the engine took is not part of a published record");

// And its manifest is not published either. It carries the origin as an
// absolute path and a digest per file, and what a reader of a finding needs out
// of it travels on the finding instead.
const codeCarriesItsManifest = localRecord();
codeCarriesItsManifest.generator.run.code.manifest = {
  origin: { source: "/home/someone/widget-pipeline" },
  files: [{ path: "analysis/pipeline.py", sha256: HASH }],
};
rejects(codeCarriesItsManifest, "the copy's own manifest is not part of a published record");

const codeFromNowhere = localRecord();
codeFromNowhere.generator.run.code.kind = "tarball";
rejects(codeFromNowhere, "the engine gets code two ways and a record may claim no third");

const codeWithABlankSource = localRecord();
codeWithABlankSource.generator.run.code.source = "";
rejects(codeWithABlankSource, "a repository with no address is not where code came from");

const codeOpenedAnUnnamedFile = localRecord();
codeOpenedAnUnnamedFile.generator.run.code.files_opened = [""];
rejects(codeOpenedAnUnnamedFile, "a file with no path is not a file the lane opened");

const codeCountedAString = localRecord();
codeCountedAString.generator.run.code.opened = "4";
rejects(codeCountedAString, "a count written as text is not a number the page can state");

const codeCountedBelowZero = localRecord();
codeCountedBelowZero.generator.run.code.files_skipped = -1;
rejects(codeCountedBelowZero, "no copy can leave out fewer than none of the files");

// A directory that is not a checkout has no clean or dirty state, and the
// engine answers that with nothing rather than with false. False would tell a
// reader the code had been committed when nothing had.
const codeFromAPlainFolder = localRecord();
codeFromAPlainFolder.generator.run.code = code({ kind: "folder", source_name: "pipeline" });
delete codeFromAPlainFolder.generator.run.code.source;
delete codeFromAPlainFolder.generator.run.code.commit;
delete codeFromAPlainFolder.generator.run.code.branch;
delete codeFromAPlainFolder.generator.run.code.dirty;
accepts(codeFromAPlainFolder, "a folder with no git in it is published without a revision");

// The two tables that say who read the manuscript leave the workers out, and
// the agent rows keep them. That split is the whole point: a reader counting
// the panel from the model table must not find two more readers who read
// nothing, and a reader auditing what ran must still find every slot.
const panelRecord = localRecord();
assert.ok(
  panelRecord.generator.agents.some((row) => row.slot === "cite-1"),
  "a citation worker that ran is recorded as an agent row",
);
assert.ok(
  !Object.keys(panelRecord.models).some((slot) => slot.startsWith("cite-")),
  "a citation worker is not named among the models that wrote the review",
);
assert.ok(
  !Object.keys(panelRecord.assigned_models).some((slot) => slot.startsWith("cite-")),
  "a citation worker is not named among the models the panel was asked to run",
);

// The arm replaces 0.8's mode and review policy, and it is the single name for
// what the run was asked to do. A record without it cannot say whether three
// reviewers and six specialist tracks were even asked for.
const noArm = localRecord();
delete noArm.generator.run.arm;
rejects(noArm, "a record must name the arm the run used");

const noReviewerCount = localRecord();
delete noReviewerCount.generator.run.reviewers;
rejects(noReviewerCount, "a record must say how many reviewers read the paper");

// The stage ledger is the only thing that says whether the review is whole. A
// run can reach complete with a stage that never reported, when the editor agent
// accepted the pool without it, and a bundle describing readers that did not
// report is a claim about a panel that did not sit.
const incomplete = localRecord();
incomplete.generator.run.completeness.missing = ["audit-field"];
rejects(incomplete, "a review with a stage that never reported must not publish");

const noLedger = localRecord();
delete noLedger.generator.run.completeness;
rejects(noLedger, "a record must carry the ledger that says the review is whole");

const noneFound = localRecord();
noneFound.generator.run.completeness.none_found = TRACKS;
assertValidProvenance(noneFound, "a track that reported nothing to report answered");

// A review that read the manuscript end to end and raised nothing is a result.
// The engine finishes it as `complete-without-findings` with
// `review_guard_status: clean`, nothing quarantined and no findings, and calls
// it publishable. It has to validate, or the corpus can never hold a paper the
// reviewers raised nothing make-or-break about.
const foundNothing = localRecord();
foundNothing.generator.run.status = "complete-without-findings";
foundNothing.generator.run.review_guard_status = "clean";
foundNothing.generator.run.issues = 0;
foundNothing.generator.run.required = 0;
foundNothing.generator.run.suggestions = 0;
foundNothing.generator.run.findings_delivered = 0;
foundNothing.generator.run.quarantined_findings_count = 0;
assertValidProvenance(foundNothing, "fixture");

// `quarantined` is the engine's other guard word, and it means the guards took
// something, however much. A review that lost a finding whose quote could not
// be anchored still endorses the rest, so it validates and carries the count of
// what was held back.
const someLost = localRecord();
someLost.generator.run.review_guard_status = "quarantined";
someLost.generator.run.quarantined_findings_count = 3;
assertValidProvenance(someLost, "fixture");

// There is no third guard word. The two the engine writes are the whole enum,
// so a record carrying any other verdict was not written from a run this
// engine produced, whatever the word claims.
const inventedGuard = localRecord();
inventedGuard.generator.run.review_guard_status = "partially-quarantined";
rejects(inventedGuard, "a guard verdict the engine never writes must not validate");

// A review the guards emptied ends in that same state and means the opposite,
// and nothing in the record's own words tells the two apart: the status is the
// same, the guard verdict is the same word a published review carries, and the
// count is the only difference. So the schema does not try to. The engine
// refuses such a run in `publishable`, naming how many it held, and this is the
// record that admits the refusal.
const emptiedByTheGuards = localRecord();
emptiedByTheGuards.generator.run.status = "complete-without-findings";
emptiedByTheGuards.generator.run.publishable = false;
emptiedByTheGuards.generator.run.findings = 0;
emptiedByTheGuards.generator.run.quarantined_findings_count = 4;
rejects(emptiedByTheGuards, "a review the guards emptied is not a review of a sound paper");

// And the status is still not a free field. A word the engine does not write is
// a record nothing this pipeline produced could have written.
const inventedStatus = localRecord();
inventedStatus.generator.run.status = "complete-with-caveats";
rejects(inventedStatus, "a run state the engine never writes must not validate");

// Whether the reviewed bytes were fetched from the identifier or handed over
// from a local disk decides whether the hash means anything to a reader.
const noProvenanceOfBytes = localRecord();
delete noProvenanceOfBytes.generator.input.local_file;
rejects(noProvenanceOfBytes, "the record must say whether the PDF came from the identifier");

// A fingerprint of the publishing machine's installed engine is a different
// claim from a fingerprint of the code that ran, so the record has to say which.
const unsourcedFingerprint = localRecord();
delete unsourcedFingerprint.generator.engine_fingerprint.source;
rejects(unsourcedFingerprint, "the fingerprint must say where it was measured");

// A published record is read by people who do not have the machine that wrote
// it. An absolute path names a home directory on one laptop, which tells a
// reader nothing about the review and quite a lot about the author's disk.
const absoluteRunDirectory = localRecord();
absoluteRunDirectory.generator.run.directory = "/home/someone/Repos/insilico/runs/local/2026/fixture";
rejects(absoluteRunDirectory, "the run directory must be relative to the repository");

const absoluteReviewId = localRecord();
absoluteReviewId.review.id = "/home/someone/Repos/insilico/docs/reviews/2026/fixture-paper/v1/r1";
rejects(absoluteReviewId, "the bundle identifier must not be an absolute path");

// The shape the engine's deleted Python orchestration wrote. It was never
// published, and no release since can produce it: the modules behind the debate, the
// single requested model and the publish-time login probe are gone. A schema
// that still accepted it would accept a record no run can now back up.
const versionThree = localRecord({ schema_version: 3 });
rejects(versionThree, "the retired local shape must no longer validate");

// The hosted panel's records still have to validate exactly as before, and its
// obligations must not have leaked onto the local shape.
const published = [];
const publishedFiles = [];
function visit(directory) {
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    const target = path.join(directory, entry.name);
    if (entry.isDirectory()) visit(target);
    else if (entry.name === "provenance.json") {
      published.push(JSON.parse(fs.readFileSync(target, "utf8")));
      publishedFiles.push(target);
    }
  }
}
visit(path.resolve("docs/reviews"));

// The schema can only police the two fields that have carried a path so far.
// This is the standing rule underneath it, applied to every published record
// whatever shape it is: nothing in the corpus names a path on anybody's
// machine. It passes today and exists so that it stops being true loudly.
//
// An editor may waive a tier 2 hit at publish time with --allow-text, and the
// waiver is recorded in review.allowed_text. The waived string is then a value
// in the record like any other, so a scan that only asked whether a string
// starts with a slash rejected the very record the waiver was designed to
// produce. The allowances are taken out of each string first, and what remains
// has to be clean. The list can never hold a machine fact, because the publish
// path rejects an allowance naming one before the scan runs, so honouring it
// here cannot wave through a path on anybody's disk.
function waivers(record) {
  const allowed = record && record.review && record.review.allowed_text;
  return Array.isArray(allowed) ? allowed.filter((text) => typeof text === "string" && text) : [];
}
function localPaths(value, trail = "", allowed = []) {
  if (typeof value === "string") {
    let rest = value;
    for (const waived of allowed) rest = rest.split(waived).join("");
    const leaks = rest.startsWith("/") || rest.startsWith("file://");
    return leaks ? [`${trail} = ${value}`] : [];
  }
  if (Array.isArray(value)) {
    return value.flatMap((item, index) => localPaths(item, `${trail}[${index}]`, allowed));
  }
  if (value && typeof value === "object") {
    return Object.entries(value).flatMap(([key, item]) =>
      localPaths(item, trail ? `${trail}.${key}` : key, allowed),
    );
  }
  return [];
}
for (const [index, record] of published.entries()) {
  const leaks = localPaths(record, "", waivers(record));
  assert.equal(
    leaks.length,
    0,
    `${publishedFiles[index]} names a path on the machine that wrote it: ${leaks.join(", ")}`,
  );
}
assert.ok(
  localPaths(localRecord({ review: { id: "/home/someone/r1" } })).length === 1,
  "the path scan should see an absolute value when there is one",
);

// The waiver, both ways. The same record is a leak without the allowance and
// clean with it, and it validates against the schema either way, so a publish
// that recorded an allowance cannot be rejected by this gate for recording it.
const quoted = "/srv/public/osteosarcoma-cohort";
const waived = localRecord({
  review: { ...localRecord().review, allowed_text: [quoted] },
  journal_profile: { deposited: quoted },
});
assert.equal(
  localPaths(waived).length,
  2,
  "with the allowances ignored the waived path reads as a leak twice over, in the field the editor allowed and in the list recording that they allowed it, which is the record this gate used to reject",
);
assert.deepEqual(
  localPaths(waived, "", waivers(waived)),
  [],
  "a path the editor allowed with --allow-text may be published, and recording the allowance is not itself a leak",
);
assertValidProvenance(waived, "fixture");
assert.equal(
  localPaths({ pdf: "/home/someone/draft.pdf" }, "", [quoted]).length,
  1,
  "an allowance waives the text it names and nothing else",
);

const versionTwo = published.filter((p) => p.schema_version === 2);
assert.ok(versionTwo.length > 0, "there should still be published version 2 records to check");
for (const record of versionTwo) assertValidProvenance(record, "published");

const strippedPanel = JSON.parse(JSON.stringify(versionTwo[0]));
delete strippedPanel.total_cost_usd;
rejects(strippedPanel, "a version 2 record still owes the panel's full accounting");

// Records written before versioning existed are skipped rather than rewritten.
const unversioned = published.filter((p) => p.schema_version == null);
assert.ok(unversioned.length > 0, "the unversioned records should still be present");
for (const record of unversioned) assertValidProvenance(record, "legacy");
assertValidProvenance({ nonsense: true }, "legacy");

// And the site has to read a plugin bundle without an editorial status. The
// model table is per slot and real, so the heuristic that calls a bundle graded
// is satisfied, and the explicit flag in the record is what decides whether this
// review speaks for the paper. It does not, until an editor says so.
const root = fs.mkdtempSync(path.join(os.tmpdir(), "insilico-local-"));
const bundle = path.join(root, "2026", "fixture-paper", "v1", "r1");
fs.mkdirSync(bundle, { recursive: true });
fs.writeFileSync(path.join(bundle, "summary.md"), "# Review Summary\n");
fs.writeFileSync(path.join(bundle, "audit_stats.md"), "# Statistics audit\n");
process.env.INSILICO_REVIEWS_DIR = root;
const { corpus } = await import("../src/lib/corpus.js");
// A rehearsal copied into the published tree stops the build. Asked first,
// because the corpus is read once and kept.
rehearsed.generator.attestation.human_reviewed_before_merge = false;
fs.writeFileSync(path.join(bundle, "provenance.json"), JSON.stringify(rehearsed));
assert.throws(() => corpus(), /invalid review provenance.*rehearsal/, "the site read a rehearsal");
fs.writeFileSync(path.join(bundle, "provenance.json"), JSON.stringify(localRecord()));
const paper = corpus().find((entry) => entry.slug === "fixture-paper");
assert.ok(paper, "a local bundle should appear in the corpus");
assert.equal(paper.bundles.length, 1);
assert.equal(paper.bundles[0].graded, true, "a per-slot model table is a real model table");
assert.equal(
  paper.bundles[0].baselineEligible,
  false,
  "the record's own flag decides, and a local review is experimental by default",
);
assert.equal(paper.decisive, null, "nothing experimental may set the paper's status");
assert.deepEqual(
  paper.bundles[0].documents.audits.map((doc) => doc.file),
  ["audit_stats.md"],
  "a specialist report in the bundle should be listed as a report of its own",
);

// A track report is named by the question its specialist was asked, not by its
// filename with the underscore taken out. `Stats` would have been the label and
// it says nothing, so the mapping is asserted rather than left to a reader of
// the page to notice.
const stats = paper.bundles[0].documents.audits[0];
assert.equal(stats.label, "Statistics", `a track report carries its track's name: ${stats.label}`);
assert.ok(stats.blurb, "a track report says what its specialist read for");
assert.equal(paper.bundles[0].plugin, true, "a version 4 record is read as a plugin run");

// The arm asked for six tracks and the bundle holds one, so the page has five
// gaps to name. A reader cannot be expected to find them by counting headings.
assert.deepEqual(
  (paper.bundles[0].tracksAsked || []).filter(
    (track) => !paper.bundles[0].documents.audits.some((d) => d.file === `audit_${track}.md`),
  ),
  ["figures-tables", "methods-reporting", "citations", "numbers", "field"],
  "a track the arm asked for with no report in the bundle is a gap the page names",
);
fs.rmSync(root, { recursive: true, force: true });

console.log("ok  plugin provenance validates, the paid and retired paths cannot, and older records still read");
