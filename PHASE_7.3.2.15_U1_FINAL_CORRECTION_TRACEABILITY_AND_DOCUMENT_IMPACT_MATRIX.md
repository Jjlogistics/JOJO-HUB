# PHASE_7.3.2.15 — U-1 Final Correction Traceability and Document Impact Matrix

**Document ID:** `PHASE_7.3.2.15_U1_FINAL_CORRECTION_TRACEABILITY_AND_DOCUMENT_IMPACT_MATRIX.md`  
**Type:** Documentation-only, read-only traceability and impact matrix (no corrections applied)  
**Date:** 2026-11-12

> **Read-only.** Proposes corrections only. No existing document modified; no correction applied, staged, committed, or pushed.

---

## 1. Consolidated correction register (PF-01, PF-02, PF-03, SC-06, additional findings)

| Field | FC-01 (PF-01 / SC-08 / AF-03) |
|---|---|
| Correction ID | FC-01 |
| Finding ID | PF-01, AF-03 |
| Source | Direct-blocker reconciliation report §3–§5, §10–§11; comprehensive reconciliation §3, §6; pre-audit integrity §9 (PF-01, PF-03 context); doc 2 §§2–4 rows; corrected design line 819 (Q-14 proposed) |
| Affected document | Primary: `PHASE_7.3.2.15_U1_SECOND_CORRECTION_DISPOSITION_AND_CORRECTION_PLAN.md`, `..._SECOND_CORRECTION_DOCUMENT_IMPACT_AND_TRACEABILITY_MATRIX.md`, `..._SECOND_CORRECTION_DISPOSITION_DELIVERABLES_REPORT.md`; Programme: docs 1,2,6 |
| Location | Package: executive summary/headings/§5/§8 totals where "10 direct" appears unqualified or current/proposed conflated. Doc 1 §4.1, §5.5; Doc 2 §1, §3 header, §6; Doc 6 lines 17/33/115 and summaries |
| Existing wording | Ambiguous/unqualified: `Direct blockers: 10` or `10 direct blockers` and/or text folding Q-14 into current count (audit-reported form: `Direct: 10 (7 owner + DEP-08 + DEP-08b + DEP-09 + Q-14)`) |
| Proposed wording | `**Direct blockers (current 34-row register): 10** — Q-01, Q-13, Q-07, Q-09, Q-02, Q-03, Q-04, DEP-08, DEP-08b, DEP-09. **With proposed Q-14 (DEP-08c) added (35-row register): 11 direct blockers** (the 10 above + Q-14). Q-14 is proposed and was not included in the previous/current 10.` |
| Reason | PF-01 is an arithmetic/presentation error in the earlier audit (11-item list labelled 10); current vs proposed must be explicit; underlying dependency decisions unchanged |
| Other affected files | Any summary repeating direct-blocker totals (docs 1,2,6; package docs) |
| Count impact | Clarifies 10 current / 11 proposed; no change to underlying register facts |
| Gate impact | None |
| Governance impact | None |
| Verification | Recount Direct rows in current doc 2 = 10; confirm Q-14 absent from current doc 2 and proposed Technical/Direct per corrected design line 819 |
| Authorization | Not yet authorized |

