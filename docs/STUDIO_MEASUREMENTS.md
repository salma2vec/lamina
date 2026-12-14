# From a test bar to a studio decision

Use the same gauge marks for wet, dry and fired length, in millimetres. Lamina keeps missing readings blank. It records expansion as a negative shrinkage instead of silently discarding it.

For wet length W, dry length D and fired length F:

```
drying % = 100 (1 - D/W)
firing % = 100 (1 - F/D)
total %  = 100 (1 - F/W)
total %  = 100 [1 - (1 - drying/100)(1 - firing/100)]
```

The two stage percentages have different denominators. A bar going from 100 to 90 to 81 mm has 10% drying shrinkage, 10% firing shrinkage and 19% total shrinkage. Digitalfire's [SHAB variable definitions](https://digitalfire.com/test/shab) specify the dry-length denominator for firing shrinkage and explain why the two stage percentages cannot be added. Lamina implements those variable definitions. An inconsistent formula later in that page's prose is not used.

The comparison normalizes two bars to the same hypothetical wet span. It reports signed percentage-point differences and a projected fired-size difference. Record the clay batch, direction and firing ID before comparing. Similar measured shrinkage alone does not establish a sound join, thermal-expansion match or glaze fit. Record a joined test's actual cracks, warping and separation separately.

## Separate components

For round, separately fired components, diametric clearance is the measured opening minus the measured insert. Per-side clearance is half that difference. A negative result is interference. This arithmetic does not account for ovality, local distortion, adhesive thickness or load-bearing requirements.

The optional wet-insert plan divides a chosen fired diameter by the insert body's measured F/W ratio. It is a planned dimension extrapolated from a bar, assuming the same clay, direction and process. It is not a measured fit.

## Cone and temperature

Record the intended cone, witnessed cone/bend and measured peak temperature independently. `06` and `6` are different cone labels. Lamina does not convert one to a temperature. [Orton's explanation](https://www.ortonceramic.com/pyrometric-cones/how-cones-work) describes cones as indicators of combined time and temperature; heating rate affects their bending.

The notebook supplies no firing recipe or compatibility approval. Keep the kiln operator's tested schedule and the material supplier's specifications with the record. Screen colour, geometry and a shrinkage percentage cannot establish strength, watertightness or food-contact suitability.
