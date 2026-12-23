import { useSyncExternalStore } from 'react'
import { atualizar, type EstadoTimer } from '../domain/timer'

// O timer em andamento fica no aparelho (localStorage), para sobreviver a fechar o app.
const CHAVE = 'medtrack-timer'
const ouvintes = new Set<() => void>()

function ler(): EstadoTimer | null {
  try {
    return JSON.parse(localStorage.getItem(CHAVE) ?? 'null')
  } catch {
    return null
  }
}

let estado: EstadoTimer | null = typeof localStorage === 'undefined' ? null : ler()

export function definirTimer(e: EstadoTimer | null) {
  estado = e
  try {
    if (e) localStorage.setItem(CHAVE, JSON.stringify(e))
    else localStorage.removeItem(CHAVE)
  } catch { /* sem armazenamento: segue só na memória */ }
  ouvintes.forEach((f) => f())
}

if (typeof window !== 'undefined') {
  window.addEventListener('storage', (ev) => {
    if (ev.key === CHAVE) { estado = ler(); ouvintes.forEach((f) => f()) }
  })
}

export function useTimer(): EstadoTimer | null {
  return useSyncExternalStore(
    (f) => { ouvintes.add(f); return () => { ouvintes.delete(f) } },
    () => estado,
    () => null,
  )
}

let audio: AudioContext | null = null

/** O iPhone só deixa tocar som se o áudio for liberado num toque; chame ao tocar em Começar. */
export function liberarAudio() {
  try {
    if (!audio) {
      const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
      audio = new Ctx()
    }
    if (audio.state === 'suspended') audio.resume()
  } catch { /* sem áudio */ }
}

/** Bipe curto quando uma fase do Pomodoro termina (e vibração, onde houver). */
export function avisar() {
  try {
    if (!audio) liberarAudio()
    const ctx = audio!
    for (const [i, f] of [880, 660, 880].entries()) {
      const o = ctx.createOscillator()
      const g = ctx.createGain()
      o.frequency.value = f
      g.gain.value = 0.15
      o.connect(g).connect(ctx.destination)
      o.start(ctx.currentTime + i * 0.25)
      o.stop(ctx.currentTime + i * 0.25 + 0.18)
    }
  } catch { /* sem áudio */ }
  try { navigator.vibrate?.([200, 100, 200]) } catch { /* sem vibração */ }
}

/** Fecha a fase quando o tempo acaba, em qualquer tela. */
export function vigiarTimer(agora: number) {
  if (!estado) return
  const novo = atualizar(estado, agora)
  if (novo !== estado) {
    definirTimer(novo)
    avisar()
  }
}
