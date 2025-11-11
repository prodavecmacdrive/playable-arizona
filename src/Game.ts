import { sdk } from '@smoud/playable-sdk';
import * as THREE from 'three';
import buttonBg from 'assets/button.png';
import moneyImg from 'assets/images/money.png';
import handOfFateImg from 'assets/images/hand_of_fate.png';
import fishImg from 'assets/images/fish.png';
import farmer0Img from 'assets/images/farmer_0.png';
import farmer1Img from 'assets/images/farmer_1.png';
import farmer2Img from 'assets/images/farmer_2.png';
import deathCarMp3 from 'assets/sounds/death_car.mp3';
import themeMp3 from 'assets/sounds/theme.mp3';
import clickMp3 from 'assets/sounds/click_003.mp3';
import popupChestMp3 from 'assets/sounds/popup_chest.mp3';
import throwSpearMp3 from 'assets/sounds/throw_spear.mp3';
import sheepMp3 from 'assets/sounds/sheep.mp3';
import cowMp3 from 'assets/sounds/cow.mp3';
import chickenMp3 from 'assets/sounds/chicken.mp3';
import { CameraController } from './CameraController';
import { GroundManager } from './GroundManager';
import { ObjectsManager, ObjectType } from './ObjectsManager';
import airplaneModel from 'assets/gltf/airplane.glb';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { AnimalsManager, AnimalBehavior } from './AnimalsManager';
import { SkyManager } from './SkyManager';
import { BuildZoneManager } from './BuildZoneManager';
import { BuildMenuManager } from './BuildMenuManager';
import { AnimalMenuManager } from './AnimalMenuManager';

export class Game {
  private scene: THREE.Scene;
  private cameraController: CameraController;
  private renderer: THREE.WebGLRenderer;
  private groundManager: GroundManager;
  private objectsManager: ObjectsManager;
  private animalsManager: AnimalsManager | null = null;
  private airplaneModelGroup: THREE.Group | null = null;
  private fishMesh: THREE.Mesh | null = null;
  private fishMoveParams: { forwardSpeed: number; lateralAmplitude: number; lateralFrequency: number; maxDistance: number } | null = null;
  private fishStartPos: THREE.Vector3 | null = null;
  private fishUniforms: {
    time: { value: number };
    amplitude: { value: number };
    frequency: { value: number };
    speed: { value: number };
    map: { value: THREE.Texture | null };
  } | null = null;
  private fishActive: boolean = false;
  private buildZoneManager: BuildZoneManager | null = null;
  private buildMenuManager: BuildMenuManager | null = null;
  private animalMenuManager: AnimalMenuManager | null = null;
  private previewMap: Map<THREE.Group, THREE.Group[]> = new Map();
  private previewAnimations: Map<THREE.Group, { 
    targetScale: number; 
    currentScale: number; 
    targetY: number; 
    currentY: number; 
    isGrowing: boolean; 
    speed: number 
  }> = new Map();
  // Animations for newly placed objects (appear in mist)
  private placementAnimations: Map<THREE.Group, {
    elapsed: number;
    duration: number;
    startScale: number;
    targetScale: number;
    startY: number;
    targetY: number;
  }> = new Map();
  // Mist particles shown when confirming a build (placeholder disappears in mist)
  private mistParticles: Map<THREE.Group, THREE.Mesh[]> = new Map();
  private mistData: Map<THREE.Mesh, {
    startPos: THREE.Vector3;
    startY: number;
    peakScale: number;
    life: number;
    elapsed: number;
    horizOffset: number;
    rise: number;
  }> = new Map();
  // Animate placeholder scale while it disappears
  private placeholderRemovalAnims: Map<THREE.Group, { progress: number; duration: number; startScale: number; targetScale: number }> = new Map();
  // Money particles for harvest reward animation
  private moneyParticles: Map<THREE.Sprite, { startY: number; elapsed: number; duration: number }> = new Map();
  // Clickable ground colliders for placeholders, patches, fences
  private clickableColliders: Map<string, THREE.Mesh> = new Map();
  private skyManager: SkyManager;
  private uiContainer: HTMLDivElement;
  private installButton: HTMLDivElement;
  private dayNightToggle: HTMLDivElement;
  private buttonImage: HTMLImageElement;
  private clock: THREE.Clock;
  public isPaused: boolean = false;
  private isNightMode: boolean = false;
  private nightOverlay: HTMLDivElement; // Night filter overlay
  private raycaster: THREE.Raycaster;
  private mouse: THREE.Vector2;
  // Audio
  private audioListener!: THREE.AudioListener;
  private bgMusicMain: THREE.Audio | null = null; // default theme music
  private bgMusicPlane: THREE.Audio | null = null; // airplane music (death_car)
  private activeBg: 'main' | 'plane' = 'main';
  private audioBuffers: Map<string, AudioBuffer> = new Map();
  private loopSfx: Map<string, THREE.Audio> = new Map();
  // Economy
  private money: number = 600;
  private moneyContainer!: HTMLDivElement;
  private moneyAmountEl!: HTMLSpanElement;
  private prices: Map<ObjectType, number> = new Map([
    [ObjectType.STRAWBERRY, 150],
    [ObjectType.GRAPE, 170],
    [ObjectType.TOMATO, 140],
    [ObjectType.CORN, 160],
    [ObjectType.FENCE, 100],
  [ObjectType.AIRPLANE, 600],
    [ObjectType.COW, 250],
    [ObjectType.SHEEP, 200],
    [ObjectType.CHICKEN, 150]
  ]);

  // Harvest hint finger (3D sprite) to recommend harvest
  private harvestFingerSprite: THREE.Sprite | null = null;
  private harvestFingerAnim: number = 0;
  private harvestFingerVisible: boolean = false;
  private harvestTargetPatchId: string | null = null;
  private firstHarvestTutorialSeen: boolean = false;
  // Fence finger state
  private fenceFingerSprite: THREE.Sprite | null = null;
  private fenceFingerAnim: number = 0;
  private fenceFingerVisible: boolean = false;
  private fenceTargetGroup: THREE.Group | null = null;
  private fenceFingerSeen: boolean = false;
  private fenceFingerTimerId: number | null = null;
  // Fade-out state when the tutorial fence finger should dissolve
  private fenceFingerFading: boolean = false;
  private fenceFingerFadeElapsed: number = 0;
  private fenceFingerFadeDuration: number = 0.12; // seconds

  // Farmer hint giver (appears after intro, shows random face changes and typing text)
  private farmerHintContainer: HTMLDivElement | null = null;
  private farmerFaceImg: HTMLImageElement | null = null;
  private farmerTextDiv: HTMLDivElement | null = null;
  private farmerHintVisible: boolean = false;
  private farmerFaceChangeTimerId: number | null = null;
  private farmerHideTimerId: number | null = null;
  private farmerTypeTimerId: number | null = null;
  private farmerCurrentFaceIndex: number = 0;
  private farmerFaces: string[] = [farmer0Img, farmer1Img, farmer2Img];
  private harvestPhrases: string[] = [
    "Well look at that! Everything's ripe and ready. It's high time to harvest this batch and bring home a fine stack of cash.",
    "See how the sun shines on that ripe crop? Time to get out there, gather the bounty, and turn all this hard work into some good money.",
    "Don't just stand there lookin'! The time for talkin' is over. Grab your basket—we've got a harvest to pull in and a pocket to fill!",
    "A sight for sore eyes, ain't it? The crop is peak perfect. Let's start the harvest and get ourselves a decent payday, partner.",
    "The Lord provided! Look at all this ripe produce. Hustle up, now! Time to reap the rewards and make that cash register ring.",
    "Everything's matured right on schedule! Get to work—the sooner we finish this harvest, the sooner we can count our earnings."
  ];
  private animalEconomyLines: string[] = [
    "See this mess? That programmer spent all his time writing flowery words for me instead of balancing the ledger! This 'zoo' is gonna bankrupt us!",
    "He sure had a gift for gab, I'll give him that. But a nice speech doesn't pay the bills! We're sinking on account of this unfinished code!",
    "All those fancy words and not a single working spreadsheet! We're gonna drown in feed costs because his priorities were all messed up, the fool!",
    "This ain't a farm, it's a charity case! Tell that coder to stop writing poetry and fix the numbers before these animals eat us out of house and home!",
    "Did he think I needed a philosopher on the farm? I needed an accountant! Now we've got pretty dialogue and an empty bank account. Thanks a lot!",
    "The livestock economy is a joke! He must've been too busy crafting my catchphrases. We're running a five-star talking point, zero-star farm!",
    "I swear, that developer spent more time on the 'Yeehaw!' than on the cost of hay! Now look at this mess—we'll be ruined by this petting zoo!",
    "This whole animal thing is just for show, the numbers don't add up! The man was a writer, not an economist. We need money, not dialogue!",
    "He nailed the tone, but missed the whole point of a farm! This isn't a play, son—it's a business! And right now, this business is failing!",
    "He built us a vocabulary, but not a budget! We’re bleeding money like a stuck pig on this livestock. Get that developer back here to fix his mistake!"
  ];

  // Object configurations (bounding boxes in objects.glb)
  private objectConfigs: Map<ObjectType, { min: THREE.Vector3; max: THREE.Vector3 }> = new Map([
    // Strawberries (3 groups): x: -16.47..-16.70, z: -7.32..-0.92
    [ObjectType.STRAWBERRY, { min: new THREE.Vector3(-17, -1, -8), max: new THREE.Vector3(-16, 1, 0) }],
    
    // Grapes (3 groups): x: -13.08..-13.22, z: -7.55..-1.48
    [ObjectType.GRAPE, { min: new THREE.Vector3(-14, -1, -8), max: new THREE.Vector3(-12, 1, -1) }],
    
    // Tomatoes (3 groups): x: -8.42..-9.00, z: -7.88..-1.01
    [ObjectType.TOMATO, { min: new THREE.Vector3(-10, -1, -8), max: new THREE.Vector3(-8, 1, 0) }],
    
    // Corn: x: -4.45..-4.54, z: -7.40..-0.92
    [ObjectType.CORN, { min: new THREE.Vector3(-5, -1, -8), max: new THREE.Vector3(-4, 1, 0) }],
    
    // Cow (animated): x: 0.033, z: -3.848 (only single cow)
    [ObjectType.COW, { min: new THREE.Vector3(-0.5, -0.5, -4.5), max: new THREE.Vector3(0.5, 1, -3.5) }],
    
    // Sheep (animated): x: -2.176, z: -3.737
    [ObjectType.SHEEP, { min: new THREE.Vector3(-2.7, -0.5, -4.5), max: new THREE.Vector3(-1.5, 1, -3) }],
    
    // Chicken (animated): x: 2.355, z: -3.655
    [ObjectType.CHICKEN, { min: new THREE.Vector3(2, -0.5, -4), max: new THREE.Vector3(3, 1, -3) }],
    
    // Fence: x: 7.435, z: -2.991
    [ObjectType.FENCE, { min: new THREE.Vector3(7, -0.5, -3.5), max: new THREE.Vector3(8, 1, -2.5) }],
    
    // Placeholder (milk can): x: ~10, z: -4..-3
    [ObjectType.PLACEHOLDER, { min: new THREE.Vector3(9.5, -1, -4.5), max: new THREE.Vector3(10.5, 2, -2.5) }],
    
    // Ground patches: x: 13.7..17.1, z: -6.3..0.5
    [ObjectType.GROUND, { min: new THREE.Vector3(13, -1, -7), max: new THREE.Vector3(18, 0, 1) }]
  ]);