| Field | FC-02 (SC-01 / SC-02 / SC-05 / SC-07 / AF-01) |
|---|---|
| Correction ID | FC-02 |
| Finding ID | NEW-01, NEW-02, NEW-05, AF-01 (and SC-01/SC-02/SC-05/SC-07 coverage) |
| Source | Doc 2 rows §§2–4, §6; direct-blocker reconciliation §4, §7; comprehensive reconciliation §3, §4; second correction plan §5, §6 |
| Affected document | `PHASE_7.3.2.15_U1_DEPENDENCY_CLOSURE_MASTER_ROADMAP.md`, `PHASE_7.3.2.15_U1_COMPLETE_DEPENDENCY_REGISTER.md`, `PHASE_7.3.2.15_U1_DEPENDENCY_CLOSURE_PROGRAMME_DELIVERABLES_REPORT.md` (and package propagation) |
| Location | Doc 1 §5.5; Doc 2 §1, §3 header, §6; Doc 6 count summaries |
| Existing wording | Doc 1 §5.5: `Owner-policy 7 / 7 direct / 0 indirect; Technical 14 / 2 direct (Q-05, Q-06) / 12 indirect; Governance 12 / 1 direct (D-1(d) context) / 11 indirect.` Doc 2 §6: `Owner-policy 7 / 7 direct / 0 indirect; Technical 14 / 2 direct (DEP-08, DEP-09) / 12 indirect; Governance 12 / 0 direct / 12 indirect; **Total 33 / 9 direct / 24 indirect**.` (and stale "33/14" headers) |
| Proposed wording | **Current (34-row register):** Owner-policy 7 / 7 direct / 0 indirect / 0 context; Technical 15 / 3 direct (DEP-08, DEP-08b, DEP-09) / 12 indirect / 0 context; Governance 12 / 0 direct / 11 indirect (DEP-23–DEP-33) / 1 context (DEP-22). **Total 34 / 10 direct / 23 indirect / 1 context.** **Proposed with Q-14 (35-row):** Technical 16 / 4 direct (DEP-08, DEP-08b, DEP-09, Q-14/DEP-08c) / 12 indirect; **Total 35 / 11 direct / 23 indirect / 1 context.** Dependency category/type and U-1 relationship stated separately. |
| Reason | Register-derived classification: DEP-22 is Context (not blocker); indirect = 23 (not 25/24-as-indirect); doc 2 body has 15 technical rows; Q-14 proposed adds 16th technical/direct |
| Other affected files | Package matrix/deliverables; any risk/count roll-up in doc 6 |
| Count impact | Corrects direct/indirect/context and total/category presentation (34 current / 35 proposed) |
| Gate impact | None |
| Governance impact | None (DEP-22 remains recorded context; D-1(d) unchanged) |
| Verification | Recount all 34 current rows by `Blocks U-1`; verify DEP-22 = Context; verify 15 technical body rows + Q-14 proposed |
| Authorization | Not yet authorized |

| Field | FC-03 (SC-06 / PF-02 / AF-02) |
|---|---|
| Correction ID | FC-03 |
| Finding ID | NEW-06, PF-02, AF-02 |
| Source | Doc 3 GATE 4 (line ~172: "Candidate approach assessment complete", permits design specification), GATE 5, GATE 6, GATE 7; doc 2 §5.3 line 150; doc 1 §5.2 |
| Affected document | `PHASE_7.3.2.15_U1_COMPLETE_DEPENDENCY_REGISTER.md`, `PHASE_7.3.2.15_U1_DEPENDENCY_CLOSURE_MASTER_ROADMAP.md`, `PHASE_7.3.2.15_U1_DEPENDENCY_CLOSURE_PROGRAMME_DELIVERABLES_REPORT.md` |
| Location | Doc 2 §5.3 (critical path); Doc 1 §5.2 (critical path); Doc 6 critical-path summary if present |
| Existing wording | Doc 2 §5.3: `Q-01 → Q-13 → Q-02 → Q-03 → Q-04 → Q-05 → Q-06 → design specification → GATE 5 → GATE 7 → GATE 8` Doc 1 §5.2: `Q-01 → Q-13 → Q-02 → Q-03 → Q-04 → Q-05 → Q-06 → design specification → independent verification → U-1 readiness reassessment.` |
| Proposed wording | `Q-01 → Q-13 → Q-02 → Q-03 → Q-04 → Q-05 → DEP-09/S1 (method/path taxonomy; preparatory) → GATE 4 (candidate approach assessment complete; permits design specification) → technical design specification (DEP-10…DEP-20) exists → DEP-09/S2 (post-design universal-enforcement evidence) → GATE 5 (universal commit-path enforcement evidence available) → GATE 6 (operational and purge dependencies sufficiently resolved) → GATE 7 (technical design independently verified) → GATE 8 (U-1 owner readiness reassessment)` *(with Q-09 hard predecessor of Q-04; Q-07 parallel input)* |
| Reason | Restores omitted GATE 4/GATE 6 and authoritative GATE 4 meaning; corrects design/GATE 4 ordering (GATE 4 permits design specification; design exists before GATE 5); preserves DEP-09 staging and gate dependencies (GATE 7 requires GATE 5+6) |
| Other affected files | Package SC-06 text (must use PF-02-corrected label) |
| Count impact | None |
| Gate impact | Clarifies gate sequence/meaning in text only; no gate status changed |
| Governance impact | None |
| Verification | Compare to doc 3 gates 4/5/6/7; ensure no circular dependency and no "design complete at GATE 4" implication |
| Authorization | Not yet authorized |

