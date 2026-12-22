import {example, today, validate, type Data} from './model'

declare global {
  interface Window {
    webkit?:{messageHandlers?:{shixu?:{postMessage:(request:{action:string,content?:string})=>Promise<string|null>}}}
  }
}
const bridge = window.webkit?.messageHandlers?.shixu
export const native = !!bridge

export type Theme='light'|'dark'|'system'
export async function themePreference(choice?:Theme):Promise<Theme>{
  let value:string|null
  if(bridge){
    value=await bridge.postMessage(choice?{action:'theme',content:choice}:{action:'theme'})
  }else{
    if(choice)localStorage.setItem('shixu-theme',choice)
    value=localStorage.getItem('shixu-theme')
  }
  return value==='light'||value==='dark'?value:'system'
}

// CGRect's JSON representation is [[x, y], [width, height]] in window points.
export function observeTitlebar(disabled:boolean) {
  if(!bridge)return
  const headers=disabled?[]:Array.from(document.querySelectorAll('.sidebar-top, .main-head'))
  const controls=headers.flatMap(h=>Array.from(h.querySelectorAll('button, .views')))
  function rect(e:Element,fullWidth=false){
    const {y,height}=e.getBoundingClientRect()
    const {x,width}=(fullWidth?e.parentElement!:e).getBoundingClientRect()
    return [[x,y],[width,height]]
  }
  function sync(){
    const content=JSON.stringify({headers:headers.map(h=>rect(h,true)),controls:controls.map(c=>rect(c))})
    void bridge!.postMessage({action:'titlebar',content})
  }
  sync()
  const observer=new ResizeObserver(sync)
  for(const element of [...headers,...controls])observer.observe(element,{box:'border-box'})
  return ()=>observer.disconnect()
}

const key = 'shixu-v1'
export async function load():Promise<Data> {
  const raw = bridge ? await bridge.postMessage({action:'load'}) : localStorage.getItem(key)
  if(raw!=null) return validate(JSON.parse(raw))
  const data=example()
  await save(data)
  return data
}
export async function save(data:Data) {
  const content=JSON.stringify(validate(data))
  if (bridge) await bridge.postMessage({action:'save',content})
  else localStorage.setItem(key,content)
}
export async function backup(data:Data) {
  const content=JSON.stringify(data,null,2)
  if (bridge) return await bridge.postMessage({action:'export',content})==='ok'
  const href=URL.createObjectURL(new Blob([content],{type:'application/json'}))
  const link=document.createElement('a')
  link.href=href
  link.download='时间管理大师备份-'+today()+'.json'
  link.click()
  setTimeout(()=>URL.revokeObjectURL(href),1500)
  return true
}
export async function restore() {
  let raw:string|null
  if (bridge) raw=await bridge.postMessage({action:'import'})
  else {
    const picker=document.createElement('input')
    picker.type='file'
    picker.accept='.json'
    const file=await new Promise<File|undefined>(resolve=>{
      picker.onchange=()=>resolve(picker.files?.[0])
      picker.oncancel=()=>resolve(undefined)
      picker.click()
    })
    raw=file?await file.text():null
  }
  return raw===null?null:validate(JSON.parse(raw))
}
