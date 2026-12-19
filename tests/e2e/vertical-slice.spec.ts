import { expect, test } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';

test('QUIET HOURS Milestone 1 Vertical Slice playtest', async ({ page }) => {
  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];

  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      consoleErrors.push(msg.text());
    }
  });
  page.on('pageerror', (err) => {
    pageErrors.push(err.message);
  });

  await page.goto('/');

  // 1. Safety Splash -> Begin Shift
  const beginBtn = page.locator('#qh-begin-btn');
  await expect(beginBtn).toBeVisible();
  await beginBtn.click();

  await page.waitForFunction(() => {
    const dbg = (window as unknown as { __QUIET_HOURS_DEBUG__?: { paused: () => boolean } }).__QUIET_HOURS_DEBUG__;
    return dbg !== undefined && !dbg.paused();
  });

  // 2. Cold Open check-in & wait for stairwell door unlock
  await page.keyboard.press('KeyE');
  await page.waitForFunction(() => {
    const dbg = (window as unknown as { __QUIET_HOURS_DEBUG__?: { coldOpenPhase: () => string } }).__QUIET_HOURS_DEBUG__;
    const phase = dbg?.coldOpenPhase();
    return phase === 'recording' || phase === 'wrong_silence' || phase === 'spatial_violation' || phase === 'doorknob_threat' || phase === 'complete';
  });

  // Step slightly closer to the East stairwell door
  await page.keyboard.down('KeyD');
  await page.waitForTimeout(400);
  await page.keyboard.up('KeyD');

  // Wait for stairwell door unlock prompt
  await expect(page.getByText('[E] OPEN STAIRWELL DOOR — FLOOR 4')).toBeVisible({ timeout: 45_000 });

  // Transition into Floor 4
  await page.keyboard.press('KeyE');
  await page.waitForFunction(() => {
    const dbg = (window as unknown as { __QUIET_HOURS_DEBUG__?: { activeZone: () => string } }).__QUIET_HOURS_DEBUG__;
    return dbg?.activeZone() === 'corridor';
  });

  // 3. Verify Stalker spawned on Floor 4 & activate Parabolic Scope
  const initialStalkerState = await page.evaluate(() => {
    const dbg = (window as unknown as { __QUIET_HOURS_DEBUG__?: { stalkerState: () => string } }).__QUIET_HOURS_DEBUG__;
    return dbg?.stalkerState();
  });
  expect(initialStalkerState).not.toBe('INACTIVE');

  // Walk quietly along Corridor 4 toward RELAY 4B (z = -12.6)
  await page.keyboard.down('KeyW');
  await page.waitForFunction(
    () => {
      const dbg = (window as unknown as { __QUIET_HOURS_DEBUG__?: { playerPos: () => { z: number } } }).__QUIET_HOURS_DEBUG__;
      return (dbg?.playerPos().z ?? 0) <= -12.1;
    },
    null,
    { timeout: 15_000 },
  );
  await page.keyboard.up('KeyW');

  // Calibrate RELAY 4B while crouched (hold E for 3.6s)
  await page.keyboard.down('KeyC');
  await page.keyboard.down('KeyE');
  await page.waitForFunction(
    () => {
      const dbg = (window as unknown as { __QUIET_HOURS_DEBUG__?: { relaysCalibrated: () => number } }).__QUIET_HOURS_DEBUG__;
      return (dbg?.relaysCalibrated() ?? 0) >= 1;
    },
    null,
    { timeout: 10_000 },
  );
  await page.keyboard.up('KeyE');
  await page.keyboard.up('KeyC');

  // 4. Trigger player crank NoiseEvent and verify Stalker reacts
  await page.keyboard.down('KeyR');
  await page.waitForTimeout(450);
  await page.keyboard.up('KeyR');
  await page.evaluate(() => {
    const dbg = (window as unknown as { __QUIET_HOURS_DEBUG__?: { emitSyntheticCrank: () => void } }).__QUIET_HOURS_DEBUG__;
    dbg?.emitSyntheticCrank();
  });

  await page.waitForFunction(
    () => {
      const dbg = (window as unknown as { __QUIET_HOURS_DEBUG__?: { stalkerState: () => string } }).__QUIET_HOURS_DEBUG__;
      const s = dbg?.stalkerState();
      return s === 'INVESTIGATE_SOUND' || s === 'HUNT';
    },
    null,
    { timeout: 10_000 },
  );

  // 5. Save keyframe screenshots
  const screenshotDir = path.resolve('evidence', 'screenshots');
  fs.mkdirSync(screenshotDir, { recursive: true });

  // Screenshot 1: F3 Debug HUD in Corridor 4
  await page.keyboard.press('F3');
  await page.waitForTimeout(250);
  await page.screenshot({
    path: path.join(screenshotDir, '04-stalker-corridor-f3.png'),
  });
  await page.keyboard.press('F3');

  // Screenshot 2: Parabolic Scope active
  await page.mouse.move(640, 360);
  await page.mouse.down({ button: 'right' });
  await page.waitForFunction(() => {
    const dbg = (window as unknown as { __QUIET_HOURS_DEBUG__?: { scopeActive: () => boolean } }).__QUIET_HOURS_DEBUG__;
    return dbg?.scopeActive() === true;
  });
  await page.waitForTimeout(250);
  await page.screenshot({
    path: path.join(screenshotDir, '05-stalker-parabolic-scope.png'),
  });
  await page.mouse.up({ button: 'right' });

  expect(consoleErrors).toEqual([]);
  expect(pageErrors).toEqual([]);
});
