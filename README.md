# PhotoSpec

100% on-device Progressive Web App (PWA) for capturing, checking, and exporting passport, visa, and ID photos—producing digital portal uploads and 300 DPI print sheets (6×4", 5×7", 6×8", A4).

## Highlights
- **Zero Server Uploads:** Face landmarking, background segmentation, lighting analysis, and 300 DPI canvas rendering all run locally in the browser via WebAssembly/WebGL.
- **Smart Guided Camera:** Real-time on-device face framing, pose, lighting, and background clutter coaching with toggleable auto-capture for both mobile cameras and desktop webcams.
- **Extensible Jurisdiction Rules:** Declarative rule presets (`src/rules/presets/`), shipping with **Australia (Australian Passport — Adult & Child <3)** and **India (OCI Card — 51×51 mm)**, and ready for additional countries.
- **Unified Website & Offline User Guide:** Includes Home, App, User Guide, and About views in a single installable PWA.

## Development

```bash
npm install
npm run dev
```

## Testing & Production Build

```bash
npm test
npm run build
```

## Publishing to GitHub Pages

1. Push this repository to GitHub.
2. In your GitHub repository go to **Settings → Pages** and set **Source** to **GitHub Actions**.
3. Tag a release to deploy automatically and create a GitHub Release:
   ```bash
   git tag v1.0.0
   git push origin v1.0.0
   ```
   The workflow automatically sets `VITE_BASE_PATH`, `VITE_APP_VERSION`, `VITE_RELEASE_DATE`, and `VITE_REPO_URL` for the About page.

## License

MIT — see [LICENSE](./LICENSE). Third-party models (`@mediapipe/tasks-vision`) are licensed under Apache-2.0.
