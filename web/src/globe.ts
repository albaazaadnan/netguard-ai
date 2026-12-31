import mask from './land.json'

type Point = {x:number,y:number,z:number}
const rad=Math.PI/180
const {cos,sin,PI}=Math
const radius=201

function surface(lat:number,lon:number):Point{
  return {x:cos(lat*rad)*sin(lon*rad),y:sin(lat*rad),z:cos(lat*rad)*cos(lon*rad)}
}

const cities={
  'Tétouan':surface(35.57,-5.37), 'London':surface(51.5,-.13),
  'New York':surface(40.71,-74), 'São Paulo':surface(-23.55,-46.63),
  'Lagos':surface(6.52,3.38), 'Cape Town':surface(-33.92,18.42),
  'Nairobi':surface(-1.29,36.82), 'Cairo':surface(30.04,31.23),
  'Mumbai':surface(19.08,72.88), 'Singapore':surface(1.35,103.82),
  'Tokyo':surface(35.68,139.69), 'Seoul':surface(37.57,126.98),
  'Sydney':surface(-33.87,151.21), 'Auckland':surface(-36.85,174.76),
  'Honolulu':surface(21.31,-157.86), 'San Francisco':surface(37.77,-122.42),
  'Mexico City':surface(19.43,-99.13), 'Lima':surface(-12.05,-77.04),
  'Reykjavík':surface(64.15,-21.94), 'Helsinki':surface(60.17,24.94),
  'Dubai':surface(25.2,55.27), 'Bangkok':surface(13.76,100.5)
}
type City=keyof typeof cities
const names=Object.keys(cities) as City[]
const links:[City,City][]=[
  ['New York','Tétouan'],['Tétouan','São Paulo'],['New York','London'],
  ['São Paulo','Lagos'],['Lagos','London'],['Tétouan','Cairo'],
  ['Reykjavík','New York'],['London','Helsinki'],['Helsinki','Mumbai'],
  ['Cairo','Nairobi'],['Nairobi','Lagos'],['Cape Town','Nairobi'],
  ['Dubai','Cairo'],['Mumbai','Dubai'],['Nairobi','Mumbai'],
  ['Singapore','Mumbai'],['Dubai','Bangkok'],['Bangkok','Seoul'],
  ['Tokyo','Singapore'],['Seoul','Tokyo'],['Singapore','Sydney'],
  ['Sydney','Tokyo'],['Sydney','Auckland'],['Tokyo','Honolulu'],
  ['Auckland','Honolulu'],['Honolulu','San Francisco'],['San Francisco','Tokyo'],
  ['Honolulu','Mexico City'],['San Francisco','New York'],['Mexico City','San Francisco'],
  ['New York','Mexico City'],['Mexico City','Lima'],['Lima','São Paulo'],
  ['São Paulo','New York'],['Auckland','Lima']
]

// Interpolate along the shorter great circle, lifting the middle of each route.
function route([from,to]:[City,City],index:number){
  const a=cities[from],b=cities[to]
  const angle=Math.acos(a.x*b.x+a.y*b.y+a.z*b.z)
  const steps=72
  const points=Array.from({length:steps+1},(_,i)=>{
    const f=i/steps
    const scale=(1+Math.min(.32,angle*.19)*sin(f*PI))/sin(angle)
    const l=sin((1-f)*angle)*scale, r=sin(f*angle)*scale
    return {x:a.x*l+b.x*r,y:a.y*l+b.y*r,z:a.z*l+b.z*r}
  })
  return {points,duration:1.65+angle*1.45,offset:(index*.618+.38)%1}
}

const routes=links.map(route)
const labels:City[]=['Tétouan','New York','São Paulo','Nairobi','Mumbai','Tokyo','Sydney','Honolulu','San Francisco','Singapore']
const land:Point[]=[]
mask.forEach(([n,encoded],j)=>{
  const bytes=atob(String(encoded))
  for(let i=0;i<Number(n);i++){
    if(bytes.charCodeAt(i>>3)&(1<<(i%8)))
      land.push(surface(90-(j+.5)*180/mask.length,(i+.5)*360/Number(n)-180))
  }
})

const grid:Point[][]=[]
for(let lon=-180;lon<180;lon+=20)
  grid.push(Array.from({length:91},(_,i)=>surface(i*2-90,lon)))
for(let lat=-80;lat<=80;lat+=20)
  grid.push(Array.from({length:181},(_,i)=>surface(lat,i*2-180)))

const shades=['#99ceba','#6fbf9e','#4eb187','#2e9f70','#168a59','#087749']

