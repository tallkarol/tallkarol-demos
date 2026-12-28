-- Separate visitor journeys. No reads/writes against the store, Woo, or portal.
CREATE TABLE IF NOT EXISTS edi_journey (
 visitor uuid NOT NULL, run uuid NOT NULL, step text NOT NULL,
 detail jsonb NOT NULL, at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(visitor,run,step)
);
CREATE INDEX IF NOT EXISTS edi_visit_time ON edi_journey(visitor, at);
CREATE TABLE IF NOT EXISTS edi_quota (
 bucket text NOT NULL, day date NOT NULL DEFAULT current_date,
 calls integer NOT NULL DEFAULT 1, PRIMARY KEY(bucket,day)
);
-- Holds only aggregate mover report data. No visitor IDs or API credentials.
CREATE TABLE IF NOT EXISTS edi_google_reports (
 id integer PRIMARY KEY CHECK(id=1), report jsonb NOT NULL,
 checked timestamptz NOT NULL DEFAULT clock_timestamp()
);
