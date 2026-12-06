CREATE TABLE IF NOT EXISTS DemoScenario(id TEXT PRIMARY KEY,payload TEXT NOT NULL CHECK(json_valid(payload)));
