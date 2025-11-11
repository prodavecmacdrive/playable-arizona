import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import objectsModel from 'assets/gltf/objects.glb';

// Object types available in the objects.glb
export enum ObjectType {
  STRAWBERRY = 'strawberry',
  GRAPE = 'grape',
  TOMATO = 'tomato',
  CORN = 'corn',
  SHEEP = 'sheep',
  COW = 'cow',
  CHICKEN = 'chicken',
  FENCE = 'fence',
  AIRPLANE = 'airplane',
  GROUND = 'ground',
  PLACEHOLDER = 'placeholder'
}

// Mapping ObjectType to search names in objects.glb (now supports growth levels)
const OBJECT_NAME_MAP: Record<ObjectType, string[]> = {
  [ObjectType.STRAWBERRY]: ['strawberry', 'straw'],
  [ObjectType.GRAPE]: ['grape', 'vine'],
  [ObjectType.TOMATO]: ['tomato'],
  [ObjectType.CORN]: ['corn', 'maize'],
  [ObjectType.SHEEP]: ['sheep', 'овца'],
  [ObjectType.COW]: ['cow', 'корова'],
  [ObjectType.CHICKEN]: ['chicken', 'курица'],
  [ObjectType.FENCE]: ['fence', 'забор'],
  [ObjectType.AIRPLANE]: ['airplane'],
  [ObjectType.GROUND]: ['ground', 'земля'],
  [ObjectType.PLACEHOLDER]: ['placeholder', 'milk', 'can', 'bucket']
};

// Growth levels for plants (except FENCE)
// Note: If level-specific models don't exist, we'll scale the base model
const PLANT_LEVEL_NAMES: Record<ObjectType, string[]> = {
  [ObjectType.STRAWBERRY]: ['strawberry_1', 'strawberry_2', 'strawberry_3'],
  [ObjectType.GRAPE]: ['grape_1', 'grape_2', 'grape_3'],
  [ObjectType.TOMATO]: ['tomato_1', 'tomato_2', 'tomato_3'],
  [ObjectType.CORN]: ['corn_1', 'corn_2', 'corn_3'],
  [ObjectType.SHEEP]: [], // Not plants
  [ObjectType.COW]: [],
  [ObjectType.CHICKEN]: [],
  [ObjectType.FENCE]: [],
  [ObjectType.GROUND]: [],
  [ObjectType.PLACEHOLDER]: []
  ,
  [ObjectType.AIRPLANE]: []
};

interface PlantData {
  type: ObjectType;
  level: number;
  growthTimer: number;
}

export class ObjectsManager {
  private scene: THREE.Scene;
  private loadedObjects: THREE.Group | null = null;
  private animations: Map<string, THREE.AnimationClip> = new Map();
  private mixers: THREE.AnimationMixer[] = []; // Store all mixers for update
  private plants: Map<THREE.Group, PlantData> = new Map();
  private growthAnimations: Map<THREE.Group, { 
    phase: 'grow' | 'shrink'; 
    progress: number; 
    duration: number; 
    startScale: number; 
    targetScale: number;
    baseScale: number;
  }> = new Map(); // Track growing plants
  // Patches grouping: when multiple plants are placed as a patch (e.g., 8 crops)
  private patches: Map<string, Set<THREE.Group>> = new Map();
  private patchTwitchIntervals: Map<string, number> = new Map();
  private twitchAnimations: Map<THREE.Group, { elapsed: number; duration: number; startScale: number; targetScale: number }> = new Map();
  private onPatchReady?: (patchId: string) => void;

  constructor(scene: THREE.Scene) {
    this.scene = scene;
  }

  // Assign a group to a patch (patchId is arbitrary string). Used to group multi-placement crops.
  public assignGroupToPatch(group: THREE.Group, patchId: string): void {
    try {
      group.userData.patchId = patchId;
      let set = this.patches.get(patchId);
      if (!set) {
        set = new Set();
        this.patches.set(patchId, set);
      }
      set.add(group);
      // If group is already level 3, check completion
      const pdata = this.plants.get(group);
      if (pdata && pdata.level === 3) {
        this.checkPatchCompletion(patchId);
      }
    } catch (e) {
      console.warn('[ObjectsManager] assignGroupToPatch failed', e);
    }
  }

