import { useState } from 'react'
import { Botao, Entrada } from '../../ui/componentes'

/** Lista de etiquetas que liga e desliga, com campo para criar uma nova. */
export function Chips({ rotulo, opcoes, valor, onChange }: { rotulo: string; opcoes: string[]; valor: string[]; onChange: (v: string[]) => void }) {
  const [nova, setNova] = useState('')
  const todas = [...opcoes, ...valor.filter((v) => !opcoes.includes(v))]
  return (
    <div className="mb-3">
      <span className="mb-1 block text-sm font-semibold text-slate-600 dark:text-slate-300">{rotulo}</span>
      <div className="mb-2 flex flex-wrap gap-2">
        {todas.map((p) => {
          const on = valor.includes(p)
          return (
            <button key={p} type="button" aria-pressed={on} onClick={() => onChange(on ? valor.filter((x) => x !== p) : [...valor, p])}
              className={`min-h-10 rounded-full border px-3 text-sm ${on ? 'border-amber-500 bg-amber-400 font-semibold text-black' : 'border-slate-300 dark:border-slate-700'}`}>
              {p}
            </button>
          )
        })}
      </div>
      <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); const t = nova.trim().toLowerCase(); if (t && !valor.includes(t)) onChange([...valor, t]); setNova('') }}>
        <Entrada value={nova} onChange={(e) => setNova(e.target.value)} placeholder="Outro problema" />
        <Botao type="submit" variante="secundario" disabled={!nova.trim()}>Adicionar</Botao>
      </form>
    </div>
  )
}
