# schemd brand assets

The two terminals and a single routed net form the lowercase s. Keep a clear space of at least one terminal diameter around the mark.

- `schemd-mark.svg` is the square mark for avatars and compact places.
- `schemd-logo.svg` is the horizontal lockup, the mark beside the wordmark. The wordmark is Atkinson Hyperlegible Next at weight 800, tracked −0.035em, converted to outlines so the file needs no font.
- `previews/` holds PNG renders of both for places that cannot show SVG.

The SVGs follow the viewer’s color scheme. The mark in `src/lib/components/Mark.svelte` follows the site theme so it also respects a manual theme change. Match the SVGs in `static/brand` when updating the source files.

| Element  | Paper     | Negative  |
| -------- | --------- | --------- |
| Tile     | `#b43616` | `#ff9878` |
| Net      | `#ffffff` | `#29190e` |
| Wordmark | `#21221f` | `#f5f3eb` |

The favicon uses a heavier stroke. At 16 pixels the net ends in solid terminals. The touch and maskable icons extend the tile color to the edges.
