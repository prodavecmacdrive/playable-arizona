import * as THREE from 'three';
import handOfFateImg from 'assets/images/hand_of_fate.png';
import { ObjectsManager, ObjectType } from './ObjectsManager';

/**
 * Build zone configuration
 */
export interface BuildZone {
  building: string | null; // "object" means occupied by map object, null means available
  rotation: 'standard' | 'opposite'; // standard = 0°, opposite = 180°
  placeholder?: THREE.Group; // Reference to the placeholder mesh
  isSelected: boolean; // Track if zone was clicked/selected
}

/**
 * Manages the grid of build zones where objects can be placed
 */
export class BuildZoneManager {
  private scene: THREE.Scene;
  private objectsManager: ObjectsManager;
  private gridMatrix: BuildZone[][];
  private groundLevel: number;
  private placeholders: THREE.Group[] = []; // References to existing placeholders
  private firstAvailableZone: { row: number; col: number } | null = null;
  private pulseTime: number = 0;
  private isAnimatingAppearance: boolean = false;
  private appearanceProgress: number = 0;
  private readonly appearanceDuration: number = 0.8; // seconds
  private inactivityTimer: number = 0;
  private readonly inactivityDelay: number = 3.5; // 1500ms
  private fingerSprite: THREE.Sprite | null = null;
  private fingerAnimTime: number = 0;
  private showFinger: boolean = false;
  private isPlaceholderSelected: boolean = false; // Track if placeholder was clicked
  private selectedOpacityAnims: Map<THREE.Group, { progress: number; duration: number; startOpacity: number; targetOpacity: number }> = new Map();
  private selectorAnims: Map<THREE.Group, { elapsed: number; duration: number; startDelay: number; startScale: number; targetScale: number }> = new Map();
  
  constructor(scene: THREE.Scene, objectsManager: ObjectsManager, groundLevel: number) {
    this.scene = scene;
    this.objectsManager = objectsManager;
    this.groundLevel = groundLevel;
    
    // Initialize build zone matrix based on user's specification
    // 2 rows × 4 columns matching existing placeholder count
    this.gridMatrix = [
      [
        { building: 'object', rotation: 'standard', isSelected: false },
        { building: null, rotation: 'standard', isSelected: false },
        { building: null, rotation: 'standard', isSelected: false },
        { building: 'object', rotation: 'standard', isSelected: false }
      ],
      [
        { building: null, rotation: 'opposite', isSelected: false },
        { building: null, rotation: 'opposite', isSelected: false },
        { building: 'object', rotation: 'opposite', isSelected: false },
        { building: 'object', rotation: 'opposite', isSelected: false }
      ]
    ];
  }
  
  /**
   * Create animated finger sprite pointing at placeholder
   */
  private createFingerSprite(): void {
    // Create sprite from the hand image asset (hand_of_fate)
    const loader = new THREE.TextureLoader();
    const texture = loader.load(handOfFateImg);
    const spriteMaterial = new THREE.SpriteMaterial({
      map: texture,
      transparent: true,
      depthTest: false
    });

    this.fingerSprite = new THREE.Sprite(spriteMaterial);
    // Slightly larger by default to match previous emoji sizing
    this.fingerSprite.scale.set(3.5, 3.5, 1);
    this.fingerSprite.visible = false;
    this.scene.add(this.fingerSprite);
  }
  