  private checkPatchCompletion(patchId: string): void {
    const set = this.patches.get(patchId);
    if (!set || set.size === 0) return;
    // Ensure every plant in the patch exists and is level 3
    let allReady = true;
    set.forEach((g) => {
      const pdata = this.plants.get(g);
      if (!pdata || pdata.level < 3) allReady = false;
    });
    if (!allReady) return;
    // All plants are level 3 -> start twitching if not already
    if (!this.patchTwitchIntervals.has(patchId)) {
      this.startPatchTwitch(patchId);
      try { if (this.onPatchReady) this.onPatchReady(patchId); } catch (e) {}
    }
  }

  /**
   * Register a callback that will be invoked when a patch reaches level 3.
   */
  public setOnPatchReady(cb: (patchId: string) => void): void {
    this.onPatchReady = cb;
  }

  /**
   * Return all groups for a given patch id (empty array if none)
   */
  public getPatchGroups(patchId: string): THREE.Group[] {
    const set = this.patches.get(patchId);
    return set ? Array.from(set) : [];
  }

  private startPatchTwitch(patchId: string): void {
    const set = this.patches.get(patchId);
    if (!set) return;
    try {
      const id = (setInterval(() => {
        // Trigger short twitch animation for each group
        set.forEach((g) => {
          // Only twitch plants that still exist
          if (!this.plants.has(g)) return;
          this.twitchAnimations.set(g, { elapsed: 0, duration: 0.35, startScale: 1.0, targetScale: 1.08 });
        });
      }, 2000) as unknown) as number;
      this.patchTwitchIntervals.set(patchId, id);
    } catch (e) {
      console.warn('[ObjectsManager] Failed to start patch twitch', e);
    }
  }

  private stopPatchTwitch(patchId: string): void {
    const id = this.patchTwitchIntervals.get(patchId);
    if (id !== undefined) {
      try { clearInterval(id); } catch (e) {}
      this.patchTwitchIntervals.delete(patchId);
    }
  }

  public async load(): Promise<void> {
    return new Promise((resolve, reject) => {
      const loader = new GLTFLoader();
      
      loader.load(
        objectsModel,
        (gltf) => {
          this.loadedObjects = gltf.scene;
          
          // Store animations for later use
          if (gltf.animations.length > 0) {
            gltf.animations.forEach((clip) => {
              this.animations.set(clip.name, clip);
            });
          }
          
          resolve();
        },
        undefined,
        reject
      );
    });
  }

  // Return whether a patch (by id) is fully ready (all plants level 3)
  public isPatchReady(patchId: string): boolean {
    const set = this.patches.get(patchId);
    if (!set || set.size === 0) return false;
    let allReady = true;
    set.forEach((g) => {
      const pdata = this.plants.get(g);
      if (!pdata || pdata.level < 3) allReady = false;
    });
    return allReady;
  }

