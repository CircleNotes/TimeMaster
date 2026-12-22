import {useEffect, useRef, type ReactNode, type CSSProperties} from 'react'
import {Rocket, PanelsTopLeft, BookOpen, BriefcaseBusiness, CodeXml, Layers, Check, X, Flag, Star, Diamond} from 'lucide-react'
import {colors, priorities, status, statuses, type Task} from './model'

export const projectIcons=[Rocket,PanelsTopLeft,BookOpen,BriefcaseBusiness,CodeXml,Layers]
export const tint=(index:number)=>({'--tint':colors[index]} as CSSProperties)
export function Badge({icon,color}:{icon:number,color:number}) {
  const Icon=projectIcons[icon]
  return <span className="badge" style={tint(color)}><Icon size={14} strokeWidth={2.15}/></span>
}
export function Status({task,toggle}:{task:Task,toggle?:(t:Task)=>void}) {
  const label=statuses[status(task)]
  const inside=<span className={'status s'+status(task)} style={{'--pct':task.progress+'%'} as CSSProperties}>
    {task.progress===100&&<Check size={12} strokeWidth={3.3}/>}</span>
  return toggle?<button className="toggle" title={label+' · '+(task.progress===100?'标为未开始':'标为已完成')} aria-label={task.title+(task.progress===100?' 取消完成':' 标为完成')}
    onClick={e=>{e.stopPropagation();toggle(task)}}>{inside}</button>:inside
}
export function Flags({task}:{task:Task}) {
  return <>{task.milestone&&<Diamond aria-label="里程碑" className="purple" size={13} fill="currentColor"/>}
    {task.star&&<Star size={14} className="gold" fill="currentColor"/>}
    {task.priority>0&&<Flag aria-label={priorities[task.priority]+'优先级'} className={'priority p'+task.priority} size={13} fill="currentColor"/>}</>
}
export function Overlay({title,close,children,wide=false}:{title:string,close:()=>void,children:ReactNode,wide?:boolean}){
  const dialog=useRef<HTMLDialogElement>(null)
  useEffect(()=>{
    const el=dialog.current!
    el.showModal()
    el.querySelector<HTMLElement>('[data-focus]')?.focus()
    return ()=>el.close()
  },[])
  return <dialog ref={dialog} className={wide?'wide':''} onCancel={e=>{e.preventDefault();close()}} aria-label={title}
    onClick={e=>{if(e.target===dialog.current)close()}}>
    <div className="sheet"><div className="sheet-head"><h2>{title}</h2>
      <button className="circle" aria-label="关闭" onClick={close}><X size={15} strokeWidth={2.3}/></button></div>{children}</div>
  </dialog>
}
export function Confirm({title,message,action,cancel,accept}:{title:string,message:string,action:string,cancel:()=>void,accept:()=>void}) {
  return <Overlay title={title} close={cancel}><p className="description">{message}</p>
    <div className="actions"><button className="soft" data-focus onClick={cancel}>取消</button>
      <button className="primary destructive" onClick={accept}>{action}</button></div></Overlay>
}
export function Segments<T extends string>({value,options,onChange,label}:{value:T,options:readonly T[],onChange:(v:T)=>void,label:string}) {
  return <div className="segments" role="group" aria-label={label}>
    {options.map(v=><button key={v} aria-pressed={v===value} onClick={()=>onChange(v)}>{v}</button>)}</div>
}
