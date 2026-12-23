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
npm test           # 44 testes (agenda, Anki, backup, fila do dia, questões, simulados e fluxo das telas)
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
  modules/    telas: hoje, flashcards, erros, assuntos, ajustes
  domain/     lógica pura com testes: srs (FSRS), anki, backup, hoje (fila), tempo
  db/         esquema Dexie (IndexedDB) e tipos
  ui/         componentes, Markdown/LaTeX, catálogo
```

Detalhes técnicos: o dia de estudo vira às 4h de São Paulo; retenção padrão 90%; intervalo máximo 180 dias; 20 cartões novos por dia (ajustável); erros novos não entram no limite.
