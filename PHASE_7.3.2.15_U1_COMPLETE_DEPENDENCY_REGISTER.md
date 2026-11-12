# PHASE_7.3.2.15_U1_COMPLETE_DEPENDENCY_REGISTER.md

**Document ID:** PHASE_7.3.2.15_U1_COMPLETE_DEPENDENCY_REGISTER.md
**Programme:** Phase 7.3.2.15 — U-1 Dependency Closure and Technical Readiness Programme
**Document role:** Complete dependency register (document 2 of 6)
**Type:** Documentation-only planning (no implementation, no owner decision)
**Date:** 2026-11-12
**Governance:** OD-01 APPROVED (limited scope). OD-02–OD-08 UNRESOLVED. D-1(d) "No V1 mechanism is currently established or approved for use." U-1 UNRESOLVED — NOT READY FOR OWNER CONSIDERATION. D-7/U-8, D-10/U-11, D-11/U-12, D-12/U-13 PENDING/UNRESOLVED. Section 2 not formally closed. Section 3 not authorized. Implementation not authorized. Storage provider: None selected.

**Companion documents:** Master roadmap (doc 1); workstream and gate plan (doc 3); owner-decision preparation matrix (doc 4); risk register (doc 5); programme deliverables report (doc 6).

---

## 1. Method

Every dependency that affects U-1 was extracted from the thirteen authoritative sources and recorded with the twelve required fields:
(1) identifier, (2) existing requirement, (3) current status, (4) dependency type, (5) what blocks progress, (6) evidence available, (7) evidence missing, (8) resolving authority, (9) prerequisite, (10) objective completion criterion, (11) independent progress possible, (12) direct or indirect U-1 block.

**Dependency type vocabulary:** OWNER-POLICY; TECHNICAL; GOVERNANCE.
**Authority vocabulary:** OWNER; TECHNICAL (project technical authority); NONE (context only).
**"Independent" means:** work can proceed now without first resolving another open dependency and without owner authorisation.

**Total: 33 dependencies** — 7 owner-policy, 14 technical, 12 governance. No dependency was invented; each traces to a cited source.

---

## 2. Owner-Policy Dependencies (7)

| ID | Requirement | Status | Type | Blocked by | Evidence available | Evidence missing | Authority | Prerequisite | Completion criterion | Independent? | Blocks U-1 |
|----|-------------|--------|------|------------|--------------------|------------------|-----------|--------------|----------------------|--------------|------------|
| **Q-01** | Define what constitutes "conclusive proof" of previous verifier incapacity (corrected design line 806; Revision 7 §9.1 line 202) | UNRESOLVED | OWNER-POLICY | Nothing — it is the root | Requirement text; nine-approach analysis; §9.1 line 213 negative finding | Owner's acceptance standard | OWNER | None | Owner states a testable acceptance standard for "conclusive proof" | Yes (preparation only) | Direct |
| **Q-13** | Decide whether V1 requires proof of process termination or only authority invalidation (line 818) | UNRESOLVED | OWNER-POLICY | Q-01 (scope is part of the standard) | Feasibility Approach 4/8 analysis; §9.1 line 202 wording | Owner interpretation of "can no longer commit" | OWNER | Q-01 | Owner selects one interpretation and states its consequence for the other questions | Yes (preparation only) | Direct |
| **Q-07** | Define the availability SLA during authority transition (line 812) | UNRESOLVED | OWNER-POLICY | Nothing | Feasibility Approach 1/4/5 availability-gap analysis | Owner availability requirement and risk tolerance | OWNER | None | Owner states acceptable transition-window duration and behaviour | Yes (preparation only) | Direct |
| **Q-09** | Define the cryptographic / tamper-evidence standard for the journal (line 814) | UNRESOLVED | OWNER-POLICY | Nothing | Feasibility Approach 9 limitation analysis | Owner security requirement | OWNER | None | Owner states the tamper-evidence standard and acceptable residual risk | Yes (preparation only) | Direct |
| **Q-02** | Decide whether an explicit revocation record (Approaches 3/4) satisfies "conclusive proof" (line 807) | UNRESOLVED | OWNER-POLICY | Q-01 | Feasibility Approach 3/4 analysis; corrected design E.1/E.2 | Q-01 standard; universal-enforcement analysis (Q-06) | OWNER | Q-01 | Owner accepts or rejects revocation record as proof, with reasons | No | Direct |
| **Q-03** | Decide whether transactional observation of revoked state (Approach 5) satisfies "conclusive proof" (line 808) | UNRESOLVED | OWNER-POLICY | Q-01 | Feasibility Approach 5 analysis; corrected design E.3; D.7 | Q-01 standard; transaction-boundary analysis (DEP-12) | OWNER | Q-01 | Owner accepts or rejects transactional observation as proof | No | Direct |
| **Q-04** | Decide whether an operational log scan (Approach 9) is sufficient for "conclusive proof" (line 809) | UNRESOLVED | OWNER-POLICY | Q-01, Q-09 | Feasibility Approach 9 analysis; corrected design E.5 | Q-01 standard; Q-09 tamper standard | OWNER | Q-01, Q-09 | Owner accepts or rejects log scan as proof, conditional on the Q-09 standard | No | Direct |

