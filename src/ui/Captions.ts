export class Captions {
  private readonly root: HTMLDivElement;
  private readonly promptEl: HTMLDivElement;
  private readonly captionEl: HTMLDivElement;
  private enabled = true;
  private remainingSec = 0;
  private currentText = '';

  constructor(container: HTMLElement, initialEnabled: boolean) {
    this.enabled = initialEnabled;

    this.root = document.createElement('div');
    this.root.style.cssText = [
      'position: fixed',
      'left: 50%',
      'bottom: 68px',
      'transform: translateX(-50%)',
      'display: flex',
      'flex-direction: column',
      'align-items: center',
      'gap: 10px',
      'width: min(760px, calc(100vw - 32px))',
      'pointer-events: none',
      'z-index: 15',
    ].join(';');

    this.promptEl = document.createElement('div');
    this.promptEl.hidden = true;
    this.promptEl.style.cssText = [
      'padding: 8px 16px',
      'background: rgba(8, 10, 14, 0.88)',
      'border: 1px solid rgba(255, 159, 51, 0.55)',
      'color: #ffd8a6',
      'font-family: ui-monospace, "Cascadia Mono", Consolas, monospace',
      'font-size: 13px',
      'letter-spacing: 0.12em',
      'text-align: center',
      'box-shadow: 0 8px 24px rgba(0, 0, 0, 0.65)',
    ].join(';');

    this.captionEl = document.createElement('div');
    this.captionEl.setAttribute('aria-live', 'polite');
    this.captionEl.hidden = true;
    this.captionEl.style.cssText = [
      'padding: 10px 18px',
      'background: rgba(6, 8, 11, 0.94)',
      'border-left: 3px solid #ff9f33',
      'border-right: 1px solid rgba(255, 255, 255, 0.14)',
      'border-top: 1px solid rgba(255, 255, 255, 0.14)',
      'border-bottom: 1px solid rgba(255, 255, 255, 0.14)',
      'color: #f4f7fa',
      'font-family: ui-monospace, "Cascadia Mono", Consolas, monospace',
      'font-size: 14px',
      'line-height: 1.45',
      'letter-spacing: 0.04em',
      'text-align: center',
      'text-shadow: 0 1px 2px #000',
      'box-shadow: 0 10px 28px rgba(0, 0, 0, 0.78)',
    ].join(';');

    this.root.appendChild(this.promptEl);
    this.root.appendChild(this.captionEl);
    container.appendChild(this.root);
  }

  public setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (!enabled) {
      this.captionEl.hidden = true;
    } else if (this.remainingSec > 0 && this.currentText.length > 0) {
      this.captionEl.hidden = false;
    }
  }

  public setPrompt(text: string | null): void {
    if (!text) {
      this.promptEl.hidden = true;
      this.promptEl.textContent = '';
      return;
    }
    this.promptEl.textContent = text;
    this.promptEl.hidden = false;
  }

  public showCaption(text: string, durationSec = 4.5): void {
    this.currentText = text;
    this.remainingSec = durationSec;
    this.captionEl.textContent = text;
    this.captionEl.hidden = !this.enabled;
  }

  public clearCaption(): void {
    this.currentText = '';
    this.remainingSec = 0;
    this.captionEl.textContent = '';
    this.captionEl.hidden = true;
  }

  public update(dt: number): void {
    if (this.remainingSec <= 0) return;
    this.remainingSec -= dt;
    if (this.remainingSec <= 0) {
      this.clearCaption();
    }
  }

  public dispose(): void {
    this.root.remove();
  }
}
