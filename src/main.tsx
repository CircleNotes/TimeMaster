import {useEffect, useLayoutEffect, useState, useRef} from 'react'
import {createRoot} from 'react-dom/client'
import {CalendarDays, Star, Layers3, Plus, PanelLeft, Search, Settings2, CircleEllipsis, SlidersHorizontal, ChevronDown, Check, CircleCheck, ChartNoAxesGantt, Columns3, List, Download, Upload, Settings, Diamond, FolderPlus, CircleAlert, Undo2, HardDrive, X} from 'lucide-react'
import {validate, predecessors, overlaps, day, today, deleteTask, replaceTask, uid, newTask, makeGroup, statuses, priorities, status, type Task, type Data, type View, type Project} from './model'
import {native, load, save, backup, restore, observeTitlebar, themePreference, type Theme} from './storage'
import {Overlay, Badge, Confirm, Flags, Status} from './ui'
import {TaskEditor, ProjectEditor} from './Editors'
import {Gantt} from './Gantt'
import {ListView, Board, type Section, type ViewProps} from './Views'
import './styles.css'

type Dialog={kind:'task',task:Task}|{kind:'project',project:Project,thenAdd?:boolean}|{kind:'settings'}|{kind:'import',data:Data}|{kind:'search'}
const nav=[{id:'today',name:'今天',icon:CalendarDays},{id:'all',name:'全部任务',icon:Layers3},{id:'star',name:'星标任务',icon:Star}]
const tabs=[{name:'甘特图',icon:ChartNoAxesGantt},{name:'列表',icon:List},{name:'看板',icon:Columns3}] as const
const themes=[['light','诸葛亮'],['dark','诸葛暗'],['system','跟随系统']] as const
type Toast={text:string,undo?:Data}
function projectDate(tasks:Task[],now:number) {
  let nearest=now,distance=Infinity
  for(const t of tasks){
    const date=Math.max(day(t.start),Math.min(day(t.end),now))
    if(Math.abs(date-now)<distance){nearest=date;distance=Math.abs(date-now)}
  }
  return distance<7?now:nearest
}
function App({initial,initialTheme}:{initial:Data,initialTheme:Theme}){
  const [data,setData]=useState(initial)
  const [theme,setTheme]=useState(initialTheme)
  useLayoutEffect(()=>{
    const root=document.documentElement
    const system=matchMedia('(prefers-color-scheme: dark)')
    root.dataset.theme=theme
    const sync=()=>root.classList.toggle('dark',theme==='dark'||(theme==='system'&&system.matches))
    sync()
    if(theme==='system'){
      system.addEventListener('change',sync)
      return ()=>system.removeEventListener('change',sync)
    }
  },[theme])
  const [active,setActive]=useState(initial.projects.find(p=>p.id===initial.active)?.id??initial.projects[0]?.id??'all')
  const [view,setView]=useState<View>('甘特图')
  const [date,setDate]=useState(today)
  const now=day(date)
  const [focus,setFocus]=useState<{date:number,id?:string,fit?:boolean}>(()=>({fit:initial.projects.find(p=>p.id===active)?.fitOnOpen,date:projectDate(initial.tasks.filter(t=>t.project===active),now)}))
  const [modal,setModal]=useState<Dialog|null>(null)
  const [toast,setToast]=useState<Toast|null>(null)
  const [saving,setSaving]=useState(false)
  const [error,setError]=useState('')
  const [collapsed,setCollapsed]=useState<string[]>([])
  const [sidebar,setSidebar]=useState(true)
  const [filter,setFilter]=useState(-1)
  const [priority,setPriority]=useState(-1)
  const [popover,setPopover]=useState(false)
  const [query,setQuery]=useState('')
  const writes=useRef(Promise.resolve())
  const pop=useRef<HTMLDivElement>(null)
  const project=data.projects.find(p=>p.id===active)
  const smart=nav.find(s=>s.id===active)
  const prefs=data.prefs??{links:true,weekend:true}
  const name=project?.name??smart?.name??'全部任务'
  const blockDrag=!!modal||popover
  useLayoutEffect(()=>observeTitlebar(blockDrag),[blockDrag,sidebar,active,name])
  const filtered=filter!==-1||priority!==-1
  function matches(t:Task,id:string){
    return id==='today'?t.start<=date&&t.end>=date:id==='star'?t.star:id==='all'||id===t.project
  }
  const base=data.tasks.filter(t=>matches(t,active))
  const shown=base.filter(t=>(filter<0||status(t)===filter)&&(priority<0||t.priority===priority))
  const done=base.filter(t=>t.progress===100).length
  const sections:Section[]=project?project.groups.map(group=>({group,project,tasks:shown.filter(t=>t.group===group.id)})):
    data.projects.map(p=>({project:p,group:{id:p.id,name:p.name,color:p.color},tasks:shown.filter(t=>t.project===p.id)})).filter(s=>s.tasks.length)
  const message=(text:string,undo?:Data)=>setToast({text,undo})
  useEffect(()=>{
    const timer=setInterval(()=>setDate(today()),30000)
    return ()=>clearInterval(timer)
  },[])
  useEffect(()=>{
    if(!toast)return
    const timer=setTimeout(()=>setToast(null),toast.undo?7500:3200)
    return ()=>clearTimeout(timer)
  },[toast])
  useEffect(()=>{
    function outside(e:PointerEvent) {if(!pop.current?.contains(e.target as Node))setPopover(false)}
    document.addEventListener('pointerdown',outside)
    return ()=>document.removeEventListener('pointerdown',outside)
  },[])
  function store(next:Data,notice?:string){
    validate(next)
    setData(next)
    if(notice)message(notice,data)
    setSaving(true)
    const update=writes.current.then(()=>save(next)).then(()=>setError('')).catch(e=>setError(String(e.message??e)))
    writes.current=update
    void update.then(()=>{if(update===writes.current)setSaving(false)})
  }
  function togglePreference(key:keyof typeof prefs){
    const next={...prefs,[key]:!prefs[key]}
    store({...data,prefs:next})
    // Undoing a task edit should keep the current display choice.
    if(toast?.undo)setToast({...toast,undo:{...toast.undo,prefs:next}})
  }
  function clearFilter(){setFilter(-1);setPriority(-1)}
  function select(id:string,task?:Task,src=data){
    setActive(id);clearFilter();setPopover(false);setCollapsed([])
    const tasks=src.tasks.filter(t=>matches(t,id))
    const first=projectDate(tasks,now)
    setFocus({date:task?day(task.start):first,id:task?.id,fit:!task&&src.projects.find(p=>p.id===id)?.fitOnOpen})
  }
  function go(id:string){
    select(id)
    if(data.projects.some(p=>p.id===id)&&data.active!==id)store({...data,active:id})
  }
  function newProject(thenAdd=false){
    const index=data.projects.length%6
    setModal({kind:'project',project:{id:uid(),name:'',icon:index,color:index,groups:[makeGroup('默认分组',index)]},thenAdd})
  }
  function create(section?:Section,progress=0) {
    const p=section?.project??project??data.projects[0]
    if(!p){newProject(true);return}
    const t=newTask(p,project?section?.group.id:undefined)
    setModal({kind:'task',task:{...t,star:active==='star',progress,priority:Math.max(0,priority)}})
  }
  const open=(task:Task)=>setModal({kind:'task',task})
  function change(t:Task){
    const old=data.tasks.find(x=>x.id===t.id)!
    const dates=t.start!==old.start||t.end!==old.end
    const before=predecessors(t)
    const conflict=data.tasks.some(x=>(before.includes(x.id)&&overlaps(t,x))||(predecessors(x).includes(t.id)&&overlaps(x,t)))
    store(replaceTask(data,t),dates?(conflict?'排期已更新，存在依赖重叠':'已调整排期'):t.progress===100?'任务已完成':'已更新进度')
  }
  function toggle(t:Task){change({...t,progress:t.progress===100?0:100})}
  function saveTask(t:Task){
    const old=data.tasks.find(x=>x.id===t.id)
    const jump=!old||t.project!==old.project||t.start!==old.start||t.group!==old.group||!matches(t,active)
    const dest=project||!matches(t,active)?t.project:active
    const next=replaceTask(data,t)
    if(jump){
      if(!nav.some(n=>n.id===dest))next.active=dest
      select(dest,t,next)
    } else if(filter>=0&&filter!==status(t)||priority>=0&&priority!==t.priority)clearFilter()
    store(next,old?'已保存任务':'已创建任务')
    close()
  }
  function saveProject(p:Project){
    const exists=data.projects.some(x=>x.id===p.id)
    const next={...data,projects:exists?data.projects.map(x=>x.id===p.id?p:x):[...data.projects,p],active:p.id}
    store(next,exists?'已更新项目':'已创建项目')
    select(p.id,undefined,next)
    if(modal?.kind==='project'&&modal.thenAdd)open(newTask(p))
    else close()
  }
  function removeProject(p:Project){
    const projects=data.projects.filter(x=>x.id!==p.id)
    const next={...data,projects,tasks:data.tasks.filter(t=>t.project!==p.id),active:projects[0]?.id}
    store(next,'已删除项目');select(next.active??'all',undefined,next);close()
  }
  function undo(){
    if(!toast?.undo)return
    const prior=toast.undo
    store(prior)
    if(prior.projects.length!==data.projects.length||!smart&&!prior.projects.some(x=>x.id===active))select(prior.projects.find(p=>p.id===prior.active)?.id??prior.projects[0]?.id??'all',undefined,prior)
    message('已撤销')
  }
  function close(){setModal(null)}
  function search(){setQuery('');setModal({kind:'search'})}
  async function exportFile(){
    try{if(await backup(data)){close();message('已导出备份')}}catch{close();message('导出失败，请检查保存位置')}
  }
  async function importFile(){
    try{const next=await restore();if(next)setModal({kind:'import',data:next})}
    catch{close();message('无法读取备份，请选择有效的时间管理大师 JSON 文件')}
  }
  function command(action:string){
    if(modal)return
    setPopover(false)
    switch(action){
      case 'new':create();break
      case 'project':newProject();break
      case 'settings':setModal({kind:'settings'});break
      case 'search':search();break
      case 'sidebar':setSidebar(!sidebar);break
      case 'today':setView('甘特图');setFocus({date:now});break
      case 'import':void importFile();break
      case 'export':void exportFile();break
      case '列表':case '甘特图':case '看板':setView(action);break
    }
  }
  useEffect(()=>{
    const menu=(e:Event)=>command((e as CustomEvent).detail)
    const key=(e:KeyboardEvent)=>{
      if(e.key==='Escape')setPopover(false)
      if(modal||!(e.metaKey||e.ctrlKey))return
      const actions:Record<string,string>={n:e.shiftKey?'project':'new',k:'search',f:'search',',':'settings','1':'甘特图','2':'列表','3':'看板',t:'today'}
      const action=actions[e.key.toLowerCase()]
      if(action){e.preventDefault();command(action)}
      if(e.key==='z'&&toast?.undo){e.preventDefault();undo()}
    }
    window.addEventListener('shixu',menu)
    window.addEventListener('keydown',key)
    return ()=>{window.removeEventListener('shixu',menu);window.removeEventListener('keydown',key)}
  })
  const props:ViewProps={now,sections,open,create,toggle,change,collapsed,collapse:id=>setCollapsed(collapsed.includes(id)?collapsed.filter(x=>x!==id):[...collapsed,id])}
  const tools=<div className="popover-anchor" ref={pop}>
    <button className={'filter icon-text '+(filtered||popover?'selected':'')} aria-expanded={popover} onClick={()=>setPopover(!popover)}><SlidersHorizontal size={15}/>筛选{filtered&&' · '+shown.length}<ChevronDown size={12}/></button>
    {popover&&<div className="popover">
      <div className="group-label">筛选任务<button className="blue" onClick={clearFilter}>重置</button></div>
      <label>状态<select value={filter} onChange={e=>setFilter(+e.target.value)}><option value="-1">全部状态</option>{statuses.map((s,i)=><option value={i} key={s}>{s}</option>)}</select></label>
      <label>优先级<select value={priority} onChange={e=>setPriority(+e.target.value)}><option value="-1">全部优先级</option>{priorities.map((s,i)=><option value={i} key={s}>{s}</option>)}</select></label>
      <button className="primary" onClick={()=>setPopover(false)}>完成</button></div>}
  </div>
  const sideButton=<button className="icon" title={sidebar?'隐藏侧边栏':'显示侧边栏'} onClick={()=>setSidebar(!sidebar)}><PanelLeft size={18}/></button>
  return <div className={'app '+(native?'native ':'browser ')+(sidebar?'':'compact')}>
    {sidebar&&<aside>
      <div className="sidebar-top">{!native&&<div className="wordmark">时间管理大师</div>}{sideButton}</div>
      <button className="search-bar" onClick={search}><Search size={15}/>搜索任务<kbd>⌘ F</kbd></button>
      <div className="navigation">
        {nav.map(({id,name,icon:Icon})=><button key={id} className={'nav '+id} aria-current={active===id} onClick={()=>go(id)}>
          <Icon size={18} strokeWidth={2.1}/><span>{name}</span><small>{data.tasks.filter(t=>matches(t,id)&&t.progress!==100).length||''}</small>
        </button>)}
        <div className="subhead">我的项目<button className="icon" aria-label="新建项目" title="新建项目  ⇧⌘N" onClick={()=>newProject()}><Plus size={17}/></button></div>
        {data.projects.map(p=><div key={p.id} className="project-link">
          <button className="nav" aria-current={active===p.id} onClick={()=>go(p.id)}>
            <Badge icon={p.icon} color={p.color}/><span className="ellipsis">{p.name}</span>
            <small>{data.tasks.filter(t=>t.project===p.id&&t.progress!==100).length||''}</small>
          </button>
          <button className="project-edit icon" title={'编辑'+p.name} onClick={()=>setModal({kind:'project',project:p})}><CircleEllipsis size={16}/></button>
        </div>)}
      </div>
      <div className="side-bottom">
        <button className="icon-text" onClick={()=>newProject()}><FolderPlus size={17}/>添加项目</button>
        <button className="icon" title="设置与备份" onClick={()=>setModal({kind:'settings'})}><Settings size={18}/></button>
      </div>
    </aside>}
    <main>
      <div className="main-head">
        {!sidebar&&sideButton}
        <div className="heading">
          <div className="hstack"><h1 className="ellipsis" title={name}>{name}</h1>
            {project&&<button className="icon edit" title="编辑项目" onClick={()=>setModal({kind:'project',project})}><CircleEllipsis size={18}/></button>}
          </div>
          <div className="summary"><div className="track"><i style={{width:(!base.length?0:done/base.length*100)+'%'}}/></div>
            <span>已完成 {done} / {base.length}</span></div>
        </div>
        <div className="segments views" role="group" aria-label="任务视图">
          {tabs.map(({name,icon:Icon})=><button key={name} aria-pressed={view===name} onClick={()=>setView(name)}><Icon size={16} strokeWidth={2.1}/>{name}</button>)}
        </div>
        <button className="primary new" onClick={()=>create()} title="新建任务  ⌘N"><Plus size={17} strokeWidth={2.4}/>新建任务</button>
      </div>
      {view==='甘特图'&&shown.length>0?<Gantt {...props} weekend={prefs.weekend} links={prefs.links} toggleLinks={()=>togglePreference('links')} tools={tools} focus={focus}/>:<>
        <div className="toolbar"><strong>{shown.length} 个任务</strong><div className="spacer"/>{tools}</div>
        {shown.length?(view==='列表'?<ListView {...props}/>:<Board {...props}/>):<div className="empty">
          <ChartNoAxesGantt size={44}/><h2>{filtered?'没有符合条件的任务':active==='today'?'今天还没有安排':active==='star'?'还没有星标任务':'还没有任务'}</h2>
          <button className="icon-text blue" onClick={()=>filtered?clearFilter():create()}>{!filtered&&<Plus size={16}/>}{filtered?'清除筛选':'新建任务'}</button>
        </div>}
      </>}
      <footer>
        <div className="legend">{statuses.map((s,i)=><span key={s}><Status task={{progress:[0,50,100][i]} as Task}/>{s}</span>)}<span><Diamond size={13} className="purple" fill="currentColor"/>里程碑</span></div>
        <div className="spacer"/>
        {error?<button className="red icon-text" onClick={exportFile}><CircleAlert size={14}/>保存失败，导出备份</button>:<span className="storage"><CircleCheck size={14}/>{saving?'正在保存…':native?'已保存到本机':'已保存到浏览器'}</span>}
        <button className="icon-text display-settings" onClick={()=>setModal({kind:'settings'})}><Settings2 size={15}/>显示设置</button>
      </footer>
      {error&&<div className="save-error">{error}<button onClick={()=>store(data)}>重试保存</button></div>}
    </main>
    {toast&&!modal&&<div role="status" className="toast"><Check size={16}/>{toast.text}{toast.undo&&<button onClick={undo}><Undo2 size={14}/>撤销</button>}<button aria-label="关闭提示" onClick={()=>setToast(null)}><X size={14}/></button></div>}
    {modal?.kind==='task'&&<TaskEditor data={data} item={modal.task} submit={saveTask} close={close}
      remove={data.tasks.some(t=>t.id===modal.task.id)?()=>{store(deleteTask(data,modal.task.id),'已删除任务');close()}:undefined}/>}
    {modal?.kind==='project'&&<ProjectEditor data={data} item={modal.project} submit={saveProject} close={close}
      remove={data.projects.some(p=>p.id===modal.project.id)?()=>removeProject(modal.project):undefined}/>}
    {modal?.kind==='settings'&&<Overlay title="设置与备份" close={close}>
      <div className="fields preferences">
        <div role="group" aria-label="外观主题">
          <div className="group-label">外观主题</div>
          <div className="themes">
            {themes.map(([id,name])=><button key={id} aria-pressed={theme===id}
              onClick={()=>void themePreference(id).then(setTheme)}>
              <span aria-hidden="true" className={'theme-preview '+id}/>{name}
            </button>)}
          </div>
        </div>
        <div className="pref-set">
          {(['links','weekend'] as const).map(key=><button key={key} role="switch" aria-checked={prefs[key]} onClick={()=>togglePreference(key)}>{key==='links'?'显示依赖连线':'高亮周末'}<i/></button>)}
        </div>
        <div className="pref-set">
          <button onClick={exportFile}><Download size={16}/>导出备份</button>
          <button onClick={importFile}><Upload size={16}/>导入备份</button>
        </div>
        <div className="location"><HardDrive size={16}/>{native?'~/Library/Application Support/Shixu/tasks.json':'仅保存在当前浏览器中，请定期导出备份。'}</div>
        <div className="description">拖动任务条调整排期，拖动两端更改工期。前置任务只显示依赖关系，后续日期需手动调整。</div>
      </div></Overlay>}
    {modal?.kind==='import'&&<Confirm title="恢复备份？" message={'将使用备份中的 '+modal.data.projects.length+' 个项目和 '+modal.data.tasks.length+' 个任务替换当前全部数据。'} action="替换数据" cancel={close}
      accept={()=>{store(modal.data,'已导入备份');select(modal.data.projects[0]?.id??'all',undefined,modal.data);close()}}/>}
    {modal?.kind==='search'&&<Overlay title="搜索任务" close={close} wide>
      <div className="fields"><input data-focus type="search" placeholder="搜索全部项目中的任务和备注" value={query} onChange={e=>setQuery(e.target.value)}/>
        <div className="results">{data.tasks.filter(t=>(t.title+' '+t.note).toLowerCase().includes(query.trim().toLowerCase())).map(t=>
          <button key={t.id} onClick={()=>{select(t.project,t);setView('甘特图');close()}}>
            <Status task={t}/><span className="ellipsis">{t.title}</span><Flags task={t}/><small className="ellipsis">{data.projects.find(p=>p.id===t.project)?.name}</small>
          </button>)}<p className="no-result">没有匹配的任务</p></div></div></Overlay>}
  </div>
}
const root=createRoot(document.getElementById('root')!)
Promise.all([load(),themePreference()]).then(([initial,initialTheme])=>root.render(<App initial={initial} initialTheme={initialTheme}/>)).catch(error=>root.render(<div className="empty">
  <CircleAlert size={40}/><h2>无法读取本地任务</h2><p>已停止写入以保护现有数据。{String(error)}</p>
  {native&&<p>请检查 ~/Library/Application Support/Shixu/ 中的 tasks.json 和 previous.json</p>}
  <button className="primary" onClick={()=>location.reload()}>重试</button></div>))
