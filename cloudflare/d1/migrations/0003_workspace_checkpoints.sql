CREATE TABLE IF NOT EXISTS DemoWorkspace(sandbox TEXT PRIMARY KEY,environment_id TEXT NOT NULL REFERENCES DemoState(id));
CREATE TABLE IF NOT EXISTS DemoSnapshot(id TEXT PRIMARY KEY,sandbox TEXT NOT NULL,environment_id TEXT NOT NULL,label TEXT NOT NULL,payload TEXT NOT NULL CHECK(json_valid(payload)),created_at INTEGER NOT NULL);
CREATE TRIGGER IF NOT EXISTS snapshot_immutable_update BEFORE UPDATE ON DemoSnapshot BEGIN SELECT RAISE(ABORT,'Snapshot is immutable');END;
CREATE TRIGGER IF NOT EXISTS snapshot_immutable_delete BEFORE DELETE ON DemoSnapshot BEGIN SELECT RAISE(ABORT,'Snapshot is immutable');END;
