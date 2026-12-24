import { useLayoutEffect, useRef } from 'react'
import { Matrix4, Quaternion, Vector3, type Group } from 'three'
import { boardWay, exitWay } from './shipRoute'

const forward = new Vector3()
const right = new Vector3()
const up = new Vector3()
const basis = new Matrix4()
const turn = new Quaternion()

function Ramp({ ax, az, ay, bx, bz, by, half }: { ax: number; az: number; ay: number; bx: number; bz: number; by: number; half: number }) {
  const group = useRef<Group>(null)
  const length = Math.hypot(bx - ax, by - ay, bz - az)
  useLayoutEffect(() => {
    const node = group.current
    if (!node) return
    forward.set(bx - ax, by - ay, bz - az).normalize()
    right.crossVectors(new Vector3(0, 1, 0), forward)
    if (right.lengthSq() < 1e-6) right.set(1, 0, 0)
    else right.normalize()
    up.crossVectors(forward, right).normalize()
    basis.makeBasis(right, up, forward)
    turn.setFromRotationMatrix(basis)
    node.position.set((ax + bx) / 2, (ay + by) / 2 - 0.018, (az + bz) / 2)
    node.quaternion.copy(turn)
  }, [ax, ay, az, bx, by, bz])
  const boards = [-half * 0.55, 0, half * 0.55]
  return <group ref={group}>
    {boards.map(offset => <mesh key={offset} position={[offset, 0, 0]} receiveShadow castShadow>
      <boxGeometry args={[half * 0.48, 0.03, length]} />
      <meshStandardMaterial color="#c4a06a" roughness={0.82} />
    </mesh>)}
  </group>
}

export function ShipWays() {
  return <>
    <Ramp {...boardWay} />
    <Ramp {...exitWay} />
  </>
}
