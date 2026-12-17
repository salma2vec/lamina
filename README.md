# lamina

I made Lamina for my own ceramics: nerikomi pieces built from fossil structure, from ammonite chambers to the concentric rings of bone. A fossil carries its pattern through the material. I wanted to build clay that does the same.

**[Design a cane](https://salma2vec.github.io/lamina/)** / **[Plan a wheel stack](https://salma2vec.github.io/lamina/wheel.html)** / **[Open the studio notebook](https://salma2vec.github.io/lamina/studio.html)**

![Diagenesis visual reference: stratified pale vessels, fossil chambers and smoke-darkened surfaces](assets/diagenesis-study.webp)


## Diagenesis / Strata, Shell + Ash

I am exploring exposed strata, selective burnish, soft pinks, smoke and small oxblood accents. Lamina connects that exploration to a repeatable studio notebook:

1. Cut a scan, mesh or photograph, or start from an ammonite, Nerinea, osteon, banded-iron or trilobite template. Choose 2–6 clays and export a full-scale SVG / build sheet.
2. Measure six clay bars wet, dry and fired. Compare sequential shrinkage with the batch and firing context attached.
3. Plan the 30-sample study, record controls and observations, and print bench cards.
4. Keep burnished saggar bodies, separately fired inserts and a monolithic high-fired route in distinct logs. Measure a cold fit before planning another insert.

The notebook autosaves locally and imports / exports validated JSON. Cane palettes transfer as design intent; measurements begin blank. No account, backend or upload.

## Run

```sh
python3 -m http.server 8000
```

Open `http://localhost:8000` for the cane designer, `http://localhost:8000/wheel.html` for the wheel stack or `http://localhost:8000/studio.html` for the notebook. No npm installation is needed to use any page.

For development, run verification in another terminal:

```sh
npm test
npm ci
npx playwright install chromium
npm run test:browser
```

Plain ES modules; vendored three.js + UTIF. Geometry includes mesh slicing, volume sampling, calibrated clearance and independently replayed topology-preserving edits. The [retained boundary study](docs/BOUNDARY_RESEARCH.md) and [studio measurement tests](docs/STUDIO_MEASUREMENTS.md) describe the numerical scope. Actual firing, surface colour and sound joins come from physical tests.

[Studio guide + reading](docs/STUDIO.md) / [Wheel stack](docs/WHEEL.md) / [Templates](docs/TEMPLATES.md) / [Data + attribution](docs/DATA.md) / [Ceramics](docs/CERAMICS.md) / [Contributing](CONTRIBUTING.md)

Code: [MIT](LICENSE). Vendored code retains its [licenses](vendor/README.md); the supplied reference image is [excluded from the MIT grant](assets/README.md).
