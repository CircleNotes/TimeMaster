import {test} from 'node:test'
import assert from 'node:assert/strict'
import {example,validate,day,iso,weekDay,shift,deleteTask,descendants,duration,replaceTask} from '../src/model.ts'
test('date math is independent of timezone and leap years',()=>{
  assert.equal(iso(day('2028-02-28')+1),'2028-02-29')
  assert.equal(weekDay(day('2026-12-14')),0)
  assert.equal(weekDay(day('1968-01-07')),6)
})
test('editing dates keeps ordered endpoints and valid duration',()=>{
  const t=example().tasks[0]
  assert.equal(duration(shift(t,2,'move')),duration(t))
  assert.equal(duration(shift(t,-40,'end')),1)
  assert.equal(duration(shift(t,40,'start')),1)
  assert.equal(duration(shift(t,1,'end')),duration(t)+1)
})
test('backups round trip and invalid links are rejected',()=>{
  const data=example()
  assert.deepEqual(validate(JSON.parse(JSON.stringify(data))),data)
  const [first,,third,fourth]=data.tasks
  assert(descendants(data.tasks,first.id).has(fourth.id))
  assert.throws(()=>validate(replaceTask(data,{...first,after:third.id})))
  assert.throws(()=>validate(replaceTask(data,{...first,after:'missing'})))
  assert.throws(()=>validate(replaceTask(data,{...first,progress:-1})))
  assert.throws(()=>validate(replaceTask(data,{...first,start:'2026-02-31'})))
  assert.throws(()=>validate(replaceTask(data,{...first,group:'unknown'})))
  assert.throws(()=>validate({...data,tasks:[first,first]}))
  assert.throws(()=>validate({...data,version:2}))
  assert.equal(validate(deleteTask(data,first.id)).tasks.find(t=>t.id===third.id).after,'')
  const p=data.projects[1]
  const moved=validate(replaceTask(data,{...first,project:p.id,group:p.groups[0].id}))
  assert.equal(moved.tasks.find(t=>t.id===third.id).after,'')
})
test('multiple prerequisites, same-day milestones and branches',async()=>{
  const {predecessors,withPredecessors,overlaps}=await import('../src/model.ts')
  const data=example()
  const [a,b,c,d]=data.tasks
  const join=withPredecessors(c,[a.id,b.id])
  const linked=validate(replaceTask(data,join))
  assert.deepEqual(predecessors(join),[a.id,b.id])
  assert(descendants(linked.tasks,b.id).has(d.id))
  assert.throws(()=>validate(replaceTask(linked,{...b,after:d.id})))
  assert.throws(()=>validate(replaceTask(linked,{...join,alsoAfter:[a.id]})))
  assert.throws(()=>validate(replaceTask(linked,{...join,alsoAfter:[data.tasks.at(-1).id]})))
  const remain=validate(deleteTask(linked,a.id)).tasks.find(t=>t.id===c.id)
  assert.deepEqual(predecessors(remain),[b.id])
  assert(!overlaps({...c,start:d.end},d))
  assert(overlaps({...c,start:b.end},b))
  const other=data.projects[1]
  const moved=validate(replaceTask(linked,{...b,project:other.id,group:other.groups[0].id}))
  assert.deepEqual(predecessors(moved.tasks.find(t=>t.id===c.id)),[a.id])
})
