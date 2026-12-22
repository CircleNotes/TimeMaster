export type Group = {id:string, name:string, color:number}
export type Project = {id:string, name:string, icon:number, color:number, groups:Group[], fitOnOpen?:boolean}
export type Task = {
  id:string, project:string, group:string, title:string, note:string, start:string, end:string,
  progress:number, priority:number, star:boolean, milestone:boolean, after:string, alsoAfter?:string[]
}
export type Data = {version:1, projects:Project[], tasks:Task[], prefs?:{links:boolean,weekend:boolean}, active?:string}
export type View = '甘特图'|'列表'|'看板'
export const colors = ['#4279F5','#9070F4','#15AF94','#F29B41','#EB6280','#409DC9']
export const priorities = ['无','低','中','高']
export const statuses = ['未开始','进行中','已完成']
export const status = (t:Task) => t.progress===100 ? 2 : t.progress===0 ? 0 : 1
export const uid = () => crypto.randomUUID()
export const day = (iso:string) => Date.parse(iso+'T00:00:00Z') / 86400000
export const iso = (num:number) => new Date(num*86400000).toISOString().slice(0,10)
export const today = () => {
  const now = new Date()
  return iso(Math.floor((now.getTime()-now.getTimezoneOffset()*60000)/86400000))
}
export const md = (n:number) => {
  const d = new Date(n*86400000)
  return (d.getUTCMonth()+1)+'月'+d.getUTCDate()+'日'
}
export const weekDay = (n:number) => ((n+3)%7+7)%7 // Monday = 0
export const firstDay = day('1900-01-01'), lastDay = day('2199-12-31')
export function validDate(s:string) {
  if (typeof s !== 'string' || !/^\d{4}-\d\d-\d\d$/.test(s)) return false
  const n=day(s)
  return n>=firstDay && n<=lastDay && iso(n)===s
}
export const duration = (t:Task) => day(t.end)-day(t.start)+1
export function newTask(p:Project, group=p.groups[0].id, start=today()):Task {
  return {id:uid(), project:p.id, group, title:'', note:'', start, end:start, progress:0, priority:0, star:false, milestone:false, after:''}
}
export const makeGroup = (name:string,index:number):Group => ({id:uid(), name, color:index%colors.length})
export function example():Data {
  const p:Project = {id:uid(),name:'读书会筹备',color:0,icon:0,
    groups:['选书与策划','活动准备','现场安排'].map(makeGroup)}
  const start = day(today())-9
  const tasks:Task[]=[]
  function add(g:number,title:string,a:number,b:number,progress:number,priority=0,after=0,milestone=false,star=false) {
    tasks.push({...newTask(p,p.groups[g].id,iso(start+a)),title,end:iso(start+b),progress,priority,
      after:after?tasks[after-1].id:'',milestone,star})
  }
  add(0,'征集阅读兴趣',0,2,100)
  add(0,'整理候选书单',2,4,100,3)
  add(0,'拟定讨论提纲',4,6,100,0,1)
  add(0,'选书确认',7,7,100,0,3,true)
  add(1,'制作邀请卡',5,9,80,2)
  add(1,'邀请分享嘉宾',7,12,50,3,0,false,true)
  add(1,'整理共读材料',9,12,25)
  add(1,'确认分享顺序',13,15,0,0,6)
  add(2,'检查投影设备',14,16,0,2)
  add(2,'布置会场',16,18,0)
  add(2,'打印签到表',15,18,0)
  add(2,'读书会开场',19,19,0,3,10,true,true)
  const personal:Project = {id:uid(),name:'个人成长',color:2,icon:2,groups:[makeGroup('学习计划',2)]}
  const design:Project = {id:uid(),name:'个人网站改版',color:1,icon:1,groups:[makeGroup('设计',1),makeGroup('开发',0)]}
  tasks.push({...newTask(design),title:'整理作品集',progress:30,end:iso(start+12)},
    {...newTask(personal,personal.groups[0].id,iso(start+11)),title:'整理本周读书笔记',star:true})
  return {version:1,projects:[p,design,personal],tasks}
}

