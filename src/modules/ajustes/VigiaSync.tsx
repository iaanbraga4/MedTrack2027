import { useEffect } from 'react'
import { sincronizarAgora } from '../../ui/syncStore'

/** Sincroniza ao abrir, ao voltar a ficar on-line, ao sair do app e a cada 5 minutos com ele aberto. */
export function VigiaSync() {
  useEffect(() => {
    const rodar = () => { void sincronizarAgora(true) }
    const aoMudarVisibilidade = () => rodar()
    const inicio = setTimeout(rodar, 3000)
    const intervalo = setInterval(() => { if (document.visibilityState === 'visible') rodar() }, 5 * 60_000)
    window.addEventListener('online', rodar)
    document.addEventListener('visibilitychange', aoMudarVisibilidade)
    return () => {
      clearTimeout(inicio)
      clearInterval(intervalo)
      window.removeEventListener('online', rodar)
      document.removeEventListener('visibilitychange', aoMudarVisibilidade)
    }
  }, [])
  return null
}
