/** Lê uma foto/print e devolve um data URL reduzido (até 1600 px, JPEG), para caber bem no backup. */
export async function imagemParaDataUrl(arquivo: File, maxLado = 1600): Promise<string> {
  const bitmap = await createImageBitmap(arquivo)
  const escala = Math.min(1, maxLado / Math.max(bitmap.width, bitmap.height))
  const w = Math.round(bitmap.width * escala)
  const h = Math.round(bitmap.height * escala)
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, w, h)
  ctx.drawImage(bitmap, 0, 0, w, h)
  bitmap.close()
  return canvas.toDataURL('image/jpeg', 0.85)
}
