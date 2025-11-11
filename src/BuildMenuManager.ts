import { ObjectType } from './ObjectsManager';
import strawberryImg from 'assets/images/strawberry.png';
import grapeImg from 'assets/images/grape.png';
import tomatoImg from 'assets/images/tomato.png';
import cornImg from 'assets/images/corn.png';
import plusBtnImg from 'assets/images/plus-button.png';
import fenceImg from 'assets/images/fence.png';
import airplaneImg from 'assets/images/airplane.png';
import handOfFateImg from 'assets/images/hand_of_fate.png';

export type BuildSelectCallback = (type: ObjectType) => void;
export type BuildConfirmCallback = (type: ObjectType) => void;

export class BuildMenuManager {
  private container: HTMLDivElement;
  private menuRoot: HTMLDivElement | null = null;
  private selectedType: ObjectType | null = null;
  private btnMap: Map<ObjectType, HTMLButtonElement> = new Map();
  private prices?: Map<ObjectType, number>;
  private affordCheck?: (type: ObjectType) => boolean;
  private onInsufficient?: () => void;
  private fingerElement: HTMLImageElement | null = null;
  private fingerAnimTime: number = 0;
  private showFinger: boolean = false;
  private currentHintIndex: number = 0;
  private hintCycle: ObjectType[] = [ObjectType.STRAWBERRY, ObjectType.GRAPE, ObjectType.TOMATO, ObjectType.CORN, ObjectType.FENCE, ObjectType.AIRPLANE];
  private uiScale: number = 1;
  private tutorialSeen: boolean = false; // Once set, do not show finger hints for menu again
  private playSfxCb?: (key: string) => void;
  private okHintTimer: number | null = null;

  constructor(uiContainer: HTMLDivElement, playSfxCb?: (key: string) => void) {
    this.container = uiContainer;
    this.playSfxCb = playSfxCb;
  }

  /**
   * Create animated finger DOM element pointing at menu buttons
   */
  private createFingerElement(): void {
    this.fingerElement = document.createElement('img');
    this.fingerElement.src = handOfFateImg;
    this.fingerElement.style.cssText = `
      position: fixed;
      width: 70px;
      height: 70px;
      pointer-events: none;
      z-index: 1001;
      opacity: 0;
      transition: left 0.25s ease, top 0.25s ease, transform 0.18s ease, opacity 0.25s ease;
      transform-origin: center;
      object-fit: contain;
    `;
    document.body.appendChild(this.fingerElement);
  }

  /**
   * Show the build menu. onSelect is called when user selects a type (preview).
   * onConfirm is called when the user confirms the currently selected type (OK press).
   */
  public show(
    placeholderPositionScreen: { x: number; y: number } | null,
    onSelect: BuildSelectCallback,
    onConfirm: BuildConfirmCallback,
    prices?: Map<ObjectType, number>,
    affordCheck?: (type: ObjectType) => boolean,
    onInsufficient?: () => void
  ): void {
    this.hide();
    this.selectedType = null;
    this.btnMap.clear();
    this.prices = prices;
    this.affordCheck = affordCheck;
    this.onInsufficient = onInsufficient;

    // Create a full-viewport flex container and a centered inner row for buttons.
    // Using a fixed container avoids absolute positioning and lets us scale children
    // relative to the viewport via vmin/vmax/vh/vw units.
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
      { type: ObjectType.STRAWBERRY, img: strawberryImg },
      { type: ObjectType.GRAPE, img: grapeImg },
      { type: ObjectType.TOMATO, img: tomatoImg },
      { type: ObjectType.CORN, img: cornImg },
      // Use fence.png for fence instead of plus-button
      { type: ObjectType.FENCE, img: fenceImg }
      , { type: ObjectType.AIRPLANE, img: airplaneImg }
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

      // Note: labels are intentionally hidden (icons-only UI)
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
      const price = prices ? prices.get(type) : undefined;
      if (price !== undefined) {
        const priceEl = document.createElement('div');
        priceEl.className = 'build-price';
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
            console.warn('[BuildMenuManager] affordCheck threw', e);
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
          // Schedule showing the finger pointing at OK after 2 seconds (only for tutorial)
          if (!this.tutorialSeen) {
            try { if (this.okHintTimer) clearTimeout(this.okHintTimer); } catch (e) {}
            this.okHintTimer = window.setTimeout(() => {
              try {
                if (this.selectedType === type && !this.tutorialSeen) {
                  this.startFingerHints();
                }
              } catch (e) {}
            }, 2000);
          }
          onSelect(type);
          } else {
          // Same button pressed again => confirm
          onConfirm(type);
            try { this.playSfxCb?.('click'); } catch (e) {}
        }
      };

