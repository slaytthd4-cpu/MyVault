-- À appliquer avec le propriétaire de myvault_v2.
-- L'Expédition : Flocons, badges et boosters gagnés (docs/EXPEDITION.md).
-- Une ligne par joueur, lue et modifiée par lui seul. Le jeu et sa sauvegarde
-- ne sont jamais envoyés ici. Aucune donnée existante n'est modifiée.
BEGIN;
CREATE TABLE myvault.expeditions (
  user_id uuid PRIMARY KEY REFERENCES myvault.users(id) ON DELETE CASCADE,
  state jsonb NOT NULL CHECK (jsonb_typeof(state) = 'object' AND pg_column_size(state) < 100000),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE myvault.expeditions ENABLE ROW LEVEL SECURITY;
ALTER TABLE myvault.expeditions FORCE ROW LEVEL SECURITY;
CREATE POLICY expedition_own ON myvault.expeditions FOR ALL
  USING (user_id = myvault.current_user_id())
  WITH CHECK (user_id = myvault.current_user_id());
DO $$
BEGIN
  EXECUTE format('CREATE POLICY backup_read ON myvault.expeditions FOR SELECT TO %I USING (true)', current_user);
END;
$$;
REVOKE ALL ON myvault.expeditions FROM PUBLIC;
GRANT SELECT, INSERT, UPDATE, DELETE ON myvault.expeditions TO myvault_authapp;
INSERT INTO myvault.schema_migrations(version) VALUES (20);
COMMIT;
