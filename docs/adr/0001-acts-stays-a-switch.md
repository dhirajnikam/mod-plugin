# 0001. acts.ts stays a switch

**Status:** accepted · 2026-12-01

## Context

`acts.ts` maps an act's name to the function that runs it, as a 39-case `switch`. A plain object map
(`ACTS[name]($, ...args)`) would be shorter.

## Decision

Keep the switch.

## Why

The engine follows `$` only when it is passed straight to a named `function` declaration. A lookup through an
object, or through a single dispatching function, breaks the hooks module: 193 of 260 tests failed and the module did
not load when we tried it.

## Consequences

A new act is one import and one `case`. Revisit only if the engine starts following `$` through property access.
