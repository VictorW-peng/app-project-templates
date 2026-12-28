// Offline schema evidence from the reviewed DDL alone. No credentials or running cluster.
import { readFile, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
const { PGlite } = await import(pathToFileURL(resolve(process.argv[2])).href)
for (const [root, schema, scripts] of [
  ['java-backend-template/app-server/src/main/resources/db/', 'public', ['framework/V1__application.sql', 'framework/V2__xinjing.sql', 'framework/V3__agent_permission.sql','framework/V4__reserved_admin.sql']],
  ['python-backend-template/src/app/db/startup/', 'app', ['001.sql','002.sql','003.sql','004.sql']],
]) {
  const db = new PGlite()
  const read = name => readFile(root + name, 'utf8')
  try {
    await db.exec(await read('project-meta.sql'))
    const metadataObjects = (await db.query(await read('inventory.sql'))).rows
    if (schema === 'app') await db.exec('CREATE SCHEMA app')
    for (const name of scripts) {
      await db.exec('BEGIN;\n' + (await read(name)).replace('${appSchema}', schema) + '\nCOMMIT;')
    }
    const manifest = JSON.parse(await read(schema === 'app' ? 'objects-004.json' : 'objects-4.json'))
    const names = objects => objects.map(({kind,object_name,parent_name}) =>
      [kind,object_name,parent_name].join(':')).sort()
    const actual = (await db.query(await read('inventory.sql'))).rows.filter(o => o.schema_name === schema)
    if (JSON.stringify(names(manifest)) !== JSON.stringify(names(actual))) throw Error('Review object inventory')
    async function columns(namespace) {
      const query = (await read('columns.sql')).replace('?', '$1')
      const { rows } = await db.query(query, [namespace])
      return Object.fromEntries(rows.map(x => [x.table_name,x.columns]))
    }
    const shape = { metadataObjects, metadata:await columns('project_meta'), framework:await columns(schema) }
    const data = JSON.stringify(shape, null, 2) + '\n'
    if (process.argv[3] === '--write') await writeFile(root+'shape.json', data)
    else if (data !== (await read('shape.json')).replaceAll('\r\n', '\n')) throw Error('Review DDL shape changes')
    console.log(schema, metadataObjects.length, Object.keys(shape.framework).length)
  } finally { await db.close() }
}
