# lamina

[Open lamina](https://salma2vec.github.io/lamina/)

lamina turns fossil CT scans, 3D meshes and section photographs into nerikomi clay cane plans. Choose a section, reduce it to two to six clays, set the finished size and export a full-scale SVG or printable build sheet with part dimensions and clay quantities.

Mesh slicing intersects triangles with a plane and joins the resulting contours. Volume slicing uses trilinear sampling; histogram clustering creates the clay regions, and a minimum-width pass merges details too small to build. Analytic ammonite, nerinea, osteon and banded-iron templates let you start without a scan. Section, Cane and Pattern views connect the design to a slab or bowl preview.

Files are processed locally in the browser. The app uses plain JavaScript with vendored three.js and UTIF, so it needs no account, backend or build step.

## Run

```bash
git clone https://github.com/salma2vec/lamina
cd lamina
python3 -m http.server 8000
```

Open <http://localhost:8000>. In another terminal, run `npm test` for geometry, parsers, material calculations and checked boundary edits.

## Preserve the section's structure

Clean-up can now preserve material components and holes. A rejected proposal leaves the original section visible. Boundary studies add calibrated interface clearance, sampled erosion profiles and a candidate edit sequence checked by an independent replay.

The retained 12-input experiment changes component/hole correspondence in **9/12** ordinary smoothing results and **0/12** checked results. The Nerinea template reduces its declared boundary energy from **10,640 to 9,720** in 40 checked edits. These are synthetic geometry results; firing and strength need material tests.

Export **Boundary study** for the full JSON evidence or **Clearance map** for a scaled SVG. Both run in a Worker. Reproduce the experiment with `npm run research:boundary -- local-runs/boundary`.

[Method, scope and primary sources](docs/BOUNDARY_RESEARCH.md) / [all experimental rows](research/boundary-reference/summary.json).

## Working scope

Supported inputs include STL / PLY / OBJ, NRRD, TIFF and uncompressed little-endian DICOM. Volumes are downsampled to at most 256 voxels per side. Calibrate shrinkage and density for your clay, and check print scale before building; screen colours are approximate.

[Templates](docs/TEMPLATES.md) / [scan formats and sources](docs/DATA.md) / [ceramic calculations](docs/CERAMICS.md) / [contributing](CONTRIBUTING.md).

[MIT license](LICENSE). [Vendored-library attribution](vendor/README.md). Imported scans retain their original licenses.
