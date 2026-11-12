# PHASE_7.3.2.15 — U-1 Final Gate and Dependency Reconciliation Register

**Document ID:** `PHASE_7.3.2.15_U1_FINAL_GATE_AND_DEPENDENCY_RECONCILIATION_REGISTER.md`  
**Type:** Documentation-only, read-only reconciliation register (no corrections applied)  
**Date:** 2026-11-12

> **Read-only.** Reconstructs register, gates, and critical path from inspected sources. No existing document modified.

**Primary sources:** `PHASE_7.3.2.15_U1_COMPLETE_DEPENDENCY_REGISTER.md` (doc 2), `PHASE_7.3.2.15_V1_TECHNICAL_WORKSTREAM_AND_GATE_PLAN.md` (doc 3), `PHASE_7.3.2.15_U1_DEPENDENCY_CLOSURE_MASTER_ROADMAP.md` (doc 1), `PHASE_7.3.2.15_U1_OWNER_DECISION_PREPARATION_MATRIX.md` (doc 4), `PHASE_7.3.2.15_V1_TECHNICAL_AND_GOVERNANCE_RISK_REGISTER.md` (doc 5), `PHASE_7.3.2.15_V1_PROOF_MECHANISM_TECHNICAL_DESIGN_SPECIFICATION_CORRECTED.md` (Q-14 lines 67, 819), `PHASE_7.3.2.15_U1_OWNER_DECISION_READINESS_ASSESSMENT.md` (Q-14 line 231 context), `PHASE_7.3.2.15_SECTION_2_REVISION_7.md`.

---

## 1. All dependency IDs (35, with current/proposed status)

