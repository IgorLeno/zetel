---
task_id: "004"
delivery_commit: 5ae0f30
remote: "origin/main"
closed_at: 2026-12-30
---

# Handoff 004 — Ler PDF na tela

- STANDARD, uma revisão; focados, E2E do curador, test:ci, typecheck e
  diff-check PASS.
- Portão da 003: o Igor aprovou o leitor em 2026-12-30 e pediu "implemente o
  restante das features".
- Entregue: `components/reader/PdfText.tsx`, `lib/pdfjs-client.ts`; PDF com a
  mesma faixa, ritmo, atalhos, clique e rolagem do Markdown.
- Diferença do plano: o topo da caixa é `m[5] - 0,8 × altura`, porque a fórmula do
  plano terminava na linha de base e cortava "g" e "p".

## Limites conhecidos

- Em PDF de duas colunas a faixa ocupa a largura inteira da página.
- Texto girado recebe caixa horizontal.
- O texto do PDF não pode ser selecionado neste leitor e os links não são clicáveis;
  `?view=pdf` continua disponível para isso.
