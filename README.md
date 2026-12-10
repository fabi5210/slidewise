# Slidewise

A PowerPoint-style presentation editor that runs in the browser. Plain HTML, CSS and JavaScript, no build step, works offline.

## Run

Clone the repository and open `slidewise/index.html` in a modern browser (tested in Chromium).

## Features

- Ribbon interface, backstage File menu, command search and keyboard shortcuts
- Slide editing: text, shapes, connectors, drawing, grouping, alignment, snapping
- Themes, layouts, slide master, sections, notes, comments, slide sorter and outline views
- Charts, tables, pictures, media (still being improved)
- Transitions, animations, slide show and presenter view
- PPTX import and export, PDF and image export, autosave

## Status

Work in progress and not a full replacement for PowerPoint. Exported `.pptx` files are checked with `python-pptx` but have not been verified in Microsoft PowerPoint.

## Development

- `slidewise/SPEC.md` describes the architecture and data model
- `slidewise/tests/` holds browser tests; run `npm install` and `npx playwright install chromium` in `tools/`, then `node slidewise/tests/integration.js`

Not affiliated with Microsoft.