| ID | Category | Type | Description (summary) | Status | U-1 relationship | Predecessors | Successors | Gate/phase context | Evidence/source |
|---|---|---|---|---|---|---|---|---|---|
| Q-01 | Owner-policy | OWNER-POLICY | Conclusive-proof acceptance standard | UNRESOLVED (current) | **Direct** | None | Q-13,Q-02,Q-03,Q-04,DEP-08 | GATE 2 prep; critical path root | Doc 2 §2; Rev 7 §9.1; corrected design line 806 |
| Q-13 | Owner-policy | OWNER-POLICY | Termination vs authority invalidation | UNRESOLVED (current) | **Direct** | Q-01 | Q-02,Q-03,Q-04 | GATE 2 prep; critical path | Doc 2 §2; corrected design line 818 |
| Q-07 | Owner-policy | OWNER-POLICY | Availability SLA during transition | UNRESOLVED (current) | **Direct** | None | Design inputs | GATE 2 prep; parallel input | Doc 2 §2; corrected design line 812 |
| Q-09 | Owner-policy | OWNER-POLICY | Tamper-evidence standard | UNRESOLVED (current) | **Direct** | None | Q-04, DEP-14, DEP-16 | GATE 2 prep; hard predecessor of Q-04 | Doc 2 §2; corrected design line 814 |
| Q-02 | Owner-policy | OWNER-POLICY | Revocation record as proof | UNRESOLVED (current) | **Direct** | Q-01 | DEP-08 | After GATE 2 answers | Doc 2 §2; corrected design line 807 |
| Q-03 | Owner-policy | OWNER-POLICY | Transactional observation as proof | UNRESOLVED (current) | **Direct** | Q-01 | DEP-08 | After GATE 2 answers | Doc 2 §2; corrected design line 808 |
| Q-04 | Owner-policy | OWNER-POLICY | Operational log scan as proof | UNRESOLVED (current) | **Direct** | Q-01, Q-09 | DEP-08 | After GATE 2 answers | Doc 2 §2; corrected design line 809 |
| DEP-08 | Technical | TECHNICAL | Q-05 technical combination of approaches | UNRESOLVED (current) | **Direct** | Q-02,Q-03,Q-04 | DEP-09 | GATE 3/4 context | Doc 2 §3 |
| DEP-08b | Technical | TECHNICAL | Q-08 TOCTOU (Firebase identity vs MongoDB authority) | PARTIALLY ANALYSED (current) | **Direct** | None (analysis) | DEP-13 | Workstream B; informs Q-01/Q-13 | Doc 2 §3; corrected design E.4/A-01 |
| DEP-09 | Technical | TECHNICAL | Q-06 no-bypass proof (single dependency; S1 method, S2 enforcement evidence) | NOT STARTED (current) | **Direct** | DEP-08; design (GATE 4 context) | GATE 5, GATE 7 | Workstream D; GATE 4→GATE 5 | Doc 2 §3; doc 3 workstream D |
| DEP-10 | Technical | TECHNICAL | Authority record design | NOT STARTED (current) | **Indirect** | Q-01,Q-13 | DEP-11,DEP-15,DEP-18 | Design phase | Doc 2 §3 |
| DEP-11 | Technical | TECHNICAL | Revocation/invalidation procedure | NOT STARTED (current) | **Indirect** | DEP-10 | Design spec | Design phase | Doc 2 §3 |
| DEP-12 | Technical | TECHNICAL | Transaction boundaries | NOT STARTED (current) | **Indirect** | Q-03 | DEP-13,DEP-17 | Workstream B/design | Doc 2 §3 |
| DEP-13 | Technical | TECHNICAL | Atomicity requirements (incl. A-01) | PARTIALLY ANALYSED (current) | **Indirect** | DEP-12 | DEP-20 | Workstream B | Doc 2 §3 |
| DEP-14 | Technical | TECHNICAL | Commitment journal design | NOT STARTED (current) | **Indirect** | Q-09 | DEP-15 | Workstream C | Doc 2 §3 |
| DEP-15 | Technical | TECHNICAL | Evidence durability | NOT STARTED (current) | **Indirect** | DEP-10,DEP-14 | Retention/design | Workstream C/A | Doc 2 §3 |
| DEP-16 | Technical | TECHNICAL | Tamper-evidence implementation requirements | NOT STARTED (current) | **Indirect** | Q-09 | Journal design | Workstream C | Doc 2 §3 |
| DEP-17 | Technical | TECHNICAL | Concurrency analysis | NOT STARTED (current) | **Indirect** | DEP-12 | Transaction design | Workstream B | Doc 2 §3 |
| DEP-18 | Technical | TECHNICAL | Recovery behaviour | NOT STARTED (current) | **Indirect** | DEP-10 | Operational design | Workstream E | Doc 2 §3 |
| DEP-19 | Technical | TECHNICAL | Retry behaviour | NOT STARTED (current) | **Indirect** | U-1 (policy) | Operational design | Workstream E | Doc 2 §3 |
| DEP-20 | Technical | TECHNICAL | Failure handling | NOT STARTED (current) | **Indirect** | DEP-13 | Failure catalogue | Workstream B/E | Doc 2 §3 |
| DEP-21 | Technical | TECHNICAL | Architecture bypass-path verification | BLOCKED (no code) (current) | **Indirect** | Implemented design | GATE 5 evidence context | Workstream D | Doc 2 §3; bypass/scope audits |
| **DEP-08c (Q-14)** | **Technical (proposed)** | TECHNICAL | PF-3 satisfied-conditional interaction with V1/U-1 (circularity) | PARTIALLY ANALYSED / UNRESOLVED (**proposed row**) | **Direct (proposed)** | Analysis context (PF-3/U-1) | U-1 resolution context | U-1 readiness; not a gate-passing item | Corrected design lines 67, 819; readiness line 231 |
| DEP-22 | Governance | GOVERNANCE | D-1(d) recorded determination (no V1 mechanism established/approved) | RECORDED (not open) (current) | **Context** (not blocker) | None | None | Baseline | Doc 2 §4; Rev 7 §9.1/§28 |
| DEP-23 | Governance | GOVERNANCE | D-7/U-8 timeout reconciliation policy | PENDING/UNRESOLVED (current) | **Indirect** | U-1; OD-02 prerequisites | OD-02 context | GATE 6 mapping | Doc 2 §4; Rev 7 |
| DEP-24 | Governance | GOVERNANCE | D-10/U-11 purge entry preconditions | PENDING/UNRESOLVED (current) | **Indirect** | U-1; purge-finalization authority | OD-03 context | GATE 6 mapping | Doc 2 §4; Rev 7 |
| DEP-25 | Governance | GOVERNANCE | D-11/U-12 cleanup order | PENDING/UNRESOLVED (current) | **Indirect** | U-1 | OD-03/OD-07 context | GATE 6 mapping | Doc 2 §4; Rev 7 |
| DEP-26 | Governance | GOVERNANCE | D-12/U-13 release/terminalisation order | PENDING/UNRESOLVED (current) | **Indirect** | U-1; CR-05 | OD-03 context | GATE 6 mapping | Doc 2 §4; Rev 7 |
| DEP-27 | Governance | GOVERNANCE | OD-02 timeout bound (D-7/U-8) | UNRESOLVED (current) | **Indirect** | U-1; DEP-23 | — | GATE 6 mapping | Doc 2 §4 |
| DEP-28 | Governance | GOVERNANCE | OD-03 storage authority | UNRESOLVED (current) | **Indirect** | U-1; DEP-24,DEP-26 | — | GATE 6 mapping | Doc 2 §4 |
| DEP-29 | Governance | GOVERNANCE | OD-04 retention/TTL | UNRESOLVED (current) | **Indirect** | None (technical) | — | Independent prep possible | Doc 2 §4 |
| DEP-30 | Governance | GOVERNANCE | OD-05 access model/TTL/CORS | UNRESOLVED (current) | **Indirect** | Provider decision | — | Blocked by provider decision | Doc 2 §4 |
| DEP-31 | Governance | GOVERNANCE | OD-06 multipart/resumable uploads | UNRESOLVED (current) | **Indirect** | Provider/size assumptions | — | Blocked by provider decision | Doc 2 §4 |
| DEP-32 | Governance | GOVERNANCE | OD-07 proof of deletion | UNRESOLVED (current) | **Indirect** | U-1; DEP-25 | — | GATE 6 mapping | Doc 2 §4 |
| DEP-33 | Governance | GOVERNANCE | OD-08 path scoping | UNRESOLVED (current) | **Indirect** | Provider decision | — | Blocked by provider decision | Doc 2 §4 |

