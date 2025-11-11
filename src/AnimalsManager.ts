import * as THREE from 'three';
import { ObjectsManager, ObjectType } from './ObjectsManager';

// Animal behavior types
export enum AnimalBehavior {
  STAND = 'stand',
  WALK = 'walk',
  GO_TO_FOOD = 'go_to_food',
  EAT = 'eat'
}

// Animal instance data
interface Animal {
  type: ObjectType;
  group: THREE.Group;
  behavior: AnimalBehavior;
  mixer: THREE.AnimationMixer;
  currentAction: THREE.AnimationAction | null;
  targetPosition: THREE.Vector3 | null;
  moveSpeed: number;
  collisionRadius: number;
  rotationSpeed: number;
  currentVelocity: THREE.Vector3;
  acceleration: number;
  deceleration: number;
  targetRotation: number;
  currentRotationVelocity: number;
  eatingTimer: number;
  eatingDuration: number;
  nextFoodCheckTimer: number;
  assignedFeeder: THREE.Vector3 | null;
  lastPosition: THREE.Vector3;
  stuckTimer: number;
  isJumping: boolean;
  jumpProgress: number;
  jumpStartY: number;
}

export class AnimalsManager {
  private animals: Animal[] = [];
  private objectsManager: ObjectsManager;
  private fenceCenter: THREE.Vector3;
  private fenceBounds: { min: THREE.Vector3; max: THREE.Vector3 };
  private feeders: THREE.Vector3[] = [];
  private isPaused: boolean = false;

  constructor(objectsManager: ObjectsManager, fenceBounds: { min: THREE.Vector3; max: THREE.Vector3 }) {
    this.objectsManager = objectsManager;
    this.fenceBounds = fenceBounds;
    
    // Calculate fence center for movement
    this.fenceCenter = new THREE.Vector3(
      (fenceBounds.min.x + fenceBounds.max.x) / 2,
      0,
      (fenceBounds.min.z + fenceBounds.max.z) / 2
    );
    
    // Create 2 feeders on one side of the fence (e.g., north side)
    const feederZ = fenceBounds.max.z - (fenceBounds.max.z - fenceBounds.min.z) * 0.2; // 20% from max edge
    const spacing = (fenceBounds.max.x - fenceBounds.min.x) * 0.4;
    this.feeders.push(
      new THREE.Vector3(this.fenceCenter.x - spacing / 2, 0, feederZ),
      new THREE.Vector3(this.fenceCenter.x + spacing / 2, 0, feederZ)
    );
    
  }

  /** Re-assign fence bounds to a new area (world-space bounds). This recomputes center and feeders
   * and clamps existing animals to stay inside the updated bounds. Use this when the fence is built
   * at runtime at a different position than the default object config.
   */
  public setFenceBounds(bounds: { min: THREE.Vector3; max: THREE.Vector3 }) {
    this.fenceBounds = bounds;
    // Recompute center (y not used for horizontal movement, use ground Y=0)
    this.fenceCenter = new THREE.Vector3(
      (bounds.min.x + bounds.max.x) / 2,
      0,
      (bounds.min.z + bounds.max.z) / 2
    );

    // Recompute two feeders on one side (near max.z)
    const feederZ = bounds.max.z - (bounds.max.z - bounds.min.z) * 0.2; // 20% inward from back edge
    const spacing = (bounds.max.x - bounds.min.x) * 0.4;
    this.feeders = [
      new THREE.Vector3(this.fenceCenter.x - spacing / 2, 0, feederZ),
      new THREE.Vector3(this.fenceCenter.x + spacing / 2, 0, feederZ)
    ];

    // Clamp any existing animals to the new bounds so they don't end up outside
    this.animals.forEach((a) => {
      this.clampToFenceBounds(a.group.position);
      // Ensure the target position is also clamped inside new bounds
      if (a.targetPosition) {
        a.targetPosition.x = Math.max(bounds.min.x, Math.min(bounds.max.x, a.targetPosition.x));
        a.targetPosition.z = Math.max(bounds.min.z, Math.min(bounds.max.z, a.targetPosition.z));
      }
      // Reassign assigned feeder to one of current feeders (in case previous feeder was outside)
      if (a.assignedFeeder) {
        a.assignedFeeder = this.getAvailableFeeder(a);
      }
    });

  }

