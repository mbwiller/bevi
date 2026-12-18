# BevImage

The Bev's square tile: a transparent cutout centred with 8% padding on a soft tint of `input`, rounded by `radius-photo`.

- Set `cutout` to show the drink directly on a shelf, chart or drink label. Omit the inset and glow, keeping the same accessible name and processing states.

- Provide: `src` (cutout URL) or `art` (BevArt props), `alt` (the Bev's name), `size`: 40, 56 (search rows), 96 (compare cards), 155 (feed photo strips, the gut check, Bev detail).
- `status="processing"` shows the raw photo under a shimmer while background removal runs; `loading` is the skeleton.
- Don't crop the product or put it on a photo background: the tile is the Bev's icon everywhere.
