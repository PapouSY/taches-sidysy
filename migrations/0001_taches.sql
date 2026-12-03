-- Tâches personnelles (appli privée, un seul utilisateur)
CREATE TABLE taches (
  id TEXT PRIMARY KEY,
  titre TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  fait INTEGER NOT NULL DEFAULT 0,
  priorite TEXT NOT NULL DEFAULT 'moyenne' CHECK (priorite IN ('basse', 'moyenne', 'haute')),
  categorie TEXT NOT NULL DEFAULT 'autre' CHECK (categorie IN ('travail', 'perso', 'courses', 'sante', 'autre')),
  echeance TEXT,            -- AAAA-MM-JJ
  heure TEXT,               -- HH:MM (facultatif)
  cree TEXT NOT NULL,
  maj TEXT NOT NULL
);
CREATE INDEX idx_taches_fait ON taches(fait, echeance);
CREATE TABLE meta (cle TEXT PRIMARY KEY, valeur TEXT NOT NULL);