      this.btnMap.set(type, btn);
      row.appendChild(btn);
    });

    this.menuRoot = root;
    // Append the full-viewport menu root to body so viewport-relative sizing works as expected
    root.appendChild(row);
    document.body.appendChild(root);

  // Start finger hints after menu is shown (only first time)
  setTimeout(() => { if (!this.tutorialSeen) this.startFingerHints(); }, 3000); // Small delay to let menu settle (3s)
  }

  public hide(): void {
    if (this.menuRoot && this.menuRoot.parentElement) {
      this.menuRoot.parentElement.removeChild(this.menuRoot);
      this.menuRoot = null;
      this.selectedType = null;
      this.btnMap.clear();
    }
    // Hide finger hint when menu is hidden
    this.hideFingerHint();
    // Clear any scheduled OK hint timer
    if (this.okHintTimer) { try { clearTimeout(this.okHintTimer); } catch (e) {} this.okHintTimer = null; }
  }

  public dispose(): void {
    this.hide();
    // Remove finger element
    if (this.fingerElement && this.fingerElement.parentElement) {
      this.fingerElement.parentElement.removeChild(this.fingerElement);
      this.fingerElement = null;
    }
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

  /**
   * Update finger hint animation
   */
  public updateFingerHint(delta: number): void {
    if (!this.showFinger || !this.fingerElement) return;

    this.fingerAnimTime += delta;

    // If a button is selected, point to the OK overlay instead of cycling
    if (this.selectedType && this.btnMap.has(this.selectedType)) {
      const selectedButton = this.btnMap.get(this.selectedType)!;
      const okOverlay = selectedButton.querySelector('.ok-overlay') as HTMLElement;
      
      if (okOverlay) {
        // Position finger above the OK overlay
        const rect = okOverlay.getBoundingClientRect();
        const centerX = rect.left + rect.width / 2;
        const centerY = rect.top - 80; // 80px above OK overlay

        // Apply UI scale to finger size and position
        const scaledSize = 70 * this.uiScale;
        const scaledOffsetX = scaledSize / 2;
        const scaledOffsetY = scaledSize / 2;

        this.fingerElement.style.left = `${centerX - scaledOffsetX}px`;
        this.fingerElement.style.top = `${centerY - scaledOffsetY}px`;
        this.fingerElement.style.width = `${scaledSize}px`;
        this.fingerElement.style.height = `${scaledSize}px`;

        // Smoother tap animation: slower and more subtle
        const tapCycle = (this.fingerAnimTime * 1.5) % 1.0; // Slower tap cycle
        const tapOffset = Math.sin(tapCycle * Math.PI * 2) * 3 * this.uiScale; // Smaller tap movement
        const scale = 1 + Math.sin(tapCycle * Math.PI * 2) * 0.05; // More subtle scale animation

        this.fingerElement.style.transform = `translateY(${tapOffset}px) scale(${scale})`;
        this.fingerElement.style.opacity = '1';
        return;
      }
    }

    // Cycle through hint buttons with pause between items
    const cycleTime = 3.0 + 1.2; // 3 seconds show + 1.2 seconds pause
    const cycleProgress = (this.fingerAnimTime % cycleTime) / cycleTime;
    
    // If we're in the pause period (last 1.2 seconds of cycle), don't show finger
    const pauseThreshold = 1.2 / cycleTime; // 1.2 seconds pause at end of cycle
    if (cycleProgress > (1 - pauseThreshold)) {
      this.fingerElement.style.opacity = '0';
      return;
    }
    
    const buttonIndex = Math.floor(cycleProgress * this.hintCycle.length);
    const currentType = this.hintCycle[buttonIndex];
    const targetButton = this.btnMap.get(currentType);

    if (targetButton) {
      // Position finger above the button, accounting for UI scale
      const rect = targetButton.getBoundingClientRect();
      const centerX = rect.left + rect.width / 2;
      const centerY = rect.top - 80; // 80px above button

      // Apply UI scale to finger size and position
      const scaledSize = 70 * this.uiScale;
      const scaledOffsetX = scaledSize / 2;
      const scaledOffsetY = scaledSize / 2;

      this.fingerElement.style.left = `${centerX - scaledOffsetX}px`;
      this.fingerElement.style.top = `${centerY - scaledOffsetY}px`;
      this.fingerElement.style.width = `${scaledSize}px`;
      this.fingerElement.style.height = `${scaledSize}px`;

      // Smoother tap animation: slower and more subtle
      const tapCycle = (this.fingerAnimTime * 1.5) % 1.0; // Slower tap cycle
      const tapOffset = Math.sin(tapCycle * Math.PI * 2) * 3 * this.uiScale; // Smaller tap movement
      const scale = 1 + Math.sin(tapCycle * Math.PI * 2) * 0.05; // More subtle scale animation

      this.fingerElement.style.transform = `translateY(${tapOffset}px) scale(${scale})`;
      this.fingerElement.style.opacity = '1';
    }
  }

  /**
   * Start showing finger hints cycling through menu buttons
   */
  public startFingerHints(): void {
    // If we've already shown tutorial hints, don't show the menu finger again
    if (this.tutorialSeen) {
      this.showFinger = false;
      return;
    }
    if (!this.fingerElement) {
      this.createFingerElement();
    }
    // Mark that the tutorial was shown so it won't appear again
    this.tutorialSeen = true;
    this.showFinger = true;
    this.fingerAnimTime = 0;
    this.currentHintIndex = 0;
  }

  /**
   * Hide finger hint
   */
  public hideFingerHint(): void {
    this.showFinger = false;
    if (this.fingerElement) {
      this.fingerElement.style.opacity = '0';
    }
  }

  /**
   * Set UI scale for proper finger positioning
   */
  public setUIScale(scale: number): void {
    this.uiScale = scale;
  }
}
