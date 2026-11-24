# Repository Guidelines

## Project Structure

Edit the static site directly in `noel/dist/`. It contains both the source and the files served to browsers.

- `index.html` and `style.css` define the Chinese interface, settings dialog, and responsive layout.
- `scene.js` draws the particles and animates transitions between the tree and planet. Use the root-level `tree.mp4` as the visual reference.
- `app.js` owns controls, audio playback, camera capture, and scene selection. Keep inference in `gesture-worker.js` and allow only one camera frame in flight so recognition stays off the animation thread.
- `vendor/` contains MediaPipe, WASM binaries, and the gesture model. Fonts and the default `music-box.wav` are also bundled for offline use. Preserve the license files when updating assets.

## Development Commands

Run commands from the repository root. The site runs with Node.js and requires no package installation or build step.

- `node noel/serve.mjs` starts the local server at `http://127.0.0.1:4173` by default. Use this address for camera testing.
- On Windows, double-click `启动圣诞树.cmd` to start the server and open the browser.
- `node --check noel/dist/gesture-worker.js` checks JavaScript syntax. Substitute another edited script as needed.

## Coding Style

Use two-space indentation, single-quoted JavaScript strings, camelCase functions and variables, and kebab-case DOM IDs such as `camera-status`. Follow the surrounding formatting because the repository has no configured formatter or linter. Update `README.md` when controls or startup instructions change.

## Testing

Testing is currently manual, with no automated suite or coverage threshold. Exercise the affected feature through **设置**. For gesture changes, move a hand into and out of frame, verify the status text, then alternate a fist (tree) and an open palm (planet). Check that rotation stays smooth and disabling gestures releases the camera. For audio changes, select a local track, pause it, and restore the default.

## Commits and Pull Requests

Use short, imperative commit subjects, as in `Run gesture inference off the animation thread`. In a pull request, describe the user-visible change, link any related issue, and note the browser and checks used. Include a screenshot for layout changes or comparable before-and-after timings for performance work.
