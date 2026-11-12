# PHASE_7.3.2.15_U1_DEPENDENCY_CLOSURE_MASTER_ROADMAP.md

**Document ID:** PHASE_7.3.2.15_U1_DEPENDENCY_CLOSURE_MASTER_ROADMAP.md
**Programme:** Phase 7.3.2.15 — U-1 Dependency Closure and Technical Readiness Programme
**Document role:** Master roadmap (document 1 of 6)
**Type:** Documentation-only planning (no implementation, no owner decision)
**Date:** 2026-11-12
**Governance:** OD-01 APPROVED (limited scope). OD-02–OD-08 UNRESOLVED. D-1(d) "No V1 mechanism is currently established or approved for use." U-1 UNRESOLVED — NOT READY FOR OWNER CONSIDERATION. D-7/U-8 PENDING/UNRESOLVED. D-10/U-11 PENDING/UNRESOLVED. D-11/U-12 PENDING/UNRESOLVED. D-12/U-13 PENDING/UNRESOLVED. Audit Check 5 FAIL. Audit Check 17 UNRESOLVED. Section 2 not formally closed. Section 3 not authorized. Implementation not authorized. Storage provider: None selected.

**Companion documents (cross-referenced):**
- `PHASE_7.3.2.15_U1_COMPLETE_DEPENDENCY_REGISTER.md` (document 2) — full 33-item dependency inventory
- `PHASE_7.3.2.15_V1_TECHNICAL_WORKSTREAM_AND_GATE_PLAN.md` (document 3) — six workstreams, eight gates, task register
- `PHASE_7.3.2.15_U1_OWNER_DECISION_PREPARATION_MATRIX.md` (document 4) — Q-01, Q-13, Q-07, Q-09 preparation
- `PHASE_7.3.2.15_V1_TECHNICAL_AND_GOVERNANCE_RISK_REGISTER.md` (document 5) — 26-risk register
- `PHASE_7.3.2.15_U1_DEPENDENCY_CLOSURE_PROGRAMME_DELIVERABLES_REPORT.md` (document 6) — programme summary

---

## 1. Mission and Non-Goals

### 1.1 Mission
Provide a practical, traceable roadmap from the current governance position to a future point at which U-1 may be eligible for formal owner consideration, by consolidating existing evidence, enumerating every remaining dependency, determining what can progress independently, establishing objective completion criteria, and ordering the work.

### 1.2 Explicit non-goals
This programme does **not**:
- resolve Q-01, Q-02, Q-03, Q-04, Q-07, Q-09 or Q-13;
- resolve OD-02 through OD-08;
- approve, select or design a V1 mechanism;
- change D-1(d) or U-1;
- close Section 2 or create Section 3;
- authorise implementation of any kind;
- select a storage provider;
- treat production of this roadmap as an implementation or governance transition.

### 1.3 Evidence classes
- **[VERIFIED-FACT]** — directly verified in an inspected source (citation given).
- **[REPORTED]** — finding reported by an earlier audit, not re-verified here.
- **[INTERPRETATION]** — technical inference from the evidence.
- **[UNRESOLVED]** — open question the evidence does not settle.
- **[RECOMMENDATION]** — suggested future work; carries no approval authority.

---

## 2. Governance Baseline — Independently Verified

### 2.1 Verification result
Each status below was checked against Revision 7 and the consolidation report. No conflicting status was found.

| Item | Recorded status | Verified in | Consistent? |
|------|-----------------|-------------|-------------|
| OD-01 | APPROVED (limited scope: storage necessity) | `PHASE_7.3.2.15_OD01_FORMAL_OWNER_APPROVAL_RECORD.md`; consolidation §13 | Yes |
| OD-02 | UNRESOLVED — "Bound D-7/U-8 timeout reconciliation policy" | `..._CUSTOMIZATION_IMAGE_DECISION_READINESS_REPORT.md` §4 line 104; corrected design §J | Yes |
| OD-03 | UNRESOLVED — authority model for storage operations | same, line 105 | Yes |
| OD-04 | UNRESOLVED — retention/TTL policy (H-18) | same, line 106 | Yes |
| OD-05 | UNRESOLVED — access model, TTL, CORS | same, line 107 | Yes |
| OD-06 | UNRESOLVED — multipart/resumable uploads | same, line 108 | Yes |
| OD-07 | UNRESOLVED — proof of deletion | same, line 109 | Yes |
| OD-08 | UNRESOLVED — authority scoping for storage paths | same, line 110 | Yes |
| D-1(d) | "No V1 mechanism is currently established or approved for use." | Revision 7 §9.1 line 226; §28 D-1 row line 793 | Yes |
| U-1 | UNRESOLVED — not ready for owner consideration | Revision 7 §27 line 754; corrected design §L.1 line 836 | Yes |
| D-7 / U-8 | PENDING / UNRESOLVED | Revision 7 §28 D-7 line 799; §27 U-8 line 761 | Yes |
| D-10 / U-11 | PENDING / UNRESOLVED | Revision 7 §28 D-10 line 802; §27 U-11 line 764 | Yes |
| D-11 / U-12 | PENDING / UNRESOLVED | Revision 7 §28 D-11 line 803; §27 U-12 line 765 | Yes |
| D-12 / U-13 | PENDING / UNRESOLVED | Revision 7 §28 D-12 line 804; §27 U-13 line 766 | Yes |
| Section 2 | Not formally closed | Revision 7 §28.1 line 782 (document acceptance pending) | Yes |
| Section 3 | Not authorized | Revision 7 §28.1 line 784 | Yes |
| Implementation | Not authorized | Revision 7 §28.1 line 785 | Yes |

