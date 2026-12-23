# MedTrack 2027

App pessoal de estudos para o vestibular de Medicina: flashcards com repetição espaçada (FSRS), caderno de erros, contagem regressiva das provas e backup em JSON. É um PWA: abre no navegador, instala no celular e no PC e funciona sem internet. Os dados ficam só no aparelho.

## Fase 1 (pronta)

- **Hoje:** revisões do dia (cartões vencidos, novos e erros), contagem regressiva, lembrete de backup.
- **Cartões:** criar e editar com Markdown e LaTeX, filtros, sessão de revisão com 4 notas (Errei, Difícil, Bom, Fácil) e treino dos errados no fim.
- **Anki:** importar e exportar no formato texto (pergunta na 1ª linha, resposta nas seguintes, linha em branco entre cartões) e exportar CSV para o Anki.
- **Erros:** caderno com os 8 tipos de erro, origem obrigatória (oficial ou AUTORAL), revisão programada e flashcard gerado com um toque.
- **Assuntos:** disciplina › assunto › subassunto e datas dos vestibulares.
- **Ajustes:** tema, fonte, retenção, novos por dia, backup JSON (exportar, importar substituindo ou mesclando) e cópias automáticas diárias (as 7 últimas).

## Fase 2 (pronta)

- **Banco de questões:** enunciado em texto e/ou imagem (foto ou print), alternativas, gabarito, resposta esperada (discursiva), resolução, banca, instituição, ano, disciplina, assunto, dificuldade e etiquetas. Origem obrigatória; questão AUTORAL fica marcada e nunca passa por oficial.
- **Resolver:** blocos de questões com cronômetro por questão e por bloco, nível de confiança (Chutei, Em dúvida, Tenho certeza), correção na hora e resolução.
- **Caderno de erros automático:** errou (ou acertou em parte), o erro entra no caderno já preenchido com a origem, o que você marcou e o gabarito. Dá para desligar em Ajustes.
- **Simulados:** filtros por banca, instituição, assunto, dificuldade e situação (inéditas, erradas), quantidade e tempo (sem limite, por questão ou total). Dá para pausar e continuar; o tempo esgotado entrega sozinho. Resultado com acertos, aproveitamento (estimativa), tempo médio contra o tempo disponível e desempenho por disciplina.
- **Escolha das questões:** primeiro as inéditas, depois as que você errou por último, depois as já acertadas.

## Fase 3 (pronta)

- **Estatísticas** (Hoje › Ver estatísticas, ou Ajustes): taxa de acerto geral, por disciplina, assunto e banca, evolução semanal (12 semanas), retenção nos cartões, tempo médio por questão, simulados com aproveitamento (rotulado como estimativa) e padrões de erro por disciplina. Período de 30 dias, 90 dias ou tudo; só questões ou questões + cartões.
- **Mapa de domínio:** cada assunto fica fraco (abaixo de 60%), em progresso ou dominado (a partir de 85%), pelo desempenho dos últimos 90 dias com meia-vida de 14 dias, e só com pelo menos 3 respostas recentes. Subassuntos contam no assunto.
- **Tempo contra a prova:** preencha os minutos por questão de cada vestibular (pelo edital) e o app compara com o seu tempo médio nas questões daquela banca.
- **Painel na tela Hoje:** sequência de dias estudados, tempo da semana por disciplina e alertas (disciplina parada há 7 dias ou mais; o mesmo tipo de erro 3 vezes em 30 dias na mesma disciplina).

## Fase 4 (pronta)

- **Plano › Semana:** cronograma semanal por blocos (dia, início, fim, disciplina, assunto, atividade, anotação), montado por você; dá para criar o mesmo bloco em vários dias de uma vez. Avisa quando dois blocos se sobrepõem, sem impedir.
- **Timer de estudo:** Pomodoro (foco e pausa configuráveis) ou estudo livre, com pausa. Conta pelos horários, então dá para sair da tela ou fechar o app. Só o foco conta como estudo. Ao encerrar, salva a sessão por disciplina e assunto.
- **Revisões 24h, 7 dias e 30 dias:** encerrar uma sessão de teoria agenda as três revisões do assunto (sem duplicar se já houver um ciclo aberto). Aparecem na tela Hoje e em Plano › Revisões, com o botão Revisei e o atalho para revisar cartões e erros daquele assunto.
- **Plano › Distribuição:** horas sugeridas por disciplina = peso que você dá (0 a 5) × (1 + taxa de erro dos últimos 30 dias), comparadas com o que está no cronograma.
- **Tela Hoje:** timer em andamento, blocos do cronograma de hoje (com Começar) e revisões de assunto do dia. O tempo da semana passa a somar as sessões do timer, sem contar duas vezes as revisões e questões feitas durante uma sessão.

## Fase 5 (pronta)

- **Questões › Redação:** cada redação corrigida com tema, banca, data, quem corrigiu, nota por critério, problemas apontados e comentários (o texto é opcional).
  - **ENEM:** 5 competências de 0 a 200 (de 40 em 40), total 1000.
  - **FUVEST:** 4 critérios com pesos 3, 2, 3, 2 e níveis de 1 a 4, conforme o documento da FUVEST para o Simulado de Redação 2027 (o app mostra a soma ponderada, de 10 a 40).
  - **VUNESP:** Tema, Estrutura e Expressão (critérios de um anexo da VUNESP; como o material não traz a pontuação, o app usa 0 a 10 em cada um).
  - **UERJ:** nota única de 0 a 20 (o edital informa o valor da redação, sem detalhar critérios).
  - **Outra banca:** você monta os critérios (nome, mínimo, máximo, peso).
  - Gráfico de evolução das notas, média por critério ("onde você perde ponto") e problemas recorrentes nas últimas correções.
