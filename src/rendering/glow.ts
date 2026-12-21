import * as T from 'three'
export function glowSprite(color: number, size: number) {
  const c = document.createElement('canvas')
  c.width = c.height = 128
  const ctx = c.getContext('2d')!
  const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64)
  for (const v of [0, 0.1, 0.3, 0.65, 1]) g.addColorStop(v, 'rgba(255,255,255,' + (1 - v) ** 5 + ')')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 128, 128)
  const sprite = new T.Sprite(
    new T.SpriteMaterial({
      color,
      map: new T.CanvasTexture(c),
      blending: T.AdditiveBlending,
      depthWrite: false,
    }),
  )
  sprite.scale.setScalar(size)
  return sprite
}
