# Shortwave

A radio for five imaginary stations. Start with the sound off in Monument Valley. When you press Play, a light on the mast sends a ring across the sky once per beat. The little line beside the frequency is the waveform coming out of the speakers.

| FM | Station | Setting | BPM | Sound |
| --- | --- | --- | --- | --- |
| 90.5 | [Desert Drift](https://burgisimon.github.io/cant-beat-my-design-skills/shortwave/#desert) | Monument Valley | 78 | Electric piano and a swung backbeat |
| 94.2 | [Pacific Haze](https://burgisimon.github.io/cant-beat-my-design-skills/shortwave/#pacific) | Big Sur | 88 | Syncopated chords and a bell melody |
| 97.8 | [Neon Rush](https://burgisimon.github.io/cant-beat-my-design-skills/shortwave/#metro) | Tokyo | 112 | Detuned synths and octave bass |
| 101.6 | [Alpine Echo](https://burgisimon.github.io/cant-beat-my-design-skills/shortwave/#alpine) | Banff | 65 | Fingerpicking and bowed notes |
| 105.9 | [Night Orbit](https://burgisimon.github.io/cant-beat-my-design-skills/shortwave/#midnight) | Atacama | 54 | Two-bar swells and high bells |

## Listening

Drag the needle, tap the dial, use the previous and next buttons or open **Stations**. While playing, the music gives way to static between signals. Release to catch the nearest one. A station change opens the new print from the point where its signal starts. The clock follows the station’s time zone.

- Left and right arrows change station. When the dial has focus, Home and End tune the first and last stations.
- Space toggles playback or activates the focused button. M mutes and restores the previous level.
- Use the eye or H to hide the controls. The landscape slowly fills the space left by the dial. Use the eye, H or Escape to come back.
- While listening, tap the sky, drag from left to right or play the number keys 1–5. The five pitches follow the chord you hear. Try tracing a constellation on Night Orbit.
- The heart adds a station to **Stations → Saved**. Saved stations and the last nonzero volume stay in local storage when available. Copy the URL to share a station.
- Switch off **Animate scenery** under **About** for a still print. The browser remembers the setting. System reduced motion takes precedence. Both keep the keyboard instrument available and replace the oscilloscope with the station number.

Audio needs JavaScript and Web Audio. The first poster and its description are available without scripts.

## How it plays

[stations.js](stations.js) holds the presets, tempos and beacon coordinates. [sound.js](sound.js) performs original eight-bar scores with Web Audio oscillators, filtered noise, stereo convolution and a dotted eighth delay. The arrangement changes every eight bars, with variations in timing, dynamics and phrasing. The scheduler writes ahead against the audio clock. Pause suspends the context so the arrangement can resume at the same point. No recordings, broadcast streams or server-side audio are involved.

[radio.js](radio.js) connects the instrument to a native range input and dialogs. The five illustrations were generated for this project with OpenAI image generation and encoded as WebP. The radio, controls and motion are drawn in HTML, CSS, SVG and Canvas. Inter Tight and DM Mono are self-hosted under the SIL Open Font License in [assets/fonts](assets/fonts/).

## How the scenery moves

[scene.js](scene.js) maps the moving print to a canvas, keeping the radio fixed while near and distant objects move at different rates. The animation pauses in a hidden tab. A station change holds the last frame of the outgoing landscape until the next one fills the screen.

[landscapes.js](landscapes.js) follows the curves of the desert road with headlights, sweeps a beam across Big Sur, runs a train along the Tokyo viaduct, carries mist through Banff and draws shooting stars above the Atacama. [foreground.js](foreground.js) adds wind to grasses, poppies, blossoms and firs. A tap sends a ripple through nearby plants and drifting particles.

## Development

From the repository root run `node build.mjs --serve` and open [Shortwave](http://localhost:4321/shortwave/). The regular build publishes the runtime files to `dist/shortwave/` with no additional dependencies.

For optional checks and stills, make Playwright and Chromium available to Node. The first two scripts also accept a full site URL as the first argument and an optional `CHROMIUM_PATH` environment variable.

```sh
node shortwave/tools/check.mjs
node shortwave/tools/og.mjs
node picker/tools/stills.mjs shortwave
```
