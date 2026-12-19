export type DocumentId = 'eviction_notice' | 'compliance_binder';

interface DocumentContent {
  kicker: string;
  title: string;
  meta: string;
  body: string[];
  stamp?: string;
}

const DOCUMENTS: Record<DocumentId, DocumentContent> = {
  eviction_notice: {
    kicker: 'MERCER ANNEX // HOUSING AUTHORITY FORM 14-B',
    title: 'FINAL NOTICE TO VACATE — UNIT 4A',
    meta: 'ISSUED: 6 MONTHS PRIOR // STATUS: ENFORCED',
    body: [
      'All personal property remaining in Unit 4A after 00:00 on the 14th will be classified as demolition salvage.',
      'Tenants are reminded that Building 14 structural acoustic testing is ongoing. Do not tamper with corridor relay boxes or stairwell intercoms.',
      'NOTE HANDWRITTEN IN MARGIN: "4B buzzer has been going since Tuesday. Nobody answered when I knocked."',
    ],
  },
  compliance_binder: {
    kicker: 'MUNICIPAL ACOUSTIC COMPLIANCE // BINDER 04-D (RESTRICTED)',
    title: 'PHASE-CANCELING EMITTER CALIBRATION LOG',
    meta: 'SITE: BLOCK 14 FLOOR 4 // CLASSIFICATION: NOISE SUPPRESSION',
    body: [
      '1. PURPOSE: Relays 4A, 4B, 4C, and 4D are NOT structural vibration sensors. Each unit houses a narrow-band phase-canceling white-noise emitter tuned to 180–640 Hz.',
      '2. TARGET ENCLOSURE: Emitters are phased to cancel airborne vocal and percussive acoustics originating from UNIT 4B interior.',
      '3. OPERATOR PROTOCOL: Night-shift telemetry operators are not briefed on source content. If a relay drifts out of phase, breaker interlock trips within 90 seconds to prevent external street bleed.',
      '4. INCIDENT NOTE: Prior 911 relay line from Unit 4B muted at 03:42 six months ago under "False Alarm — Intercom Fault."',
    ],
    stamp: 'COMPLIANCE VERIFIED — DO NOT UNSEAL 4B',
  },
};

/**
 * Diegetic readable document overlay for Apt 4A Eviction Notice and
 * Apt 4D Municipal Compliance Binder.
 */
export class DocumentOverlay {
  private readonly root: HTMLDivElement;
  private readonly kickerEl: HTMLDivElement;
  private readonly titleEl: HTMLHeadingElement;
  private readonly metaEl: HTMLDivElement;
  private readonly bodyEl: HTMLDivElement;
  private readonly stampEl: HTMLDivElement;
  private readonly closeBtn: HTMLButtonElement;
  private openId: DocumentId | null = null;
  private onCloseCb: (() => void) | null = null;

  constructor(container: HTMLElement) {
    this.root = document.createElement('div');
    this.root.id = 'qh-document-overlay';
    this.root.hidden = true;
    this.root.setAttribute('role', 'dialog');
    this.root.style.cssText = [
      'position: fixed',
      'inset: 0',
      'display: none',
      'align-items: center',
      'justify-content: center',
      'background: rgba(5, 7, 10, 0.86)',
      'backdrop-filter: blur(4px)',
      'z-index: 35',
      'padding: 24px',
    ].join(';');

    const sheet = document.createElement('div');
    sheet.style.cssText = [
      'width: min(620px, calc(100vw - 32px))',
      'background: #14171c',
      'border: 1px solid rgba(255, 166, 62, 0.45)',
      'box-shadow: 0 24px 60px rgba(0, 0, 0, 0.85)',
      'padding: 28px 32px',
      'color: #e2e5ea',
      'font-family: ui-monospace, "Cascadia Mono", Consolas, monospace',
    ].join(';');

    this.kickerEl = document.createElement('div');
    this.kickerEl.style.cssText = 'font-size: 11px; letter-spacing: 0.16em; color: #ff9f33; margin-bottom: 6px;';

    this.titleEl = document.createElement('h2');
    this.titleEl.style.cssText = 'margin: 0 0 8px; font-size: 18px; letter-spacing: 0.08em; color: #f6f8fb;';

    this.metaEl = document.createElement('div');
    this.metaEl.style.cssText = 'font-size: 11px; letter-spacing: 0.1em; color: #8c96a4; padding-bottom: 14px; border-bottom: 1px solid rgba(255,255,255,0.12); margin-bottom: 16px;';

    this.bodyEl = document.createElement('div');
    this.bodyEl.style.cssText = 'display: flex; flex-direction: column; gap: 12px; font-size: 13px; line-height: 1.55; color: #d4dae2;';

    this.stampEl = document.createElement('div');
    this.stampEl.style.cssText = 'margin-top: 18px; display: inline-block; padding: 6px 12px; border: 2px solid #ff6b61; color: #ff6b61; font-size: 12px; font-weight: 700; letter-spacing: 0.14em;';

    const footer = document.createElement('div');
    footer.style.cssText = 'margin-top: 22px; display: flex; justify-content: flex-end;';

    this.closeBtn = document.createElement('button');
    this.closeBtn.id = 'qh-document-close';
    this.closeBtn.type = 'button';
    this.closeBtn.textContent = '[ESC / E] CLOSE DOCUMENT';
    this.closeBtn.style.cssText = [
      'padding: 8px 18px',
      'background: rgba(255, 159, 51, 0.14)',
      'border: 1px solid rgba(255, 159, 51, 0.6)',
      'color: #ffd8a6',
      'font-family: inherit',
      'font-size: 12px',
      'letter-spacing: 0.12em',
      'cursor: pointer',
    ].join(';');
    this.closeBtn.addEventListener('click', () => {
      this.close();
    });

    footer.appendChild(this.closeBtn);
    sheet.append(this.kickerEl, this.titleEl, this.metaEl, this.bodyEl, this.stampEl, footer);
    this.root.appendChild(sheet);
    container.appendChild(this.root);
  }

  public isOpen(): boolean {
    return this.openId !== null;
  }

  public getOpenId(): DocumentId | null {
    return this.openId;
  }

  public open(id: DocumentId, onClose?: () => void): void {
    const doc = DOCUMENTS[id];
    this.openId = id;
    this.onCloseCb = onClose ?? null;
    this.kickerEl.textContent = doc.kicker;
    this.titleEl.textContent = doc.title;
    this.metaEl.textContent = doc.meta;
    this.bodyEl.innerHTML = '';
    for (const para of doc.body) {
      const p = document.createElement('div');
      p.textContent = para;
      this.bodyEl.appendChild(p);
    }
    if (doc.stamp) {
      this.stampEl.textContent = doc.stamp;
      this.stampEl.hidden = false;
    } else {
      this.stampEl.hidden = true;
    }
    this.root.hidden = false;
    this.root.style.display = 'flex';
  }

  public close(): void {
    if (!this.openId) return;
    this.openId = null;
    this.root.hidden = true;
    this.root.style.display = 'none';
    const cb = this.onCloseCb;
    this.onCloseCb = null;
    cb?.();
  }

  public dispose(): void {
    this.root.remove();
  }
}