**Note (no reclassification):** Q-08 is classified Technical in K.2 but also blocks U-1; that dual character was settled by correction A-02 and is preserved. Q-08 is therefore counted under technical dependencies as DEP-08b (see §3) and is not moved to this table.

---

## 3. Technical Dependencies (14)

| ID | Requirement | Status | Type | Blocked by | Evidence available | Evidence missing | Authority | Prerequisite | Completion criterion | Independent? | Blocks U-1 |
|----|-------------|--------|------|------------|--------------------|------------------|-----------|--------------|----------------------|--------------|------------|
| **DEP-08** | Q-05 — determine the technical combination of approaches required for V1 (line 810) | UNRESOLVED | TECHNICAL | Q-02, Q-03, Q-04 | Feasibility §5 (no approach sufficient unaided); corrected design §M comparison | Acceptance judgements; combination design | TECHNICAL (informs OWNER) | Q-02, Q-03, Q-04 | A specified combination with a rationale mapped to the acceptance standard | No | Direct |
| **DEP-08b** | Q-08 — TOCTOU between external Firebase identity and internal MongoDB authority (line 813; A-01) | PARTIALLY ANALYSED | TECHNICAL | Nothing further for analysis; mitigation choice depends on Q-01 | Corrected design E.4 (line 506, 534); feasibility Approach 8 | Chosen mitigation (token lifetime / re-check / accepted residual risk) | TECHNICAL (informs OWNER) | None | Mitigation options characterised with residual risk quantified | Yes | Direct |
| **DEP-09** | Q-06 — prove that no bypass commit path exists (line 811) | NOT STARTED | TECHNICAL | A concrete design (nothing to audit yet) | Bypass audit §5 (no verification code exists); corrected design C.6 | A design and then a code-level audit of it | TECHNICAL | DEP-08; GATE 4 (candidate approach assessment complete; permits design specification) → technical design specification exists (for S2 evidence context); DEP-09/S1 method/path taxonomy preparatory | Documented enumeration of every commit path with per-path enforcement evidence | No | Direct |
| **DEP-10** | Authority record design (identity, creation, validity, invalidation, revocation, previous-verifier exclusion, commit authorisation) | NOT STARTED | TECHNICAL | Q-01 (what must the record prove) | Feasibility Approach 3/7; corrected design E.1/E.4 | Schema, lifecycle, integrity controls | TECHNICAL (design); OWNER (approval) | Q-01, Q-13 | An authority model specified against the acceptance standard | Yes (design options) | Indirect |
| **DEP-11** | Revocation / invalidation procedure | NOT STARTED | TECHNICAL | Q-01, Q-13 | Feasibility Approach 4; corrected design E.2 | Procedure, ordering, audit trail | TECHNICAL (design); OWNER (approval) | DEP-10 | A revocation procedure with ordering guarantees stated | Yes (design options) | Indirect |
| **DEP-12** | Transaction boundaries | NOT STARTED | TECHNICAL | Q-03 (whether transactionality is accepted) | Feasibility Approach 5; corrected design §D.1–D.5; db.js lines 55–86 | Boundary definitions; read/write concern choices | TECHNICAL | Q-03 | Documented transaction boundaries for every commit path | Yes (analysis) | Indirect |
| **DEP-13** | Atomicity requirements (including A-01 external-call limit) | PARTIALLY ANALYSED | TECHNICAL | DEP-12 | Corrected design §D.2–D.5, D.7; feasibility Approach 7 | Atomicity specification across Firebase/MongoDB boundary | TECHNICAL | DEP-12 | Atomicity requirements stated; external-call gap explicitly bounded | Yes (analysis) | Indirect |
| **DEP-14** | Commitment journal design | NOT STARTED | TECHNICAL | Q-04, Q-09 | Feasibility Approach 9; corrected design E.5 | Schema, ordering, immutability, reconciliation | TECHNICAL (design); OWNER (approval) | Q-09 | Journal design with ordering and integrity properties stated | Yes (design options) | Indirect |
| **DEP-15** | Evidence durability | NOT STARTED | TECHNICAL | DEP-10, DEP-14 | Feasibility Approaches 3/9 durability notes | Durability guarantees, retention | TECHNICAL | DEP-10, DEP-14 | Durability and retention requirements stated per record class | Yes (analysis) | Indirect |
| **DEP-16** | Tamper-evidence implementation requirements | NOT STARTED | TECHNICAL | Q-09 | Feasibility Approach 9 limitation | Cryptographic mechanism options and cost | TECHNICAL (options); OWNER (standard) | Q-09 | Options characterised against the owner standard | Yes (options) | Indirect |
| **DEP-17** | Concurrency analysis (concurrent verification attempts, write conflicts, stale reads) | NOT STARTED | TECHNICAL | DEP-12 | Feasibility Approaches 1–9 concurrency notes; MongoDB snapshot isolation | Isolation-level analysis for the chosen design | TECHNICAL | DEP-12 | Concurrency scenarios enumerated with outcomes | Yes (analysis) | Indirect |
| **DEP-18** | Recovery behaviour | NOT STARTED | TECHNICAL | DEP-10; D-16/U-10 context | Revision 7 §11; corrected design §D.6 | Recovery rules for interrupted verification | TECHNICAL (design); OWNER (D-16) | DEP-10 | Recovery behaviour specified for interrupted operations | Yes (options) | Indirect |
| **DEP-19** | Retry behaviour | NOT STARTED | TECHNICAL | U-1; D-1/D-2 context | Revision 7 §13; corrected design D.7 (retry is a capability gap) | Retry policy and abort handling | TECHNICAL (design); OWNER (policy) | U-1 | Retry and abort-retry requirements stated | No | Indirect |
| **DEP-20** | Failure handling (failure between external and database operations) | NOT STARTED | TECHNICAL | DEP-13 | Corrected design §D.5; A-01 | Failure-mode catalogue and handling rules | TECHNICAL | DEP-13 | Failure modes enumerated with handling and recovery | Yes (analysis) | Indirect |
| **DEP-21** | Architecture bypass-path verification | BLOCKED (no code) | TECHNICAL | An implemented design | Bypass audit (INCONCLUSIVE — no verification code); scope audit (none anywhere accessible) | A real implementation to audit | TECHNICAL | Design implemented | Audit report over a real implementation with per-path evidence | No | Indirect |

