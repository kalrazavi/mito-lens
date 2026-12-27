# Changelog

## v1.2 · 27 Dec 2026 · Fable looks into unknown spots
- Alfred runs on Opus. A spot the app does not know goes to a separate Fable run with up to three Opus researchers. It comes back as a card, benefit first.

### Fixed
- **Weekly schedule showed up here.** Cause: copied from the extension. Fix: gone, this app is for exploring; every spot is in the list.
- **Changing the mode seemed to do nothing, most visibly near-infrared.** Cause: after a session the screen kept showing the old session, and before Start the bars were empty. Fix: the bars show what the chosen settings would give you, straight away.
- **Still too scientific.** Fix: the cell view uses plain labels, "How does it work?" is four plain steps, and the science is one level deeper.
- **Lag when opening windows and menus.** Fix: drawings pause while a panel opens, are drawn at a lighter resolution, and the region colours are worked out once.

## v1.1 · 27 Dec 2026 · Benefits first, smooth, 3D

### Fixed
- **Too technical.** Noticed: the panel led with science instead of what the light does for me. Fix: it now leads with the benefit, what is happening in plain words and when I would notice; the science sits under "Why and how it works".
- **Laggy.** Cause: the whole body drawing was repainted on every frame, and panels were rebuilt four times a second and on every mouse move. Fix: the body is drawn by the graphics chip and only when something moves, and text changes only when it differs.
- **Basic avatar.** Fix: a real 3D body with organs and bones that turns, zooms and shows the lamp's light on the skin.

## v1.0 · 27 Dec 2026 · First build
- 21 regions (the extension's 19 plus both kidney areas), dose by depth, three-level cell view, timer, 24-hour view, Alfred.

### Fixed while building
- **The end-of-timer sound depended on the window.** Noticed: eyes are covered on face passes and the window may be closed. Cause: the page made the sound. Fix: the background program keeps the timer and plays the chimes.
- **Protons moved in clumps.** Cause: they all started together at one speed. Fix: each has its own start and speed.
