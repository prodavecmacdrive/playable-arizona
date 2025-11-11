import { ObjectType } from './ObjectsManager';
import cowImg from 'assets/images/cow.png';
import sheepImg from 'assets/images/sheep.png';
import chickenImg from 'assets/images/chicken.png';

export class AnimalMenuManager {
  private container: HTMLDivElement;
  private menuRoot: HTMLDivElement | null = null;
  private selectedType: ObjectType | null = null;
  private btnMap: Map<ObjectType, HTMLButtonElement> = new Map();
  private prices?: Map<ObjectType, number>;
  private affordCheck?: (type: ObjectType) => boolean;
  private onInsufficient?: () => void;
  private onConfirm?: (type: ObjectType) => void;
  private playSfxCb?: (key: string) => void;

  constructor(uiContainer: HTMLDivElement, playSfxCb?: (key: string) => void) {
    this.container = uiContainer;
    this.playSfxCb = playSfxCb;
  }

  public show(
    onSelect: (type: ObjectType) => void,
    onConfirm: (type: ObjectType) => void,
    onCancel: () => void,
    prices: Map<ObjectType, number>,
    affordCheck: (type: ObjectType) => boolean,
    onInsufficient: () => void
  ): void {
    this.hide();
    this.selectedType = null;
    this.btnMap.clear();
    this.prices = prices;
    this.affordCheck = affordCheck;
    this.onInsufficient = onInsufficient;
    this.onConfirm = onConfirm;

    // Create a full-viewport flex container and a centered inner row for buttons.
    const root = document.createElement('div');
    root.style.cssText = `
      position: fixed;
      inset: 0;
      display: flex;
      align-items: center;
      justify-content: center;
      pointer-events: none; /* let inner row receive events only */
      z-index: 1000;
    `;

    const row = document.createElement('div');
    row.style.cssText = `
      display: flex;
      gap: 4vmin;
      align-items: center;
      justify-content: center;
      pointer-events: auto;
      width: min(96vw, 120vmin);
      padding: 2vmin;
      box-sizing: border-box;
      flex-wrap: wrap;
    `;

    const types: { type: ObjectType; img: string }[] = [
      { type: ObjectType.COW, img: cowImg },
      { type: ObjectType.SHEEP, img: sheepImg },
      { type: ObjectType.CHICKEN, img: chickenImg }
    ];

    types.forEach(({ type, img }) => {
      const btn = document.createElement('button');
      btn.title = type;

      // Inner image element for clarity and accessibility
      const imgEl = document.createElement('img');
      imgEl.src = img;
      imgEl.alt = type;
      imgEl.style.cssText = `
        width: 60%;
        height: 60%;
        object-fit: contain;
        pointer-events: none;
        user-select: none;
      `;

      btn.style.cssText = `
        position: relative;
        display: flex;
        flex-direction: column;
        width: clamp(56px, 14vw, 96px);
        height: clamp(56px, 14vw, 96px);
        min-width: 56px;
        min-height: 56px;
        border-radius: 50%;
        border: 2px solid rgba(0,0,0,0.08);
        background: #ffffff; /* solid white background */
        cursor: pointer;
        box-shadow: 0 6px 18px rgba(0,0,0,0.35);
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 0;
      `;

      // Append image and price label
      btn.appendChild(imgEl);
      const price = prices.get(type);
      if (price !== undefined) {
        const priceEl = document.createElement('div');
        priceEl.className = 'animal-price';
        priceEl.textContent = `$${price}`;
        priceEl.style.cssText = `
          font-size: 12px;
          color: #333;
          margin-top: 4px;
          pointer-events: none;
        `;
        btn.appendChild(priceEl);
      }

      btn.onclick = (e) => {
        try { this.playSfxCb?.('click'); } catch (e) {}
        e.stopPropagation();
        // If this type is not currently selected -> select and preview
        if (this.selectedType !== type) {
          // If an afford-check is provided, validate funds on first click and flash if insufficient
          try {
            if (this.affordCheck && !this.affordCheck(type)) {
              // visual flash on the button
              this.flashInsufficient(type);
              // optional external callback (e.g., flash money UI)
              if (this.onInsufficient) this.onInsufficient();
              return;
            }
          } catch (e) {
            console.warn('[AnimalMenuManager] affordCheck threw', e);
          }
          // Reset previous selected button visuals
          if (this.selectedType && this.btnMap.has(this.selectedType)) {
            const prevBtn = this.btnMap.get(this.selectedType)!;
            // restore previous visuals
            prevBtn.style.borderColor = 'rgba(0,0,0,0.08)';
            prevBtn.style.boxShadow = '0 6px 18px rgba(0,0,0,0.35)';
            prevBtn.style.transform = '';
            // restore previous image opacity and remove OK overlay if present
            const prevImg = prevBtn.querySelector('img') as HTMLImageElement | null;
            if (prevImg) prevImg.style.opacity = '1';
            const prevOk = prevBtn.querySelector('.ok-overlay') as HTMLElement | null;
            if (prevOk && prevOk.parentElement) prevOk.parentElement.removeChild(prevOk);
          }

          this.selectedType = type;
          // Visual selected state (no text)
          btn.style.borderColor = '#00ff88';
          btn.style.boxShadow = '0 8px 24px rgba(0,255,136,0.25)';
          btn.style.transform = 'scale(0.98)';
          // Make the icon semi-transparent
          imgEl.style.opacity = '0.5';
          // Add an OK overlay centered over the button
          const ok = document.createElement('div');
          ok.className = 'ok-overlay';
          ok.textContent = 'ОК';
          ok.style.cssText = `
            position: absolute;
            left: 50%;
            top: 50%;
            transform: translate(-50%, -50%);
            pointer-events: none;
            font-weight: 700;
            color: #000;
            font-size: clamp(14px, 3.5vmin, 22px);
            text-shadow: 0 1px 0 rgba(255,255,255,0.6);
          `;
          btn.appendChild(ok);
          onSelect(type);
        } else {
          // Same button pressed again => confirm
          if (this.onConfirm) { this.onConfirm(type); try { this.playSfxCb?.('click'); } catch (e) {} }
          this.hide();
        }
      };

      this.btnMap.set(type, btn);
      row.appendChild(btn);
    });

    // Add cancel button
    const cancelBtn = document.createElement('button');
    cancelBtn.title = 'Cancel';
    cancelBtn.textContent = '✕';
    cancelBtn.style.cssText = `
      position: relative;
      display: flex;
      align-items: center;
      justify-content: center;
      width: clamp(56px, 14vw, 96px);
      height: clamp(56px, 14vw, 96px);
      min-width: 56px;
      min-height: 56px;
      border-radius: 50%;
      border: 2px solid rgba(0,0,0,0.08);
      background: #ffffff;
      cursor: pointer;
      box-shadow: 0 6px 18px rgba(0,0,0,0.35);
      font-size: clamp(20px, 5vmin, 32px);
      color: #666;
      padding: 0;
    `;

    cancelBtn.onclick = (e) => {
      e.stopPropagation();
      onCancel();
      this.hide();
    };

    row.appendChild(cancelBtn);

    this.menuRoot = root;
    root.appendChild(row);
    document.body.appendChild(root);
  }

  public hide(): void {
    if (this.menuRoot && this.menuRoot.parentElement) {
      this.menuRoot.parentElement.removeChild(this.menuRoot);
      this.menuRoot = null;
      this.selectedType = null;
      this.btnMap.clear();
    }
  }

  public dispose(): void {
    this.hide();
  }

  /** Flash the given button to indicate insufficient funds */
  public flashInsufficient(type: ObjectType): void {
    const btn = this.btnMap.get(type);
    if (!btn) return;
    const originalBg = btn.style.background;
    const originalBorder = btn.style.borderColor;
    const flashes = 3;
    for (let i = 0; i < flashes; i++) {
      setTimeout(() => { btn.style.background = '#ffecec'; btn.style.borderColor = '#ff5a5a'; }, i * 300);
      setTimeout(() => { btn.style.background = originalBg; btn.style.borderColor = originalBorder; }, i * 300 + 150);
    }
  }
}