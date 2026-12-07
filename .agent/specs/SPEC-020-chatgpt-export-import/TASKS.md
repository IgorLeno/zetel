# Tarefas

| ID | Titulo | Bloqueada por | Status |
| --- | --- | --- | --- |
| 001 | Fixture real do export e campos confirmados | — | DRAFT |
| 002 | Transcricao em memoria do ramo ativo | 001 | DRAFT |
| 003 | Localizar no export e destilar relatorio pela IA | 002 | DRAFT |
| 004 | Importar relatorio destilado no Zetel | 003 | DRAFT |
| 005 | UI de importacao e validacao humana | 004 | DRAFT |

Perfis planejados: 001 FAST; 002 STANDARD; 003 STANDARD (sem persistência;
eleva para FULL se tocar segurança de caminhos além do reuso de
`channel-inbox`); 004 FULL (persistência, dados privados); 005 STANDARD.

Regras:

- Uma tarefa vertical por sessao; nenhuma tarefa absorve a seguinte.
- 002 só começa depois de D4 decidida na 001.
- `state.json` e o frontmatter operacional sao a fonte do status.