### 2.2 Critical distinction — D-1(d) is not an open question
**[VERIFIED-FACT]** D-1(d) is a *recorded determination*, not an unresolved owner question. Revision 7 §28 D-1 (line 793) marks "Blocked pending?" as **"No — determination recorded"**. U-1 remains unresolved (Revision 7 §27 line 754). Conflating the two would misstate the baseline: D-1(d) closes the *status* question ("is any mechanism established/approved?" — no), while U-1 remains the open *mechanism* question. This programme preserves both exactly.

### 2.3 Conflicts
None found. Where earlier documents use different vocabulary for the same item (e.g. "OD-02" versus "D-7/U-8 timeout reconciliation"), the relationship is recorded in document 2, not resolved.

---

## 3. Current Position in One Page

| Question | Answer | Basis |
|----------|--------|-------|
| Is the V1 requirement clearly defined? | Yes | Revision 7 §9.1 line 202; identical in three documents |
| Is any V1 mechanism established? | No | Revision 7 §9.1 line 213 |
| Is any V1 mechanism approved? | No | D-1(d), §9.1 line 226 |
| Is the lifecycle implemented in the repository? | No | Bypass audit; scope audit CONFIRMED WITHIN EXPANDED ACCESSIBLE SCOPE |
| Is the candidate space characterised? | Yes — 9 approaches, 4 insufficient, 5 plausible | Feasibility review §5 |
| Is the design document audited? | Yes — post-correction PASS | Post-correction audit |
| Is U-1 ready for owner consideration? | **No** | Seven owner-policy questions open |

---

## 4. Dependency Landscape (Summary)

Full detail, with all twelve required fields per dependency, is in **document 2**. This section summarises.

### 4.1 Counts
- **33 dependencies** in total:
  - 7 owner-policy questions (Q-01, Q-02, Q-03, Q-04, Q-07, Q-09, Q-13)
  - 14 technical dependencies (Q-05, Q-06, and twelve design/evidence items)
  - 12 governance dependencies (D-1(d), D-7/U-8, D-10/U-11, D-11/U-12, D-12/U-13, OD-02…OD-08)
- **6 technical workstreams** (A–F, document 3)
- **8 completion gates** (document 3)
- **26 risks** (document 5)
- **13 tasks** in the immediate register (document 3, §6)

### 4.2 What is already done
- Requirement definition, applicability, and non-satisfaction list — Revision 7 §9.1; corrected design §A.
- Nine-approach feasibility assessment — feasibility review.
- Corrected technical design, Sections A–M — corrected design.
- Two independent audits, both PASS at their respective stages — independent audit; post-correction audit.
- Repository presence and bypass assessment — bypass audit; scope audit.
- Evidence consolidation — consolidation report.

### 4.3 What remains
Nothing in §4.2 closes U-1. The remaining work is: (a) seven owner-policy decisions; (b) a concrete mechanism specification; (c) proof of universal enforcement; (d) operational and purge dependency resolution; (e) independent verification; (f) a U-1 readiness reassessment.

---

## 5. Dependency Graph

### 5.1 Verified sequence
The sequence proposed in the programme brief was tested against the evidence. It is **substantially accurate**, with two refinements recorded in §5.4.