| Field | FC-04 (PF-03) |
|---|---|
| Correction ID | FC-04 |
| Finding ID | PF-03, AF-03 |
| Source | Pre-audit integrity PF-03; direct-blocker reconciliation §10–§11 |
| Affected document | `PHASE_7.3.2.15_U1_SECOND_CORRECTION_DISPOSITION_AND_CORRECTION_PLAN.md` (+ matrix/deliverables as applicable) |
| Location | Headlines/summaries/tables stating direct-blocker total |
| Existing wording | `Direct blockers: 10` / `10 direct blockers` without `(current 34-row register)` qualifier (instances vary) |
| Proposed wording | `10 direct blockers (current 34-row register)` and where relevant paired with `11 direct blockers (proposed 35-row register including Q-14)` |
| Reason | Eliminate current/proposed ambiguity |
| Other affected files | Programme docs 1,2,6 once corrected (FC-01 alignment) |
| Count impact | None (clarity) |
| Gate impact | None |
| Governance impact | None |
| Verification | Text search for unqualified "10 direct" |
| Authorization | Not yet authorized |

| Field | FC-05 (SC-03) |
|---|---|
| Correction ID | FC-05 |
| Finding ID | NEW-03 |
| Source | Second correction plan/pre-audit integrity; doc 2 file length/§6 location (209 lines; §6 at 161–170) |
| Affected document | `PHASE_7.3.2.15_U1_SECOND_CORRECTION_DISPOSITION_AND_CORRECTION_PLAN.md` |
| Location | §5.4 (citation text) |
| Existing wording | `doc 2 §6, line 514` |
| Proposed wording | `doc 2 §6, lines 161–170` |
| Reason | Invalid line reference (doc 2 has 209 lines) |
| Other affected files | None identified (single occurrence in package context) |
| Count impact | None |
| Gate impact | None |
| Governance impact | None |
| Verification | Confirm doc 2 §6 heading at line 161 |
| Authorization | Not yet authorized |

| Field | FC-06 (SC-04) |
|---|---|
| Correction ID | FC-06 |
| Finding ID | NEW-04 |
| Source | Doc 3 GATE 4/Workstream D; pre-audit integrity |
| Affected document | `PHASE_7.3.2.15_U1_SECOND_CORRECTION_DISPOSITION_AND_CORRECTION_PLAN.md` |
| Location | §5.2 (S1 wording) |
| Existing wording | `Informs GATE 4; does not complete DEP-09` |
| Proposed wording | `DEP-09/S1 (method/path taxonomy; preparatory) informs assessment/design; it is not a doc 3-stated GATE 4 entry or completion requirement and does not complete DEP-09` |
| Reason | Avoid implying S1 is a formal GATE 4 entry/completion requirement; align with doc 3 GATE 4 entry (GATE 2+3 only) while preserving preparatory role |
| Other affected files | Package text referencing S1/GATE 4 |
| Count impact | None |
| Gate impact | None (clarity) |
| Governance impact | None |
| Verification | Cross-check doc 3 workstream D and GATE 4 |
| Authorization | Not yet authorized |

