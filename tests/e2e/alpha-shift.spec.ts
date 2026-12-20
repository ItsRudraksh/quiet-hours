import { expect, test } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';

interface DebugApi {
  activeZone: () => string;
  shiftPhase: () => string;
  endingPhase: () => string;
  stalkerState: () => string;
  decoyCharges: () => number;
  documentOpen: () => string | null;
  relaysCalibrated: () => number;
  paused: () => boolean;
  metaState: () => {
    ending_witnessed: boolean;
    shift_count: number;
    last_shift_iso: string;
  };
  jumpToPhase: (phase: string) => void;
  teleportPlayer: (x: number, z: number, yaw?: number) => void;
}

test('QUIET HOURS Milestone 2 Alpha 5-hour shift & meta-persistence', async ({ page }) => {
  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];
  const failedRequests: string[] = [];
  const assetStatuses = new Map<string, number>();

  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      consoleErrors.push(msg.text());
    }
  });
  page.on('pageerror', (err) => {
    pageErrors.push(err.message);
  });
  page.on('requestfailed', (req) => {
    failedRequests.push(`${req.method()} ${req.url()} (${req.failure()?.errorText ?? 'failed'})`);
  });
  page.on('response', (res) => {
    const url = res.url();
    if (
      url.includes('/assets/textures/') ||
      url.includes('/assets/models/') ||
      url.includes('/assets/audio/')
    ) {
      const fileName = url.split('/').pop() ?? url;
      assetStatuses.set(fileName, res.status());
      if (res.status() >= 400) {
        failedRequests.push(`HTTP ${res.status()} ${url}`);
      }
    }
  });

  const screenshotDir = path.resolve('evidence', 'screenshots');
  fs.mkdirSync(screenshotDir, { recursive: true });

  await page.goto('/');

  // 1. Safety Splash -> verify 4 volume sliders & motion vignette toggle -> Begin Shift
  await expect(page.locator('#qh-splash-volume')).toBeVisible();
  await expect(page.locator('#qh-splash-ambience')).toBeVisible();
  await expect(page.locator('#qh-splash-sfx')).toBeVisible();
  await expect(page.locator('#qh-splash-voice')).toBeVisible();
  await expect(page.locator('#qh-splash-vignette')).toBeVisible();

  const beginBtn = page.locator('#qh-begin-btn');
  await expect(beginBtn).toBeVisible();
  await beginBtn.click();

  await page.waitForFunction(() => {
    const dbg = (window as unknown as { __QUIET_HOURS_DEBUG__?: DebugApi }).__QUIET_HOURS_DEBUG__;
    return dbg !== undefined && !dbg.paused();
  });

  // Jump to Hour 03:00 in Floor 4 Corridor for Alpha feature verification
  await page.evaluate(() => {
    const dbg = (window as unknown as { __QUIET_HOURS_DEBUG__?: DebugApi }).__QUIET_HOURS_DEBUG__;
    dbg?.jumpToPhase('hour_03');
  });

  await page.waitForFunction(() => {
    const dbg = (window as unknown as { __QUIET_HOURS_DEBUG__?: DebugApi }).__QUIET_HOURS_DEBUG__;
    return dbg?.activeZone() === 'corridor' && dbg?.shiftPhase() === 'hour_03';
  });

  // Verify every texture, GLB & OGG audio file in public/assets/ loaded with HTTP 200 and has a SHA256 entry in ASSETS.md
  const texDir = path.resolve('public', 'assets', 'textures');
  const modelDir = path.resolve('public', 'assets', 'models');
  const audioDir = path.resolve('public', 'assets', 'audio');
  const expectedAssets = [
    ...fs.readdirSync(texDir).filter((f) => f.endsWith('.webp')),
    ...fs.readdirSync(modelDir).filter((f) => f.endsWith('.glb')),
    ...fs.readdirSync(audioDir).filter((f) => f.endsWith('.ogg')),
  ];
  expect(expectedAssets.length).toBeGreaterThanOrEqual(20);

  await expect
    .poll(() => expectedAssets.every((fileName) => assetStatuses.get(fileName) === 200), {
      timeout: 10_000,
    })
    .toBe(true);

  const assetsMd = fs.readFileSync(path.resolve('ASSETS.md'), 'utf8');
  for (const fileName of expectedAssets) {
    expect(assetStatuses.get(fileName), `Asset ${fileName} should return HTTP 200`).toBe(200);
    expect(assetsMd, `ASSETS.md should log ${fileName}`).toContain(fileName);
    const baseId = path.basename(fileName, path.extname(fileName));
    const rowMatch = assetsMd.match(new RegExp(`\\|\\s*\`${baseId}\`\\s*\\|[^\\n]+\\|\\s*Yes\\s*\\|\\s*\`([a-f0-9]{64})\``));
    expect(rowMatch, `ASSETS.md should contain 64-char SHA256 for ${baseId}`).not.toBeNull();
  }

  // Capture PBR corridor + hero relay box screenshot (facing RELAY 4B on East wall)
  await page.evaluate(() => {
    const dbg = (window as unknown as { __QUIET_HOURS_DEBUG__?: DebugApi }).__QUIET_HOURS_DEBUG__;
    dbg?.teleportPlayer(-0.3, -12.6, -Math.PI / 2);
  });
  await page.waitForTimeout(200);
  await page.screenshot({
    path: path.join(screenshotDir, '09-pbr-corridor-hero-props.png'),
  });

  // a. [Q] Decoy Chime decrements count (3 -> 2) and triggers Stalker INVESTIGATE_SOUND
  const initialCharges = await page.evaluate(() => {
    const dbg = (window as unknown as { __QUIET_HOURS_DEBUG__?: DebugApi }).__QUIET_HOURS_DEBUG__;
    return dbg?.decoyCharges() ?? 0;
  });
  expect(initialCharges).toBe(3);

  // Move player closer to Leg B / Stalker so 20m radius reaches Stalker immediately
  await page.evaluate(() => {
    const dbg = (window as unknown as { __QUIET_HOURS_DEBUG__?: DebugApi }).__QUIET_HOURS_DEBUG__;
    dbg?.teleportPlayer(2.0, -14.8, -Math.PI / 2);
  });
  await page.keyboard.press('KeyQ');

  await page.waitForFunction(() => {
    const dbg = (window as unknown as { __QUIET_HOURS_DEBUG__?: DebugApi }).__QUIET_HOURS_DEBUG__;
    return dbg?.decoyCharges() === 2 && dbg?.stalkerState() === 'INVESTIGATE_SOUND';
  }, null, { timeout: 8_000 });

  // b. Diegetic Municipal Compliance Binder in Apt 4D opens/closes cleanly
  await page.evaluate(() => {
    const dbg = (window as unknown as { __QUIET_HOURS_DEBUG__?: DebugApi }).__QUIET_HOURS_DEBUG__;
    dbg?.teleportPlayer(15.5, -14.8, -Math.PI / 2);
  });
  await expect(page.getByText('[E] OPEN MUNICIPAL COMPLIANCE BINDER (APT 4D)')).toBeVisible();
  await page.keyboard.press('KeyE');

  await page.waitForFunction(() => {
    const dbg = (window as unknown as { __QUIET_HOURS_DEBUG__?: DebugApi }).__QUIET_HOURS_DEBUG__;
    return dbg?.documentOpen() === 'compliance_binder';
  });
  await expect(page.locator('#qh-document-overlay')).toBeVisible();
  await page.waitForTimeout(200);
  await page.screenshot({
    path: path.join(screenshotDir, '06-apt4d-binder-overlay.png'),
  });

  // Close binder cleanly with KeyE
  await page.keyboard.press('KeyE');
  await page.waitForFunction(() => {
    const dbg = (window as unknown as { __QUIET_HOURS_DEBUG__?: DebugApi }).__QUIET_HOURS_DEBUG__;
    return dbg?.documentOpen() === null;
  });

  // c. 04:00 Safe-Room Betrayal -> 04:30 Unit 4B Climax -> 05:00 Dawn Lobby Ending
  await page.evaluate(() => {
    const dbg = (window as unknown as { __QUIET_HOURS_DEBUG__?: DebugApi }).__QUIET_HOURS_DEBUG__;
    dbg?.jumpToPhase('betrayal_booth');
  });
  await expect(page.getByText(/Unit 4B intercom — false alarm/i)).toBeVisible();

  // Walk / exit booth door back to Floor 4 (04:30 Climax)
  await page.evaluate(() => {
    const dbg = (window as unknown as { __QUIET_HOURS_DEBUG__?: DebugApi }).__QUIET_HOURS_DEBUG__;
    dbg?.teleportPlayer(1.3, 0.2, -Math.PI / 2);
  });
  await expect(page.getByText('[E] RETURN TO FLOOR 4 — UNIT 4B (04:30)')).toBeVisible();
  await page.keyboard.press('KeyE');

  await page.waitForFunction(() => {
    const dbg = (window as unknown as { __QUIET_HOURS_DEBUG__?: DebugApi }).__QUIET_HOURS_DEBUG__;
    return dbg?.shiftPhase() === 'climax_4b';
  });

  // Move inside unsealed Unit 4B in front of RELAY 4B-CORE (x=3.2, z=-10.42) and calibrate
  await page.evaluate(() => {
    const dbg = (window as unknown as { __QUIET_HOURS_DEBUG__?: DebugApi }).__QUIET_HOURS_DEBUG__;
    dbg?.teleportPlayer(3.2, -9.5, 0);
  });
  await expect(page.getByText('HOLD [E] CALIBRATE RELAY 4B-CORE (3.5s)')).toBeVisible();
  await page.keyboard.down('KeyE');
  await page.waitForFunction(() => {
    const dbg = (window as unknown as { __QUIET_HOURS_DEBUG__?: DebugApi }).__QUIET_HOURS_DEBUG__;
    return dbg?.activeZone() === 'lobby' && dbg?.shiftPhase() === 'dawn_lobby';
  }, null, { timeout: 10_000 });
  await page.keyboard.up('KeyE');

  // Walk to Lobby Clipboard (0, -1.72) and stamp Demolition Clearance Form
  await page.evaluate(() => {
    const dbg = (window as unknown as { __QUIET_HOURS_DEBUG__?: DebugApi }).__QUIET_HOURS_DEBUG__;
    dbg?.teleportPlayer(0, -0.7, 0);
  });
  await expect(page.getByText('[E] STAMP DEMOLITION CLEARANCE FORM')).toBeVisible();
  await page.keyboard.press('KeyE');

  await expect(page.getByText(/ACOUSTIC ANOMALY SUPPRESSED/i).first()).toBeVisible();
  await page.waitForTimeout(250);
  await page.screenshot({
    path: path.join(screenshotDir, '07-dawn-lobby-ending.png'),
  });
  await page.screenshot({
    path: path.join(screenshotDir, '10-dawn-lobby-polished.png'),
  });

  // Wait for clinical SHIFT COMPLETE overlay
  await expect(page.locator('#qh-ending-overlay')).toBeVisible({ timeout: 10_000 });
  await expect(page.locator('#qh-ending-title')).toHaveText('SHIFT COMPLETE — NEXT OPERATOR SCHEDULED');

  // d. Reload page and verify IndexedDB meta-persistence
  await page.reload();
  await expect(page.locator('#qh-begin-btn')).toBeVisible();

  const titleAfterReload = await page.title();
  expect(titleAfterReload).toBe('UNIT 4B — STILL RECORDING');

  await expect(page.locator('#qh-splash-ironman-row')).toBeVisible();
  await expect(page.locator('#qh-splash-meta-log')).toBeVisible();
  await page.waitForTimeout(200);
  await page.screenshot({
    path: path.join(screenshotDir, '08-post-ending-meta-splash.png'),
  });

  expect(consoleErrors).toEqual([]);
  expect(pageErrors).toEqual([]);
  expect(failedRequests).toEqual([]);
});