  /**
   * Assigns existing placeholders to the grid and colors them based on zone status
   * @param placeholders Array of placeholder groups in order: row0col0, row0col1, ..., row1col0, row1col1, ...
   */
  public assignPlaceholders(placeholders: THREE.Group[]): void {
    const rows = this.gridMatrix.length;
    const cols = this.gridMatrix[0].length;
    
    let placeholderIndex = 0;
    
    for (let row = 0; row < rows; row++) {
      for (let col = 0; col < cols; col++) {
        if (placeholderIndex >= placeholders.length) {
          console.warn(`[BuildZoneManager] Not enough placeholders for grid cell [${row}][${col}]`);
          continue;
        }
        
        const zone = this.gridMatrix[row][col];
        zone.placeholder = placeholders[placeholderIndex];
        
        // Raise placeholder above ground by 1 unit
        zone.placeholder.position.y += 0.2;
        
        // Apply rotation based on zone configuration
        const rotationAngle = zone.rotation === 'standard' ? Math.PI / 2 : -Math.PI / 2;
        zone.placeholder.rotation.y = rotationAngle;
        
        // Disable shadows for placeholder
        zone.placeholder.traverse((child) => {
          if (child instanceof THREE.Mesh) {
            child.castShadow = false;
            child.receiveShadow = false;
          }
        });
        
        // Hide placeholder initially
        zone.placeholder.visible = false;

        // Note: clickable-area collider removed — hit-testing now uses a screen-space
        // proximity fallback implemented in Game.setupClickHandler instead of a visible mesh.
        
        // Color the placeholder based on occupation status
        this.updatePlaceholderColor(zone);
        
        // Track first available zone
        if (!this.firstAvailableZone && zone.building === null) {
          this.firstAvailableZone = { row, col };
        }
        
        placeholderIndex++;
      }
    }
    
    this.placeholders = placeholders;
  }
  
  /**
   * Creates and places all placeholder indicators on the grid
   * @deprecated Use assignPlaceholders instead with existing placeholders
   */
  public createGrid(): void {
    // Removed deprecated method warning
  }
  
  /**
   * Updates the color of a placeholder based on zone status
   * Red = occupied, default material = available
   */
  private updatePlaceholderColor(zone: BuildZone): void {
    if (!zone.placeholder) return;
    
    const isOccupied = zone.building !== null;
    
    // Traverse all meshes in the placeholder group
    zone.placeholder.traverse((child) => {
      if (child instanceof THREE.Mesh) {
        if (isOccupied) {
          // Make it red for occupied zones
          const redMaterial = new THREE.MeshStandardMaterial({
            color: 0xff0000,
            metalness: 0.3,
            roughness: 0.7
          });
          child.material = redMaterial;
        }
        // If not occupied, keep original material (default white/gray)
      }
    });
  }
  
  /**
   * Get zone at specific grid coordinates
   */
  public getZone(row: number, col: number): BuildZone | null {
    if (row < 0 || row >= this.gridMatrix.length) return null;
    if (col < 0 || col >= this.gridMatrix[row].length) return null;
    return this.gridMatrix[row][col];
  }
  
  /**
   * Set building in a specific zone
   */
  public setBuildingInZone(row: number, col: number, building: string | null): boolean {
    const zone = this.getZone(row, col);
    if (!zone) return false;
    
    zone.building = building;
    this.updatePlaceholderColor(zone);
    return true;
  }
  
  /**
   * Highlight a specific zone (for selection feedback)
   */
  public highlightZone(row: number, col: number, highlight: boolean): void {
    const zone = this.getZone(row, col);
    if (!zone || !zone.placeholder) return;
    
    zone.placeholder.traverse((child) => {
      if (child instanceof THREE.Mesh) {
        if (highlight && zone.building === null) {
          // Highlight available zones with green tint
          const highlightMaterial = new THREE.MeshStandardMaterial({
            color: 0x00ff00,
            metalness: 0.3,
            roughness: 0.7,
            emissive: 0x00ff00,
            emissiveIntensity: 0.3
          });
          child.material = highlightMaterial;
        } else {
          // Reset to original color
          this.updatePlaceholderColor(zone);
        }
      }
    });
  }
  
  /**
   * Get grid dimensions
   */
  public getGridSize(): { rows: number; cols: number } {
    return {
      rows: this.gridMatrix.length,
      cols: this.gridMatrix[0].length
    };
  }
  