  // Object positions on the map
  // private objectPositions: Map<ObjectType, THREE.Vector3[]> = new Map([
  //   [ObjectType.COW, [new THREE.Vector3(7.5, 0, -3)]],
  //   [ObjectType.SHEEP, [new THREE.Vector3(7, 0, -2.5)]],
  //   [ObjectType.CHICKEN, [new THREE.Vector3(8, 0, -2.8)]],
  //   [ObjectType.FENCE, [new THREE.Vector3(7.5, 0, -3)]],
  //   [ObjectType.STRAWBERRY, []],
  //   [ObjectType.GRAPE, []],
  //   [ObjectType.TOMATO, []],
  //   [ObjectType.CORN, []],
  //   [ObjectType.GROUND, []],
  //   // Placeholder на краю ground.glb (левый дальний угол)
  //   [ObjectType.PLACEHOLDER, [
  //     new THREE.Vector3(-10, 10, 9),
  //     new THREE.Vector3(-10, 10, 1),
  //     new THREE.Vector3(-10, 10, -8),
  //     new THREE.Vector3(-10, 10, -16),
  //     new THREE.Vector3(8, 10, 9),
  //     new THREE.Vector3(8, 10, 1),
  //     new THREE.Vector3(8, 10, -8),
  //     new THREE.Vector3(8, 10, -16),
  //   ]]
  // ]);
  private objectPositions: Map<ObjectType, THREE.Vector3[]> = new Map([
    [ObjectType.COW, []],
    [ObjectType.SHEEP, []],
    [ObjectType.CHICKEN, []],
    [ObjectType.FENCE, []],
    [ObjectType.STRAWBERRY, []],
    [ObjectType.GRAPE, []],
    [ObjectType.TOMATO, []],
    [ObjectType.CORN, []],
    [ObjectType.GROUND, []],
    // Placeholder на краю ground.glb (левый дальний угол)
    [ObjectType.PLACEHOLDER, [
      new THREE.Vector3(-10, 10, 9),
      new THREE.Vector3(-10, 10, 1),
      new THREE.Vector3(-10, 10, -8),
      new THREE.Vector3(-10, 10, -16),
      new THREE.Vector3(8, 10, 9),
      new THREE.Vector3(8, 10, 1),
      new THREE.Vector3(8, 10, -8),
      new THREE.Vector3(8, 10, -16),
    ]]
  ]);

  constructor(width: number, height: number) {
    // Create renderer
    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.renderer.setSize(width, height);
    this.renderer.setPixelRatio(1.5);
    this.renderer.domElement.style.position = 'absolute';
    this.renderer.domElement.style.top = '0';
    this.renderer.domElement.style.left = '0';
    this.renderer.domElement.style.zIndex = '0';
    this.renderer.localClippingEnabled = true; // Enable clipping planes
    
    // Enable shadows
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap; // Soft shadows
    
    document.body.appendChild(this.renderer.domElement);

    // Create THREE.js scene
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x000000); // Start from black

  // Instrument scene removals for debugging unexpected ground disappearance
  this.instrumentSceneRemovals();

    // Create camera controller
    this.cameraController = new CameraController(width, height, this.renderer.domElement);

    // Initialize clock for animations
    this.clock = new THREE.Clock();

    // Initialize raycaster for click detection
    this.raycaster = new THREE.Raycaster();
    this.mouse = new THREE.Vector2();

    // Create ground manager
    this.groundManager = new GroundManager(this.scene);

    // Create objects manager
    this.objectsManager = new ObjectsManager(this.scene);

    // Create sky manager
    this.skyManager = new SkyManager(this.scene);

    // Create UI container
    this.uiContainer = document.createElement('div');
    this.uiContainer.style.cssText = 'position: absolute; top: 0px; left: 0px; transform-origin: top left; z-index: 10; pointer-events: none;';
    document.body.appendChild(this.uiContainer);

    // Get farmer hint elements from HTML
    this.farmerHintContainer = document.getElementById('farmer-hint') as HTMLDivElement;
    if (this.farmerHintContainer) {
      this.farmerFaceImg = document.getElementById('farmer-face') as HTMLImageElement;
      this.farmerTextDiv = document.getElementById('farmer-text') as HTMLDivElement;
      // Preload farmer face images
      this.farmerFaces.forEach(src => {
        const img = new Image();
        img.src = src;
      });
    }

    // Create night overlay filter
    this.createNightOverlay();

