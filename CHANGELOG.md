# Changelog

## 24 November 2026

- Every tool has its name under its icon. The tools on the right change with the step, and the control you change most sits on the left edge as a tall slider.
- The bottom bar shows the three steps in order (Section, Cane, Pattern) with 3D or Flat at its end, or Slab or Bowl in Pattern.
- A welcome card on the first visit: what Lamina does, the three steps, and three ways to start.
- Today's practice: choose specimens, templates or your own file, a time and a plane, then Start. When the time is up, the section and Lamina's cane are shown side by side.
- Panels say what they are for in one line and have a close button. Fields are labelled with a colon above the control. Slice thickness shows in millimetres when the voxel size is known.
- Loading progress, with the file name and Cancel, shows under the caption. Errors show as a short card with "Choose another file".
- One typeface: the system sans-serif.

## 23 November 2026

- Cane templates: an ammonite and a Nerinea, drawn from measurements, with parts and steps on the build sheet. Sessions store the template and its values.

## 22 November 2026

- The fossil, the cane and the pattern are shown in 3D: Section (the specimen cut by the plane), Cane (a clay log with a slice lifted off its end) and Pattern (slices on a slab or a bowl). Section and Cane also have a flat view with a scale bar.
- Volumes are shown as a surface at an adjustable level, built in a worker.
- The slice averaging control is called Slice thickness; Slab names only the pattern form.
- `?still=section|cane|pattern` hides the interface for still images.

## 0.1.0 (2026-11-22)

First release.

- Load STL, PLY and OBJ meshes; NRRD volumes (raw and gzip); multi-page TIFF stacks; numbered image slices; single images; session files.
- Downsample large volumes to at most 256 voxels per side in a worker.
- Five synthetic study volumes: osteon bone, ammonite, stromatolite, petrified wood, rangeomorph frond.
- 3D view with orthogonal volume slices, mesh rendering and a movable cutting plane.
- Exact mesh sections and trilinear volume resampling with average or maximum slabs.
- Cane design: thresholds, clean-up to a minimum feature width, five outlines, clay palettes with shrinkage.
- Pattern view with five layouts, rotation alternation, stretch, jitter, slab and vessel previews.
- Build sheet with reduction, clay masses, thinnest region, fired size and a shrinkage compatibility warning.
- Exports: 1:1 SVG, PNG, printable build sheet (A4 and Letter), session JSON.
- Today: a date-seeded study with a timer.
