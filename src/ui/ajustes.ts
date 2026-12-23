import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect } from 'react'
import { db } from '../db/db'
import { AJUSTES_PADRAO, lerAjustes } from '../domain/ajustes'

export function useAjustes() {
  return useLiveQuery(() => lerAjustes(db), []) ?? AJUSTES_PADRAO
}

/** Aplica tema e tamanho de fonte na página inteira. */
export function useAplicarAparencia() {
  const a = useAjustes()
  useEffect(() => {
    const html = document.documentElement
    html.classList.toggle('dark', a.tema === 'escuro')
    html.style.setProperty('--fonte', `${a.fonte}%`)
    document.querySelector('meta[name=theme-color]')?.setAttribute('content', a.tema === 'escuro' ? '#0b1220' : '#f8fafc')
  }, [a.tema, a.fonte])
}
