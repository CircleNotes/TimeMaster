import {useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode, type PointerEvent} from 'react'
import {ChevronLeft, ChevronRight, CornerDownRight, Diamond, Maximize2} from 'lucide-react'
import {day, predecessors, duration, firstDay, lastDay, iso, md, shift, weekDay, type Task} from './model'
import {Segments, tint} from './ui'
import {flatRows, GroupLine, Name, type ViewProps} from './Views'

type Scale='日'|'周'|'月'
type Drag={id:string,x:number,dx:number,mode:'move'|'start'|'end',startScroll:number}
type Geometry={x:number,y:number,w:number,label:ReturnType<typeof labelBounds>}
type PhaseRange={start:number,end:number,left:number,width:number}
type Props=ViewProps&{tools:ReactNode, links:boolean, toggleLinks:()=>void, weekend:boolean, focus:{date:number,id?:string,fit?:boolean}}
const span={'日':21,'周':49,'月':122}
const header=62
const middle=(a:number,b:number)=>(a+b)/2
function shortDate(n:number){
  const d=new Date(n*86400000)
  return (d.getUTCMonth()+1)+'/'+d.getUTCDate()
}

function labelBounds(title:string,x:number,w:number,phase:PhaseRange,scroll:number,panel:number) {
  const start=Math.max(scroll,x),end=Math.min(scroll+panel,x+w)
  if(end<=start)return null
  const left=Math.max(scroll,phase.left)+3
  const right=Math.min(scroll+panel,phase.left+phase.width)-3
  const room=right-left
  if(room<24)return null
  const center=middle(start,end)
  // Reserve a conservative text width for routing. CSS centers the actual glyphs.
  const width=Math.min(room,title.length*12+4)
  const min=Math.max(left,Math.min(center-width/2,right-width))
  return {left,right,center,room,min,max:min+width}
}

function BarLabel({title,bounds,side}:{title:string,bounds:NonNullable<Geometry['label']>,side:number}){
  const {left,right,center,room}=bounds
  const shift=`clamp(${left-center}px, -50%, calc(${right-center}px - 100%))`
  return <div className={'bar-label ellipsis'+(room<100?' tight':'')} title={title}
    style={{left:side+center,maxWidth:room,transform:`translateX(${shift})`}}>{title}</div>
}

