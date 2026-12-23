# Light Weight Games

Five small games that run in the browser, with no install and no build step. The largest is about 8.5 MB, and the other four are under 70 KB each.

![Slow-motion bullet camera: a sniper round leaves the muzzle, crosses the compound and hits a soldier](media/exit-wound-killcam.gif)

| Game | What it is | Size |
|---|---|---|
| [Exit Wound](#exit-wound) | First-person shooter with a slow-motion bullet camera (18+) | 8.5 MB |
| [Loud](#loud) | Horror in the dark, where your voice is the only light | 39 KB |
| [Umbra](#umbra) | Side-scrolling horror puzzle: you are a lost shadow | 65 KB |
| [House Rules](#house-rules) | Flick a ball into a hole, then add a new rule every day | 25 KB |
| [The Last Lantern](#the-last-lantern) | A quiet escape room in an abandoned lighthouse | 42 KB |

## Play

You need Python 3 and a desktop browser. The games were built and tested in Chrome.

```bash
git clone https://github.com/VishalMadle13/light-weight-games.git
cd light-weight-games
python3 -m http.server --bind 127.0.0.1
```

Open <http://localhost:8000> and choose a folder. House Rules, The Last Lantern and Umbra also work if you double-click their `index.html`.

An internet connection is needed for fonts, and for the Three.js library used by Exit Wound and Loud.

## Exit Wound

> **Adults only (18+).** Extreme blood, gore and dismemberment, gunfire and flashing light.

Hold a rain-soaked compound against five waves of soldiers.

![Gunfight in Exit Wound, seen through a red dot sight](media/exit-wound-gunfight.gif)

| | |
|---|---|
| ![A bullet leaving the muzzle](media/exit-wound-bullet.jpg) | ![Aiming through the sniper scope](media/exit-wound-scope.jpg) |

- **One round to the head or chest kills.** Hit a leg or an arm and the soldier is crippled but keeps shooting.
- **Bullet camera:** kills play in slow motion, from the muzzle to the impact. You can skip it or turn it off.
- **Physics ragdolls:** bodies fall according to where they were hit.
- **Three weapons and grenades,** with a red dot, a 4x scope and a sniper scope.
- **Lamps can be shot out,** and enemies see less in the dark.

| Key | Action | Key | Action |
|---|---|---|---|
| W A S D | Move | 1, 2, 3 | Carbine, pistol, sniper |
| Shift | Sprint | V | Red dot or 4x scope |
| Mouse | Left fires, right aims | R | Reload |
| Space | Jump | G | Grenade |
| C | Crouch or slide | Esc | Pause |

To work on this game, run `python3 serve.py` inside `blackout/`. It is a local server that stops the browser from keeping old copies of the code.

## Loud

![The monster lit red by its own clicking sound](media/loud.jpg)

There is no light, only sound. Talk into your microphone and the room appears, but a blind monster hears you too. Find three tapes, then shout at the exit to open it. You can also play with the keyboard by holding Space.

The microphone is only measured for loudness on your device. Nothing is recorded or sent. Contains sudden scares and flashing light.

## Umbra

![A tall figure with a candle for a head chases a small shadow](media/umbra.jpg)

You are a girl's shadow, cut loose from her. Light burns you, and shadows become solid ground. Move with A and D, jump with Space, act with E.

## House Rules

![The hole runs away from the ball](media/house-rules.jpg)

Drag back and let go to sink the ball. After each day you pick a new rule, and the rules pile up: the hole runs away, the ball splits, the aim is backwards.

## The Last Lantern

![Title screen with a lighthouse under the moon](media/last-lantern.jpg)

Climb four floors of a lighthouse by solving shadow, melody and glass puzzles, guided by a moth made of light.

## How they stay light

- Sound is generated in code with the Web Audio API, so there are no audio files.
- Four of the games draw all their art in code. Only Exit Wound uses 3D models and photo textures.
- Four of the games cap the frame rate at 60 and pause completely when their window is in the background.
- In Exit Wound, scenery is merged into a few draw calls, the main shadows are drawn once, and blood, particles and decals come from fixed pools.

## Folders

| Folder | Game |
|---|---|
| `blackout/` | Exit Wound |
| `loud/` | Loud |
| `umbra/` | Umbra |
| `house-rules/` | House Rules |
| `last-lantern/` | The Last Lantern |
| `media/` | Screenshots and clips for this page |

## Credits

- Props, textures, sky, pistol and sniper rifle: [Poly Haven](https://polyhaven.com), CC0
- Soldier model and animations: [Mixamo](https://www.mixamo.com), taken from the [three.js](https://github.com/mrdoob/three.js) examples
- 3D rendering: [three.js](https://threejs.org), MIT
