import * as THREE from 'three';
import * as BufferGeometryUtils from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export class SkyManager {
  private scene: THREE.Scene;
  private sun: THREE.Mesh | null = null;
  private moon: THREE.Mesh | null = null; // Moon object
  private moonLight: THREE.DirectionalLight | null = null; // Moon light (night only)
  private sunLight: THREE.DirectionalLight | null = null;
  private mainLight: THREE.DirectionalLight | null = null; // New main directional light for sharp shadows
  private ambientLight: THREE.AmbientLight | null = null;
  private clouds: THREE.Group;
  private cloudMeshes: THREE.Mesh[] = [];
  private cirrusClouds: THREE.Mesh[] = [];
  private stormClouds: THREE.Mesh[] = [];
  private isNightMode: boolean = false;
  
  // Sun animation properties
  private sunDayPosition: THREE.Vector3 = new THREE.Vector3(-90, 98, -260);
  private sunNightPosition: THREE.Vector3 = new THREE.Vector3(-90, -50, -260); // Below horizon
  
  // Moon animation properties (opposite side of sun)
  private moonDayPosition: THREE.Vector3 = new THREE.Vector3(90, -50, -260); // Below horizon during day
  private moonNightPosition: THREE.Vector3 = new THREE.Vector3(-30, 50, -260); // Above horizon at night
  
  // Main light positions (follows sun at 20% distance)
  private mainLightDayPosition: THREE.Vector3 = new THREE.Vector3(-18, 19.6, -52); // 20% to day sun
  private mainLightNightPosition: THREE.Vector3 = new THREE.Vector3(-18, -10, -52); // 20% to night sun (lowered)
  
  private sunTransitionProgress: number = 0;
  private sunTransitionSpeed: number = 0.8;
  private targetNightMode: boolean = false;

  constructor(scene: THREE.Scene) {
    this.scene = scene;
    this.clouds = new THREE.Group();
  }

  public create(): void {
    this.createAmbientLight();
    this.createSun();
    this.createMoon();
    this.createMainLight();
    this.createClouds();
    this.createCirrusClouds();
    this.createStormClouds();
  }

  private createAmbientLight(): void {
    // Add soft ambient light for overall scene illumination
    this.ambientLight = new THREE.AmbientLight(0xffffff, 0.6); // Soft white light
    this.scene.add(this.ambientLight);
  }

  private createSun(): void {
    // Create sun sphere with glow effect - 2x larger (11.2 * 2 = 22.4)
    const sunGeometry = new THREE.SphereGeometry(22.4, 32, 32);
    const sunMaterial = new THREE.MeshStandardMaterial({ 
      color: 0xffff00,
      emissive: 0xffaa00,
      emissiveIntensity: 2.0, // 2x brightness (1.0 * 2)
      roughness: 0.0,
      metalness: 0.0
    });
    
    this.sun = new THREE.Mesh(sunGeometry, sunMaterial);
    
    // Position sun 2x farther, Y lowered by 20% (160 * 0.8 = 128)
    this.sun.position.set(-90, 98, -260);
    
    this.scene.add(this.sun);
    
    // Add directional light from sun position - 2x brightness (1.5 * 2 = 3.0)
    this.sunLight = new THREE.DirectionalLight(0xfff4e6, 3.0); // Warm sunlight
    this.sunLight.position.copy(this.sun.position);
    this.sunLight.target.position.set(0, 0, 0); // Point towards scene center
    
    // Enable shadows
    this.sunLight.castShadow = true;
    
    // Configure shadow properties
    this.sunLight.shadow.mapSize.width = 2048;
    this.sunLight.shadow.mapSize.height = 2048;
    this.sunLight.shadow.camera.near = 0.5;
    this.sunLight.shadow.camera.far = 300;
    
    // Shadow camera bounds - focus on ground area, not clouds
    const shadowSize = 60;
    this.sunLight.shadow.camera.left = -shadowSize;
    this.sunLight.shadow.camera.right = shadowSize;
    this.sunLight.shadow.camera.top = shadowSize;
    this.sunLight.shadow.camera.bottom = -shadowSize;
    
    // Softer shadows
    this.sunLight.shadow.bias = -0.001;
    
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);
  }

  private createMoon(): void {
    // Create moon sphere with subtle glow
    const moonGeometry = new THREE.SphereGeometry(18, 32, 32); // Slightly smaller than sun
    const moonMaterial = new THREE.MeshStandardMaterial({ 
      color: 0xccccee, // Pale blue-white
      emissive: 0x6666aa,
      emissiveIntensity: 0.5,
      roughness: 0.8,
      metalness: 0.1
    });
    
    this.moon = new THREE.Mesh(moonGeometry, moonMaterial);
    
    // Start below horizon (opposite side from sun)
    this.moon.position.copy(this.moonDayPosition);
    
    this.scene.add(this.moon);
    
    // Create moon light (directional light from moon)
    this.moonLight = new THREE.DirectionalLight(0xaaddff, 0); // Cool blue moonlight, starts at 0
    this.moonLight.position.copy(this.moon.position);
    this.moonLight.target.position.set(0, 0, 0); // Point towards scene center
    
    // Enable shadows for moonlight
    this.moonLight.castShadow = true;
    
    // Configure shadow properties
    this.moonLight.shadow.mapSize.width = 2048;
    this.moonLight.shadow.mapSize.height = 2048;
    this.moonLight.shadow.camera.near = 0.5;
    this.moonLight.shadow.camera.far = 400;
    
    // Shadow camera bounds - focus on play area
    const shadowSize = 50;
    this.moonLight.shadow.camera.left = -shadowSize;
    this.moonLight.shadow.camera.right = shadowSize;
    this.moonLight.shadow.camera.top = shadowSize;
    this.moonLight.shadow.camera.bottom = -shadowSize;
    
    // Shadows settings
    this.moonLight.shadow.bias = -0.001;
    
    this.scene.add(this.moonLight);
    this.scene.add(this.moonLight.target);
  }

  private createMainLight(): void {
    // Create main directional light at 20% distance from center to sun
    // Sun position: (-90, 98, -260)
    // Center: (0, 0, 0)
    // 20% of way to sun: (0, 0, 0) + 0.2 * (-90, 98, -260) = (-18, 19.6, -52)
    const lightPosition = new THREE.Vector3(-18, 19.6, -52);
    
    this.mainLight = new THREE.DirectionalLight(0xffffff, 2.5); // Bright white light
    this.mainLight.position.copy(lightPosition);
    this.mainLight.target.position.set(0, 0, 0); // Point to center of play area
    
    // Enable sharp shadows
    this.mainLight.castShadow = true;
    
    // Configure shadow properties for sharp shadows
    this.mainLight.shadow.mapSize.width = 4096;  // Higher resolution for sharper shadows
    this.mainLight.shadow.mapSize.height = 4096;
    this.mainLight.shadow.camera.near = 1;
    this.mainLight.shadow.camera.far = 100;
    
    // Shadow camera bounds focused on play area
    const shadowSize = 30; // Cover main play area
    this.mainLight.shadow.camera.left = -shadowSize;
    this.mainLight.shadow.camera.right = shadowSize;
    this.mainLight.shadow.camera.top = shadowSize;
    this.mainLight.shadow.camera.bottom = -shadowSize;
    
    // Sharp shadows - no bias/radius for hard edges
    this.mainLight.shadow.bias = 0;
    this.mainLight.shadow.radius = 1; // Hard shadows
    
    this.scene.add(this.mainLight);
    this.scene.add(this.mainLight.target);
  }

  private createClouds(): void {
    // Reduced cloud count by 3x, increased scale by 5x
    const cloudPositions = [
      // Left side clouds - 5x larger scale
      { x: -60, y: 64, z: -100, scale: 6.0 },  // 1.2 * 5
      { x: -80, y: 56, z: -130, scale: 5.5 },  // 1.1 * 5
      
      // Center clouds - 5x larger scale
      { x: -20, y: 72, z: -120, scale: 4.0 },  // 0.8 * 5
      { x: 0, y: 83.2, z: -140, scale: 5.5 },  // 1.1 * 5
      { x: -5, y: 64, z: -105, scale: 6.0 },   // 1.2 * 5
      
      // Right side clouds - 5x larger scale
      { x: 50, y: 67.2, z: -95, scale: 4.5 },  // 0.9 * 5
      { x: 70, y: 80, z: -115, scale: 6.5 },   // 1.3 * 5
      { x: 80, y: 64, z: -135, scale: 4.75 }   // 0.95 * 5
    ];

    cloudPositions.forEach((pos, index) => {
      const cloud = this.createCloud();
      cloud.position.set(pos.x, pos.y, pos.z);
      cloud.scale.setScalar(pos.scale);
      
      // Disable shadows for clouds (performance)
      cloud.castShadow = false;
      cloud.receiveShadow = false;
      
      this.clouds.add(cloud);
      this.cloudMeshes.push(cloud);
    });

    this.scene.add(this.clouds);
    this.cloneCloudsInRing();
  }

  private cloneCloudsInRing(): void {
    // Clone all existing clouds (cumulus and cirrus) around Y axis
    const originalClouds = [...this.cloudMeshes, ...this.cirrusClouds];
    const clonedClouds: THREE.Mesh[] = [];
    
    originalClouds.forEach((cloud) => {
      // Get original position
      const originalPos = cloud.position.clone();
      
      // Calculate distance from center (0, 0) in XZ plane
      const radius = Math.sqrt(originalPos.x * originalPos.x + originalPos.z * originalPos.z);
      
      // Calculate original angle
      const originalAngle = Math.atan2(originalPos.z, originalPos.x);
      
      // Create clones at 90°, 180°, 270° (PI/2, PI, 3*PI/2)
      const angles = [Math.PI / 2, Math.PI, (3 * Math.PI) / 2];
      
      angles.forEach((angleOffset) => {
        const newAngle = originalAngle + angleOffset;
        
        // Calculate new position on the ring
        const newX = radius * Math.cos(newAngle);
        const newZ = radius * Math.sin(newAngle);
        
        // Clone the cloud
        const clonedCloud = cloud.clone();
        clonedCloud.position.set(newX, originalPos.y, newZ);
        
        // Rotate cloud to face outward from center
        clonedCloud.rotation.y = cloud.rotation.y + angleOffset;
        
        this.clouds.add(clonedCloud);
        clonedClouds.push(clonedCloud);
      });
    });
    
    // Add clones to appropriate arrays for animation
    clonedClouds.forEach((cloud) => {
      // Check if it's a cirrus cloud by opacity, or storm cloud by color
      const material = cloud.material as THREE.MeshBasicMaterial;
      if (material.opacity === 0.6) {
        this.cirrusClouds.push(cloud);
      } else if (material.color.getHex() === 0xe8e8e8) {
        this.stormClouds.push(cloud);
      } else {
        this.cloudMeshes.push(cloud);
      }
    });
    
  }

  private createCloud(): THREE.Mesh {
    // Create fluffy cloud using merged spheres
    const cloudGeometry = new THREE.BufferGeometry();
    const cloudMaterial = new THREE.MeshBasicMaterial({ 
      color: 0xffffff,
      transparent: true,
      opacity: 0.8
    });

    // Create cloud shape with multiple spheres (2x more elements)
    const sphereGeometries: THREE.SphereGeometry[] = [];
    
    // Main cloud body with 2x more spheres (12 instead of 6)
    const positions = [
      { x: 0, y: 0, z: 0, radius: 3 },
      { x: 2.5, y: 0.5, z: 0, radius: 2.5 },
      { x: -2.5, y: 0.3, z: 0, radius: 2.3 },
      { x: 1, y: 1.5, z: 0, radius: 2 },
      { x: -1.5, y: 1.2, z: 0, radius: 1.8 },
      { x: 0, y: -0.5, z: 0.5, radius: 2.2 },
      // Additional 6 spheres
      { x: 3.5, y: -0.3, z: 0, radius: 2.1 },
      { x: -3.2, y: -0.5, z: 0, radius: 2.0 },
      { x: 0.5, y: 2.0, z: 0.3, radius: 1.5 },
      { x: -2.0, y: 1.8, z: -0.2, radius: 1.6 },
      { x: 1.8, y: -0.8, z: 0.5, radius: 1.9 },
      { x: -1.0, y: -0.7, z: -0.3, radius: 1.7 }
    ];

    positions.forEach(pos => {
      const sphere = new THREE.SphereGeometry(pos.radius, 16, 16);
      sphere.translate(pos.x, pos.y, pos.z);
      sphereGeometries.push(sphere);
    });

    // Merge geometries
    const mergedGeometry = BufferGeometryUtils.mergeGeometries(sphereGeometries);
    
    const cloud = new THREE.Mesh(mergedGeometry, cloudMaterial);
    
    return cloud;
  }

  private createCirrusClouds(): void {
    // Cirrus clouds (feathery clouds) appear only near the horizon
    // They are thin, wispy, and elongated, positioned far back
    // Y positions lowered by 1.4x (divided by 1.4)
    const cirrusPositions = [
      // Very distant, near horizon line (Z < -150, Y lower than cumulus)
      { x: -120, y: 32.14, z: -220, scale: 1.5, rotation: 0.1 },
      { x: -80, y: 34.29, z: -240, scale: 1.3, rotation: -0.05 },
      { x: -150, y: 30, z: -200, scale: 1.8, rotation: 0.15 },
      { x: 0, y: 35.71, z: -230, scale: 1.6, rotation: 0 },
      { x: 80, y: 33.57, z: -210, scale: 1.4, rotation: -0.1 },
      { x: 120, y: 34.29, z: -250, scale: 1.7, rotation: 0.08 },
      { x: 150, y: 32.86, z: -225, scale: 1.5, rotation: -0.12 },
      { x: -40, y: 30.71, z: -260, scale: 1.2, rotation: 0.05 },
      { x: 40, y: 35, z: -245, scale: 1.35, rotation: -0.08 },
      // Additional cirrus clouds
      { x: -100, y: 31.43, z: -270, scale: 1.4, rotation: 0.12 },
      { x: 100, y: 33, z: -235, scale: 1.55, rotation: -0.15 },
      { x: -130, y: 34.5, z: -215, scale: 1.25, rotation: 0.08 },
      { x: 130, y: 32, z: -255, scale: 1.65, rotation: -0.1 },
      { x: -60, y: 30.5, z: -280, scale: 1.3, rotation: 0.2 },
      { x: 60, y: 35.5, z: -220, scale: 1.45, rotation: -0.18 },
      { x: -170, y: 31.8, z: -240, scale: 1.5, rotation: 0.15 },
      { x: 170, y: 33.8, z: -265, scale: 1.35, rotation: -0.12 },
      { x: -20, y: 32.5, z: -290, scale: 1.1, rotation: 0.05 },
      { x: 20, y: 34.8, z: -215, scale: 1.2, rotation: -0.08 }
    ];

    cirrusPositions.forEach((pos) => {
      const cirrus = this.createCirrusCloud();
      cirrus.position.set(pos.x, pos.y, pos.z);
      cirrus.scale.set(pos.scale * 1.5, pos.scale * 0.3, pos.scale); // Elongated horizontally, flat
      cirrus.rotation.y = pos.rotation; // Slight rotation for variety
      
      this.clouds.add(cirrus);
      this.cirrusClouds.push(cirrus);
    });

  }

  private createCirrusCloud(): THREE.Mesh {
    // Cirrus clouds are thin and wispy, made with elongated stretched geometry
    const cirrusGeometry = new THREE.BufferGeometry();
    const cirrusMaterial = new THREE.MeshBasicMaterial({ 
      color: 0xffffff,
      transparent: true,
      opacity: 0.6, // More transparent than cumulus
      side: THREE.DoubleSide
    });

    // Create wispy shape with stretched ellipsoids
    const ellipsoidGeometries: THREE.SphereGeometry[] = [];
    
    // Elongated cloud body with fewer, stretched elements
    const positions = [
      { x: 0, y: 0, z: 0, sx: 8, sy: 0.4, sz: 1 },
      { x: 6, y: 0.2, z: 0.3, sx: 5, sy: 0.3, sz: 0.8 },
      { x: -6, y: -0.1, z: -0.2, sx: 5, sy: 0.35, sz: 0.9 },
      { x: 10, y: 0.1, z: 0, sx: 3, sy: 0.25, sz: 0.7 },
      { x: -9, y: 0.15, z: 0.1, sx: 3.5, sy: 0.28, sz: 0.75 },
      { x: 3, y: -0.2, z: 0.5, sx: 4, sy: 0.3, sz: 0.6 },
      { x: -3, y: 0.25, z: -0.3, sx: 4.5, sy: 0.32, sz: 0.65 }
    ];

    positions.forEach(pos => {
      const sphere = new THREE.SphereGeometry(1, 8, 8);
      sphere.scale(pos.sx, pos.sy, pos.sz); // Stretch horizontally
      sphere.translate(pos.x, pos.y, pos.z);
      ellipsoidGeometries.push(sphere);
    });

    // Merge geometries
    const mergedGeometry = BufferGeometryUtils.mergeGeometries(ellipsoidGeometries);
    
    const cirrus = new THREE.Mesh(mergedGeometry, cirrusMaterial);
    
    return cirrus;
  }

  private createStormClouds(): void {
    // Large storm clouds (big cumulonimbus) - volume equal to 100 normal clouds
    // Positioned in dramatic locations
    const stormPositions = [
      { x: -200, y: 90, z: -180, scale: 9.0 }, // 2x scale: 4.5 * 2
      { x: 180, y: 85, z: -200, scale: 8.4 }   // 2x scale: 4.2 * 2
      // Removed third storm cloud to reduce count by half
    ];

    stormPositions.forEach((pos) => {
      const storm = this.createStormCloud();
      storm.position.set(pos.x, pos.y, pos.z);
      storm.scale.setScalar(pos.scale);
      
      // Disable shadows for storm clouds (performance)
      storm.castShadow = false;
      storm.receiveShadow = false;
      
      this.clouds.add(storm);
      this.stormClouds.push(storm);
    });

  }

  private createStormCloud(): THREE.Mesh {
    // Create massive storm cloud with 100x volume of normal cloud
    // Using many large spheres to create towering cumulus structure
    const stormMaterial = new THREE.MeshBasicMaterial({ 
      color: 0xe8e8e8, // Slightly darker than normal clouds
      transparent: true,
      opacity: 0.85
    });

    const sphereGeometries: THREE.SphereGeometry[] = [];
    
    // Create towering cloud structure with ~100 spheres
    // Bottom layer (20 spheres)
    for (let i = 0; i < 20; i++) {
      const angle = (i / 20) * Math.PI * 2;
      const radius = 8 + Math.random() * 4;
      const x = Math.cos(angle) * radius;
      const z = Math.sin(angle) * radius;
      const sphere = new THREE.SphereGeometry(3 + Math.random() * 2, 16, 16);
      sphere.translate(x, -2, z);
      sphereGeometries.push(sphere);
    }

    // Mid-lower layer (20 spheres)
    for (let i = 0; i < 20; i++) {
      const angle = (i / 20) * Math.PI * 2 + 0.15;
      const radius = 6 + Math.random() * 3;
      const x = Math.cos(angle) * radius;
      const z = Math.sin(angle) * radius;
      const sphere = new THREE.SphereGeometry(3.5 + Math.random() * 1.5, 16, 16);
      sphere.translate(x, 2, z);
      sphereGeometries.push(sphere);
    }

    // Middle layer (20 spheres)
    for (let i = 0; i < 20; i++) {
      const angle = (i / 20) * Math.PI * 2;
      const radius = 5 + Math.random() * 2.5;
      const x = Math.cos(angle) * radius;
      const z = Math.sin(angle) * radius;
      const sphere = new THREE.SphereGeometry(3 + Math.random() * 1.8, 16, 16);
      sphere.translate(x, 6, z);
      sphereGeometries.push(sphere);
    }

    // Mid-upper layer (20 spheres)
    for (let i = 0; i < 20; i++) {
      const angle = (i / 20) * Math.PI * 2 + 0.1;
      const radius = 4 + Math.random() * 2;
      const x = Math.cos(angle) * radius;
      const z = Math.sin(angle) * radius;
      const sphere = new THREE.SphereGeometry(2.5 + Math.random() * 1.5, 16, 16);
      sphere.translate(x, 10, z);
      sphereGeometries.push(sphere);
    }

    // Top layer (20 spheres) - anvil shape
    for (let i = 0; i < 20; i++) {
      const angle = (i / 20) * Math.PI * 2;
      const radius = 6 + Math.random() * 3; // Wider at top (anvil)
      const x = Math.cos(angle) * radius;
      const z = Math.sin(angle) * radius;
      const sphere = new THREE.SphereGeometry(2 + Math.random() * 1.2, 16, 16);
      sphere.translate(x, 14, z);
      sphereGeometries.push(sphere);
    }

    // Merge all geometries
    const mergedGeometry = BufferGeometryUtils.mergeGeometries(sphereGeometries);
    
    const storm = new THREE.Mesh(mergedGeometry, stormMaterial);
    
    return storm;
  }

  public update(delta: number): void {
    // Slowly drift cumulus clouds horizontally
    this.cloudMeshes.forEach((cloud, index) => {
      // Each cloud drifts at slightly different speed
      const driftSpeed = 0.3 + (index % 3) * 0.1;
      cloud.position.x += driftSpeed * delta;

      // Reset cloud position when it drifts too far
      if (cloud.position.x > 100) {
        cloud.position.x = -100;
      }
    });

    // Drift cirrus clouds very slowly (they're far away)
    this.cirrusClouds.forEach((cirrus, index) => {
      // Much slower drift for distant clouds
      const driftSpeed = 0.08 + (index % 3) * 0.02;
      cirrus.position.x += driftSpeed * delta;

      // Reset cirrus position when it drifts too far
      if (cirrus.position.x > 180) {
        cirrus.position.x = -180;
      }
    });

    // Drift massive storm clouds very slowly
    this.stormClouds.forEach((storm, index) => {
      // Very slow drift for massive clouds
      const driftSpeed = 0.05 + (index % 2) * 0.02;
      storm.position.x += driftSpeed * delta;

      // Reset storm position when it drifts too far
      if (storm.position.x > 220) {
        storm.position.x = -220;
      }
    });

    // Animate sun/moon transition
    this.updateSunTransition(delta);
  }

  private updateSunTransition(delta: number): void {
    if (!this.sun || !this.sunLight || !this.moon) return;

    // Calculate target progress (0 = day, 1 = night)
    const targetProgress = this.targetNightMode ? 1 : 0;
    
    // Smoothly transition
    if (this.sunTransitionProgress !== targetProgress) {
      const direction = targetProgress > this.sunTransitionProgress ? 1 : -1;
      this.sunTransitionProgress += direction * this.sunTransitionSpeed * delta;
      
      // Clamp to [0, 1]
      this.sunTransitionProgress = Math.max(0, Math.min(1, this.sunTransitionProgress));
      
      // Interpolate sun position (arc motion from day to night)
      const t = this.sunTransitionProgress;
      const easedT = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2; // EaseInOutQuad
      
      // Interpolate sun position (going down)
      this.sun.position.lerpVectors(this.sunDayPosition, this.sunNightPosition, easedT);
      this.sunLight.position.copy(this.sun.position);
      
      // Interpolate moon position (coming up from opposite side)
      this.moon.position.lerpVectors(this.moonDayPosition, this.moonNightPosition, easedT);
      
      // Update moon light position and intensity
      if (this.moonLight) {
        this.moonLight.position.copy(this.moon.position);
        // Moon light only active at night (starts at t > 0.3 for earlier activation)
        if (t > 0.3) {
          const nightT = (t - 0.3) / 0.7; // 0 to 1 from t=0.3 to t=1.0
          this.moonLight.intensity = nightT * 1.9; // 0 -> 1.9 during night (brighter)
        } else {
          this.moonLight.intensity = 0; // Off during day
        }
      }
      
      // Interpolate main light position (follows sun down)
      if (this.mainLight) {
        this.mainLight.position.lerpVectors(this.mainLightDayPosition, this.mainLightNightPosition, easedT);
      }
      
      // Change sun appearance based on position
      const material = this.sun.material as THREE.MeshStandardMaterial;
      
      if (t < 0.5) {
        // Day to sunset (sun stays yellow/orange)
        const sunsetT = t * 2; // 0 to 1 during first half
        material.color.lerpColors(
          new THREE.Color(0xffff00), // Day yellow
          new THREE.Color(0xff6600), // Sunset orange
          sunsetT
        );
        material.emissive.lerpColors(
          new THREE.Color(0xffaa00),
          new THREE.Color(0xff4400),
          sunsetT
        );
        material.emissiveIntensity = 2.0 - sunsetT * 0.5;
      } else {
        // Sunset to night (sun fades)
        const nightT = (t - 0.5) * 2; // 0 to 1 during second half
        material.color.lerpColors(
          new THREE.Color(0xff6600), // Sunset orange
          new THREE.Color(0xff4400), // Dim red
          nightT
        );
        material.emissive.lerpColors(
          new THREE.Color(0xff4400),
          new THREE.Color(0x441100),
          nightT
        );
        material.emissiveIntensity = 1.5 - nightT * 1.3; // Fade to very dim
      }
      
      // Update moon brightness (brighten as it rises)
      const moonMaterial = this.moon.material as THREE.MeshStandardMaterial;
      moonMaterial.emissiveIntensity = t * 0.8; // 0 -> 0.8
      
      // Interpolate light intensities
      if (this.sunLight) {
        this.sunLight.intensity = 3.0 - t * 2.7; // 3.0 -> 0.3
        const dayColor = new THREE.Color(0xfff4e6);
        const nightColor = new THREE.Color(0xaaddff);
        this.sunLight.color.lerpColors(dayColor, nightColor, t);
      }
      
      if (this.mainLight) {
        this.mainLight.intensity = 2.5 - t * 2.0; // 2.5 -> 0.5
        const dayColor = new THREE.Color(0xffffff);
        const nightColor = new THREE.Color(0xaaddff);
        this.mainLight.color.lerpColors(dayColor, nightColor, t);
      }
      
      if (this.ambientLight) {
        this.ambientLight.intensity = 0.6 - t * 0.45; // 0.6 -> 0.15
        const dayColor = new THREE.Color(0xffffff);
        const nightColor = new THREE.Color(0x8899bb);
        this.ambientLight.color.lerpColors(dayColor, nightColor, t);
      }
      
      // Interpolate cloud colors
      this.cloudMeshes.forEach(cloud => {
        const material = cloud.material as THREE.MeshBasicMaterial;
        const dayColor = new THREE.Color(0xffffff);
        const nightColor = new THREE.Color(0x555566);
        material.color.lerpColors(dayColor, nightColor, t);
        material.opacity = 0.8 - t * 0.2; // 0.8 -> 0.6
      });
      
      this.cirrusClouds.forEach(cirrus => {
        const material = cirrus.material as THREE.MeshBasicMaterial;
        const dayColor = new THREE.Color(0xffffff);
        const nightColor = new THREE.Color(0x444455);
        material.color.lerpColors(dayColor, nightColor, t);
        material.opacity = 0.6 - t * 0.2; // 0.6 -> 0.4
      });
      
      this.stormClouds.forEach(storm => {
        const material = storm.material as THREE.MeshBasicMaterial;
        const dayColor = new THREE.Color(0xe8e8e8);
        const nightColor = new THREE.Color(0x333344);
        material.color.lerpColors(dayColor, nightColor, t);
        material.opacity = 0.85 - t * 0.15; // 0.85 -> 0.7
      });
    }
  }

  public setNightMode(isNight: boolean): void {
    this.targetNightMode = isNight;
    this.isNightMode = isNight;
  }

  public getSunTransitionProgress(): number {
    return this.sunTransitionProgress;
  }

  public dispose(): void {
    if (this.moon) {
      this.scene.remove(this.moon);
      this.moon.geometry.dispose();
      (this.moon.material as THREE.Material).dispose();
    }

    if (this.moonLight) {
      this.scene.remove(this.moonLight);
      this.scene.remove(this.moonLight.target);
      this.moonLight.dispose();
    }

    if (this.sunLight) {
      this.scene.remove(this.sunLight);
      this.scene.remove(this.sunLight.target);
      this.sunLight.dispose();
    }

    if (this.mainLight) {
      this.scene.remove(this.mainLight);
      this.scene.remove(this.mainLight.target);
      this.mainLight.dispose();
    }

    if (this.ambientLight) {
      this.scene.remove(this.ambientLight);
      this.ambientLight.dispose();
    }

    this.cloudMeshes.forEach(cloud => {
      cloud.geometry.dispose();
      (cloud.material as THREE.Material).dispose();
    });

    this.cirrusClouds.forEach(cirrus => {
      cirrus.geometry.dispose();
      (cirrus.material as THREE.Material).dispose();
    });

    this.stormClouds.forEach(storm => {
      storm.geometry.dispose();
      (storm.material as THREE.Material).dispose();
    });
    
    this.scene.remove(this.clouds);
    this.cloudMeshes = [];
    this.cirrusClouds = [];
    this.stormClouds = [];
  }
}
