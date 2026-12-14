-- estimated ai spending per calendar month, in millionths of a us dollar (see worker/ai-budget.js)
CREATE TABLE IF NOT EXISTS ai_spend(month TEXT PRIMARY KEY, micro INTEGER NOT NULL DEFAULT 0);