  /**
   * Start animation to reveal the first available placeholder
   */
  public startFirstPlaceholderAnimation(): void {
    
    if (!this.firstAvailableZone) {
      console.warn('[BuildZoneManager] No available zones to animate');
      return;
    }
    
    const zone = this.getZone(this.firstAvailableZone.row, this.firstAvailableZone.col);
    
    this.isAnimatingAppearance = true;
    this.appearanceProgress = 0;
    this.inactivityTimer = 0;
    
    // Create finger sprite if not exists
    if (!this.fingerSprite) {
      this.createFingerSprite();
    }
  }

  /**
   * Reveal all available (not-occupied) placeholders in a randomized order with staggered animations.
   * Each placeholder will scale up from small to full size with a back-out easing.
   */
  public revealAvailableSelectorsRandomized(): void {
    const available: THREE.Group[] = [];
    for (let row = 0; row < this.gridMatrix.length; row++) {
      for (let col = 0; col < this.gridMatrix[row].length; col++) {
        const zone = this.gridMatrix[row][col];
        if (zone.placeholder && zone.building === null) {
          available.push(zone.placeholder);
        }
      }
    }

    if (available.length === 0) return;

    // Shuffle
    for (let i = available.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = available[i];
      available[i] = available[j];
      available[j] = tmp;
    }

    // Staggered start delays (in seconds)
    const baseDelay = 0.06; // 60ms between reveals
    available.forEach((placeholder, idx) => {
      try {
        placeholder.visible = false; // ensure hidden until animation starts
        placeholder.scale.setScalar(0.01);
      } catch (e) {}

      this.selectorAnims.set(placeholder, {
        elapsed: 0,
        duration: 0.35, // fairly snappy
        startDelay: idx * baseDelay,
        startScale: 0.01,
        targetScale: 1.0
      });
    });
  }
  
