SET LOCAL search_path TO "${appSchema}", pg_catalog;
CREATE TABLE sys_xinjing_ticket_jti (
    issuer VARCHAR(32) NOT NULL CHECK (issuer = 'xinjing'),
    jti VARCHAR(512) COLLATE "C" NOT NULL CHECK (btrim(jti) <> ''),
    expires_at TIMESTAMPTZ NOT NULL,
    consumed_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (issuer, jti)
);
CREATE INDEX ix_xinjing_jti_expires ON sys_xinjing_ticket_jti (expires_at);
