# 0003. Keep Undo this turn

**Status:** accepted · 2026-12-01

## Context

An overkill audit proposed deleting turn snapshots and Undo this turn (`git/turns.ts`, `git/turns-io.ts`), since
Claude Code's own checkpoints (`/rewind`) undo a turn too.

## Decision

Keep it.

## Why

`/rewind` restores the edits Claude made through its file tools. A turn also changes files through shell commands
(a codegen, a formatter, `rm`), and only Cockpit's git snapshot of the whole working tree takes those back.

## Consequences

The snapshot code stays, with its check script (`scripts/check_turn_undo.py`). Revisit if Claude Code's checkpoints
start covering shell changes.
