import type { HamsterState } from '../types'

export function drawHamster(ctx: CanvasRenderingContext2D, state: HamsterState, time: number) {
  const width = ctx.canvas.width
  const height = ctx.canvas.height
  const cx = width / 2
  const cy = height / 2 + 5
  const pulse = Math.sin(time / 240)
  const blink = Math.sin(time / 1700) > 0.94
  const bounce = state === 'music' || state === 'random' ? Math.sin(time / 90) * 4 : Math.sin(time / 420) * 1.5
  const chew = state === 'eating' ? Math.sin(time / 45) * 3 : 0
  const sleepy = state === 'sleeping'

  ctx.clearRect(0, 0, width, height)
  ctx.save()
  ctx.translate(0, bounce)

  drawShadow(ctx, cx, cy)
  drawBody(ctx, cx, cy, sleepy)
  drawHeadphones(ctx, cx, cy, state)
  drawFace(ctx, cx, cy, blink, sleepy, chew, state)
  drawPaws(ctx, cx, cy, state, pulse)

  if (state === 'dragHover') drawFile(ctx, cx + 46, cy - 34, pulse)
  if (state === 'screenshot') drawFlash(ctx, cx, cy)

  ctx.restore()
}

function drawShadow(ctx: CanvasRenderingContext2D, cx: number, cy: number) {
  ctx.save()
  ctx.globalAlpha = 0.18
  ctx.fillStyle = '#000'
  ctx.beginPath()
  ctx.ellipse(cx, cy + 58, 48, 12, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.restore()
}

function drawBody(ctx: CanvasRenderingContext2D, cx: number, cy: number, sleepy: boolean) {
  const gradient = ctx.createRadialGradient(cx - 20, cy - 30, 8, cx, cy, 76)
  gradient.addColorStop(0, '#f0cf97')
  gradient.addColorStop(0.45, '#b87538')
  gradient.addColorStop(1, '#6d3a1d')

  ctx.fillStyle = gradient
  ctx.beginPath()
  ctx.ellipse(cx, cy + 8, 51, sleepy ? 54 : 58, 0, 0, Math.PI * 2)
  ctx.fill()

  const belly = ctx.createRadialGradient(cx - 8, cy + 18, 4, cx, cy + 30, 42)
  belly.addColorStop(0, '#fff3dc')
  belly.addColorStop(1, '#cfb18a')
  ctx.fillStyle = belly
  ctx.beginPath()
  ctx.ellipse(cx - 4, cy + 24, 34, 39, 0.1, 0, Math.PI * 2)
  ctx.fill()
}

function drawHeadphones(ctx: CanvasRenderingContext2D, cx: number, cy: number, state: HamsterState) {
  ctx.lineWidth = 7
  ctx.strokeStyle = '#242424'
  ctx.beginPath()
  ctx.arc(cx + 7, cy - 37, 34, Math.PI * 1.05, Math.PI * 1.85)
  ctx.stroke()

  ctx.fillStyle = state === 'music' ? '#161616' : '#282828'
  ctx.beginPath()
  ctx.ellipse(cx + 35, cy - 27, 13, 22, -0.2, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = '#3b3b3b'
  ctx.beginPath()
  ctx.ellipse(cx + 38, cy - 27, 7, 15, -0.2, 0, Math.PI * 2)
  ctx.fill()
}

function drawFace(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  blink: boolean,
  sleepy: boolean,
  chew: number,
  state: HamsterState,
) {
  ctx.fillStyle = '#efd29c'
  ctx.beginPath()
  ctx.ellipse(cx - 18, cy - 28, 34, 30, -0.18, 0, Math.PI * 2)
  ctx.fill()

  ctx.fillStyle = '#2a1710'
  if (blink || sleepy) {
    ctx.lineWidth = 3
    ctx.strokeStyle = '#2a1710'
    ctx.beginPath()
    ctx.moveTo(cx - 28, cy - 33)
    ctx.lineTo(cx - 17, cy - 31)
    ctx.stroke()
  } else {
    ctx.beginPath()
    ctx.ellipse(cx - 23, cy - 34, 3.5, 4.5, 0, 0, Math.PI * 2)
    ctx.fill()
  }

  ctx.fillStyle = '#5c2c1c'
  ctx.beginPath()
  ctx.ellipse(cx - 48, cy - 29, 8, 5, -0.15, 0, Math.PI * 2)
  ctx.fill()

  ctx.lineWidth = 3
  ctx.strokeStyle = '#2f1a12'
  ctx.beginPath()
  ctx.moveTo(cx - 37, cy - 17)
  ctx.quadraticCurveTo(cx - 18, cy - 8 + chew, cx + 9, cy - 13)
  ctx.stroke()

  if (state === 'typing') {
    ctx.fillStyle = '#2f1a12'
    ctx.fillRect(cx - 18, cy + 54, 36, 5)
  }
}

function drawPaws(ctx: CanvasRenderingContext2D, cx: number, cy: number, state: HamsterState, pulse: number) {
  ctx.fillStyle = '#cf9a61'
  const armOffset = state === 'eating' ? pulse * 5 : 0
  ctx.beginPath()
  ctx.ellipse(cx - 34, cy + 15 + armOffset, 13, 22, -0.45, 0, Math.PI * 2)
  ctx.fill()
  ctx.beginPath()
  ctx.ellipse(cx + 27, cy + 15 - armOffset, 12, 21, 0.42, 0, Math.PI * 2)
  ctx.fill()
}

function drawFile(ctx: CanvasRenderingContext2D, x: number, y: number, pulse: number) {
  ctx.save()
  ctx.translate(0, pulse * 2)
  ctx.fillStyle = '#f7f2dd'
  ctx.strokeStyle = '#825a35'
  ctx.lineWidth = 2
  ctx.beginPath()
  ctx.roundRect(x - 12, y - 16, 24, 32, 4)
  ctx.fill()
  ctx.stroke()
  ctx.restore()
}

function drawFlash(ctx: CanvasRenderingContext2D, cx: number, cy: number) {
  ctx.save()
  ctx.globalAlpha = 0.55
  ctx.strokeStyle = '#fff4b0'
  ctx.lineWidth = 4
  ctx.beginPath()
  ctx.arc(cx, cy, 70, 0, Math.PI * 2)
  ctx.stroke()
  ctx.restore()
}
