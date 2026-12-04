import * as THREE from 'three';

/**
 * Spring-damper push for interactive stone blocks: stones near the cursor ray move away from it
 * (and glow faintly), then settle back home.
 */
export class StoneInteraction {
  constructor(stones, { radius = 1.9, maxPush = 0.75, stiffness = 95, damping = 14, onImpact } = {}) {
    this.stones = stones;
    this.radius = radius; this.maxPush = maxPush; this.k = stiffness; this.c = damping;
    this.onImpact = onImpact;
    this.ray = new THREE.Ray();
    this._w = new THREE.Vector3(); this._cp = new THREE.Vector3(); this._dir = new THREE.Vector3(); this._target = new THREE.Vector3();
    this.active = false;
    this.speed = 0;
    this._inv = new THREE.Matrix4();
    for (const s of stones) {
      const m = s.mesh.material;
      if (!m.userData.keep) {
        s.mesh.material = m.clone();
        s.mesh.material.emissive = new THREE.Color('#ff9a3c');
        s.mesh.material.emissiveIntensity = 0;
      }
    }
  }

  setRay(raycaster, active, pointerSpeed) {
    this.ray.copy(raycaster.ray);
    this.active = active;
    this.speed = pointerSpeed;
  }

  update(dt) {
    dt = Math.min(dt, 1 / 30);
    this.moving = false;
    const boost = 1 + Math.min(this.speed * 0.02, 0.8);
    for (const s of this.stones) {
      const m = s.mesh;
      // world position of the stone's home
      this._w.copy(s.home);
      m.parent.localToWorld(this._w);
      this._target.set(0, 0, 0);
      let influence = 0;
      if (this.active) {
        this.ray.closestPointToPoint(this._w, this._cp);
        this._dir.subVectors(this._w, this._cp);
        const d = this._dir.length();
        if (d < this.radius) {
          influence = Math.pow(1 - d / this.radius, 2.2);
          if (d < 1e-4) this._dir.set(0, 1, 0); else this._dir.divideScalar(d);
          // push away from ray and slightly away from camera
          this._dir.addScaledVector(this.ray.direction, 0.6).normalize();
          // into parent-local space (direction only)
          this._inv.copy(m.parent.matrixWorld).invert();
          this._target.copy(this._dir).transformDirection(this._inv).multiplyScalar(this.maxPush * influence * boost);
        }
      }
      // spring toward target offset
      const ax = this.k * (this._target.x - s.off.x) - this.c * s.vel.x;
      const ay = this.k * (this._target.y - s.off.y) - this.c * s.vel.y;
      const az = this.k * (this._target.z - s.off.z) - this.c * s.vel.z;
      s.vel.x += ax * dt; s.vel.y += ay * dt; s.vel.z += az * dt;
      s.off.addScaledVector(s.vel, dt);
      if (s.vel.lengthSq() > 1e-6 || s.off.lengthSq() > 1e-6) this.moving = true;
      m.position.copy(s.home).add(s.off);
      m.rotation.set(s.homeRot.x + s.off.y * 0.25, s.homeRot.y + s.off.x * 0.2, s.homeRot.z - s.off.x * 0.3);
      const g = Math.min(1, s.off.length() / this.maxPush);
      if (g > 0.55 && s.glow < 0.55 && this.onImpact) this.onImpact(g);
      s.glow += (g - s.glow) * Math.min(1, dt * 8);
      m.material.emissiveIntensity = (m.material.userData.baseEmissive || 0) + s.glow * 1.6;
    }
  }
}
