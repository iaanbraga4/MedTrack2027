import { HashRouter, NavLink, Route, Routes } from 'react-router-dom'
import { useAplicarAparencia } from '../ui/ajustes'
import { HojePage } from '../modules/hoje/HojePage'
import { CartoesPage } from '../modules/flashcards/CartoesPage'
import { CartaoEditor } from '../modules/flashcards/CartaoEditor'
import { FichaPage } from '../modules/ficha/FichaPage'
import { AnkiPage } from '../modules/flashcards/AnkiPage'
import { RevisarPage } from '../modules/flashcards/RevisarPage'
import { ErrosPage } from '../modules/erros/ErrosPage'
import { ErroEditor } from '../modules/erros/ErroEditor'
import { AssuntosPage } from '../modules/assuntos/AssuntosPage'
import { AjustesPage } from '../modules/ajustes/AjustesPage'
import { QuestoesPage } from '../modules/questoes/QuestoesPage'
import { QuestaoEditor } from '../modules/questoes/QuestaoEditor'
import { ResolverPage } from '../modules/questoes/ResolverPage'
import { SimuladoNovoPage } from '../modules/questoes/SimuladoNovoPage'
import { SimuladoPage } from '../modules/questoes/SimuladoPage'
import { EstatisticasPage } from '../modules/estatisticas/EstatisticasPage'
import { PlanoPage } from '../modules/plano/PlanoPage'
import { BlocoEditor } from '../modules/plano/BlocoEditor'
import { TimerPage } from '../modules/plano/TimerPage'
import { VigiaTimer } from '../modules/plano/VigiaTimer'
import { VigiaSync } from '../modules/ajustes/VigiaSync'
import { RedacaoEditor } from '../modules/escrita/RedacaoEditor'
import { DiscursivaEditor } from '../modules/escrita/DiscursivaEditor'

const ICONES: Record<string, string> = {
  hoje: 'M3 12l9-9 9 9M5 10v10h5v-6h4v6h5V10',
  cartoes: 'M4 6h12v12H4zM8 3h12v12',
  erros: 'M5 4h11l3 3v13H5zM9 10h6M9 14h6',
  questoes: 'M9 9a3 3 0 115 2c-1 .7-2 1.3-2 3M12 18h.01M4 4h16v16H4z',
  plano: 'M4 5h16v15H4zM4 9h16M8 3v4M16 3v4M8 13h3M8 16h6',
  ajustes: 'M12 8a4 4 0 100 8 4 4 0 000-8zM12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M5 19l2-2M17 7l2-2',
}

function ItemNav({ to, rotulo, icone }: { to: string; rotulo: string; icone: string }) {
  return (
    <NavLink
      to={to}
      end={to === '/'}
      className={({ isActive }) =>
        `flex min-h-14 min-w-0 flex-1 flex-col items-center justify-center gap-0.5 text-[11px] font-semibold ${isActive ? 'text-teal-600 dark:text-teal-400' : 'text-slate-500'}`
      }
    >
      <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d={ICONES[icone]} />
      </svg>
      {rotulo}
    </NavLink>
  )
}

function Navegacao() {
  return (
    <nav className="fixed inset-x-0 bottom-0 z-20 border-t border-slate-200 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur dark:border-slate-800 dark:bg-[#0b1220]/95">
      <div className="mx-auto flex max-w-2xl">
        <ItemNav to="/" rotulo="Hoje" icone="hoje" />
        <ItemNav to="/plano" rotulo="Plano" icone="plano" />
        <ItemNav to="/cartoes" rotulo="Cartões" icone="cartoes" />
        <ItemNav to="/questoes" rotulo="Questões" icone="questoes" />
        <ItemNav to="/erros" rotulo="Erros" icone="erros" />
        <ItemNav to="/ajustes" rotulo="Ajustes" icone="ajustes" />
      </div>
    </nav>
  )
}

export function App() {
  useAplicarAparencia()
  return (
    <HashRouter>
      <Routes>
        <Route path="/" element={<HojePage />} />
        <Route path="/cartoes" element={<CartoesPage />} />
        <Route path="/cartoes/novo" element={<CartaoEditor />} />
        <Route path="/cartoes/anki" element={<AnkiPage />} />
        <Route path="/ficha" element={<FichaPage />} />
        <Route path="/cartoes/:id" element={<CartaoEditor />} />
        <Route path="/revisar" element={<RevisarPage />} />
        <Route path="/erros" element={<ErrosPage />} />
        <Route path="/erros/novo" element={<ErroEditor />} />
        <Route path="/erros/:id" element={<ErroEditor />} />
        <Route path="/questoes" element={<QuestoesPage />} />
        <Route path="/questoes/nova" element={<QuestaoEditor />} />
        <Route path="/questoes/resolver" element={<ResolverPage />} />
        <Route path="/questoes/:id" element={<QuestaoEditor />} />
        <Route path="/simulados/novo" element={<SimuladoNovoPage />} />
        <Route path="/simulados/:id" element={<SimuladoPage />} />
        <Route path="/estatisticas" element={<EstatisticasPage />} />
        <Route path="/plano" element={<PlanoPage />} />
        <Route path="/plano/bloco/novo" element={<BlocoEditor />} />
        <Route path="/plano/bloco/:id" element={<BlocoEditor />} />
        <Route path="/timer" element={<TimerPage />} />
        <Route path="/redacoes/nova" element={<RedacaoEditor />} />
        <Route path="/redacoes/:id" element={<RedacaoEditor />} />
        <Route path="/discursivas/nova" element={<DiscursivaEditor />} />
        <Route path="/discursivas/:id" element={<DiscursivaEditor />} />
        <Route path="/assuntos" element={<AssuntosPage />} />
        <Route path="/ajustes" element={<AjustesPage />} />
        <Route path="*" element={<HojePage />} />
      </Routes>
      <Navegacao />
      <VigiaTimer />
      <VigiaSync />
    </HashRouter>
  )
}
