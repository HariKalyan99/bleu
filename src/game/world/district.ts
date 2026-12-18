// Eight metres per scene unit. Positions refer to the base of each solid.
export const metresPerUnit = 8
type Part = [x:number, y:number, z:number, width:number, height:number, depth:number, color:string]
export const solids: Part[] = []
export const crowns: Part[] = []
export const lights: Part[] = []
export const obstacles: Part[] = []
const box = (...part: Part) => solids.push(part)
function solid(...part: Part) {
  obstacles.push(part)
  box(...part)
}

const steel = '#273844'
const cream = '#f4e5c9'
const glass = '#32617b'
const accents = ['#ff683a', '#16c4be', '#ffc54e']

function tower(x:number, z:number, floors:number, style:number) {
  const h = floors * .42 + .6
  const color = ['#cd7656', '#ded4bd', '#468395'][style]
  solid(x, .04, z, 3, h, 3, color)
  box(x, .06, z, 3.04, .46, 3.04, steel)
  box(x, .5, z, 3.32, .07, 3.32, accents[style])
  for (const side of [-1,1]) {
    const front = z+side*1.53
    const flank = x+side*1.53
    for (let bay=-3;bay<3;bay++) {
      const offset = (bay+.5)*.48
      const pane = bay===0 ? '#84b5bb' : '#406476'
      box(x+offset,.07,front,.375,.34,.018,pane)
      box(flank,.07,z+offset,.018,.34,.375,pane)
      if (bay===0) {
        box(x+offset-.12,.18,front+side*.015,.014,.12,.012,cream)
        box(flank+side*.015,.18,z+offset-.12,.012,.12,.014,cream)
      }
      for (let floor=0;floor<floors;floor++) {
        const seed = Math.sin(x*13+z*7+floor*31+bay*17+side)*948.31
        if (seed-Math.floor(seed)>.29) continue
        const tint = seed>0 ? '#ffd490' : '#b9e3ff'
        const y = .675+floor*.42
        lights.push([x+offset,y,front,.37,.19,.008,tint],
          [flank,y,z+offset,.008,.19,.37,tint])
      }
    }
    box(x,.43,front,2.8,.045,.06,cream)
    box(flank,.43,z,.06,.045,2.8,cream)
  }
  for (let i = 0; i < floors; i++) {
    box(x, .65 + i*.42, z, 3.02, style === 2 ? .38 : .25, 3.02, i%4 ? glass : '#548495')
  }
  for (let j = -3; j <= 3; j++) {
    const w = style === 2 ? .024 : .09
    box(x+j*.48, .04, z, w, h, 3.06, color)
    box(x, .04, z+j*.48, 3.06, h, w, color)
  }
  box(x, h+.04, z, 3.14, .09, 3.14, cream)
  box(x, h+.13, z, 2.9, .02, 2.9, '#778088')
  box(x-.55, h+.15, z, 1, .36, 1.3, '#abb4b4')
  if (floors > 14) {
    box(x, h+.15, z, 1.75, .68, 1.75, glass)
    box(x, h+.83, z, .05, 1.2, .05, steel)
    box(x, h+2.03, z, .08, .08, .08, '#ff5733')
  }
}

function tree(x:number,z:number) {
  solid(x,.04,z,.085,.65,.085,'#634732')
  crowns.push([x,.44,z,.38,.55,.38, Math.sin(x+z)>0 ? '#64934c' : '#28735a'])
  for (let i=0;i<4;i++) {
    const angle = i*1.57+x*z
    crowns.push([x+.14*Math.sin(angle),.38+i*.046,z+.14*Math.cos(angle),
      .32,.36,.32,['#285e46','#40774a','#679448','#91aa58'][i]])
  }
  box(x,.041,z,.26,.017,.26,'#685641')
}

export const parkSpots: {x:number,z:number,yaw:number,model:number}[] = []
function parked(x:number,z:number,model:number) {
  obstacles.push([x,.02,z,.2,.16,.34,'#111318'])
  parkSpots.push({x,z,yaw:x>0?0:Math.PI,model})
}

box(0,-.22,0,24,.218,24,'#384350')
for (const side of [-1,1]) {
  for (let i=0;i<6;i++) {
    const z = side*(2.6+i*1.25)
    parked(side*.79,z,i%3)
    box(side*.79,0,z+.43,.31,.003,.015,cream)
  }
}
for (const a of [-1,1]) {
  for (const b of [-1,1]) {
    const x = a*5.55, z = b*5.55
    box(x,0,z,8.9,.04,8.9,'#c4b9a6')
    if (a===1 && b===1) {
      box(x,.04,z,7.7,.015,7.7,'#82ae60')
      box(x,.055,z,7.7,.01,.65,cream)
      box(x,.055,z,.65,.011,7.7,cream)
      solid(x,.066,z,2.4,.12,2.4,cream)
      box(x,.186,z,2.22,.02,2.22,'#22bccc')
      for (const i of [-1,1]) for (const j of [-1,1]) {
        tree(x+i*2,z+j*2)
        tree(x+i*3,z+j*2.8)
        box(x+i*2,.055,z+j*.7,.72,.09,.18,'#994b29')
        box(x+i*2,.145,z+j*.78,.72,.1,.04,'#ac6431')
      }
    } else {
      tower(a*3.55,b*3.55,a>0 ? 18 : b>0 ? 4 : 10, a>0 ? 2 : 0)
      tower(a*7.6,b*3.55,b>0 ? 6 : 12,1)
      tower(a*3.55,b*7.6,b>0 ? 3 : 8,1)
      tower(a*7.6,b*7.6,a>0 ? 9 : 16,2)
    }
    for (const t of [2,5.6,9.4]) {
      tree(a*1.75,b*t)
      tree(a*t,b*1.75)
      solid(a*1.22,.04,b*t,.035,.82,.035,steel)
      box(a*1.07,.86,b*t,.34,.045,.07,cream)
      lights.push([a*.99,.843,b*t,.15,.018,.065,'#ffe1a3'])
      solid(a*t,.04,b*1.22,.035,.82,.035,steel)
      box(a*t,.86,b*1.07,.07,.045,.34,cream)
      lights.push([a*t,.843,b*.99,.065,.018,.15,'#ffe1a3'])
    }
    for (const t of [.92,10.95]) {
      box(a*(t+.045),0,6*b,.02,.005,8,'#ffc457')
      box(6*a,0,b*(t+.045),8,.005,.02,'#ffc457')
    }
  }
  for (let i=-4;i<=4;i++) {
    box(i*.21,0,a*1.44,.105,.006,.45,cream)
    box(a*1.44,0,i*.21,.45,.006,.105,cream)
  }
  for (let i=2;i<12;i++) {
    box(0,0,a*i,.028,.005,.46,cream)
    box(a*i,0,0,.46,.005,.028,cream)
  }
}
