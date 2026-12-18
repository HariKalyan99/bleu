import { Html } from '@react-three/drei'
import { createPortal } from 'react-dom'
import { useFrame } from '@react-three/fiber'
import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { Box3, Ray, Vector3 } from 'three'
import { locations, position } from './locations'
import { beacons, getProgress, markDone, markVisited, objective, subscribe } from './missions'
import { metresPerUnit, obstacles } from './world/district'

const buildings = obstacles.filter(p=>p[4]>1).map(([x,y,z,w,h,d]) =>
  new Box3(new Vector3(x-w/2,y,z-d/2),new Vector3(x+w/2,y+h,z+d/2)))
const ray = new Ray()
const target = new Vector3()
const hit = new Vector3()
const projected = new Vector3()
type Place = typeof locations[number]
const distance = (place:Place) => Math.hypot(place.x-position.x,place.z-position.z)*metresPerUnit

function Marker({place,active,select}:{place:Place;active:boolean;select:()=>void}) {
  const button = useRef<HTMLButtonElement>(null)
  useFrame(({camera})=>{
    const node = button.current
    if (!node) return
    const metres = distance(place)
    target.set(place.x,.32,place.z)
    ray.origin.copy(camera.position)
    ray.direction.subVectors(target,ray.origin).normalize()
    projected.copy(target).project(camera)
    const hidden = metres>85 || Math.abs(projected.x)>1 || Math.abs(projected.y)>1 || buildings.some(box =>
      ray.intersectBox(box,hit) && hit.distanceToSquared(ray.origin)<target.distanceToSquared(ray.origin))
    if (node.hidden!==hidden) node.hidden=hidden
    if (hidden) return
    const label = `${place.name}\n${Math.round(metres)} m`
    if (node.textContent!==label) node.textContent=label
  })
  return <Html center position={[place.x,.32,place.z]} zIndexRange={[5,1]}
    calculatePosition={(object,camera,size)=>{
      projected.setFromMatrixPosition(object.matrixWorld).project(camera)
      const x = (1+projected.x)*size.width/2
      const y = (1-projected.y)*size.height/2
      return [Math.max(56,Math.min(size.width-56,x)),Math.max(30,Math.min(size.height-30,y))]
    }}>
    <button ref={button} onClick={select}
      className={`w-24 cursor-pointer rounded border bg-midnight/85 py-2 text-[11px] whitespace-pre ${active?'text-active':'text-electric'}`}/>
  </Html>
}

