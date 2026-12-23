<img src="docs/banner.svg" alt="Hidden Rule. Two colors. One hidden rule." width="100%">

A tracking HUD that locks onto everything that moves and paints each target one of two colors. The split follows **one hidden rule**. You have 20 seconds to work out what it is.

![A round of Hidden Rule: umbrella walkers on a neon street are tracked in purple and amber, then the rule is revealed](docs/demo.gif)

It runs in the browser: vanilla JavaScript, one canvas, no build step, no API keys.

## Run it

```bash
git clone https://github.com/defimaren/hidden-rule.git
cd hidden-rule
python3 -m http.server 8000
```

Open http://localhost:8000 and the demo street starts by itself.

| Control | What it does |
| :--- | :--- |
| `1` `2` `3` `4` or click | Lock in a guess |
| `n` | New round |
| **Open video** / **Use camera** | Track your own footage |
| **Rule** | Pick the rule yourself, handy when you are making a clip |
| **Record clip** | Starts a fresh round, records the whole HUD, saves it 5 seconds after the reveal |
| **Night vision** | Violet scope look |

## The rules (spoilers)

<details>
<summary>Show all six</summary>

| Purple | Amber |
| :--- | :--- |
| Moving toward you | Moving away |
| Faster than the crowd | Slower than the crowd |
| Drifting right | Drifting left |
| Nearest half | Farthest half |
| Stopped in the last 6 s | Never stopped |
| Nobody within 2 m | Next to someone |

</details>

## How it works

```
frame ─► detector ─► tracker ─► motion ─► hidden rule ─► HUD
         boxes       stable IDs  x, z,     purple or     brackets, 3D radar,
                                 speed     amber         speed chart, clip
```

- **Detector.** Your footage goes through COCO-SSD on TensorFlow.js. The demo street skips this step and feeds in its own noisy boxes.
- **Tracker.** Matches boxes between frames by overlap, distance and size, and keeps an ID alive through short gaps.
- **Motion.** Box height gives distance, a least-squares fit over 1.6 s gives velocity. Without a calibrated camera, metres and m/s are estimates.
- **Rule.** One small function returns a number. Above zero is purple, below is amber. A switch must hold for half a second, so colors do not flicker.

### Add your own rule

Append to `RULES` in [`src/rules.js`](src/rules.js):

```js
{
  id: 'sprint', a: 'Over 2 m/s', b: 'Under 2 m/s', margin: 0.2,
  value: (m) => m.speed - 2,
  proof: (m) => `${m.speed.toFixed(1)} m/s`,
}
```

## Motion only, by design

A rule receives position, velocity, stops and the gap to the nearest neighbour. It never receives pixels, crops or class names, and a test enforces that. Hidden Rule sorts targets by what they **do**. It does not guess gender, ethnicity, identity or anything else about who a person is, and pull requests that add that will be closed.

Video is processed on your device and is never uploaded. The detector code and weights are downloaded from public CDNs the first time you open a video or camera. Ask people before you film them.

## Tests

```bash
node --test
```

Ten tests cover the tracker, the geometry and the rules, including runs of the demo street checked against its true motion.

## Limits

- The camera should stay still. Panning looks like everyone is moving.
- Tiny, blurry or heavily overlapping targets get lost or swap IDs.
- A target cut off by the edge of the frame keeps its last good distance.

## License

[MIT](LICENSE). Fonts: Big Shoulders Display and JetBrains Mono, both under the [SIL Open Font License](https://openfontlicense.org).