  /**
   * Harvest a patch: verify all plants are level 3, then replace each plant with level 1 model,
   * restart their growth timers, stop twitching for the patch, and return harvested groups and
   * total reward for the patch.
   */
  public harvestPatch(patchId: string): { harvestedGroups: THREE.Group[]; totalReward: number } {
    const resultGroups: THREE.Group[] = [];

    const set = this.patches.get(patchId);
    if (!set || set.size === 0) return { harvestedGroups: resultGroups, totalReward: 0 };

    // Ensure all are level 3 and get type
    let allReady = true;
    let type: ObjectType | null = null;
    set.forEach((g) => {
      const pdata = this.plants.get(g);
      if (!pdata || pdata.level < 3) allReady = false;
      if (pdata && !type) type = pdata.type;
    });
    if (!allReady || !type) return { harvestedGroups: resultGroups, totalReward: 0 };

    // Stop twitch interval while we harvest
    this.stopPatchTwitch(patchId);

    // Reward for the entire patch
    const rewardMap: Partial<Record<ObjectType, number>> = {
      [ObjectType.STRAWBERRY]: 150,
      [ObjectType.GRAPE]: 170,
      [ObjectType.TOMATO]: 140,
      [ObjectType.CORN]: 160
    };
    const totalReward = rewardMap[type] || 0;

    // For each group, create a fresh level-1 instance at same transform
    const groupsToReplace: THREE.Group[] = [];
    set.forEach((g) => groupsToReplace.push(g));

    // Clear the original set — we'll re-register new groups below
    this.patches.set(patchId, new Set());

    groupsToReplace.forEach((oldGroup) => {
      const pdata = this.plants.get(oldGroup);
      if (!pdata) return;

      // Save transform
      const pos = oldGroup.position.clone();
      const rot = oldGroup.rotation.clone();

      // Remove old group from scene and plants tracking
      try { if (oldGroup.parent) oldGroup.parent.remove(oldGroup); else this.scene.remove(oldGroup); } catch (e) {}
      this.plants.delete(oldGroup);

      // Clone level 1 model at the saved position
      const newObj = this.cloneObject(type as ObjectType, pos, 0, 1);
      if (!newObj) return;

      // Ensure rotation is preserved
      try { newObj.group.rotation.copy(rot); } catch (e) {}

      // If cloneObject added it as a plant, ensure growth timer restarts (cloneObject sets it)
      // Register into patch set
      try {
        this.assignGroupToPatch(newObj.group, patchId);
      } catch (e) {}

      resultGroups.push(newObj.group);
    });

    return { harvestedGroups: resultGroups, totalReward };
  }

  public getAnimations(): Map<string, THREE.AnimationClip> {
    return this.animations;
  }

  // Clone object by type from objects.glb
  public cloneObject(
    type: ObjectType,
    position: THREE.Vector3,
    groundLevel: number,
    level: number = 1
  ): { group: THREE.Group; mixer?: THREE.AnimationMixer } | null {
    if (!this.loadedObjects) {
      console.error('Objects not loaded yet');
      return null;
    }

    // For plants, use level-specific names
    const isPlant = PLANT_LEVEL_NAMES[type] && PLANT_LEVEL_NAMES[type].length > 0;
    const searchNames = isPlant ? [PLANT_LEVEL_NAMES[type][level - 1]] : OBJECT_NAME_MAP[type];
    
    // Find object by name
    let foundObject: THREE.Object3D | null = null;
    this.loadedObjects.traverse((child) => {
      if (!foundObject) {
        const childName = child.name.toLowerCase();
        for (const searchName of searchNames) {
          if (childName.includes(searchName.toLowerCase())) {
            foundObject = child;
            break;
          }
        }
      }
    });

    // If level-specific model not found for plants, use base model and scale it
    if (!foundObject && isPlant && level > 1) {
      const baseSearchNames = OBJECT_NAME_MAP[type];
      this.loadedObjects.traverse((child) => {
        if (!foundObject) {
          const childName = child.name.toLowerCase();
          for (const searchName of baseSearchNames) {
            if (childName.includes(searchName.toLowerCase())) {
              foundObject = child;
              break;
            }
          }
        }
      });
    }

    if (!foundObject) {
      console.warn(`Object "${type}" level ${level} not found in objects.glb (searched for: ${searchNames.join(', ')})`);
      return null;
    }

    const object = foundObject as THREE.Object3D;

    // Check if object has skeleton (animated)
    let hasSkeleton = false;
    object.traverse((child: THREE.Object3D) => {
      if ((child as THREE.SkinnedMesh).isSkinnedMesh) {
        hasSkeleton = true;
      }
    });

    // Clone the object
    const clonedObject: THREE.Object3D = hasSkeleton 
      ? SkeletonUtils.clone(object)
      : object.clone(true);

    // Create group and add cloned object
    const group = new THREE.Group();
    
    // Reset cloned object position to origin
    clonedObject.position.set(0, 0, 0);
    group.add(clonedObject);

    // Apply growth scaling for plants (if using base model for higher levels)
    // Note: Permanent scaling removed; levels differ only by model, not scale

    // Calculate bounding box to position on ground
    const box = new THREE.Box3().setFromObject(clonedObject);
    const size = new THREE.Vector3();
    box.getSize(size);
    const center = new THREE.Vector3();
    box.getCenter(center);
    
    const minY = box.min.y;

    // Position group at target location
    // Offset Y so bottom touches ground + 1 unit correction
    const yCorrection = 0.1;
    group.position.set(
      position.x,
      groundLevel - minY + yCorrection,
      position.z
    );

    // Enable shadows for all meshes in the object
    clonedObject.traverse((child: THREE.Object3D) => {
      if ((child as THREE.Mesh).isMesh) {
        const mesh = child as THREE.Mesh;
        mesh.castShadow = true;
        mesh.receiveShadow = true;
      }
    });

    // Add to scene
    this.scene.add(group);

    // If this is a plant (not FENCE), track it for growth
    if (isPlant && type !== ObjectType.FENCE) {
      const growthTime = 10 + Math.random() * 5; // 10-15 seconds
      this.plants.set(group, {
        type,
        level,
        growthTimer: growthTime
      });
    }

    // Setup animation mixer if has skeleton
    if (hasSkeleton) {
      const mixer = new THREE.AnimationMixer(clonedObject);
      this.mixers.push(mixer);
      
      // Start default animation for animals
      let animationName: string | null = null;
      if (type === ObjectType.COW) {
        animationName = 'idle_cow';
      } else if (type === ObjectType.SHEEP) {
        animationName = 'idle_sheep';
      } else if (type === ObjectType.CHICKEN) {
        animationName = 'idle_chicken';
      }
      
      if (animationName && this.animations.has(animationName)) {
        const clip = this.animations.get(animationName)!;
        const action = mixer.clipAction(clip);
        action.play();
      }
      
      return { group, mixer };
    }

    return { group };
  }

