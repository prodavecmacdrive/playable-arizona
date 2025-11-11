import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';

export class CameraController {
  public camera: THREE.PerspectiveCamera;
  public controls: OrbitControls;

  // Intro animation state
  private introProgress: number = 0;
  private introDuration: number = 2.0;
  private isIntroPlaying: boolean = false;
  private introCompleted: boolean = false;
  private startCameraPos: THREE.Vector3 = new THREE.Vector3();
  private targetCameraPos: THREE.Vector3 = new THREE.Vector3();

  // Custom camera animation state
  private isCustomAnimPlaying: boolean = false;
  private customAnimProgress: number = 0;
  private customAnimDuration: number = 1.5;
  private customAnimStartPos: THREE.Vector3 = new THREE.Vector3();
  private customAnimTargetPos: THREE.Vector3 = new THREE.Vector3();
  private customAnimStartLookAt: THREE.Vector3 = new THREE.Vector3();
  private customAnimTargetLookAt: THREE.Vector3 = new THREE.Vector3();
  // Optional callback to run when custom animation completes
  private customAnimOnComplete: (() => void) | null = null;

  constructor(width: number, height: number, domElement: HTMLCanvasElement) {
    // Create camera (start far away in darkness)
    this.camera = new THREE.PerspectiveCamera(65, width / height, 0.1, 1000);
    this.camera.position.set(-70, 130, 200);
    this.camera.lookAt(0, 0, 0);
    this.startCameraPos.copy(this.camera.position);

    // Calculate target camera position
    // Distance from center, then rotate: 30° right (azimuth), 10° down (polar from horizontal)
    const distance = 28;
    const azimuthAngle = Math.PI / 6; // 30° right
    const polarAngle = Math.PI / 2 - Math.PI / 30; // 90° - 10° = 80° from top (10° down from horizon)
    const yCorrection = 0.1; // +1 unit Y correction
    
    this.targetCameraPos.set(
      distance * Math.sin(polarAngle) * Math.sin(azimuthAngle),
      distance * Math.cos(polarAngle) + 10 + yCorrection,
      distance * Math.sin(polarAngle) * Math.cos(azimuthAngle)
    );

    // Set up camera controls (disabled during intro)
    this.controls = new OrbitControls(this.camera, domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.05;
    this.controls.minDistance = 15;
    this.controls.maxDistance = 150;
    this.controls.maxPolarAngle = Math.PI / 2.1; // Prevent camera going below ground
    this.controls.target.set(0, 9, 0); // Target lifted by 9 units
    this.controls.enabled = false; // Disable during intro
  }

  /**
   * Animate camera back to the default resting position (the target computed during ctor)
   */
  public animateToDefault(onComplete?: () => void): void {
    // Use the precomputed targetCameraPos and a standard look-at (0,9,0)
    const defaultLookAt = new THREE.Vector3(0, 9, 0);
    this.animateToPosition(this.customAnimTargetPos.copy(this.targetCameraPos), defaultLookAt, onComplete);
  }

  /**
   * Public helper to know whether a custom camera animation is in progress
   */
  public isCustomAnimating(): boolean {
    return this.isCustomAnimPlaying;
  }

  public startIntro(): void {
    this.isIntroPlaying = true;
    this.introProgress = 0;
  }

  public updateIntro(delta: number): boolean {
    if (!this.isIntroPlaying) {
      return false;
    }

    this.introProgress += delta;
    const t = Math.min(this.introProgress / this.introDuration, 1);
    
    // Easing function (ease-out cubic)
    const eased = 1 - Math.pow(1 - t, 3);

    // Animate camera position
    this.camera.position.lerpVectors(this.startCameraPos, this.targetCameraPos, eased);
    
    // Always look at center (lifted by 9 units) during animation
    this.camera.lookAt(0, 9, 0);

    // End intro
    if (t >= 1) {
      this.isIntroPlaying = false;
      this.introCompleted = true;
      
      // Keep camera controls disabled (no debugging controls)
      // this.controls.enabled = true;
      this.controls.target.set(0, 9, 0);
      this.controls.update();
    }

    return this.isIntroPlaying;
  }

  public update(): void {
    if (this.controls.enabled && !this.isCustomAnimPlaying) {
      this.controls.update();
    }
  }
  
  /**
   * Animate camera to a specific position and look-at target
   */
  public animateToPosition(targetPos: THREE.Vector3, targetLookAt: THREE.Vector3, onComplete?: () => void): void {
    // Save current position and look-at
    this.customAnimStartPos.copy(this.camera.position);
    this.customAnimTargetPos.copy(targetPos);
    
  // Calculate current look-at from camera's current forward direction
  const forward = new THREE.Vector3();
  this.camera.getWorldDirection(forward);
  const currentLookAt = new THREE.Vector3().addVectors(this.camera.position, forward.multiplyScalar(10));
  this.customAnimStartLookAt.copy(currentLookAt);
    this.customAnimTargetLookAt.copy(targetLookAt);
    
    // Start animation
    this.isCustomAnimPlaying = true;
    this.customAnimProgress = 0;
    
    // Disable controls during animation
    this.controls.enabled = false;
    // Store onComplete callback
    this.customAnimOnComplete = onComplete || null;
    
  }
  
  /**
   * Update custom camera animation (call this in game loop after updateIntro)
   */
  public updateCustomAnimation(delta: number): boolean {
    if (!this.isCustomAnimPlaying) {
      return false;
    }
    
    this.customAnimProgress += delta;
    const t = Math.min(this.customAnimProgress / this.customAnimDuration, 1);
    
    // Ease in-out cubic
    const eased = t < 0.5 
      ? 4 * t * t * t 
      : 1 - Math.pow(-2 * t + 2, 3) / 2;
    
    // Animate camera position
    this.camera.position.lerpVectors(this.customAnimStartPos, this.customAnimTargetPos, eased);
    
    // Animate look-at target
    const currentLookAt = new THREE.Vector3();
    currentLookAt.lerpVectors(this.customAnimStartLookAt, this.customAnimTargetLookAt, eased);
    this.camera.lookAt(currentLookAt);
    
    // Don't update controls target during animation since controls are disabled
    // this.controls.target.copy(currentLookAt);
    
    // End animation
    if (t >= 1) {
      this.isCustomAnimPlaying = false;
      // Keep camera controls disabled (no debugging controls)
      // this.controls.enabled = true;
      if (this.customAnimOnComplete) {
        try {
          this.customAnimOnComplete();
        } catch (e) {
          console.error('[CameraController] onComplete callback error', e);
        }
        this.customAnimOnComplete = null;
      }
    }
    
    return this.isCustomAnimPlaying;
  }

  public resize(width: number, height: number): void {
    // Update camera aspect ratio
    this.camera.aspect = width / height;
    
    // Don't update camera position during or after intro animation
    if (!this.introCompleted && !this.isIntroPlaying) {
      this.camera.position.z = width > height ? 80 : 160;
    }
    
    this.camera.updateProjectionMatrix();
  }

  public dispose(): void {
    this.controls.dispose();
  }
}
