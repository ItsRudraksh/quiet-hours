import * as THREE from 'three/webgpu';
import { MacroDirector } from './ai/MacroDirector';
import { NavGrid } from './ai/NavGrid';
import { StalkerAI } from './ai/StalkerAI';
import { AudioEngine } from './audio/AudioEngine';
import { ProceduralFoley } from './audio/ProceduralFoley';
import { gameEvents } from './core/EventBus';
import { Loop } from './ecs/Loop';
import { Flashlight } from './gameplay/Flashlight';
import { ParabolicScope } from './gameplay/ParabolicScope';
import { PLAYER_RADIUS, PlayerController } from './gameplay/PlayerController';
import { ShiftManager } from './gameplay/ShiftManager';
import { BasementBooth } from './level/BasementBooth';
import { FloorFourCorridor } from './level/FloorFourCorridor';
import { WorldCollision } from './level/WorldCollision';
import { ColdOpen } from './narrative/ColdOpen';
import { SettingsStore, type PlayerSettings } from './persistence/SettingsStore';
import { TelemetryStore, type RunTelemetry } from './persistence/TelemetryStore';
import { GameRenderer } from './render/Renderer';
import { Captions } from './ui/Captions';
import { DebugHud } from './ui/DebugHud';
import { ParabolicHud } from './ui/ParabolicHud';
import { PauseMenu } from './ui/PauseMenu';
import { SafetySplash } from './ui/SafetySplash';

declare global {
  interface Window {
    __QUIET_HOURS_DEBUG__?: {
      activeZone: () => ActiveZone;
      coldOpenPhase: () => string;
      playerPos: () => { x: number; y: number; z: number };
      menace: () => number;
      stalkerState: () => string;
      stalkerPos: () => { x: number; z: number };
      relaysCalibrated: () => number;
      scopeActive: () => boolean;
      paused: () => boolean;
      caught: () => boolean;
      getTelemetry: () => RunTelemetry;
      emitSyntheticCrank: () => void;
    };
  }
}

const MOUSE_SENSITIVITY = 0.0021;
const MAX_PITCH = 1.32;
const RELAY_CALIBRATE_DURATION_SEC = 3.5;

type ActiveZone = 'booth' | 'corridor';