  public getFenceBounds(): { min: THREE.Vector3; max: THREE.Vector3 } {
    return this.fenceBounds;
  }

  public addAnimal(
    type: ObjectType,
    group: THREE.Group,
    mixer: THREE.AnimationMixer,
    behavior: AnimalBehavior = AnimalBehavior.STAND
  ): void {
    // Set collision radius based on animal type
    let collisionRadius = 0.5;
    if (type === ObjectType.COW) {
      collisionRadius = 0.8;
    } else if (type === ObjectType.SHEEP) {
      collisionRadius = 0.6;
    } else if (type === ObjectType.CHICKEN) {
      collisionRadius = 0.4;
    }
    
    const animal: Animal = {
      type,
      group,
      behavior,
      mixer,
      currentAction: null,
      targetPosition: null,
      moveSpeed: 1.0, // units per second (max speed)
      collisionRadius,
      rotationSpeed: 3.0, // radians per second
      currentVelocity: new THREE.Vector3(0, 0, 0),
      acceleration: 2.0, // units per second squared
      deceleration: 3.0, // units per second squared
      targetRotation: group.rotation.y,
      currentRotationVelocity: 0,
      eatingTimer: 0,
      eatingDuration: 3.0, // seconds
      nextFoodCheckTimer: Math.random() * 10 + 5, // 5-15 seconds
      assignedFeeder: null,
      lastPosition: group.position.clone(),
      stuckTimer: 0,
      isJumping: false,
      jumpProgress: 0,
      jumpStartY: group.position.y
    };

    this.animals.push(animal);
    this.setBehavior(animal, behavior);
  }

  private setBehavior(animal: Animal, behavior: AnimalBehavior): void {
    animal.behavior = behavior;

    // Stop current animation
    if (animal.currentAction) {
      animal.currentAction.stop();
    }

    // Get animation name based on behavior
    let animationName: string;
    
    if (behavior === AnimalBehavior.STAND) {
      // Idle animations
      if (animal.type === ObjectType.COW) {
        animationName = 'idle_cow';
      } else if (animal.type === ObjectType.SHEEP) {
        animationName = 'idle_sheep';
      } else if (animal.type === ObjectType.CHICKEN) {
        animationName = 'idle_chicken';
      } else {
        return;
      }
      
      animal.targetPosition = null; // Stop movement
    } else if (behavior === AnimalBehavior.WALK || behavior === AnimalBehavior.GO_TO_FOOD) {
      // Walk animations (use idle for now as walk animations don't exist yet)
      if (animal.type === ObjectType.COW) {
        animationName = 'idle_cow'; // TODO: replace with 'walk_cow' when available
      } else if (animal.type === ObjectType.SHEEP) {
        animationName = 'idle_sheep'; // TODO: replace with 'walk_sheep' when available
      } else if (animal.type === ObjectType.CHICKEN) {
        animationName = 'idle_chicken'; // TODO: replace with 'walk_chicken' when available
      } else {
        return;
      }
      
      if (behavior === AnimalBehavior.GO_TO_FOOD) {
        // Assign feeder and set target
        animal.assignedFeeder = this.getAvailableFeeder(animal);
        if (animal.assignedFeeder) {
          animal.targetPosition = animal.assignedFeeder.clone();
          animal.targetPosition.y = animal.group.position.y;
        }
      } else {
        // Set random target within fence bounds
        this.setRandomTarget(animal);
      }
    } else if (behavior === AnimalBehavior.EAT) {
      // Eating animation (use action_* for now)
      if (animal.type === ObjectType.COW) {
        animationName = 'action_cow';
      } else if (animal.type === ObjectType.SHEEP) {
        animationName = 'action_sheep';
      } else if (animal.type === ObjectType.CHICKEN) {
        animationName = 'action_chicken';
      } else {
        return;
      }
      
      animal.eatingTimer = 0;
      animal.currentVelocity.set(0, 0, 0);
    } else {
      return;
    }

    // Play animation
    const animations = this.objectsManager.getAnimations();
    const clip = animations.get(animationName);
    if (clip) {
      animal.currentAction = animal.mixer.clipAction(clip);
      animal.currentAction.play();
    } else {
      console.warn(`${animal.type}: animation "${animationName}" not found`);
    }
  }

