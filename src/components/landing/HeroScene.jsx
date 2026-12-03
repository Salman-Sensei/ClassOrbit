// The hero scene built directly with Three.js (no @react-three/fiber).
//
// Loose timetable blocks float in 3D space. As the visitor scrolls, GSAP ScrollTrigger updates
// `progress.current` (0 -> 1) and every block flies into a 5 x 9 weekly grid (Mon-Fri x 9 periods).
// One InstancedMesh renders all blocks in a single GPU draw call.

import { useEffect, useRef } from 'react'
import * as THREE from 'three'

const COLS = 5
const ROWS = 9
const CELL_W = 1.7
const CELL_H = 0.62
const GAP = 0.07
const GRID_W = COLS * CELL_W
const HUES = [8, 24, 38, 52, 130, 158, 176, 194, 212, 238, 262, 286, 316, 342]

/** Small seeded PRNG so the floating blocks look identical on every visit. */
function seeded(seed) {
  let s = seed >>> 0
  return () => {
    s = (s + 0x6d2b79f5) >>> 0
    let t = Math.imul(s ^ (s >>> 15), 1 | s)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Generate 1-to-3 period timetable blocks plus floating dust blocks that fade into the grid. */
function buildPieces() {
  const rand = seeded(311)
  const pieces = []
  for (let col = 0; col < COLS; col++) {
    let row = 0
    while (row < ROWS) {
      if (rand() < 0.1) { row++; continue }
      const len = Math.min(ROWS - row, [1, 1, 2, 2, 3][Math.floor(rand() * 5)])
      const x = (col - (COLS - 1) / 2) * CELL_W
      const y = ((ROWS - 1) / 2 - (row + (len - 1) / 2)) * CELL_H
      pieces.push({
        target: new THREE.Vector3(x, y, 0),
        size: new THREE.Vector3(CELL_W - GAP, len * CELL_H - GAP, 0.16),
        hue: HUES[Math.floor(rand() * HUES.length)],
        dust: false,
      })
      row += len
    }
  }

  for (let i = 0; i < 46; i++) {
    pieces.push({
      dust: true,
      target: new THREE.Vector3(0, 0, 0),
      size: new THREE.Vector3(0, 0, 0),
      hue: HUES[Math.floor(rand() * HUES.length)],
    })
  }

  for (const p of pieces) {
    const r = 5 + rand() * 6
    const a = rand() * Math.PI * 2
    p.from = new THREE.Vector3(Math.cos(a) * r, (rand() - 0.5) * 9, -3 + rand() * 7)
    p.fromQuat = new THREE.Quaternion().setFromEuler(new THREE.Euler(rand() * 6, rand() * 6, rand() * 6))
    const s = 0.55 + rand() * 0.8
    p.fromSize = p.dust
      ? new THREE.Vector3(0.5 * s, 0.32 * s, 0.1)
      : new THREE.Vector3(CELL_W * s * 0.8, CELL_H * (1 + Math.floor(rand() * 3)) * s * 0.7, 0.14)
    p.delay = rand() * 0.45
    p.phase = rand() * 6.28
  }
  return pieces
}

const clamp01 = (x) => Math.min(1, Math.max(0, x))
const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2)

export default function HeroScene({ progress, dark, active }) {
  const hostRef = useRef(null)
  const activeRef = useRef(active)
  const themeRefs = useRef(null)
  activeRef.current = active

  // Update lighting and colors in-place when theme toggles, without recreating the WebGL context.
  useEffect(() => {
    const refs = themeRefs.current
    if (!refs) return
    const { ambient, dirKey, dirFill, lineMat, mesh, pieces, ringMat, planetMat } = refs
    ringMat.color.set(dark ? '#ffb627' : '#b87400')
    planetMat.color.set(dark ? '#3fd0c9' : '#0b7a74')
    planetMat.emissive.set(dark ? '#3fd0c9' : '#0b7a74')
    ambient.intensity = dark ? 0.7 : 1.0
    dirKey.intensity = dark ? 1.8 : 1.7
    dirFill.color.set(dark ? '#3fd0c9' : '#ffffff')
    lineMat.color.set(dark ? '#3b5753' : '#1c2b28')
    const c = new THREE.Color()
    pieces.forEach((p, i) => {
      c.setHSL(p.hue / 360, dark ? 0.72 : 0.78, dark ? 0.46 : 0.5)
      mesh.setColorAt(i, c)
    })
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
  }, [dark])

  useEffect(() => {
    const host = hostRef.current
    if (!host) return undefined

    const scene = new THREE.Scene()
    const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 100)
    camera.position.set(0, 0, 10)

    const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'high-performance' })
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
    renderer.domElement.style.display = 'block'
    renderer.domElement.style.width = '100%'
    renderer.domElement.style.height = '100%'
    renderer.domElement.setAttribute('aria-hidden', 'true')
    host.appendChild(renderer.domElement)

    const ambient = new THREE.AmbientLight(0xffffff, dark ? 0.7 : 1.0)
    const dirKey = new THREE.DirectionalLight(0xffffff, dark ? 1.8 : 1.7)
    dirKey.position.set(3, 5, 6)
    const dirFill = new THREE.DirectionalLight(dark ? '#3fd0c9' : '#ffffff', 0.6)
    dirFill.position.set(-5, -2, 3)
    scene.add(ambient, dirKey, dirFill)

    const group = new THREE.Group()
    scene.add(group)

    // Thin grid lines behind the blocks
    const pts = []
    const w = GRID_W / 2
    const h = (ROWS * CELL_H) / 2
    for (let c = 0; c <= COLS; c++) { const x = -w + c * CELL_W; pts.push(x, -h, -0.12, x, h, -0.12) }
    for (let r = 0; r <= ROWS; r++) { const y = -h + r * CELL_H; pts.push(-w, y, -0.12, w, y, -0.12) }
    const lineGeo = new THREE.BufferGeometry()
    lineGeo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3))
    const lineMat = new THREE.LineBasicMaterial({ color: dark ? '#3b5753' : '#1c2b28', transparent: true, opacity: 0 })
    const lines = new THREE.LineSegments(lineGeo, lineMat)
    group.add(lines)

    // The orbit: a tilted ring around the finished week with a small satellite (the ClassOrbit logo idea)
    const RING_A = GRID_W * 0.6
    const RING_B = 1.5
    const ringPts = []
    for (let i = 0; i <= 120; i++) {
      const a = (i / 120) * Math.PI * 2
      ringPts.push(Math.cos(a) * RING_A, Math.sin(a) * RING_B, Math.sin(a) * 1.6)
    }
    const ringGeo = new THREE.BufferGeometry()
    ringGeo.setAttribute('position', new THREE.Float32BufferAttribute(ringPts, 3))
    const ringMat = new THREE.LineBasicMaterial({ color: dark ? '#ffb627' : '#b87400', transparent: true, opacity: 0 })
    const ring = new THREE.Line(ringGeo, ringMat)
    ring.rotation.z = -0.5
    group.add(ring)
    const planetGeo = new THREE.SphereGeometry(0.2, 24, 16)
    const planetMat = new THREE.MeshStandardMaterial({ color: dark ? '#3fd0c9' : '#0b7a74', emissive: dark ? '#3fd0c9' : '#0b7a74', emissiveIntensity: 0.5, transparent: true, opacity: 0 })
    const planet = new THREE.Mesh(planetGeo, planetMat)
    ring.add(planet)

    // Instanced timetable blocks
    const pieces = buildPieces()
    const boxGeo = new THREE.BoxGeometry(1, 1, 1)
    const boxMat = new THREE.MeshStandardMaterial({ roughness: 0.55, metalness: 0.05 })
    const mesh = new THREE.InstancedMesh(boxGeo, boxMat, pieces.length)
    mesh.frustumCulled = false
    const color = new THREE.Color()
    pieces.forEach((p, i) => {
      color.setHSL(p.hue / 360, dark ? 0.72 : 0.78, dark ? 0.46 : 0.5)
      mesh.setColorAt(i, color)
    })
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
    group.add(mesh)

    themeRefs.current = { ambient, dirKey, dirFill, lineMat, mesh, pieces, ringMat, planetMat }

    let viewW = 10
    let viewH = 6
    const resize = () => {
      const width = host.clientWidth || window.innerWidth
      const height = host.clientHeight || window.innerHeight
      camera.aspect = width / height
      camera.updateProjectionMatrix()
      renderer.setSize(width, height, false)
      const vFov = THREE.MathUtils.degToRad(camera.fov)
      viewH = 2 * Math.tan(vFov / 2) * camera.position.z
      viewW = viewH * camera.aspect
    }
    resize()
    const ro = new ResizeObserver(resize)
    ro.observe(host)

    const pointer = { x: 0, y: 0 }
    const onMove = (e) => {
      pointer.x = (e.clientX / window.innerWidth) * 2 - 1
      pointer.y = -(e.clientY / window.innerHeight) * 2 + 1
    }
    window.addEventListener('pointermove', onMove, { passive: true })

    const dummy = new THREE.Object3D()
    const identity = new THREE.Quaternion()
    const startMs = performance.now()
    let rafId = 0

    const renderFrame = (now) => {
      rafId = requestAnimationFrame(renderFrame)
      if (!activeRef.current) return

      const time = (now - startMs) / 1000
      const p = progress.current
      const assemble = clamp01((p - 0.04) / 0.62)

      lineMat.opacity = THREE.MathUtils.clamp((p - 0.1) * 2, 0, 1) * 0.55
      const orbitIn = THREE.MathUtils.clamp((p - 0.62) * 4, 0, 1)
      ringMat.opacity = orbitIn * 0.7
      planetMat.opacity = orbitIn
      const ang = time * 0.5
      planet.position.set(Math.cos(ang) * RING_A, Math.sin(ang) * RING_B, Math.sin(ang) * 1.6)

      for (let i = 0; i < pieces.length; i++) {
        const piece = pieces[i]
        const t = easeInOut(clamp01((assemble - piece.delay * 0.55) / (1 - piece.delay * 0.55)))
        const drift = (1 - t) * 0.35
        dummy.position.lerpVectors(piece.from, piece.target, t)
        dummy.position.y += Math.sin(time * 0.6 + piece.phase) * drift
        dummy.position.x += Math.cos(time * 0.45 + piece.phase) * drift
        dummy.quaternion.slerpQuaternions(piece.fromQuat, identity, t)
        if (t < 1) dummy.rotateY(time * 0.15 * (1 - t))
        dummy.scale.lerpVectors(piece.fromSize, piece.size, t)
        if (piece.dust) dummy.scale.multiplyScalar(1 - t)
        dummy.updateMatrix()
        mesh.setMatrixAt(i, dummy.matrix)
      }
      mesh.instanceMatrix.needsUpdate = true

      const wide = viewW / viewH > 1.1
      const fit = wide ? Math.min(1, (viewW * 0.47) / GRID_W) : (viewW * 0.94) / GRID_W
      group.scale.setScalar(fit)
      group.position.x = wide ? viewW / 2 - (GRID_W * fit) / 2 - viewW * 0.05 : 0
      group.position.y = wide ? 0 : viewH * 0.17

      const settle = easeInOut(assemble)
      group.rotation.x = THREE.MathUtils.lerp(group.rotation.x, 0.22 * (1 - settle) - 0.1 * settle + pointer.y * 0.06, 0.06)
      group.rotation.y = THREE.MathUtils.lerp(group.rotation.y, -0.5 * (1 - settle) + 0.16 * settle + pointer.x * 0.1, 0.06)

      renderer.render(scene, camera)
    }

    rafId = requestAnimationFrame(renderFrame)

    return () => {
      cancelAnimationFrame(rafId)
      ro.disconnect()
      window.removeEventListener('pointermove', onMove)
      themeRefs.current = null
      lineGeo.dispose()
      ringGeo.dispose()
      ringMat.dispose()
      planetGeo.dispose()
      planetMat.dispose()
      lineMat.dispose()
      boxGeo.dispose()
      boxMat.dispose()
      renderer.dispose()
      if (renderer.domElement.parentNode === host) host.removeChild(renderer.domElement)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [progress])

  return <div ref={hostRef} className="h-full w-full" aria-hidden="true" />
}
