# Smart Sense: 3D digital twin

A standalone website that explains the Smart Sense bandage to anyone. It has no backend, login, database or
environment variables, and it does not depend on the main Smart Sense project.

| Tab | What it shows |
|---|---|
| 3D bandage | Every part in 3D with an explanation and a guided tour, the bandage live on a simulated wound, and the lab test |
| Parameters | 27 values over time, response to more bacteria, nine design sliders, and a table of every number in the model |
| Guide | The full written explanation, from layers to alerts, with limits and a glossary |

Any view can be linked, for example `#twin/afe`, `#twin/wound`, `#parameters/design`, `#guide/impedance`.

## Run it

```
npm install
npm run dev        # development
npm test           # physics checks against the Python twin
npm run build      # typecheck and production build into dist/
npm run preview    # serve dist/ with the same security headers as Vercel
```

## Deploy to Vercel

`vercel.json` holds all settings, so nothing needs configuring.

From this folder:

```
npx vercel          # sign in, then creates a preview deployment
npx vercel --prod   # puts it on the public address
```

Accept the defaults, and create a **new** project rather than linking to an existing one.
Or push this folder to its own Git repository and import it at vercel.com/new.

## Where things are

- `src/twin3d/`: 3D scene and physics, copied from `feature/realtime-3d-twin` and extended with a hydrogel, membrane,
  glucose and pH electrodes, thermistor, microcontroller and selectable parts.
- `src/twin3d/characterize.ts`: the design calculator, a port of `digital_twin/bandage/analysis.py`.
- `src/content/`: all explanatory text and parameter values. Edit here to change wording.
- `scripts/make_design_fixture.py`: regenerates the reference numbers if the Python model changes.

The numbers are illustrative, not measured. No physical bandage has been tested yet.