  /**
   * Update animations (call from game loop)
   */
  public update(delta: number): void {
    // Handle appearance animation
    if (this.isAnimatingAppearance) {
      this.appearanceProgress += delta;
      const t = Math.min(this.appearanceProgress / this.appearanceDuration, 1);
      
      // Elastic ease out for more lively appearance
      const eased = t === 1 ? 1 : 1 - Math.pow(2, -10 * t);
      
      if (this.firstAvailableZone) {
        const zone = this.getZone(this.firstAvailableZone.row, this.firstAvailableZone.col);
        if (zone && zone.placeholder) {
          zone.placeholder.visible = true;
          
          // Add slight overshoot for liveliness
          const overshoot = t < 1 ? Math.sin(t * Math.PI * 2) * 0.05 * (1 - t) : 0;
          zone.placeholder.scale.setScalar(eased + overshoot);
          
          if (t === 1) {
            // Set final scale to exactly 1.0
            zone.placeholder.scale.setScalar(1.0);
          }
        }
      }
      
      // End appearance animation
      if (t >= 1) {
        this.isAnimatingAppearance = false;
        this.inactivityTimer = 0; // Start counting inactivity after appearance
        this.pulseTime = 0; // Reset pulse time for smooth transition
      }
    }
    
    // Handle pulse animation (after appearance is complete)
    if (!this.isAnimatingAppearance && this.firstAvailableZone) {
      this.pulseTime += delta;
      
      const zone = this.getZone(this.firstAvailableZone.row, this.firstAvailableZone.col);
      if (zone && zone.placeholder) {
        // Sharper pulse with smaller amplitude: 1.0 to 1.03 (reduced from 0.1 to 0.03)
        // Faster frequency for snappier animation
        const pulseCycle = Math.sin(this.pulseTime * 4); // Faster than before (was 3)
        const pulseScale = 1.0 + 0.03 * pulseCycle;
        zone.placeholder.scale.setScalar(pulseScale);
        
        // Pulse emissive intensity with sharper profile
        zone.placeholder.traverse((child) => {
          if (child instanceof THREE.Mesh && child.material instanceof THREE.MeshStandardMaterial) {
            child.material.emissive = new THREE.Color(0x00ff00);
            // More pronounced emissive pulse
            child.material.emissiveIntensity = 0.4 + 0.3 * Math.abs(pulseCycle);
          }
        });
      }
      
      // Handle inactivity timer and finger animation (only if not selected)
      if (!this.isPlaceholderSelected) {
        this.inactivityTimer += delta;
        
        if (this.inactivityTimer >= this.inactivityDelay && !this.showFinger) {
          this.showFinger = true;
        }
        
        // Animate finger if shown
        if (this.showFinger && this.fingerSprite && zone && zone.placeholder) {
          this.fingerSprite.visible = true;
          this.fingerAnimTime += delta;

          // Position finger above placeholder with nonlinear stretch & skew animation
          const placeholderPos = zone.placeholder.position;

          // Tap animation: repeating cycle
          const tapCycle = this.fingerAnimTime % 1.0; // 0..1

          // Non-linear phases: down (0-0.25), return (0.25-0.45), settle (0.45-1)
          const downDur = 0.25;
          const retDur = 0.2;

          const easeOutBack = (t: number) => {
            const c1 = 1.70158;
            const c3 = c1 + 1;
            const p = t - 1;
            return 1 + c3 * Math.pow(p, 3) + c1 * Math.pow(p, 2);
          };

          let yBase = placeholderPos.y + 5; // resting Y offset
          let yOffset = 0;
          let scaleX = 1;
          let scaleY = 1;
          let rotation = 0;

          if (tapCycle < downDur) {
            // down: fast -> stretching horizontally and squashing vertically
            const t = Math.min(Math.max(tapCycle / downDur, 0), 1);
            const e = easeOutBack(t);
            // move down non-linearly
            yOffset = -(e * 3); // move down up to 3 units
            // squash/stretch
            scaleY = 1 - 0.45 * e; // down to ~0.55
            scaleX = 1 + 0.45 * e; // up to ~1.45
            rotation = (0.18 * e); // slight tilt while pressing
          } else if (tapCycle < downDur + retDur) {
            // return: bounce back with slight overshoot
            const t = (tapCycle - downDur) / retDur;
            const e = 1 - Math.pow(1 - t, 3); // ease-out
            yOffset = -( (1 - e) * 3 );
            // gradually restore scale
            scaleY = 0.55 + 0.45 * e;
            scaleX = 1.45 - 0.45 * e;
            rotation = 0.18 * (1 - e);
          } else {
            // idle: slight breathing and curvature sway
            const idleT = (tapCycle - (downDur + retDur)) / (1 - (downDur + retDur));
            const sway = Math.sin(idleT * Math.PI * 2) * 0.02; // small lateral sway
            yOffset = -0.12 + sway; // subtle lift when idle
            // gentle return to normal scale
            scaleX = 1 + 0.02 * Math.sin(this.fingerAnimTime * 2);
            scaleY = 1 - 0.02 * Math.sin(this.fingerAnimTime * 2);
            rotation = Math.sin(this.fingerAnimTime * 3) * 0.02;
          }

          // Apply a curvature-like horizontal offset while tapping (simulates bend)
          const curveOffset = Math.sin(this.fingerAnimTime * 8) * 0.08 * (tapCycle < downDur ? 1 : 0.2);

          // Position and transforms
          this.fingerSprite.position.set(
            placeholderPos.x + curveOffset,
            yBase + yOffset,
            placeholderPos.z
          );

          // Apply non-uniform scaling for stretch/squash
          const baseScale = 3; // base size
          this.fingerSprite.scale.set(baseScale * scaleX, baseScale * scaleY, 1);

          // Apply rotation to simulate curvature / skew
          try {
            (this.fingerSprite.material as any).rotation = rotation;
          } catch (e) {}
        }
      }
    }

    // Update selected placeholder opacity animations (if any)
    if (this.selectedOpacityAnims.size > 0) {
      const easeOut = (t: number) => 1 - Math.pow(1 - t, 3);
      this.selectedOpacityAnims.forEach((anim, placeholder) => {
        anim.progress += delta;
        const tRaw = Math.min(anim.progress / anim.duration, 1);
        const t = easeOut(tRaw);

        // Apply opacity to all meshes under placeholder
        try {
          placeholder.traverse((child) => {
            if ((child as THREE.Mesh).isMesh) {
              const mesh = child as THREE.Mesh;
              const mat = mesh.material as any;
              if (mat && (mat as any).opacity !== undefined) {
                (mat as any).opacity = anim.startOpacity + (anim.targetOpacity - anim.startOpacity) * t;
              }
            }
          });
        } catch (e) {}

        if (tRaw >= 1) {
          this.selectedOpacityAnims.delete(placeholder);
        }
      });
    }

    // Update selector reveal animations (if any)
    if (this.selectorAnims.size > 0) {
      // Back-out easing
      const easeBackOut = (t: number) => {
        const c1 = 1.70158;
        const c3 = c1 + 1;
        const p = t - 1;
        return 1 + c3 * Math.pow(p, 3) + c1 * Math.pow(p, 2);
      };

      this.selectorAnims.forEach((anim, placeholder) => {
        anim.elapsed += delta;
        const localT = Math.max(0, anim.elapsed - anim.startDelay);
        if (anim.elapsed < anim.startDelay) {
          // not started yet; ensure invisible
          try { placeholder.visible = false; } catch (e) {}
          return;
        }

        placeholder.visible = true;
        const tRaw = Math.min(localT / anim.duration, 1);
        const t = easeBackOut(tRaw);
        const s = anim.startScale + (anim.targetScale - anim.startScale) * t;
        try { placeholder.scale.setScalar(s); } catch (e) {}

        if (tRaw >= 1) {
          this.selectorAnims.delete(placeholder);
        }
      });
    }
  }
  
