---
task_id: "005"
delivery_commit: cf61839
remote: "origin/main"
closed_at: 2026-12-30
---

# Handoff 005 — Guardar onde parou

- FULL, duas revisões; focados, E2E do curador, test:ci, typecheck, build,
  cobertura e diff-check PASS.
- Entregue: migration `013_study_reader.sql` (`reading_progress` e
  `study_answers`), `lib/study-progress-service.ts`, rota `progress` e
  `useReadingProgress`. A posição volta ao reabrir o material.
- Acrescentado ao plano: se a seção existe mas a palavra guardada não, a leitura
  continua no fim do trecho com "O material mudou; continuei do fim deste trecho".

## Limites conhecidos

- A migration só roda ao iniciar o servidor.
- Se o texto mudou mas a palavra guardada ainda existe, não há aviso: seria preciso
  guardar o hash da fonte.
- No Markdown, a rota aceita seção de outro arquivo do mesmo Zetel, porque
  `zetel_pages` não guarda o arquivo.
