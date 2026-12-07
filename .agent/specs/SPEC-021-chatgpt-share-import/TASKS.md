# Tarefas

| ID | Titulo | Bloqueada por | Status |
| --- | --- | --- | --- |
| 001 | Fixture anonimizada do JSON de compartilhamento | — | DRAFT |
| 002 | Transcricao em memoria do ramo ativo | 001 | DRAFT |
| 003 | Buscar compartilhamento e destilar relatorio pela IA | 002 | DRAFT |
| 004 | Importar relatorio destilado no Zetel | 003 | DRAFT |
| 005 | UI de importacao e validacao humana | 004 | DRAFT |

Perfis planejados: 001 FAST; 002 STANDARD; 003 FULL (requisição externa,
SSRF, limites); 004 FULL (persistência, dados privados); 005 STANDARD.

Regras:

- Uma tarefa vertical por sessao; nenhuma tarefa absorve a seguinte.
- `state.json` e o frontmatter operacional sao a fonte do status.
