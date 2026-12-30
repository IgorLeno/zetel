-- 013_study_reader.sql
-- Leitor de estudo ativo (SPEC-023). Aditiva: duas tabelas novas, nenhuma
-- existente muda. As duas saem em cascata com o arquivo ou o Zetel.

-- Uma linha por material. `unit` é a página (`p<n>`) ou o anchor da seção e pode
-- deixar de existir quando a fonte muda: por isso não é chave estrangeira.
CREATE TABLE IF NOT EXISTS reading_progress (
  file_id    TEXT PRIMARY KEY REFERENCES zetel_files(id) ON DELETE CASCADE,
  unit       TEXT NOT NULL,
  word       INTEGER NOT NULL,
  read       TEXT NOT NULL,           -- JSON ReadRanges
  recap      TEXT,
  recap_unit TEXT,
  recap_word INTEGER,
  updated_at TEXT NOT NULL
);

-- Só acrescenta. `visto` marca definição já lida; `attempt` 2 é a volta do conceito.
CREATE TABLE IF NOT EXISTS study_answers (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  file_id    TEXT NOT NULL REFERENCES zetel_files(id) ON DELETE CASCADE,
  cue_id     TEXT NOT NULL,
  revision   INTEGER NOT NULL,
  concept_id TEXT NOT NULL,
  attempt    INTEGER NOT NULL CHECK (attempt IN (1, 2)),
  mode       TEXT NOT NULL CHECK (mode IN ('texto', 'voz')),
  result     TEXT NOT NULL CHECK (result IN ('acertou','parcial','errou','nao_sei','pulou','visto')),
  answer     TEXT,
  comment    TEXT,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_study_answers_file ON study_answers (file_id, id);
