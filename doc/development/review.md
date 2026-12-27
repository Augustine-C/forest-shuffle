# Independent review

The coordinator requests a read-only review of each integrated [development stage](../development.md#repeat-for-each-stage) before committing. Choose a reviewer who did not implement any part of that stage. Reviewers return findings to the coordinator and do not initiate another review.

## Review inputs

Provide the goal, acceptance criteria, stage base commit, exact changed paths, known risks and available test evidence. Include new files and generated outputs. For a staged change use `git diff --cached` against the stage base and check for unstaged changes that could affect the tests. Keep the review target stable.

## Inspect the change

- Trace behavior from inputs to effects. Check a normal case, an invalid or repeated action, and recovery where applicable. Look for unintended changes outside scope and tests that could pass despite a regression.
- Follow the relevant [module checks](../README.md). For game changes check private data, stale actions and restored choices. For UI check narrow screens, both languages and alternate input. For assets check source pointers, both model tiers and runtime alignment.
- For documentation, verify local links, commands and examples against the project. Check whether a contributor can follow the instructions without conflicting steps.

## Close the review

1. Report concrete findings in priority order. Give the file and location, observed or reproducible impact and a way to verify the fix. Separate optional improvements from defects. If none are found, state the scope and any untested risks.
2. The author evaluates each finding, fixes confirmed defects and adds regression coverage where applicable. Explain disputed findings with evidence. Resolve issues affecting correctness, privacy, data integrity or acceptance criteria before declaring the stage ready.
3. Rerun affected checks and the root checks on the final change. Have the independent reviewer recheck fixes and any changes since review. Reuse results when the reviewed diff is unchanged.

If independent review is unavailable, make a separate self-review pass and disclose the missing independent review and remaining risk. Keep this distinct from an independent approval.