async function bootstrap(): Promise<void> {
  const appRoot = document.getElementById('app');
  if (!appRoot) {
    throw new Error('Missing #app container.');
  }

  const settingsStore = new SettingsStore();
  let currentSettings: PlayerSettings = await settingsStore.load();
  const telemetryStore = new TelemetryStore();
  await telemetryStore.load();

  const gameRenderer = await GameRenderer.create(appRoot, currentSettings.fov);
  const booth = new BasementBooth();
  const corridor = new FloorFourCorridor();
  corridor.group.visible = false;

  gameRenderer.scene.add(booth.group);
  gameRenderer.scene.add(corridor.group);
  // Camera must be in the scene so attached hand-crank flashlight & dust cone render
  gameRenderer.scene.add(gameRenderer.camera);

  // Build booth collision volume from room bounds + desk AABBs
  const boothCollision = new WorldCollision();
  const hw = booth.width / 2;
  const hd = booth.depth / 2;
  boothCollision.addBox(-hw - 0.5, -hw, -hd - 0.5, hd + 0.5, 'booth_west');
  boothCollision.addBox(hw, hw + 0.5, -hd - 0.5, hd + 0.5, 'booth_east');
  boothCollision.addBox(-hw - 0.5, hw + 0.5, -hd - 0.5, -hd, 'booth_north');
  boothCollision.addBox(-hw - 0.5, hw + 0.5, hd, hd + 0.5, 'booth_south');
  boothCollision.addList(booth.getColliders());

  // Subtle center reticle (shown only during active play)
  const reticle = document.createElement('div');
  reticle.className = 'qh-reticle';
  reticle.hidden = true;
  appRoot.appendChild(reticle);

  const debugHud = new DebugHud(appRoot);
  const captions = new Captions(appRoot, currentSettings.closedCaptions);
  const parabolicHud = new ParabolicHud(appRoot);
  const audioEngine = new AudioEngine();
  const foley = new ProceduralFoley(audioEngine);
  const coldOpen = new ColdOpen(booth, audioEngine, foley, captions);

  const navGrid = new NavGrid(corridor.collision, {
    x: corridor.spawnPosition.x,
    z: corridor.spawnPosition.z,
  });
  const macroDirector = new MacroDirector();

  let catching = false;
  let caught = false;
  let catchDragSec = 0;
  let runElapsedSec = 0;
  let fpsSampleAccum = 0;

  // Stalker catch overlay (camera drag into darkness + clinical termination screen)
  const catchFade = document.createElement('div');
  catchFade.style.cssText = [
    'position: fixed',
    'inset: 0',
    'background: #000',
    'opacity: 0',
    'pointer-events: none',
    'z-index: 38',
    'transition: opacity 0.12s linear',
  ].join(';');
  appRoot.appendChild(catchFade);

  const stalkerFailOverlay = document.createElement('div');
  stalkerFailOverlay.hidden = true;
  stalkerFailOverlay.style.cssText = [
    'position: fixed',
    'inset: 0',
    'display: none',
    'flex-direction: column',
    'align-items: center',
    'justify-content: center',
    'gap: 18px',
    'background: rgba(8, 6, 8, 0.94)',
    'color: #e4d8d8',
    'font-family: ui-monospace, "Cascadia Mono", Consolas, monospace',
    'z-index: 41',
    'padding: 24px',
    'text-align: center',
  ].join(';');

  const stalkerFailTitle = document.createElement('div');
  stalkerFailTitle.textContent = 'SHIFT TERMINATED — SIGNAL LOST IN CORRIDOR 4';
  stalkerFailTitle.style.cssText = 'font-size: 20px; font-weight: 700; letter-spacing: 0.14em; color: #ff6b61;';

  const stalkerFailSub = document.createElement('div');
  stalkerFailSub.textContent = 'BLOCK 14 // ACOUSTIC TELEMETRY SEVERED — NO RESPONSE FROM HANDSET';
  stalkerFailSub.style.cssText = 'font-size: 13px; letter-spacing: 0.08em; color: rgba(228, 216, 216, 0.78);';

  const stalkerRetryBtn = document.createElement('button');
  stalkerRetryBtn.type = 'button';
  stalkerRetryBtn.textContent = '[RETRY]';
  stalkerRetryBtn.style.cssText = [
    'margin-top: 8px',
    'padding: 10px 26px',
    'background: rgba(72, 14, 14, 0.85)',
    'border: 1px solid #ff6b61',
    'color: #fff',
    'font-family: inherit',
    'font-size: 14px',
    'letter-spacing: 0.14em',
    'cursor: pointer',
  ].join(';');
  stalkerFailOverlay.append(stalkerFailTitle, stalkerFailSub, stalkerRetryBtn);
  appRoot.appendChild(stalkerFailOverlay);

  const stalker = new StalkerAI(navGrid, audioEngine, foley, captions, () => {
    if (catching || caught) return;
    catching = true;
    catchDragSec = 0;
    keys.clear();
    parabolicScope.setActive(false);
    foley.stopRelayHum();
    // Sudden wrong-silence cut + deep 45 Hz sub-bass impact (no cheap scream)
    audioEngine.updateMenaceAudio(0, 0, true);
    foley.playSubBassImpact();
    telemetryStore.recordDeath(player.position.x, player.position.z, 'stalker');
  });
  corridor.group.add(stalker.visual.group);
  corridor.emitters.push(stalker.stalkerEmitter, stalker.mimicEmitter);

  const player = new PlayerController();
  player.setPose(-0.35, 0.85, -0.22, -0.06);
  player.applyCameraTransform(gameRenderer.camera, 0);

  const flashlight = new Flashlight(gameRenderer.camera);
  const parabolicScope = new ParabolicScope();

  let activeZone: ActiveZone = 'booth';
  let doorUnlocked = false;
  let shiftStarted = false;
  let paused = true;
  let calibratingRelayId: 'RELAY 4A' | 'RELAY 4B' | null = null;
  let lastRelayNoiseAt = 0;

  const keys = new Set<string>();
  const tmpDoorPos = new THREE.Vector3();

  const requestLockSafe = (): void => {
    const canvas = gameRenderer.renderer.domElement;
    if (document.pointerLockElement === canvas) return;
    try {
      const maybePromise = canvas.requestPointerLock() as unknown as Promise<void> | undefined;
      if (maybePromise && typeof maybePromise.catch === 'function') {
        maybePromise.catch(() => {
          // Graceful no-op when browser or headless environment blocks pointer lock
        });
      }
    } catch {
      // Ignore pointer lock rejection
    }
  };

  let splash!: SafetySplash;
  let pauseMenu!: PauseMenu;
  let loop!: Loop;

  const enterCorridor = (): void => {
    activeZone = 'corridor';
    catching = false;
    caught = false;
    catchDragSec = 0;
    catchFade.style.opacity = '0';
    stalkerFailOverlay.hidden = true;
    stalkerFailOverlay.style.display = 'none';
    booth.group.visible = false;
    corridor.group.visible = true;
    gameRenderer.scene.fog = new THREE.FogExp2(0x090b0e, 0.085);
    player.setPose(corridor.spawnPosition.x, corridor.spawnPosition.z, corridor.spawnYaw, 0);
    player.applyCameraTransform(gameRenderer.camera, 0);
    parabolicHud.setHudVisible(true);
    foley.playDoorCreak();
    gameEvents.emitNoise([corridor.spawnPosition.x, 1.4, corridor.spawnPosition.z], 16, 'door');
    captions.showCaption('[FLOOR 4 — STAIRWELL B] Locate drifting RELAY 4B. Hold [RMB] for acoustic scope.', 5.0);
    macroDirector.reset();
    stalker.spawnOnFloor4();
    shiftManager.startCorridorShift();
  };

  stalkerRetryBtn.addEventListener('click', () => {
    enterCorridor();
    setPaused(false);
    requestLockSafe();
  });

  const shiftManager = new ShiftManager(appRoot, corridor, () => {
    // Instant [RETRY] inside Floor 4 corridor
    enterCorridor();
    setPaused(false);
    requestLockSafe();
  });

  const handleSettingsChange = (patch: Partial<PlayerSettings>): void => {
    void settingsStore.save(patch).then((updated) => {
      currentSettings = updated;
      gameRenderer.setFov(updated.fov);
      audioEngine.setMasterVolume(updated.masterVolume);
      captions.setEnabled(updated.closedCaptions);
      splash.sync(updated);
      pauseMenu.sync(updated);
    });
    if (patch.fov !== undefined) gameRenderer.setFov(patch.fov);
    if (patch.masterVolume !== undefined) audioEngine.setMasterVolume(patch.masterVolume);
    if (patch.closedCaptions !== undefined) captions.setEnabled(patch.closedCaptions);
    currentSettings = { ...currentSettings, ...patch };
  };

  const setPaused = (nextPaused: boolean): void => {
    paused = nextPaused;
    loop.setPaused(nextPaused);
    reticle.hidden = nextPaused || !shiftStarted || shiftManager.isFailed() || caught || catching;
    if (nextPaused) {
      keys.clear();
      parabolicScope.setActive(false);
      foley.stopRelayHum();
      calibratingRelayId = null;
      if (shiftStarted && !shiftManager.isFailed() && !caught && !catching) {
        pauseMenu.show();
      }
    } else {
      pauseMenu.hide();
    }
  };

  splash = new SafetySplash(appRoot, currentSettings, {
    onSettingsChange: handleSettingsChange,
    onBeginShift: () => {
      shiftStarted = true;
      splash.hide();
      setPaused(false);
      requestLockSafe();
      void audioEngine.unlock(currentSettings.masterVolume);
      coldOpen.start();
    },
  });

  pauseMenu = new PauseMenu(appRoot, currentSettings, {
    onSettingsChange: handleSettingsChange,
    onResume: () => {
      setPaused(false);
      requestLockSafe();
    },
    onExportTelemetry: () => {
      const json = telemetryStore.exportJson();
      const blob = new Blob([json], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'quiet-hours-telemetry.json';
      link.click();
      URL.revokeObjectURL(url);
    },
  });

  window.__QUIET_HOURS_DEBUG__ = {
    activeZone: () => activeZone,
    coldOpenPhase: () => coldOpen.getPhase(),
    playerPos: () => ({
      x: Number(player.position.x.toFixed(2)),
      y: Number(player.position.y.toFixed(2)),
      z: Number(player.position.z.toFixed(2)),
    }),
    menace: () => Number(macroDirector.getMenace().toFixed(3)),
    stalkerState: () => (stalker.isActive() ? stalker.getState() : 'INACTIVE'),
    stalkerPos: () => ({
      x: Number(stalker.position.x.toFixed(2)),
      z: Number(stalker.position.z.toFixed(2)),
    }),
    relaysCalibrated: () => telemetryStore.getSnapshot().relays_calibrated,
    scopeActive: () => parabolicScope.isActive(),
    paused: () => paused,
    caught: () => caught,
    getTelemetry: () => telemetryStore.getSnapshot(),
    emitSyntheticCrank: () => {
      gameEvents.emitNoise([player.position.x, player.position.y, player.position.z], 18, 'crank');
    },
  };

  window.addEventListener('pagehide', () => {
    telemetryStore.markFirstQuit(runElapsedSec);
  });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden' && shiftStarted) {
      telemetryStore.markFirstQuit(runElapsedSec);
    }
  });

  const handleKeyDown = (event: KeyboardEvent): void => {
    if (event.code === 'Escape' && shiftStarted && !shiftManager.isFailed()) {
      if (paused) {
        setPaused(false);
        requestLockSafe();
      } else {
        setPaused(true);
        if (document.pointerLockElement === gameRenderer.renderer.domElement) {
          document.exitPointerLock();
        }
      }
      return;
    }

    if (paused || !shiftStarted || shiftManager.isFailed()) return;

    keys.add(event.code);

    if (event.code === 'KeyF' && !event.repeat) {
      flashlight.toggle(foley);
    }

    if (activeZone === 'booth') {
      coldOpen.handleKeyDown(event.code);
      if (event.code === 'KeyE' && doorUnlocked) {
        booth.getDoorWorldPosition(tmpDoorPos);
        const dist = Math.hypot(
          player.position.x - tmpDoorPos.x,
          player.position.z - tmpDoorPos.z,
        );
        if (dist <= 2.8) {
          enterCorridor();
        }
      }
    }
  };

  const handleKeyUp = (event: KeyboardEvent): void => {
    keys.delete(event.code);
  };

  const handleMouseMove = (event: MouseEvent): void => {
    if (!shiftStarted || paused || shiftManager.isFailed()) return;
    if (document.pointerLockElement !== gameRenderer.renderer.domElement) return;

    player.yaw -= event.movementX * MOUSE_SENSITIVITY;
    player.pitch -= event.movementY * MOUSE_SENSITIVITY;
    player.pitch = Math.max(-MAX_PITCH, Math.min(MAX_PITCH, player.pitch));
  };

  const handleMouseDown = (event: MouseEvent): void => {
    if (!shiftStarted || paused || shiftManager.isFailed()) return;
    if (event.button === 2) {
      parabolicScope.setActive(true);
    }
  };

  const handleMouseUp = (event: MouseEvent): void => {
    if (event.button === 2) {
      parabolicScope.setActive(false);
    }
  };

  const handleContextMenu = (event: MouseEvent): void => {
    event.preventDefault();
  };

  const handlePointerLockChange = (): void => {
    const isLocked = document.pointerLockElement === gameRenderer.renderer.domElement;
    if (!isLocked && shiftStarted && !paused && !shiftManager.isFailed()) {
      setPaused(true);
    }
  };

  const handleCanvasClick = (): void => {
    if (
      shiftStarted &&
      !paused &&
      !shiftManager.isFailed() &&
      document.pointerLockElement !== gameRenderer.renderer.domElement
    ) {
      requestLockSafe();
    }
  };

  window.addEventListener('keydown', handleKeyDown);
  window.addEventListener('keyup', handleKeyUp);
  window.addEventListener('mousemove', handleMouseMove);
  window.addEventListener('mousedown', handleMouseDown);
  window.addEventListener('mouseup', handleMouseUp);
  window.addEventListener('contextmenu', handleContextMenu);
  document.addEventListener('pointerlockchange', handlePointerLockChange);
  gameRenderer.renderer.domElement.addEventListener('click', handleCanvasClick);

  loop = new Loop(gameRenderer.renderer, (dt, elapsed, isPaused) => {
    const activelyPlaying =
      shiftStarted && !isPaused && !shiftManager.isFailed() && !caught && !catching;

    if (catching) {
      catchDragSec += dt;
      const t = Math.min(1, catchDragSec / 0.75);
      // Camera drag into darkness
      gameRenderer.camera.position.y = player.position.y - t * 0.75;
      gameRenderer.camera.rotation.x = player.pitch - t * 0.55;
      gameRenderer.camera.rotation.z = t * 0.28;
      catchFade.style.opacity = t.toFixed(2);
      if (t >= 1) {
        catching = false;
        caught = true;
        reticle.hidden = true;
        stalkerFailOverlay.hidden = false;
        stalkerFailOverlay.style.display = 'flex';
        if (document.pointerLockElement) {
          document.exitPointerLock();
        }
      }
    }

    if (activelyPlaying) {
      runElapsedSec += dt;
      fpsSampleAccum += dt;
      if (fpsSampleAccum >= 0.5) {
        fpsSampleAccum = 0;
        telemetryStore.recordFpsSample(loop.getFps());
      }

      const scopeActive = parabolicScope.isActive();
      const speedScale = scopeActive ? 0.4 : 1.0;
      const collision = activeZone === 'booth' ? boothCollision : corridor.collision;

      player.update(dt, keys, collision, gameRenderer.camera, foley, {
        headBob: currentSettings.headBob,
        speedScale,
      });

      const cranking = keys.has('KeyR');
      flashlight.update(dt, cranking, scopeActive, gameRenderer.camera, player.position, foley);

      if (activeZone === 'booth') {
        const phase = coldOpen.getPhase();
        if (!doorUnlocked && (phase === 'doorknob_threat' || phase === 'complete')) {
          doorUnlocked = true;
        }
        if (doorUnlocked) {
          booth.getDoorWorldPosition(tmpDoorPos);
          const dist = Math.hypot(
            player.position.x - tmpDoorPos.x,
            player.position.z - tmpDoorPos.z,
          );
          if (dist <= 2.8) {
            captions.setPrompt('[E] OPEN STAIRWELL DOOR — FLOOR 4');
          } else {
            captions.setPrompt(null);
          }
        }
      } else {
        // Corridor interactive Acoustic Relay calibration (Hold [E] 3.5s)
        const nearestRelay = corridor.findNearestDriftingRelay(player.position, 2.2);
        const holdingE = keys.has('KeyE');

        if (nearestRelay && holdingE) {
          if (calibratingRelayId !== nearestRelay.id) {
            calibratingRelayId = nearestRelay.id;
            corridor.setRelayState(nearestRelay.id, 'calibrating');
            foley.startRelayHum();
          }
          nearestRelay.calibrationProgress = Math.min(
            1,
            nearestRelay.calibrationProgress + dt / RELAY_CALIBRATE_DURATION_SEC,
          );
          const now = performance.now();
          if (now - lastRelayNoiseAt >= 500) {
            lastRelayNoiseAt = now;
            gameEvents.emitNoise(
              [nearestRelay.position.x, nearestRelay.position.y, nearestRelay.position.z],
              14,
              'relay',
              now,
            );
          }
          captions.setPrompt(null);
          parabolicHud.updateCalibration(nearestRelay.id, nearestRelay.calibrationProgress);

          if (nearestRelay.calibrationProgress >= 1) {
            foley.stopRelayHum();
            calibratingRelayId = null;
            corridor.setRelayState(nearestRelay.id, 'nominal');
            shiftManager.onRelayCalibrated(nearestRelay.id);
            telemetryStore.recordRelayCalibrated();
            parabolicHud.updateCalibration(null, 0);
            captions.showCaption(`[${nearestRelay.id}] PHASE ALIGNED — BREAKER RESET`, 4.0);
          }
        } else {
          if (calibratingRelayId) {
            const prev = corridor.getRelayById(calibratingRelayId);
            if (prev && prev.state === 'calibrating') {
              corridor.setRelayState(prev.id, 'drifting');
            }
            calibratingRelayId = null;
            foley.stopRelayHum();
          }
          parabolicHud.updateCalibration(null, 0);
          if (nearestRelay) {
            captions.setPrompt(`HOLD [E] CALIBRATE ${nearestRelay.id} (3.5s)`);
          } else {
            captions.setPrompt(null);
          }
        }

        const spikes = parabolicScope.sample(player.position, player.yaw, corridor.emitters);
        parabolicHud.renderScope(scopeActive, spikes, elapsed);
        parabolicHud.updateStatus(
          flashlight.getBattery(),
          flashlight.isEnabled() && !scopeActive,
          player.getCrouching(),
          player.getBreathRemaining(),
        );
        parabolicHud.updateTimer(shiftManager.getCountdown());

        // MacroDirector + Sensor-Constrained Stalker AI
        const driftingRelays = corridor.relays.filter(
          (r) => r.state === 'drifting' || r.state === 'calibrating',
        ).length;
        const playerHidingInDark =
          player.getCrouching() &&
          !(flashlight.isEnabled() && !scopeActive) &&
          navGrid.isInDarkAlcove(player.position.x, player.position.z);

        const hint = macroDirector.update({
          dt,
          playerPos: { x: player.position.x, z: player.position.z },
          stalkerPos: { x: stalker.position.x, z: stalker.position.z },
          stalkerSeesPlayer: stalker.isSeesPlayer(),
          stalkerHunting: stalker.getState() === 'HUNT',
          stalkerInvestigating: stalker.getState() === 'INVESTIGATE_SOUND',
          flashlightOn: flashlight.isEnabled() && !scopeActive,
          cranking,
          driftingRelays,
          playerHidingInDark,
        });

        stalker.update({
          dt,
          elapsed,
          playerPos: player.position,
          playerCrouching: player.getCrouching(),
          flashlightOn: flashlight.isEnabled() && !scopeActive,
          hint,
          collision: corridor.collision,
        });

        const menace = macroDirector.getMenace();
        telemetryStore.recordMenace(menace);
        audioEngine.updateMenaceAudio(menace, dt, false);
      }
    } else {
      parabolicHud.renderScope(false, [], elapsed);
      parabolicHud.updateCalibration(null, 0);
    }

    audioEngine.syncListener(gameRenderer.camera);
    if (activeZone === 'booth') {
      coldOpen.update(dt, isPaused);
      booth.update(elapsed);
    } else {
      captions.update(dt);
      shiftManager.update(dt, isPaused);
      corridor.update(elapsed);
    }

    gameRenderer.render();

    const stats = gameRenderer.getStats();
    debugHud.update({
      backend: stats.backend,
      fps: loop.getFps(),
      frameTimeMs: loop.getFrameTimeMs(),
      drawCalls: stats.drawCalls,
      triangles: stats.triangles,
      menace: activeZone === 'corridor' ? macroDirector.getMenace() : 0,
      stalkerState: stalker.isActive() ? stalker.getState() : 'INACTIVE',
    });

    // Keep PLAYER_RADIUS referenced for clean sanity
    void PLAYER_RADIUS;
  });

  loop.setPaused(true);
  loop.start();
}

void bootstrap().catch((err: unknown) => {
  console.error('QUIET HOURS bootstrap failed:', err);
});
