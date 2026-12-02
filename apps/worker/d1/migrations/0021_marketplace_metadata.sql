-- Reserved for future verified ranking and analytics; no automatic tracking is implied.
ALTER TABLE marketplace_products ADD COLUMN recommendation_score REAL NOT NULL DEFAULT 0;
ALTER TABLE marketplace_products ADD COLUMN download_count INTEGER NOT NULL DEFAULT 0 CHECK (download_count >= 0);
ALTER TABLE marketplace_products ADD COLUMN view_count INTEGER NOT NULL DEFAULT 0 CHECK (view_count >= 0);
ALTER TABLE marketplace_products ADD COLUMN rating REAL NOT NULL DEFAULT 0 CHECK (rating >= 0 AND rating <= 5);