export function drawGlobe(ctx:CanvasRenderingContext2D,t:number){
  const longitude=(-20+t*4.4)*rad
  const latitude=(18+5*sin(t*.08))*rad
  const a=cos(longitude),b=sin(longitude),c=cos(latitude),d=sin(latitude)
  function project(p:Point){
    const z=p.x*b+p.z*a
    return {x:radius*(p.x*a-p.z*b),y:radius*(z*d-p.y*c),z:z*c+p.y*d}
  }
  function dot(p:Point,r:number,color:string){
    ctx.beginPath()
    ctx.arc(p.x,p.y,r,0,2*PI)
    ctx.fillStyle=color
    ctx.fill()
  }
  const occluded=({x,y,z}:Point)=>z<0&&x*x+y*y<radius*radius
  function stroke(points:Point[],start:number,end:number){
    ctx.beginPath()
    let pen=false
    for(let i=start;i<=end;i++){
      const p=points[i]
      if(occluded(p)){pen=false;continue}
      if(pen)ctx.lineTo(p.x,p.y)
      else ctx.moveTo(p.x,p.y)
      pen=true
    }
    ctx.stroke()
  }
  ctx.clearRect(-310,-290,620,580)
  ctx.save()
  ctx.translate(0,-9)
  const ocean=ctx.createRadialGradient(-57,-70,35,0,0,radius)
  ocean.addColorStop(0,'#ffffff')
  ocean.addColorStop(.82,'#f1faf6')
  ocean.addColorStop(1,'#dff3ea')
  ctx.beginPath()
  ctx.arc(0,0,radius,0,2*PI)
  ctx.fillStyle=ocean
  ctx.fill()
  ctx.strokeStyle='#a6d9c3'
  ctx.lineWidth=.9
  ctx.stroke()
  ctx.lineWidth=.65
  ctx.strokeStyle='#afd6c570'
  for(const path of grid)stroke(path.map(project),0,path.length-1)

  const groups=shades.map(()=>new Path2D())
  for(const point of land){
    const {x,y,z}=project(point)
    if(z<=0)continue
    const group=groups[Math.min(5,Math.floor(z*5.9))]
    const r=.79+.84*Math.sqrt(z)
    group.moveTo(x+r,y)
    group.arc(x,y,r,0,PI*2)
  }
  groups.forEach((path,i)=>{ctx.fillStyle=shades[i];ctx.fill(path)})

  ctx.lineCap='round'
  for(const {points,duration,offset} of routes){
    const path=points.map(project)
    const last=path.length-1
    // Clear the far side gradually so detached paths don't crowd the horizon.
    const visibility=Math.min(path[0].z,path[last].z)
    if(visibility<=-.27)continue
    ctx.globalAlpha=Math.min(1,(visibility+.27)*3.5)
    const progress=(t/duration+offset)%1
    const at=progress*last, i=Math.floor(at)
    const origin=path[i],next=path[i+1]
    const packet={
      x:origin.x+(next.x-origin.x)*(at-i),
      y:origin.y+(next.y-origin.y)*(at-i),
      z:origin.z+(next.z-origin.z)*(at-i)
    }
    ctx.strokeStyle='#ffffffc0'
    ctx.lineWidth=2.9
    stroke(path,0,last)
    ctx.strokeStyle='#118958a8'
    ctx.lineWidth=1.1
    stroke(path,0,last)
    if(occluded(packet))continue
    ctx.lineWidth=2.3
    ctx.strokeStyle='#10ad71'
    stroke(path,Math.max(0,i-5),i)
    dot(packet,6.8,'#23ce922d')
    dot(packet,3.7,'#fff')
    dot(packet,2.8,'#04ad6f')
  }

  for(const name of names){
    const p=project(cities[name])
    if(p.z<0)continue
    ctx.globalAlpha=Math.min(1,p.z*9)
    dot(p,10,'#06895432')
    dot(p,6,'#fff')
    dot(p,4.3,'#004d35')
  }
  const fontSize=Math.min(21,Math.max(13,6600/ctx.canvas.clientWidth))
  ctx.font='550 '+fontSize+'px Inter, sans-serif'
  ctx.textAlign='center'
  ctx.lineWidth=fontSize*.32
  ctx.lineJoin='round'
  for(const name of labels){
    const p=project(cities[name])
    if(p.z<.52)continue
    ctx.globalAlpha=Math.min(1,(p.z-.52)*7)
    const y=p.y+(name==='Tétouan'? -12:fontSize+8)
    ctx.strokeStyle='#fdfdfd'
    ctx.strokeText(name,p.x,y)
    ctx.fillStyle='#113e2f'
    ctx.fillText(name,p.x,y)
  }
  ctx.restore()
}
