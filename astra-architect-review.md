# Architecture review handoff

Any human or AI session can use this protocol. The filename is a stable entry point. Roles and permissions belong to the assignment, independent of the model or provider.

## Where to work

This public file contains instructions only. Use the owner's designated **private** copy of `astra-architect-review.md` for assignments, approvals and results. Read the exact record ID given by the owner. If the private copy is missing, stale or inaccessible, request the current record through the owner's private channel. Never create a second queue.

Keep private analysis, device information, approval history, logs and evidence out of this repository, public issues, pull requests, CI logs and public artifacts. Only public-safe product issues and process updates follow the normal repository workflow.

## How to take a turn

1. Read [AGENTS.md](AGENTS.md), [CLAUDE.md](CLAUDE.md), the target repository's instructions and the relevant [specs](specs/index.md). Follow the [writer lock](specs/handoff.md), [handoff rules](specs/working-method.md) and [release policy](specs/release-cycle.md). A request to read a review never grants permission to change files, use a device or run a build.
2. Match the owner-approved ID, role, target repository, branch, baseline SHA, scope and acceptance criteria. Compare the assigned revision with the current checkout. Report differences that affect scope or evidence before proceeding. Do not reset another session's work.
3. Check the assigned writer and latest checkpoint before taking over. A quota change never transfers a lock. Continue only the assigned task, keeping review, implementation, testing and validation distinct.
4. Return an update under the same ID in the designated private record. If you lack write authority there, return the update privately to its designated writer. Include actual revisions, changes, evidence, blockers and the next action. Report missing evidence as missing.
5. Stop at the next owner gate. A review, completed implementation or technical recommendation grants no permission to merge, push tags, publish or release.