function Phase({start,end,left,width,height,viewport,side}:PhaseRange&{
  height:number,viewport:[number,number],side:number
}){
  // Keep labels inside the viewport without moving the actual phase boundaries.
  const x=Math.max(left,viewport[0])
  const right=Math.min(left+width,viewport[1])
  const room=right-x
  const first=(x>left?'‹ ':'')+shortDate(start)
  const last=shortDate(end)+(right<left+width?' ›':'')
  const range=iso(start)+' – '+iso(end)
  const full=start!==end&&room>=(first.length+last.length)*6+12
  const compact=start===end?shortDate(start):(end-start+1)+' 天'
  return <>
    <div className="phase" aria-hidden="true" style={{left:side+left,width,height}}/>
    {room>0&&<div className={'phase-dates '+(full?'':'short')} style={{left:side+x,width:room}}
      title={range} aria-label={range}>
      {full?<><span>{first}</span><span>{last}</span></>:room>=compact.length*7+6&&<span>{compact}</span>}
    </div>}
  </>
}
// Horizontal segments stay in row gutters. Select a clear vertical lane on each intervening row.
function connector(from:Geometry,to:Geometry,h:number,barY:number,byRow:Map<number,Geometry>) {
  const x=from.x+from.w,y=from.y,u=to.x,v=to.y,d=Math.sign(v-y)
  // Only a vertical segment above a bar can intersect its label.
  let lane=d<0&&from.label?Math.max(x+7,from.label.max+4):x+7
  const entry=d>0&&to.label?Math.min(u-9,to.label.min-4):u-9
  if(entry>=lane&&Math.abs(y-v)<=h+1) {
    const m=middle(lane,entry)
    return 'M'+x+' '+y+'H'+(m-4)+'q4 0 4 '+d*4+'V'+(v-d*4)+'q0 '+d*4+' 4 '+d*4+'H'+(u-2)
  }
  let path='M'+x+' '+y+'H'+lane
  const gutter=d>0?-barY:h-barY
  for(let cy=y+d*h;cy!==v;cy+=d*h){
    const obstacle=byRow.get(cy)
    if(obstacle){
      const left=Math.min(obstacle.x,obstacle.label?.min??Infinity)
      const right=Math.max(obstacle.x+obstacle.w,obstacle.label?.max??-Infinity)
      if(lane>left-5&&lane<right+5)lane=middle(lane,entry)<middle(left,right)?left-7:right+7
    }
    path+='V'+(cy+gutter)+'H'+lane
  }
  return path+'V'+(v+gutter)+'H'+entry+'V'+v+'H'+(u-2)
}
function Dates({start,end,unit,origin,now,scale}:{start:number,end:number,unit:number,origin:number,now:number,scale:Scale}) {
  const labels:ReactNode[]=[]
  if(unit<3.5) {
    const stride=unit>=2.3?1:unit>=.85?3:unit>=.24?12:Math.ceil(90/(unit*365))*12
    const first=new Date(start*86400000)
    let m=first.getUTCFullYear()*12+first.getUTCMonth()
    for(m-=m%stride;Date.UTC(Math.floor(m/12),m%12,1)/86400000<=end;m+=stride) {
      const year=Math.floor(m/12),month=m%12
      const n=Date.UTC(year,month,1)/86400000
      const days=Date.UTC(year,month+stride,1)/86400000-n
      labels.push(<div key={n} className="week" style={{left:(n-origin)*unit,width:unit*days}}>
        <small>{year}年{stride<12&&(month+1)+'月'}</small></div>)
    }
    return <>{labels}</>
  }
  for(let n=start;n<=end;n++){
    const weekday=weekDay(n)
    const date=new Date(n*86400000)
    const num=date.getUTCDate()
    const pos={left:(n-origin)*unit,width:unit}
    if(scale==='日') {
      labels.push(<div key={n} style={pos} className={'day '+(n===now?'current ':weekday>=5?'off':'')}>
        <small>{'一二三四五六日'[weekday]}</small><b>{num}</b></div>)
    } else if(scale==='周'&&weekday===0){
      labels.push(<div key={n} style={{...pos,width:unit*7}} className={'week '+(n<=now&&n+7>now?'current':'')}>
        <small>{md(n)} – {new Date((n+6)*86400000).getUTCDate()}日</small><b>{Array.from('一二三四五六日').map((s,j)=><span className={n+j===now?'today-text':''} key={s}>{s}</span>)}</b></div>)
    } else if(scale==='月'&&num===1) {
      const days=new Date(Date.UTC(date.getUTCFullYear(),date.getUTCMonth()+1,0)).getUTCDate()
      labels.push(<div key={n} style={{...pos,width:unit*days}} className="week">
        <small>{date.getUTCFullYear()}年{date.getUTCMonth()+1}月</small>
        <b>{[1,8,15,22].map(num=><span key={num} style={{position:'absolute',left:(num-1)*unit+3}}>{num}</span>)}</b></div>)
    }
  }
  return <>{labels}</>
}
export function Gantt(props:Props){
  const {now,sections,collapsed,focus}=props
  const [overview,setOverview]=useState(0)
  const [scale,setScale]=useState<Scale>('日')
  const body=useRef<HTMLDivElement>(null)
  const [width,setWidth]=useState(0)
  const [height,setHeight]=useState(0)
  const [scroll,setScroll]=useState(0)
  const [drag,setDrag]=useState<Drag|null>(null)
  const [tip,setTip]=useState<{id:string,x:number,y:number}|null>(null)
  const [range,setRange]=useState({a:now-730,b:now+730})
  const visible=sections.flatMap(s=>s.tasks)
  const rows=flatRows(sections,collapsed)
  const side=width<755?228:width<960?258:width<1150?288:312
  const normalHeight=width<850?42:44
  const compact=scale==='月'&&sections.every(s=>s.project.fitOnOpen)
  const h=compact?Math.min(normalHeight,Math.max(32,Math.floor((height-header)/rows.length))):normalHeight
  const barHeight=Math.min(14,h-22)
  const barTop=h-barHeight-6
  const barY=barTop+barHeight/2
  const panel=Math.max(220,width-side)
  const columns=overview||Math.min(span[scale],Math.floor(panel/({日:25,周:11,月:4})[scale]))
  const unit=panel/columns
  let min=now,max=now
  visible.forEach(t=>{min=Math.min(min,day(t.start));max=Math.max(max,day(t.end))})
  const earliest=Math.max(firstDay-140,Math.min(min-180,range.a))
  const origin=earliest-weekDay(earliest)
  const limit=Math.min(lastDay+140,Math.max(max+180,range.b))
  const size=(limit-origin+1)*unit
  const leftDay=origin+scroll/unit
  const center=Math.round(leftDay+columns*.45)
  const current=iso(center)
  const offset=useRef<number>(now)
  const request=useRef<number|null>(null)
  const prevFocus=useRef<Props['focus']|null>(null)
  const anchor=useRef(now)
  const toScroll=(n:number)=>Math.max(0,Math.round((Math.round(n-columns*.45)-origin)*unit))
  function jump(n:number){
    const target=Math.max(firstDay,Math.min(lastDay,n))
    if(target<origin+130||target>limit-130){
      request.current=target
      setRange({a:target-730,b:target+730})
    } else if(body.current) {
      body.current.scrollLeft=toScroll(target)
      setScroll(body.current.scrollLeft)
    }
  }
  useLayoutEffect(()=>{
    const el=body.current!
    const resize=()=>{setWidth(el.clientWidth);setHeight(el.clientHeight)}
    const watch=new ResizeObserver(resize)
    watch.observe(el)
    resize()
    return ()=>watch.disconnect()
  },[])
  useLayoutEffect(()=>{
    if(!width)return
    const el=body.current!
    const changed=prevFocus.current!==focus
    const target=changed?focus.date:request.current??anchor.current
    prevFocus.current=focus
    request.current=null
    if(changed&&focus.fit){el.scrollTop=0;fit();return}
    if(target<origin+80||target>limit-80){jump(target);return}
    el.scrollLeft=toScroll(target)
    setScroll(el.scrollLeft)
    anchor.current=origin+(el.scrollLeft+panel*.45)/unit
    if(changed&&focus.id){
      const index=rows.findIndex(row=>row.task?.id===focus.id)
      if(index>=0&&(index*h<el.scrollTop||(index+1)*h+header>el.clientHeight+el.scrollTop))el.scrollTop=Math.max(0,index*h-el.clientHeight*.35)
    }
  },[width,unit,origin,limit,focus])
  useEffect(()=>{setTip(null)},[scale,props.sections.length,collapsed])
  function nav(direction:number){
    jump(Math.round(anchor.current)+direction*(overview||({日:7,周:28,月:90})[scale]))
  }
  function fit(){
    if(!visible.length){jump(now);return}
    const a=Math.min(...visible.map(t=>day(t.start))), b=Math.max(...visible.map(t=>day(t.end)))
    const nextScale=(['日','周','月'] as const).find(s=>span[s]>=b-a+1&&panel/({日:25,周:11,月:4})[s]>=b-a+1)??'月'
    // Fit the actual project duration with a little breathing room for both ends.
    const overviewDays=nextScale==='月'?Math.ceil((b-a+1)*1.06):0
    setOverview(overviewDays)
    const target=Math.round(a+(b-a+1)*.45)
    request.current=target
    setScale(nextScale)
    jump(target)
    if(nextScale===scale&&overview===overviewDays)request.current=null
  }
  const geometry=new Map<string,Geometry>()
  const byRow=new Map<number,Geometry>()
  const tasks=new Map(visible.map(t=>[t.id,drag?.id===t.id?shift(t,drag.dx,drag.mode):t]))
  const phases=new Map(sections.map(s=>{
    const data=s.tasks.map(t=>tasks.get(t.id)!)
    const start=Math.min(...data.map(t=>day(t.start))),end=Math.max(...data.map(t=>day(t.end)))
    return [s,{start,end,left:(start-origin)*unit,width:(end-start+1)*unit}]
  }))
  rows.forEach(({task,section},index)=>{
    if(!task)return
    const t=tasks.get(task.id)!
    const w=t.milestone?14:Math.max(5,duration(t)*unit-Math.min(unit*.2,6))
    const x=(day(t.start)-origin+duration(t)/2)*unit-w/2
    const rect={x,y:index*h+barY,w,label:labelBounds(t.title,x,w,phases.get(section)!,scroll,panel)}
    geometry.set(t.id,rect)
    byRow.set(rect.y,rect)
  })
  function begin(e:PointerEvent<HTMLDivElement>,t:Task){
    if(e.button!==0)return
    e.currentTarget.setPointerCapture(e.pointerId)
    const mode=(e.target as HTMLElement).dataset.edge as Drag['mode']|undefined
    setDrag({id:t.id,x:e.clientX,dx:0,mode:mode??'move',startScroll:body.current!.scrollLeft})
    offset.current=0
  }
  function move(e:PointerEvent<HTMLDivElement>,t:Task){
    const bounds=body.current!.getBoundingClientRect()
    if(drag&&drag.id===t.id){
      const el=body.current!
      if(e.clientX>bounds.right-16)el.scrollLeft+=8
      if(e.clientX<bounds.left+side+16)el.scrollLeft-=8
      const delta=e.clientX-drag.x+el.scrollLeft-drag.startScroll
      offset.current=Math.max(offset.current,Math.abs(delta))
      const dx=Math.round(delta/unit)
      if(dx!==drag.dx)setDrag({...drag,dx})
    }
    setTip({id:t.id,x:Math.max(130,Math.min(window.innerWidth-130,e.clientX)),y:e.clientY})
  }
  function finish(t:Task){
    if(!drag)return
    setDrag(null);setTip(null)
    if(drag.dx!==0)props.change(shift(t,drag.dx,drag.mode))
    else if(offset.current<4)props.open(t)
  }
  const hover=tip&&tasks.get(tip.id)
  const grid=[]
  for(let n=Math.floor(leftDay)-2;unit>=3.5&&n<=leftDay+columns+2;n++){
    if(scale==='月'&&weekDay(n)!==0)continue
    grid.push(<span key={n} style={{left:(n-origin)*unit,width:unit}}
      className={props.weekend&&weekDay(n)>4?'weekend':''}/>)
  }
  const vars={'--side':side+'px','--unit':unit+'px','--full':(size+side)+'px','--row':h+'px','--bar-height':barHeight+'px','--bar-top':barTop+'px','--header':header+'px'} as CSSProperties
  return <>
    <div className="toolbar">
      <div className="month-label" title="选择日期">{current.slice(0,4)}年{+current.slice(5,7)}月
        <input type="date" aria-label="跳转日期" value={current} min={iso(firstDay)} max={iso(lastDay)} onChange={e=>{if(e.target.value)jump(day(e.target.value))}}/>
      </div>
      <div className="nav-dates"><button title="向前" onClick={()=>nav(-1)}><ChevronLeft size={15}/></button><button onClick={()=>jump(now)}>今天</button><button title="向后" onClick={()=>nav(1)}><ChevronRight size={15}/></button></div>
      <div className="spacer"/>
      <button className="link-visibility icon-text" title="切换所有项目的依赖箭头，不改变任务关系" onClick={props.toggleLinks}>
        <CornerDownRight size={16}/>{props.links?'隐藏依赖线':'显示依赖线'}
      </button>
      {props.tools}
      <button className="icon fit" title="缩放至项目排期" aria-label="缩放至项目排期" onClick={fit}><Maximize2 size={16}/></button>
      <Segments label="时间刻度" value={scale} options={['日','周','月'] as const} onChange={v=>{setOverview(0);setScale(v)}}/>
    </div>
    <div className="table-shell gantt" ref={body} style={vars} onScroll={e=>{
      const x=e.currentTarget.scrollLeft
      anchor.current=origin+(x+panel*.45)/unit
      setScroll(x)
      if(!drag)setTip(null)
    }}>
      <div className="canvas" style={{minHeight:'100%',height:(rows.length*h+header)+'px'}}>
        <div className="chart-header">
          <div className="g-left titles"><span>任务名称</span><span>进度</span></div>
          <div className="date-strip">
            <Dates start={Math.floor(leftDay)-32} end={Math.ceil(leftDay+panel/unit)+8} unit={unit} origin={origin} now={now} scale={scale}/>
          </div>
        </div>
        <div className="grid-bg">{grid}</div>
        <div className="today-line" style={{left:side+(now-origin+.5)*unit}}/>
        {props.links&&<svg className="connections" width={panel+2} height={rows.length*h} style={{left:scroll+side}} viewBox={scroll+' 0 '+(panel+2)+' '+(rows.length*h)}>
          <defs><marker id="arrow" orient="auto" markerWidth="6" markerHeight="7" refX="4" refY="3.5"><path d="M0 0L5 3.5L0 7Z" fill="currentColor"/></marker></defs>
          {Array.from(geometry).flatMap(([target,rect])=>predecessors(tasks.get(target)!).filter(id=>geometry.has(id)).map(id=>
            <path key={JSON.stringify([id,target])} d={connector(geometry.get(id)!,rect,h,barY,byRow)} fill="none" stroke="currentColor" strokeWidth="1.15" strokeLinejoin="round" markerEnd="url(#arrow)"/>))}
        </svg>}
        {rows.map(({task,section:s})=>{
          const phase=phases.get(s)!
          if(!task){
            const count=collapsed.includes(s.group.id)?0:s.tasks.length
            return <div className="g-row group-row" key={s.group.id} style={tint(s.group.color)}>
              <div className="g-left"><GroupLine section={s} props={props} timeline/></div>
              {!!s.tasks.length&&<Phase {...phase}
                height={(count+1)*h-8} viewport={[scroll,scroll+panel]} side={side}/>}
            </div>
          }
          const t=tasks.get(task.id)!,rect=geometry.get(t.id)!
          return <div className={'g-row '+(tip?.id===t.id?'highlight':'')} key={t.id} style={tint(s.group.color)}>
            <div className="g-left"><Name task={t} props={props}/><button className="percent" onClick={()=>props.open(t)}>{t.progress}%</button></div>
            {rect.label&&<BarLabel title={t.title} bounds={rect.label} side={side}/>}
            <div className={(t.milestone?'milestone':'bar')+(drag?.id===t.id?' dragging':'')} style={{left:side+rect.x,width:rect.w}} data-task={t.title}
              aria-label={t.title+' '+t.start+' 至 '+t.end} role="button" tabIndex={-1}
              onPointerDown={e=>begin(e,task)} onPointerMove={e=>move(e,task)} onPointerUp={()=>finish(task)}
              onPointerLeave={()=>{if(!drag)setTip(null)}} onPointerCancel={()=>{setTip(null);setDrag(null)}}>
              {t.milestone?<Diamond fill="currentColor" size={barHeight+1} strokeWidth={2.5}/>:<>
                <div className="filled" style={{width:t.progress+'%'}}/>
                {rect.w>=16&&<><span data-edge="start"/><span data-edge="end"/></>}
              </>}
            </div>
          </div>
        })}
        <div className="blank-left"/>
      </div>
    </div>
    {tip&&hover&&<div className="tooltip" style={{left:tip.x,...(tip.y<window.innerHeight/2?{top:tip.y+22}:{bottom:window.innerHeight-tip.y+22})}}>
      <strong>{hover.title}</strong><div>{md(day(hover.start))}{!hover.milestone&&' – '+md(day(hover.end))+' · '+duration(hover)+' 天'} · {hover.progress}%</div>
    </div>}
  </>
}