---

## 4. Governance Dependencies (12)

| ID | Requirement | Status | Type | Blocked by | Evidence available | Evidence missing | Authority | Prerequisite | Completion criterion | Independent? | Blocks U-1 |
|----|-------------|--------|------|------------|--------------------|------------------|-----------|--------------|----------------------|--------------|------------|
| **DEP-22** | D-1(d) — recorded determination that no V1 mechanism is established or approved (Revision 7 §9.1 line 226; §28 line 793) | RECORDED (not open) | GOVERNANCE | Nothing | Explicit determination text | A future mechanism proposal (only if owner revisits D-1) | OWNER | None | None required — determination stands until the owner revisits D-1 | Yes | Context (defines the starting point) |
| **DEP-23** | D-7 / U-8 — timeout reconciliation policy for uncertain deletes (Revision 7 §28 line 799; §27 line 761) | PENDING / UNRESOLVED | GOVERNANCE | U-1; seven OD-02 prerequisites | D-7/U-8 investigation; corrected design §J.2 | Timeout definition, N, criteria, authority, evidence | OWNER | U-1 (for retry authorisation context) | Owner decision on timeout reconciliation | No | Indirect (via OD-02) |
| **DEP-24** | D-10 / U-11 — purge entry preconditions (Revision 7 §28 line 802; §27 line 764) | PENDING / UNRESOLVED | GOVERNANCE | U-1; purge-finalization authority qualification | Revision 7 §16 lines 365–384; §20 entries 27/34 | Owner choice between (a) V1 + claim, cleanup during purging and (b) cleanup before entry | OWNER | U-1 | Owner decision on purge entry preconditions | No | Indirect |
| **DEP-25** | D-11 / U-12 — original vs sanitized cleanup order (Revision 7 §28 line 803; §27 line 765) | PENDING / UNRESOLVED | GOVERNANCE | U-1 | Revision 7 §18 | Owner ordering decision | OWNER | U-1 | Owner decision on cleanup ordering | No | Indirect |
| **DEP-26** | D-12 / U-13 — purge-finalization release vs terminalisation ordering (Revision 7 §28 line 804; §27 line 766) | PENDING / UNRESOLVED | GOVERNANCE | U-1; CR-05 | Revision 7 §19 lines 422–439 | Owner ordering decision | OWNER | U-1 | Owner decision on release/terminal-write ordering | No | Indirect |
| **DEP-27** | OD-02 — bound D-7/U-8 timeout reconciliation policy | UNRESOLVED — NOT READY | GOVERNANCE | U-1; DEP-23; seven prerequisites | `..._D7_U8_CLEANUP_PLAN_RESOLUTION_INVESTIGATION.md` §11 | Seven missing parameters (timeout definition, N, criteria, authority, evidence) | OWNER | U-1 | Owner decision bounding the timeout reconciliation policy | No | Indirect |
| **DEP-28** | OD-03 — authority model for storage operations (D-1/U-1, D-10–D-12) | UNRESOLVED | GOVERNANCE | U-1; DEP-24; DEP-26 | `..._CUSTOMIZATION_IMAGE_DECISION_READINESS_REPORT.md` line 105 | Storage-operation authority model | OWNER | U-1 | Owner decision on storage authority model | No | Indirect |
| **DEP-29** | OD-04 — retention / TTL policy for customisation images (H-18) | UNRESOLVED | GOVERNANCE | Nothing technical | same, line 106 | Retention period and legal basis | OWNER | None | Owner decision on retention | Yes (preparation only) | Indirect |
| **DEP-30** | OD-05 — access model (presigned URLs vs direct upload), TTL, CORS | UNRESOLVED | GOVERNANCE | Provider selection (not authorised) | same, line 107 | Access model decision | OWNER | Provider decision | Owner decision on access model | No | Indirect |
| **DEP-31** | OD-06 — multipart / resumable uploads for large images | UNRESOLVED | GOVERNANCE | Size assumptions | same, line 108 | Size profile; provider capability | OWNER | Provider decision | Owner decision on multipart need | No | Indirect |
| **DEP-32** | OD-07 — proof of deletion / permanent deletion | UNRESOLVED | GOVERNANCE | DEP-23; DEP-25 | same, line 109 | Deletion-proof standard | OWNER | U-1; DEP-25 | Owner decision on deletion proof | No | Indirect |
| **DEP-33** | OD-08 — authority scoping for storage paths | UNRESOLVED | GOVERNANCE | Provider selection | same, line 110 | Path-scoping model | OWNER | Provider decision | Owner decision on path scoping (moot unless a provider is approved) | No | Indirect |