test('QUIET HOURS v1.0.1 checkpoint resume & pause keybind settings', async ({ page }) => {
  await page.goto('/');
  await page.locator('#qh-begin-btn').click();
  await page.waitForFunction(() => {
    const dbg = (window as unknown as { __QUIET_HOURS_DEBUG__?: DebugApi }).__QUIET_HOURS_DEBUG__;
    return dbg !== undefined && !dbg.paused();
  });

  // Jump to Hour 00:00 and calibrate RELAY 4B (x=-0.95, z=-12.6) to persist Hour 01:00 checkpoint
  await page.evaluate(() => {
    const dbg = (window as unknown as { __QUIET_HOURS_DEBUG__?: DebugApi }).__QUIET_HOURS_DEBUG__;
    dbg?.jumpToPhase('hour_00');
  });
  await page.waitForFunction(() => {
    const dbg = (window as unknown as { __QUIET_HOURS_DEBUG__?: DebugApi }).__QUIET_HOURS_DEBUG__;
    return dbg?.activeZone() === 'corridor' && dbg?.shiftPhase() === 'hour_00';
  });

  await page.evaluate(() => {
    const dbg = (window as unknown as { __QUIET_HOURS_DEBUG__?: DebugApi }).__QUIET_HOURS_DEBUG__;
    dbg?.teleportPlayer(0.2, -12.6, Math.PI / 2);
  });
  await expect(page.getByText('HOLD [E] CALIBRATE RELAY 4B (3.5s)')).toBeVisible();
  await page.keyboard.down('KeyE');
  await page.waitForFunction(() => {
    const dbg = (window as unknown as { __QUIET_HOURS_DEBUG__?: DebugApi }).__QUIET_HOURS_DEBUG__;
    return dbg?.shiftPhase() === 'hour_01';
  }, null, { timeout: 10_000 });
  await page.keyboard.up('KeyE');

  // Verify PauseMenu exposes all 4 volume sliders, motion vignette, and keybind rebind controls
  await page.keyboard.press('Escape');
  await expect(page.locator('#qh-pause-ambience')).toBeVisible();
  await expect(page.locator('#qh-pause-sfx')).toBeVisible();
  await expect(page.locator('#qh-pause-voice')).toBeVisible();
  await expect(page.locator('#qh-pause-vignette')).toBeVisible();
  await expect(page.locator('#qh-reset-keybinds-btn')).toBeVisible();

  // Reload and verify RESUME HOUR 01:00 restores directly into Floor 4 corridor
  await page.reload();
  const resumeBtn = page.locator('#qh-resume-checkpoint-btn');
  await expect(resumeBtn).toBeVisible();
  await expect(resumeBtn).toHaveText('RESUME HOUR 01:00');
  await resumeBtn.click();

  await page.waitForFunction(() => {
    const dbg = (window as unknown as { __QUIET_HOURS_DEBUG__?: DebugApi }).__QUIET_HOURS_DEBUG__;
    return dbg?.activeZone() === 'corridor' && dbg?.shiftPhase() === 'hour_01' && !dbg.paused();
  });
});
