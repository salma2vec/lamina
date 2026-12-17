# Changelog

## Unreleased

- Wheel: a page that plans thrown agateware. Choose a mug, bowl, vase or moon jar and its bands; it gives the weight of each clay, the order to stack them and the size of each layer of the lump. A moon jar is two stacks, the upper one mouth first, with the rim diameter for the join. Bronze lines, a printable stack card, and calibration from a test pot.
- Template: Trilobite, the shield seen from above. Head with glabella, eyes and genal spines, a thorax of 6 to 16 segments and a tail, each piece wrapped in a furrow sheet so every segment is its own region. Seams are on when it opens.
- Finish: gold leaf under glaze (yūri-kinsai). The build sheet numbers every piece on a map, at fired size when the slice is large enough, lists each piece's fired size and the leaf to buy, and insets each piece 0.5 mm so leaf and clear glaze stay off the seams.
- Firing plan: the build sheet lists bisque, glaze and gold leaf firings in order, with the kiln and atmosphere each needs. Sang de boeuf and celadon go to gas reduction.
- Medium line: the build sheet writes the medium for a wall label from the clays and finishes in use.
- Palette: Red velvet, five bodies (porcelain, ivory, sandalwood, a maroon wedged from the sandalwood, volcanic black).
- Palettes for a four-body series: Deep Time (porcelain, grogged sandalwood, iron-red maroon, volcanic black) and Stained porcelain base. Shrinkage values are labelled typical.
- Shrinkage bars: enter the wet and fired length of a line for any clay. The measured shrinkage replaces the typical value and is marked on the build sheet. The compatibility limit is a setting from 0.5 to 3 points.
- Seams: the lines where two clays meet, for chosen pairs or all boundaries, drawn in bronze on the cane and the pattern. The build sheet gives seam lengths per slice at build, reduced and fired size, per 100 cm² of pattern, and the length and grams of a raised coil. The SVG has the seams on their own layer.
- Finishes: raw, celadon, sang de boeuf, bronze, wood ash or crackle for each clay, or painted on the flat cane (p). Warnings for celadon and sang de boeuf on a non-white clay and for crystalline glaze over chrome. The build sheet has a finish map, the area of each finish and a wax plan.
- Templates: Osteon (bone canals in ring sheets, with a rice husk burnout core) and Banded Iron (a stack of sheets, micro-folded and cut at an angle). Templates can take a layer list.
- The stromatolite study volume grows crinkly laminae into domes and columns, with sand between and a calcite vein across.
- DICOM: open a slice series or one multi-frame file (uncompressed, little-endian).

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