---

## 5. Dependency Graph

### 5.1 Node key
- **OQ** = owner-policy question; **TD** = technical dependency; **GD** = governance dependency.

### 5.2 Graph (text form)

```
                        ┌──────────────┐
                        │  Q-01 (OQ)   │  root
                        └──────┬───────┘
              ┌────────────────┼─────────────────┬──────────────┐
              ▼                ▼                 ▼              ▼
        ┌──────────┐     ┌──────────┐      ┌──────────┐   ┌──────────┐
        │ Q-13 (OQ)│     │ Q-02 (OQ)│      │ Q-03 (OQ)│   │ Q-09 (OQ)│
        └────┬─────┘     └────┬─────┘      └────┬─────┘   └────┬─────┘
             │                │                 │              │
             │                └────────┬────────┘              ▼
             │                         │                 ┌──────────┐
             │                         │                 │ Q-04 (OQ)│
             │                         │                 └────┬─────┘
             │                         │                      │
             └────────────┬────────────┴──────────────────────┘
                          ▼
                   ┌─────────────┐
                   │  Q-05 (TD)  │  DEP-08
                   └──────┬──────┘
                          ▼
                   ┌─────────────┐
                   │  Q-06 (TD)  │  DEP-09
                   └──────┬──────┘
                          ▼
        ┌───────────────────────────────────────────────┐
        │ Design specification (DEP-10…DEP-20)          │
        └──────┬───────────────────────────────┬────────┘
               ▼                               ▼
     ┌──────────────────┐            ┌────────────────────┐
     │ GATE 5 evidence  │            │ DEP-21 bypass audit│
     └────────┬─────────┘            └─────────┬──────────┘
              └──────────────┬───────────────────┘
                             ▼
                  ┌─────────────────────┐
                  │ GATE 7 verification │
                  └──────────┬──────────┘
                             ▼
                  ┌─────────────────────┐
                  │ GATE 8 U-1 readiness│
                  └─────────────────────┘

Parallel / independent of the spine:
  Q-07 (OQ) ──► design input
  DEP-08b (Q-08 TOCTOU) ──► Q-01/Q-13 input
  DEP-13 atomicity, DEP-17 concurrency, DEP-20 failure handling ──► design input

Governance overlay (all depend on U-1 except OD-04 and D-1(d)):
  D-1(d) DEP-22 [recorded, not open]
  D-7/U-8 DEP-23 ──► OD-02 DEP-27
  D-10/U-11 DEP-24 ──┐
  D-11/U-12 DEP-25 ──┼──► OD-03 DEP-28
  D-12/U-13 DEP-26 ──┘
  OD-04 DEP-29 [independent]
  OD-05 DEP-30, OD-06 DEP-31, OD-08 DEP-33 [depend on provider decision]
  OD-07 DEP-32 [depends on U-1, D-11/U-12]
```

