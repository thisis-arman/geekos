# 0007 · PDF reports through the browser's print

**Status:** Accepted · 2026-12-11

## Context

Reports and the client report must be saveable as PDF (REP-05). Generating PDFs on the server
needs a headless browser (about 50 MB, slow cold starts) or a PDF library that redraws every chart
by hand. Neither fits the free Vercel functions.

## Decision

Report screens have a **Print** button that calls `window.print()`. Print styles hide the sidebar
and header (`print:hidden`), keep cards whole across pages and print on white. People choose
_Save as PDF_ in the print dialog.

## Consequences

- No server cost and the PDF matches the screen exactly, charts included.
- Page breaks and margins depend a little on the browser; Chrome gives the best result.
- If emailed PDF reports are wanted later, a scheduled job with a headless browser on the Docker
  server can render the same pages.
