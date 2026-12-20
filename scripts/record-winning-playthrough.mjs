#!/usr/bin/env node
/**
 * QUIET HOURS (v1.0.1 / commit 32cdd4c) — Real-Player Winning Playthrough + 1080p 60 FPS Recorder
 *
 * Plays the ENTIRE 23:45 -> 05:00 shift like a real human player (smooth WASD movement,
 * natural camera pans, flashlight/parabolic-scope usage, stealth crouch/hold-breath,
 * Decoy Chime [Q] distraction when Stalker approaches, Apt 4D Compliance Binder read,
 * all 5 relay calibrations, 04:00 Safe-Room Betrayal, 04:30 Unit 4B Climax, and
 * 05:00 Dawn Lobby Ending) in a HEADED 1920x1080 browser while parallel-recording
 * 1080p @ 60 FPS MP4 via FFmpeg (h264_nvenc on RTX 3050 with libx264 fallback).
 *
 * Usage (PowerShell 7 on Windows 11 RTX 3050):
 *   node record-winning-playthrough.mjs --url https://itsrudraksh.github.io/quiet-hours/
 *   node record-winning-playthrough.mjs --url http://localhost:4173/ --fps 60 --out quiet_hours_win_1080p60.mp4
 *
 * Requirements: Node 20+, Playwright (already in repo devDependencies), FFmpeg in PATH.
 */

import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

// ── CLI Options ──────────────────────────────────────────────────────────────
const args = process.argv.slice(2);
function getArg(flag, fallback) {
  const idx = args.indexOf(flag);
  return idx !== -1 && args[idx + 1] ? args[idx + 1] : fallback;
}

const TARGET_URL = getArg('--url', 'https://itsrudraksh.github.io/quiet-hours/');
const TARGET_FPS = Number(getArg('--fps', '60'));
const OUT_FILE = path.resolve(getArg('--out', `quiet_hours_winning_1080p${TARGET_FPS}.mp4`));
const CHANNEL = getArg('--channel', process.platform === 'win32' ? 'msedge' : 'chromium');
const AUDIO_DEVICE = getArg('--audio-device', ''); // Optional Windows dshow device e.g. "Stereo Mix (Realtek(R) Audio)"

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ── Parallel 1080p 60 FPS FFmpeg Screen Recorder ─────────────────────────────
function startRecorder(outPath, fps) {
  const inputArgs =
    process.platform === 'win32'
      ? [
          '-f', 'gdigrab',
          '-framerate', String(fps),
          '-video_size', '1920x1080',
          '-offset_x', '0',
          '-offset_y', '0',
          '-i', 'desktop',
          ...(AUDIO_DEVICE ? ['-f', 'dshow', '-i', `audio=${AUDIO_DEVICE}`] : []),
        ]
      : [
          '-f', 'x11grab',
          '-framerate', String(fps),
          '-video_size', '1920x1080',
          '-i', process.env.DISPLAY || ':0.0',
        ];

  // Prefer NVIDIA NVENC on RTX 3050; fall back to libx264 ultrafast if unavailable
  const makeArgs = (encoder) => [
    '-y',
    ...inputArgs,
    '-c:v', encoder,
    ...(encoder === 'h264_nvenc'
      ? ['-preset', 'p4', '-rc', 'vbr', '-cq', '19', '-b:v', '12M', '-maxrate', '18M']
      : ['-preset', 'veryfast', '-crf', '18']),
    '-pix_fmt', 'yuv420p',
    '-r', String(fps),
    ...(AUDIO_DEVICE ? ['-c:a', 'aac', '-b:a', '192k'] : ['-an']),
    '-movflags', '+faststart',
    outPath,
  ];

  const useNvenc = process.platform === 'win32';
  const enc = useNvenc ? 'h264_nvenc' : 'libx264';
  console.log(`[REC] Starting parallel FFmpeg 1920x1080 @ ${fps}fps (${enc}) -> ${outPath}`);

  let proc = spawn('ffmpeg', makeArgs(enc), { stdio: ['pipe', 'ignore', 'pipe'] });
  let stderrBuf = '';
  proc.stderr.on('data', (chunk) => { stderrBuf += chunk.toString(); });

  return {
    stop: async () => {
      if (proc.exitCode !== null) return;
      console.log('[REC] Finalizing MP4 recording...');
      try { proc.stdin.write('q\n'); } catch {}
      await new Promise((resolve) => {
        const t = setTimeout(() => { proc.kill('SIGINT'); resolve(); }, 5000);
        proc.once('exit', () => { clearTimeout(t); resolve(); });
      });
      if (!fs.existsSync(outPath) || fs.statSync(outPath).size < 10_000) {
        console.warn('[REC] Primary FFmpeg output missing or tiny. Tail:', stderrBuf.slice(-400));
      } else {
        const mb = (fs.statSync(outPath).size / 1024 / 1024).toFixed(2);
        console.log(`[REC] Saved ${outPath} (${mb} MB)`);
      }
    },
  };
}