| Field | FC-07 (SC-09 / stale counts) |
|---|---|
| Correction ID | FC-07 |
| Finding ID | Stale totals in docs 1,2,6 (AF-01 context) |
| Source | Doc 2 body rows (§3 has 15 technical rows); corrected design line 819; doc 5 risk count (26) + proposed R-27 |
| Affected document | Docs 1,2,6 |
| Location | Doc 1 §4.1, risk count; Doc 2 §1, §3 header; Doc 6 lines 17,33,115 |
| Existing wording | `33 dependencies`, `14 technical`, `26 risks` (programme docs) |
| Proposed wording | `34 current dependencies (7 owner-policy, 15 technical, 12 governance); 35 proposed including Q-14/DEP-08c (7 owner-policy, 16 technical, 12 governance)` and `27 risks proposed (26 current + R-27 proposed)` where applicable |
| Reason | Align to register/body and proposed-state records; keep current/proposed explicit |
| Other affected files | Doc 2 §6 totals (covered by FC-02) |
| Count impact | Corrects stated totals to reconciled values |
| Gate impact | None |
| Governance impact | None |
| Verification | Count doc 2 rows and doc 5 risks |
| Authorization | Not yet authorized |

| Field | FC-08 (SC-07) |
|---|---|
| Correction ID | FC-08 |
| Finding ID | Structural conflation (NEW-01/02/05 context) |
| Source | Doc 2 `Blocks U-1` column semantics; comprehensive reconciliation §3 |
| Affected document | `PHASE_7.3.2.15_U1_COMPLETE_DEPENDENCY_REGISTER.md` |
| Location | §3/§4/§6 summary and model |
| Existing wording | Single `Blocks U-1` field/summary conflating category and relationship in roll-ups; no explicit proposed Q-14 row |
| Proposed wording | Explicit dependency category and U-1 relationship (Direct/Indirect/Context) presentation; add clearly marked proposed row `DEP-08c (Q-14)` (Technical, Direct, unresolved, proposed) |
| Reason | Prevent misclassification (e.g. DEP-22 as blocker); make 34-vs-35 explicit |
| Other affected files | Doc 1/6 summaries consuming register |
| Count impact | Structural clarity; supports 34/35 and 10/23/1 vs 11/23/1 |
| Gate impact | None |
| Governance impact | None |
| Verification | Inspect corrected register/summary |
| Authorization | Not yet authorized |

| Field | FC-09 (PF-02 propagation) |
|---|---|
| Correction ID | FC-09 |
| Finding ID | PF-02 |
| Source | Doc 3 GATE 4 authoritative title |
| Affected document | All corrected paths/summaries touching GATE 4 (docs 1,2,6; package SC-06 text) |
| Location | Any `GATE 4 (...)` label in critical path or gate listing |
| Existing wording | `GATE 4 (design specification)` or "design completion" used as GATE 4 meaning |
| Proposed wording | `GATE 4 (candidate approach assessment complete; permits design specification)` and ensure chain order `GATE 4 → technical design specification exists → DEP-09/S2/GATE 5` wherever GATE 4 appears |
| Reason | Authoritative gate meaning and ordering; avoids implying design complete at or before GATE 4 |
| Other affected files | Same set as FC-03 |
| Count impact | None |
| Gate impact | Meaning clarified; status unchanged |
| Governance impact | None |
| Verification | Compare to doc 3 |
| Authorization | Not yet authorized |

| Field | FC-10 (AF-04 note) |
|---|---|
| Correction ID | FC-10 |
| Finding ID | PF-01, AF-04 |
| Source | Targeted-correction-package independent audit §5.1 (as reported) |
| Affected document | Correction/readiness package documents (this consolidated set and/or second correction package notes); **not** the earlier audit |
| Location | Findings/readiness/limitations notes |
| Existing wording | (no explicit note in some summaries) |
| Proposed wording | `Note: PHASE_7.3.2.15_U1_TARGETED_CORRECTION_PACKAGE_INDEPENDENT_AUDIT.md §5.1 summary mislabels an 11-item direct-blocker list as "10" (folds proposed Q-14 into current). That audit is not modified. Reconciled presentation: 10 direct (current 34-row register), 11 direct (proposed 35-row register including Q-14).` |
| Reason | Prevent misleading readers of the unmodified audit |
| Other affected files | Readiness/deliverables reports |
| Count impact | None |
| Gate impact | None |
| Governance impact | None |
| Verification | Cross-check against reconciliation evidence |
| Authorization | Not yet authorized |

**ID uniqueness:** FC-01…FC-10 are unique and cover PF-01, PF-02, PF-03, SC-01–SC-09 implications, and AF-01–AF-04. No finding omitted; overlaps (PF-01/PF-03/AF-03, PF-02/SC-06/AF-02) explicitly shown.

