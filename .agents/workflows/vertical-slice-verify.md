# Workflow: Vertical Slice Acceptance Gate
1. Confirm `npm run build` exits 0 with zero TypeScript errors.
2. Confirm Playwright headless bot (`npx playwright test`) passes:
   - Zero uncaught page/console errors
   - Safety Splash renders and unlocks Web Audio + Pointer Lock
   - 30-second Cold Open completes all 5 beats with directional captions
   - Active draw calls <= 120, FPS >= 60 on RTX 3050 (or >= 30 in software headless)
3. Verify `ASSETS.md` contains license + SHA256 for every file in `public/assets/`.