  private setRandomTarget(animal: Animal): void {
    // Generate random position within fence bounds relative to fence center
    let attempts = 0;
    let validTarget = false;
    let targetPosition: THREE.Vector3 | null = null;
    
    while (!validTarget && attempts < 10) {
      const offsetX = (Math.random() - 0.5) * (this.fenceBounds.max.x - this.fenceBounds.min.x) * 0.8;
      const offsetZ = (Math.random() - 0.5) * (this.fenceBounds.max.z - this.fenceBounds.min.z) * 0.8;
      
      targetPosition = new THREE.Vector3(
        this.fenceCenter.x + offsetX,
        animal.group.position.y,
        this.fenceCenter.z + offsetZ
      );
      
      // Check if target would cause collision with other animals
      validTarget = true;
      for (const otherAnimal of this.animals) {
        if (otherAnimal === animal) continue;
        
        const distance = targetPosition.distanceTo(otherAnimal.group.position);
        const minDistance = animal.collisionRadius + otherAnimal.collisionRadius;
        
        if (distance < minDistance) {
          validTarget = false;
          break;
        }
      }
      
      attempts++;
    }
    
    if (targetPosition) {
      animal.targetPosition = targetPosition;
    }
  }

  private getAvailableFeeder(animal: Animal): THREE.Vector3 | null {
    // Find feeder that's not currently occupied by another animal
    for (const feeder of this.feeders) {
      let occupied = false;
      for (const other of this.animals) {
        if (other === animal) continue;
        if (other.assignedFeeder && other.assignedFeeder.distanceTo(feeder) < 0.1) {
          occupied = true;
          break;
        }
      }
      if (!occupied) {
        return feeder;
      }
    }
    // If all occupied, return random feeder
    return this.feeders[Math.floor(Math.random() * this.feeders.length)];
  }

  private checkAndSeparateStuckAnimals(delta: number): void {
    this.animals.forEach(animal => {
      // Skip if eating or standing
      if (animal.behavior === AnimalBehavior.EAT || animal.behavior === AnimalBehavior.STAND) {
        animal.stuckTimer = 0;
        animal.lastPosition.copy(animal.group.position);
        return;
      }
      
      // Check if animal has moved
      const distanceMoved = animal.group.position.distanceTo(animal.lastPosition);
      
      if (distanceMoved < 0.05 && animal.currentVelocity.length() > 0.1) {
        // Animal is stuck (not moving despite having velocity)
        animal.stuckTimer += delta;
        
        if (animal.stuckTimer > 1.0) {
          // Stuck for more than 1 second, check for overlapping animals
          for (const otherAnimal of this.animals) {
            if (otherAnimal === animal) continue;
            
            const distance = animal.group.position.distanceTo(otherAnimal.group.position);
            const minDistance = animal.collisionRadius + otherAnimal.collisionRadius;
            
            if (distance < minDistance * 1.2) {
              // Animals are overlapping or very close, separate them
              const separationDir = new THREE.Vector3()
                .subVectors(animal.group.position, otherAnimal.group.position);
              
              if (separationDir.length() < 0.01) {
                // Too close, use random direction
                separationDir.set(
                  Math.random() - 0.5,
                  0,
                  Math.random() - 0.5
                );
              }
              
              separationDir.normalize();
              
              // Push both animals apart based on their size
              const totalRadius = animal.collisionRadius + otherAnimal.collisionRadius;
              const animalRatio = otherAnimal.collisionRadius / totalRadius;
              const otherRatio = animal.collisionRadius / totalRadius;
              
              // Determine which animal is smaller
              const isAnimalSmaller = animal.collisionRadius < otherAnimal.collisionRadius;
              const isOtherSmaller = otherAnimal.collisionRadius < animal.collisionRadius;
              
              // Push distance: smaller animals get 0.6, larger animals get 0.3 (half)
              const animalPushDist = isAnimalSmaller ? 0.6 : 0.3;
              const otherPushDist = isOtherSmaller ? 0.6 : 0.3;
              
              animal.group.position.add(separationDir.clone().multiplyScalar(animalRatio * animalPushDist));
              otherAnimal.group.position.sub(separationDir.clone().multiplyScalar(otherRatio * otherPushDist));
              
              // Clamp positions to fence bounds
              this.clampToFenceBounds(animal.group.position);
              this.clampToFenceBounds(otherAnimal.group.position);
              
              // Apply separation velocity
              const animalVelocity = isAnimalSmaller ? 1.0 : 0.5;
              const otherVelocity = isOtherSmaller ? 1.0 : 0.5;
              
              animal.currentVelocity.copy(separationDir).multiplyScalar(animalVelocity);
              otherAnimal.currentVelocity.copy(separationDir).multiplyScalar(-otherVelocity);
              
              // Trigger jump only for smaller animals
              if (isAnimalSmaller) {
                this.triggerJump(animal);
              }
              if (isOtherSmaller) {
                this.triggerJump(otherAnimal);
              }
              
              // Set new targets for both
              this.setRandomTarget(animal);
              this.setRandomTarget(otherAnimal);
              
            }
          }
          
          animal.stuckTimer = 0;
        }
      } else {
        // Animal is moving normally
        animal.stuckTimer = 0;
      }
      
      // Update last position
      animal.lastPosition.copy(animal.group.position);
    });
  }

