# Patent to 3D Model (Firebrick): turn any patent's drawings into a labeled 3D model

Type a patent number, or upload the drawings, and get a 3D model you can turn. Each part carries its reference numeral and name, a click highlights it, and any view saves as a JPG or PDF.

![A patent shown as a labeled 3D model](docs/screenshot.png)

*Need a patent attorney? [Feigin and Fridman](https://PatentLawNY.com), patent and trademark law firm: [PatentLawNY.com](https://PatentLawNY.com). Attorney Advertising.*

## What it does
- **Any US patent number:** patents back to the 1800s, design patents, reissues, plant patents and published applications.
- **Or a file:** any patent PDF, foreign ones included, a scan, or PNG and JPG drawings.
- **Labels:** numeral, name or both, with a line to the part. Edit any of them, or turn single labels off.
- **Highlighting:** click parts in the model or in the list. Choose the color, and fade the rest or not.
- **Views:** angled, front, back, left, right, top and bottom, zoom and spin. Where the patent shows it, a slider takes the parts apart or moves them.
- **Export:** JPG or PDF, of the view on screen or of six views on one page. The PDF can add a parts list.
- **Corrections:** say what is off ("the handle should be longer") and Claude changes the model.
- **Model file:** save a model and open it again later, free.

## What it costs
The page is free. Models that already exist open right away and cost nothing. For a new one, Claude reads the drawings, builds the model, compares its own picture of it with the drawings and corrects it. That runs on your own account, one of two ways:
- **With a Claude API key:** a few minutes, and the page shows the cost of each model when it is done.
- **With a Claude chat:** the page gives you the drawings and the instructions to paste into a chat, and you paste the answer back. No key needed. This way skips the automatic comparison with the drawings.

## Where your drawings go
Straight from your browser to Anthropic, under your key. An uploaded file is not sent to veered.org or anywhere else. A patent number you type is sent to veered.org, which fetches that patent from the USPTO or Google Patents.

Your key stays in the page's memory, or in this browser if you tick "Remember". The model's code runs in a sealed frame that has no network and cannot see the key.

## Limits
- A model is an illustration, not a CAD file. Proportions are approximate, and what the drawings do not show is assumed. The patent itself controls.
- Patents with nothing physical to show (methods, software, chemistry) cannot be modeled, and the page says so.
- Complex machines come out simplified. Check the numerals before you rely on them.
- Foreign patents cannot be fetched by number on veered.org, because Google Patents turns away requests from servers. Upload the PDF instead.
- Up to 10 drawing sheets are used for one model.

## Run your own copy
Serve the folder with any web server, then open http://localhost:8000:

```
python3 -m http.server
```

Uploading works that way. Looking up patent numbers also needs `server/api.js`, a small fetch handler for a Cloudflare Worker, served at `../api/` next to the page.

## Files
- `index.html`, `app.js`: the page
- `prompt.js`: what Claude is told
- `src/engine.js`, `src/helpers.js`: the 3D stage and the drawing helpers the models use
- `server/api.js`: patent look-ups; `tests/` checks it with `node tests/api.test.mjs`
- `samples/`: ready-made models of expired patents
- `vendor/`: the bundled libraries

To rebuild `vendor/engine.js` and `vendor/claude.js` after a change in `src/`, bundle `src/engine.js` (IIFE) and `src/claude.js` (ESM) with esbuild.

## Licenses
Firebrick's own code is MIT. The libraries in `vendor/` keep their own licenses, included there:
- [three.js](https://threejs.org/) 0.187.0 (MIT)
- [PDF.js](https://mozilla.github.io/pdf.js/) 6.5.438 (Apache 2.0)
- [Anthropic SDK for TypeScript](https://github.com/anthropics/anthropic-sdk-typescript) 1.25.0 (MIT)
