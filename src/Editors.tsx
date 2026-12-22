import {useState, type FormEvent} from 'react'
import {ArrowDown, ArrowUp, Check, Diamond, Plus, Star, Trash2, X} from 'lucide-react'
import {colors, predecessors, withPredecessors, overlaps, descendants, day, duration, iso, firstDay, lastDay, makeGroup, priorities, statuses, validDate, type Data, type Project, type Task} from './model'
import {Confirm, Overlay, projectIcons} from './ui'

type EditProps<T> = {item:T, data:Data, submit:(value:T)=>void, close:()=>void, remove?:()=>void}
function EditorFooter({editing,remove,close,canSave=true}:{editing:boolean,remove?:()=>void,close:()=>void,canSave?:boolean}) {
  return <div className="actions">
    {remove&&<button type="button" className="red icon-text push" onClick={remove}><Trash2 size={15}/>删除</button>}
    <button type="button" className="soft" onClick={close}>取消</button>
    <button type="submit" disabled={!canSave} className="primary">{editing?'保存':'创建'}</button>
  </div>
}
export function TaskEditor({item,data,submit,close,remove}:EditProps<Task>){
  const [t,set]=useState(item)
  const [confirm,setConfirm]=useState<'delete'|'discard'|null>(null)
  const update=(part:Partial<Task>)=>set({...t,...part})
  const exit=()=>JSON.stringify(item)===JSON.stringify(t)?close():setConfirm('discard')
  const p=data.projects.find(p=>p.id===t.project)!
  const blocked=descendants(data.tasks,t.id)
  const options=data.tasks.filter(x=>x.project===t.project&&!blocked.has(x.id))
  const ids=predecessors(t)
  const deps=options.filter(x=>ids.includes(x.id))
  const valid=validDate(t.start)&&validDate(t.end)&&t.end>=t.start
  function save(e:FormEvent){
    e.preventDefault()
    if(valid&&t.title.trim())submit({...t,title:t.title.trim()})
  }
  return <Overlay title={remove?'任务详情':'新建任务'} close={exit} wide>
    <form onSubmit={save} onKeyDown={e=>{if(e.key==='Enter'&&(e.metaKey||e.ctrlKey))save(e)}}>
      <div className="fields">
        <div className="hstack title-input">
          <input data-focus required maxLength={120} aria-label="任务名称" placeholder="任务名称" value={t.title} onChange={e=>update({title:e.target.value})}/>
          <button type="button" className={'icon '+(t.star?'gold':'')} aria-label="星标" aria-pressed={t.star} onClick={()=>update({star:!t.star})}><Star size={20} fill={t.star?'currentColor':'none'}/></button>
        </div>
        <div className="pair"><label>项目<select value={t.project} onChange={e=>update({...withPredecessors(t,[]),project:e.target.value,group:data.projects.find(x=>x.id===e.target.value)!.groups[0].id})}>
          {data.projects.map(x=><option value={x.id} key={x.id}>{x.name}</option>)}</select></label>
          <label>分组<select aria-label="分组" value={t.group} onChange={e=>update({group:e.target.value})}>
            {p.groups.map(x=><option value={x.id} key={x.id}>{x.name}</option>)}</select></label>
        </div>
        <div className="hstack">
          <button type="button" className={'chip '+(t.milestone?'selected':'')} aria-pressed={t.milestone}
            onClick={()=>update({milestone:!t.milestone,end:t.start})}><Diamond size={13} fill={t.milestone?'currentColor':'none'}/>里程碑</button>
          <span className="muted">{t.milestone?'单日节点':valid?'共 '+duration(t)+' 天':'请选择有效的日期范围'}</span>
        </div>
        <div className="pair">
          <label>{t.milestone?'日期':'开始日期'}<input required type="date" min={iso(firstDay)} max={iso(lastDay)} value={t.start} onChange={e=>{
            const start=e.target.value
            const len=valid?duration(t):1
            update({start,end:validDate(start)&&(t.milestone||t.end<start)?iso(Math.min(lastDay,day(start)+len-1)):t.end})
          }}/></label>
          {!t.milestone&&<label>结束日期<input required type="date" min={t.start||iso(firstDay)} max={iso(lastDay)} value={t.end} onChange={e=>update({end:e.target.value})}/></label>}
        </div>
        <div className="pair">
          <label>优先级<select value={t.priority} onChange={e=>update({priority:+e.target.value})}>
            {priorities.map((s,i)=><option key={s} value={i}>{s}</option>)}</select></label>
          <label>前置任务<select aria-label="前置任务" value="" onChange={e=>{if(e.target.value)set(withPredecessors(t,[...ids,e.target.value]))}}>
            <option value="">{ids.length?'继续添加…':'选择前置任务…'}</option>
            {options.filter(x=>!ids.includes(x.id)).map(x=><option key={x.id} value={x.id}>{x.title}</option>)}</select></label>
        </div>
        {!!deps.length&&<div className="group-fields">{deps.map(dep=>
          <div className="hstack" key={dep.id}>
            <span className="ellipsis">{dep.title}</span><span className="spacer"/>
            <span className={overlaps(t,dep)?'warning':'muted'}>{overlaps(t,dep)?'排期冲突 · ':''}{dep.end}{dep.milestone?' 里程碑':' 结束'}</span>
            <button type="button" className="icon" aria-label={'移除前置任务 '+dep.title} onClick={()=>set(withPredecessors(t,ids.filter(id=>id!==dep.id)))}><X size={14}/></button>
          </div>)}</div>}
        {item.project!==t.project&&data.tasks.some(x=>predecessors(x).includes(t.id))&&<div className="warning">移到其他项目后，原项目中的任务会解除与此任务的依赖。</div>}
        <div className="hstack progress-field"><span>进度</span><input aria-label="进度" type="range" min={0} max={100} value={t.progress} onChange={e=>update({progress:+e.target.value})}/><b>{t.progress}%</b>
          <select aria-label="任务状态" value={t.progress===100?2:t.progress>0?1:0} onChange={e=>update({progress:[0,50,100][+e.target.value]})}>
            {statuses.map((s,i)=><option key={s} value={i}>{s}</option>)}</select></div>
        <textarea aria-label="备注" rows={3} placeholder="添加备注…" value={t.note} onChange={e=>update({note:e.target.value})}/>
      </div>
      <EditorFooter canSave={!!t.title.trim()&&valid} editing={!!remove} remove={remove?()=>setConfirm('delete'):undefined} close={exit}/>
    </form>
    {confirm==='delete'&&<Confirm title="删除任务？" message={'将删除“'+item.title+'”并解除相关依赖。'} action="删除任务" accept={remove!} cancel={()=>setConfirm(null)}/>}
    {confirm==='discard'&&<Confirm title="放弃修改？" message="本次修改尚未保存。" action="放弃修改" accept={close} cancel={()=>setConfirm(null)}/>}
  </Overlay>
}
export function ProjectEditor({item,data,submit,close,remove}:EditProps<Project>) {
  const [p,set]=useState(item)
  const [confirm,setConfirm]=useState<'delete'|'discard'|null>(null)
  const exit=()=>JSON.stringify(item)===JSON.stringify(p)?close():setConfirm('discard')
  const update=(part:Partial<Project>)=>set({...p,...part})
  const tasks=data.tasks.filter(t=>t.project===p.id)
  const move=(i:number,j:number)=>{
    const groups=[...p.groups]
    groups.splice(j,0,...groups.splice(i,1))
    update({groups})
  }
  const names=p.groups.map(g=>g.name.trim())
  const valid=!!p.name.trim()&&names.every(Boolean)&&new Set(names).size===names.length
  return <Overlay title={remove?'编辑项目':'新建项目'} close={exit}>
    <form onSubmit={e=>{e.preventDefault();if(valid)submit({...p,name:p.name.trim(),groups:p.groups.map((g,i)=>({...g,name:names[i]}))})}}>
      <div className="fields">
      <input className="large-input" data-focus placeholder="项目名称" aria-label="项目名称" maxLength={60} required value={p.name} onChange={e=>update({name:e.target.value})}/>
      <div className="choices">{projectIcons.map((Icon,i)=><button type="button" key={i} className="icon" aria-label={'图标 '+(i+1)} aria-pressed={i===p.icon} onClick={()=>update({icon:i})}
        style={i===p.icon?{color:'white',background:colors[p.color]}:{}}><Icon size={18}/></button>)}</div>
      <div className="choices">{colors.map((c,i)=><button type="button" key={c} style={{background:c}} className="swatch" aria-label={'颜色 '+(i+1)} aria-pressed={i===p.color} onClick={()=>update({color:i})}>{p.color===i&&<Check size={16}/>}</button>)}</div>
      <div className="group-label">任务分组<button className="icon-text blue" type="button" onClick={()=>update({groups:[...p.groups,makeGroup('',(p.groups.at(-1)?.color??0)+1)]})}><Plus size={14}/>添加分组</button></div>
      <div className="group-fields">{p.groups.map((g,i)=>{
        const change=(patch:Partial<typeof g>)=>update({groups:p.groups.map(x=>x===g?{...g,...patch}:x)})
        const used=tasks.some(t=>t.group===g.id)
        return <div className="hstack" key={g.id}>
          <button type="button" className="dot" title="切换分组颜色" style={{background:colors[g.color]}} onClick={()=>change({color:(g.color+1)%colors.length})}/>
          <input required value={g.name} aria-label={'分组 '+(i+1)} maxLength={40} placeholder="分组名称" onChange={e=>change({name:e.target.value})}/>
          <button type="button" className="icon" title="上移" disabled={i===0} onClick={()=>move(i,i-1)}><ArrowUp size={15}/></button>
          <button type="button" className="icon" title="下移" disabled={i===p.groups.length-1} onClick={()=>move(i,i+1)}><ArrowDown size={15}/></button>
          <button type="button" className="icon" title={used?'请先移走组内任务':'移除分组'} disabled={p.groups.length===1||used} onClick={()=>update({groups:p.groups.filter(x=>x!==g)})}><X size={15}/></button>
        </div>
      })}</div>
      {new Set(names).size!==names.length&&<div className="warning">请使用不同的分组名称。</div>}</div>
      <EditorFooter canSave={valid} editing={!!remove} remove={remove?()=>setConfirm('delete'):undefined} close={exit}/>
    </form>
    {confirm==='delete'&&<Confirm title="删除项目？" message={'将删除“'+item.name+'”及其中的 '+tasks.length+' 个任务。'} action="删除项目" accept={remove!} cancel={()=>setConfirm(null)}/>}
    {confirm==='discard'&&<Confirm title="放弃修改？" message="本次修改尚未保存。" action="放弃修改" accept={close} cancel={()=>setConfirm(null)}/>}
  </Overlay>
}