  private triggerJump(animal: Animal): void {
    if (!animal.isJumping) {
      animal.isJumping = true;
      animal.jumpProgress = 0;
      animal.jumpStartY = animal.group.position.y;
    }
  }

  private updateJump(animal: Animal, delta: number): void {
    if (!animal.isJumping) return;
    
    const jumpDuration = 0.4; // seconds
    const jumpHeight = 1.0; // 10x higher than before (0.1 -> 1.0)
    
    animal.jumpProgress += delta / jumpDuration;
    
    if (animal.jumpProgress >= 1.0) {
      // Jump finished
      animal.isJumping = false;
      animal.group.position.y = animal.jumpStartY;
    } else {
      // Parabolic jump arc
      const t = animal.jumpProgress;
      const height = jumpHeight * Math.sin(t * Math.PI);
      animal.group.position.y = animal.jumpStartY + height;
    }
  }

  private clampToFenceBounds(position: THREE.Vector3): void {
    position.x = Math.max(this.fenceBounds.min.x, Math.min(this.fenceBounds.max.x, position.x));
    position.z = Math.max(this.fenceBounds.min.z, Math.min(this.fenceBounds.max.z, position.z));
  }

  public setPaused(paused: boolean): void {
    this.isPaused = paused;
  }

  public update(delta: number): void {
    if (this.isPaused) return;
    // Check for stuck animals and separate them
    this.checkAndSeparateStuckAnimals(delta);
    
    this.animals.forEach(animal => {
      // Update animation mixer
      animal.mixer.update(delta);
      
      // Update jump animation
      this.updateJump(animal, delta);

      // Handle eating behavior
      if (animal.behavior === AnimalBehavior.EAT) {
        animal.eatingTimer += delta;
        if (animal.eatingTimer >= animal.eatingDuration) {
          // Finished eating, return to walking or standing
          animal.assignedFeeder = null;
          const nextBehavior = Math.random() > 0.5 ? AnimalBehavior.WALK : AnimalBehavior.STAND;
          this.setBehavior(animal, nextBehavior);
          animal.nextFoodCheckTimer = Math.random() * 10 + 5; // Reset timer
        }
        return; // Don't process movement while eating
      }

      // Check if it's time to go to food
      if (animal.behavior !== AnimalBehavior.GO_TO_FOOD) {
        animal.nextFoodCheckTimer -= delta;
        if (animal.nextFoodCheckTimer <= 0) {
          this.setBehavior(animal, AnimalBehavior.GO_TO_FOOD);
          return;
        }
      }

      // Handle walking behavior (including GO_TO_FOOD)
      if ((animal.behavior === AnimalBehavior.WALK || animal.behavior === AnimalBehavior.GO_TO_FOOD) && animal.targetPosition) {
        const currentPos = animal.group.position;
        const directionToTarget = new THREE.Vector3()
          .subVectors(animal.targetPosition, currentPos)
          .normalize();

        const distance = currentPos.distanceTo(animal.targetPosition);

        if (distance < 0.1) {
          // Reached target
          if (animal.behavior === AnimalBehavior.GO_TO_FOOD) {
            // Start eating
            this.setBehavior(animal, AnimalBehavior.EAT);
          } else {
            // Set new random target for walking
            this.setRandomTarget(animal);
          }
          
          // Apply deceleration
          const currentSpeed = animal.currentVelocity.length();
          if (currentSpeed > 0) {
            const decelAmount = animal.deceleration * delta;
            const newSpeed = Math.max(0, currentSpeed - decelAmount);
            animal.currentVelocity.normalize().multiplyScalar(newSpeed);
          }
        } else {
          // Accelerate towards target direction
          const desiredVelocity = directionToTarget.clone().multiplyScalar(animal.moveSpeed);
          const velocityDiff = desiredVelocity.sub(animal.currentVelocity);
          const accelerationVector = velocityDiff.normalize().multiplyScalar(animal.acceleration * delta);
          
          // Limit acceleration vector length
          if (accelerationVector.length() > velocityDiff.length()) {
            animal.currentVelocity.copy(desiredVelocity);
          } else {
            animal.currentVelocity.add(accelerationVector);
          }
          
          // Clamp to max speed
          const currentSpeed = animal.currentVelocity.length();
          if (currentSpeed > animal.moveSpeed) {
            animal.currentVelocity.normalize().multiplyScalar(animal.moveSpeed);
          }
          
          // Calculate desired new position based on velocity
          const moveVector = animal.currentVelocity.clone().multiplyScalar(delta);
          const desiredX = animal.group.position.x + moveVector.x;
          const desiredZ = animal.group.position.z + moveVector.z;
          const desiredPos = new THREE.Vector3(desiredX, animal.group.position.y, desiredZ);
          
          // Check path prediction - will we cross another animal's path?
          let pathBlocked = false;
          for (const otherAnimal of this.animals) {
            if (otherAnimal === animal) continue;
            if (otherAnimal.behavior === AnimalBehavior.EAT || otherAnimal.behavior === AnimalBehavior.STAND) continue;
            if (!otherAnimal.targetPosition) continue;
            
            // Predict both animals' positions in the near future (0.5 seconds)
            const predictionTime = 0.5;
            const myFuturePos = animal.group.position.clone().add(
              animal.currentVelocity.clone().multiplyScalar(predictionTime)
            );
            const otherFuturePos = otherAnimal.group.position.clone().add(
              otherAnimal.currentVelocity.clone().multiplyScalar(predictionTime)
            );
            
            // Check if future positions will be too close
            const futureDist = myFuturePos.distanceTo(otherFuturePos);
            const minSafeDist = (animal.collisionRadius + otherAnimal.collisionRadius) * 2;
            
            if (futureDist < minSafeDist) {
              // Paths will cross, check who should yield
              // Animal with less priority (smaller or behind) should change path
              const myDistToTarget = animal.group.position.distanceTo(animal.targetPosition);
              const otherDistToTarget = otherAnimal.group.position.distanceTo(otherAnimal.targetPosition);
              
              const shouldYield = animal.collisionRadius < otherAnimal.collisionRadius || 
                                 (animal.collisionRadius === otherAnimal.collisionRadius && myDistToTarget > otherDistToTarget);
              
              if (shouldYield) {
                pathBlocked = true;
                // Adjust path to go around the other animal
                const avoidDir = new THREE.Vector3()
                  .subVectors(animal.group.position, otherAnimal.group.position)
                  .normalize();
                
                // Rotate 90 degrees to go around
                const perpendicularDir = new THREE.Vector3(-avoidDir.z, 0, avoidDir.x);
                
                // Add perpendicular velocity component
                animal.currentVelocity.add(perpendicularDir.multiplyScalar(0.5));
                animal.currentVelocity.normalize().multiplyScalar(animal.moveSpeed);
                
                break;
              }
            }
          }
          
          // Check collision with other animals at current step
          let canMove = true;
          if (!pathBlocked) {
            for (const otherAnimal of this.animals) {
              if (otherAnimal === animal) continue;
              
              const distanceToOther = desiredPos.distanceTo(otherAnimal.group.position);
              const minDistance = animal.collisionRadius + otherAnimal.collisionRadius;
              
              if (distanceToOther < minDistance) {
              canMove = false;
              
              // Determine which animal is smaller based on collision radius
              const isCurrentSmaller = animal.collisionRadius < otherAnimal.collisionRadius;
              const isCurrentLarger = animal.collisionRadius > otherAnimal.collisionRadius;
              
              if (isCurrentSmaller) {
                // Push smaller animal away with jump
                const pushDirection = new THREE.Vector3()
                  .subVectors(animal.group.position, otherAnimal.group.position)
                  .normalize();
                
                // Add random angle variation (-45 to +45 degrees)
                const randomAngle = (Math.random() - 0.5) * Math.PI / 2;
                const cos = Math.cos(randomAngle);
                const sin = Math.sin(randomAngle);
                const rotatedX = pushDirection.x * cos - pushDirection.z * sin;
                const rotatedZ = pushDirection.x * sin + pushDirection.z * cos;
                pushDirection.set(rotatedX, 0, rotatedZ).normalize();
                
                // Apply stronger push velocity for smaller animal
                const pushStrength = 1.0;
                animal.currentVelocity.copy(pushDirection).multiplyScalar(pushStrength);
                
                // Trigger jump animation for smaller animal
                this.triggerJump(animal);
                
                // Set new random target to continue moving
                this.setRandomTarget(animal);
              } else if (isCurrentLarger) {
                // Larger animal pushes with half strength, no jump
                const pushDirection = new THREE.Vector3()
                  .subVectors(animal.group.position, otherAnimal.group.position)
                  .normalize();
                
                // Apply half push velocity for larger animal
                const pushStrength = 0.5;
                animal.currentVelocity.copy(pushDirection).multiplyScalar(pushStrength);
                
                // Set new random target to continue moving
                this.setRandomTarget(animal);
              } else {
                // Larger animal just picks new target
                this.setRandomTarget(animal);
              }
              break;
            }
            }
          }
          
          // Move if no collision
          if (canMove && animal.currentVelocity.length() > 0.01) {
            animal.group.position.x = desiredX;
            animal.group.position.z = desiredZ;
            
            // Clamp to fence bounds
            this.clampToFenceBounds(animal.group.position);

            // Update target rotation based on velocity direction
            const velocityDirection = animal.currentVelocity.clone().normalize();
            animal.targetRotation = Math.atan2(velocityDirection.x, velocityDirection.z);
          }
        }
      }
      
      // Apply smooth rotation interpolation (always active, not just during movement)
      const currentAngle = animal.group.rotation.y;
      let angleDiff = animal.targetRotation - currentAngle;
      
      // Normalize to [-PI, PI]
      while (angleDiff > Math.PI) angleDiff -= 2 * Math.PI;
      while (angleDiff < -Math.PI) angleDiff += 2 * Math.PI;
      
      // Apply damped rotation with inertia
      const rotationAcceleration = 15.0; // radians per second squared
      const rotationDamping = 0.9; // damping factor
      
      if (Math.abs(angleDiff) > 0.001) {
        // Accelerate rotation towards target
        const desiredRotationVelocity = Math.sign(angleDiff) * animal.rotationSpeed;
        animal.currentRotationVelocity += (desiredRotationVelocity - animal.currentRotationVelocity) * rotationAcceleration * delta;
        
        // Apply damping
        animal.currentRotationVelocity *= Math.pow(rotationDamping, delta * 60);
        
        // Clamp rotation velocity
        const maxRotVel = animal.rotationSpeed;
        animal.currentRotationVelocity = Math.max(-maxRotVel, Math.min(maxRotVel, animal.currentRotationVelocity));
        
        // Apply rotation
        const rotationStep = animal.currentRotationVelocity * delta;
        if (Math.abs(rotationStep) < Math.abs(angleDiff)) {
          animal.group.rotation.y += rotationStep;
        } else {
          animal.group.rotation.y = animal.targetRotation;
          animal.currentRotationVelocity = 0;
        }
      } else {
        // Close enough, snap to target and stop rotation velocity
        animal.group.rotation.y = animal.targetRotation;
        animal.currentRotationVelocity *= 0.9;
      }
    });
  }

  public setAnimalBehavior(type: ObjectType, behavior: AnimalBehavior): void {
    this.animals
      .filter(animal => animal.type === type)
      .forEach(animal => this.setBehavior(animal, behavior));
  }

  public dispose(): void {
    this.animals.forEach(animal => {
      if (animal.currentAction) {
        animal.currentAction.stop();
      }
    });
    this.animals = [];
  }
}