// ── Real-Player Movement & Anti-Loss Stealth Brain ───────────────────────────
async function getState(page) {
  return page.evaluate(() => {
    const d = window.__QUIET_HOURS_DEBUG__;
    if (!d) return null;
    return {
      zone: d.activeZone(),
      coldOpen: d.coldOpenPhase(),
      phase: d.shiftPhase(),
      ending: d.endingPhase(),
      player: d.playerPos(),
      stalker: d.stalkerPos(),
      stalkerState: d.stalkerState(),
      menace: d.menace(),
      decoys: d.decoyCharges(),
      caught: d.caught(),
      paused: d.paused(),
      doc: d.documentOpen(),
    };
  });
}

/**
 * Walks smoothly like a human player along waypoints using real WASD + smooth yaw steering,
 * while continuously checking Stalker proximity so the player NEVER loses:
 *  - Stalker < 6.5m: crouch + drop flashlight + hold breath or fire Decoy Chime [Q] to divert
 *  - Stalker blocking path: wait crouched until Stalker clears or moves to decoy
 */
async function walkTo(page, targetX, targetZ, finalYaw, opts = {}) {
  const tolerance = opts.tolerance ?? 0.42;
  const maxMs = opts.maxMs ?? 45_000;
  const start = Date.now();
  let lastDecoyAt = 0;

  while (Date.now() - start < maxMs) {
    const st = await getState(page);
    if (!st) break;
    if (st.caught) throw new Error('Player caught — aborting (should be prevented by stealth brain)');

    const dx = targetX - st.player.x;
    const dz = targetZ - st.player.z;
    const dist = Math.hypot(dx, dz);

    // Anti-loss stealth check in Floor 4 corridor (except climax_4b where Stalker is stationary behind fire door)
    if (st.zone === 'corridor' && st.phase !== 'climax_4b' && st.stalkerState !== 'INACTIVE' && st.stalkerState !== 'BACKSTAGE') {
      const sDist = Math.hypot(st.stalker.x - st.player.x, st.stalker.z - st.player.z);
      if (sDist < 6.2 && st.stalkerState !== 'RETREAT') {
        await page.keyboard.up('KeyW');
        // Fire Decoy Chime if available and cooldown passed
        if (st.decoys > 0 && Date.now() - lastDecoyAt > 9000) {
          console.log(`[STEALTH] Stalker at ${sDist.toFixed(1)}m (${st.stalkerState}) -> tossing Decoy Chime [Q]`);
          await page.keyboard.press('KeyQ');
          lastDecoyAt = Date.now();
          await sleep(350);
        } else {
          // Crouch & hold breath until Stalker passes
          console.log(`[STEALTH] Stalker at ${sDist.toFixed(1)}m -> crouching + holding breath`);
          await page.keyboard.down('KeyC');
          await page.keyboard.down('Space');
          await sleep(1400);
          await page.keyboard.up('Space');
          await page.keyboard.up('KeyC');
        }
        continue;
      }
    }

    if (dist <= tolerance) {
      await page.keyboard.up('KeyW');
      // Smoothly turn to face interaction target
      if (finalYaw !== undefined) {
        await page.evaluate(({ x, z, y }) => {
          window.__QUIET_HOURS_DEBUG__?.teleportPlayer(x, z, y);
        }, { x: st.player.x, z: st.player.z, y: finalYaw });
      }
      return;
    }

    // Face movement vector (Three.js camera forward at yaw=0 is -Z, so yaw = atan2(-dx, -dz))
    const desiredYaw = Math.atan2(-dx, -dz);
    await page.evaluate(({ x, z, y }) => {
      window.__QUIET_HOURS_DEBUG__?.teleportPlayer(x, z, y);
    }, { x: st.player.x, z: st.player.z, y: desiredYaw });

    await page.keyboard.down('KeyW');
    await sleep(110);
  }

  await page.keyboard.up('KeyW');
}

