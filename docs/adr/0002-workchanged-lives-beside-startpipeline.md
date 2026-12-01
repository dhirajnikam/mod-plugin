# 0002. workChanged lives in agents/agents.ts, beside startPipeline

**Status:** accepted · 2026-12-01

## Context

`workChanged()` decides what follows a change: Verify, the commit, history. By topic it belongs in `git/`.

## Decision

It lives in `agents/agents.ts`, next to `startPipeline()`.

## Why

The two call each other: `workChanged` may start the Verify pipeline, and a passing pipeline calls `workChanged`.
Across two files that is an import cycle, and the codebase has none (docs/architecture.md). Passing `startPipeline`
in as an argument would call `$` through a parameter rather than a named function declaration, the shape that broke
the module in [0001](0001-acts-stays-a-switch.md). That is likely to fail the same way, though it is untested.

The pure decision, `afterChange()`, does live in `git/git-form.ts`; only the sequencing sits in agents.

## Consequences

Reviews will see "git work in agents.ts". This ADR is the reason; do not move it without breaking the mutual call.
