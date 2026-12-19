import * as THREE from 'three/webgpu';

export type LoopTickCallback = (dt: number, elapsed: number, paused: boolean) => void;

export class Loop {
  private readonly renderer: THREE.WebGPURenderer;
  private readonly timer: THREE.Timer;
  private readonly onTick: LoopTickCallback;

  private running = false;
  private paused = false;
  private elapsed = 0;

  private fpsSampleAccum = 0;
  private fpsSampleFrames = 0;
  private currentFps = 60;
  private currentFrameMs = 16.67;

  constructor(renderer: THREE.WebGPURenderer, onTick: LoopTickCallback) {
    this.renderer = renderer;
    this.onTick = onTick;
    this.timer = new THREE.Timer();
    this.timer.connect(document);
  }

  public start(): void {
    if (this.running) return;
    this.running = true;
    this.renderer.setAnimationLoop(this.tick);
  }

  public stop(): void {
    if (!this.running) return;
    this.running = false;
    this.renderer.setAnimationLoop(null);
  }

  public setPaused(paused: boolean): void {
    this.paused = paused;
  }

  public isPaused(): boolean {
    return this.paused;
  }

  public getFps(): number {
    return this.currentFps;
  }

  public getFrameTimeMs(): number {
    return this.currentFrameMs;
  }

  public getElapsed(): number {
    return this.elapsed;
  }

  public dispose(): void {
    this.stop();
    this.timer.dispose();
  }

  private readonly tick = (): void => {
    this.timer.update();
    const rawDt = this.timer.getDelta();
    const clampedDt = Math.min(Math.max(rawDt, 0), 0.05);

    if (!this.paused) {
      this.elapsed += clampedDt;
    }

    if (rawDt > 0) {
      this.fpsSampleAccum += rawDt;
      this.fpsSampleFrames += 1;
      if (this.fpsSampleAccum >= 0.25) {
        this.currentFps = this.fpsSampleFrames / this.fpsSampleAccum;
        this.currentFrameMs = (this.fpsSampleAccum / this.fpsSampleFrames) * 1000;
        this.fpsSampleAccum = 0;
        this.fpsSampleFrames = 0;
      }
    }

    this.onTick(clampedDt, this.elapsed, this.paused);
  };
}
