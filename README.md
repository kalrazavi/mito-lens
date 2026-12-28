# Mito Lens

**What my red light should be doing under the skin, in theory.** A Mac app with a 3D body: pick the spot the lamp points at, press Start, and see the likely benefit first, then what is meant to happen down to a single cell.

<p><img src="preview/mito_lens.png" width="820" alt="Mito Lens: lamp settings on the left, a see-through 3D body with the left chest marked in the middle, and the likely benefit in plain words on the right"></p>

> **A simulation, not a measurement, and not medical advice.** Doses are estimated from the maker's specs and published tissue optics. The cell view illustrates the leading theory.

## Why I built it

Red light guides promise a lot and show little. My browser extension [Mito Light](https://github.com/kalrazavi/mito-light) runs my routine, but it could not show what the light is meant to do. I wanted to see the theory at the exact spot, second by second, without claims the studies cannot support.

## What it does

- 21 body spots on a 3D body that turns, zooms and shows what lies underneath.
- Leads with the likely benefit and when you might notice it. The science sits one level down.
- Zooms from the skin to one cell to its "engine", the mitochondrion.
- A timer that keeps running with the window closed, and a slider that looks 24 hours ahead.
- Colours each spot by how much light it got and keeps that for 24 hours. Moving to another spot stops the lamp. One spot or all can be reset.

<p>
  <img src="preview/benefit.png" width="380" alt="The likely benefit for the left chest in plain words, marked as early signs only, with three bars for what one session would do in theory">
  <img src="preview/cell_engine.png" width="420" alt="The deepest view: the inside of one cell, with the part where the light lands and the energy maker labelled">
</p>

## What makes it different

- **Honest about limits.** Every benefit says how certain it is, and the view shows where no light arrives.
- **It researches gaps.** For a spot it does not know, AI agents look up the studies and draft an entry. Every draft is checked by code, and nothing enters the app until I accept it.

## How it works

`launcher.swift` is the window. It starts `mitolens.py`, a small program that only this Mac can reach, which keeps the timer and serves the page. `sim.js` is the light model, `scene.js` the cell view, `avatar.js` the 3D body. The model's numbers are in `data/model.json`, each with its basis.

Alfred, the chat inside the app, uses the Claude desktop app already on the Mac, with your own Claude plan. No API key is stored. Everything else works without it.

## Install

You need a Mac with Apple's command line developer tools.

1. Download this repository (Code > Download ZIP) and unzip it.
2. In Terminal, go to the folder and run `zsh build.sh`. It builds the app, puts it in Applications and opens it.

## Known limits

It assumes an even split between red and near-infrared light, an estimated drop with distance, and typical tissue depths.

## How it was made

I am not a programmer. I set the idea and the rules, tested each version and sent back what was wrong: too technical, too slow, too plain. Claude Fable planned the build and Claude Opus wrote the code. First version: 27 December 2026.

## Credits

The body is made from [MakeHuman](http://www.makehumancommunity.org/)'s base model (CC0). MITO LIGHT is a brand of its owner. This is an independent personal project, not made or endorsed by them.
