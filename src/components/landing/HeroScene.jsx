// The hero scene built directly with Three.js (no @react-three/fiber).
//
// Loose timetable blocks float in 3D space. As the visitor scrolls, GSAP ScrollTrigger updates
// `progress.current` (0 -> 1) and every block sweeps along a curved arc into a 5 x 9 weekly grid.
// One InstancedMesh renders all beveled blocks in a single GPU draw call.

import { useEffect, useRef } from 'react'
import {
  ACESFilmicToneMapping,
  AmbientLight,
  BufferGeometry,
  Color,
  DirectionalLight,
  Euler,
  ExtrudeGeometry,
  Float32BufferAttribute,
  Group,
  InstancedMesh,
  Line,
  LineBasicMaterial,
  LineSegments,
  MathUtils,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Object3D,
  PerspectiveCamera,
  Quaternion,
  Scene,
  Shape,
  SphereGeometry,
  Vector3,
  WebGLRenderer,
} from 'three'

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

/** Unit 1x1x1 rounded beveled tile so every block catches clean specular rim highlights. */
function createTileGeometry() {
  const w = 0.91
  const h = 0.91
  const r = 0.08
  const x = -w / 2
  const y = -h / 2
  const shape = new Shape()
  shape.moveTo(x + r, y)
  shape.lineTo(x + w - r, y)
  shape.quadraticCurveTo(x + w, y, x + w, y + r)
  shape.lineTo(x + w, y + h - r)
  shape.quadraticCurveTo(x + w, y + h, x + w - r, y + h)
  shape.lineTo(x + r, y + h)
  shape.quadraticCurveTo(x, y + h, x, y + h - r)
  shape.lineTo(x, y + r)
  shape.quadraticCurveTo(x, y, x + r, y)

  const geo = new ExtrudeGeometry(shape, {
    depth: 0.8,
    bevelEnabled: true,
    bevelThickness: 0.1,
    bevelSize: 0.045,
    bevelSegments: 2,
    curveSegments: 2,
  })
  geo.center()
  return geo
}

/** Generate 1-to-3 period timetable blocks plus floating dust blocks that dissolve into the grid. */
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
        col,
        row,
        len,
        normX: (col / (COLS - 1)) * 2 - 1,
        normY: 1 - ((row + (len - 1) / 2) / (ROWS - 1)) * 2,
        target: new Vector3(x, y, len === 3 ? 0.035 : 0),
        size: new Vector3(CELL_W - GAP, len * CELL_H - GAP, len === 3 ? 0.24 : 0.17),
        hue: HUES[Math.floor(rand() * HUES.length)],
        dust: false,
        delay: Math.min(0.48, (col * 0.065 + row * 0.022) + rand() * 0.14),
      })
      row += len
    }
  }

  for (let i = 0; i < 46; i++) {
    pieces.push({
      col: i % COLS,
      row: i % ROWS,
      len: 1,
      normX: 0,
      normY: 0,
      dust: true,
      target: new Vector3((rand() - 0.5) * 1.5, (rand() - 0.5) * 1.5, -0.5),
      size: new Vector3(0, 0, 0),
      hue: HUES[Math.floor(rand() * HUES.length)],
      delay: rand() * 0.42,
    })
  }

  for (const p of pieces) {
    const r = 4.6 + rand() * 5.8
    const a = rand() * Math.PI * 2
    p.orbitRadius = r
    p.orbitAngle = a
    p.orbitSpeed = (0.1 + rand() * 0.18) * (rand() < 0.5 ? 1 : -1)
    p.orbitY = (rand() - 0.5) * 8.2
    p.orbitZ = -2.4 + rand() * 6.0
    p.from = new Vector3(Math.cos(a) * r, p.orbitY, p.orbitZ)
    p.fromQuat = new Quaternion().setFromEuler(new Euler(rand() * 6, rand() * 6, rand() * 6))
    p.spinAxis = new Vector3(rand() - 0.5, rand() - 0.5, rand() - 0.5).normalize()
    p.spinSpeed = 0.16 + rand() * 0.28
    const s = 0.55 + rand() * 0.78
    p.fromSize = p.dust
      ? new Vector3(0.46 * s, 0.3 * s, 0.1)
      : new Vector3(CELL_W * s * 0.78, CELL_H * (1 + Math.floor(rand() * 3)) * s * 0.68, 0.15)
    p.phase = rand() * 6.28
    p.arc = new Vector3((rand() - 0.5) * 2.3, 0.55 + rand() * 1.25, 0.8 + rand() * 1.2)
  }
  return pieces
}

