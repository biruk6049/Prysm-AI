import {strict as assert} from 'node:assert'
import {createHash} from 'node:crypto'
import {DatabaseSync} from 'node:sqlite'
import {supportedNumbers} from '../lib/verify.ts'
import {series,windowData} from '../lib/market.ts'
import {readFileSync} from 'node:fs'
assert.ok(supportedNumbers('Volume 1,010.50 and +1.20%','1,010.50 +1.20%'))
assert.ok(!supportedNumbers('Volume 999','Volume 1234'))
assert.ok(!supportedNumbers('-15%','15%'))
const data={BTC:JSON.parse(readFileSync('public/BTC.json','utf8'))}
for(const end of ['2024-02-29','2025-06-30']){
 assert.ok(series(data,'BTC',end).every(row=>row[0]<=end))
 assert.ok(windowData(data,'BTC',end,'1M').at(-1)[0]===end)
}
const db=new DatabaseSync(process.env.PRYSM_DB||'prysm.sqlite',{readOnly:true})
const row=db.prepare('select * from observations limit 1').get()
assert.ok(row)
const hash=s=>createHash('sha256').update(s).digest('hex')
assert.equal(hash(row.body),row.id)
assert.notEqual(hash(row.body+' '),row.id)
const tmp=new DatabaseSync(':memory:')
for(const {sql} of db.prepare("select sql from sqlite_master where tbl_name='observations' and sql is not null order by type").all())tmp.exec(sql)
tmp.prepare('insert into observations values(?,?,?,?)').run(row.id,row.slot,row.locked,row.body)
assert.throws(()=>tmp.exec('update observations set body="changed"'.replace('"changed"',"'changed'")),/Immutable/)
assert.throws(()=>tmp.exec('delete from observations'),/Immutable/)
console.log('Passed number checking, replay cutoff, fingerprint and append-only tests')