---

## 2. Six-document impact assessment

### Document 1 — `PHASE_7.3.2.15_U1_DEPENDENCY_CLOSURE_MASTER_ROADMAP.md`
- **Corrections:** FC-01, FC-02, FC-03, FC-07, FC-09.
- **Sections:** §4.1 counts/risks, §5.2 critical path, §5.5 dependency matrix, §5.6/gate summary text alignment.
- **Existing → Proposed (key):** `33/14/26` and stale matrix → `34 current / 35 proposed`, `10/23/1` current vs `11/23/1` proposed, DEP-22 context, technical 3 direct current (+Q-14 proposed), SC-06/PF-02-corrected critical path with authoritative GATE 4.
- **Impact:** Count/gate/consistency correction; no governance/decision change.
- **Verification:** Recount register; compare gates to doc 3.

### Document 2 — `PHASE_7.3.2.15_U1_COMPLETE_DEPENDENCY_REGISTER.md`
- **Corrections:** FC-01, FC-02, FC-03, FC-07, FC-08, FC-09.
- **Sections:** §1, §3 header/body presentation, §5.3, §6, addition of proposed Q-14 row (clearly marked proposed).
- **Existing → Proposed (key):** 33/14/9/24 and omitted GATE 4/6 → 34 current (10/23/1) / 35 proposed (11/23/1), 7/15(+1)/12 categories, DEP-22 context, SC-06/PF-02-corrected chain, split category/relationship presentation.
- **Impact:** Core register reconciliation; no governance/decision change.
- **Verification:** Row-by-row recount and gate cross-check.

### Document 3 — `PHASE_7.3.2.15_V1_TECHNICAL_WORKSTREAM_AND_GATE_PLAN.md`
- **Corrections:** None required (confirm-only).
- **Rationale:** Authoritative gate definitions/titles/statuses and workstream D correct. Confirm SC-06 chain consistency.
- **Verification:** Read §5 gates and workstream D.

### Document 4 — `PHASE_7.3.2.15_U1_OWNER_DECISION_PREPARATION_MATRIX.md`
- **Corrections:** None.
- **Rationale:** Seven owner-policy questions; Q-14 excluded; no owner decision introduced.
- **Verification:** Confirm no Q-14 as owner question.

### Document 5 — `PHASE_7.3.2.15_V1_TECHNICAL_AND_GOVERNANCE_RISK_REGISTER.md`
- **Corrections:** None now; R-27 remains proposed (separate authorization if ever applied).
- **Rationale:** 26 risks current; R-08/R-09/R-10 cite DEP-09; no risk closed.
- **Verification:** Count R-01–R-26 and references.

### Document 6 — `PHASE_7.3.2.15_U1_DEPENDENCY_CLOSURE_PROGRAMME_DELIVERABLES_REPORT.md`
- **Corrections:** FC-01, FC-02, FC-03, FC-07, FC-09, FC-10 (note context).
- **Sections:** Lines 17/33/115, summaries, critical path/gate text, readiness/audit history/limitations.
- **Existing → Proposed (key):** 33/14 totals and missing 23/1/context/current-vs-proposed → reconciled totals and blocker presentation, authoritative GATE 4, SC-06 chain, audit-history note including PF-01 context.
- **Impact:** Reporting consistency; no governance/decision change.
- **Verification:** Cross-check against docs 1–5 and reconciled register.

---

## 3. Verification checklist (matrix-level)
- [ ] Current direct IDs = Q-01,Q-13,Q-07,Q-09,Q-02,Q-03,Q-04,DEP-08,DEP-08b,DEP-09 (10); proposed +Q-14 = 11.
- [ ] Indirect = 23; Context = DEP-22 (1); totals 34/35.
- [ ] GATE 4 title = "Candidate approach assessment complete" (permits design); GATE 5 NOT STARTED; GATE 6 mapped.
- [ ] SC-06 chain includes GATE 4 and GATE 6 with PF-02-corrected label.
- [ ] DEP-09 single row, S1/S2 stages; Q-14 proposed/technical/not owner-policy.
- [ ] No governance status changed; no correction applied.