**Notes:** DEP-09 is one dependency with stages S1/S2 (not separate rows). Q-06 is not an independent dependency ID. Q-14 is proposed (not currently in doc 2). No dependency counted twice.

---

## 2. Dependency categories and counts

| Category | IDs | Count (current) | Count (with Q-14) |
|---|---|---:|---:|
| Owner-policy | Q-01,Q-13,Q-07,Q-09,Q-02,Q-03,Q-04 | 7 | 7 |
| Technical | DEP-08,DEP-08b,DEP-09,DEP-10..DEP-21 (+Q-14 proposed) | 15 | 16 |
| Governance | DEP-22..DEP-33 | 12 | 12 |
| **Total unique** |  | **34** | **35** |

---

## 3. Direct blockers, indirect blockers, context, supporting/non-blocking

| Classification | IDs | Current | With Q-14 |
|---|---|---:|---:|
| **Direct blockers** | Q-01,Q-13,Q-07,Q-09,Q-02,Q-03,Q-04,DEP-08,DEP-08b,DEP-09 (+Q-14 proposed) | 10 | 11 |
| **Indirect blockers** | DEP-10,DEP-11,DEP-12,DEP-13,DEP-14,DEP-15,DEP-16,DEP-17,DEP-18,DEP-19,DEP-20,DEP-21,DEP-23,DEP-24,DEP-25,DEP-26,DEP-27,DEP-28,DEP-29,DEP-30,DEP-31,DEP-32,DEP-33 | 23 | 23 |
| **Context dependencies** | DEP-22 | 1 | 1 |
| **Supporting/non-blocking (residual category)** | None | 0 | 0 |
| **Total** |  | **34** | **35** |

**DEP-22:** D-1(d) recorded determination; Context (starting condition), not a blocker. Counted once.

---

## 4. DEP-09 and Q-14 specifics

- **DEP-09:** Single row (doc 2). **S1:** method definition/path taxonomy (doc 3 D-1/D-2; preparatory; not a doc 3-stated GATE 4 entry/completion requirement). **S2:** post-design universal-enforcement evidence (GATE 5). Sequence: `Q-05 → DEP-09/S1 (preparatory) → GATE 4 (candidate approach assessment complete; permits design specification) → technical design specification (DEP-10…DEP-20) exists → DEP-09/S2 (post-design universal-enforcement evidence) → GATE 5 (requires GATE 4 and design specification exists)`.
- **Q-06:** Stage/requirement within DEP-09, not a separate dependency row.
- **Q-14 (DEP-08c):** Proposed technical direct blocker; unresolved; PF-3 satisfied-conditional circularity with U-1 (corrected design lines 67, 819; readiness line 231). Excluded from seven owner-policy questions.

---

## 5. Seven owner-policy questions

| ID | Status | Role | Key predecessor/successor |
|---|---|---|---|
| Q-01 | UNRESOLVED | Direct blocker, root | → Q-13,Q-02,Q-03,Q-04,DEP-08 |
| Q-13 | UNRESOLVED | Direct blocker | Q-01 → Q-02,Q-03,Q-04 |
| Q-07 | UNRESOLVED | Direct blocker | Independent; design input |
| Q-09 | UNRESOLVED | Direct blocker | → Q-04,DEP-14,DEP-16 (hard predecessor of Q-04) |
| Q-02 | UNRESOLVED | Direct blocker | Q-01 → DEP-08 |
| Q-03 | UNRESOLVED | Direct blocker | Q-01 → DEP-08 |
| Q-04 | UNRESOLVED | Direct blocker | Q-01,Q-09 → DEP-08 |

Preparation: Q-01,Q-13,Q-07,Q-09 prepared (doc 4); Q-02,Q-03,Q-04 dependent/not prepared. No question resolved.

---

## 6. All eight gates — exact definitions, status, predecessors/successors

