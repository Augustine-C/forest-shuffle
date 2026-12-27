# Development and delivery

Run commands from the repository root. Use the [module index](README.md) for local behavior and tests, and [environment and delivery](development/operations.md) for setup, branches and services.

## Decide the scope

Check the working tree and identify the requested outcome, current behavior and affected modules. A focused fix can use one stage with a short acceptance check. Plan first when a change crosses contracts, has uncertain design choices, affects saved data or needs several independently testable steps.

## Design complex changes

1. Explain the proposed behavior, constraints, important trade-offs and how to verify the result. Trace affected data from its owner to each consumer. Include compatibility and recovery for risky changes.
2. Share a short plan before implementation. Give each stage a usable outcome, dependencies, owner, affected files and acceptance tests. Record durable design decisions in the owning module's documentation.
3. Adjust the plan when evidence changes an assumption. Continue independent work while resolving a dependency. Ask for a decision only when it materially affects the outcome and cannot be inferred.

## Run independent work in parallel

- Agree on shared types, keys and interfaces first. Dispatch independent work to separate agents with clear file ownership, inputs, expected outputs and checks. Reserve an independent reviewer for the integrated stage.
- The coordinating agent owns integration and commits. Contributors return changed paths, test results and remaining risks. Serialize writes to shared files, generated outputs and the Git index. Use isolated databases for concurrent integration tests.
- For example, once the split-card contract is agreed, one agent can implement server validation while another builds the client preview. Integrate both before testing a paid play with two accounts.

## Repeat for each stage

1. **Implement** the smallest complete change, its tests and any affected documentation. Review all contributors' changes together against the stage criteria.
2. **Verify** focused cases first, including rejection and recovery. Run the [root checks](development/operations.md#verification) on the integrated result. Exercise changed UI on desktop and phone.
3. **Review** the full stage diff using the [independent review procedure](development/review.md). Review and tests may run in parallel against the same stable diff. Fix confirmed issues and recheck the final revision.
4. **Commit** the validated stage locally. Inspect `git diff --cached --stat`, `git diff --cached` and `git diff --cached --check`. Use a focused imperative subject. Keep unrelated edits out of the commit.
5. **Report** the outcome, checks, review findings, unresolved risks and commit ID. Continue to the next planned stage without waiting for routine approval. If a check fails, repair the cause and rerun it before treating the stage as complete.

After the last stage, check the complete change against the original request, including interactions across stages. Reuse passing results for an unchanged final revision. Follow [delivery instructions](development/operations.md#delivery) for requested remote or service actions.
