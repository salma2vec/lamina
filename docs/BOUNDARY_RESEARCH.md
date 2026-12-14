# Material topology under fabrication edits

Smoothing a fossil section can remove a chamber, join two clays or sever a narrow wall. A region's largest inscribed width does not detect every narrow neck. Lamina now treats topology, geometric clearance and edit cost as separate quantities.

## Implemented contract

Material pixels use 4-neighbor connectivity; their complement uses 8-neighbor connectivity and an exterior padding frame. Every component before an accepted edit must overlap exactly one component after it, and vice versa. This applies to material components, holes and the exterior complement. Protected pixels and the outside mask stay fixed. Equal Betti counts alone do not satisfy this correspondence rule.

The optimizer minimizes a declared integer energy: per-pixel fidelity costs plus a penalty for unlike 4-neighbor material pairs. It considers positive-gain neighboring-label changes in deterministic order. Each accepted edit must preserve the correspondence rule. It reports `stationary`, `blocked` or `budget`; none certifies a global optimum. The gate uses union-find. The proof replay uses a separate flood-fill partition, recomputes the whole energy and rejects changed costs, output states and edits.

The calibration module measures the Euclidean distance from each pixel center to the boundary of its rectangular-pixel material union. It includes the external outline. A spatial hierarchy prunes segment queries; tests compare its answers to an exhaustive segment scan on eight irregular grids. These are analytic floating-point geometric calculations, not exact rational arithmetic. A work cap produces `unknown` with no complete field.

Erosion profiles retain centers whose clearance reaches each requested radius, then track splits and extinctions. A dumbbell can split while both lobes remain wide. Profiles concern sampled centers at explicitly listed radii; they do not certify the continuous minimum neck width. Threshold/calibration sweeps retain every scenario and mark partial work. Their change counts are sensitivity measures, not uncertainty probabilities.

## Use in the app

In **Clean-up**, enable **Preserve material components + holes**. A cleanup proposal that breaks the contract is rejected; the original section remains visible. Drag previews retain that original section until the complete check runs.

In **Export**, choose **Boundary study** for the input grid, calibrated analysis, candidate edits and independently replayed evidence. **Clearance map** exports a scaled SVG; red marks centers closer than the selected radius to an interface. These computations run in a module Worker. The candidate edit sequence is exported for review and does not silently replace the canvas. The 320-pixel application grid is supported.

## Retained experiment

```bash
npm test
npm run research:boundary -- local-runs/boundary
npm ci
npm run test:browser
```

The panel has eight fixed 16 × 16 ring/speck controls and four existing fossil/material templates at 64 × 64. Every row, declared cost table and accepted trace is retained in [research/boundary-reference](../research/boundary-reference/summary.json).

| Method | Inputs with changed component/hole correspondence |
|---|---:|
| Ordinary majority smoothing | 9 / 12 |
| Same integer objective without a topology gate | 9 / 12 |
| Checked descent | 0 / 12 |

The Nerinea case decreases the declared energy from 10,640 to 9,720 in 40 checked edits. The osteon case makes no edit. Nine checked runs stop because every remaining improving proposal violates the topology contract; three are stationary. No run reaches its work budget. These counts establish behavior on these fixed inputs, not superiority on real CT data or manufactured clay. The original template generator already removes subpixel slivers; preservation begins at the label grid supplied to this study, not at an unobserved continuous fossil.

## Research basis and next question

[Stucki et al., ICML 2023](https://proceedings.mlr.press/v202/stucki23a.html) show why Betti counts alone miss feature correspondence. [Wen et al., ICCV Workshops 2025](https://openaccess.thecvf.com/content/ICCV2025W/BIC/papers/Wen_Topology-Preserving_Image_Segmentation_with_Spatial-Aware_Persistent_Feature_Matching_ICCVW_2025_paper.pdf) study spatially aware persistent-feature matching. These motivate tracking which feature survives; Lamina implements overlap bijections, not either paper's persistence-matching loss.

[Li et al., 2026](https://arxiv.org/abs/2604.28159) develop continuous-tone simple points for differentiable topology preservation. Lamina currently checks discrete label edits and does not reproduce that differentiable method. The scientific question is whether a verified discrete update can be paired with a useful differentiable proposal under calibrated thickness constraints.

No publication-level novelty or physical reliability claim follows from this release. Useful next data are paired raw / segmented fossil sections with annotated chambers and measured clay reduction/firing samples. Tests of geometric topology should remain separate from mechanical and material measurements.
