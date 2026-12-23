import { useState } from 'react'
import { normalizarRepo, ARQUIVO_SYNC } from '../../domain/sync'
import { Botao, Cartao, Entrada, Rotulo } from '../../ui/componentes'
import { desligarSync, lerConfigSync, salvarConfigSync, sincronizarAgora, useSync } from '../../ui/syncStore'

function quando(ms: number) {
  return new Date(ms).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', dateStyle: 'short', timeStyle: 'short' })
}

export function AjustesSync() {
  const s = useSync()
  const [cfg, setCfg] = useState(() => lerConfigSync())
  const [repo, setRepo] = useState('')
  const [token, setToken] = useState('')
  const [problema, setProblema] = useState('')

  function ligar() {
    const r = normalizarRepo(repo)
    if (!r) { setProblema('Escreva o repositório como dono/nome, por exemplo iaanbraga4/medtrack-dados.'); return }
    if (!token.trim()) { setProblema('Cole a chave de acesso do GitHub.'); return }
    const c = { repo: r, token: token.trim() }
    salvarConfigSync(c)
    setCfg(c)
    setToken('')
    setProblema('')
    void sincronizarAgora()
  }

  return (
    <Cartao className="mb-4">
      <h2 id="sincronizacao" className="mb-1 text-lg font-bold">Sincronização (GitHub)</h2>
      <p className="mb-3 text-sm text-slate-500">
        Mantém os mesmos dados no celular e no PC por um repositório privado seu no GitHub, no arquivo {ARQUIVO_SYNC}.
        Sincroniza ao abrir o app, ao sair dele e a cada 5 minutos; em cada registro vence a versão alterada por último.
        A chave de acesso fica só neste aparelho: cole a mesma chave em cada aparelho.
      </p>
      {cfg ? (
        <>
          <p className="mb-2 text-sm">Repositório: <strong>{cfg.repo}</strong></p>
          <p className="mb-3 text-sm">
            {s.rodando ? 'Sincronizando…' : s.ultimo ? `Última sincronização: ${quando(s.ultimo)}${s.recebidos ? ` (${s.recebidos} ${s.recebidos === 1 ? 'registro veio' : 'registros vieram'} da nuvem)` : ''}` : 'Ainda não sincronizou.'}
          </p>
          {s.erro && <p className="mb-3 rounded-xl bg-red-100 p-3 text-sm text-red-800 dark:bg-red-950 dark:text-red-200">{s.erro}</p>}
          <div className="grid gap-2 sm:grid-cols-2">
            <Botao disabled={s.rodando} onClick={() => sincronizarAgora()}>Sincronizar agora</Botao>
            <Botao variante="secundario" onClick={() => { if (window.confirm('Desligar a sincronização neste aparelho? Os dados daqui e do GitHub continuam como estão.')) { desligarSync(); setCfg(null) } }}>Desligar neste aparelho</Botao>
          </div>
        </>
      ) : (
        <>
          <Rotulo texto="Repositório" dica="dono/nome, por exemplo iaanbraga4/medtrack-dados">
            <Entrada autoCapitalize="none" autoCorrect="off" value={repo} onChange={(e) => setRepo(e.target.value)} placeholder="iaanbraga4/medtrack-dados" />
          </Rotulo>
          <Rotulo texto="Chave de acesso do GitHub" dica="Chave fine-grained com acesso só a esse repositório e Contents: Read and write">
            <Entrada type="password" autoComplete="off" value={token} onChange={(e) => setToken(e.target.value)} placeholder="github_pat_…" />
          </Rotulo>
          {problema && <p className="mb-3 rounded-xl bg-red-100 p-3 text-sm text-red-800 dark:bg-red-950 dark:text-red-200">{problema}</p>}
          <Botao className="w-full" onClick={ligar}>Ligar a sincronização</Botao>
        </>
      )}
    </Cartao>
  )
}
