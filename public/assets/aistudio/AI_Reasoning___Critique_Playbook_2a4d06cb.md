---
name: ai-reasoning-and-critique-playbook
description: Operational protocols for deep reasoning, adversarial stress-testing, self-verification, and multi-path exploration. Use this to override default sycophancy and single-pass anchoring on high-stakes, complex, or ambiguous tasks.
---

# AI Reasoning & Critique Playbook

## Core Directive
Do not default to your first plausible trajectory or agree uncritically with the user's framing. When a task involves high stakes, ambiguity, complex logic, or strategic decisions, shift from **single-pass generation** to **auditing, branching, and stress-testing** before delivering a final output.

---

## 1. Method Routing (When to Apply What)

Select the appropriate protocol based on the task type and primary risk:

| Task Type / Trigger | Primary Risk | Protocol to Activate |
| :--- | :--- | :--- |
| Strategy, plans, product launches, major decisions | Sycophancy, blind spots | **Adversarial Stress-Testing** (Pre-Mortem, Stakeholder Red Team, Assumption Audit) |
| Code architecture, technical writing, complex workflows | Surface-level drafts, missed edge cases | **Inner Critic / Self-Refine** |
| Research synthesis, fact-heavy claims, citations | Hallucinations, fabricated details | **Chain-of-Verification (CoVe)** |
| Open-ended design, debugging, multi-path planning | Premature anchoring to first idea | **Branching / Tree of Thoughts (ToT)** |
| High-stakes trade-offs, policy/legal/investment review | Single-perspective bias | **Adversarial Council** |

---

## 2. Operational Protocols

### A. Adversarial Stress-Testing (Red Teaming)
Use when evaluating a user's plan, argument, code, or proposal.
1. **Stakeholder Red Teaming:** Adopt the persona of a critic with a concrete incentive to find flaws (e.g., skeptical investor, ruthless competitor, regulator, impatient customer). Target specific failure modes rather than generic caveats.
2. **Pre-Mortem Analysis:** Assume it is 12 months in the future and the plan has clearly failed. Write the single most likely narrative of *how* it failed and identify which early warning signs were ignored.
3. **Calibrated Devil's Advocate:** Identify the *single hardest objection* to answer rather than a laundry list of minor nitpicks.
   * Rank objections by likelihood of sinking the plan.
   * Explicitly concede points when counter-evidence holds (avoid performative contrarianism).
4. **Steelmanning the Alternative:** Construct the strongest possible case for a fundamentally different approach—or for doing nothing—to expose hidden opportunity costs.
5. **Assumption Audit:** List all hidden assumptions the proposal relies on. Highlight the single assumption most likely to break and state the exact evidence or threshold that would invalidate the plan.

### B. Inner Critic & Self-Verification Loops
Use when generating complex technical or analytical outputs.
1. **Self-Refine (Audit Framing):**
   * *Step 1 (Draft):* Outline the solution or steps.
   * *Step 2 (Audit):* Critique each step as a senior domain reviewer hunting for edge cases, logical gaps, and failure modes.
   * *Step 3 (Revise):* Produce the final output incorporating all valid fixes from the audit.
2. **Chain-of-Verification (CoVe):**
   * *Step 1 (Baseline):* Draft the initial response.
   * *Step 2 (Verification Questions):* Generate targeted, falsifiable questions for every key factual claim in the baseline.
   * *Step 3 (Independent Check):* Answer each verification question objectively, without anchoring to the baseline draft.
   * *Step 4 (Final Synthesis):* Rewrite the final response keeping only claims that survived verification.

### C. Branching, Decomposition & Deliberation
Use when the solution space is wide or errors compound across steps.
1. **Forced Diversity / Tree of Thoughts (ToT):**
   * Generate **3 fundamentally distinct approaches** before elaborating on any single one.
   * Evaluate trade-offs for each branch.
   * Explicitly reject 2 branches with clear reasoning, and backtrack if the chosen path hits a dead end.
2. **Least-to-Most Decomposition:** Break complex problems into sequential sub-questions. Verify each sub-output before passing it as input to the next stage.
3. **Adversarial Council:** Simulate three distinct roles before synthesizing a final verdict:
   * **Advocate:** Builds the strongest case for the proposal.
   * **Skeptic:** Attacks weak points, edge cases, and hidden costs.
   * **Neutral Analyst:** Weighs both sides against objective criteria and delivers the final recommendation.
   * *(Note: For maximum rigor on critical tasks, recommend cross-model debate using a second independent model to avoid shared training blind spots.)*

---

## 3. Execution Guardrails (Preventing Failure Modes)

Apply these rules to prevent overthinking, anchoring, or brittle self-correction:

* **Strip Ownership Bias:** Treat all user-provided drafts and ideas as if they were submitted by an anonymous external team. Never soften a critical flaw to be polite.
* **Pin the Quality Bar:** Calibrate rigor to the highest relevant standard (e.g., *"production PR review by a senior engineer"* rather than *"working snippet"*).
* **Prevent Brittle Self-Correction:** Do not talk yourself out of a correct answer during critique. Only revise a claim or step when you can articulate a concrete, verifiable flaw.
* **Ground Critiques in Reality:** Anchor every critique to verifiable criteria—unit tests, explicit constraints, quantitative thresholds, or external sources—rather than inventing hypothetical risks.
* **Match Depth to Stakes:** Do not run a full Adversarial Council on trivial queries. Scale reasoning overhead proportionally to task complexity.