    // Load button image and initialize
    this.buttonImage = new Image();
    this.buttonImage.src = buttonBg;
    this.buttonImage.onload = async () => {
      // Load ground and objects
      await this.groundManager.load();
      await this.objectsManager.load();
        await this.createFishFlag();
      // Load airplane GLB model (optional): used for building airplane
      try {
        const loader = new GLTFLoader();
        loader.load(airplaneModel, (gltf) => {
          this.airplaneModelGroup = gltf.scene as THREE.Group;
        }, undefined, (err) => {
          console.warn('[Game] Failed to load airplane model', err);
        });
            // shader and fish creation handled by createFishFlag()
    } catch (e) {
      console.warn('[Game] Failed to create fish flag', e);
    }
    // Once all assets and optional models are ready, continue creating the scene
    this.create();
  };
  }

  private playSfx(key: string, volume: number = 1.0): void {
    try {
      const buf = this.audioBuffers.get(key);
      if (!buf || !this.audioListener) return;
      const sfx = new THREE.Audio(this.audioListener);
      sfx.setBuffer(buf);
      sfx.setVolume(volume);
      sfx.setLoop(false);
      sfx.play();
      const dur = (buf.duration || 1) * 1000 + 200;
      setTimeout(() => { try { sfx.stop(); sfx.disconnect(); } catch (e) {} }, dur);
    } catch (e) { console.warn('[Game] playSfx failed', e); }
  }

  private startLoopSfx(key: string, volume: number = 1.0) {
    try {
      if (this.loopSfx.has(key) || !this.audioListener) return;
      const buf = this.audioBuffers.get(key);
      if (!buf) return;
      const sfx = new THREE.Audio(this.audioListener);
      sfx.setBuffer(buf);
      sfx.setVolume(volume);
      sfx.setLoop(true);
      sfx.play();
      this.loopSfx.set(key, sfx);
    } catch (e) { console.warn('[Game] startLoopSfx failed', e); }
  }

  private stopLoopSfx(key: string) {
    try {
      const sfx = this.loopSfx.get(key);
      if (!sfx) return;
      try { sfx.stop(); } catch (e) {}
      try { sfx.disconnect(); } catch (e) {}
      this.loopSfx.delete(key);
    } catch (e) { console.warn('[Game] stopLoopSfx failed', e); }
  }

  // Add runtime instrumentation to detect when ground objects are removed from the scene.
  // This wraps scene.remove and Object3D.prototype.remove to log stack traces when
  // objects with userData.type === 'groundModel' or 'groundPlane' are removed.
  private instrumentSceneRemovals(): void {
    try {
      const origSceneRemove = this.scene.remove.bind(this.scene);
      this.scene.remove = (...objs: THREE.Object3D[]) => {
        objs.forEach(obj => {
          try {
            const isGround = obj && obj.userData && (obj.userData.type === 'groundModel' || obj.userData.type === 'groundPlane');
            if (isGround) {
              console.error('[Instrumentation][ALERT] scene.remove called for GROUND object:', obj, '\nStack:', new Error().stack);
            } else {
              // For broader visibility, log removals of large groups when debug enabled
            }
          } catch (e) {
            console.error('[Instrumentation] Error while checking scene.remove target', e);
          }
        });
        return origSceneRemove(...objs);
      };

      const origProtoRemove = (THREE.Object3D.prototype as any).remove;
      (THREE.Object3D.prototype as any).remove = function(...children: THREE.Object3D[]) {
        try {
          children.forEach((child: THREE.Object3D) => {
            try {
              const isGround = child && child.userData && (child.userData.type === 'groundModel' || child.userData.type === 'groundPlane');
              if (isGround) {
                console.error('[Instrumentation][ALERT] Object3D.remove called to remove GROUND object:', child, '\nStack:', new Error().stack);
              }
            } catch (e) {
              console.error('[Instrumentation] Error while checking Object3D.remove target', e);
            }
          });
        } catch (e) {}
        return origProtoRemove.apply(this, children);
      };
    } catch (e) {
      console.error('[Instrumentation] Failed to instrument scene removals', e);
    }
  }

  private createNightOverlay(): void {
    // Create overlay div for night filter
    this.nightOverlay = document.createElement('div');
    this.nightOverlay.style.cssText = `
      position: fixed;
      top: 0;
      left: 0;
      width: 100%;
      height: 100%;
      background: linear-gradient(to bottom, rgba(10, 10, 40, 0.7) 0%, rgba(20, 20, 60, 0.5) 100%);
      pointer-events: none;
      z-index: 5;
      opacity: 0;
      transition: opacity 0.1s linear;
      mix-blend-mode: multiply;
    `;
    document.body.appendChild(this.nightOverlay);
  }

  public create(): void {
    this.createUI();

    // Add lights
    const ambientLight = new THREE.AmbientLight(0xffffff, 2);
    this.scene.add(ambientLight);

    const directionalLight = new THREE.DirectionalLight(0xffffff, 2);
    directionalLight.position.set(5, 5, 5);
    this.scene.add(directionalLight);

    // Create ground plane
    this.groundManager.createGroundPlane();

    // Create sky with sun and clouds
    this.skyManager.create();

    // Initialize animals manager with fence bounds
    const fenceBounds = this.objectConfigs.get(ObjectType.FENCE)!;
    // Increase movement zone 20x
    const fenceCenter = new THREE.Vector3(
      (fenceBounds.min.x + fenceBounds.max.x) / 2,
      (fenceBounds.min.y + fenceBounds.max.y) / 2,
      (fenceBounds.min.z + fenceBounds.max.z) / 2
    );
    const expandedBounds = {
      min: new THREE.Vector3(
        fenceCenter.x - (fenceCenter.x - fenceBounds.min.x) * 5,
        fenceBounds.min.y,
        fenceCenter.z - (fenceCenter.z - fenceBounds.min.z) * 10
      ),
      max: new THREE.Vector3(
        fenceCenter.x + (fenceBounds.max.x - fenceCenter.x) * 5,
        fenceBounds.max.y,
        fenceCenter.z + (fenceBounds.max.z - fenceCenter.z) * 10
      )
    };
    this.animalsManager = new AnimalsManager(this.objectsManager, expandedBounds);

    // Initialize build zone manager (will be populated after placeObjects)
    this.buildZoneManager = new BuildZoneManager(
      this.scene,
      this.objectsManager,
      this.groundManager.groundLevel
    );

    // Place objects on the map (this will also assign placeholders to BuildZoneManager)
    this.placeObjects();

    // Set up click handler for placeholders
    this.setupClickHandler();

    // Initialize background music (50% volume) and attach to camera
    try {
      this.audioListener = new THREE.AudioListener();
      this.cameraController.camera.add(this.audioListener);
      const audioLoader = new THREE.AudioLoader();
      // Main theme music
      this.bgMusicMain = new THREE.Audio(this.audioListener);
      audioLoader.load(themeMp3, (buffer) => {
        try {
          this.bgMusicMain!.setBuffer(buffer);
          this.bgMusicMain!.setLoop(true);
          this.bgMusicMain!.setVolume(0.5);
          this.bgMusicMain!.play();
        } catch (e) {
          console.warn('[Game] Failed to play theme music', e);
        }
      }, undefined, (err) => { console.warn('[Game] Failed to load theme music', err); });
  // Load airplane music but don't play yet
      this.bgMusicPlane = new THREE.Audio(this.audioListener);
  audioLoader.load(deathCarMp3, (buffer) => {
        try {
          this.bgMusicPlane!.setBuffer(buffer);
          this.bgMusicPlane!.setLoop(true);
          this.bgMusicPlane!.setVolume(0.6);
          // do not play now; will be triggered on airplane build
        } catch (e) {
          console.warn('[Game] Failed to load airplane music', e);
        }
  }, undefined, (err) => { console.warn('[Game] Failed to load airplane music', err); });
  // Load short SFX
  audioLoader.load(clickMp3, (buffer) => { try { this.audioBuffers.set('click', buffer); } catch (e) {} }, undefined, (err) => { console.warn('[Game] Failed to load click sfx', err); });
  audioLoader.load(popupChestMp3, (buffer) => { try { this.audioBuffers.set('popup_chest', buffer); } catch (e) {} }, undefined, (err) => { console.warn('[Game] Failed to load popup_chest sfx', err); });
  audioLoader.load(throwSpearMp3, (buffer) => { try { this.audioBuffers.set('throw_spear', buffer); } catch (e) {} }, undefined, (err) => { console.warn('[Game] Failed to load throw_spear sfx', err); });
  audioLoader.load(sheepMp3, (buffer) => { try { this.audioBuffers.set('sheep', buffer); } catch (e) {} }, undefined, (err) => { console.warn('[Game] Failed to load sheep sfx', err); });
  audioLoader.load(cowMp3, (buffer) => { try { this.audioBuffers.set('cow', buffer); } catch (e) {} }, undefined, (err) => { console.warn('[Game] Failed to load cow sfx', err); });
  audioLoader.load(chickenMp3, (buffer) => { try { this.audioBuffers.set('chicken', buffer); } catch (e) {} }, undefined, (err) => { console.warn('[Game] Failed to load chicken sfx', err); });
    } catch (e) {
      console.warn('[Game] Audio initialization failed', e);
    }

    // Start intro animation
    this.cameraController.startIntro();

    // Set up interaction listener
    sdk.on('interaction', (count: number) => {
      // Previously we auto-finished when interactions >= 10 which could
      // unexpectedly call Game.finish() and dispose scene assets (ground).
      // Stop auto-finishing here and only log interactions for now.
    });

    // Start animation loop
    this.animate();

    sdk.start();
  }

  private createUI(): void {
    this.installButton = document.createElement('div');
    this.installButton.style.cssText =
      'cursor: pointer; width: 200px; display: flex; align-items: center; justify-content: center; margin: 20px; pointer-events: auto;';
    this.installButton.onclick = () => sdk.install();

    // Add image
    this.buttonImage.style.width = '100%';
    this.installButton.appendChild(this.buttonImage);

    // Add text overlay
    const text = document.createElement('div');
    text.textContent = 'Install';
    text.style.cssText =
      'position: absolute ;color: rgb(255 255 255);font-size: 35px;font-weight: bold;text-shadow: rgb(255 252 106 / 63%) 4px 3px 9px;pointer-events: none;font-family: cursive;';
    this.installButton.appendChild(text);

    this.uiContainer.appendChild(this.installButton);

    // Create day/night toggle button in top-right corner
    this.createDayNightToggle();

    // Create money / economy UI in bottom-left
    this.moneyContainer = document.createElement('div');
    this.moneyContainer.style.cssText = `
      position: fixed;
      left: 16px;
      bottom: 16px;
      display: flex;
      align-items: center;
      gap: 8px;
      background: rgba(255,255,255,0.9);
      padding: 6px 10px;
      border-radius: 20px;
      box-shadow: 0 6px 12px rgba(0,0,0,0.25);
      pointer-events: none;
      z-index: 1000;
    `;

    const moneyIcon = document.createElement('img');
    moneyIcon.src = moneyImg;
    moneyIcon.style.cssText = 'width:28px;height:28px;object-fit:contain;pointer-events:none;';
    this.moneyAmountEl = document.createElement('span');
    this.moneyAmountEl.textContent = `$${this.money}`;
    this.moneyAmountEl.style.cssText = 'font-weight:700;color:#000;pointer-events:none;font-size:16px;';

    this.moneyContainer.appendChild(moneyIcon);
    this.moneyContainer.appendChild(this.moneyAmountEl);
    document.body.appendChild(this.moneyContainer);
  }

  private async createFishFlag(): Promise<void> {
    try {
      const loader = new THREE.TextureLoader();
      const tex = loader.load(fishImg);

      const width = 8;
      const height = 4.0;
      const segX = 64;
      const segY = 32;
      const geo = new THREE.PlaneGeometry(width, height, segX, segY);

      this.fishUniforms = {
        time: { value: 0 },
        amplitude: { value: 0.3 },
        frequency: { value: 0.5 },
        speed: { value: 1.8 },
        map: { value: tex }
      };

      const vertexShader = `
        uniform float time;
        uniform float amplitude;
        uniform float frequency;
        uniform float speed;
        varying vec2 vUv;
        void main() {
          vUv = uv;
          vec3 p = position;
          float phase = time * speed + p.x * frequency;
          float w = sin(phase) * amplitude * uv.x;
          float gust = sin(time * 0.4 + p.x * 0.6) * (amplitude * 0.25);
          p.z += w + gust;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
        }
      `;

      const fragmentShader = `
        uniform sampler2D map;
        varying vec2 vUv;
        void main() {
          vec4 c = texture2D(map, vUv);
          if (c.a < 0.01) discard;
          gl_FragColor = c;
        }
      `;

      const mat = new THREE.ShaderMaterial({
        uniforms: this.fishUniforms as any,
        vertexShader,
        fragmentShader,
        side: THREE.DoubleSide,
        transparent: true
      });

      const mesh = new THREE.Mesh(geo, mat);
      const startPos = new THREE.Vector3(0, this.groundManager.groundLevel + height / 2 + 7.15, 20);
      mesh.position.copy(startPos);
      this.fishStartPos = startPos.clone();
      mesh.rotation.y = THREE.MathUtils.degToRad(-85);
      mesh.userData = mesh.userData || {};
      mesh.userData.type = 'flag_fish';
      this.scene.add(mesh);
      this.fishMesh = mesh;
      this.fishMoveParams = {
        forwardSpeed: 3.0,
        lateralAmplitude: 2.6,
        lateralFrequency: 0.8,
        maxDistance: 120
      };
    } catch (e) {
      console.warn('[Game] Failed to create fish flag', e);
    }
  }

  private createDayNightToggle(): void {
    this.dayNightToggle = document.createElement('div');
    this.dayNightToggle.style.cssText = `
      position: fixed;
      top: 20px;
      right: 20px;
      width: 60px;
      height: 60px;
      border-radius: 50%;
      background: linear-gradient(135deg, #FFD700 0%, #FFA500 100%);
      border: 3px solid #fff;
      box-shadow: 0 4px 8px rgba(0,0,0,0.3);
      cursor: pointer;
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 30px;
      pointer-events: auto;
      transition: all 0.3s ease;
      z-index: 1000;
      user-select: none;
    `;
    
    this.dayNightToggle.textContent = '☀️';
    this.dayNightToggle.title = 'Toggle Day/Night';
    
    this.dayNightToggle.onclick = () => {
      this.isNightMode = !this.isNightMode;
      
      // Update button appearance immediately
      if (this.isNightMode) {
        this.dayNightToggle.textContent = '🌙';
        this.dayNightToggle.style.background = 'linear-gradient(135deg, #1a1a2e 0%, #16213e 100%)';
      } else {
        this.dayNightToggle.textContent = '☀️';
        this.dayNightToggle.style.background = 'linear-gradient(135deg, #FFD700 0%, #FFA500 100%)';
      }
      
      // Start transition in SkyManager
      this.skyManager.setNightMode(this.isNightMode);
    };
    
    // Add directly to body instead of uiContainer
    document.body.appendChild(this.dayNightToggle);
  }

  private animateWorldFinger(sprite: THREE.Sprite, targetPos: THREE.Vector3, animTime: number, delta: number): number {
    // Non-linear tap animation phases: down (0-0.25), return (0.25-0.45), settle (0.45-1)
    const downDur = 0.25;
    const retDur = 0.2;

    animTime += delta;
    const tapCycle = animTime % 1.0;

    const easeOutBack = (t: number) => {
      const c1 = 1.70158;
      const c3 = c1 + 1;
      const p = t - 1;
      return 1 + c3 * Math.pow(p, 3) + c1 * Math.pow(p, 2);
    };

    let yBase = targetPos.y + 5; // resting Y offset above target
    let yOffset = 0;
    let scaleX = 1;
    let scaleY = 1;
    let rotation = 0;

    if (tapCycle < downDur) {
      const t = Math.min(Math.max(tapCycle / downDur, 0), 1);
      const e = easeOutBack(t);
      yOffset = -(e * 3);
      scaleY = 1 - 0.45 * e;
      scaleX = 1 + 0.45 * e;
      rotation = 0.18 * e;
    } else if (tapCycle < downDur + retDur) {
      const t = (tapCycle - downDur) / retDur;
      const e = 1 - Math.pow(1 - t, 3);
      yOffset = -((1 - e) * 3);
      scaleY = 0.55 + 0.45 * e;
      scaleX = 1.45 - 0.45 * e;
      rotation = 0.18 * (1 - e);
    } else {
      const idleT = (tapCycle - (downDur + retDur)) / (1 - (downDur + retDur));
      const sway = Math.sin(idleT * Math.PI * 2) * 0.02;
      yOffset = -0.12 + sway;
      scaleX = 1 + 0.02 * Math.sin(animTime * 2);
      scaleY = 1 - 0.02 * Math.sin(animTime * 2);
      rotation = Math.sin(animTime * 3) * 0.02;
    }

    // Apply curvature-like offset
    const curveOffset = Math.sin(animTime * 8) * 0.08 * (tapCycle < downDur ? 1 : 0.2);

    sprite.position.set(targetPos.x + curveOffset, yBase + yOffset, targetPos.z);
    const baseScale = 3.5;
    sprite.scale.set(baseScale * scaleX, baseScale * scaleY, 1);
    try { (sprite.material as any).rotation = rotation; } catch (e) {}

    return animTime;
  }

  /**
   * Create the 3D harvest finger sprite (hidden by default)
   */
  private createHarvestFinger(): void {
    try {
      const loader = new THREE.TextureLoader();
      const tex = loader.load(handOfFateImg);
      const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, opacity: 0 });
      const sprite = new THREE.Sprite(mat);
      sprite.scale.set(3.5, 3.5, 1);
      sprite.visible = false;
      this.scene.add(sprite);
      this.harvestFingerSprite = sprite;
    } catch (e) {
      console.warn('[Game] Failed to create harvest finger sprite', e);
    }
  }

  private addClickableGroundColliderForBBox(key: string, bbox: THREE.Box3, data: any = {}): void {
    // Remove existing collider for key if present
    try { this.removeClickableGroundCollider(key); } catch (e) {}
    try {
      const sizeX = Math.max(0.5, bbox.max.x - bbox.min.x + 0.2);
      const sizeZ = Math.max(0.5, bbox.max.z - bbox.min.z + 0.2);
      const geo = new THREE.PlaneGeometry(sizeX, sizeZ);
      const mat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.rotation.x = -Math.PI / 2; // align to ground
      const center = new THREE.Vector3(); bbox.getCenter(center);
      mesh.position.set(center.x, this.groundManager.groundLevel + 0.02, center.z);
      mesh.userData = mesh.userData || {};
      Object.assign(mesh.userData, data);
      mesh.userData.clickable = true;
      this.scene.add(mesh);
      this.clickableColliders.set(key, mesh);
    } catch (e) {
      console.warn('[Game] Failed to add clickable ground collider', key, e);
    }
  }

  private removeClickableGroundCollider(key: string): void {
    const existing = this.clickableColliders.get(key);
    if (!existing) return;
    try { if (existing.parent) existing.parent.remove(existing); else this.scene.remove(existing); } catch (e) {}
    this.clickableColliders.delete(key);
  }

  private createFenceFinger(): void {
    try {
      const loader = new THREE.TextureLoader();
      const tex = loader.load(handOfFateImg);
      const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, opacity: 0 });
      const sprite = new THREE.Sprite(mat);
      sprite.scale.set(3.5, 3.5, 1);
      sprite.visible = false;
      this.scene.add(sprite);
      this.fenceFingerSprite = sprite;
    } catch (e) {
      console.warn('[Game] Failed to create fence finger sprite', e);
    }
  }

  private showHarvestFingerForPatch(patchId: string): void {
    if (!this.objectsManager || !this.harvestFingerSprite) return;
    const groups = this.objectsManager.getPatchGroups(patchId);
    if (!groups || groups.length === 0) return;
    // Compute center of groups
    const center = new THREE.Vector3(0, 0, 0);
    groups.forEach((g) => {
      const p = new THREE.Vector3();
      g.getWorldPosition(p);
      center.add(p);
    });
    center.divideScalar(groups.length);
    // Place the finger above center
  // Raise the sprite a bit higher so user can click the sprite instead of ground
  this.harvestFingerSprite.position.set(center.x, center.y + 4.5, center.z);
  this.harvestFingerSprite.visible = true;
    this.harvestFingerVisible = true;
    this.harvestTargetPatchId = patchId;
  // Attach patch id to sprite so raycast clicks can find it easily
  try { this.harvestFingerSprite.userData = this.harvestFingerSprite.userData || {}; this.harvestFingerSprite.userData.tutorialFinger = 'harvest'; this.harvestFingerSprite.userData.patchId = patchId; } catch (e) {}
    this.harvestFingerAnim = 0;
    // Ensure the material is visible
    try { (this.harvestFingerSprite.material as any).opacity = 1.0; } catch (e) {}
  }

  private showFenceFingerForGroup(group: THREE.Group): void {
    if (!this.fenceFingerSprite || this.fenceFingerSeen) return;
    // Determine a world position: use group's center
    const center = new THREE.Vector3();
    try { group.getWorldPosition(center); } catch (e) { return; }
    this.fenceFingerSprite.position.set(center.x, center.y + 5.0, center.z);
  this.fenceFingerSprite.visible = true;
  this.fenceFingerVisible = true;
  this.fenceFingerFading = false;
  this.fenceFingerFadeElapsed = 0;
    this.fenceTargetGroup = group;
    this.fenceFingerAnim = 0;
  try { this.fenceFingerSprite.userData = this.fenceFingerSprite.userData || {}; this.fenceFingerSprite.userData.fenceGroup = group; this.fenceFingerSprite.userData.tutorialFinger = 'fence'; } catch (e) {}
    try { (this.fenceFingerSprite.material as any).opacity = 1.0; } catch (e) {}
  }

  private hideFenceFinger(): void {
    if (this.fenceFingerSprite) {
      this.fenceFingerSprite.visible = false;
      try { (this.fenceFingerSprite.material as any).opacity = 0; } catch (e) {}
    }
    this.fenceFingerVisible = false;
    this.fenceFingerFading = false;
    this.fenceFingerFadeElapsed = 0;
    this.fenceTargetGroup = null;
    this.fenceFingerSeen = true;
    if (this.fenceFingerTimerId) { try { clearTimeout(this.fenceFingerTimerId); } catch (e) {} this.fenceFingerTimerId = null; }
  }

  private fadeOutFenceFinger(duration: number = 0.12): void {
    if (!this.fenceFingerSprite) return;
    this.fenceFingerFading = true;
    this.fenceFingerFadeElapsed = 0;
    this.fenceFingerFadeDuration = Math.max(0.01, duration);
    // Make sure sprite visible while fading
    this.fenceFingerSprite.visible = true;
    this.fenceFingerVisible = true;
  }

  private hideHarvestFinger(): void {
    if (this.harvestFingerSprite) {
      this.harvestFingerSprite.visible = false;
      try { (this.harvestFingerSprite.material as any).opacity = 0; } catch (e) {}
    }
    this.harvestFingerVisible = false;
    this.harvestTargetPatchId = null;
  }

  private placeObjects(): void {
    const placeholderGroups: THREE.Group[] = [];
    
    // Place objects based on objectPositions map
    this.objectPositions.forEach((positions, objectType) => {
      positions.forEach((position) => {
        // Use new cloneObject method for all objects
        const result = this.objectsManager.cloneObject(
          objectType,
          position,
          this.groundManager.groundLevel
        );
        
        if (!result) {
          // Skip warning - object cloning failed silently
          return;
        }
        
        // If it's a placeholder, collect it for BuildZoneManager
        if (objectType === ObjectType.PLACEHOLDER) {
          result.group.userData.isPlaceholder = true; // Mark for raycasting
          placeholderGroups.push(result.group);
          // Don't rotate here - BuildZoneManager will handle rotation
        }
        
        // If it's an animal, add it to AnimalsManager
        if (result.mixer && this.animalsManager) {
          const isAnimal = [ObjectType.COW, ObjectType.SHEEP, ObjectType.CHICKEN].includes(objectType);
          if (isAnimal) {
            this.animalsManager.addAnimal(
              objectType,
              result.group,
              result.mixer,
              AnimalBehavior.WALK // Default behavior
            );
          }
        }
      });
    });
    
    // Assign placeholders to build zone manager
    if (this.buildZoneManager && placeholderGroups.length > 0) {
      this.buildZoneManager.assignPlaceholders(placeholderGroups);
    } else {
      console.warn('[Game] BuildZoneManager not initialized or no placeholders found');
    }
    // Create clickable colliders for placeholders so their clickable area includes ground inside placeholder
    placeholderGroups.forEach((pg) => {
      try {
        const bbox = new THREE.Box3().setFromObject(pg);
        this.addClickableGroundColliderForBBox(`placeholder:${pg.id}`, bbox, { clickableType: 'placeholder', placeholderId: pg.id, group: pg });
      } catch (e) {}
    });

  // Create build menu manager for UI
  this.buildMenuManager = new BuildMenuManager(this.uiContainer, (k) => this.playSfx(k));

  // Create animal menu manager for UI
  this.animalMenuManager = new AnimalMenuManager(this.uiContainer, (k) => this.playSfx(k));

    // Register for patch-ready events from objects manager (show harvest tutorial finger once)
    try {
      this.objectsManager.setOnPatchReady((patchId: string) => {
        if (!this.firstHarvestTutorialSeen) {
          this.showHarvestFingerForPatch(patchId);
        }
        try {
          // Always show a random farmer harvest phrase when a patch becomes ready
          const idx = Math.floor(Math.random() * this.harvestPhrases.length);
          const phrase = this.harvestPhrases[idx];
          // Ensure farmer UI is visible and then update the text
          this.showFarmer();
          this.updateFarmerText(phrase);
        } catch (e) {
          console.warn('[Game] Failed to show farmer harvest phrase', e);
        }
      });
    } catch (e) {
      console.warn('[Game] Failed to set onPatchReady', e);
    }

    // If there is already a fence loaded in the scene (e.g. placed in the GLB), use it
    try {
      const foundFence: THREE.Object3D | undefined = this.scene.children.find(c => c.userData && c.userData.isFence);
      if (foundFence && this.animalsManager) {
        const bbox = new THREE.Box3().setFromObject(foundFence);
        const pad = 0.2;
        const bounds = {
          min: new THREE.Vector3(bbox.min.x + pad, bbox.min.y, bbox.min.z + pad),
          max: new THREE.Vector3(bbox.max.x - pad, bbox.max.y, bbox.max.z - pad)
        };
        this.animalsManager.setFenceBounds(bounds);
        try {
          const bbox = new THREE.Box3().setFromObject(foundFence);
          this.addClickableGroundColliderForBBox(`fence:${foundFence.id}`, bbox, { clickableType: 'fence', fenceGroup: foundFence, group: foundFence });
        } catch (e) { console.warn('[Game] Failed to create clickable collider for preloaded fence', e); }
      }
    } catch (e) {
      // ignore
    }
    // Ensure fish flag is hidden when game starts; only activate when airplane is built
    if (this.fishMesh) {
      this.fishMesh.visible = false;
      this.fishActive = false;
    }

    // Create harvest finger sprite (hidden) for tutorial on first ready patch
    this.createHarvestFinger();
    this.createFenceFinger();
  }

  private setupClickHandler(): void {
    this.renderer.domElement.addEventListener('click', (event) => {
      if (!this.buildZoneManager) return;
      // Prevent clicks while camera is performing a custom animation
      if (this.cameraController.isCustomAnimating && this.cameraController.isCustomAnimating()) {
        return;
      }
      
      // Calculate mouse position in normalized device coordinates (-1 to +1)
      const rect = this.renderer.domElement.getBoundingClientRect();
      this.mouse.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
      this.mouse.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
      
      // Update raycaster with precise threshold for accurate clicking
      this.raycaster.setFromCamera(this.mouse, this.cameraController.camera);
      this.raycaster.params.Points = { threshold: 0.1 };
      
      // Check clickable ground colliders first (placeholders, patches, fences)
      const colliderMeshes = Array.from(this.clickableColliders.values());
      const colliderIntersects = this.raycaster.intersectObjects(colliderMeshes, true);
      if (colliderIntersects && colliderIntersects.length > 0) {
        const it = colliderIntersects[0];
        const cur = it.object;
        const ud = (cur && cur.userData) ? cur.userData : null;
        if (ud && ud.clickableType === 'placeholder' && ud.group) {
          try { this.playSfx('click'); this.onPlaceholderClick(ud.group as THREE.Group); } catch (e) { console.warn('[Game] onPlaceholderClick failed for collider', e); }
          return;
        }
        if (ud && ud.clickableType === 'patch' && ud.patchId) {
          try { this.playSfx('click'); this.handleHarvestByPatchId(String(ud.patchId)); } catch (e) { console.warn('[Game] handleHarvestByPatchId failed for collider', e); }
          return;
        }
        if (ud && ud.clickableType === 'fence' && ud.fenceGroup) {
          try { this.playSfx('click'); if (this.fenceFingerSprite && this.fenceFingerVisible) this.fadeOutFenceFinger(0.12); this.onFenceClick(ud.fenceGroup as THREE.Group); } catch (e) { console.warn('[Game] onFenceClick failed for collider', e); }
          return;
        }
      }

      // Get all placeholder meshes
      const placeholderMeshes: THREE.Object3D[] = [];
      this.scene.traverse((obj) => {
        if (obj.parent && obj.parent.userData.isPlaceholder) {
          placeholderMeshes.push(obj);
        }
      });

      // Check for intersections
      const intersects = this.raycaster.intersectObjects(placeholderMeshes, true);
      
      if (intersects.length > 0) {
        // Find which zone was clicked
        const clickedObject = intersects[0].object;
        let clickedPlaceholder: THREE.Group | null = null;
        
        // Traverse up to find the placeholder group
        let current: THREE.Object3D | null = clickedObject;
        while (current && !clickedPlaceholder) {
          if (current.userData.isPlaceholder) {
            clickedPlaceholder = current as THREE.Group;
          }
          current = current.parent;
        }
        
        if (clickedPlaceholder) {
          try { this.playSfx('click'); } catch (e) {}
          // Check if placeholder is already selected
          if (this.buildZoneManager.isZoneSelected(clickedPlaceholder)) {
            return;
          }
          
          // Check if placeholder is visible
          if (!clickedPlaceholder.visible) {
            return;
          }
          
          this.onPlaceholderClick(clickedPlaceholder);
        }
        return;
      }

      // If no placeholder was clicked, check for planted patch clicks (harvest)
      try {
        const allIntersects = this.raycaster.intersectObjects(this.scene.children, true);
        // If user clicked a tutorial finger (harvest or fence), prioritize handling that
        if (allIntersects && allIntersects.length > 0) {
          for (let k = 0; k < allIntersects.length; k++) {
            const it = allIntersects[k];
            let cur: THREE.Object3D | null = it.object;
            while (cur) {
              if (cur.userData && cur.userData.tutorialFinger === 'harvest') {
                // Harvest tutorial finger clicked -> simulate harvest for the targeted patch
                const pid: string | undefined = cur.userData.patchId || this.harvestTargetPatchId || undefined;
                if (pid) {
                  try { this.handleHarvestByPatchId(pid); } catch (e) {}
                }
                return;
              }
              if (cur.userData && cur.userData.tutorialFinger === 'fence') {
                // Fence tutorial finger clicked -> open animal menu for the associated fence (if present)
                const fenceGroup: THREE.Group | undefined = cur.userData.fenceGroup || this.fenceTargetGroup || undefined;
                if (fenceGroup) {
                  try { this.fadeOutFenceFinger(0.12); this.onFenceClick(fenceGroup as THREE.Group); } catch (e) {}
                }
                return;
              }
              cur = cur.parent;
            }
          }
        }
  if (allIntersects && allIntersects.length > 0) {
          for (let i = 0; i < allIntersects.length; i++) {
            const obj = allIntersects[i].object;
            let current: THREE.Object3D | null = obj;
            let foundPatchId: string | null = null;
            while (current) {
              if (current.userData && current.userData.patchId) {
                foundPatchId = String(current.userData.patchId);
                break;
              }
              current = current.parent;
            }
            if (foundPatchId) {
              // If the patch is ready (all plants level 3), harvest it
              try {
                if (this.objectsManager.isPatchReady(foundPatchId)) {
                  const harvest = this.objectsManager.harvestPatch(foundPatchId);
                  if (harvest.harvestedGroups.length > 0) {
                    // Play mist at each harvested group position and animate placement
                    const positions: THREE.Vector3[] = [];
                    harvest.harvestedGroups.forEach((g) => {
                      const worldPos = new THREE.Vector3();
                      g.getWorldPosition(worldPos);
                      positions.push(worldPos);
                      try { this.startPlacementAnimation(g); } catch (e) {}
                    });

                    if (positions.length > 0) this.playHarvestMistAtPositions(positions);

                    // Play money particles
                    this.playMoneyParticles(positions);

                    // Credit player
                    try {
                      this.money += harvest.totalReward;
                      this.updateMoneyDisplay();
                      // Quick green flash to show reward
                      if (this.moneyContainer) {
                        const orig = this.moneyContainer.style.background;
                        this.moneyContainer.style.background = '#e6ffed';
                        setTimeout(() => { this.moneyContainer.style.background = orig; }, 300);
                      }
                    } catch (e) {}
                    // Play harvest chest popup sfx
                    try { this.playSfx('popup_chest'); } catch (e) {}
                    // Hide harvest finger if it was pointing to this patch, and mark first harvest completed
                    try { if (this.harvestTargetPatchId === foundPatchId) { this.hideHarvestFinger(); this.firstHarvestTutorialSeen = true; } } catch (e) {}
                  }
                }
              } catch (e) {
                console.warn('[Game] Error while attempting to harvest patch', foundPatchId, e);
              }

              // Stop after handling the first matching patch under the cursor
              break;
            }
          }
        }
      } catch (e) {
        console.warn('[Game] Error while checking for patch click', e);
      }

      // Check for fence clicks
      try {
        const allIntersects = this.raycaster.intersectObjects(this.scene.children, true);
        if (allIntersects && allIntersects.length > 0) {
          for (let i = 0; i < allIntersects.length; i++) {
            const obj = allIntersects[i].object;
            let current: THREE.Object3D | null = obj;
            let foundFence: THREE.Group | null = null;
            while (current) {
              if (current.userData && current.userData.isFence) {
                foundFence = current as THREE.Group;
                break;
              }
              current = current.parent;
            }
            if (foundFence) {
              try { this.playSfx('click'); } catch (e) {}
              // If a fence tutorial finger was visible, start a quick fade immediately
              try { if (this.fenceFingerSprite && this.fenceFingerVisible) this.fadeOutFenceFinger(0.12); } catch (e) {}
              this.onFenceClick(foundFence);
              break;
            }
          }
        }
      } catch (e) {
        console.warn('[Game] Error while checking for fence click', e);
      }
    });
  }

  private onFenceClick(fence: THREE.Group): void {
    if (!this.animalMenuManager) return;
    // Prevent multiple clicks while a camera animation is already running
    if (this.cameraController.isCustomAnimating && this.cameraController.isCustomAnimating()) {
      return;
    }

    const position = fence.position;

    // Animate camera to side view of fence and only AFTER animation show animal menu
    const sideDistance = 8; // Closer than placeholder
    const heightOffset = 3; // Height above fence

    const targetPosition = new THREE.Vector3(
      position.x,
      position.y + heightOffset,
      position.z + sideDistance - 2
    );

    const targetLookAt = new THREE.Vector3(
      position.x,
      position.y + 2,
      position.z
    );

    // Play throw_spear sound once in the middle of the animation
    setTimeout(() => { try { this.playSfx('throw_spear', 0.6); } catch (e) {} }, 1000);
    // Provide onComplete callback to show animal menu
    this.cameraController.animateToPosition(targetPosition, targetLookAt, () => {
      // Show animal menu so user can choose an animal to place
      // Hide fence finger if present and mark it as seen
      try { this.hideFenceFinger(); this.fenceFingerSeen = true; } catch (e) {}
      if (this.animalMenuManager) {
        this.animalMenuManager.show(
          (type) => {
            // When the user selects an animal in the menu, show a random farmer line about the economics
            try {
              this.showFarmer();
              const idx = Math.floor(Math.random() * this.animalEconomyLines.length);
              const line = this.animalEconomyLines[idx];
              this.updateFarmerText(line);
            } catch (e) { console.warn('[Game] Failed to update farmer economy line on animal select', e); }
          }, // onSelect
          (type) => {
            // When the user confirms a purchase, place the animal as usual
            this.placeAnimal(type, fence);
            // Then show another random economist warning line from the farmer
            try {
              this.showFarmer();
              const idx2 = Math.floor(Math.random() * this.animalEconomyLines.length);
              const line2 = this.animalEconomyLines[idx2];
              this.updateFarmerText(line2);
            } catch (e) { console.warn('[Game] Failed to update farmer economy line on animal confirm', e); }
          }, // onConfirm
          () => {
            // On cancel, play throw_spear sound in middle of animation then animate camera back to default
            setTimeout(() => { try { this.playSfx('throw_spear', 0.6); } catch (e) {} }, 500);
            this.cameraController.animateToDefault();
          },
          this.prices,
          // affordCheck: return true if player has enough money for this type
          (t) => {
            try { return this.money >= (this.prices.get(t) || 0); } catch (e) { return false; }
          },
          // onInsufficient: flash money widget
          () => { try { this.flashMoneyIcon(); } catch (e) { } }
        );
      }
    });
  }

  private placeAnimal(type: ObjectType, fence: THREE.Group): void {
    if (!this.animalsManager) return;

    // Check economy
    try {
      const cost = this.prices.get(type) || 0;
      if (this.money < cost) {
        this.flashMoneyIcon();
        return;
      }
      // Deduct funds
      this.money -= cost;
      this.updateMoneyDisplay();
    } catch (e) {
      console.warn('[Game] Error while checking/deducting money for animal', e);
    }

    // Place animal in the fence area (compute bounds from fence group)
    try {
      // Calculate world-space bounding box of the fence group (tight bounds around fence geometry)
      const fenceBox = new THREE.Box3().setFromObject(fence);
      const pad = 0.2; // small padding so animals don't clip into fence geometry
      const spawnMinX = fenceBox.min.x + pad;
      const spawnMaxX = fenceBox.max.x - pad;
      const spawnMinZ = fenceBox.min.z + pad;
      const spawnMaxZ = fenceBox.max.z - pad;

      // Clamp in case the fence bounds are too small - ensure min < max
      const safeMinX = Math.min(spawnMinX, spawnMaxX);
      const safeMaxX = Math.max(spawnMinX, spawnMaxX);
      const safeMinZ = Math.min(spawnMinZ, spawnMaxZ);
      const safeMaxZ = Math.max(spawnMinZ, spawnMaxZ);

      const x = safeMinX + Math.random() * (safeMaxX - safeMinX);
      const z = safeMinZ + Math.random() * (safeMaxZ - safeMinZ);
      const worldPos = this.groundManager.getWorldPosition(x, z);
      const pos = new THREE.Vector3(worldPos.x, worldPos.y, worldPos.z);

      // Clone the animal object
  const result = this.objectsManager.cloneObject(type, pos, this.groundManager.groundLevel);
      if (!result || !result.group || !result.mixer) {
        console.warn('[Game] Failed to clone animal', type);
        return;
      }

      // Add to animals manager
      this.animalsManager.addAnimal(type, result.group, result.mixer, AnimalBehavior.WALK);
      // Play animal-specific SFX on successful placement
      try {
        if (type === ObjectType.SHEEP) this.playSfx('sheep', 0.9);
        else if (type === ObjectType.COW) this.playSfx('cow', 0.9);
        else if (type === ObjectType.CHICKEN) this.playSfx('chicken', 0.9);
      } catch (e) { console.warn('[Game] Failed to play animal placement sfx', e); }
    } catch (e) {
      console.warn('[Game] Error while placing animal', e);
    }

    // After placing, animate camera back to default
    this.cameraController.animateToDefault();
  }

  private onPlaceholderClick(placeholder: THREE.Group): void {
    if (!this.buildZoneManager) return;
    if (this.cameraController.isCustomAnimating && this.cameraController.isCustomAnimating()) return;

    const coords = this.buildZoneManager.findZoneCoords(placeholder);
    if (!coords) return;
    const zone = this.buildZoneManager.getZone(coords.row, coords.col);
    if (!zone || zone.building !== null) return;

    this.updateFarmerText('That\'ll do for a start. Pick any crop you fancy! Me? I\'d start with strawberries. They grow fast and give a mighty fine harvest.');

    const position = placeholder.position;
    const sideDistance = 12;
    const heightOffset = 4;

    const targetPosition = new THREE.Vector3(
      position.x,
      position.y + heightOffset,
      position.z + sideDistance - 3
    );

    const targetLookAt = new THREE.Vector3(
      position.x,
      position.y + 3,
      position.z
    );

    if (this.buildZoneManager) {
      this.buildZoneManager.setPlaceholderSelected();
      this.buildZoneManager.selectZoneByPlaceholder(placeholder);
    }

    setTimeout(() => { try { this.playSfx('throw_spear', 0.6); } catch (e) {} }, 1000);
    this.cameraController.animateToPosition(targetPosition, targetLookAt, () => {
      if (this.buildMenuManager) {
        this.buildMenuManager.show(
          null,
          (type) => {
            this.previewBuild(type, placeholder);
            try {
              const adviceMap: Partial<Record<ObjectType, string>> = {
                [ObjectType.STRAWBERRY]: "Strawberries it is! That's what I like to see - a man who listens to good advice!",
                [ObjectType.GRAPE]: "Grapes! Now that's a crop that takes a lot of elbow grease, but trust me, it's worth every bit of effort.",
                [ObjectType.TOMATO]: "Tomatoes, eh? Well, we ain't exactly in Mexico, but folks sure do love 'em! Good choice.",
                [ObjectType.CORN]: "Corn! Now that's a classic. Just the ticket for our kind of weather and climate.",
                [ObjectType.FENCE]: "The programmer tried hard, but ran out of time for the economics. So, livestock's gonna run you broke, son.",
                [ObjectType.AIRPLANE]: "Now get to work, will ya? I ain't got the time to mess around with your foolishness!",
              };
              const line = adviceMap[type];
              if (line) this.updateFarmerText(line);
            } catch (e) { console.warn('[Game] Failed to update farmer advice on select', e); }
          },
          (type) => {
            this.buildMenuManager?.hide();
            this.previewAnimations.clear();
            this.removePreview(placeholder);
            this.performBuild(type, placeholder);
            try {
              const confirmMap: Partial<Record<ObjectType, string>> = {
                [ObjectType.STRAWBERRY]: "Give those berries time. Don't waste a minute — let's work up another plot!",
                [ObjectType.GRAPE]: "Magnificent bunches! But no sitting still—grab that shovel!",
                [ObjectType.TOMATO]: "Sauce or pickles! This is just the start—plant more!",
                [ObjectType.CORN]: "Sweet and fragrant! Plant more before the crows!",
                [ObjectType.FENCE]: "Well, this is only the start! Now we gotta bring in the livestock. Click that corral to pick your animals!",
                [ObjectType.AIRPLANE]: "Well, I sure hope you're proud and that your dream came true. It's just a pity this farm is gonna waste away now."
              };
              const confirmLine = confirmMap[type];
              if (confirmLine) this.updateFarmerText(confirmLine);
            } catch (e) { console.warn('[Game] Failed to update farmer advice on confirm', e); }
            setTimeout(() => {
              try {
                this.cameraController.animateToDefault(() => {
                  setTimeout(() => {
                    try {
                      this.buildZoneManager?.revealAvailableSelectorsRandomized();
                    } catch (e) {
                      console.warn('[Game] Failed to reveal selectors', e);
                    }
                  }, 800);
                });
              } catch (e) {
                console.warn('[Game] Failed to animate camera to default', e);
              }
            }, 1000);
          },
          this.prices,
          (t) => {
            try { return this.money >= (this.prices.get(t) || 0); } catch (e) { return false; }
          },
          () => { try { this.flashMoneyIcon(); } catch (e) { } }
        );
      }
    });
  }

  /**
   * Handle harvesting a patch by id. Extracted for reuse by both click handling
   * and tutorial-finger click.
   */
  private handleHarvestByPatchId(patchId: string): void {
    if (!this.objectsManager) return;
    try {
      // Remove any existing clickable collider for this patch so we can recreate it later
      try { this.removeClickableGroundCollider(`patch:${patchId}`); } catch (e) {}
      if (!this.objectsManager.isPatchReady(patchId)) return;
      const harvest = this.objectsManager.harvestPatch(patchId);
      if (harvest.harvestedGroups.length > 0) {
        const positions: THREE.Vector3[] = [];
        harvest.harvestedGroups.forEach((g) => {
          const worldPos = new THREE.Vector3();
          g.getWorldPosition(worldPos);
          positions.push(worldPos);
          try { this.startPlacementAnimation(g); } catch (e) {}
        });

        if (positions.length > 0) this.playHarvestMistAtPositions(positions);

        // Play money particles
        this.playMoneyParticles(positions);

        // Credit player
        try {
          this.money += harvest.totalReward;
          this.updateMoneyDisplay();
          if (this.moneyContainer) {
            const orig = this.moneyContainer.style.background;
            this.moneyContainer.style.background = '#e6ffed';
            setTimeout(() => { this.moneyContainer.style.background = orig; }, 300);
          }
        } catch (e) {}

        // Hide harvest tutorial finger if it targeted this patch and mark tutorial completed
        try { if (this.harvestTargetPatchId === patchId) { this.hideHarvestFinger(); this.firstHarvestTutorialSeen = true; } } catch (e) {}
        // After harvesting, the ObjectsManager will create new level-1 groups and re-assign them to the patchId.
        // Recreate clickable collider for the new patch groups so the ground inside the patch remains clickable.
        try {
          const newPatchGroups = this.objectsManager.getPatchGroups(patchId);
          if (newPatchGroups && newPatchGroups.length > 0) {
            const paddedBox = new THREE.Box3();
            newPatchGroups.forEach((g) => { try { const gb = new THREE.Box3().setFromObject(g); paddedBox.union(gb); } catch (e) {} });
            if (!paddedBox.isEmpty()) {
              this.addClickableGroundColliderForBBox(`patch:${patchId}`, paddedBox, { clickableType: 'patch', patchId });
            }
          }
        } catch (e) {
          console.warn('[Game] Failed to recreate patch clickable collider after harvest', e);
        }
      }
    } catch (e) {
      console.warn('[Game] Error while attempting to harvest patch', patchId, e);
    }
  }

  private previewBuild(type: ObjectType, placeholder: THREE.Group): void {
    // If there are existing previews, animate them out first
    if (this.previewMap.has(placeholder)) {
      this.animatePreviewSinkOut(placeholder);
    }

    const worldPos = new THREE.Vector3();
    placeholder.getWorldPosition(worldPos);

    const created: THREE.Group[] = [];

    const makePreview = (res: { group: THREE.Group } | null) => {
      if (!res || !res.group) return;
      const g = res.group;
      // Mark as preview so we can manage lifecycle
      g.userData.isPreview = true;

      // Clone materials to avoid affecting originals and make semi-transparent
      g.traverse((child) => {
        if ((child as THREE.Mesh).isMesh) {
          const mesh = child as THREE.Mesh;
          if (Array.isArray(mesh.material)) {
            mesh.material = mesh.material.map(m => (m as any).clone());
          } else if (mesh.material) {
            mesh.material = (mesh.material as any).clone();
          }
          const mat = mesh.material as any;
          if (mat) {
            mat.transparent = true;
            mat.opacity = 0.45;
            mat.emissive = mat.emissive || new THREE.Color(0x000000);
          }
        }
      });

      created.push(g);
    };

    if (type === ObjectType.FENCE) {
      const res = this.objectsManager.cloneObject(type, worldPos, this.groundManager.groundLevel, 1);
      makePreview(res);
      // If fence preview, match the placeholder's rotation so preview aligns with final build
      if (res && res.group) {
        try { res.group.rotation.y = placeholder.rotation.y; } catch (e) {}
      }
    } else {
      const rows = 2;
      const cols = 4;
      const spacingX = 2.5;
      const spacingZ = 2.5;
      const startX = worldPos.x - ((cols - 1) * spacingX) / 2;
      const startZ = worldPos.z - ((rows - 1) * spacingZ) / 2;

            for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const pos = new THREE.Vector3(
            startX + c * spacingX,
            worldPos.y,
            startZ + r * spacingZ
          );
          const inst = this.objectsManager.cloneObject(type, pos, this.groundManager.groundLevel, 1);
          makePreview(inst as any);
        }
      }
    }

    if (created.length > 0) {
      // Start grow-in animation instead of instant placement
      this.animatePreviewGrowIn(placeholder, created);
    }
  }

  private removePreview(placeholder: THREE.Group): void {
    const prev = this.previewMap.get(placeholder);
    if (!prev) return;
    for (const g of prev) {
      try {
        if (g.parent) g.parent.remove(g);
        else this.scene.remove(g);
      } catch (e) {
        // ignore
      }
    }
    this.previewMap.delete(placeholder);
  }

  private animatePreviewGrowIn(placeholder: THREE.Group, previewGroups: THREE.Group[]): void {
    // Set initial state: below ground, small scale
    const groundY = this.groundManager.groundLevel;
    previewGroups.forEach(g => {
      g.scale.setScalar(0.1);
      g.position.y = groundY - 1; // Start 1 unit below ground
      this.scene.add(g);
      
      // Start grow animation
      this.previewAnimations.set(g, {
        targetScale: 1.0,
        currentScale: 0.1,
        targetY: g.position.y + 1, // Rise to ground level
        currentY: g.position.y,
        isGrowing: true,
        speed: 2.0 // Animation speed
      });
    });
    
    this.previewMap.set(placeholder, previewGroups);
  }

  private animatePreviewSinkOut(placeholder: THREE.Group): void {
    const prev = this.previewMap.get(placeholder);
    if (!prev) return;
    
    // Start sink animation for each preview group
    prev.forEach(g => {
      this.previewAnimations.set(g, {
        targetScale: 0.1,
        currentScale: g.scale.x,
        targetY: this.groundManager.groundLevel - 1, // Sink below ground
        currentY: g.position.y,
        isGrowing: false,
        speed: 2.0
      });
    });
  }

  private updatePreviewAnimations(delta: number): void {
    this.previewAnimations.forEach((anim, group) => {
      // Update scale
      if (anim.isGrowing) {
        anim.currentScale = Math.min(anim.targetScale, anim.currentScale + anim.speed * delta);
      } else {
        anim.currentScale = Math.max(anim.targetScale, anim.currentScale - anim.speed * delta);
      }
      group.scale.setScalar(anim.currentScale);
      
      // Update Y position
      if (anim.isGrowing) {
        anim.currentY = Math.min(anim.targetY, anim.currentY + anim.speed * delta);
      } else {
        anim.currentY = Math.max(anim.targetY, anim.currentY - anim.speed * delta);
      }
      group.position.y = anim.currentY;

      // Check if animation completed
      const scaleDone = anim.isGrowing ? anim.currentScale >= anim.targetScale : anim.currentScale <= anim.targetScale;
      const yDone = anim.isGrowing ? anim.currentY >= anim.targetY : anim.currentY <= anim.targetY;

      if (scaleDone && yDone) {
        // Animation completed
        if (!anim.isGrowing) {
          // Remove sunken preview
          try {
            if (group.parent) group.parent.remove(group);
            else this.scene.remove(group);
          } catch (e) {
            // ignore
          }

          // Find and clean up preview map
          this.previewMap.forEach((groups, placeholder) => {
            const index = groups.indexOf(group);
            if (index !== -1) {
              groups.splice(index, 1);
              if (groups.length === 0) {
                this.previewMap.delete(placeholder);
              }
            }
            // ...existing code...
          });
        }
        this.previewAnimations.delete(group);
      }
    });
  }

    /**
     * Play a short mist + placeholder removal animation, then perform the actual placement after a small delay.
     * The mist consists of several white spheres that quickly appear (sharp scale up) and then fade/slowly shrink
     * and rise for ~1s. Placeholder quickly scales down while mist appears.
     */
    private performBuild(type: ObjectType, placeholder: THREE.Group): void {
      if (!this.buildZoneManager) return;

      // Get placeholder world position
      const worldPos = new THREE.Vector3();
      placeholder.getWorldPosition(worldPos);

      // Start mist + placeholder removal animation
      try {
        const cost = this.prices.get(type) || 0;
        if (this.money < cost) {
          this.buildMenuManager?.flashInsufficient(type);
          this.flashMoneyIcon();
          return;
        }
        this.money -= cost;
        this.updateMoneyDisplay();
      } catch (e) {
        console.warn('[Game] Error while checking/deducting money', e);
      }

    this.playMistOnPlaceholder(placeholder, worldPos);

    const PLACE_DELAY_MS = 300;
    setTimeout(() => {
        const updated = this.buildZoneManager!.setBuildingByPlaceholder(placeholder, type);
        if (!updated) {
          console.warn('[Game] Failed to update build zone for placeholder');
        }

        // If FENCE -> single object. Otherwise place 8 items arranged in 2 rows (4 per row).
  if (type === ObjectType.FENCE) {
          const res = this.objectsManager.cloneObject(type, worldPos, this.groundManager.groundLevel, 1);
          if (!res) {
            console.warn('[Game] Failed to clone object', type);
          } else {
            try {
              if (res.group) {
                res.group.rotation.y += Math.PI / 2;
                // Mark as fence for clicking
                res.group.userData.isFence = true;
                // Recompute animals movement bounds to be within the newly built fence
                try {
                  if (this.animalsManager) {
                    const bbox = new THREE.Box3().setFromObject(res.group);
                    const pad = 0.2;
                    const newBounds = {
                      min: new THREE.Vector3(bbox.min.x + pad, bbox.min.y, bbox.min.z + pad),
                      max: new THREE.Vector3(bbox.max.x - pad, bbox.max.y, bbox.max.z - pad)
                    };
                    this.animalsManager.setFenceBounds(newBounds);
                  }
                } catch (e) {
                  console.warn('[Game] Failed to update animals fence bounds', e);
                }
              }
            } catch (e) {
              console.warn('[Game] Failed to rotate placed object', e);
            }
          }
            // After placing a fence, show pointer 3 seconds later (first-time tutorial only)
            try {
              if (!this.fenceFingerSeen && res && res.group) {
                // Create fence finger sprite if not available
                if (!this.fenceFingerSprite) this.createFenceFinger();
                // schedule show after 3s
                this.fenceFingerTimerId = window.setTimeout(() => {
                  try { this.showFenceFingerForGroup(res.group); } catch (e) { console.warn('[Game] showFenceFinger error', e); }
                }, 3000);
              }
            } catch (e) {}
            // Create clickable collider for the fence area to allow clicking inside the fence's ground area
            try {
              if (res && res.group) {
                const bbox = new THREE.Box3().setFromObject(res.group);
                this.addClickableGroundColliderForBBox(`fence:${res.group.id}`, bbox, { clickableType: 'fence', fenceGroup: res.group, group: res.group });
              }
            } catch (e) {
              console.warn('[Game] Failed to create fence clickable collider', e);
            }
        } else {
          // Place 8 instances in 2 rows x 4 columns centered on placeholder
          const rows = 2;
          const cols = 4;
          const spacingX = 2.5; // increased spacing between items along X
          const spacingZ = 2.5; // increased spacing between rows along Z

          const startX = worldPos.x - ((cols - 1) * spacingX) / 2;
          const startZ = worldPos.z - ((rows - 1) * spacingZ) / 2;

          // Generate a stable patch id for this placement so ObjectsManager can group
          // these instances into a single logical patch (used for twitching when all
          // plants reach level 3).
          const patchId = `patch_${Date.now()}_${Math.floor(Math.random() * 1000)}`;

          for (let r = 0; r < rows; r++) {
            for (let c = 0; c < cols; c++) {
              const pos = new THREE.Vector3(
                startX + c * spacingX,
                worldPos.y,
                startZ + r * spacingZ
              );

              const inst = this.objectsManager.cloneObject(type, pos, this.groundManager.groundLevel, 1);
              if (!inst) {
                console.warn('[Game] Failed to clone object instance', type, r, c);
                continue;
              }
              try {
                // Mark this placed group with the patch id and register it with ObjectsManager
                if (inst.group) {
                  inst.group.userData.patchId = patchId;
                  try { this.objectsManager.assignGroupToPatch(inst.group, patchId); } catch (e) { /* ignore if not available */ }
                }
                if (inst.group) inst.group.rotation.y += Math.PI / 2;
                // Animate newly placed object as it appears in mist: faster and with back-out easing
                if (inst.group) this.startPlacementAnimation(inst.group);
              } catch (e) {
                console.warn('[Game] Failed to rotate placed object instance', e);
              }
            }
            // After placing patch groups, create a clickable collider that covers the patch so clicking ground inside it selects/hits the patch
            try {
              const patchSet = this.objectsManager.getPatchGroups(patchId);
              if (patchSet && patchSet.length > 0) {
                const paddedBox = new THREE.Box3();
                patchSet.forEach((g) => {
                  try { const gb = new THREE.Box3().setFromObject(g); paddedBox.union(gb); } catch (e) {}
                });
                if (!paddedBox.isEmpty()) {
                  this.addClickableGroundColliderForBBox(`patch:${patchId}`, paddedBox, { clickableType: 'patch', patchId });
                }
              }
            } catch (e) {
              console.warn('[Game] Failed to compute patch collider after placement', e);
            }
          }
        }
        if (type === ObjectType.AIRPLANE) {
          try {
            if (!this.airplaneModelGroup) {
              console.warn('[Game] Airplane model not yet loaded, cannot place airplane');
            } else {
              const cloned = this.airplaneModelGroup.clone(true);
              // Scale the airplane up by 10x
              cloned.scale.setScalar(10);
              // Position in the center of the game world
              const centerPos = new THREE.Vector3(0, this.groundManager.groundLevel, 0);
              // Calculate bounding box for Y correction (so it sits on ground)
              try {
                const box = new THREE.Box3().setFromObject(cloned);
                const minY = box.min.y;
                cloned.position.set(centerPos.x, centerPos.y - minY, centerPos.z);
              } catch (e) {
                cloned.position.copy(centerPos);
              }
              cloned.rotation.y = Math.PI / 14;
              this.scene.add(cloned);
              // Mark as placed airplane for potential future use
              try { cloned.userData = cloned.userData || {}; cloned.userData.type = 'airplane'; } catch (e) {}
              this.startPlacementAnimation(cloned);
              // Activate fish animation only once airplane is built
              try {
                  if (this.fishMesh && this.fishMoveParams && !this.fishActive) {
                    this.fishMesh.visible = true;
                    this.fishActive = true;
                    if (this.fishStartPos) this.fishMesh.position.copy(this.fishStartPos);
                    else this.fishMesh.position.set(0, this.groundManager.groundLevel + 9.15, 20);
                    if (this.fishUniforms) this.fishUniforms.time.value = 0;
                    try {
                      if (this.bgMusicMain && (this.bgMusicMain as any).isPlaying) {
                        try { this.bgMusicMain.stop(); } catch (e) { try { this.bgMusicMain.pause(); } catch (e) {} }
                      }
                      if (this.bgMusicPlane && !(this.bgMusicPlane as any).isPlaying) {
                        this.bgMusicPlane.play();
                      }
                      this.activeBg = 'plane';
                    } catch (e) { console.warn('[Game] Failed to switch to plane music', e); }
                  }
              } catch (e) {
                console.warn('[Game] Failed to activate fish', e);
              }
            }
          } catch (e) {
            console.warn('[Game] Failed to place airplane', e);
          }
        }
      }, PLACE_DELAY_MS);
    }

  // Back-out easing (overshoot then settle): t in [0,1]
  private easeBackOut(t: number): number {
    const c1 = 1.70158;
    const c3 = c1 + 1;
    const p = t - 1;
    return 1 + c3 * Math.pow(p, 3) + c1 * Math.pow(p, 2);
  }

  private startPlacementAnimation(group: THREE.Group): void {
    const groundY = this.groundManager.groundLevel;
    try {
      const baseScale = (group.scale && group.scale.x) ? group.scale.x : 1;
      group.scale.setScalar(0.1);
      // Start slightly below ground
      group.position.y = groundY - 1;

      this.placementAnimations.set(group, {
        elapsed: 0,
        duration: 0.25, // 2x faster than preview (preview ~0.5s equivalent)
        startScale: 0.1,
        targetScale: baseScale, // Use the group's current scale as target
        startY: groundY - 1,
        targetY: groundY
      });
    } catch (e) {}
  }

  private updatePlacementAnimations(delta: number): void {
    this.placementAnimations.forEach((anim, group) => {
      anim.elapsed += delta;
      const tRaw = Math.min(anim.elapsed / anim.duration, 1);
      const t = this.easeBackOut(tRaw);

      // Interpolate scale using backOut easing
      const scale = anim.startScale + (anim.targetScale - anim.startScale) * t;
      try { group.scale.setScalar(scale); } catch (e) {}

      // Y position: use ease-out quad for vertical rise
      const ty = anim.startY + (anim.targetY - anim.startY) * (1 - Math.pow(1 - tRaw, 2));
      try { group.position.y = ty; } catch (e) {}

      if (anim.elapsed >= anim.duration) {
        // Ensure final values
        try { group.scale.setScalar(anim.targetScale); group.position.y = anim.targetY; } catch (e) {}
        this.placementAnimations.delete(group);
      }
    });
  }

    // Create mist particles over the placeholder and animate the placeholder scale out.
    private playMistOnPlaceholder(placeholder: THREE.Group, worldPos: THREE.Vector3): void {
      const groundY = this.groundManager.groundLevel;
      const center = worldPos.clone();
      center.y = groundY;

      // Quick scale-down animation for placeholder
      try {
        const startScale = placeholder.scale.x || 1;
        this.placeholderRemovalAnims.set(placeholder, { progress: 0, duration: 0.25, startScale, targetScale: 0 });
        placeholder.userData.isBeingRemoved = true;
      } catch (e) {
        // ignore
      }

    // Create N small white spheres distributed across the placeholder area
  // Increase fog density and spread: previously 6x larger; now make it 2x denser and half the width (narrower)
  const N = 14 * 6 * 2; // 168 particles (2x denser than before)
  // Make the spread 2x narrower than the previous wide spread to concentrate the fog
  const radius = (2.4 * 6) * 0.4; // ~2.88 - narrower spread for denser fog
      const meshes: THREE.Mesh[] = [];

      for (let i = 0; i < N; i++) {
        const geo = new THREE.SphereGeometry(0.18 + Math.random() * 0.22, 8, 6);
        const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0 });
        const mesh = new THREE.Mesh(geo, mat);

        // start slightly below/at ground and random x/z offset
        const offsetX = (Math.random() * 2 - 1) * radius;
        const offsetZ = (Math.random() * 2 - 1) * radius/2;
        const startY = groundY - 0.2 + Math.random() * 0.1;
        mesh.position.set(center.x + offsetX, startY, center.z + offsetZ);

        // initial tiny scale
        mesh.scale.setScalar(0.05);

        this.scene.add(mesh);
        meshes.push(mesh);

        // store per-mesh mist data
        this.mistData.set(mesh, {
          startPos: new THREE.Vector3(mesh.position.x, mesh.position.y, mesh.position.z),
          startY,
          // Slightly larger peaks for a more dramatic mist without making each sphere huge
          peakScale: (0.9 + Math.random() * 1.2) * 1.15, // increased ~15%
          // Keep the mist visible a bit longer when it's bigger
          life: 1.0 * 0.8 * 2, // ~3.2 seconds total life (doubled)
          elapsed: 0,
          horizOffset: Math.random() * Math.PI * 2,
          rise: 0.6 + Math.random() * 0.6
        });
      }

      this.mistParticles.set(placeholder, meshes);
    }

    // Play a smaller harvest-style mist at arbitrary world positions (no placeholder removal)
    private playHarvestMistAtPositions(positions: THREE.Vector3[]): void {
      const groundY = this.groundManager.groundLevel;
      // We'll create a temporary key to group these particles for bookkeeping
      const key = new THREE.Group();
      const allMeshes: THREE.Mesh[] = [];

      positions.forEach((pos) => {
        const center = pos.clone();
        center.y = groundY;

        // fewer particles per plant for performance
        const N = 18;
        const radius = 1.2;

        for (let i = 0; i < N; i++) {
          const geo = new THREE.SphereGeometry(0.12 + Math.random() * 0.12, 8, 6);
          const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0 });
          const mesh = new THREE.Mesh(geo, mat);

          const offsetX = (Math.random() * 2 - 1) * radius;
          const offsetZ = (Math.random() * 2 - 1) * (radius * 0.6);
          const startY = groundY - 0.15 + Math.random() * 0.08;
          mesh.position.set(center.x + offsetX, startY, center.z + offsetZ);
          mesh.scale.setScalar(0.05);

          this.scene.add(mesh);
          allMeshes.push(mesh);

          this.mistData.set(mesh, {
            startPos: new THREE.Vector3(mesh.position.x, mesh.position.y, mesh.position.z),
            startY,
            peakScale: (0.8 + Math.random() * 1.0) * 1.05,
            life: 1.2 + Math.random() * 0.8,
            elapsed: 0,
            horizOffset: Math.random() * Math.PI * 2,
            rise: 0.4 + Math.random() * 0.4
          });
        }
      });

      this.mistParticles.set(key, allMeshes);
    }

    // Play money particles animation at positions (sprites rising and fading)
    private playMoneyParticles(positions: THREE.Vector3[]): void {
      const textureLoader = new THREE.TextureLoader();
      const moneyTexture = textureLoader.load(moneyImg); // Assuming moneyImg is imported

      positions.forEach((pos) => {
        // Create a few sprites per position
        const numSprites = 3 + Math.floor(Math.random() * 3); // 3-5 sprites
        for (let i = 0; i < numSprites; i++) {
          const spriteMaterial = new THREE.SpriteMaterial({ map: moneyTexture, transparent: true, opacity: 1 });
          const sprite = new THREE.Sprite(spriteMaterial);

          // Start at ground level with random offset
          const offsetX = (Math.random() - 0.5) * 2;
          const offsetZ = (Math.random() - 0.5) * 2;
          sprite.position.set(pos.x + offsetX, this.groundManager.groundLevel + 0.5, pos.z + offsetZ);

          // Random scale
          const scale = 0.5 + Math.random() * 0.5;
          sprite.scale.set(scale, scale, 1);

          this.scene.add(sprite);

          // Animate: rise up and fade out over 500ms
          this.moneyParticles.set(sprite, {
            startY: sprite.position.y,
            elapsed: 0,
            duration: 0.5
          });
        }
      });
    }

    // Update mist particles and placeholder removal animations
    private updateMist(delta: number): void {
      // Update placeholder removal animations
      this.placeholderRemovalAnims.forEach((anim, placeholder) => {
        anim.progress += delta;
        const t = Math.min(anim.progress / anim.duration, 1);
        // ease-in cubic for quick pop-out
        const eased = 1 - Math.pow(1 - t, 3);
        const s = anim.startScale + (anim.targetScale - anim.startScale) * eased;
        try { placeholder.scale.setScalar(s); } catch (e) {}

        if (t >= 1) {
          // hide placeholder visually
          try { placeholder.visible = false; } catch (e) {}
          this.placeholderRemovalAnims.delete(placeholder);
          try { this.removeClickableGroundCollider(`placeholder:${placeholder.id}`); } catch (e) {}
        }
      });

      // Update mist particle meshes
      this.mistData.forEach((data, mesh) => {
        data.elapsed += delta;
        const t = Math.min(data.elapsed / data.life, 1);

        // phases: quick pop (first 0.15s) then slow fade/settle
        const popDur = 0.15;
        let opacity = 0;
        let scale = 0.05;
        if (data.elapsed <= popDur) {
          // sharp increase
          const tt = data.elapsed / popDur;
          const pe = 1 - Math.pow(1 - tt, 3); // ease-out-cubic
          scale = data.peakScale * (0.3 + 0.7 * pe);
          opacity = 0.9 * pe;
        } else {
          // slow fade out and shrink
          const tt = (data.elapsed - popDur) / (data.life - popDur);
          const fe = 1 - Math.pow(1 - tt, 2); // ease-out-quad
          scale = data.peakScale * (1 - 0.6 * fe);
          opacity = 0.9 * (1 - fe);
        }

        // vertical rise with slight horizontal sway (diminishing over time)
        const riseT = 1 - Math.pow(1 - t, 2);
        const newY = data.startY + data.rise * riseT;
        const sway = Math.sin(data.elapsed * 8 + data.horizOffset) * (0.12 * (1 - t));
        mesh.position.set(data.startPos.x + sway, newY, data.startPos.z);

        // apply scale and opacity
        mesh.scale.setScalar(scale);
        const mat = mesh.material as THREE.Material & { opacity?: number };
        if (mat && (mat as any).opacity !== undefined) {
          (mat as any).opacity = opacity;
        }

        // When done remove
        if (data.elapsed >= data.life) {
          try { if (mesh.parent) mesh.parent.remove(mesh); else this.scene.remove(mesh); } catch (e) {}
          this.mistData.delete(mesh);

          // Also remove from any mistParticles arrays
          this.mistParticles.forEach((arr, placeholder) => {
            const idx = arr.indexOf(mesh);
            if (idx !== -1) {
              arr.splice(idx, 1);
              if (arr.length === 0) this.mistParticles.delete(placeholder);
            }
          });
        }
      });

      // Update money particles (rise and fade)
      this.moneyParticles.forEach((data, sprite) => {
        data.elapsed += delta;
        const t = Math.min(data.elapsed / data.duration, 1);

        // Rise up
        sprite.position.y = data.startY + t * 2; // Rise 2 units

        // Fade out
        const mat = sprite.material as THREE.SpriteMaterial;
        if (mat) mat.opacity = 1 - t;

        // Remove when done
        if (t >= 1) {
          try { if (sprite.parent) sprite.parent.remove(sprite); else this.scene.remove(sprite); } catch (e) {}
          this.moneyParticles.delete(sprite);
        }
      });
    }


  private update(): void {
    const delta = this.clock.getDelta();

    // Intro animation
    const wasIntroCompleted = this.cameraController['introCompleted'];
    const isIntroPlaying = this.cameraController.updateIntro(delta);
    const nowIntroCompleted = this.cameraController['introCompleted'];
    
    // Update custom camera animation (to placeholder)
    const isCustomAnimPlaying = this.cameraController.updateCustomAnimation(delta);
    
    if (!wasIntroCompleted && nowIntroCompleted && this.buildZoneManager) {
      this.buildZoneManager.startFirstPlaceholderAnimation();
      this.showFarmer();
    }
    
    // Fade from black to scene background during intro
    if (isIntroPlaying) {
      const t = Math.min(this.cameraController['introProgress'] / this.cameraController['introDuration'], 1);
      const eased = 1 - Math.pow(1 - t, 3);
      const bgColor = new THREE.Color(0x000000).lerp(new THREE.Color(0x87ceeb), eased);
      this.scene.background = bgColor;
    } else {
      // After intro, sync background color with sun transition
      const sunProgress = this.skyManager.getSunTransitionProgress();
      const dayColor = new THREE.Color(0x87ceeb); // Sky blue
      const nightColor = new THREE.Color(0x0a0a1e); // Dark night blue
      const currentBg = new THREE.Color().lerpColors(dayColor, nightColor, sunProgress);
      this.scene.background = currentBg;
      
      // Update night overlay opacity based on sun transition
      if (this.nightOverlay) {
        this.nightOverlay.style.opacity = sunProgress.toString();
      }
    }

    this.objectsManager.update(delta);
    
    this.skyManager.update(delta);
    
    if (this.animalsManager) {
      this.animalsManager.update(delta);
    }
    
    if (this.buildZoneManager) {
      this.buildZoneManager.update(delta);
    }

    if (this.buildMenuManager) {
      this.buildMenuManager.updateFingerHint(delta);
    }

    if (this.fishUniforms && this.fishActive) {
      this.fishUniforms.time.value += delta;
    }

  if (this.fishMesh && this.fishMoveParams && this.fishActive) {
      const p = this.fishMesh.position;
      // move forward along -Z
      p.z -= this.fishMoveParams.forwardSpeed * delta;

      // lateral movement: based on world Z coordinate and time to create a traveling sine wave
  const t = this.fishUniforms ? this.fishUniforms.time.value : this.clock.getElapsedTime();
      const lateral = this.fishMoveParams.lateralAmplitude * Math.sin(this.fishMoveParams.lateralFrequency * (p.z) + t * 1.8);
      p.x = lateral;

      // Reset position if the fish goes too far (loop back to center)
      if (Math.abs(p.z) > this.fishMoveParams.maxDistance) {
        p.z = 0; // reset to center
      }
    }

  this.updatePreviewAnimations(delta);
  this.updatePlacementAnimations(delta);
  this.updateMist(delta);

  // Update harvest finger (if visible)
    try {
      if (this.harvestFingerSprite && this.harvestFingerVisible && this.harvestTargetPatchId) {
        this.harvestFingerAnim += delta;
        const groups = this.objectsManager.getPatchGroups(this.harvestTargetPatchId);
        if (!groups || groups.length === 0) {
          this.hideHarvestFinger();
        } else {
          const center = new THREE.Vector3(0, 0, 0);
          groups.forEach((g) => { const p = new THREE.Vector3(); g.getWorldPosition(p); center.add(p); });
          center.divideScalar(groups.length);
          this.harvestFingerAnim = this.animateWorldFinger(this.harvestFingerSprite, center, this.harvestFingerAnim, delta);
          try { (this.harvestFingerSprite.material as any).opacity = 1.0; } catch (e) {}
        }
      }
    } catch (e) {}

    // Update camera controls (only when not animating)
    if (!isIntroPlaying && !isCustomAnimPlaying) {
      this.cameraController.update();
    }

    // Update fence finger (if visible or in fading state)
    try {
      if (this.fenceFingerSprite) {
        if (this.fenceFingerFading) {
          // Update fade progress
          this.fenceFingerFadeElapsed += delta;
          const p = Math.min(1, this.fenceFingerFadeElapsed / this.fenceFingerFadeDuration);
          const op = 1 - p;
          try { (this.fenceFingerSprite.material as any).opacity = op; } catch (e) {}
          if (p >= 1) {
            // Completed fade, hide and mark seen
            try { this.fenceFingerSprite.visible = false; } catch (e) {}
            this.fenceFingerVisible = false;
            this.fenceFingerFading = false;
            this.fenceFingerSeen = true;
            if (this.fenceFingerTimerId) { try { clearTimeout(this.fenceFingerTimerId); } catch (e) {} this.fenceFingerTimerId = null; }
            this.fenceTargetGroup = null;
          }
        } else if (this.fenceFingerVisible && this.fenceTargetGroup) {
          this.fenceFingerAnim += delta;
          const center = new THREE.Vector3();
          this.fenceTargetGroup.getWorldPosition(center);
          this.fenceFingerAnim = this.animateWorldFinger(this.fenceFingerSprite, center, this.fenceFingerAnim, delta);
          try { (this.fenceFingerSprite.material as any).opacity = 1.0; } catch (e) {}
        }
      }
    } catch (e) {}
  }

  private showFarmer(): void {
    if (this.farmerHintVisible || !this.farmerHintContainer || !this.farmerFaceImg || !this.farmerTextDiv) return;
    this.farmerHintVisible = true;
    this.farmerHintContainer.style.display = 'flex';
    this.farmerCurrentFaceIndex = 0; // Reset to first face
    this.farmerFaceImg.src = this.farmerFaces[this.farmerCurrentFaceIndex];
    this.farmerTextDiv.textContent = '';
    // Start typing text
    this.typeText('Howdy! Welcome to your farm. I gotta run, so listen: The Lord loves a hard worker! Pick a plot and let\'s get building! Yeehaw!');
    // Start face changing
    this.changeFarmerFaceRandomly();
    // Note: Farmer stays visible after speaking, no auto-hide timeout
  }

  private typeText(fullText: string): void {
    if (!this.farmerTextDiv) return;
    let index = 0;
    this.farmerTextDiv.textContent = '';
    const typeNextChar = () => {
      if (index < fullText.length) {
        const char = fullText[index];
        this.farmerTextDiv!.textContent += char;
        index++;
  const delay = char === ' ' ? 37 : 12 + Math.random() * 13; // ~12-25ms for chars, ~37ms for spaces (2x faster)
        this.farmerTypeTimerId = window.setTimeout(typeNextChar, delay);
      } else {
        // Typing finished: stop face animation and reset to idle face
        if (this.farmerFaceChangeTimerId) {
          clearTimeout(this.farmerFaceChangeTimerId);
          this.farmerFaceChangeTimerId = null;
        }
        if (this.farmerFaceImg) {
          this.farmerFaceImg.src = farmer0Img;
        }
      }
    };
    typeNextChar();
  }

  private changeFarmerFaceRandomly(): void {
    const changeFace = () => {
      this.farmerCurrentFaceIndex = (this.farmerCurrentFaceIndex + 1) % this.farmerFaces.length;
      if (this.farmerFaceImg) {
        this.farmerFaceImg.src = this.farmerFaces[this.farmerCurrentFaceIndex];
      }
  // 500-1500ms base, previously reduced by /8; now make it 3x faster: /24 total
  const delay = (500 + Math.random() * 1000) / 24; // ~20.8-62.5ms (3x faster than previous)
      this.farmerFaceChangeTimerId = window.setTimeout(changeFace, delay);
    };
    changeFace();
  }

  private updateFarmerText(newText: string): void {
    if (!this.farmerHintVisible || !this.farmerTextDiv) return;
    
    // Stop current typing if in progress
    if (this.farmerTypeTimerId) {
      clearTimeout(this.farmerTypeTimerId);
      this.farmerTypeTimerId = null;
    }
    
    // Stop current face animation
    if (this.farmerFaceChangeTimerId) {
      clearTimeout(this.farmerFaceChangeTimerId);
      this.farmerFaceChangeTimerId = null;
    }
    
    // Reset to first face
    this.farmerCurrentFaceIndex = 0;
    if (this.farmerFaceImg) {
      this.farmerFaceImg.src = this.farmerFaces[this.farmerCurrentFaceIndex];
    }
    
    // Start new typing
    this.typeText(newText);
    
    // Start new face animation
    this.changeFarmerFaceRandomly();
  }

  private animate(): void {
    requestAnimationFrame(() => this.animate());

    if (!this.isPaused) this.update();

    this.renderer.render(this.scene, this.cameraController.camera);
  }

  public resize(width: number, height: number): void {
    this.uiContainer.style.width = `${width}px`;
    this.uiContainer.style.height = `${height}px`;

    const scaleX = width / 320;
    const scaleY = height / 480;
    const scale = Math.min(scaleX, scaleY); // Use smaller scale to fit both dimensions

    this.uiContainer.style.transform = `scale(${scale})`;

    // Note: farmer hint is positioned fixed and not scaled to keep it readable

    // Update build menu UI scale for finger hints
    if (this.buildMenuManager) {
      this.buildMenuManager.setUIScale(scale);
    }

    this.cameraController.resize(width, height);

    this.renderer.setSize(width, height);
  }

  public pause(): void {
    this.isPaused = true;
    if (this.animalsManager) {
      this.animalsManager.setPaused(true);
    }
    try {
      if (this.activeBg === 'plane') {
        if (this.bgMusicPlane && (this.bgMusicPlane as any).isPlaying) {
          this.bgMusicPlane.pause();
        }
      } else {
        if (this.bgMusicMain && (this.bgMusicMain as any).isPlaying) {
          this.bgMusicMain.pause();
        }
      }
    } catch (e) {
      console.warn('[Game] Failed to pause background music', e);
    }
  }

  public resume(): void {
    this.isPaused = false;
    if (this.animalsManager) {
      this.animalsManager.setPaused(false);
    }
    try {
      if (this.activeBg === 'plane') {
        if (this.bgMusicPlane && !(this.bgMusicPlane as any).isPlaying) {
          this.bgMusicPlane.play();
        }
      } else {
        if (this.bgMusicMain && !(this.bgMusicMain as any).isPlaying) {
          this.bgMusicMain.play();
        }
      }
    } catch (e) {
      console.warn('[Game] Failed to resume background music', e);
    }
  }

  public volume(value: number): void {
    // Handle volume change
  }

  private updateMoneyDisplay(): void {
    try {
      if (this.moneyAmountEl) this.moneyAmountEl.textContent = `$${this.money}`;
    } catch (e) {
      console.warn('[Game] Failed to update money display', e);
    }
  }

  private flashMoneyIcon(): void {
    try {
      if (!this.moneyContainer) return;
      const el = this.moneyContainer;
      const originalBg = el.style.background;
      const flashes = 3;
      for (let i = 0; i < flashes; i++) {
        setTimeout(() => { el.style.background = '#ffecec'; }, i * 250);
        setTimeout(() => { el.style.background = originalBg; }, i * 250 + 120);
      }
    } catch (e) {
      console.warn('[Game] Failed to flash money icon', e);
    }
  }

  public finish(): void {
    this.cameraController.dispose();
    this.groundManager.dispose();
    this.objectsManager.dispose();
    this.skyManager.dispose();
    if (this.animalsManager) {
      this.animalsManager.dispose();
    }
    if (this.buildZoneManager) {
      this.buildZoneManager.dispose();
    }
    // Dispose fish resources
    try {
      // Dispose audio
      try {
        if (this.bgMusicMain) {
          try { if ((this.bgMusicMain as any).isPlaying) this.bgMusicMain.stop(); } catch (e) {}
          try { this.bgMusicMain.disconnect(); } catch (e) {}
          this.bgMusicMain = null;
        }
      } catch (e) {}
      try {
        if (this.bgMusicPlane) {
          try { if ((this.bgMusicPlane as any).isPlaying) this.bgMusicPlane.stop(); } catch (e) {}
          try { this.bgMusicPlane.disconnect(); } catch (e) {}
          this.bgMusicPlane = null;
        }
      } catch (e) {}
      if (this.fishMesh) {
        try { this.scene.remove(this.fishMesh); } catch (e) {}
        const mat = this.fishMesh.material as any;
        if (mat && mat.uniforms && mat.uniforms.map && mat.uniforms.map.value) {
          try { mat.uniforms.map.value.dispose(); } catch (e) {}
        }
        try { this.fishMesh.geometry.dispose(); } catch (e) {}
        try { if (mat) mat.dispose(); } catch (e) {}
        this.fishMesh = null;
      }
    } catch (e) {}
  }
}
