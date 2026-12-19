export interface DebugMetrics {
  backend: 'WebGPU' | 'WebGL2';
  fps: number;
  frameTimeMs: number;
  drawCalls: number;
  triangles: number;
  menace?: number;
  stalkerState?: string;
}

export class DebugHud {
  private readonly root: HTMLDivElement;
  private readonly backendEl: HTMLSpanElement;
  private readonly fpsEl: HTMLSpanElement;
  private readonly frameMsEl: HTMLSpanElement;
  private readonly callsEl: HTMLSpanElement;
  private readonly trisEl: HTMLSpanElement;
  private readonly menaceEl: HTMLSpanElement;
  private readonly stalkerEl: HTMLSpanElement;

  private visible = false;
  private lastUpdateTime = 0;

  constructor(container: HTMLElement) {
    this.root = document.createElement('div');
    this.root.className = 'qh-debug-hud';
    this.root.setAttribute('aria-live', 'off');
    this.root.hidden = true;

    this.root.innerHTML = `
      <div class="qh-debug-title">TELEMETRY DEBUG [F3]</div>
      <div class="qh-debug-row"><span>BACKEND</span><span data-field="backend">--</span></div>
      <div class="qh-debug-row"><span>FPS</span><span data-field="fps">--</span></div>
      <div class="qh-debug-row"><span>FRAME</span><span data-field="frameMs">--</span></div>
      <div class="qh-debug-row"><span>DRAW CALLS</span><span data-field="calls">--</span></div>
      <div class="qh-debug-row"><span>TRIANGLES</span><span data-field="tris">--</span></div>
      <div class="qh-debug-row"><span>MENACE</span><span data-field="menace">0.00</span></div>
      <div class="qh-debug-row"><span>STALKER</span><span data-field="stalker">INACTIVE</span></div>
    `;

    this.backendEl = this.root.querySelector('[data-field="backend"]') as HTMLSpanElement;
    this.fpsEl = this.root.querySelector('[data-field="fps"]') as HTMLSpanElement;
    this.frameMsEl = this.root.querySelector('[data-field="frameMs"]') as HTMLSpanElement;
    this.callsEl = this.root.querySelector('[data-field="calls"]') as HTMLSpanElement;
    this.trisEl = this.root.querySelector('[data-field="tris"]') as HTMLSpanElement;
    this.menaceEl = this.root.querySelector('[data-field="menace"]') as HTMLSpanElement;
    this.stalkerEl = this.root.querySelector('[data-field="stalker"]') as HTMLSpanElement;

    container.appendChild(this.root);
    window.addEventListener('keydown', this.handleKeyDown);
  }

  private readonly handleKeyDown = (event: KeyboardEvent): void => {
    if (event.code === 'F3') {
      event.preventDefault();
      this.toggle();
    }
  };

  public toggle(): void {
    this.visible = !this.visible;
    this.root.hidden = !this.visible;
  }

  public isVisible(): boolean {
    return this.visible;
  }

  public update(metrics: DebugMetrics, force = false): void {
    if (!this.visible) return;
    const now = performance.now();
    if (!force && now - this.lastUpdateTime < 120) return;
    this.lastUpdateTime = now;

    this.backendEl.textContent = metrics.backend;
    this.fpsEl.textContent = `${Math.round(metrics.fps)}`;
    this.frameMsEl.textContent = `${metrics.frameTimeMs.toFixed(1)} ms`;
    this.callsEl.textContent = `${metrics.drawCalls}`;
    this.trisEl.textContent = metrics.triangles.toLocaleString();
    this.menaceEl.textContent = (metrics.menace ?? 0).toFixed(2);
    this.stalkerEl.textContent = metrics.stalkerState ?? 'INACTIVE';

    this.fpsEl.dataset.state = metrics.fps >= 55 ? 'ok' : metrics.fps >= 30 ? 'warn' : 'bad';
    this.callsEl.dataset.state = metrics.drawCalls <= 40 ? 'ok' : metrics.drawCalls <= 120 ? 'warn' : 'bad';
    const menaceVal = metrics.menace ?? 0;
    this.menaceEl.dataset.state = menaceVal >= 0.8 ? 'bad' : menaceVal >= 0.45 ? 'warn' : 'ok';
  }

  public dispose(): void {
    window.removeEventListener('keydown', this.handleKeyDown);
    this.root.remove();
  }
}
