import {useState} from 'react'
import {CalendarDays, ChevronRight, Folder, Plus} from 'lucide-react'
import {day, duration, md, status, statuses, type Task, type Group, type Project} from './model'
import {Flags, Status, tint} from './ui'

export type Section={group:Group, project:Project, tasks:Task[]}
export type Row={section:Section,task?:Task}
export type ViewProps={
  sections:Section[], open:(t:Task)=>void, toggle:(t:Task)=>void, change:(t:Task)=>void,
  create:(s?:Section,progress?:number)=>void, collapsed:string[], collapse:(id:string)=>void, now:number
}
export function flatRows(sections:Section[],collapsed:string[]):Row[]{
  return sections.flatMap(section=>[{section},...collapsed.includes(section.group.id)?[]:section.tasks.map(task=>({section,task}))])
}
export function GroupLine({section,props,timeline=false}:{section:Section,props:ViewProps,timeline?:boolean}) {
  const g=section.group
  const folded=props.collapsed.includes(g.id)
  return <div className="group-line" style={tint(g.color)}>
    <button className="section-name" aria-expanded={!folded} onClick={()=>props.collapse(g.id)}>
      <ChevronRight className={folded?'':'expanded'} size={14} strokeWidth={2.6}/>
      {timeline?<span className="phase-dot"/>:<Folder size={16} fill="currentColor" className="folder" strokeWidth={1.7}/>}
      <span className="ellipsis">{g.name}</span><span className="count">{section.tasks.length}</span>
    </button>
    <button className="icon add-in-group" title={'在'+g.name+'中新建任务'} onClick={()=>props.create(section)}><Plus size={15}/></button>
  </div>
}
export function Name({task,props}:{task:Task,props:ViewProps}){
  return <div className="task-name">
    <Status task={task} toggle={props.toggle}/>
    <button className={'name-open '+(task.progress===100?'done':'')} onClick={()=>props.open(task)} title={task.title}><span className="ellipsis">{task.title}</span>
      <Flags task={task}/></button>
  </div>
}
export function ListView(props:ViewProps) {
  return <div className="table-shell list">
    <div className="list-row list-heading"><span>任务名称</span><span>开始日期</span><span>结束日期</span><span>工期</span><span>进度</span></div>
    {flatRows(props.sections,props.collapsed).map(({task:t,section:s})=>t?
      <div key={t.id} className="list-row">
        <Name task={t} props={props}/>
        <button onClick={()=>props.open(t)}>{t.start}</button><button className={day(t.end)<props.now&&t.progress!==100?'red':''} onClick={()=>props.open(t)}>{t.end}</button>
        <span>{t.milestone?'里程碑':duration(t)+' 天'}</span>
        <button className="percent" onClick={()=>props.open(t)} style={tint(s.group.color)}>
          <span className="track"><i style={{width:t.progress+'%'}}/></span>{t.progress}%</button>
      </div>:<GroupLine key={s.group.id} props={props} section={s}/>)}
  </div>
}
export function Board(props:ViewProps) {
  const [hover,setHover]=useState(-1)
  const items=props.sections.flatMap(section=>section.tasks.map(t=>({t,section})))
  return <div className="board">{statuses.map((name,i)=>{
    const tasks=items.filter(({t})=>status(t)===i)
    return <section className={'lane '+(i===hover?'drop':'')} key={name} onDragOver={e=>{e.preventDefault();setHover(i)}}
      onDragLeave={e=>{if(!e.currentTarget.contains(e.relatedTarget as Node))setHover(-1)}}
      onDrop={e=>{
        e.preventDefault();setHover(-1)
        const task=items.find(({t})=>t.id===e.dataTransfer.getData('text/plain'))?.t
        if(task&&status(task)!==i)props.change({...task,progress:[0,50,100][i]})
      }}>
      <div className="lane-heading"><i className={'lane-dot state'+i}/>{name}<span className="count">{tasks.length}</span>
        <button className="icon" aria-label={'添加'+name+'任务'} onClick={()=>props.create(undefined,[0,50,100][i])}><Plus size={16}/></button></div>
      {tasks.map(({t,section})=><article className="card" key={t.id} draggable onDragStart={e=>{e.dataTransfer.setData('text/plain',t.id);e.dataTransfer.effectAllowed='move'}} onDragEnd={()=>setHover(-1)} style={tint(section.group.color)} onClick={()=>props.open(t)}>
        <div className="card-group"><span>{section.group.name}</span><Flags task={t}/></div>
        <div className="card-title"><Status task={t} toggle={props.toggle}/><button>{t.title}</button></div>
        <div className="card-dates"><CalendarDays size={13}/>{md(day(t.start))}{t.start!==t.end&&' – '+md(day(t.end))}
          <span>{t.progress}%</span></div>
      </article>)}
    </section>
  })}</div>
}