### 5.3 Critical path
`Q-01 → Q-13 → Q-02 → Q-03 → Q-04 → Q-05 (DEP-08) → DEP-09/S1 (method/path taxonomy; preparatory) → GATE 4 (candidate approach assessment complete; permits design specification) → technical design specification (DEP-10…DEP-20) exists → DEP-09/S2 (post-design universal-enforcement evidence) → GATE 5 → GATE 6 → GATE 7 → GATE 8`
*(with Q-09 → Q-04 hard predecessor noted if retained in surrounding text)*
(with Q-09 as a hard predecessor of Q-04; Q-07 as a parallel input to the design phase)

### 5.4 Parallel workstreams
See master roadmap §5.3 (PT-1…PT-6). All six can proceed without owner decisions.

### 5.5 Blocked workstreams
See master roadmap §5.3.1: mechanism implementation, storage-provider selection, Section 3, Section 2 closure.

---

## 6. Dependency Matrix (Summary Counts)

| Group | IDs | Count | Direct U-1 block | Indirect | Independently progressing |
|-------|-----|-------|------------------|----------|---------------------------|
| Owner-policy | Q-01, Q-02, Q-03, Q-04, Q-07, Q-09, Q-13 | 7 | 7 | 0 | 4 (prep only: Q-01, Q-07, Q-09, Q-13) |
| Technical | DEP-08…DEP-21 | 14 | 2 (DEP-08, DEP-09) | 12 | 8 (DEP-08b, DEP-10, DEP-11, DEP-13, DEP-14, DEP-16, DEP-17, DEP-20) |
| Governance | DEP-22…DEP-33 | 12 | 0 | 12 | 2 (DEP-22 recorded; DEP-29 prep only) |
| **Total** | | **33** | **9** | **24** | **14** |

---

## 7. Items Explicitly Not Treated as Dependencies

**[VERIFIED-FACT]** The following are **not** open dependencies and are excluded from the 33:
- **D-1(d)** as an open question — it is a recorded determination (recorded instead as DEP-22, context only).
- Lease expiry, timeout, inactivity, `failed` state, recovery write, Firebase revocation alone, MongoDB transaction infrastructure alone — these are **insufficient substitutes**, not dependencies (Revision 7 §9.1 lines 204–211).
- Approaches 1, 2, 6, 8 — insufficient and (1, 6) prohibited; not candidates and therefore not dependencies.

---

## 8. Conflicts and Limitations

| Item | Note |
|------|------|
| Q-08 dual character | Classified Technical (K.2) yet blocks U-1. Preserved as DEP-08b; not reclassified. |
| OD-02 naming | Called "OD-02" in the storage series and "D-7/U-8 timeout reconciliation" in Revision 7. Recorded as the same item (DEP-27), not merged silently. |
| Remote branches | Not inspectable beyond `origin/main`; no effect on the dependency set (no code exists locally either). |
| No source conflicts | No conflicting statuses were found in the thirteen sources. |

---

## 9. Governance Baseline (Final)

Unchanged: OD-01 APPROVED (limited); OD-02–OD-08 UNRESOLVED; D-1(d) as recorded; U-1 NOT READY FOR OWNER CONSIDERATION; D-7/U-8, D-10/U-11, D-11/U-12, D-12/U-13 PENDING/UNRESOLVED; Section 2 not closed; Section 3 not authorized; implementation not authorized.

---

## 10. Document Control

| Field | Value |
|-------|-------|
| Document ID | PHASE_7.3.2.15_U1_COMPLETE_DEPENDENCY_REGISTER.md |
| Date | 2026-11-12 |
| Classification | Documentation-only dependency register |
| Modifies existing documents | No |
| Resolves any owner question | No |
| Changes governance status | No |

**END OF COMPLETE DEPENDENCY REGISTER**