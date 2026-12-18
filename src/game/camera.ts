import { Box3, MathUtils, Ray, Vector3, type Camera } from 'three'
import { obstacles } from './world/district'
import { cameraSpan, cityActive, impact } from './world/cityCollision'

export const spawnZ = 1
export const pitch = .3
export const reach = .83
export const eye = .17
const walls = obstacles.map(([x,y,z,w,h,d]) => new Box3(
  new Vector3(x-w/2,y,z-d/2), new Vector3(x+w/2,y+h,z+d/2)
).expandByScalar(.035))

export class FollowCamera {
  private ray = new Ray()
  private hit = new Vector3()
  private distance = reach
  private height = eye

  update(camera: Camera, player: Vector3, requested: number, dt: number, look = eye) {
    const {origin,direction} = this.ray
    this.height = MathUtils.damp(this.height,player.y+look,22,dt)
    impact.amount = Math.max(0, impact.amount - dt * 6)
    origin.copy(player).setY(this.height + impact.amount * 0.05)
    camera.getWorldDirection(direction).negate()
    let limit = cityActive() ? cameraSpan(origin, direction, requested) : Infinity
    if (!cityActive()) for (const wall of walls) {
      if (this.ray.intersectBox(wall,this.hit)) {
        limit = Math.min(limit,origin.distanceTo(this.hit)-.015)
      }
    }
    // Retract immediately at a wall, ease back out when the view clears.
    this.distance = Math.max(.025,Math.min(limit,MathUtils.damp(this.distance,requested,14,dt)))
    this.ray.at(this.distance,camera.position)
    return this.distance > .115
  }
}
