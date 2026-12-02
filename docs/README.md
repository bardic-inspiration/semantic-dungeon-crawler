# Docs

Reference documentation for `semantic-dungeon-crawler`, an engine for games
played on embedding surfaces with rules executed by
[core](https://github.com/bardic-inspiration/core).

## Reference

| File | Covers | Read it when |
|---|---|---|
| [`engine.md`](engine.md) | Corpus pipeline, embedding providers, surface format, core space host, browser/Node runtime, project loader, single-file bundler, and core vendoring | Building a new project, changing the pipeline, or embedding the engine |
| [`rulesets.md`](rulesets.md) | The `hand` (`sdc-hand`) and `crawler` (`sdc-crawler`) base rulesets, their extension tables, intents, mechanics, and browser interface templates | Authoring or tuning a ruleset extension, scenario, or interface config |
| [`simulation.md`](simulation.md) | Strategy simulation, verified `core` batch simulation, driver wrappers, log/fork/surface analysis (`engine/analyze.mjs`), and The Library District playtest harness | Running simulations, writing behaviors, or evaluating gameplay balance |

## Other project docs

- [`README.md`](../README.md) — overview, included fixture projects
  (**Throughline** and **The Library District**), and quickstart commands.
- [`CLAUDE.md`](../CLAUDE.md) — repository layout and contributor/agent
  workflow.
- [`projects/library-district/playtest/rubric.md`](../projects/library-district/playtest/rubric.md)
  and
  [`projects/library-district/playtest/findings.md`](../projects/library-district/playtest/findings.md)
  — eight-dimension gameplay evaluation rubric and baseline findings for The
  Library District.
