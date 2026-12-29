# Mito Lens: red light therapy viewer for the Mac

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

## About the author

Built by **Ali Razavi**, an AI implementation and customer success specialist working with voice AI and AI agents. More of my apps are on [my GitHub profile](https://github.com/kalrazavi), and you can find me on [LinkedIn](https://www.linkedin.com/in/ali-razavi-k/).

## Changelog
### v1.0 to v1.5 · 27 Dec 2026
- Alfred runs on Opus. A spot the app does not know goes to a separate Fable run with up to three Opus researchers. It comes back as a card, benefit first.
- 21 regions (the extension's 19 plus both kidney areas), dose by depth, three-level cell view, timer, 24-hour view, Alfred.

#### Fixed
- **The lamp kept running on the old spot when I moved on.** Fix: picking another spot stops the lamp, saves the time and says so, even in the moment right after Start.
- **The window could open without its program.** Cause: the launcher of Nexus had been copied into this project. Fix: the right one is back, and the build refuses a wrong one.
- **Animations looked like stop motion.** Cause: the cell view was held to about 16 pictures a second before Start and 30 when busy, to save battery. Fix: it draws on every screen refresh. To afford that, texts, glows, organs and bones are drawn once and reused, and the time step is evened out.
- **Effects moved very slowly.** Cause: gentle speeds, and on a slow frame the animation fell into slow motion. Fix: the cell view runs 2.4 times faster, the waves on the body almost 3 times, the camera twice, and slow frames now catch up.
- **Weekly schedule showed up here.** Cause: copied from the extension. Fix: gone, this app is for exploring; every spot is in the list.
- **Changing the mode seemed to do nothing, most visibly near-infrared.** Cause: after a session the screen kept showing the old session, and before Start the bars were empty. Fix: the bars show what the chosen settings would give you, straight away.
- **Still too scientific.** Fix: the cell view uses plain labels, "How does it work?" is four plain steps, and the science is one level deeper.
- **Lag when opening windows and menus.** Fix: drawings pause while a panel opens, are drawn at a lighter resolution, and the region colours are worked out once.
- **Too technical.** Noticed: the panel led with science instead of what the light does for me. Fix: it now leads with the benefit, what is happening in plain words and when I would notice; the science sits under "Why and how it works".
- **Laggy.** Cause: the whole body drawing was repainted on every frame, and panels were rebuilt four times a second and on every mouse move. Fix: the body is drawn by the graphics chip and only when something moves, and text changes only when it differs.
- **Basic avatar.** Fix: a real 3D body with organs and bones that turns, zooms and shows the lamp's light on the skin.

#### Added
- Spots are coloured by how much light they got, from pale gold to red, and keep it for 24 hours. More light on the same spot adds up.
- Reset for one spot or all. The log and the daily minutes for the maker's limit stay.

#### Fixed while building
- **The end-of-timer sound depended on the window.** Noticed: eyes are covered on face passes and the window may be closed. Cause: the page made the sound. Fix: the background program keeps the timer and plays the chimes.
- **Protons moved in clumps.** Cause: they all started together at one speed. Fix: each has its own start and speed.
