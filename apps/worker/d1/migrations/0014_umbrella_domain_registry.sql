-- Phase 5: initial Umbrella domain registry.
-- Domain records are metadata-first; domain-specific executors are added separately.
CREATE TABLE IF NOT EXISTS umbrella_domains (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL CHECK (length(trim(name)) BETWEEN 1 AND 120),
  category TEXT NOT NULL CHECK (length(trim(category)) BETWEEN 1 AND 80),
  status TEXT NOT NULL DEFAULT 'planned'
    CHECK (status IN ('planned', 'active', 'paused', 'retired')),
  description TEXT NOT NULL DEFAULT '' CHECK (length(description) <= 2000),
  owner_icv TEXT,
  metadata TEXT NOT NULL DEFAULT '{}' CHECK (json_valid(metadata) AND length(metadata) <= 8192),
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_umbrella_domains_status_name
  ON umbrella_domains(status, name);
CREATE INDEX IF NOT EXISTS idx_umbrella_domains_category_name
  ON umbrella_domains(category, name);
CREATE INDEX IF NOT EXISTS idx_umbrella_domains_owner_icv
  ON umbrella_domains(owner_icv) WHERE owner_icv IS NOT NULL;

-- Stable slug IDs make the initial registry deterministic and safe to re-apply.
INSERT OR IGNORE INTO umbrella_domains
  (id, slug, name, category, status, description, metadata, created_at, updated_at)
VALUES
  ('games', 'games', 'Games', 'industry', 'planned', 'Games and interactive products.', '{}', unixepoch(), unixepoch()),
  ('sports', 'sports', 'Sports', 'industry', 'planned', 'Sports products, simulations, and services.', '{}', unixepoch(), unixepoch()),
  ('institute', 'institute', 'Institute', 'institution', 'planned', 'Institute operations and programmes.', '{}', unixepoch(), unixepoch()),
  ('research', 'research', 'Research', 'institution', 'planned', 'Research programmes and environments.', '{}', unixepoch(), unixepoch()),
  ('education', 'education', 'Education', 'industry', 'planned', 'Educational products and services.', '{}', unixepoch(), unixepoch()),
  ('media', 'media', 'Media', 'industry', 'planned', 'Media creation, distribution, and experiences.', '{}', unixepoch(), unixepoch()),
  ('finance', 'finance', 'Finance', 'industry', 'planned', 'Financial products and services.', '{}', unixepoch(), unixepoch()),
  ('economics', 'economics', 'Economics', 'research', 'planned', 'Economic models and research.', '{}', unixepoch(), unixepoch()),
  ('commerce', 'commerce', 'Commerce', 'industry', 'planned', 'Commerce and marketplace operations.', '{}', unixepoch(), unixepoch()),
  ('law', 'law', 'Law', 'institution', 'planned', 'Legal research, policy, and services.', '{}', unixepoch(), unixepoch()),
  ('governance', 'governance', 'Governance', 'institution', 'planned', 'Governance frameworks and operations.', '{}', unixepoch(), unixepoch()),
  ('art', 'art', 'Art', 'industry', 'planned', 'Art, creative tools, and cultural works.', '{}', unixepoch(), unixepoch()),
  ('foundation', 'foundation', 'Foundation', 'institution', 'planned', 'Foundation programmes and stewardship.', '{}', unixepoch(), unixepoch()),
  ('human-performance', 'human-performance', 'Human Performance', 'research', 'planned', 'Human performance research and tools.', '{}', unixepoch(), unixepoch()),
  ('technology', 'technology', 'Technology', 'technology', 'planned', 'Technology products and capabilities.', '{}', unixepoch(), unixepoch()),
  ('quantum', 'quantum', 'Quantum', 'frontier', 'planned', 'Quantum-related research and future products.', '{}', unixepoch(), unixepoch()),
  ('reality', 'reality', 'Reality', 'frontier', 'planned', 'Reality systems and immersive experiences.', '{}', unixepoch(), unixepoch()),
  ('frontier', 'frontier', 'Frontier', 'frontier', 'planned', 'Exploratory and emerging ventures.', '{}', unixepoch(), unixepoch());