  // Clone object by name from objects.glb (legacy method)
  public cloneObjectByName(
    objectName: string,
    position: THREE.Vector3,
    groundLevel: number
  ): { group: THREE.Group; mixer?: THREE.AnimationMixer } | null {
    if (!this.loadedObjects) {
      console.error('Objects not loaded yet');
      return null;
    }

    // Find object by name
    let foundObject: THREE.Object3D | null = null;
    this.loadedObjects.traverse((child) => {
      if (child.name.toLowerCase().includes(objectName.toLowerCase())) {
        if (!foundObject) {
          foundObject = child;
        }
      }
    });

    if (!foundObject) {
      console.warn(`Object with name "${objectName}" not found in objects.glb`);
      return null;
    }

    const object = foundObject as THREE.Object3D;

    // Check if object has skeleton (animated)
    let hasSkeleton = false;
    object.traverse((child: THREE.Object3D) => {
      if ((child as THREE.SkinnedMesh).isSkinnedMesh) {
        hasSkeleton = true;
      }
    });

    // Clone the object
    const clonedObject: THREE.Object3D = hasSkeleton 
      ? SkeletonUtils.clone(object)
      : object.clone(true);

    // Create group and add cloned object
    const group = new THREE.Group();
    group.add(clonedObject);

    // Calculate bounding box to position on ground
    const box = new THREE.Box3().setFromObject(clonedObject);
    const minY = box.min.y;

    // Position group
    group.position.set(
      position.x,
      groundLevel - minY,
      position.z
    );

    // Add to scene
    this.scene.add(group);

    // Setup animation mixer if has skeleton
    if (hasSkeleton) {
      const mixer = new THREE.AnimationMixer(clonedObject);
      this.mixers.push(mixer);
      return { group, mixer };
    }

    return { group };
  }

