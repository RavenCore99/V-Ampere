# V-Ampere — Cyber-Prism design system

## Atmosphere
A native desktop media cockpit: obsidian glass, precise mint controls and an editorial manga artwork focal point. Dense enough for a real library, calm enough for listening. Use asymmetric, functional panels, fine dividers and ample breathing room around the current media. The reference artwork is original retro manga with electric-blue halftone printing, not a copy of an existing character or logo.

## Palette
- **Obsidian** `#0C1016`: application canvas and titlebar.
- **Raised graphite** `#151C24`: sidebars, drawers and dialogs; subtle translucent glass where appropriate.
- **Divider** `#29343D`: thin structural borders.
- **Ice** `#EDF5F4`: primary text; **muted steel** `#91A2A8`: metadata.
- **Mint** `#54DACA`: primary actions, selected navigation, progress and focus.
- **Electric blue** `#0000F2`: confined to the manga album artwork; dark indigo and off-white halftone complete the print. Ambient light may sample the active media without compromising readability.

## Typography and components
Use Geist for interface text and headings, Geist Mono for timecodes, frequencies, codecs and technical metadata. Compact, readable sizes and restrained weight distinguish labels from values. Use crisp line icons, flat controls, subtle 6–10px corner radii and clear hover, pressed, selected and keyboard-focus states. One mint primary action per surface; secondary actions remain quiet. Avoid nested cards, neon button glows and decorative gradients.

## Desktop composition
Frameless window with a slim custom titlebar and window controls. Persistent navigation on the left; main content in the center; a contextual queue drawer on the right when open. A fixed bottom playback bar holds artwork, track details, transport, timeline and volume. Use rows and dividers for dense track lists. Show the original electric-blue halftone manga cover prominently without placing text over its face. Resize gracefully into a compact player while preserving playback controls.

## Screen-specific guidance
- **Library and queue:** searchable tracks and albums, selected row, durations and a reorderable upcoming queue; preserve a clear distinction between current track and selection.
- **Theater:** video dominates; a restrained, sampled ambient halo extends beyond its edges while controls and subtitles remain legible.
- **Equalizer:** ten clearly labeled frequency bands with visible values, preamp, preset and bypass; sliders have precise handles and zero markers.
- **Conversion:** source queue, format and output choices, encoding settings, destination and a clear conversion action; display meaningful progress and errors.

## Motion and accessibility
Use quick state-driven transitions and subtle artwork-derived ambient movement; avoid distracting perpetual motion. Animate opacity and transforms where practical, keep direct controls immediate, and respect reduced-motion preferences. Maintain readable contrast, visible focus and generous click targets.

## Avoid
No pure black, generic dashboard card grids, overlapping labels, fake metrics, oversized marketing headlines, purple neon, excessive blur or decorative controls without purpose. Use realistic media names and metadata.