export function Navigation({hidden}:{hidden:boolean}) {
  const progress = useSyncExternalStore(subscribe, getProgress)
  const [notice,setNotice] = useState('')
  useEffect(()=>{
    if (!notice) return
    const timer = window.setTimeout(()=>setNotice(''),3000)
    return ()=>window.clearTimeout(timer)
  },[notice])
  const [selected,setSelected] = useState<Place>()
  const [near,setNear] = useState<Place>()
  const [zoom,setZoom] = useState(1)
  const [expanded,setExpanded] = useState(false)
  const arrow = useRef<SVGGElement>(null)
  const bearing = useRef<SVGLineElement>(null)
  const map = useRef<SVGSVGElement>(null)
  const readout = useRef<HTMLSpanElement>(null)
  const last = useRef({x:NaN,z:NaN,yaw:NaN,zoom:0,selected,hidden,expanded})
  useEffect(()=>{
    function key(e:KeyboardEvent) {
      if (hidden || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return
      if (e.code==='KeyE' && near) setSelected(near)
      if (e.code==='KeyM') setExpanded(value=>!value)
      if (e.code==='Escape') {
        if (expanded) setExpanded(false)
        else setSelected(undefined)
      }
    }
    window.addEventListener('keydown',key)
    return ()=>window.removeEventListener('keydown',key)
  },[near,expanded,hidden])
  useFrame(()=>{
    const current = getProgress()
    if (!current.done && current.visited.length===locations.length && current.found.length===beacons.length && distance(locations[0])<5 && markDone())
      setNotice('Circuit complete')
    const {x,z,yaw} = position
    const prev = last.current
    if (prev.x===x && prev.z===z && prev.yaw===yaw && prev.zoom===zoom &&
      prev.selected===selected && prev.hidden===hidden && prev.expanded===expanded && map.current?.hasAttribute('data-ready')) return
    Object.assign(prev,{x,z,yaw,zoom,selected,hidden,expanded})
    if (map.current && !map.current.hasAttribute('data-ready')) map.current.dataset.ready='true'
    bearing.current?.setAttribute('x1',String(x))
    bearing.current?.setAttribute('y1',String(z))
    const size = 24/zoom
    const start = (v:number)=>Math.max(-12,Math.min(12-size,v-size/2))
    map.current?.setAttribute('viewBox',`${start(x)} ${start(z)} ${size} ${size}`)
    arrow.current?.setAttribute('transform',`translate(${x} ${z}) rotate(${-yaw*180/Math.PI})`)
    const next = locations.find(p=>distance(p)<5)
    if (next!==near) {
      setNear(next)
      if (next && markVisited(next.name)) setNotice(`Discovered · ${next.name}`)
    }
    if (selected && readout.current) {
      const text = next===selected ? 'Arrived' : `${Math.round(distance(selected))} m`
      if (readout.current.textContent!==text) readout.current.textContent=text
    }
  })
  function choose(place:Place) {
    setSelected(place)
    setExpanded(false)
  }
  if (hidden) return null
  return <>
    {locations.map(p=><Marker key={p.name} place={p} active={selected===p} select={()=>choose(p)}/>)}
    <Html style={{pointerEvents:'none'}}>
      {createPortal(<div className="pointer-events-none fixed inset-0 z-10">
      <p className="absolute top-[5vmin] left-1/2 w-max max-w-[80vw] -translate-x-1/2 rounded bg-midnight/90 px-4 py-2 text-center text-xs">
        <span className="font-mono tracking-widest text-electric">FIRST CIRCUIT</span>
        <span className="mx-2 text-muted">/</span>
        <span className="text-active">{objective(progress)}</span>
      </p>
      {notice && <p role="status" className="absolute bottom-[25%] left-1/2 -translate-x-1/2 rounded border-l-2 border-active bg-midnight/95 px-4 py-2 text-sm whitespace-nowrap text-active">{notice}</p>}
      <aside className={`pointer-events-auto absolute rounded-xl border border-white/20 bg-midnight/90 p-2 text-xs ${expanded?'top-1/2 left-1/2 w-[min(80vw,68dvh)] -translate-1/2':'right-[3vmin] bottom-[16vmin] w-[clamp(126px,21vmin,210px)]'}`}>
        <svg ref={map} viewBox="-12 -12 24 24" className="aspect-square w-full bg-graphite">
          {[-1,1].flatMap(i=>[-1,1].map(j=><rect key={`${i}/${j}`} x={i*5.55-4.45} y={j*5.55-4.45} width="8.9" height="8.9" fill={i+j===2?'#356551':'#535f70'}/>))}
          {buildings.map(({min,max},i)=><rect key={i} x={min.x} y={min.z} width={max.x-min.x} height={max.z-min.z} fill="#354150"/>)}
          {selected && <line ref={bearing} x2={selected.x} y2={selected.z} stroke="#b6ff4a" strokeWidth=".15" strokeDasharray=".45 .3"/>}
          <g ref={arrow} fill="#b6ff4a" stroke="#111318" strokeWidth=".13"><path d="M0 -1.1 L.8 .8 0 .45 -.8 .8Z"/></g>
          {beacons.filter(beacon => !progress.found.includes(beacon.id)).map(beacon =>
            <circle key={beacon.id} cx={beacon.x} cy={beacon.z} r=".28" fill="#b6ff4a"/>)}
          {locations.map(p=><g key={p.name} className="cursor-pointer" transform={`translate(${p.x} ${p.z})`} onClick={()=>choose(p)}>
            <title>{p.name}</title>
            <circle r="1.5" fill="transparent"/>
            <circle r=".65" stroke={selected===p?'#b6ff4a':'#00e5ff'} strokeWidth=".27" fillOpacity=".25"/>
          </g>)}
        </svg>
        <div className="flex justify-between [&_button]:cursor-pointer [&_button]:p-2">
          <button aria-label="Zoom out" disabled={zoom===1} onClick={()=>setZoom(zoom-1)}>−</button>
          <button onClick={()=>setExpanded(!expanded)}>{expanded?'Close':'Map'}</button>
          <button aria-label="Zoom in" disabled={zoom===3} onClick={()=>setZoom(zoom+1)}>+</button>
        </div>
        {expanded && locations.map(p=><button key={p.name} className="block cursor-pointer p-1 text-electric" onClick={()=>choose(p)}>{p.name}</button>)}
      </aside>
      {!expanded && selected && <section className="pointer-events-auto absolute top-[calc(5vmin+60px)] left-[5vmin] w-[min(65vw,250px)] rounded-lg bg-midnight/90 p-3 text-sm">
        <button className="float-right cursor-pointer px-2" aria-label="Clear destination" onClick={()=>setSelected(undefined)}>✕</button>
        <strong>{selected.name}</strong> <span className="text-active" ref={readout}/>
        <p className="mt-1 text-xs">{selected.description}</p>
      </section>}
      {!expanded && near && near!==selected && <button className="pointer-events-auto absolute bottom-1/3 left-1/2 -translate-x-1/2 cursor-pointer rounded bg-active p-2 text-sm whitespace-nowrap text-midnight" onClick={()=>choose(near)}>E · Inspect {near.name}</button>}
      </div>,document.body)}
    </Html>
  </>
}
