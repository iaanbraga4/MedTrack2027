import { useState } from 'react'
import { db } from '../../db/db'
import { salvarAjuste } from '../../domain/ajustes'
import { MODELOS_IA } from '../../domain/ia'
import { useAjustes } from '../../ui/ajustes'
import { Botao, Cartao, Entrada, Rotulo, Selecao } from '../../ui/componentes'
import { apagarChaveIA, lerChaveIA, salvarChaveIA, testarChaveIA } from '../../ui/ia'

export function AjustesIA() {
  const a = useAjustes()
  const [temChave, setTemChave] = useState(() => !!lerChaveIA())
  const [nova, setNova] = useState('')
  const [msg, setMsg] = useState('')
  const [testando, setTestando] = useState(false)

  async function testar() {
    setTestando(true)
    setMsg('')
    try {
      setMsg(`Chave funcionando com ${await testarChaveIA(a.modeloIA)}.`)
    } catch (e) {
      setMsg((e as Error).message)
    } finally {
      setTestando(false)
    }
  }

  return (
    <Cartao className="mb-4">
      <h2 id="ia" className="mb-1 text-lg font-bold">Inteligência artificial</h2>
      <p className="mb-3 text-sm text-slate-500">
        Os botões "Explicar com IA" (no caderno de erros e ao resolver questões) e "Gerar questões autorais" usam a API do Claude com uma chave sua,
        criada no Console da Anthropic (platform.claude.com). A chave fica só neste aparelho: não vai no backup, na ficha nem na sincronização.
        Cada uso é cobrado na sua conta da API, conforme o modelo escolhido.
      </p>
      {temChave ? (
        <div className="mb-3 grid gap-2 sm:grid-cols-2">
          <Botao variante="secundario" disabled={testando} onClick={testar}>{testando ? 'Testando…' : 'Testar a chave'}</Botao>
          <Botao variante="perigo" onClick={() => { if (window.confirm('Apagar a chave da API deste aparelho?')) { apagarChaveIA(); setTemChave(false); setMsg('Chave apagada.') } }}>Apagar a chave</Botao>
        </div>
      ) : (
        <div className="mb-3">
          <Rotulo texto="Chave da API do Claude" dica="Começa com sk-ant-. Fica guardada só neste aparelho.">
            <Entrada type="password" autoComplete="off" value={nova} onChange={(e) => setNova(e.target.value)} placeholder="sk-ant-…" />
          </Rotulo>
          <Botao className="w-full" disabled={!nova.trim()} onClick={() => { salvarChaveIA(nova); setNova(''); setTemChave(true); setMsg('Chave salva neste aparelho. Toque em Testar a chave para conferir.') }}>Salvar a chave</Botao>
        </div>
      )}
      <Rotulo texto="Modelo">
        <Selecao value={a.modeloIA} onChange={(e) => salvarAjuste(db, 'modeloIA', e.target.value)}>
          {MODELOS_IA.map((m) => <option key={m.id} value={m.id}>{m.nome}</option>)}
        </Selecao>
      </Rotulo>
      {msg && <p className="text-sm text-teal-700 dark:text-teal-300">{msg}</p>}
    </Cartao>
  )
}
