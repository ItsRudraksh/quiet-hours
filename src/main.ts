import * as THREE from 'three/webgpu';
import { MacroDirector } from './ai/MacroDirector';
import { NavGrid } from './ai/NavGrid';
import { StalkerAI } from './ai/StalkerAI';
import { AudioEngine } from './audio/AudioEngine';
import { ProceduralFoley } from './audio/ProceduralFoley';
import { gameEvents } from './core/EventBus';
import { Loop } from './ecs/Loop';
import { DecoyChimeManager } from './gameplay/DecoyChime';
import { Flashlight } from './gameplay/Flashlight';
import { ParabolicScope } from './gameplay/ParabolicScope';
import { PLAYER_RADIUS, PlayerController } from './gameplay/PlayerController';
import { ShiftManager } from './gameplay/ShiftManager';
import { BasementBooth } from './level/BasementBooth';
import { DawnLobby } from './level/DawnLobby';
import { FloorFourCorridor, type RelayId } from './level/FloorFourCorridor';
import { WorldCollision } from './level/WorldCollision';
import { ColdOpen } from './narrative/ColdOpen';
import { EndingSequence } from './narrative/EndingSequence';
import { ShiftProgression, type ShiftPhase } from './narrative/ShiftProgression';
import { MetaStore, type MetaState } from './persistence/MetaStore';
import { SettingsStore, type PlayerSettings } from './persistence/SettingsStore';
import { TelemetryStore, type RunTelemetry } from './persistence/TelemetryStore';
import { AssetLoader } from './render/AssetLoader';
import { QualityManager } from './render/QualityManager';
import { GameRenderer } from './render/Renderer';
import { Captions } from './ui/Captions';
import { DebugHud } from './ui/DebugHud';
import { DocumentOverlay } from './ui/DocumentOverlay';
import { ParabolicHud } from './ui/ParabolicHud';
import { PauseMenu } from './ui/PauseMenu';
import { SafetySplash } from './ui/SafetySplash';

declare global {
  interface Window {
    __QUIET_HOURS_DEBUG__?: {
      activeZone: () => ActiveZone;
      coldOpenPhase: () => string;
      shiftPhase: () => ShiftPhase;
      endingPhase: () => string;
      playerPos: () => { x: number; y: number; z: number };
      menace: () => number;
      stalkerState: () => string;
      stalkerPos: () => { x: number; z: number };
      relaysCalibrated: () => number;
      decoyCharges: () => number;
      documentOpen: () => string | null;
      metaState: () => MetaState;
      scopeActive: () => boolean;
      paused: () => boolean;
      caught: () => boolean;
      getTelemetry: () => RunTelemetry;
      emitSyntheticCrank: () => void;
      jumpToPhase: (phase: ShiftPhase) => void;
      teleportPlayer: (x: number, z: number, yaw?: number) => void;
    };
  }
}

const MOUSE_SENSITIVITY = 0.0021;
const MAX_PITCH = 1.32;
const RELAY_CALIBRATE_DURATION_SEC = 3.5;

type ActiveZone = 'booth' | 'corridor' | 'lobby';

