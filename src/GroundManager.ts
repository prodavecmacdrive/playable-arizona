import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import groundModel from 'assets/gltf/ground.glb';

export class GroundManager {
  private scene: THREE.Scene;
  private groundModel: THREE.Group | null = null;
  private groundPlane: THREE.Mesh | null = null;
  
  // Ground level for placing objects
  public groundLevel: number = 4;

  constructor(scene: THREE.Scene) {
    this.scene = scene;
  }

  public async load(): Promise<void> {
    return new Promise((resolve, reject) => {
      const loader = new GLTFLoader();
      
      // Load ground (garden environment)
      loader.load(
        groundModel, 
        (gltf) => {
          if (!gltf.scene) {
            console.error('Ground model has no scene');
            reject(new Error('Ground model has no scene'));
            return;
          }
          
          this.groundModel = gltf.scene;
          
          // Apply clipping to ground model meshes and remove terrain
          const clippingPlanes = [
            new THREE.Plane(new THREE.Vector3(1.8, 0, 0), 9.8),   // Right
            new THREE.Plane(new THREE.Vector3(-1.8, 0, 0), 8.8),  // Left
            new THREE.Plane(new THREE.Vector3(0, 0, 1.8), 14.8),   // Back
            new THREE.Plane(new THREE.Vector3(0, 0, -1.8), 7.7)   // Front
          ];

          // Collect terrain objects to remove (don't remove during traverse)
          const toRemove: THREE.Object3D[] = [];
          
          this.groundModel.traverse((child) => {
            // Mark terrain mesh for removal
            if (child.name.toLowerCase().includes('terrain')) {
              toRemove.push(child);
              return;
            }
            
            if ((child as THREE.Mesh).isMesh) {
              const mesh = child as THREE.Mesh;
              
              // Enable shadows
              mesh.castShadow = true;
              mesh.receiveShadow = true;
              
              if (mesh.material) {
                const material = mesh.material as THREE.Material;
                (material as any).clippingPlanes = clippingPlanes;
                material.needsUpdate = true;
              }
            }
          });
          
          // Remove terrain objects after traverse
          toRemove.forEach(obj => {
            obj.removeFromParent();
          });

          // Mark for easy debugging
          try { this.groundModel.userData = this.groundModel.userData || {}; this.groundModel.userData.type = 'groundModel'; } catch (e) {}
          this.scene.add(this.groundModel);
          resolve();
        },
        undefined,
        (error) => {
          console.error('Error loading ground model:', error);
          reject(error);
        }
      );
    });
  }

  public createGroundPlane(): void {
    // Add green ground plane extending to horizon
    const groundPlaneGeometry = new THREE.PlaneGeometry(1000, 10000);
    const groundPlaneMaterial = new THREE.MeshStandardMaterial({ 
      color: 0x688c3b,
      side: THREE.DoubleSide
    });
    this.groundPlane = new THREE.Mesh(groundPlaneGeometry, groundPlaneMaterial);
    this.groundPlane.rotation.x = -Math.PI / 2  - 0.010015; // Rotate to horizontal
    this.groundPlane.rotation.z = -Math.PI / -1.5; // Adjust rotation on Z axis
    this.groundPlane.position.y = this.groundLevel + 4.65; // Use groundLevel value
    this.groundPlane.position.z = 450; // Position towards horizon
    
    // Enable shadow receiving
    this.groundPlane.receiveShadow = true;
    
    this.scene.add(this.groundPlane);
    try { this.groundPlane.userData = this.groundPlane.userData || {}; this.groundPlane.userData.type = 'groundPlane'; } catch (e) {}
  }

  // Convert 2D position (x, z) to 3D world position considering ground plane rotation and offset
  public getWorldPosition(x: number, z: number): THREE.Vector3 {
    if (!this.groundPlane) {
      console.warn('Ground plane not created yet, using default groundLevel');
      return new THREE.Vector3(x, this.groundLevel, z);
    }

    // The ground plane is rotated on X axis (-90°) then on Z axis
    // This creates a sloped plane. We need to calculate Y based on the Z coordinate
    
    // Ground plane rotation and position
    const rotationZ = this.groundPlane.rotation.z;
    const baseY = this.groundPlane.position.y;
    
    // Calculate the slope effect: as Z increases, Y should decrease based on rotation
    // For a plane rotated -90° on X, then rotated on Z:
    // The Z rotation creates a tilt where distant Z values have different Y
    const slopeFactor = Math.sin(rotationZ);
    
    // Calculate world Y position
    // The further back (positive Z), the lower the Y due to the slope
    const worldY = baseY + z * slopeFactor;
    
    return new THREE.Vector3(x, worldY, z);
  }

  public dispose(): void {
    if (this.groundModel) {
      this.scene.remove(this.groundModel);
    }
    if (this.groundPlane) {
      this.scene.remove(this.groundPlane);
      this.groundPlane.geometry.dispose();
      (this.groundPlane.material as THREE.Material).dispose();
    }
  }
}
