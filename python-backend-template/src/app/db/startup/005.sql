CREATE TABLE app.sys_xinjing_ticket_jti (
    application VARCHAR(128) NOT NULL,
    environment VARCHAR(12) NOT NULL,
    issuer VARCHAR(32) NOT NULL CHECK (issuer = 'xinjing'),
    jti VARCHAR(512) COLLATE "C" NOT NULL CHECK (btrim(jti) <> ''),
    expires_at TIMESTAMP WITH TIME ZONE NOT NULL,
    consumed_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP NOT NULL,
    CONSTRAINT pk_xj_ticket_jti PRIMARY KEY (application, environment, issuer, jti)
);
CREATE INDEX ix_xj_jti_expires ON app.sys_xinjing_ticket_jti (application, environment, expires_at);
CREATE INDEX ix_login_session_expires ON app.sys_login_session (application, environment, expires_at);
