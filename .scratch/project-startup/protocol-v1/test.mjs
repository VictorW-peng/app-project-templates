// Optional isolated contract check. Supply a local PGlite module, no database URL.
import {readFile} from 'node:fs/promises'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'

const file = name => readFile(new URL(name, import.meta.url), 'utf8')
const ddl = await file('project-meta.sql')
const {PGlite} = await import(pathToFileURL(process.argv[2]))
const db = new PGlite()
try {
  await db.exec('BEGIN')
  await db.exec(ddl)
  await db.exec(await file('example.sql'))
  await db.exec('COMMIT')
  const read = async sql => (await db.query(sql)).rows
  assert.deepEqual(await read('SELECT state, revision FROM project_meta.revision_stream'), [{state:'ready', revision:'001'}])
  await assert.rejects(db.exec(await file('example.sql')), /duplicate|unique/i)
  await assert.rejects(db.exec("UPDATE project_meta.revision_stream SET state='unknown'"))
  await assert.rejects(db.exec("UPDATE project_meta.database_owner SET environment='staging'"))
  await db.exec("CREATE ROLE agent_m LOGIN; CREATE ROLE agent_r LOGIN; CREATE ROLE unrelated LOGIN")
  await db.exec("SELECT project_meta.approve_domain('agentscope','agent','agentscope','alembic','agent_m','agent_r')")
  await assert.rejects(db.exec("SELECT project_meta.approve_domain('light_app','agent','light_app','alembic','agent_m','agent_r')"))
  await db.exec('SET SESSION AUTHORIZATION agent_m')
  await assert.rejects(db.exec("SELECT project_meta.begin_stream('app','framework','app','alembic_version','001','001','002',NULL,'[]')"))
  await db.exec("SELECT project_meta.begin_stream('agentscope','agentscope','agentscope','alembic_version','a',NULL,'a',NULL,'[]')")
  await db.exec("SELECT project_meta.finish_stream('agentscope','agentscope','a')")
  await db.exec('RESET SESSION AUTHORIZATION; SET SESSION AUTHORIZATION agent_r')
  assert.equal((await read('SELECT * FROM project_meta.database_owner')).length,1)
  await assert.rejects(db.exec('DELETE FROM project_meta.managed_domain'))
  await assert.rejects(db.exec("SELECT project_meta.finish_stream('agentscope','agentscope','a')"))
  await db.exec('RESET SESSION AUTHORIZATION; SET SESSION AUTHORIZATION unrelated')
  await assert.rejects(db.exec('DELETE FROM project_meta.database_owner'))
  await assert.rejects(db.exec("SELECT project_meta.finish_stream('app','framework','001')"))
  console.log('v1 sample, uniqueness, states and unauthorized access passed')
} finally {
  await db.close()
}
