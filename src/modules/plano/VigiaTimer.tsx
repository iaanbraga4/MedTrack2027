import { useEffect } from 'react'
import { useTimer, vigiarTimer } from '../../ui/timerStore'

/** Fica montado no app inteiro e encerra as fases do Pomodoro na hora certa. */
export function VigiaTimer() {
  const t = useTimer()
  useEffect(() => {
    if (!t || t.modo !== 'pomodoro' || t.rodandoDesde == null) return
    const id = setInterval(() => vigiarTimer(Date.now()), 1000)
    vigiarTimer(Date.now())
    return () => clearInterval(id)
  }, [t])
  return null
}
