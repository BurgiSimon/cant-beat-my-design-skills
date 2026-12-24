// A shower of snow over the whole page, for about ten seconds. Somebody has to ask for it: the
// snowflake on the first screen and the boot in the footer do. With reduced motion the flakes hang
// in the air for a moment instead of falling.

const SECONDS = 11
const FLAKES = 90

let running = false

export function letItSnow() {
  if (running) return
  running = true
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches

  const canvas = document.createElement('canvas')
  canvas.setAttribute('aria-hidden', 'true')
  Object.assign(canvas.style, {
    position: 'fixed',
    inset: 0,
    zIndex: 30,
    width: '100%',
    height: '100%',
    pointerEvents: 'none',
  })
  document.body.append(canvas)

  const ctx = canvas.getContext('2d')
  const scale = Math.min(devicePixelRatio, 2)
  const { clientWidth: width, clientHeight: height } = canvas
  canvas.width = width * scale
  canvas.height = height * scale
  ctx.scale(scale, scale)

  // Each one starts at its own moment and falls once through the picture, the big ones faster
  const count = Math.round(FLAKES * Math.min(2, Math.max(1, width / 700)))
  const flakes = Array.from({ length: count }, () => {
    const size = 1.6 + Math.random() ** 2 * 4.4
    return {
      size,
      x: Math.random() * width,
      start: Math.random() * (SECONDS - 6),
      speed: height / (6.4 - size * 0.5),
      sway: 8 + Math.random() * 22,
      phase: Math.random() * 7,
    }
  })

  const begin = performance.now()
  function stop() {
    canvas.remove()
    running = false
  }
  function draw(time) {
    const seconds = (time - begin) / 1000
    if (seconds > SECONDS) return stop()
    ctx.clearRect(0, 0, width, height)
    // a grey rim, so that it also snows on white
    ctx.fillStyle = '#fff'
    ctx.strokeStyle = 'rgb(60 80 100 / 0.35)'
    ctx.lineWidth = 0.75
    for (const { size, x, start, speed, sway, phase } of flakes) {
      const age = seconds - start
      const y = age * speed - 10
      if (age < 0 || y > height + 10) continue
      ctx.beginPath()
      ctx.arc(x + Math.sin(age * 1.3 + phase) * sway, y, size, 0, Math.PI * 2)
      ctx.fill()
      ctx.stroke()
    }
    if (!still) requestAnimationFrame(draw)
  }

  if (still) {
    draw(begin + 5000)
    setTimeout(stop, 2500)
  } else requestAnimationFrame(draw)
}