async function bootstrap(): Promise<void> {
  const appRoot = document.getElementById('app');
  if (!appRoot) {
    throw new Error('Missing #app container.');
  }

  const loaderEl = document.getElementById('qh-loader');
  const loaderFillEl = document.getElementById('qh-loader-fill');
  const loaderStatusEl = document.getElementById('qh-loader-status');
  const setLoaderProgress = (pct: number, status: string): void => {
    if (loaderFillEl) loaderFillEl.style.width = `${pct}%`;
    if (loaderStatusEl) loaderStatusEl.textContent = status;
  };
  setLoaderProgress(20, 'INITIALIZING WEBGPU / WEBGL2 RENDERER...');

  const settingsStore = new SettingsStore();
  let currentSettings: PlayerSettings = await settingsStore.load();
  const telemetryStore = new TelemetryStore();
  await telemetryStore.load();
  const metaStore = new MetaStore();
  const currentMeta: MetaState = await metaStore.load();
  metaStore.applyPostEndingEffects();

  const gameRenderer = await GameRenderer.create(appRoot, currentSettings.fov);
  setLoaderProgress(50, 'LOADING PBR TEXTURES, GLB PROPS & FOLEY...');
  const assetLoader = new AssetLoader();
  const loadedAssets = await assetLoader.loadAll();
  setLoaderProgress(85, 'MOUNTING ZONE GEOMETRY & HRTF AUDIO...');
  const qualityManager = new QualityManager(currentSettings.qualityTier);

  const booth = new BasementBooth(loadedAssets);
  const corridor = new FloorFourCorridor(loadedAssets);
  const dawnLobby = new DawnLobby(loadedAssets);
  corridor.group.visible = false;
  dawnLobby.group.visible = false;

  gameRenderer.scene.add(booth.group);
  gameRenderer.scene.add(corridor.group);
  gameRenderer.scene.add(dawnLobby.group);
  // Camera must be in the scene so attached hand-crank flashlight & dust cone render
  gameRenderer.scene.add(gameRenderer.camera);
  qualityManager.setTier(currentSettings.qualityTier, gameRenderer, gameRenderer.scene);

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
  const documentOverlay = new DocumentOverlay(appRoot);
  const shiftProgression = new ShiftProgression(appRoot);
  const audioEngine = new AudioEngine();
  const foley = new ProceduralFoley(audioEngine);
  foley.setFootstepSurface('linoleum');
  const decoyChime = new DecoyChimeManager(audioEngine, foley);
  corridor.group.add(decoyChime.group);
  const coldOpen = new ColdOpen(booth, audioEngine, foley, captions);
  const endingSequence = new EndingSequence(appRoot, dawnLobby, foley, captions, metaStore);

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
  if (loadedAssets.models.stalker_silhouette) {
    stalker.visual.attachModel(loadedAssets.models.stalker_silhouette);
  }
  corridor.group.add(stalker.visual.group);
  corridor.emitters.push(stalker.stalkerEmitter, stalker.mimicEmitter);

  const player = new PlayerController();
  player.setPose(-0.35, 0.85, -0.22, -0.06);
  player.applyCameraTransform(gameRenderer.camera, 0);

  const flashlight = new Flashlight(gameRenderer.camera, loadedAssets);
  const parabolicScope = new ParabolicScope();

  let activeZone: ActiveZone = 'booth';
  let doorUnlocked = false;
  let shiftStarted = false;
  let paused = true;
  let calibratingRelayId: RelayId | null = null;
  let lastRelayNoiseAt = 0;
  let betrayalPlaybackSec = 0;
  let betrayalTapTimer = 0;
  let climaxTapTimer = 0;

  const keys = new Set<string>();
  const tmpDoorPos = new THREE.Vector3();
  const tmpClipPos = new THREE.Vector3();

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

  const enterCorridor = (overridePhase?: ShiftPhase): void => {
    activeZone = 'corridor';
    audioEngine.setReverbZone('corridor');
    foley.setFootstepSurface('concrete');
    catching = false;
    caught = false;
    catchDragSec = 0;
    catchFade.style.opacity = '0';
    stalkerFailOverlay.hidden = true;
    stalkerFailOverlay.style.display = 'none';
    booth.group.visible = false;
    dawnLobby.group.visible = false;
    corridor.group.visible = true;
    gameRenderer.scene.fog = new THREE.FogExp2(0x090b0e, 0.085);

    const nextPhase: ShiftPhase =
      overridePhase ??
      (shiftProgression.getPhase() === 'cold_open' ||
      shiftProgression.getPhase() === 'betrayal_booth'
        ? shiftProgression.getPhase() === 'betrayal_booth'
          ? 'climax_4b'
          : 'hour_00'
        : shiftProgression.getPhase());

    shiftProgression.setPhase(nextPhase);
    shiftProgression.setHudVisible(true);

    player.setPose(corridor.spawnPosition.x, corridor.spawnPosition.z, corridor.spawnYaw, 0);
    player.applyCameraTransform(gameRenderer.camera, 0);
    parabolicHud.setHudVisible(true);
    foley.playDoorCreak();
    gameEvents.emitNoise([corridor.spawnPosition.x, 1.4, corridor.spawnPosition.z], 16, 'door');
    macroDirector.reset();

    if (nextPhase === 'climax_4b') {
      corridor.setUnit4BOpen(true);
      navGrid.rebuild(corridor.collision);
      stalker.setStationaryAt4B(5.7, -8.5, -Math.PI / 2);
      climaxTapTimer = 0.8;
      captions.showCaption('[04:30 — UNIT 4B] Demolition tape torn open. Calibrate RELAY 4B-CORE.', 5.5);
    } else {
      corridor.setUnit4BOpen(false);
      navGrid.rebuild(corridor.collision);
      stalker.spawnOnFloor4();
      captions.showCaption('[FLOOR 4 — STAIRWELL B] Locate drifting RELAY 4B. Hold [RMB] for acoustic scope.', 5.0);
    }

    shiftManager.startCorridorShift(nextPhase);
  };

  const enterBetrayalBooth = (): void => {
    activeZone = 'booth';
    audioEngine.setReverbZone('booth');
    foley.setFootstepSurface('linoleum');
    catching = false;
    caught = false;
    booth.group.visible = true;
    corridor.group.visible = false;
    dawnLobby.group.visible = false;
    gameRenderer.scene.fog = new THREE.FogExp2(0x06080b, 0.06);
    stalker.deactivate();
    shiftManager.stopShift();
    parabolicHud.setHudVisible(false);
    parabolicHud.updateTimer(null);
    shiftProgression.setPhase('betrayal_booth');
    shiftProgression.setHudVisible(true);

    booth.setBetrayalState(true);
    booth.setTapeDeckActive(true);
    booth.setCrtState('alert');
    betrayalPlaybackSec = 0;
    betrayalTapTimer = 0.6;
    doorUnlocked = true;

    player.setPose(1.15, 0.1, Math.PI / 2, -0.05);
    player.applyCameraTransform(gameRenderer.camera, 0);
    foley.playTapeDeckClunk();
    foley.startReelMotorWhirr();
    const betrayalDur = foley.playVoiceClip('vo_tape3_betrayal');
    captions.showCaption(
      '[TAPE LOG #3 — 6 MONTHS AGO] "Unit 4B intercom — false alarm. Muting channel."',
      Math.max(5.5, betrayalDur),
    );
  };

  const enterDawnLobby = (): void => {
    activeZone = 'lobby';
    audioEngine.setReverbZone('lobby');
    foley.setFootstepSurface('tile');
    catching = false;
    caught = false;
    booth.group.visible = false;
    corridor.group.visible = false;
    dawnLobby.group.visible = true;
    gameRenderer.scene.fog = new THREE.FogExp2(0x9aa2a8, 0.035);
    stalker.deactivate();
    shiftManager.stopShift();
    parabolicHud.setHudVisible(false);
    parabolicHud.updateTimer(null);
    shiftProgression.setPhase('dawn_lobby');
    shiftProgression.setHudVisible(true);

    player.setPose(
      dawnLobby.spawnPosition.x,
      dawnLobby.spawnPosition.z,
      dawnLobby.spawnYaw,
      0,
    );
    player.applyCameraTransform(gameRenderer.camera, 0);
    endingSequence.enterLobby();
  };

  const resetToColdOpen = (): void => {
    activeZone = 'booth';
    audioEngine.setReverbZone('booth');
    catching = false;
    caught = false;
    doorUnlocked = false;
    catchFade.style.opacity = '0';
    stalkerFailOverlay.hidden = true;
    stalkerFailOverlay.style.display = 'none';
    booth.group.visible = true;
    corridor.group.visible = false;
    dawnLobby.group.visible = false;
    booth.setBetrayalState(false);
    gameRenderer.scene.fog = new THREE.FogExp2(0x06080b, 0.045);
    stalker.deactivate();
    shiftManager.stopShift();
    decoyChime.resetForShift();
    parabolicHud.setHudVisible(false);
    parabolicHud.updateTimer(null);
    shiftProgression.setPhase('cold_open');
    shiftProgression.setHudVisible(false);
    player.setPose(-0.35, 0.85, -0.22, -0.06);
    player.applyCameraTransform(gameRenderer.camera, 0);
    coldOpen.start();
  };

  const handleRetryAction = (): void => {
    if (shiftProgression.isIronman()) {
      resetToColdOpen();
    } else {
      enterCorridor(shiftProgression.getPhase());
    }
    setPaused(false);
    requestLockSafe();
  };

  stalkerRetryBtn.addEventListener('click', handleRetryAction);

  const shiftManager = new ShiftManager(appRoot, corridor, handleRetryAction);

  const handleSettingsChange = (patch: Partial<PlayerSettings>): void => {
    void settingsStore.save(patch).then((updated) => {
      currentSettings = updated;
      gameRenderer.setFov(updated.fov);
      audioEngine.setMasterVolume(updated.masterVolume);
      audioEngine.setAmbienceVolume(updated.ambienceVolume);
      audioEngine.setSfxVolume(updated.sfxVolume);
      audioEngine.setVoiceVolume(updated.voiceVolume);
      captions.setEnabled(updated.closedCaptions);
      if (patch.qualityTier !== undefined) {
        qualityManager.setTier(updated.qualityTier, gameRenderer, gameRenderer.scene);
      }
      splash.sync(updated);
      pauseMenu.sync(updated);
    });
    if (patch.fov !== undefined) gameRenderer.setFov(patch.fov);
    if (patch.masterVolume !== undefined) audioEngine.setMasterVolume(patch.masterVolume);
    if (patch.ambienceVolume !== undefined) audioEngine.setAmbienceVolume(patch.ambienceVolume);
    if (patch.sfxVolume !== undefined) audioEngine.setSfxVolume(patch.sfxVolume);
    if (patch.voiceVolume !== undefined) audioEngine.setVoiceVolume(patch.voiceVolume);
    if (patch.closedCaptions !== undefined) captions.setEnabled(patch.closedCaptions);
    if (patch.qualityTier !== undefined) {
      qualityManager.setTier(patch.qualityTier, gameRenderer, gameRenderer.scene);
    }
    currentSettings = { ...currentSettings, ...patch };
  };

  const menaceTintEl = document.getElementById('qh-menace-tint');
  const motionVignetteEl = document.getElementById('qh-motion-vignette');
  const touchControlsEl = document.getElementById('qh-touch-controls');

  const setPaused = (nextPaused: boolean): void => {
    paused = nextPaused;
    loop.setPaused(nextPaused);
    const hidePlayHud = nextPaused || !shiftStarted || shiftManager.isFailed() || caught || catching;
    reticle.hidden = hidePlayHud;
    if (touchControlsEl) {
      touchControlsEl.hidden = hidePlayHud;
    }
    if (nextPaused) {
      keys.clear();
      parabolicScope.setActive(false);
      foley.stopRelayHum();
      calibratingRelayId = null;
      if (motionVignetteEl) motionVignetteEl.style.opacity = '0';
      if (menaceTintEl) menaceTintEl.style.opacity = '0';
      if (shiftStarted && !shiftManager.isFailed() && !caught && !catching) {
        foley.playUiClick();
        pauseMenu.show();
      }
    } else {
      pauseMenu.hide();
    }
  };

  const unlockAudioWithSettings = (): void => {
    void audioEngine.unlock(currentSettings.masterVolume, {
      ambience: currentSettings.ambienceVolume,
      sfx: currentSettings.sfxVolume,
      voice: currentSettings.voiceVolume,
    });
  };

  const checkpointHourToPhase = (hour: number): ShiftPhase => {
    if (hour <= 0) return 'hour_00';
    if (hour === 1) return 'hour_01';
    if (hour === 2) return 'hour_02';
    if (hour === 3) return 'hour_03';
    return 'betrayal_return';
  };

  splash = new SafetySplash(appRoot, currentSettings, currentMeta, {
    onSettingsChange: handleSettingsChange,
    onBeginShift: ({ ironman }) => {
      shiftStarted = true;
      shiftProgression.setIronman(ironman);
      shiftManager.setIronman(ironman);
      if (ironman) {
        void metaStore.clearCheckpoint();
      }
      decoyChime.resetForShift();
      splash.hide();
      setPaused(false);
      requestLockSafe();
      unlockAudioWithSettings();
      coldOpen.start();
    },
    onResumeCheckpoint: (checkpointHour) => {
      shiftStarted = true;
      shiftProgression.setIronman(false);
      shiftManager.setIronman(false);
      decoyChime.resetForShift();
      splash.hide();
      setPaused(false);
      requestLockSafe();
      unlockAudioWithSettings();
      enterCorridor(checkpointHourToPhase(checkpointHour));
    },
  });
  setLoaderProgress(100, 'TERMINAL READY.');
  if (loaderEl) loaderEl.hidden = true;

  pauseMenu = new PauseMenu(appRoot, currentSettings, {
    onSettingsChange: handleSettingsChange,
    onResume: () => {
      foley.playUiClick();
      setPaused(false);
      requestLockSafe();
    },
    onExportTelemetry: () => {
      foley.playUiClick();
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
    shiftPhase: () => shiftProgression.getPhase(),
    endingPhase: () => endingSequence.getPhase(),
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
    decoyCharges: () => decoyChime.getCharges(),
    documentOpen: () => documentOverlay.getOpenId(),
    metaState: () => metaStore.getSnapshot(),
    scopeActive: () => parabolicScope.isActive(),
    paused: () => paused,
    caught: () => caught,
    getTelemetry: () => telemetryStore.getSnapshot(),
    emitSyntheticCrank: () => {
      gameEvents.emitNoise([player.position.x, player.position.y, player.position.z], 18, 'crank');
    },
    jumpToPhase: (phase: ShiftPhase) => {
      if (phase === 'betrayal_booth') {
        enterBetrayalBooth();
      } else if (phase === 'dawn_lobby') {
        enterDawnLobby();
      } else {
        enterCorridor(phase);
      }
    },
    teleportPlayer: (x: number, z: number, yaw = 0) => {
      player.setPose(x, z, yaw, 0);
      player.applyCameraTransform(gameRenderer.camera, 0);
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

  const triggerInteractPress = (): void => {
    if (documentOverlay.isOpen()) {
      foley.playPaperRustle();
      documentOverlay.close();
      return;
    }
    if (activeZone === 'booth') {
      if (doorUnlocked) {
        booth.getDoorWorldPosition(tmpDoorPos);
        const dist = Math.hypot(
          player.position.x - tmpDoorPos.x,
          player.position.z - tmpDoorPos.z,
        );
        if (dist <= 2.8) {
          if (shiftProgression.getPhase() === 'betrayal_booth') {
            foley.stopReelMotorWhirr();
            booth.setTapeDeckActive(false);
            enterCorridor('climax_4b');
          } else {
            enterCorridor('hour_00');
          }
        }
      }
    } else if (activeZone === 'corridor') {
      if (shiftProgression.getPhase() === 'betrayal_return' && player.position.z >= 0.8) {
        enterBetrayalBooth();
        return;
      }
      const storyObj = corridor.findNearestStoryObject(player.position, 2.0);
      if (storyObj) {
        if (storyObj.id === 'eviction_notice' || storyObj.id === 'compliance_binder') {
          keys.clear();
          foley.playPaperRustle();
          documentOverlay.open(storyObj.id);
        } else if (storyObj.id === 'tape_log_1') {
          foley.playTapeDeckClunk();
          const voDur = foley.playVoiceClip('vo_tape1');
          captions.showCaption(
            '[TAPE LOG #1 — PRIOR DISPATCHER] "Buzzer 4B won\'t stop ringing. Building\'s supposed to be empty."',
            Math.max(5.0, voDur),
          );
        } else if (storyObj.id === 'tape_log_2') {
          foley.playTapeDeckClunk();
          const voDur = foley.playVoiceClip('vo_tape2');
          captions.showCaption(
            '[TAPE LOG #2] "Why are we tuning relays inside a kid\'s room? These aren\'t structural sensors."',
            Math.max(5.0, voDur),
          );
        }
      }
    } else if (activeZone === 'lobby') {
      if (endingSequence.getPhase() === 'lobby') {
        dawnLobby.getClipboardWorldPosition(tmpClipPos);
        const dist = Math.hypot(
          player.position.x - tmpClipPos.x,
          player.position.z - tmpClipPos.z,
        );
        if (dist <= 2.5) {
          endingSequence.triggerStamp();
        }
      }
    }
  };

  const handleKeyDown = (event: KeyboardEvent): void => {
    if (pauseMenu.isCapturingKeybind()) {
      return;
    }

    const binds = currentSettings.keybinds;

    if (documentOverlay.isOpen()) {
      if (event.code === 'Escape' || event.code === binds.interact || event.code === 'KeyE') {
        foley.playPaperRustle();
        documentOverlay.close();
      }
      return;
    }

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

    if (event.code === binds.flashlight && !event.repeat) {
      flashlight.toggle(foley);
    }

    if (event.code === binds.decoy && !event.repeat && activeZone === 'corridor') {
      decoyChime.toss(gameRenderer.camera, corridor.emitters);
    }

    if (activeZone === 'booth' && shiftProgression.getPhase() === 'cold_open') {
      coldOpen.handleKeyDown(event.code);
    }

    if (event.code === binds.interact && !event.repeat) {
      triggerInteractPress();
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

  let mouseScopeHeld = false;
  let touchScopeActive = false;
  let touchCrouchActive = false;
  let touchInteractHeld = false;
  let touchBreathHeld = false;
  let touchMoveX = 0;
  let touchMoveY = 0;

  const handleMouseDown = (event: MouseEvent): void => {
    if (!shiftStarted || paused || shiftManager.isFailed()) return;
    if (event.button === 2) {
      mouseScopeHeld = true;
      parabolicScope.setActive(true);
    }
  };

  const handleMouseUp = (event: MouseEvent): void => {
    if (event.button === 2) {
      mouseScopeHeld = false;
      parabolicScope.setActive(touchScopeActive);
    }
  };

  // Virtual touch controls setup (visible only on coarse-pointer devices during play)
  const touchMovePad = document.getElementById('qh-touch-move');
  const touchMoveNub = document.getElementById('qh-touch-move-nub');
  const touchLookZone = document.getElementById('qh-touch-look');
  const touchInteractBtn = document.getElementById('qh-touch-interact');
  const touchFlashlightBtn = document.getElementById('qh-touch-flashlight');
  const touchScopeBtn = document.getElementById('qh-touch-scope');
  const touchCrouchBtn = document.getElementById('qh-touch-crouch');
  const touchDecoyBtn = document.getElementById('qh-touch-decoy');
  const touchBreathBtn = document.getElementById('qh-touch-breath');
  const touchPauseBtn = document.getElementById('qh-touch-pause');

  let moveTouchId: number | null = null;
  let lookTouchId: number | null = null;
  let lookLastX = 0;
  let lookLastY = 0;

  const updateTouchPad = (touch: Touch): void => {
    if (!touchMovePad || !touchMoveNub) return;
    const rect = touchMovePad.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const maxR = rect.width * 0.38;
    const dx = touch.clientX - cx;
    const dy = touch.clientY - cy;
    const dist = Math.hypot(dx, dy);
    const clamped = Math.min(maxR, dist);
    const angle = Math.atan2(dy, dx);
    const nx = dist > 4 ? (Math.cos(angle) * clamped) / maxR : 0;
    const ny = dist > 4 ? (Math.sin(angle) * clamped) / maxR : 0;
    touchMoveX = nx;
    touchMoveY = -ny;
    touchMoveNub.style.transform = `translate(${nx * maxR}px, ${ny * maxR}px)`;
  };

  touchMovePad?.addEventListener('touchstart', (e) => {
    if (moveTouchId !== null) return;
    const t = e.changedTouches[0];
    if (!t) return;
    moveTouchId = t.identifier;
    updateTouchPad(t);
    e.preventDefault();
  }, { passive: false });

  touchMovePad?.addEventListener('touchmove', (e) => {
    for (let i = 0; i < e.changedTouches.length; i += 1) {
      const t = e.changedTouches[i];
      if (t && t.identifier === moveTouchId) {
        updateTouchPad(t);
        e.preventDefault();
      }
    }
  }, { passive: false });

  const resetTouchPad = (e: TouchEvent): void => {
    for (let i = 0; i < e.changedTouches.length; i += 1) {
      if (e.changedTouches[i]?.identifier === moveTouchId) {
        moveTouchId = null;
        touchMoveX = 0;
        touchMoveY = 0;
        if (touchMoveNub) touchMoveNub.style.transform = 'translate(0px, 0px)';
      }
    }
  };
  touchMovePad?.addEventListener('touchend', resetTouchPad);
  touchMovePad?.addEventListener('touchcancel', resetTouchPad);

  touchLookZone?.addEventListener('touchstart', (e) => {
    if (lookTouchId !== null) return;
    const t = e.changedTouches[0];
    if (!t) return;
    lookTouchId = t.identifier;
    lookLastX = t.clientX;
    lookLastY = t.clientY;
    e.preventDefault();
  }, { passive: false });

  touchLookZone?.addEventListener('touchmove', (e) => {
    if (!shiftStarted || paused || shiftManager.isFailed()) return;
    for (let i = 0; i < e.changedTouches.length; i += 1) {
      const t = e.changedTouches[i];
      if (t && t.identifier === lookTouchId) {
        const dx = t.clientX - lookLastX;
        const dy = t.clientY - lookLastY;
        lookLastX = t.clientX;
        lookLastY = t.clientY;
        player.yaw -= dx * 0.0042;
        player.pitch = Math.max(-MAX_PITCH, Math.min(MAX_PITCH, player.pitch - dy * 0.0036));
        e.preventDefault();
      }
    }
  }, { passive: false });

  const resetTouchLook = (e: TouchEvent): void => {
    for (let i = 0; i < e.changedTouches.length; i += 1) {
      if (e.changedTouches[i]?.identifier === lookTouchId) {
        lookTouchId = null;
      }
    }
  };
  touchLookZone?.addEventListener('touchend', resetTouchLook);
  touchLookZone?.addEventListener('touchcancel', resetTouchLook);

  touchInteractBtn?.addEventListener('pointerdown', () => {
    touchInteractHeld = true;
    triggerInteractPress();
  });
  touchInteractBtn?.addEventListener('pointerup', () => {
    touchInteractHeld = false;
  });
  touchInteractBtn?.addEventListener('pointercancel', () => {
    touchInteractHeld = false;
  });

  touchFlashlightBtn?.addEventListener('click', () => {
    if (shiftStarted && !paused && !shiftManager.isFailed()) {
      flashlight.toggle(foley);
    }
  });

  touchScopeBtn?.addEventListener('click', () => {
    touchScopeActive = !touchScopeActive;
    touchScopeBtn.dataset.active = String(touchScopeActive);
    parabolicScope.setActive(touchScopeActive || mouseScopeHeld);
  });

  touchCrouchBtn?.addEventListener('click', () => {
    touchCrouchActive = !touchCrouchActive;
    touchCrouchBtn.dataset.active = String(touchCrouchActive);
  });

  touchDecoyBtn?.addEventListener('click', () => {
    if (
      shiftStarted &&
      !paused &&
      !shiftManager.isFailed() &&
      !caught &&
      !catching &&
      activeZone === 'corridor'
    ) {
      decoyChime.toss(gameRenderer.camera, corridor.emitters);
    }
  });

  const releaseTouchBreath = (): void => {
    touchBreathHeld = false;
    if (touchBreathBtn) touchBreathBtn.dataset.active = 'false';
  };
  touchBreathBtn?.addEventListener('pointerdown', () => {
    touchBreathHeld = true;
    touchBreathBtn.dataset.active = 'true';
  });
  touchBreathBtn?.addEventListener('pointerup', releaseTouchBreath);
  touchBreathBtn?.addEventListener('pointercancel', releaseTouchBreath);
  touchBreathBtn?.addEventListener('pointerleave', releaseTouchBreath);

  touchPauseBtn?.addEventListener('click', () => {
    if (shiftStarted && !paused && !shiftManager.isFailed()) {
      setPaused(true);
    }
  });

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

  let prevGpStart = false;
  let prevGpA = false;
  let prevGpX = false;
  let prevGpRb = false;
  let prevYaw = player.yaw;
  let prevPitch = player.pitch;

  const applyDeadzone = (v: number, dz = 0.15): number => {
    if (Math.abs(v) < dz) return 0;
    return (v - Math.sign(v) * dz) / (1 - dz);
  };

  loop = new Loop(gameRenderer.renderer, (dt, elapsed, isPaused) => {
    // Poll Gamepad API (even when paused so Start button can resume)
    const pads = navigator.getGamepads?.();
    const gp = pads ? Array.from(pads).find((p): p is Gamepad => Boolean(p && p.connected)) : undefined;
    let gpMoveX = 0;
    let gpMoveY = 0;
    let gpInteractHeld = false;
    let gpCrouchHeld = false;
    let gpScopeHeld = false;
    let gpHoldBreathHeld = false;

    if (gp) {
      const startPressed = Boolean(gp.buttons[9]?.pressed);
      if (startPressed && !prevGpStart && shiftStarted && !shiftManager.isFailed()) {
        setPaused(!paused);
      }
      prevGpStart = startPressed;

      if (!isPaused && shiftStarted && !shiftManager.isFailed() && !caught && !catching) {
        gpMoveX = applyDeadzone(gp.axes[0] ?? 0);
        gpMoveY = -applyDeadzone(gp.axes[1] ?? 0);
        const lookX = applyDeadzone(gp.axes[2] ?? 0);
        const lookY = applyDeadzone(gp.axes[3] ?? 0);
        if (lookX !== 0 || lookY !== 0) {
          player.yaw -= lookX * 2.4 * dt;
          player.pitch = Math.max(-MAX_PITCH, Math.min(MAX_PITCH, player.pitch - lookY * 1.9 * dt));
        }

        const aPressed = Boolean(gp.buttons[0]?.pressed);
        if (aPressed && !prevGpA) {
          triggerInteractPress();
        }
        prevGpA = aPressed;
        gpInteractHeld = aPressed;

        gpCrouchHeld = Boolean(gp.buttons[1]?.pressed);

        const xPressed = Boolean(gp.buttons[2]?.pressed);
        if (xPressed && !prevGpX) {
          flashlight.toggle(foley);
        }
        prevGpX = xPressed;

        gpScopeHeld = Boolean(gp.buttons[4]?.pressed || gp.buttons[6]?.pressed);

        const rbPressed = Boolean(gp.buttons[5]?.pressed || gp.buttons[7]?.pressed);
        if (rbPressed && !prevGpRb && activeZone === 'corridor') {
          decoyChime.toss(gameRenderer.camera, corridor.emitters);
        }
        prevGpRb = rbPressed;

        gpHoldBreathHeld = Boolean(gp.buttons[10]?.pressed || gp.buttons[3]?.pressed);
      }
    } else {
      prevGpStart = false;
      prevGpA = false;
      prevGpX = false;
      prevGpRb = false;
    }

    const activelyPlaying =
      shiftStarted && !isPaused && !shiftManager.isFailed() && !caught && !catching;

    if (activelyPlaying) {
      parabolicScope.setActive(mouseScopeHeld || gpScopeHeld || touchScopeActive);
    }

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
        if (touchControlsEl) touchControlsEl.hidden = true;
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
      const collision =
        activeZone === 'booth'
          ? boothCollision
          : activeZone === 'lobby'
            ? dawnLobby.collision
            : corridor.collision;

      const effectiveKeys =
        (gpHoldBreathHeld || touchBreathHeld) && !keys.has('Space')
          ? new Set(keys).add('Space')
          : keys;

      player.update(dt, effectiveKeys, collision, gameRenderer.camera, foley, {
        headBob: currentSettings.headBob,
        speedScale,
        keybinds: currentSettings.keybinds,
        analogMoveX: Math.max(-1, Math.min(1, gpMoveX + touchMoveX)),
        analogMoveY: Math.max(-1, Math.min(1, gpMoveY + touchMoveY)),
        analogCrouch: gpCrouchHeld || touchCrouchActive,
      });

      const turning = Math.abs(player.yaw - prevYaw) + Math.abs(player.pitch - prevPitch) > 0.002;
      prevYaw = player.yaw;
      prevPitch = player.pitch;
      if (motionVignetteEl) {
        const showVignette = currentSettings.motionVignette && (player.isMoving() || turning);
        motionVignetteEl.style.opacity = showVignette ? '1' : '0';
      }

      const cranking = keys.has('KeyR');
      flashlight.update(dt, cranking, scopeActive, gameRenderer.camera, player.position, foley);

      if (activeZone === 'booth') {
        if (shiftProgression.getPhase() === 'betrayal_booth') {
          betrayalPlaybackSec += dt;
          betrayalTapTimer -= dt;
          if (betrayalTapTimer <= 0 && betrayalPlaybackSec < 5.0) {
            betrayalTapTimer = 0.85;
            foley.playDoorTap();
          }
          booth.getDoorWorldPosition(tmpDoorPos);
          const dist = Math.hypot(
            player.position.x - tmpDoorPos.x,
            player.position.z - tmpDoorPos.z,
          );
          if (dist <= 2.8) {
            captions.setPrompt('[E] RETURN TO FLOOR 4 — UNIT 4B (04:30)');
          } else {
            captions.setPrompt(null);
          }
        } else {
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
        }
      } else if (activeZone === 'lobby') {
        if (endingSequence.getPhase() === 'lobby') {
          dawnLobby.getClipboardWorldPosition(tmpClipPos);
          const dist = Math.hypot(
            player.position.x - tmpClipPos.x,
            player.position.z - tmpClipPos.z,
          );
          if (dist <= 2.5) {
            captions.setPrompt('[E] STAMP DEMOLITION CLEARANCE FORM');
          } else {
            captions.setPrompt(null);
          }
        } else {
          captions.setPrompt(null);
        }
        endingSequence.update(dt, isPaused);
      } else {
        decoyChime.update(dt, corridor.collision);

        // 04:30 Climax: Stalker stands behind Unit 4B jammed door tapping weak rhythm
        if (shiftProgression.getPhase() === 'climax_4b') {
          climaxTapTimer -= dt;
          if (climaxTapTimer <= 0) {
            climaxTapTimer = 1.45;
            foley.playDoorTap();
          }
        }

        // Corridor interactive Acoustic Relay calibration (Hold [E] 3.5s)
        const nearestRelay = corridor.findNearestDriftingRelay(player.position, 2.2);
        const nearestStory = corridor.findNearestStoryObject(player.position, 2.0);
        const holdingE =
          keys.has(currentSettings.keybinds.interact) || gpInteractHeld || touchInteractHeld;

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

            const nextPhase = shiftProgression.advanceAfterRelay(nearestRelay.id);
            const cpHour = shiftProgression.getConfig().checkpointHour;
            if (!shiftProgression.isIronman() && cpHour !== null) {
              void metaStore.saveCheckpoint(cpHour);
            }

            if (nextPhase === 'dawn_lobby') {
              enterDawnLobby();
            } else if (nextPhase === 'betrayal_return') {
              captions.showCaption('[04:00] All corridor relays aligned. Return to Basement Booth.', 5.0);
            } else {
              captions.showCaption(`[${nearestRelay.id}] PHASE ALIGNED — BREAKER RESET`, 4.0);
            }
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
          if (shiftProgression.getPhase() === 'betrayal_return' && player.position.z >= 0.8) {
            captions.setPrompt('[E] RETURN TO BASEMENT BOOTH');
          } else if (nearestRelay && nearestStory) {
            const dRelay = Math.hypot(
              player.position.x - nearestRelay.position.x,
              player.position.z - nearestRelay.position.z,
            );
            const dStory = Math.hypot(
              player.position.x - nearestStory.position.x,
              player.position.z - nearestStory.position.z,
            );
            captions.setPrompt(
              dStory <= dRelay
                ? nearestStory.prompt
                : `HOLD [E] CALIBRATE ${nearestRelay.id} (3.5s)`,
            );
          } else if (nearestRelay) {
            captions.setPrompt(`HOLD [E] CALIBRATE ${nearestRelay.id} (3.5s)`);
          } else if (nearestStory) {
            captions.setPrompt(nearestStory.prompt);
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
          decoyChime.getCharges(),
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
        if (menaceTintEl) {
          const tintAlpha = menace > 0.6 ? Math.min(1, (menace - 0.6) / 0.4) : 0;
          menaceTintEl.style.opacity = tintAlpha.toFixed(2);
        }
      }
    } else {
      parabolicHud.renderScope(false, [], elapsed);
      parabolicHud.updateCalibration(null, 0);
      if (motionVignetteEl) motionVignetteEl.style.opacity = '0';
      if (menaceTintEl) menaceTintEl.style.opacity = '0';
    }

    audioEngine.syncListener(gameRenderer.camera);
    if (activeZone === 'booth') {
      if (shiftProgression.getPhase() === 'betrayal_booth') {
        captions.update(dt);
      } else {
        coldOpen.update(dt, isPaused);
      }
      booth.update(elapsed);
    } else if (activeZone === 'lobby') {
      captions.update(dt);
      dawnLobby.update(dt);
    } else {
      captions.update(dt);
      shiftManager.update(dt, isPaused);
      corridor.update(elapsed, dt);
    }

    if (!isPaused) {
      qualityManager.updateDrs(dt, gameRenderer);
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

  if ('serviceWorker' in navigator) {
    const base = import.meta.env.BASE_URL || './';
    const swUrl = `${base.endsWith('/') ? base : `${base}/`}sw.js`;
    void navigator.serviceWorker.register(swUrl).catch(() => {
      // Service worker registration is optional in headless or restricted contexts
    });
  }
}

void bootstrap().catch((err: unknown) => {
  console.error('QUIET HOURS bootstrap failed:', err);
  const loaderEl = document.getElementById('qh-loader');
  if (loaderEl) loaderEl.hidden = true;
  const fatalEl = document.getElementById('qh-fatal-error');
  const detailEl = document.getElementById('qh-fatal-detail');
  const reloadBtn = document.getElementById('qh-reload-btn');
  if (detailEl) {
    detailEl.textContent = err instanceof Error ? err.message : String(err);
  }
  if (reloadBtn) {
    reloadBtn.addEventListener('click', () => window.location.reload());
  }
  if (fatalEl) {
    fatalEl.hidden = false;
  }
});