| Gate | Exact authoritative title | Purpose | Entry conditions | Predecessors | Successors | Required evidence | Exit conditions | Current status | Responsible authority | Source |
|---|---|---|---|---|---|---|---|---|---|---|
| GATE 1 | Source and requirement integrity | Verify source/requirement integrity and baseline | Sources available | None | All subsequent | Verified requirement text; baseline; conflicts/limitations recorded | Requirement/baseline/limitations verified | **SATISFIED** | Technical | Doc 3 |
| GATE 2 | Owner-policy questions sufficiently prepared | Prepare decision packages; answers not taken | GATE 1 | GATE 1 | GATE 4 (with GATE 3) | Packages for Q-01,Q-13,Q-07,Q-09; characterisation for Q-02,Q-03,Q-04 | Preparation complete; no question answered | **NOT PASSED** | Technical/Owner | Doc 3,4 |
| GATE 3 | Technical evidence complete | Complete evidence for Q-05 evaluation | GATE 1; workstreams A,B,C,F substantially complete | GATE 1 | GATE 4 (with GATE 2) | Workstream deliverables traceable to Revision 7 | Evidence complete | **NOT STARTED** | Technical | Doc 3 |
| GATE 4 | **Candidate approach assessment complete** | Evaluate plausible approaches/combinations against owner acceptance standard | GATE 2 (owner answers) and GATE 3 | GATE 2, GATE 3 | Design specification (enabled); path to DEP-09/S2, GATE 5 | Defensible mapping with residual risk stated | Assessment complete | **NOT STARTED** | Technical; Owner acceptance | Doc 3 |
| GATE 5 | Universal commit-path enforcement evidence available | Per-path enforcement evidence for every commit-path class | GATE 4; design specification exists | GATE 4 (+ design) | GATE 7 | Per-path enforcement evidence; residual bypass risk stated | Every path class mapped/enforced | **NOT STARTED** | Technical | Doc 3 |
| GATE 6 | Operational and purge dependencies sufficiently resolved | Map dependencies/unresolved owners (not resolve) | GATE 1; workstream E | GATE 1 | GATE 7 (with GATE 5); scopes GATE 8 | Four-domain map; recovery/retry; cleanup/purge dependency map | Mapping complete; no conflation | **MAPPED (owner decisions outstanding)** | Technical/Owner | Doc 3 |
| GATE 7 | Technical design independently verified | Independent audit of design against Rev 7 and acceptance standard | GATE 5, GATE 6 | GATE 5, GATE 6 | GATE 8 | Independent audit with findings dispositioned | Audit criteria met | **NOT STARTED** | Independent reviewer | Doc 3 |
| GATE 8 | U-1 owner readiness reassessment | Reassess U-1 eligibility for owner consideration | GATE 7 | GATE 7 | U-1 owner consideration (separate authorization) | Readiness verdict with evidence per criterion | Criteria met for eligibility assessment | **NOT STARTED** | Technical/Owner | Doc 3 |

---

## 7. Critical path (reconstructed)

- **Owner-policy:** `Q-01 → Q-13 → Q-02 → Q-03 → Q-04` with `Q-09 → Q-04` hard predecessor; `Q-07` parallel input.
- **Technical/gates:** `DEP-08 (Q-05) → DEP-09/S1 (method/path taxonomy; preparatory) → GATE 4 (candidate approach assessment complete; permits design specification) → technical design specification (DEP-10…DEP-20) exists → DEP-09/S2 (post-design universal-enforcement evidence) → GATE 5 → GATE 6 → GATE 7 → GATE 8`.
- **Constraints:** GATE 7 depends on GATE 5 and GATE 6. No circular dependency. No gate marked complete without evidence. GATE 4 is not design completion and precedes technical design specification. Design specification must exist before GATE 5. DEP-09/S1 is preparatory (not a GATE 4 entry/completion requirement per doc 3). DEP-09/S2 requires design context; GATE 5 requires enforcement evidence (DEP-21 blocked by no implementation).

---

## 8. Evidence requirements and source citations (consolidated)

- **Register:** Doc 2 §§1–6 (IDs, rows, counts, critical path).
- **Gates/workstreams:** Doc 3 §§2–6 (workstream D S1/S2, GATE 1–8 definitions/status).
- **Roadmap/critical path:** Doc 1 §§4–6.
- **Owner-policy prep:** Doc 4 §§1–8.
- **Risks:** Doc 5 (26 risks; R-27 proposed externally).
- **Q-14:** Corrected V1 technical design specification lines 67, 819; readiness assessment line 231.
- **Governance baseline:** Revision 7 (§9.1, §27, §28 and cited passages), consolidation/bypass/scope/readiness/audit reports as referenced in programme artifacts.
- **Prior reconciliations/audits:** Direct-blocker, comprehensive dependency/gate, pre-audit integrity, second correction package, targeted-correction-package independent audit.
