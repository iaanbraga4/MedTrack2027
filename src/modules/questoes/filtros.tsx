import type { Dificuldade, TipoQuestao } from '../../db/types'
import type { FiltrosQuestao } from '../../domain/questoes'
import { Entrada, Rotulo, Selecao } from '../../ui/componentes'
import { SeletorAssunto } from '../../ui/SeletorAssunto'

export function FiltrosForm({ f, onChange }: { f: FiltrosQuestao; onChange: (f: FiltrosQuestao) => void }) {
  return (
    <>
      <SeletorAssunto permitirTodas disciplinaId={f.disciplinaId ?? null} assuntoId={f.assuntoId ?? null} onChange={(v) => onChange({ ...f, ...v })} />
      <div className="grid grid-cols-2 gap-x-3">
        <Rotulo texto="Banca"><Entrada value={f.banca ?? ''} onChange={(e) => onChange({ ...f, banca: e.target.value })} placeholder="Todas" /></Rotulo>
        <Rotulo texto="Instituição"><Entrada value={f.instituicao ?? ''} onChange={(e) => onChange({ ...f, instituicao: e.target.value })} placeholder="Todas" /></Rotulo>
        <Rotulo texto="Dificuldade">
          <Selecao value={f.dificuldade ?? ''} onChange={(e) => onChange({ ...f, dificuldade: e.target.value ? (Number(e.target.value) as Dificuldade) : null })}>
            <option value="">Todas</option><option value="1">Fácil</option><option value="2">Média</option><option value="3">Difícil</option>
          </Selecao>
        </Rotulo>
        <Rotulo texto="Tipo">
          <Selecao value={f.tipo ?? ''} onChange={(e) => onChange({ ...f, tipo: (e.target.value || null) as TipoQuestao | null })}>
            <option value="">Todas</option><option value="objetiva">Objetiva</option><option value="discursiva">Discursiva</option>
          </Selecao>
        </Rotulo>
      </div>
      <Rotulo texto="Situação">
        <Selecao value={f.situacao ?? 'todas'} onChange={(e) => onChange({ ...f, situacao: e.target.value as FiltrosQuestao['situacao'] })}>
          <option value="todas">Todas</option>
          <option value="ineditas">Nunca resolvidas</option>
          <option value="erradas">Errei na última vez</option>
        </Selecao>
      </Rotulo>
    </>
  )
}

/** Filtros <-> parâmetros da URL (para abrir a resolução ou o simulado com os mesmos filtros). */
export function filtrosParaUrl(f: FiltrosQuestao, extra: Record<string, string> = {}) {
  const p = new URLSearchParams(extra)
  if (f.disciplinaId) p.set('disciplina', f.disciplinaId)
  if (f.assuntoId) p.set('assunto', f.assuntoId)
  if (f.banca?.trim()) p.set('banca', f.banca.trim())
  if (f.instituicao?.trim()) p.set('inst', f.instituicao.trim())
  if (f.dificuldade) p.set('dif', String(f.dificuldade))
  if (f.tipo) p.set('tipo', f.tipo)
  if (f.situacao && f.situacao !== 'todas') p.set('situacao', f.situacao)
  return p.toString()
}

export function filtrosDaUrl(p: URLSearchParams): FiltrosQuestao {
  return {
    disciplinaId: p.get('disciplina'),
    assuntoId: p.get('assunto'),
    banca: p.get('banca') ?? '',
    instituicao: p.get('inst') ?? '',
    dificuldade: p.get('dif') ? (Number(p.get('dif')) as Dificuldade) : null,
    tipo: (p.get('tipo') as TipoQuestao) || null,
    situacao: (p.get('situacao') as FiltrosQuestao['situacao']) || 'todas',
  }
}