  public extractObject(
    type: ObjectType,
    bbox: { min: THREE.Vector3; max: THREE.Vector3 },
    position: THREE.Vector3,
    groundLevel: number
  ): { group: THREE.Group; mixer?: THREE.AnimationMixer } | null {
    if (!this.loadedObjects) {
      console.error('Objects not loaded yet');
      return null;
    }

    // For animated objects, clone the entire subtree with skeleton
    const animatedTypes = [ObjectType.COW, ObjectType.SHEEP, ObjectType.CHICKEN];
    const isAnimated = animatedTypes.includes(type);
    
    if (isAnimated) {
      // Find the root object within bounding box
      let rootObject: THREE.Object3D | null = null;
      
      this.loadedObjects.traverse((child) => {
        if (rootObject) return; // Already found
        
        const worldPos = new THREE.Vector3();
        child.getWorldPosition(worldPos);
        
        if (
          worldPos.x >= bbox.min.x && worldPos.x <= bbox.max.x &&
          worldPos.y >= bbox.min.y && worldPos.y <= bbox.max.y &&
          worldPos.z >= bbox.min.z && worldPos.z <= bbox.max.z
        ) {
          // Find the top-level parent within bbox
          let current = child;
          while (current.parent && current.parent !== this.loadedObjects) {
            const parentPos = new THREE.Vector3();
            current.parent.getWorldPosition(parentPos);
            if (
              parentPos.x >= bbox.min.x && parentPos.x <= bbox.max.x &&
              parentPos.y >= bbox.min.y && parentPos.y <= bbox.max.y &&
              parentPos.z >= bbox.min.z && parentPos.z <= bbox.max.z
            ) {
              current = current.parent;
            } else {
              break;
            }
          }
          rootObject = current;
        }
      });
      
      if (!rootObject) {
        console.warn(`${type}: no root object in bbox`);
        return null;
      }
      
      // Get original world position of root object before cloning
      const originalWorldPos = new THREE.Vector3();
      (rootObject as THREE.Object3D).getWorldPosition(originalWorldPos);
      
      // Clone with skeleton
      const clonedRoot = SkeletonUtils.clone(rootObject as THREE.Object3D);
      const extractedGroup = new THREE.Group();
      
      // Store original local position (this is the intended pivot point from Blender)
      const originalLocalPos = clonedRoot.position.clone();
      
      // Reset local position to origin so the group becomes the pivot
      clonedRoot.position.set(0, 0, 0);
      
      extractedGroup.add(clonedRoot);
      
      // Calculate bounds to find bottom Y for ground placement
      const box = new THREE.Box3().setFromObject(clonedRoot);
      const minY = box.min.y;
      
      // Position group at target location
      // The group position becomes the world position of the original pivot point
      extractedGroup.position.set(
        position.x,
        groundLevel + (0 - minY), // Offset so bottom touches ground
        position.z
      );
      
      // Add to scene
      this.scene.add(extractedGroup);
      
      // Start animation
      const mixer = new THREE.AnimationMixer(clonedRoot);
      let animationName: string | null = null;
      
      if (type === ObjectType.COW) {
        animationName = 'idle_cow';
      } else if (type === ObjectType.SHEEP) {
        animationName = 'idle_sheep';
      } else if (type === ObjectType.CHICKEN) {
        animationName = 'idle_chicken';
      }
      
      if (animationName && this.animations.has(animationName)) {
        const clip = this.animations.get(animationName)!;
        const action = mixer.clipAction(clip);
        action.play();
        this.mixers.push(mixer);
      }
      
      return { group: extractedGroup, mixer };
    }

    // Non-animated objects: use original mesh cloning
    const extractedGroup = new THREE.Group();

    // Clone and filter objects within bounding box
    let meshCount = 0;
    let minY = Infinity;
    let maxY = -Infinity;
    
    // Calculate bounding box center for centering the object
    const bboxCenter = new THREE.Vector3(
      (bbox.min.x + bbox.max.x) / 2,
      (bbox.min.y + bbox.max.y) / 2,
      (bbox.min.z + bbox.max.z) / 2
    );
    
    // Collect all meshes first
    const meshesToClone: { mesh: THREE.Mesh; worldPos: THREE.Vector3 }[] = [];
    
    this.loadedObjects.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        const mesh = child as THREE.Mesh;
        const worldPos = new THREE.Vector3();
        mesh.getWorldPosition(worldPos);

        // Check if mesh is within bounding box
        if (
          worldPos.x >= bbox.min.x && worldPos.x <= bbox.max.x &&
          worldPos.y >= bbox.min.y && worldPos.y <= bbox.max.y &&
          worldPos.z >= bbox.min.z && worldPos.z <= bbox.max.z
        ) {
          meshesToClone.push({ mesh, worldPos });
          minY = Math.min(minY, worldPos.y);
          maxY = Math.max(maxY, worldPos.y);
          meshCount++;
        }
      }
    });
    
    if (meshCount === 0) {
      console.warn(`${type}: no meshes in bbox`);
      return null;
    }

    // Clone meshes with correct materials and geometry
    meshesToClone.forEach(({ mesh, worldPos }) => {
      const clonedMesh = new THREE.Mesh(
        mesh.geometry,
        Array.isArray(mesh.material) ? mesh.material.map(m => m.clone()) : mesh.material.clone()
      );
      
      // Position mesh relative to bounding box center for proper centering
      clonedMesh.position.set(
        worldPos.x - bboxCenter.x,
        worldPos.y - bboxCenter.y,
        worldPos.z - bboxCenter.z
      );
      clonedMesh.rotation.copy(mesh.rotation);
      clonedMesh.scale.copy(mesh.scale);
      
      extractedGroup.add(clonedMesh);
    });

    // Position the extracted group at target position
    // Adjust Y so the bottom of the object is at groundLevel
    const yOffset = minY - bboxCenter.y; // Distance from center to bottom
    extractedGroup.position.set(
      position.x,
      groundLevel - yOffset,
      position.z
    );

    // Add to scene
    this.scene.add(extractedGroup);

    return { group: extractedGroup };
  }

  public update(delta: number): void {
    // Update all animation mixers
    this.mixers.forEach(mixer => mixer.update(delta));

    // Update plant growth timers
    this.plants.forEach((data, group) => {
      data.growthTimer -= delta;
      if (data.growthTimer <= 0 && data.level < 3) {
        this.growPlant(group);
      }
    });

    // Update growth animations
    this.updateGrowthAnimations(delta);

    // Update twitch animations (periodic small scale tugs)
    this.twitchAnimations.forEach((anim, group) => {
      anim.elapsed += delta;
      const t = Math.min(anim.elapsed / anim.duration, 1);
      // simple ease-out-in using sine
      const eased = Math.sin(t * Math.PI);
      const currentScale = anim.startScale + (anim.targetScale - anim.startScale) * eased;
      try { group.scale.setScalar(currentScale); } catch (e) {}
      if (t >= 1) {
        // ensure reset to normal
        try { group.scale.setScalar(1.0); } catch (e) {}
        this.twitchAnimations.delete(group);
      }
    });
  }

  private updateGrowthAnimations(delta: number): void {
    this.growthAnimations.forEach((anim, group) => {
      anim.progress += delta;
      const t = Math.min(anim.progress / anim.duration, 1);
      
      // Ease out for smoother animation
      const easedT = 1 - Math.pow(1 - t, 2);
      
      // Interpolate scale
      const currentScale = anim.startScale + (anim.targetScale - anim.startScale) * easedT;
      group.scale.setScalar(currentScale);
      
      // Check if animation completed
      if (t >= 1) {
        if (anim.phase === 'grow') {
          // Switch to shrink phase
          anim.phase = 'shrink';
          anim.progress = 0;
          anim.startScale = currentScale;
          anim.targetScale = anim.baseScale; // Back to normal base scale
        } else {
          // Animation completed
          group.scale.setScalar(anim.baseScale);
          this.growthAnimations.delete(group);
        }
      }
    });
  }

  private growPlant(group: THREE.Group): void {
    const data = this.plants.get(group);
    if (!data || data.level >= 3) return;

    // Increase level
    data.level++;
    const newLevel = data.level;

    // Get new model name
    const levelNames = PLANT_LEVEL_NAMES[data.type];
    if (!levelNames || newLevel > levelNames.length) {
      console.warn(`No model for ${data.type} level ${newLevel}`);
      return;
    }

    // We'll replace the existing group's children with the new level model so
    // references (maps, patch membership, placement) stay intact
    // Save rotation and position (keep X/Z, adjust Y after new model bounding)
    const rotation = group.rotation.clone();
    const posX = group.position.x;
    const posZ = group.position.z;

    // Find new level model within loadedObjects
    const isPlant = PLANT_LEVEL_NAMES[data.type] && PLANT_LEVEL_NAMES[data.type].length > 0;
    const searchNames = isPlant ? [PLANT_LEVEL_NAMES[data.type][newLevel - 1]] : OBJECT_NAME_MAP[data.type];
    let foundObject: THREE.Object3D | null = null;
    this.loadedObjects?.traverse((child) => {
      if (!foundObject) {
        const childName = child.name.toLowerCase();
        for (const s of searchNames) {
          if (childName.includes(s.toLowerCase())) {
            foundObject = child;
            break;
          }
        }
      }
    });

    // If level-specific model not found, fallback to base model
    if (!foundObject && isPlant && newLevel > 1) {
      const baseSearchNames = OBJECT_NAME_MAP[data.type];
      this.loadedObjects?.traverse((child) => {
        if (!foundObject) {
          const childName = child.name.toLowerCase();
          for (const s of baseSearchNames) {
            if (childName.includes(s.toLowerCase())) {
              foundObject = child;
              break;
            }
          }
        }
      });
    }

    if (!foundObject) {
      console.warn(`Failed to grow ${data.type} to level ${newLevel} — model not found`);
      return;
    }

    // Clone the model (handling skeleton if present)
    let hasSkeleton = false;
    (foundObject as THREE.Object3D).traverse((child: THREE.Object3D) => {
      if ((child as THREE.SkinnedMesh).isSkinnedMesh) hasSkeleton = true;
    });
    const clonedObject: THREE.Object3D = hasSkeleton ? SkeletonUtils.clone(foundObject as THREE.Object3D) : (foundObject as THREE.Object3D).clone(true);

    // Clear existing children
    while (group.children.length > 0) {
      const child = group.children[0];
      try { group.remove(child); } catch (e) {}
    }

    // Add new child and reset local position
    clonedObject.position.set(0, 0, 0);
    group.add(clonedObject);
    // preserve rotation and horizontal placement
    group.rotation.copy(rotation);
    group.position.set(posX, group.position.y, posZ);

    // Apply growth scale for level>1
    // Note: Permanent scaling removed; only animation scales temporarily
    // if (isPlant && newLevel > 1) {
    //   const scaleFactor = 1 + (newLevel - 1) * 0.3;
    //   group.scale.setScalar(scaleFactor);
    // } else {
      group.scale.setScalar(1);
    // }

    // Start growth animation (quick burst)
    const baseScale = 1.0; // All levels have base scale 1.0; animation only
    this.growthAnimations.set(group, {
      phase: 'grow',
      progress: 0,
      duration: 0.15,
      startScale: baseScale,
      targetScale: baseScale * 1.5,
      baseScale
    });

    // Set new growth timer if not max level
    if (newLevel < 3) {
      data.growthTimer = 10 + Math.random() * 5; // 10-15 seconds
    }

    // If reached level 3, check patch completion
    if (newLevel === 3) {
      try {
        const patchId = (group.userData && group.userData.patchId) ? String(group.userData.patchId) : null;
        if (patchId) this.checkPatchCompletion(patchId);
      } catch (e) {}
    }
  }

  public dispose(): void {
    if (this.loadedObjects) {
      this.scene.remove(this.loadedObjects);
    }
    // Stop all mixers
    this.mixers.forEach(mixer => mixer.stopAllAction());
    this.mixers = [];
    // Clear plants and growth animations
    this.plants.clear();
    this.growthAnimations.clear();
  }
}
