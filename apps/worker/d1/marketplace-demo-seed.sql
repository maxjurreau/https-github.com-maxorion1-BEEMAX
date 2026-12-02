-- Explicit demo catalog seed; do not use as proof of an actual product release.
INSERT OR IGNORE INTO marketplace_products (id, slug, title, category, description, short_description, price_minor, currency, status, featured, tags, difficulty) VALUES
('demo-identity-foundations','identity-physics-foundations','Identity Physics Foundations','Research','Explore the foundations of identity physics.','Identity physics foundations.',4900,'USD','published',1,'["identity","physics"]','beginner'),
('demo-identity-applied','identity-physics-applied','Identity Physics Applied','Research','Explore applications of identity physics.','Applied identity physics.',9900,'USD','published',0,'["identity","physics"]','intermediate'),
('demo-sim-pack','max-sim-scenario-pack','MAX-SIM Scenario Pack','Simulation','Explore MAX-SIM scenarios.','MAX-SIM scenarios.',7900,'USD','published',1,'["simulation","scenarios"]','beginner'),
('demo-sports-pack','sports-forecast-pack','Sports Forecast Pack','Simulation','Explore sports forecasting scenarios.','Sports forecasting scenarios.',2900,'USD','published',0,'[]',NULL),
('demo-portal-template','portal-os-startup-template','Portal-OS Startup Template','Software','Explore a Portal-OS startup template.','Portal-OS starter template.',14900,'USD','published',0,'[]',NULL),
('demo-beemax-framework','beemax-architecture-framework','BEEMAX Architecture Framework','Software','Explore the BEEMAX architecture framework.','BEEMAX architecture.',19900,'USD','published',1,'[]',NULL),
('demo-think-tank','think-tank-volume-1','Think Tank Volume 1','Knowledge','Explore Think Tank Volume 1.','Think Tank Volume 1.',3900,'USD','published',0,'[]',NULL),
('demo-jurreauism','jurreauism-collection','Jurreauism Collection','Art','Explore the Jurreauism Collection.','Jurreauism Collection.',5900,'USD','published',0,'[]',NULL),
('demo-decision','strategic-decision-playbook','Strategic Decision Playbook','Knowledge','Explore the Strategic Decision Playbook.','Strategic decisions.',8900,'USD','published',0,'[]',NULL),
('demo-creator-os','creator-operating-system','Creator Operating System','Education','Explore the Creator Operating System.','Creator operating system.',11900,'USD','published',0,'[]',NULL);
