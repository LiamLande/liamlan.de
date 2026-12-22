import { useMemo } from 'react'
import { Material } from 'three'
import { Kit } from './kit'

/** Draws a kit: one mesh for each material it uses. */
export function Merged({ kit, mats, shadows = false }: { kit: Kit; mats: Record<string, Material>; shadows?: boolean }) {
  const parts = useMemo(() => kit.build(), [kit])
  return <>{parts.map(({ name, geometry }) => {
    const cast = shadows && name !== 'shade'
    return <mesh key={name} geometry={geometry} material={mats[name]} castShadow={cast} receiveShadow={cast} renderOrder={name === 'shade' ? 1 : 0} />
  })}</>
}