const clamp01 = (x) => Math.min(1, Math.max(0, x))
const easeCubicInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2)
// Subtle cushioned settle at t -> 1 without changing the end value (returns 0 at 0 and 1 at 1).
const easeSettle = (t) => {
  const c = easeCubicInOut(t)
  return c + Math.sin(t * Math.PI) * t * 0.045
}

export default function HeroScene({ progress, dark, active, reducedMotion = false, onContextLost }) {
  const hostRef = useRef(null)
  const activeRef = useRef(active)
  const reducedRef = useRef(reducedMotion)
  const themeRefs = useRef(null)
  const loopRef = useRef(null)
  activeRef.current = active
  reducedRef.current = reducedMotion

  // Update lighting and colors in-place when theme toggles, without recreating the WebGL context.
  useEffect(() => {
    const refs = themeRefs.current
    if (!refs) return
    const { ambient, dirKey, dirFill, dirRim, lineMat, mesh, pieces, ringMat, ring2Mat, planetMat, haloMat, trailMat } = refs
    ringMat.color.set(dark ? '#ffb627' : '#b87400')
    ring2Mat.color.set(dark ? '#ffb627' : '#b87400')
    planetMat.color.set(dark ? '#3fd0c9' : '#0b7a74')
    planetMat.emissive.set(dark ? '#3fd0c9' : '#0b7a74')
    haloMat.color.set(dark ? '#3fd0c9' : '#0b7a74')
    trailMat.color.set(dark ? '#3fd0c9' : '#0b7a74')
    ambient.intensity = dark ? 0.75 : 1.05
    dirKey.intensity = dark ? 1.9 : 1.75
    dirFill.color.set(dark ? '#3fd0c9' : '#ffffff')
    dirRim.color.set(dark ? '#ffb627' : '#ffffff')
    lineMat.color.set(dark ? '#43645f' : '#1c2b28')
    const c = new Color()
    pieces.forEach((p, i) => {
      c.setHSL(p.hue / 360, dark ? 0.74 : 0.78, dark ? 0.47 : 0.5)
      mesh.setColorAt(i, c)
    })
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
    if (reducedRef.current || !activeRef.current) loopRef.current?.renderOnce(true)
  }, [dark])

  // Start or pause the animation loop whenever visibility or motion preference changes.
  useEffect(() => {
    const loop = loopRef.current
    if (!loop) return
    if (reducedMotion) {
      loop.stop()
      loop.renderOnce(true)
    } else if (active) {
      loop.start()
    } else {
      loop.stop()
    }
  }, [active, reducedMotion])

  useEffect(() => {
    const host = hostRef.current
    if (!host) return undefined

    let renderer
    try {
      renderer = new WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'high-performance' })
    } catch {
      onContextLost?.()
      return undefined
    }

    const scene = new Scene()
    const camera = new PerspectiveCamera(38, 1, 0.1, 100)
    camera.position.set(0, 0, 10)

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
    renderer.toneMapping = ACESFilmicToneMapping
    renderer.toneMappingExposure = 1.08
    renderer.domElement.style.display = 'block'
    renderer.domElement.style.width = '100%'
    renderer.domElement.style.height = '100%'
    renderer.domElement.setAttribute('aria-hidden', 'true')
    host.appendChild(renderer.domElement)

    const ambient = new AmbientLight(0xffffff, dark ? 0.75 : 1.05)
    const dirKey = new DirectionalLight(0xffffff, dark ? 1.9 : 1.75)
    dirKey.position.set(3.5, 5.5, 6.5)
    const dirFill = new DirectionalLight(dark ? '#3fd0c9' : '#ffffff', 0.65)
    dirFill.position.set(-5, -2, 3)
    const dirRim = new DirectionalLight(dark ? '#ffb627' : '#ffffff', 0.45)
    dirRim.position.set(0, 4, -5)
    scene.add(ambient, dirKey, dirFill, dirRim)

    const group = new Group()
    scene.add(group)

    // Thin grid lines behind the blocks + weekday header frame
    const pts = []
    const w = GRID_W / 2
    const h = (ROWS * CELL_H) / 2
    const pad = 0.08
    for (let c = 0; c <= COLS; c++) { const x = -w + c * CELL_W; pts.push(x, -h, -0.14, x, h + 0.34, -0.14) }
    for (let r = 0; r <= ROWS; r++) { const y = -h + r * CELL_H; pts.push(-w, y, -0.14, w, y, -0.14) }
    pts.push(-w, h + 0.34, -0.14, w, h + 0.34, -0.14)
    pts.push(-w - pad, -h - pad, -0.14, w + pad, -h - pad, -0.14)
    pts.push(-w - pad, h + 0.34 + pad, -0.14, w + pad, h + 0.34 + pad, -0.14)
    pts.push(-w - pad, -h - pad, -0.14, -w - pad, h + 0.34 + pad, -0.14)
    pts.push(w + pad, -h - pad, -0.14, w + pad, h + 0.34 + pad, -0.14)

    const lineGeo = new BufferGeometry()
    lineGeo.setAttribute('position', new Float32BufferAttribute(pts, 3))
    const lineMat = new LineBasicMaterial({ color: dark ? '#43645f' : '#1c2b28', transparent: true, opacity: 0 })
    const lines = new LineSegments(lineGeo, lineMat)
    group.add(lines)

    // The orbit: a tilted ring around the finished week with a glowing satellite + trailing wake
    const RING_A = GRID_W * 0.62
    const RING_B = 1.55
    const ringPts = []
    const ring2Pts = []
    for (let i = 0; i <= 160; i++) {
      const a = (i / 160) * Math.PI * 2
      ringPts.push(Math.cos(a) * RING_A, Math.sin(a) * RING_B, Math.sin(a) * 1.65)
      ring2Pts.push(Math.cos(a) * RING_A * 1.05, Math.sin(a) * RING_B * 1.08, Math.sin(a) * 1.75)
    }
    const ringGeo = new BufferGeometry()
    ringGeo.setAttribute('position', new Float32BufferAttribute(ringPts, 3))
    const ringMat = new LineBasicMaterial({ color: dark ? '#ffb627' : '#b87400', transparent: true, opacity: 0 })
    const ring = new Line(ringGeo, ringMat)
    ring.rotation.z = -0.5
    group.add(ring)

    const ring2Geo = new BufferGeometry()
    ring2Geo.setAttribute('position', new Float32BufferAttribute(ring2Pts, 3))
    const ring2Mat = new LineBasicMaterial({ color: dark ? '#ffb627' : '#b87400', transparent: true, opacity: 0 })
    const ring2 = new Line(ring2Geo, ring2Mat)
    ring2.rotation.z = -0.44
    group.add(ring2)

    const planetGeo = new SphereGeometry(0.19, 24, 16)
    const planetMat = new MeshStandardMaterial({
      color: dark ? '#3fd0c9' : '#0b7a74',
      emissive: dark ? '#3fd0c9' : '#0b7a74',
      emissiveIntensity: 0.65,
      transparent: true,
      opacity: 0,
    })
    const planet = new Mesh(planetGeo, planetMat)
    const haloGeo = new SphereGeometry(0.34, 16, 12)
    const haloMat = new MeshBasicMaterial({ color: dark ? '#3fd0c9' : '#0b7a74', transparent: true, opacity: 0 })
    const halo = new Mesh(haloGeo, haloMat)
    planet.add(halo)
    ring.add(planet)

    const TRAIL_COUNT = 12
    const trailGeo = new SphereGeometry(0.085, 10, 8)
    const trailMat = new MeshBasicMaterial({ color: dark ? '#3fd0c9' : '#0b7a74', transparent: true, opacity: 0 })
    const trailMesh = new InstancedMesh(trailGeo, trailMat, TRAIL_COUNT)
    trailMesh.frustumCulled = false
    ring.add(trailMesh)

    // Instanced beveled timetable blocks
    const pieces = buildPieces()
    const tileGeo = createTileGeometry()
    const boxMat = new MeshStandardMaterial({ roughness: 0.42, metalness: 0.08 })
    const mesh = new InstancedMesh(tileGeo, boxMat, pieces.length)
    mesh.frustumCulled = false
    const color = new Color()
    pieces.forEach((p, i) => {
      color.setHSL(p.hue / 360, dark ? 0.74 : 0.78, dark ? 0.47 : 0.5)
      mesh.setColorAt(i, color)
    })
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
    group.add(mesh)

    themeRefs.current = { ambient, dirKey, dirFill, dirRim, lineMat, mesh, pieces, ringMat, ring2Mat, planetMat, haloMat, trailMat }

    let hostWidth = host.clientWidth || window.innerWidth
    let viewW = 10
    let viewH = 6
    const BASE_Z = 9.9

    const dummy = new Object3D()
    const identity = new Quaternion()
    const orbitVec = new Vector3()
    const spinQuat = new Quaternion()
    const pointer = { x: 0, y: 0, active: false }
    let smoothP = reducedRef.current ? 1 : progress.current
    let elapsed = 0
    let lastNow = performance.now()
    let rafId = 0

    const drawFrame = (snap = false, dt = 0.016) => {
      const targetP = reducedRef.current ? 1 : progress.current
      if (snap || reducedRef.current) smoothP = targetP
      else smoothP += (targetP - smoothP) * (1 - Math.exp(-11 * dt))

      const p = smoothP
      const assemble = clamp01((p - 0.03) / 0.64)

      lineMat.opacity = MathUtils.clamp((p - 0.08) * 1.9, 0, 1) * 0.58
      lines.visible = lineMat.opacity > 0.001

      const orbitIn = easeCubicInOut(MathUtils.clamp((p - 0.58) * 3.2, 0, 1))
      const showOrbit = orbitIn > 0.001
      ring.visible = showOrbit
      ring2.visible = showOrbit
      if (showOrbit) {
        ringMat.opacity = orbitIn * 0.75
        ring2Mat.opacity = orbitIn * 0.24
        planetMat.opacity = orbitIn
        haloMat.opacity = orbitIn * (0.18 + 0.06 * Math.sin(elapsed * 2.4))
        trailMat.opacity = orbitIn * 0.38

        if (!reducedRef.current) {
          ring.rotation.x = Math.sin(elapsed * 0.36) * 0.08
          ring.rotation.y = Math.cos(elapsed * 0.28) * 0.07
          ring2.rotation.x = -Math.sin(elapsed * 0.31) * 0.06
          ring2.rotation.y = -Math.cos(elapsed * 0.25) * 0.06
        }

        const ang = reducedRef.current ? 0.9 : elapsed * 0.52
        planet.position.set(Math.cos(ang) * RING_A, Math.sin(ang) * RING_B, Math.sin(ang) * 1.65)
        for (let k = 0; k < TRAIL_COUNT; k++) {
          const ta = ang - (k + 1) * 0.082
          dummy.position.set(Math.cos(ta) * RING_A, Math.sin(ta) * RING_B, Math.sin(ta) * 1.65)
          dummy.quaternion.copy(identity)
          dummy.scale.setScalar(orbitIn * (1 - k / TRAIL_COUNT) * 0.9)
          dummy.updateMatrix()
          trailMesh.setMatrixAt(k, dummy.matrix)
        }
        trailMesh.instanceMatrix.needsUpdate = true
      }

      // Verification sweep wave rolling across Mon -> Fri once blocks assemble
      const sweepIn = clamp01((p - 0.62) / 0.28)
      const sweepActive = !reducedRef.current && sweepIn > 0.001 && sweepIn < 0.999

      for (let i = 0; i < pieces.length; i++) {
        const piece = pieces[i]
        const rawT = clamp01((assemble - piece.delay * 0.52) / (1 - piece.delay * 0.52))
        if (piece.dust && rawT >= 0.999) {
          dummy.scale.setScalar(0)
          dummy.updateMatrix()
          mesh.setMatrixAt(i, dummy.matrix)
          continue
        }
        const t = easeSettle(rawT)
        const arcWave = Math.sin(rawT * Math.PI)

        if (!reducedRef.current && rawT < 0.999) {
          const oa = piece.orbitAngle + elapsed * piece.orbitSpeed
          orbitVec.set(
            Math.cos(oa) * piece.orbitRadius,
            piece.orbitY + Math.sin(elapsed * 0.55 + piece.phase) * 0.42,
            piece.orbitZ + Math.sin(oa * 0.7) * 0.85,
          )
          dummy.position.lerpVectors(orbitVec, piece.target, t)
        } else {
          dummy.position.lerpVectors(piece.from, piece.target, t)
        }

        dummy.position.x += piece.arc.x * arcWave
        dummy.position.y += piece.arc.y * arcWave
        dummy.position.z += piece.arc.z * arcWave

        let sweepPulse = 0
        if (sweepActive && !piece.dust) {
          const coord = (piece.col / (COLS - 1)) * 0.75 + (piece.row / (ROWS - 1)) * 0.25
          sweepPulse = Math.exp(-Math.pow((sweepIn * 1.25 - 0.12 - coord) * 5.2, 2))
          dummy.position.z += sweepPulse * 0.22
        }

        let hoverLift = 0
        if (!reducedRef.current && !piece.dust && rawT >= 0.85) {
          // Subtle living breath across settled blocks
          dummy.position.z += Math.sin(elapsed * 1.4 + piece.col * 0.65 + piece.row * 0.38) * 0.022
          if (pointer.active) {
            const dx = piece.normX - pointer.x * 1.15
            const dy = piece.normY - pointer.y * 1.15
            hoverLift = Math.exp(-(dx * dx + dy * dy) * 3.8) * Math.min(1, (rawT - 0.85) / 0.15)
            dummy.position.z += hoverLift * 0.32
          }
        }

        if (!reducedRef.current && rawT < 0.999) {
          spinQuat.setFromAxisAngle(piece.spinAxis, elapsed * piece.spinSpeed)
          dummy.quaternion.multiplyQuaternions(spinQuat, piece.fromQuat).slerp(identity, clamp01(t))
        } else {
          dummy.quaternion.copy(identity)
          if (hoverLift > 0.01) {
            dummy.rotation.y = (pointer.x * 1.15 - piece.normX) * hoverLift * 0.14
            dummy.rotation.x = -(pointer.y * 1.15 - piece.normY) * hoverLift * 0.14
          }
        }

        dummy.scale.lerpVectors(piece.fromSize, piece.size, clamp01(t))
        if (!piece.dust && (arcWave > 0.001 || sweepPulse > 0.001 || hoverLift > 0.001)) {
          dummy.scale.multiplyScalar(1 + arcWave * 0.08 + sweepPulse * 0.045 + hoverLift * 0.065)
        }
        if (piece.dust) dummy.scale.multiplyScalar(1 - rawT)

        dummy.updateMatrix()
        mesh.setMatrixAt(i, dummy.matrix)
      }
      mesh.instanceMatrix.needsUpdate = true

      // Keep wide split aligned with the 900px CSS layout breakpoint in globals.css.
      const wide = hostWidth >= 900 && viewW / viewH > 1.05
      const fit = wide ? Math.min(1, (viewW * 0.46) / GRID_W) : (viewW * 0.92) / GRID_W
      group.scale.setScalar(fit)
      group.position.x = wide ? viewW / 2 - (GRID_W * fit) / 2 - viewW * 0.05 : 0
      group.position.y = wide ? -0.1 : viewH * 0.18

      const settle = easeCubicInOut(assemble)
      const targetRx = 0.24 * (1 - settle) - 0.1 * settle + (reducedRef.current ? 0 : pointer.y * 0.07)
      const targetRy = -0.52 * (1 - settle) + 0.16 * settle + (reducedRef.current ? 0 : pointer.x * 0.12)
      const targetRz = reducedRef.current ? 0 : Math.sin(assemble * Math.PI) * -0.065
      const camTargetX = reducedRef.current ? 0 : pointer.x * 0.28
      const camTargetY = reducedRef.current ? 0 : pointer.y * 0.18
      const camTargetZ = reducedRef.current ? 9.9 : 11.15 - settle * 1.25
      if (snap || reducedRef.current) {
        group.rotation.x = targetRx
        group.rotation.y = targetRy
        group.rotation.z = targetRz
        camera.position.set(camTargetX, camTargetY, camTargetZ)
      } else {
        const rotAlpha = 1 - Math.exp(-5.5 * dt)
        group.rotation.x = MathUtils.lerp(group.rotation.x, targetRx, rotAlpha)
        group.rotation.y = MathUtils.lerp(group.rotation.y, targetRy, rotAlpha)
        group.rotation.z = MathUtils.lerp(group.rotation.z, targetRz, rotAlpha)
        camera.position.x = MathUtils.lerp(camera.position.x, camTargetX, rotAlpha)
        camera.position.y = MathUtils.lerp(camera.position.y, camTargetY, rotAlpha)
        camera.position.z = MathUtils.lerp(camera.position.z, camTargetZ, rotAlpha)
      }
      camera.lookAt(0, 0, 0)

      renderer.render(scene, camera)
    }

    const tick = (now) => {
      if (!activeRef.current || reducedRef.current) {
        rafId = 0
        return
      }
      const dt = Math.min(0.05, Math.max(0.001, (now - lastNow) / 1000))
      lastNow = now
      elapsed += dt
      drawFrame(false, dt)
      rafId = requestAnimationFrame(tick)
    }

    const start = () => {
      if (rafId || reducedRef.current || !activeRef.current) return
      lastNow = performance.now()
      rafId = requestAnimationFrame(tick)
    }

    const stop = () => {
      if (!rafId) return
      cancelAnimationFrame(rafId)
      rafId = 0
    }

    loopRef.current = { start, stop, renderOnce: (snap = false) => drawFrame(snap, 0.016) }

    const resize = () => {
      const width = host.clientWidth || window.innerWidth
      const height = host.clientHeight || window.innerHeight
      if (width <= 0 || height <= 0) return
      hostWidth = width
      camera.aspect = width / height
      camera.updateProjectionMatrix()
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, width < 900 ? 1.5 : 2))
      renderer.setSize(width, height, false)
      const vFov = MathUtils.degToRad(camera.fov)
      viewH = 2 * Math.tan(vFov / 2) * BASE_Z
      viewW = viewH * camera.aspect
      if (reducedRef.current || !activeRef.current) drawFrame(true)
    }
    resize()
    const ro = new ResizeObserver(resize)
    ro.observe(host)

    const onMove = (e) => {
      if (e.pointerType && e.pointerType !== 'mouse') return
      pointer.active = true
      pointer.x = (e.clientX / window.innerWidth) * 2 - 1
      pointer.y = -(e.clientY / window.innerHeight) * 2 + 1
    }
    const onLeave = () => { pointer.active = false }
    window.addEventListener('pointermove', onMove, { passive: true })
    document.documentElement.addEventListener('mouseleave', onLeave, { passive: true })

    const handleContextLost = (e) => {
      e.preventDefault()
      stop()
      onContextLost?.()
    }
    renderer.domElement.addEventListener('webglcontextlost', handleContextLost)

    if (reducedRef.current) drawFrame(true)
    else if (activeRef.current) start()

    return () => {
      stop()
      loopRef.current = null
      ro.disconnect()
      window.removeEventListener('pointermove', onMove)
      document.documentElement.removeEventListener('mouseleave', onLeave)
      renderer.domElement.removeEventListener('webglcontextlost', handleContextLost)
      themeRefs.current = null
      lineGeo.dispose()
      ringGeo.dispose()
      ringMat.dispose()
      ring2Geo.dispose()
      ring2Mat.dispose()
      planetGeo.dispose()
      planetMat.dispose()
      haloGeo.dispose()
      haloMat.dispose()
      trailGeo.dispose()
      trailMat.dispose()
      trailMesh.dispose()
      lineMat.dispose()
      tileGeo.dispose()
      boxMat.dispose()
      mesh.dispose()
      scene.clear()
      renderer.dispose()
      if (renderer.domElement.parentNode === host) host.removeChild(renderer.domElement)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [progress])

  return <div ref={hostRef} className="h-full w-full" aria-hidden="true" />
}