  /**
   * Mark placeholder as selected (prevents finger hint from showing)
   */
  public setPlaceholderSelected(): void {
    this.isPlaceholderSelected = true;
    this.hideFingerHint();
  }
  
  /**
   * Mark a specific zone as selected by placeholder reference
   * Returns true if zone was found and marked
   */
  public selectZoneByPlaceholder(placeholder: THREE.Group): boolean {
    for (let row = 0; row < this.gridMatrix.length; row++) {
      for (let col = 0; col < this.gridMatrix[row].length; col++) {
        const zone = this.gridMatrix[row][col];
        if (zone.placeholder === placeholder) {
          zone.isSelected = true;
          // Hide all other placeholders to focus on this one
          this.hidePlaceholdersExcept(placeholder);
          // Start opacity animation for the selected placeholder (to 0.5)
          this.startSelectedOpacityAnim(placeholder, 0.5, 0.35);
          return true;
        }
      }
    }
    return false;
  }

  /** Hide all placeholders except the provided one */
  private hidePlaceholdersExcept(selected: THREE.Group): void {
    for (let row = 0; row < this.gridMatrix.length; row++) {
      for (let col = 0; col < this.gridMatrix[row].length; col++) {
        const zone = this.gridMatrix[row][col];
        if (zone.placeholder && zone.placeholder !== selected) {
          try { zone.placeholder.visible = false; } catch (e) {}
        }
      }
    }
  }

  /**
   * Prepare the selected placeholder meshes to animate to a target opacity.
   * Clones materials for the meshes so we don't modify shared materials.
   */
  private startSelectedOpacityAnim(placeholder: THREE.Group, targetOpacity: number, duration: number): void {
    try {
      // Clone materials so changes don't affect other instances
      placeholder.traverse((child) => {
        if ((child as THREE.Mesh).isMesh) {
          const mesh = child as THREE.Mesh;
          // Skip the invisible collider added to increase click area
          if (mesh.name === 'placeholder_collider' || mesh.userData?.isPlaceholderCollider) return;
          if (Array.isArray(mesh.material)) {
            mesh.material = mesh.material.map(m => (m as any).clone());
          } else if (mesh.material) {
            mesh.material = (mesh.material as any).clone();
          }
          const mat = mesh.material as any;
          if (mat) {
            mat.transparent = true;
            mat.opacity = mat.opacity !== undefined ? mat.opacity : 1.0;
          }
        }
      });

      // Capture starting opacity (use first mesh found)
      let startOpacity = 1.0;
      placeholder.traverse((child) => {
        if ((child as THREE.Mesh).isMesh) {
          const mesh = child as THREE.Mesh;
          const mat = mesh.material as any;
          if (mat && mat.opacity !== undefined) {
            startOpacity = mat.opacity;
            return;
          }
        }
      });

      this.selectedOpacityAnims.set(placeholder, { progress: 0, duration, startOpacity, targetOpacity });
    } catch (e) {
      console.error('[BuildZoneManager] Failed to start selected opacity animation', e);
    }
  }

