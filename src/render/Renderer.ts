import * as THREE from 'three/webgpu';

export type ActiveBackend = 'WebGPU' | 'WebGL2';

export interface RenderStats {
  backend: ActiveBackend;
  drawCalls: number;
  triangles: number;
}

export class GameRenderer {
  public readonly renderer: THREE.WebGPURenderer;
  public readonly scene: THREE.Scene;
  public readonly camera: THREE.PerspectiveCamera;
  public backend: ActiveBackend = 'WebGL2';

  private readonly container: HTMLElement;
  private resolutionScale = 1.0;
  private readonly cachedStats: RenderStats = {
    backend: 'WebGL2',
    drawCalls: 0,
    triangles: 0,
  };

  private constructor(
    container: HTMLElement,
    renderer: THREE.WebGPURenderer,
    scene: THREE.Scene,
    camera: THREE.PerspectiveCamera,
  ) {
    this.container = container;
    this.renderer = renderer;
    this.scene = scene;
    this.camera = camera;
  }

  public static async create(container: HTMLElement, initialFov = 75): Promise<GameRenderer> {
    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;

    const renderer = new THREE.WebGPURenderer({
      antialias: true,
      powerPreference: 'high-performance',
    });

    await renderer.init();

    const instance = new GameRenderer(
      container,
      renderer,
      new THREE.Scene(),
      new THREE.PerspectiveCamera(initialFov, width / Math.max(1, height), 0.08, 40),
    );

    const backendObj = renderer.backend as { isWebGPUBackend?: boolean } | undefined;
    instance.backend = backendObj?.isWebGPUBackend ? 'WebGPU' : 'WebGL2';
    instance.cachedStats.backend = instance.backend;

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.setSize(width, height);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;

    // WebGPU canvas is transparent by default — explicitly set background color.
    instance.scene.background = new THREE.Color(0x090b0f);
    instance.scene.fog = new THREE.FogExp2(0x0b0e13, 0.14);

    // Camera uses YXZ order for natural FPS yaw/pitch rotation.
    instance.camera.rotation.order = 'YXZ';

    renderer.domElement.className = 'qh-canvas';
    container.appendChild(renderer.domElement);

    window.addEventListener('resize', instance.handleResize);
    return instance;
  }

  public setFov(fov: number): void {
    const clamped = Math.min(95, Math.max(65, fov));
    if (this.camera.fov !== clamped) {
      this.camera.fov = clamped;
      this.camera.updateProjectionMatrix();
    }
  }

  public setResolutionScale(scale: number): void {
    this.resolutionScale = Math.min(1.0, Math.max(0.5, scale));
    const baseDpr = Math.min(window.devicePixelRatio || 1, 1.5);
    this.renderer.setPixelRatio(baseDpr * this.resolutionScale);
    const width = this.container.clientWidth || window.innerWidth;
    const height = this.container.clientHeight || window.innerHeight;
    this.renderer.setSize(width, height);
  }

  public setShadowsEnabled(enabled: boolean): void {
    this.renderer.shadowMap.enabled = enabled;
  }

  public render(): void {
    this.renderer.render(this.scene, this.camera);
  }

  public getStats(): RenderStats {
    const renderInfo = this.renderer.info.render as {
      calls?: number;
      drawCalls?: number;
      triangles?: number;
    };
    this.cachedStats.backend = this.backend;
    this.cachedStats.drawCalls = renderInfo.drawCalls ?? renderInfo.calls ?? 0;
    this.cachedStats.triangles = renderInfo.triangles ?? 0;
    return this.cachedStats;
  }

  private readonly handleResize = (): void => {
    const width = this.container.clientWidth || window.innerWidth;
    const height = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = width / Math.max(1, height);
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
  };

  public dispose(): void {
    window.removeEventListener('resize', this.handleResize);
    this.renderer.setAnimationLoop(null);
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