```
Q-01  Conclusive proof standard  [OWNER]
  │
  ├─► Q-13  Termination vs. authority invalidation  [OWNER]   (may reshape Q-01)
  │
  ├─► Q-02  Revocation record as proof  [OWNER]
  ├─► Q-03  Transactional observation as proof  [OWNER]
  └─► Q-09  Tamper-evidence standard  [OWNER] ──► Q-04  Log scan as proof  [OWNER]

Q-07  Availability SLA  [OWNER]  (independent; required before final design)

        after Q-02/Q-03/Q-04:
Q-05  Combination of approaches  [TECHNICAL + OWNER acceptance]
  │
Q-06  Universal commit-path enforcement proof  [TECHNICAL]
  │
Technical design specification (authority schema, revocation procedure,
transaction boundaries, atomicity, journal/reconciliation)  [TECHNICAL]
  │
Independent technical verification of the design  [TECHNICAL]
  │
U-1 owner readiness reassessment  [TECHNICAL → OWNER]
  │
U-1 owner consideration  [OWNER — not authorised by this programme]
```

### 5.2 Critical path
**[INTERPRETATION]** The critical path runs:
**Q-01 → Q-13 → Q-02 → Q-03 → Q-04 → Q-05 (DEP-08) → DEP-09/S1 (method/path taxonomy; preparatory) → GATE 4 (candidate approach assessment complete; permits design specification) → technical design specification (DEP-10…DEP-20) exists → DEP-09/S2 (post-design universal-enforcement evidence) → GATE 5 → GATE 6 → GATE 7 (independent verification; requires GATE 5 and GATE 6) → GATE 8 (U-1 readiness reassessment).**

Q-01 is the single unavoidable root: no acceptance judgement (Q-02/Q-03/Q-04) can be made before the acceptance standard exists, and Q-05 (which combination) cannot be evaluated before the acceptance judgements exist.

### 5.3 Parallel workstreams
The following can proceed without owner decisions and in parallel with the critical path:

| Parallel track | Content | Blocks nothing on the critical path until |
|----------------|---------|-------------------------------------------|
| PT-1 | Q-07 availability SLA preparation (technical characterisation of transition windows) | Final design |
| PT-2 | Q-09 tamper-evidence technical characterisation (cryptographic options, MongoDB capabilities) | Q-04 |
| PT-3 | MongoDB transaction and isolation analysis | Q-05 design work |
| PT-4 | Firebase integration and TOCTOU characterisation (A-01 preserved) | Q-05 design work |
| PT-5 | Architecture and cost impact assessment | Design specification |
| PT-6 | Purge/cleanup dependency mapping (D-10/U-11, D-11/U-12, D-12/U-13) | Gate 6 |

### 5.3.1 Blocked workstreams
| Blocked item | Blocked by | Nature |
|--------------|------------|--------|
| Any V1 mechanism implementation | U-1, D-1, implementation authorisation | Prohibited pending authorisation |
| Storage provider selection | OD-02…OD-08 | Prohibited pending owner decision |
| Section 3 creation | D-9(e) | Not authorised |
| Section 2 closure | Document acceptance policy (unresolved) | Not authorised |

### 5.4 Refinements to the proposed sequence
**[INTERPRETATION]** Two adjustments to the brief's linear sequence:

1. **Q-13 should be resolved before Q-02/Q-03/Q-04, not merely alongside Q-01.** Q-13 determines whether "can no longer commit" means *process termination* or *authority invalidation*. If the owner chooses process termination, Q-02/Q-03/Q-04 (which concern authority records, transactional observation and log scans) may be moot, because none of them proves termination. Placing Q-13 after Q-01 and before Q-02 protects against answering acceptance questions that the scope decision later invalidates. Source: corrected design Q-13 line 818; feasibility review §7.3 line 441.

2. **Q-09 must precede Q-04, not run parallel to it.** Q-04 asks whether a log scan is sufficient proof; Q-09 defines the tamper-evidence standard the log must meet. Without Q-09, Q-04 cannot be answered. The brief lists both as parallel tracks; the evidence makes Q-09 a hard predecessor of Q-04. Source: corrected design Q-04 line 809, Q-09 line 814; independent audit line 504, line 506.

No owner-question classification is changed by these refinements; only ordering is recorded.

### 5.5 Dependency matrix (condensed)
Full twelve-field matrix: **document 2 §5**. Condensed dependency counts:

| Dependency group | Count | Directly blocks U-1 | Indirectly blocks U-1 |
|------------------|-------|---------------------|-----------------------|
| Owner-policy (Q-01…Q-13) | 7 | 7 | 0 |
| Technical (Q-05, Q-06, design/evidence) | 14 | 2 (Q-05, Q-06) | 12 |
| Governance (D-1(d), D-7/U-8 … OD-08) | 12 | 1 (D-1(d) context) | 11 |

### 5.6 Completion gates (logical, not calendar)
Eight gates are defined in **document 3 §5**. Earliest logical ordering:

| Gate | Title | Permits |
|------|-------|---------|
| GATE 1 | Source and requirement integrity | All subsequent work |
| GATE 2 | Owner-policy questions sufficiently prepared | Owner consideration of Q-01, Q-13, Q-07, Q-09 |
| GATE 3 | Technical evidence complete | Q-05 evaluation |
| GATE 4 | Candidate approach assessment complete | Design specification |
| GATE 5 | Universal commit-path enforcement evidence available | Design verification |
| GATE 6 | Operational and purge dependencies sufficiently resolved | U-1 readiness reassessment scope |
| GATE 7 | Technical design independently verified | U-1 readiness reassessment |
| GATE 8 | U-1 owner readiness reassessment | U-1 owner consideration (separate authorisation) |

No calendar deadlines are invented. Gates are logical states, not dates.

---

## 6. Phased Roadmap

### Phase 0 — Baseline (complete)
Requirement definition, feasibility, corrected design, two audits, repository assessment, consolidation. **Status: complete.** No further work required.

### Phase 1 — Owner-decision preparation (no owner decision taken)
Produce decision-preparation material for Q-01, Q-13, Q-07, Q-09 (document 4), and technical characterisation feeding Q-02, Q-03, Q-04. Deliverable: a decision-ready package per question. **Exit criterion: GATE 2.**

### Phase 2 — Technical evidence completion (no owner decision taken)
Complete workstreams A–F (document 3 §2): authority model evidence, transaction architecture evidence, commitment evidence, universal-enforcement method, operational behaviour mapping, architecture/cost evidence. **Exit criterion: GATE 3.**

### Phase 3 — Candidate assessment (no approval)
Evaluate the five plausible approaches (and any combination) against the owner's acceptance standard once it exists. **Exit criterion: GATE 4.** Note: this phase cannot complete before Phase 1 produces owner answers.

### Phase 4 — Design specification (technical, not approval)
Specify the chosen mechanism: authority record schema, revocation procedure, transaction boundaries, atomicity, journal/reconciliation, retention. **Exit criterion: GATE 5 (enforcement evidence) and GATE 6 (operational/purge).**

### Phase 5 — Independent verification
Independent technical audit of the design against Revision 7 and against the owner's acceptance standard. **Exit criterion: GATE 7.**

### Phase 6 — U-1 readiness reassessment
Re-run the readiness assessment (as in `..._U1_OWNER_DECISION_READINESS_ASSESSMENT.md`) against the completed evidence. **Exit criterion: GATE 8.** Only a successful GATE 8 makes U-1 *eligible* for owner consideration; it does not authorise that consideration.

### Phase 7 — U-1 owner consideration (outside this programme)
Requires separate owner action. Not authorised here.

---

## 7. Completion Criteria for the Programme Itself

This programme is complete when all six documents exist, are internally consistent, cross-referenced, and preserve the governance baseline. That condition is met by this document set.

**Programme completion does not close any dependency.** It produces the roadmap only.

---

## 8. Final Readiness Statement

| Question | Answer |
|----------|--------|
| Is V1 established? | No |
| Is any V1 mechanism approved? | No |
| Does the repository implement the lifecycle? | No |
| Is U-1 ready for owner consideration? | **No** |
| Is the shortest defensible path identified? | Yes — §5.2 and §6 |
| Does this roadmap authorise anything? | No |

**Formal U-1 status remains NOT READY FOR OWNER CONSIDERATION.** This roadmap changes no governance status.

---

## 9. Governance Baseline (Final)

| Item | Status |
|------|--------|
| OD-01 | APPROVED (limited scope) |
| OD-02–OD-08 | UNRESOLVED |
| D-1(d) | "No V1 mechanism is currently established or approved for use." |
| U-1 | NOT READY FOR OWNER CONSIDERATION |
| D-7/U-8 | PENDING/UNRESOLVED |
| D-10/U-11 | PENDING/UNRESOLVED |
| D-11/U-12 | PENDING/UNRESOLVED |
| D-12/U-13 | PENDING/UNRESOLVED |
| Section 2 | Not formally closed |
| Section 3 | Not authorized |
| Implementation | Not authorized |

---

## 10. Document Control

| Field | Value |
|-------|-------|
| Document ID | PHASE_7.3.2.15_U1_DEPENDENCY_CLOSURE_MASTER_ROADMAP.md |
| Date | 2026-11-12 |
| Classification | Documentation-only planning |
| Modifies existing documents | No |
| Resolves any owner question | No |
| Changes governance status | No |
| Authorises implementation | No |

**END OF MASTER ROADMAP**