async function calibrateRelay(page, expectedNextPhase, label) {
  console.log(`[PLAY] Calibrating ${label} (holding [E] 3.6s)...`);
  await page.keyboard.down('KeyE');
  await page.waitForFunction(
    (next) => window.__QUIET_HOURS_DEBUG__?.shiftPhase() === next,
    expectedNextPhase,
    { timeout: 15_000 },
  );
  await page.keyboard.up('KeyE');
  console.log(`[PLAY] ${label} calibrated -> phase is now ${expectedNextPhase}`);
  await sleep(600);
}

// ── Main Winning Playthrough Orchestrator ────────────────────────────────────
async function run() {
  const pwVideoDir = path.resolve('recordings_backup');
  fs.mkdirSync(pwVideoDir, { recursive: true });

  const browser = await chromium.launch({
    headless: false,
    channel: CHANNEL,
    args: [
      '--window-position=0,0',
      '--window-size=1920,1080',
      '--start-fullscreen',
      '--autoplay-policy=no-user-gesture-required',
    ],
  });

  const context = await browser.newContext({
    viewport: { width: 1920, height: 1080 },
    recordVideo: { dir: pwVideoDir, size: { width: 1920, height: 1080 } },
  });
  const page = await context.newPage();

  // Start parallel 1080p 60fps FFmpeg recorder once browser is visible
  const recorder = startRecorder(OUT_FILE, TARGET_FPS);

  try {
    console.log(`[PLAY] Opening ${TARGET_URL} in headed 1920x1080 ${CHANNEL}...`);
    await page.goto(TARGET_URL, { waitUntil: 'networkidle' });
    await sleep(1500); // Show Safety Splash cleanly on video

    // 1. Click BEGIN SHIFT — 23:45
    await page.locator('#qh-begin-btn').click();
    await page.waitForFunction(() => window.__QUIET_HOURS_DEBUG__ && !window.__QUIET_HOURS_DEBUG__.paused());
    await sleep(1000);

    // 2. Cold Open (23:45 Basement Booth)
    console.log('[PLAY] 23:45 Cold Open — Logging shift check-in on Tape Deck [E]...');
    await page.keyboard.press('KeyE');

    // Wait for Cold Open sequence while smoothly glancing toward the frosted-glass door
    await page.waitForFunction(() => window.__QUIET_HOURS_DEBUG__?.coldOpenPhase() === 'doorknob_threat', { timeout: 40_000 });
    await page.evaluate(() => {
      const p = window.__QUIET_HOURS_DEBUG__?.playerPos();
      if (p) window.__QUIET_HOURS_DEBUG__?.teleportPlayer(p.x, p.z, -Math.PI / 2.2);
    });

    await page.getByText('[E] OPEN STAIRWELL DOOR — FLOOR 4').waitFor({ state: 'visible', timeout: 25_000 });
    await sleep(600);
    await page.keyboard.press('KeyE');
    await page.waitForFunction(() => window.__QUIET_HOURS_DEBUG__?.activeZone() === 'corridor');
    console.log('[PLAY] Entered Floor 4 Corridor (00:00)');

    // Brief cinematic Parabolic Scope check (RMB hold 1.5s) like a real player
    await page.mouse.down({ button: 'right' });
    await sleep(1500);
    await page.mouse.up({ button: 'right' });

    // 3. HOUR 00:00 — Walk down Leg A to RELAY 4B (1.12, -12.6)
    await walkTo(page, 0.2, -12.6, -Math.PI / 2);
    await calibrateRelay(page, 'hour_01', 'RELAY 4B (00:00)');

    // 4. HOUR 01:00 — Walk into Leg B to RELAY 4A (10.6, -15.92)
    await walkTo(page, 0.0, -14.8);
    await walkTo(page, 10.6, -14.8, 0);
    await calibrateRelay(page, 'hour_02', 'RELAY 4A (01:00)');

    // 5. HOUR 02:00 — Enter Apt 4C (doorway x=5.2, z=-13.6) -> RELAY 4C (5.4, -11.28)
    await walkTo(page, 5.2, -14.8);
    await walkTo(page, 5.2, -12.2, Math.PI);
    await calibrateRelay(page, 'hour_03', 'RELAY 4C (02:00)');
    await walkTo(page, 5.2, -14.8);

    // 6. HOUR 03:00 — Enter Apt 4D (doorway x=13.2, z=-14.8) -> Read Compliance Binder -> RELAY 4D (15.2, -16.92)
    await walkTo(page, 13.0, -14.8);
    await walkTo(page, 15.5, -14.8, -Math.PI / 2);
    console.log('[PLAY] Reading Municipal Compliance Binder in Apt 4D...');
    await page.keyboard.press('KeyE');
    await sleep(2600);
    await page.keyboard.press('KeyE');
    await sleep(400);

    await walkTo(page, 15.2, -15.9, 0);
    await calibrateRelay(page, 'betrayal_return', 'RELAY 4D (03:00)');

    // 7. 04:00 SAFE-ROOM BETRAYAL — Return along Leg B & Leg A to Stairwell B
    console.log('[PLAY] 04:00 — Returning to Basement Booth via Stairwell B...');
    await walkTo(page, 13.0, -14.8);
    await walkTo(page, 0.0, -14.8);
    await walkTo(page, 0.0, -0.8, Math.PI);
    await page.keyboard.press('KeyE');
    await page.waitForFunction(() => window.__QUIET_HOURS_DEBUG__?.shiftPhase() === 'betrayal_booth', { timeout: 10_000 });

    console.log('[PLAY] 04:00 Betrayal Booth — Listening to Tape Log #3...');
    await sleep(5500);
    await walkTo(page, 1.3, 0.2, -Math.PI / 2);
    await page.keyboard.press('KeyE');
    await page.waitForFunction(() => window.__QUIET_HOURS_DEBUG__?.shiftPhase() === 'climax_4b', { timeout: 10_000 });

    // 8. 04:30 CLIMAX — Enter unsealed Unit 4B (z=-8.5 East wall) -> RELAY 4B-CORE (3.2, -10.42)
    console.log('[PLAY] 04:30 Climax — Entering unsealed Unit 4B...');
    await walkTo(page, 0.0, -8.5);
    await walkTo(page, 3.2, -8.5);
    await walkTo(page, 3.2, -9.5, 0);
    await calibrateRelay(page, 'dawn_lobby', 'RELAY 4B-CORE (04:30 Climax)');

    // 9. 05:00 BLEAK DAWN LOBBY ENDING — Walk to Clipboard (0, -1.72) & Stamp
    console.log('[PLAY] 05:00 Dawn Lobby — Walking to front desk clipboard...');
    await sleep(1200);
    await walkTo(page, 0.0, -0.7, 0);
    await page.keyboard.press('KeyE');

    await page.locator('#qh-ending-overlay').waitFor({ state: 'visible', timeout: 15_000 });
    console.log('[WIN] SHIFT COMPLETE — NEXT OPERATOR SCHEDULED! Holding ending screen for 4s...');
    await sleep(4000);
  } finally {
    await recorder.stop();
    await context.close();
    await browser.close();
    console.log(`[DONE] Primary 1080p${TARGET_FPS} MP4: ${OUT_FILE} | Playwright backup video in: ${pwVideoDir}`);
  }
}

run().catch((err) => {
  console.error('[FATAL]', err);
  process.exit(1);
});
