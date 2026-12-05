# DE 4KT — Enter the Chamber

A scroll-driven, cinematic 3D landing page built with HTML, CSS, JavaScript and Three.js. The visitor's scroll position drives the camera, supplied 3D model, lighting, portal and scene changes.

## What's included

- `index.html` — seven-chapter landing page, responsive navigation and brand sections.
- `styles.css` — responsive visual system, HUD, chapter transitions, loading screen and reduced-motion styling.
- `main.js` — Three.js scene, scroll timeline, model loader, camera keyframes, particles and navigation interactions.
- `assets/de4kt-hero.glb` — the supplied 33 MB GLB, used as the main 3D subject.
- `privacy-policy.html` — editable policy draft. It contains placeholders and must be completed against the real app before publication.

## Run locally

The site uses ES modules and an import map, so serve it over HTTP rather than opening `index.html` directly.

```bash
python3 -m http.server 8000
```

Open `http://localhost:8000`.

## Model and motion notes

The supplied GLB contains one static mesh (about 514k vertices and 998k faces), with no skin/skeleton and no embedded animation clips. The page therefore animates it using Three.js transforms and choreographed camera, lighting and environment movement. It does not claim to play an animation that is not present in the file.

The model is loaded from `assets/de4kt-hero.glb`. Keep that path intact when deploying. The model is relatively large (about 32 MB), so the loader shows progress and the first visit can take time on slower connections.

## Before publishing

1. Replace `ANDROID_PLAY_STORE_URL` and `IOS_APP_STORE_URL` in `index.html` with the real store listing URLs. These are intentionally visible placeholders until you provide the actual URLs.
2. Complete every bracketed field in `privacy-policy.html` and have the final policy reviewed against the actual app and applicable law.
3. Add the official brand logo if desired; the current wordmark is built in HTML and does not depend on a missing image.
4. Test the deployed site on the actual target browsers and devices, including mobile Safari and Chrome. The 3D library is loaded from jsDelivr and Google Fonts are loaded from Google Fonts, so the cinematic rendering needs an internet connection.

## Accessibility and fallback behaviour

- Semantic sections and labelled navigation.
- Keyboard-operable mobile menu with Escape-to-close.
- `prefers-reduced-motion` support for the 3D motion and CSS animations.
- If WebGL cannot initialise or the GLB fails to load, the text content remains available and a fallback notice is shown.

## Credits / visual direction

The art direction uses broad inspiration from cinematic scroll narratives, editorial typography, layered WebGL scenes and restrained HUD styling. It is an original implementation; it does not include proprietary code or assets from other studios.
