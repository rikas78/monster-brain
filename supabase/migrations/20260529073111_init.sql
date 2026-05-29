-- ============================================
-- MONSTER BRAIN · DATABASE MASTER SCHEMA
-- ============================================

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- USERS
CREATE TABLE IF NOT EXISTS users (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    email TEXT UNIQUE,
    created_at TIMESTAMP DEFAULT NOW()
);

-- PROJECTS
CREATE TABLE IF NOT EXISTS projects (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name TEXT NOT NULL UNIQUE,
    description TEXT,
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_projects_name ON projects(name);

-- OVERSEER INSTANCES
CREATE TABLE IF NOT EXISTS overseer_instances (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    project_id UUID REFERENCES projects(id) ON DELETE CASCADE,
    status TEXT DEFAULT 'idle',
    created_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_overseer_project ON overseer_instances(project_id);

-- KEEPERS
CREATE TABLE IF NOT EXISTS keepers (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name TEXT UNIQUE NOT NULL,
    role TEXT NOT NULL,
    created_at TIMESTAMP DEFAULT NOW()
);

INSERT INTO keepers (name, role)
VALUES
('Analytica', 'Analisi'),
('Orderly', 'Ordine'),
('Spark', 'Creatività'),
('Wildshift', 'Mutazione'),
('Growflow', 'Crescita'),
('Calmmind', 'Stabilità'),
('Empathos', 'Empatia')
ON CONFLICT DO NOTHING;

-- MACROSS
CREATE TABLE IF NOT EXISTS macross (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    code TEXT NOT NULL UNIQUE,
    keeper TEXT NOT NULL,
    description TEXT,
    payload JSONB,
    created_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_macross_keeper ON macross(keeper);

-- MEMORY
CREATE TABLE IF NOT EXISTS memory (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    project_id UUID REFERENCES projects(id) ON DELETE CASCADE,
    key TEXT NOT NULL,
    value JSONB NOT NULL,
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_memory_project ON memory(project_id);
CREATE INDEX IF NOT EXISTS idx_memory_key ON memory(key);

-- TASKS
CREATE TABLE IF NOT EXISTS tasks (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    project_id UUID REFERENCES projects(id) ON DELETE CASCADE,
    assigned_to TEXT NOT NULL,
    type TEXT NOT NULL,
    payload JSONB,
    status TEXT DEFAULT 'pending',
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_tasks_project ON tasks(project_id);
CREATE INDEX IF NOT EXISTS idx_tasks_assigned ON tasks(assigned_to);

-- LOGS
CREATE TABLE IF NOT EXISTS logs (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    source TEXT NOT NULL,
    project_id UUID REFERENCES projects(id) ON DELETE SET NULL,
    message TEXT,
    data JSONB,
    created_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_logs_source ON logs(source);
CREATE INDEX IF NOT EXISTS idx_logs_project ON logs(project_id);

-- ROUTING
CREATE TABLE IF NOT EXISTS routing (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    trigger TEXT NOT NULL,
    handler TEXT NOT NULL,
    created_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_routing_trigger ON routing(trigger);

-- VIEWS
CREATE OR REPLACE VIEW project_status AS
SELECT 
    p.id,
    p.name,
    oi.status AS overseer_status,
    COUNT(t.*) FILTER (WHERE t.status='pending') AS pending_tasks,
    COUNT(t.*) FILTER (WHERE t.status='done') AS completed_tasks
FROM projects p
LEFT JOIN overseer_instances oi ON oi.project_id = p.id
LEFT JOIN tasks t ON t.project_id = p.id
GROUP BY p.id, oi.status;

CREATE OR REPLACE VIEW memory_overview AS
SELECT 
    p.name AS project,
    m.key,
    m.value,
    m.updated_at
FROM memory m
JOIN projects p ON p.id = m.project_id;

-- FUNCTIONS
CREATE OR REPLACE FUNCTION add_log(source TEXT, project UUID, msg TEXT, data JSONB)
RETURNS VOID AS $$
BEGIN
    INSERT INTO logs (source, project_id, message, data)
    VALUES (source, project, msg, data);
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE FUNCTION save_memory(pid UUID, k TEXT, v JSONB)
RETURNS VOID AS $$
BEGIN
    INSERT INTO memory (project_id, key, value)
    VALUES (pid, k, v)
    ON CONFLICT (project_id, key)
    DO UPDATE SET value = EXCLUDED.value, updated_at = NOW();
END;
$$ LANGUAGE plpgsql;