- **Questões › Discursivas:** enunciado, origem, minha resposta, resposta ideal, nota estimada (0 a 10), o que faltou e tipo de falha; média por disciplina e as falhas mais comuns. Ao resolver uma discursiva do banco, o atalho "Registrar em Discursivas" já preenche tudo.

## Fase 6 (pronta)

- **Ficha do aluno** (Ajustes › Ficha do aluno): junta o que você escreve (objetivo, prioridades, rotina, dificuldades, observações) com o que o app mede: provas e dias que faltam, nível por disciplina (acerto recente dos últimos 90 dias), assuntos fracos, em progresso e dominados, tempo por semana, cronograma, padrões de erro e alertas, redação por banca (média, critério mais fraco, problemas recorrentes), discursivas, simulados e cartões. Baixe como `ficha_do_aluno.md` ou copie.
- **Pacote para IA:** a ficha + os erros mais recentes (5 a 30) com a questão de origem, em texto pronto para colar numa conversa com um tutor de IA.
- **Anki (.apkg):** em Cartões › Anki, o botão "Baixar pacote do Anki (.apkg)" gera um baralho MedTrack 2027 com um subbaralho por disciplina; os cartões entram como novos, Markdown vira formatação e o LaTeX vira fórmula do Anki. Exportar de novo atualiza os mesmos cartões no Anki em vez de duplicar. Testado importando no Anki 26.11.
- **IA com a API do Claude:** "Explicar com IA" no caderno de erros e depois de responder uma questão, e "Gerar questões autorais do assunto" no erro (você escolhe quais vão para o banco; entram como AUTORAL, com a etiqueta IA e a origem "Gerada com IA"). A chave da API é sua, criada no Console da Anthropic, e fica só no aparelho (localStorage), fora do banco, do backup e da ficha. Cada uso é cobrado na sua conta da API; o modelo (Opus 5.6, Sonnet 5.6 ou Haiku 5.5) se escolhe em Ajustes.
- **Sincronização (Ajustes › Sincronização):** os mesmos dados no celular e no PC por um repositório privado seu no GitHub (arquivo `medtrack-dados.json`). Sincroniza ao abrir o app, ao sair dele, ao voltar a internet e a cada 5 minutos; em cada registro vence a versão alterada por último, e exclusões também viajam. Na primeira vez, as disciplinas, os vestibulares e os assuntos com o mesmo nome nos dois aparelhos viram um só. A chave de acesso fica só no aparelho.
  - **Configurar (uma vez):** no GitHub, crie um repositório novo marcado como **Private** (por exemplo `medtrack-dados`). Depois, em Settings › Developer settings › Personal access tokens › Fine-grained tokens › Generate new token: escolha a validade, em Repository access marque **Only select repositories** com esse repositório e, em Repository permissions, ponha **Contents: Read and write**. Copie a chave e cole no app, junto com `seu-usuario/medtrack-dados`, em cada aparelho.

## Usar no dia a dia

Abra o endereço do app (ver "Publicar") e instale:

- **Android (Chrome):** menu ⋮ › Instalar app.
- **iPhone (Safari):** Compartilhar › Adicionar à Tela de Início.
- **PC Windows (Chrome ou Edge):** ícone de instalar na barra de endereço.

Celular e PC guardam dados separados. Para levar de um para o outro: Ajustes › Exportar backup num aparelho e Ajustes › Importar backup no outro.

## Para desenvolver (opcional, precisa do Node.js 20 ou mais novo)

```bash
npm install
npm run dev        # abre em http://localhost:5173
npm test           # 111 testes (agenda, Anki e .apkg, backup, fila do dia, questões, simulados, estatísticas, cronograma, timer, redação, ficha, IA, sincronização e fluxo das telas)
npm run build      # gera a pasta dist/, pronta para publicar
npm run preview    # testa o build localmente
```

## Publicar

A pasta `dist/` é um site estático. Qualquer hospedagem https serve:

- **GitHub Pages (em uso):** o código fica na branch `main` e o site pronto (conteúdo de `dist/` + `.nojekyll`) na branch `gh-pages`, publicada em https://iaanbraga4.github.io/MedTrack2027/.
- **Netlify:** arraste a pasta `dist/` na página de deploy manual do Netlify.

O app usa caminhos relativos e rotas com `#`, então funciona em qualquer subpasta sem configuração.

## Estrutura

```
src/
  app/        rotas, navegação, abertura (cópia automática)
  modules/    telas: hoje, plano (cronograma e timer), flashcards, questões, erros, estatísticas, assuntos, ajustes
  domain/     lógica pura com testes: srs (FSRS), anki, backup, hoje (fila), questões, simulados, estatísticas, plano, timer, escrita (redação e discursivas), ficha, ia (pedidos e respostas), tempo
  db/         esquema Dexie (IndexedDB) e tipos
  ui/         componentes, Markdown/LaTeX, catálogo
```

Detalhes técnicos: o dia de estudo vira às 4h de São Paulo; retenção padrão 90%; intervalo máximo 180 dias; 20 cartões novos por dia (ajustável); erros novos não entram no limite.