// Keep the first predecessor in the original backup field.
export function predecessors(t:Task):string[] {
  return t.after ? [t.after,...(t.alsoAfter??[])] : []
}
export function withPredecessors(t:Task,ids:string[]):Task {
  const next={...t,after:ids[0]??''}
  if(ids.length>1)next.alsoAfter=ids.slice(1)
  else delete next.alsoAfter
  return next
}
function unlink(t:Task,id:string) {
  const ids=predecessors(t)
  return ids.includes(id)?withPredecessors(t,ids.filter(x=>x!==id)):t
}
// Milestones are zero-duration events. A successor may start on the same day.
export function overlaps(t:Task,previous:Task) {
  return previous.milestone?t.start<previous.start:t.start<=previous.end
}
export function replaceTask(data:Data,t:Task) {
  const existing=data.tasks.find(prev=>prev.id===t.id)
  const next=existing ? data.tasks.map(prev=>prev.id===t.id?t:prev) : [...data.tasks,t]
  return {...data,tasks:next.map(x=>x.project!==t.project?unlink(x,t.id):x)}
}
export function deleteTask(data:Data,id:string) {
  return {...data,tasks:data.tasks.filter(t=>t.id!==id).map(t=>unlink(t,id))}
}
export function shift(t:Task,delta:number,mode:'move'|'start'|'end'):Task {
  const a=day(t.start), b=day(t.end)
  const d = Math.max(mode==='end'?a-b:firstDay-a, Math.min(mode==='start'?b-a:lastDay-b,delta))
  return {...t,start:iso(mode==='end'?a:a+d),end:iso(mode==='start'?b:b+d)}
}
// Exclude the current task and its descendants from the predecessor menu.
export function descendants(tasks:Task[],id:string) {
  const links=new Map<string,string[]>()
  for (const t of tasks) for(const id of predecessors(t)) {
    if (!links.has(id)) links.set(id,[])
    links.get(id)!.push(t.id)
  }
  const seen=new Set([id])
  for (const key of seen) for (const child of links.get(key)??[]) seen.add(child)
  return seen
}
export function validate(data:Data):Data {
  const check=(ok:unknown)=>{if(!ok)throw new Error('备份格式或任务关系有误')}
  const text=(s:unknown)=>typeof s==='string' && !!s.trim()
  const index=(i:number,n:number)=>Number.isInteger(i)&&i>=0&&i<n
  const ids=new Set<string>()
  const unique=(id:string)=>{check(text(id)&&!ids.has(id)&&!['all','today','star'].includes(id));ids.add(id)}
  check(data?.version===1 && Array.isArray(data.projects) && Array.isArray(data.tasks))
  if(data.prefs!==undefined)check(typeof data.prefs.links==="boolean"&&typeof data.prefs.weekend==="boolean")
  if(data.active!==undefined)check(text(data.active))
  const groups=new Map<string,string>()
  for (const p of data.projects) {
    unique(p.id)
    check(p.fitOnOpen===undefined||typeof p.fitOnOpen==="boolean")
    check(text(p.name)&&index(p.icon,6)&&index(p.color,colors.length)&&Array.isArray(p.groups)&&p.groups.length)
    for (const g of p.groups) {
      unique(g.id)
      groups.set(g.id,p.id)
      check(text(g.name)&&index(g.color,colors.length))
    }
  }
  const tasks=new Map<string,Task>()
  for(const t of data.tasks) {
    unique(t.id)
    check(text(t.title)&&typeof t.note==='string'&&typeof t.after==='string'&&text(t.project)&&groups.get(t.group)===t.project)
    check(typeof t.star==='boolean'&&typeof t.milestone==='boolean'&&index(t.progress,101)&&index(t.priority,4))
    check(validDate(t.start)&&validDate(t.end)&&t.start<=t.end&&(!t.milestone||t.start===t.end))
    tasks.set(t.id,t)
  }
  // Count incoming links so a cycle on any branch fails validation.
  const incoming=new Map<string,number>()
  const outgoing=new Map<string,string[]>()
  const roots:string[]=[]
  for (const task of data.tasks) {
    check(task.alsoAfter===undefined||(task.after&&Array.isArray(task.alsoAfter)))
    const ids=predecessors(task)
    check(new Set(ids).size===ids.length)
    incoming.set(task.id,ids.length)
    if(!ids.length)roots.push(task.id)
    for(const id of ids){
      check(tasks.get(id)?.project===task.project)
      if(!outgoing.has(id))outgoing.set(id,[])
      outgoing.get(id)!.push(task.id)
    }
  }
  for(const id of roots)for(const child of outgoing.get(id)??[]){
    const left=incoming.get(child)!-1
    incoming.set(child,left)
    if(!left)roots.push(child)
  }
  check(roots.length===tasks.size)
  return data
}
