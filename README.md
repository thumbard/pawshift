# Pawshift

A cozy, sunlit 3D floating sky-isle adventure & puzzle game built for 9–10 year olds. Explore the **Cat Sanctuary Hub**, shift control seamlessly between **Milo** and your team of magical cats, chain their unique abilities to solve environmental puzzles, collect Golden Treats, and restore the Star Bells!

## v0.1 Vertical Slice Features

- **Sanctuary Hub Isle** with cat-lighthouse, roaming team parade, and biome portal arches.
- **3 Handcrafted Levels (Biome 1: *Sunlit Meadows*)**:
  1. **Meadow Gate** — Introduces **Pip** (Tiny Kitten: squeezes through hollow logs & pipes) and park-in-place cooperative switches.
  2. **Heavy Paws** — Befriend **Bruno** (Maine Coon: pushes heavy stone crates & holds down heavy pressure plates).
  3. **Breeze Spire** — Befriend **Zephyr** (Cloud Wing Cat: glides and rides glowing wind updrafts to high sky perches) for a 3-cat finale!
- **Kid-Friendly, Zero-Stress Design:** No game overs (gentle bubble rescue on falls), generous platforming, and a **3-tier Yarn-Ball Progressive Hint System** (camera nudge → friendly tip → glowing paw-print trail).
- **Self-Contained Stylized 3D & Cozy Audio:** Procedural sculpted 3D meshes, articulated cat rigs, painted canvas textures, and Web Audio synthesized cat meows, chimes, and gentle music.
- **Multi-Platform Ready:** Playable immediately as a Web/PWA on mobile or desktop, plus Capacitor iOS & Android release workflows.

## Local Development

```bash
npm install
npm run dev       # Start Vite dev server
npm test          # Run level validation, unit tests & automated playthroughs
npm run lint      # ESLint check
npm run typecheck # TypeScript strict check
npm run build     # Production build
```

## Documentation

- [Architecture & Extensibility Guide](docs/ARCHITECTURE.md)
- [Automated Publishing & GitHub Secrets Setup](docs/PUBLISHING.md)