  /**
   * Find grid coordinates for a placeholder group
   */
  public findZoneCoords(placeholder: THREE.Group): { row: number; col: number } | null {
    for (let row = 0; row < this.gridMatrix.length; row++) {
      for (let col = 0; col < this.gridMatrix[row].length; col++) {
        const zone = this.gridMatrix[row][col];
        if (zone.placeholder === placeholder) {
          return { row, col };
        }
      }
    }
    return null;
  }

  /**
   * Set building in zone by placeholder reference. Hides placeholder and updates state.
   */
  public setBuildingByPlaceholder(placeholder: THREE.Group, building: string | null): boolean {
    const coords = this.findZoneCoords(placeholder);
    if (!coords) return false;
    const zone = this.getZone(coords.row, coords.col);
    if (!zone) return false;

    zone.building = building;

    // Hide placeholder visually
    if (zone.placeholder) {
      zone.placeholder.visible = false;
      // Optionally remove from scene to free resources
      try {
        if (zone.placeholder.parent) zone.placeholder.parent.remove(zone.placeholder);
        else this.scene.remove(zone.placeholder);
      } catch (e) {
        // Non-fatal
      }
      zone.placeholder = undefined;
    }

    this.updatePlaceholderColor(zone);

    // Debug: check if ground objects still present in scene after setting building
    try {
      const hasGroundModel = !!this.scene.children.find(o => (o.userData && (o.userData.type === 'groundModel' || o.userData.type === 'groundPlane')));
      if (!hasGroundModel) {
        console.error('[BuildZoneManager][DEBUG] Ground object missing from scene after setting building at', coords, "\nScene child count:", this.scene.children.length);
        // Log a compact list of top-level child types/names for debugging
        const list = this.scene.children.map(c => ({ name: c.name || '(noname)', userData: c.userData || {} }));
        console.error('[BuildZoneManager][DEBUG] Scene children snapshot:', list);
      }
    } catch (e) {
      console.error('[BuildZoneManager][DEBUG] Error while checking ground presence', e);
    }
    return true;
  }
  
  /**
   * Check if a placeholder is already selected
   */
  public isZoneSelected(placeholder: THREE.Group): boolean {
    for (let row = 0; row < this.gridMatrix.length; row++) {
      for (let col = 0; col < this.gridMatrix[row].length; col++) {
        const zone = this.gridMatrix[row][col];
        if (zone.placeholder === placeholder) {
          return zone.isSelected;
        }
      }
    }
    return false;
  }
  
  /**
   * Hide finger hint (call when user interacts)
   */
  public hideFingerHint(): void {
    this.showFinger = false;
    if (this.fingerSprite) {
      this.fingerSprite.visible = false;
    }
    this.inactivityTimer = 0;
  }
  
  /**
   * Dispose all resources
   */
  public dispose(): void {
    this.gridMatrix.forEach(row => {
      row.forEach(zone => {
        if (zone.placeholder) {
          this.scene.remove(zone.placeholder);
        }
      });
    });
    
    if (this.fingerSprite) {
      this.scene.remove(this.fingerSprite);
      this.fingerSprite.material.dispose();
      this.fingerSprite.material.map?.dispose();
      this.fingerSprite = null;
    }
  }
}
