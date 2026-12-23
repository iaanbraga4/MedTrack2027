import { useEffect, useState } from 'react'

/** Relógio que atualiza a tela a cada intervalo (para cronômetros). */
export function useAgora(intervaloMs = 1000, ativo = true) {
  const [agora, setAgora] = useState(() => Date.now())
  useEffect(() => {
    if (!ativo) return
    const t = setInterval(() => setAgora(Date.now()), intervaloMs)
    return () => clearInterval(t)
  }, [intervaloMs, ativo])
  return agora
}
