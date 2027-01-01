'use strict'
const canvas=document.querySelector('canvas'),c=canvas.getContext('2d'),dlg=document.querySelector('dialog'),el=id=>document.getElementById(id)
const tau=Math.PI*2,dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y),clamp=(n,l,h)=>Math.max(l,Math.min(n,h)),alive=o=>o.hp>0
let seed=57
function rand(){seed=seed*16807%2147483647;return seed/2147483647}
function nearest(a,list,r=Infinity){let b;for(const o of list){let d=dist(a,o);if(d<r){b=o;r=d}}return b}
const pos=(x,y)=>({x,y}),river=y=>-420+60*Math.sin(y/210),bridges=[0,590],water=(x,y)=>Math.abs(x-river(y))<94&&!bridges.some(b=>Math.abs(y-b)<65)
let W,H,S
function resize(){S=Math.min(innerWidth/1080,innerHeight/680,1.35);W=innerWidth/S;H=innerHeight/S;canvas.width=innerWidth*devicePixelRatio;canvas.height=innerHeight*devicePixelRatio;c.setTransform(S*devicePixelRatio,0,0,S*devicePixelRatio,0,0)}
resize();onresize=resize
let p,base,bag,nodes,mobs,builds,helpers,tank,riding,pet,egg,won,time,round,nextRaid,fx,keys={},notice,ttl,over,placing,active=false,mouse=pos(-100,-100),held=false,buttons=[],speed=1,kills,clock=0
const day=()=>Math.min(30,1+Math.floor(time/20)),stat=()=> '木材 '+bag[0]+'　矿石 '+bag[1]+'　金币 '+bag[2]+'　肉 '+bag[3]
function say(s){notice=s;ttl=3.5}
function enemy(x,y,type='兽',raid=false){
 let hp=type==='王'?960:type==='鹿'?36:raid?42+round*9:52
 mobs.push({x,y,type,raid,hp,max:hp,cd:0,home:pos(x,y),side:y>290?590:0})
}
function start(){
 seed=57;p={x:85,y:55,hp:100,max:100,lv:1,xp:0,gun:1,armor:0,cd:0,chop:0,face:1,angle:0,stride:0,walk:0,vx:0,vy:0,aim:0,combo:1,queue:0,bolts:[]}
 base={x:0,y:0,hp:400,max:400};bag=[12,8,12,1];nodes=[];builds=[];helpers=[];mobs=[];fx=[];tank=pet=placing=null
 egg=won=over=riding=active=false;time=round=kills=0;nextRaid=40;speed=1;ttl=0
 for(let i=0;i<520;i++){
 let x=rand()*3000-1500,y=rand()*2300-1150,o={x,y,type:rand()<.73?'木':'矿',size:.75+rand()*.57,hp:3}
 if(Math.abs(x-river(y))<125||Math.abs(y)<78||dist(o,base)<198||nearest(o,nodes,65)||Math.abs(x+y*.62)<62)continue
 nodes.push(o)}
 for(let [x,y,type] of [[165,-110,'木'],[218,102,'矿'],[-145,138,'木'],[-190,-123,'矿']])nodes.push({x,y,type,hp:3,size:1})
 for(let [x,y] of [[320,-172],[-208,295],[580,240],[-750,300],[200,-660],[1060,170]])enemy(x,y,'鹿')
 for(let [x,y] of [[505,120],[390,-470],[-730,-120],[800,600],[70,660],[-150,-810],[-950,650],[1210,-300]])enemy(x,y)
}
start()
function move(o,t,v,swim=false){
 let d=dist(o,t);if(d<1)return
 let f=Math.min(1,v/d),x=clamp(o.x+(t.x-o.x)*f,-1500,1500),y=clamp(o.y+(t.y-o.y)*f,-1150,1150)
 if(swim||!water(x,y)){o.x=x;o.y=y}
 else if(!water(o.x,y))o.y=y
 else if(!water(x,o.y))o.x=x
}
function travel(o,t,v,swim=false){
 let b=Math.abs(o.x-river(o.y))<112?(o.y>295?590:0):o.side??(o.y+t.y>590?590:0),left=o.x<river(o.y),edge=left?-1:1
 if(!swim&&left!==(t.x<river(t.y))){
 if(Math.abs(o.y-b)>48)t=pos(river(o.y)+edge*180,b)
 else t=pos(river(b)-edge*120,b)
 }else if(!swim&&Math.abs(o.x-river(o.y))<110&&Math.abs(o.y-b)<65)t=pos(river(b)+edge*140,b)
 move(o,t,v,swim)
}
function beam(a,b,color='#ffdf83'){fx.push({...pos(a.x,a.y),end:pos(b.x,b.y),color,life:.14})}
function hit(m,n){
 if(m.hp<=0)return
 m.hp-=n;m.flash=.13
 if(m.hp>0)return
 if(m.type==='鹿'){bag[3]+=2;say('狩猎成功　鲜肉 +2')}
 else{bag[2]+=m.type==='王'?60:6;kills++}
 p.xp+=m.type==='鹿'?10:25
 if(p.xp>=p.lv*40){p.xp-=p.lv*40;p.lv++;p.max+=12;p.hp=p.max;say('升级！生命和攻击提升至 Lv.'+p.lv)}
 if(m.type==='王'){egg=won=true;say('首领已倒下！按 B 孵化神秘蛋')}
}
function harvest(o,a){
 beam(a,o,'#adf5c5');if(--o.hp===0){bag[o.type==='木'?0:1]+=4;o.regrow=65;if(a===p)say((o.type==='木'?'木材':'矿石')+' +4')}
}
function raid(){
 round++;let boss=round===4;nextRaid=[0,200,400,580,Infinity][round]
 if(boss)enemy(-910,0,'王',true)
 for(let i=0;i<(boss?5:round*2+1);i++)enemy(i%3===2?900:-780-i*48,i%3===1?590:i*15,'兽',true)
 say(boss?'裂角兽王从西岸来袭！':'第 '+round+' 关　兽群正在逼近营火')
}
const forms=['坦克','重炮机甲','突袭机甲','两栖机甲']
function turn(angle){
 p.angle=angle
 if(Math.abs(Math.cos(angle))>.1)p.face=Math.sign(Math.cos(angle))
}
function sparks(o){fx.push({...pos(o.x,o.y),spark:true,life:.18})}
function fight(dt,mode){
 p.aim-=dt;p.queue-=dt;if(p.queue<=0)p.clicked=false
 for(let bolt of p.bolts){
  let m=bolt.target
  if(!alive(m))continue
  move(bolt,m,dt*780,true)
  if(dist(bolt,m)<8){hit(m,bolt.damage);sparks(m);bolt.done=true}
 }
 p.bolts=p.bolts.filter(b=>!b.done&&alive(b.target))
 if(riding){p.swing=null;return}
 let sw=p.swing
 if(sw){
  sw.t+=dt
  if(sw.t>=.155&&!sw.hit){
   sw.hit=true
   for(let m of mobs){
    let d=dist(p,m)
    if(!alive(m)||d>92||((m.x-p.x)*Math.cos(sw.angle)+(m.y-p.y)*Math.sin(sw.angle)<d*.22&&d>20))continue
    hit(m,24+5*p.gun+2*p.lv);sparks(m)
    if(m.type!=='王')move(m,pos(2*m.x-p.x,2*m.y-p.y),16)
   }
  }
  if(sw.t>=.39)p.swing=null
 }
 if(p.swing||p.cd>0||!(keys[' ']||held||p.queue>0))return
 p.queue=0
 let list=mobs.filter(m=>alive(m)&&dist(m,p)<(p.bow?295:93))
 let cursor=held||p.clicked?world(mouse):null
 p.clicked=false
 let target=cursor?nearest(cursor,list,84):nearest(p,list.filter(m=>m.type!=='鹿'))||nearest(p,list)
 let aim=target||cursor
 if(aim)turn(Math.atan2(aim.y-p.y,aim.x-p.x))
 if(p.bow){
  if(!target)return
  p.aim=.26;p.cd=.32
  p.bolts.push({...pos(p.x,p.y),target,damage:10+5*p.gun+2*p.lv})
 }else{
  p.combo*=-1;p.swing={angle:p.angle,t:0,sign:p.combo};p.cd=.42
 }
}
function update(dt){
 time+=dt;ttl-=dt
 if(time>=nextRaid)raid()
 fx=fx.filter(f=>(f.life-=dt)>0)
 for(let o of nodes)if(!o.hp&&(o.regrow-=dt)<=0)o.hp=3
 let dx=+!!keys.d-!!keys.a,dy=+!!keys.s-!!keys.w
 let mode=riding?tank.mode:-1
 let old=pos(p.x,p.y),length=Math.hypot(dx,dy)||1
 let ease=1-Math.exp(-dt*(dx||dy?17:26))
 p.vx+=(dx/length-p.vx)*ease;p.vy+=(dy/length-p.vy)*ease
 let speedNow=([155,138,290,190][mode]||180)*Math.hypot(p.vx,p.vy)
 if(speedNow>2)move(p,pos(p.x+p.vx*100,p.y+p.vy*100),dt*speedNow,mode===3)
 let step=dist(old,p)
 p.walk+= (Math.min(1,step/(180*dt||1))-p.walk)*(1-Math.exp(-dt*24))
 p.stride+=step*tau/80
 if(step>.1&&!p.swing&&p.aim<=0)turn(Math.atan2(p.y-old.y,p.x-old.x))
 fight(dt,mode)
 if(riding)Object.assign(tank,pos(p.x,p.y))
 p.cd-=dt;p.chop-=dt
 if(keys.e&&!riding&&p.chop<=0){let o=nearest(p,nodes.filter(alive),116);if(o){harvest(o,p);p.chop=.32}}
 let foes=mobs.filter(m=>m.type!=='鹿'&&alive(m))
 if(riding&&(keys[' ']||held)&&p.cd<=0){
 let range=[390,480,138,385][mode]||295
 let targets=mobs.filter(m=>alive(m)&&dist(p,m)<range)
 let a=held?nearest(world(mouse),targets,98):null
 a=a||nearest(p,targets.filter(m=>m.type!=='鹿'))||nearest(p,targets)
 if(a){
 p.face=Math.sign(a.x-p.x)||1;beam(p,a);let dmg=([42,64,46,38][mode]||10+p.gun*5)+p.lv*2
 hit(a,dmg);p.cd=[.62,.84,.31,.4][mode]||.32
 if(mode===1||mode===2)for(let m of foes)if(m!==a&&dist(mode===2?p:a,m)<148)hit(m,dmg)
 }}
 for(let b of [...builds,...helpers]){
 b.cd-=dt
 if(b.type==='墙')continue
 if(b.type==='采'){
 let o=nearest(b,nodes.filter(alive))
 if(o&&dist(b,o)>70)travel(b,o,dt*125,true)
 else if(o&&b.cd<=0){harvest(o,b);b.cd=1.8}
 continue}
 let target=b.type==='塔'?b:b===pet&&!pet.follow?base:p
 let m=nearest(target,foes.filter(alive),b.type==='塔'?280:340)
 if(b.type!=='塔'&&dist(b,target)>66)travel(b,target,dt*285,true)
 if(b.type==='青羽灵'&&(b.heal=(b.heal??0)-dt)<=0&&dist(p,b)<130){p.hp=Math.min(p.max,p.hp+5);b.heal=4;beam(b,p,'#6efecf')}
 if(m&&b.cd<=0&&dist(b,m)<350){
 beam(b,m,b===pet?'#ffa958':'#8ce8fa');if(b.type==='焰尾狐')for(let other of foes)if(other!==m&&dist(other,m)<95)hit(other,12)
 hit(m,b===pet?(b.type==='紫角兽'?42:24):b.type==='塔'?13:10);b.cd=.74
 }}
 for(let m of mobs){
 m.flash-=dt;m.cd-=dt;if(!alive(m))continue
 if(m.type==='鹿'){if(dist(p,m)<140)move(m,pos(2*m.x-p.x,2*m.y-p.y),dt*95);continue}
 let boss=m.type==='王',t=dist(m,p)<(m.raid?160:260)?p:m.raid?base:m.home
 let wall=nearest(m,builds,64);if(wall)t=wall
 if(t===m.home||dist(m,t)>(boss?75:48))travel(m,t,dt*(boss?40:68))
 else if(m.cd<=0){
 m.cd=.95;beam(m,t,'#ff715d');let n=boss?32:7
 if(t===p&&riding){tank.hp-=Math.ceil(n*.65);if(tank.hp<=0){riding=false;tank=null;say('载具损毁，已弹出');if(water(p.x,p.y))p.x=river(p.y)+112}}
 else t.hp-=t===p?Math.max(2,n-p.armor):n
 }}
 builds=builds.filter(alive);mobs=mobs.filter(alive)
 if(!alive(p)||!alive(base)){over=true;menu()}
}
const affordable=cost=>cost.every((v,i)=>bag[i]>=v)
function pay(cost){if(!affordable(cost)){say('材料不足，按 B 查看配方');return false}cost.forEach((v,i)=>bag[i]-=v);return true}
const costs={'塔':[6,4],'墙':[3]}
function plan(type){placing=placing===type?null:type;say(placing?'点击附近空地建造 · 右键取消':'取消建造')}
function valid(o){return dist(o,p)<285&&dist(o,base)>62&&!water(o.x,o.y)&&!nearest(o,builds,54)&&!nearest(o,nodes.filter(alive),38)&&Math.abs(o.x)<1500&&Math.abs(o.y)<1150}
function place(o){if(!valid(o))return say('请选择附近空地');if(pay(costs[placing])){let hp=placing==='塔'?96:180;builds.push({...o,type:placing,cd:0,hp,max:hp});placing=null;say('建造完成')}}
function ride(){
 if(!tank)return say('按 B 制造坦克')
 if(riding&&water(p.x,p.y))return say('请靠岸后下车')
 if(dist(tank,p)>95)return say('走近战车后按 F')
 riding=!riding;say(riding?'正在驾驶 '+forms[tank.mode]:'已下车')
}
function eat(){if(p.hp>=p.max)return say('生命已满');if(!bag[3])return say('狩猎鹿可获得肉');bag[3]--;p.hp=Math.min(p.hp+45,p.max);say('恢复生命')}
function menu(page='craft'){
 keys={};held=false;placing=null
 if(!dlg.open)dlg.showModal()
 let box=el('items');box.replaceChildren();el('msg').textContent='';el('close').hidden=over
 let title=(t,i)=>{dlg.querySelector('h2').textContent=t;el('info').innerHTML=i}
 function btn(name,desc,fn,disabled=false){let b=document.createElement('button');b.innerHTML=name+'<small>'+desc+'</small>';b.disabled=disabled;b.onclick=fn;box.append(b)}
 function recipe(name,cost,desc,fn,lock=false){
 let label=cost.map((v,i)=>v?v+[' 木',' 矿',' 金'][i]:'').filter(Boolean).join(' + ')
 btn(name,label+' · '+desc,()=>{if(pay(cost)){fn();menu();el('msg').textContent='已完成 · '+name}},lock||!affordable(cost))}
 if(over){title('守卫失败',(!alive(p)?'冒险者倒下了':'营火已熄灭')+' · 第 '+day()+' 天 · 击败 '+kills+' 只敌人');btn('重新开始','返回第 1 天',()=>{start();dlg.close()});return}
 if(page==='help'){
 title('余烬荒野　/　双桥林地','<p>守住营火，活到第 30 天并击败裂角兽王。角色或营火生命耗尽即失败。白天和夜晚连续推进，菜单中暂停。</p><p>WASD 移动，靠近树木或矿石按住 E 采集。靠近敌人按空格挥剑，长按连续横扫。R 切换长剑和连弩，鼠标按住指定方向或目标。打鹿得肉，按 Q 吃肉。击杀野兽得金币与经验。</p><p>1 箭塔，2 木墙，点击附近空地放置，右键取消。B 打开工坊，可远程建造、购买或维修。靠近坦克按 F 上下车。机甲特性随攻击或移动自动生效。</p><p>第 3、11、21 天迎战兽群，留意屏幕边缘红色方向标。首领倒下后按 B 孵蛋。刷新会重新开始。</p>')
 btn('继续探索','Esc 返回',()=>dlg.close());btn('时间 ×'+speed,'点击切换 1 / 3 倍',()=>{speed=speed===1?3:1;menu('help')})
 if(round<4)btn('提前迎战首领','跳至第 30 天，跳过剩余小关',()=>{time=580;round=3;raid();active=true;dlg.close()})
 return}
 title('随身工坊　/　商店',stat()+'<small>武器 Lv.'+p.gun+'　护甲 '+p.armor+'　营火 '+base.hp+'/400　灰色项目缺材料或未满足条件</small>')
 if(egg)btn('孵化神秘蛋','随机获得一位伙伴',()=>{let type=['焰尾狐','青羽灵','紫角兽'][Math.floor(Math.random()*3)];pet={...pos(p.x+45,p.y),type,follow:true,cd:0};helpers.push(pet);egg=false;dlg.close();say(type+' 已加入队伍！')})
 if(pet)btn(pet.type+' · '+(pet.follow?'跟随':'驻守'),'切换跟随或驻守 · '+({'焰尾狐':'范围灼烧','青羽灵':'近身治疗','紫角兽':'强力攻击'}[pet.type])+'',()=>{pet.follow=!pet.follow;menu()})
 recipe('强化剑与弩',[4,3*p.gun],'剑弩每击 +5，最高 6 级',()=>p.gun++,p.gun>=6)
 recipe('购买武器',[0,0,12*p.gun],'提升 1 级，最高 6 级',()=>p.gun++,p.gun>=6)
 recipe('购买护甲',[0,0,12],'受到伤害 −2，最高 4 点',()=>p.armor+=2,p.armor>=4)
 recipe('修复营火',[4],'恢复 120 点',()=>base.hp=Math.min(400,base.hp+120),base.hp>=400)
 for(let type of ['采','战'])recipe(type==='采'?'采集机器人':'战斗机器人',type==='采'?[6,4]:[4,6],'已造 '+helpers.filter(o=>o.type===type).length+' / 3',()=>helpers.push({...pos(p.x+rand()*80-40,p.y+50),cd:0,type}),helpers.filter(o=>o.type===type).length>=3)
 if(!tank)recipe('制造坦克',[12,12],'出现在身边，F 驾驶',()=>tank={...pos(p.x+52,p.y),hp:240,max:240,mode:0})
 else{
 recipe('维修'+forms[tank.mode],[0,3],tank.hp+'/240　恢复 100',()=>tank.hp=Math.min(240,tank.hp+100),tank.hp>=240)
 if(!tank.mode)for(let i=1;i<=3;i++)recipe(forms[i],[6,10,6],['','远程范围炮击','高速近身横扫','水上行走'][i]+' · 三选一',()=>tank.mode=i)
 }
 for(let t of ['塔','墙'])btn(t==='塔'?'建造箭塔':'建造木墙',t==='塔'?'6 木 + 4 矿 · 自动射击':'3 木 · 阻挡敌人',()=>{dlg.close();plan(t)},!affordable(costs[t]))
 btn('玩法与时间','暂停 / 加速 / 提前迎战',()=>menu('help'))
}
function act(k){
 if(dlg.open)return
 active=true
 if(k===' ')p.queue=.18
 if(k==='r'&&!riding&&!p.swing){p.bow=!p.bow;p.aim=0;say(p.bow?'连弩 · 远程射击':'长剑 · 近身横扫')}
 if(k==='b')menu()
 if(k==='1'||k==='2')plan(k==='1'?'塔':'墙')
 if(k==='f')ride()
 if(k==='q')eat()
 if(k==='escape'||k==='h'){if(placing)placing=null;else menu('help')}
}
el('close').onclick=()=>dlg.close()
dlg.oncancel=e=>{if(over)e.preventDefault()}
onkeydown=e=>{let k=e.key.toLowerCase();if(dlg.open){if(k==='b'&&!over)dlg.close();return}if(!e.repeat&&['w','a','s','d','r','e',' ','h','escape','1','2','f','q','b'].includes(k)){keys[k]=true;act(k)}}
onkeyup=e=>keys[e.key.toLowerCase()]=false
onblur=()=>{keys={};held=false;if(active&&!dlg.open)menu('help')}
const pointer=e=>mouse=pos(e.clientX/S,e.clientY/S)
canvas.onpointermove=pointer
canvas.oncontextmenu=e=>e.preventDefault()
canvas.onpointerdown=e=>{
 pointer(e);if(e.button===2){placing=null;return}
 let b=buttons.find(b=>mouse.x>=b.x&&mouse.x<b.x+b.w&&mouse.y>=b.y&&mouse.y<b.y+b.h)
 if(b){act(b.k);if(b.k==='e'||b.k===' ')keys[b.k]=true;return}
 active=true;if(placing)place(world(mouse));else {held=true;p.queue=.16;p.clicked=true}
}
onpointerup=()=>{held=false;keys.e=keys[' ']=false}
// Orthographic projection. Depth sorting keeps feet on the ground.
const Y=.63,screen=o=>pos(W/2+o.x-p.x,H/2+(o.y-p.y)*Y),world=o=>pos(p.x+o.x-W/2,p.y+(o.y-H/2)/Y)
function poly(color,...v){c.fillStyle=color;c.beginPath();for(let i=0;i<v.length;i+=2)c.lineTo(v[i],v[i+1]);c.closePath();c.fill()}
function oval(x,y,w,h,color){c.fillStyle=color;c.beginPath();c.ellipse(x,y,w,h,0,0,tau);c.fill()}
function rect(x,y,w,h,color,r=0,edge=''){c.fillStyle=color;c.beginPath();c.roundRect(x,y,w,h,r);c.fill();if(edge){c.strokeStyle=edge;c.lineWidth=1.5;c.stroke()}}
function line(x,y,a,b,col,w=2){c.strokeStyle=col;c.lineWidth=w;c.beginPath();c.moveTo(x,y);c.lineTo(a,b);c.stroke()}
function label(s,x,y,n=15,col='#fff2cf',align='center',weight=600){c.fillStyle=col;c.font=weight+' '+n+'px system-ui,"PingFang SC",sans-serif';c.textAlign=align;c.textBaseline='middle';c.fillText(s,x,y)}
function at(x,y,s,fn){c.save();c.translate(x,y);c.scale(s,s);fn();c.restore()}
function glow(x,y,r,color){let g=c.createRadialGradient(x,y,1,x,y,r);g.addColorStop(0,color);g.addColorStop(1,'transparent');oval(x,y,r,r,g)}
function rock(x,y,s){at(x,y,s,()=>{poly('#3e505b',-23,0,-17,-21,-5,-32,14,-28,24,-9,16,2,-5,7);poly('#849899',-23,0,-17,-21,-5,-32,2,-14,-5,7);poly('#cbd4c2',-17,-21,-5,-32,14,-28,2,-14);poly('#61777e',2,-14,14,-28,24,-9,-5,7);poly('#8fe6df',-10,-9,-13,-23,-8,-20,-6,-12);poly('#91e0d2',6,-7,12,-24,16,-19,12,-10)})}
function pine(v){
 rect(-7,-43,14,45,'#643f2c');rect(-6,-32,5,30,'#ba7741')
 for(let i=0;i<3;i++)at(0,-15-i*21,1-i*.155,()=>{
 poly('#103d35',-41,0,-21,-22,-25,-22,0,-64,31,-17,26,-17,43,0,18,-2,23,4,0,10,-30,5,-22,0)
 poly(v?'#287256':'#206049',-41,-4,-18,-28,-24,-24,0,-64,22,-22,15,-24,32,-4,8,-10,12,0,-12,-5,-16,1,-25,-8)
 poly(v?'#579548':'#398354',-41,-4,-19,-29,-24,-24,0,-64,-4,-32,3,-27,-11,-16,-9,-10,-24,-12)
 poly(v?'#96b955':'#71ab63',0,-64,-24,-24,-10,-34,-15,-24,-5,-34)
 })}
function flame(){poly('#ed6425',-15,-8,-18,-24,-9,-19,-5,-46,6,-33,10,-40,17,-17,10,-6,0,-3);poly('#ffcb46',-11,-12,-5,-31,1,-22,7,-30,10,-13,4,-5,-5,-5);poly('#fff6a1',-6,-9,1,-21,6,-9,0,-5)}
function fire(){
 for(let i=0;i<11;i++){let a=i*tau/11;oval(33*Math.cos(a),18*Math.sin(a),10,7,'#4c453b');oval(33*Math.cos(a),18*Math.sin(a)-4,9,5,'#a49778')}
 for(let k of [-1,1])line(-22,-5+k*9,22,-5-k*9,'#6a341c',10)
 glow(0,-23,105,'#ffc144aa');at(0,0,1.22+.08*Math.sin(clock*9),flame)
 for(let i=0;i<10;i++)oval(Math.sin(clock+i)*14,-28-(clock*28+i*11)%52,1.6,2,'#ffdb69')
}
function hero(){
 for(let x of [-10,5])rect(x,-14,8,15,'#292537',3)
 poly('#a23925',-12,-34,-32,-26,-24,-25,-34,-15,-10,-20)
 rect(-14,-32,28,22,'#34384b',6);rect(-14,-19,28,4,'#a57547');rect(-4,-20,8,6,'#ffcf63')
 poly('#86391f',-20,-34,-17,-53,0,-64,15,-56,21,-38,12,-28,-12,-28)
 poly('#f09031',-20,-38,-17,-53,0,-64,15,-56,20,-39,7,-32,-12,-31)
 poly('#ffc257',-17,-49,0,-64,15,-56,3,-56,-6,-47)
 rect(-11,-50,28,18,'#222d37',8);for(let x of [-3,9])rect(x,-45,4,7,'#ffed94',2)
 rect(-15,-33,32,7,'#ea5825',3);line(10,-13,31,-38,'#dfeada',5);line(8,-24,20,-15,'#ffbd51',4);oval(12,-16,5,5,'#61432a')
}
function animal(o){
 let deer=o.type==='鹿',boss=o.type==='王',fur=o.flash>0?'#fff2e6':deer?'#bc713b':boss?'#732a4d':'#40374e'
 for(let x of [-17,6])rect(x,-18,7,18,'#292238',2)
 oval(-3,-19,23,13,fur)
 if(deer){for(let i=0;i<3;i++)oval(-16+i*6,-23+i%2*4,2,2,'#ffe2a6');line(12,-30,4,-54,'#ffe2a6',3);line(7,-44,1,-47,'#ffe2a6');line(18,-32,24,-55,'#ffe2a6',3)}
 else poly('#241e37',-16,-15,-39,-35,-24,-32,-28,-43,4,-30,-4,-38,13,-33,11,-10)
 poly(fur,0,-25,-1,-46,12,-37,23,-38,31,-46,30,-22,18,-12,6,-16)
 poly(deer?'#f8ce8a':'#78657c',7,-20,18,-26,30,-20,19,-12)
 for(let x of [7,22])rect(x,-31,6,5,deer?'#241e37':'#ff5261',2)
 if(boss)for(let k of [0,22])poly('#ffbf57',k,-36,k-7,-61,k+8,-41)
}
function machine(o){
 if(o.mode!=null){
 for(let x of [-29,12])rect(x,-31,18,34,'#23343e',5)
 rect(-27,-37,54,27,'#567b75',7,'#202f35');rect(-24,-38,45,9,'#9cb48e',4)
 if(o.mode){rect(-19,-68,38,38,['','#974135','#385d96','#218987'][o.mode],8);for(let x of [-34,19])rect(x,-60,15,32,'#dba451',5)}
 at(0,o.mode?-55:-36,1,()=>{rect(-16,-14,32,24,'#344957',6);rect(-9,-9,21,6,'#86fff4');line(9,1,39,-9,'#1c303b',10);line(9,-2,39,-12,'#97a9a0',5)})
 }else if(o===pet){at(0,-5,.86,()=>{
 let col={'焰尾狐':'#ff893a','青羽灵':'#54fcea','紫角兽':'#cb8dff'}[o.type]
 glow(0,-18,48,col)
 if(o.type==='青羽灵')for(let k of [-1,1])poly(col,0,-12,k*37,-38,k*23,-8)
 if(o.type==='焰尾狐')poly(col,-4,-7,-29,-14,-33,-38,-12,-26)
 oval(0,-13,16,12,col);oval(0,-24,18,15,col)
 for(let k of [-1,1]){poly(col,k*16,-29,k*14,o.type==='紫角兽'?-55:-44,k*4,-33);oval(k*7,-24,3,5,'#242131')}
 oval(0,-17,3,2,'#593853')})}
 else{line(-20,-29,20,-29,'#263837',5);rect(-14,-40,28,23,o.type==='采'?'#efb956':'#82b4cf',6);rect(-10,-35,20,10,'#14333d',5);rect(-5,-32,10,3,'#aaffff');glow(0,-14,9,'#93fffe')}
}
function structure(type){
 for(let i=-1;i<=1;i++){let x=i*15;rect(x-7,-40,14,41,'#855336',2,'#523526');poly('#d9a262',x-7,-40,x,-51,x+7,-40);rect(x-5,-40,4,38,'#ae7744')}
 rect(-25,-23,50,7,'#523722')
 if(type==='塔'){rect(-24,-65,48,24,'#51392b');rect(-29,-47,58,7,'#dc9952');poly('#244c5b',-34,-63,0,-93,34,-63,0,-57);poly('#558e90',-34,-63,0,-93,0,-57);rect(-6,-59,12,10,'#ffca61')}
}
function terrain(){
 const bg=document.createElement('canvas');bg.width=3200;bg.height=1650;let g=bg.getContext('2d')
 g.translate(1600,825);g.scale(1,Y)
 g.fillStyle='#63864a';g.fillRect(-1600,-1400,3200,2800)
 function dot(x,y,r,h,col){g.fillStyle=col;g.beginPath();g.ellipse(x,y,r,h,0,0,tau);g.fill()}
 for(let i=0;i<2400;i++)dot(rand()*3200-1600,rand()*2700-1350,30+rand()*120,30+rand()*100,['#9dae4720','#194e3921','#46713b25'][i%3])
 for(let i=0;i<14e3;i++){
 let x=rand()*3200-1600,y=rand()*2600-1300
 if(Math.abs(y)<50+rand()*32||Math.abs(x+y*.62)<32+rand()*34||Math.hypot(x,y)<130)dot(x,y,18+rand()*28,19+rand()*21,['#a17e4e','#af8d55','#b69258','#a88653'][i%4])
 }
 for(let i=0;i<43000;i++){
 let x=rand()*3200-1600,y=rand()*2600-1300
 if(Math.abs(y)<65||Math.abs(x+y*.62)<45||Math.hypot(x,y)<130){dot(x,y,rand()*6,3,'#ffdb892e');continue}
 let col=['#c5d75b75','#284e3480','#a3c85780','#d6d77665'][i%4]
 g.fillStyle=col;g.fillRect(x,y,rand()*6+2,3)
 if(i%4===0){g.beginPath();g.moveTo(x,y);g.lineTo(x-5,y-12);g.lineTo(x+1,y-5);g.lineTo(x+5,y-15);g.lineTo(x+4,y);g.fill()}
 if(i%41===0)for(let j=0;j<4;j++)dot(x+rand()*16,y+rand()*23,2.6,3.8,i%2?'#ffc743':'#fff3bf')
 }
 for(let [r,col] of [[112,'#415d39'],[103,'#b7ad71'],[96,'#9bd7b2'],[91,'#4fa69b'],[75,'#318b90'],[55,'#297986']])for(let y=-1340;y<1340;y+=3)g.fillStyle=col,g.fillRect(river(y)-r,y,r*2,5)
 for(let i=0;i<950;i++){let y=rand()*2600-1300;dot(river(y)+rand()*173-90,y,rand()*14+2,1.6,'#97e3cf65')}
 for(let y of bridges){
 let x=river(y);g.fillStyle='#493b2d';g.fillRect(x-134,y-67,268,139)
 for(let j=-7;j<=7;j++){g.fillStyle=['#bd8950','#a97641','#c8975a'][Math.abs(j)%3];g.fillRect(x+j*18-8,y-64,16,125);for(let a of [-50,50])dot(x+j*18,y+a,2.5,4,'#634532')}
 for(let a of [-63,60]){g.fillStyle='#68452d';g.fillRect(x-135,y+a-8,270,9);for(let j=-2;j<=2;j++){g.fillRect(x+j*62-7,y+a-20,14,25);dot(x+j*62,y+a-20,8,8,'#e0ac69')}}
 }
 return bg
}
const land=terrain()
function bar(x,y,w,h,f,col){rect(x,y,w,h,'#0b2024',h/2);if(f>0)rect(x+1,y+1,(w-2)*clamp(f,0,1),h-2,col,h/2)}
function draw(){
 let origin=screen(base);c.fillStyle='#142e2c';c.fillRect(0,0,W,H)
 c.drawImage(land,origin.x-1600,origin.y-825)
 let objs=[...nodes.filter(alive),...mobs,...helpers,...builds,base,p]
 if(tank&&!riding)objs.push(tank)
 objs=objs.filter(o=>{let a=screen(o);return a.x>-100&&a.x<W+100&&a.y>-50&&a.y<H+180}).sort((a,b)=>a.y-b.y)
 for(let o of objs){let a=screen(o),r=o.size?o.size*36:o===base?53:23;oval(a.x+5,a.y,r,r*.41,'#15352c58')}
 for(let o of objs){
 let a=screen(o)
 at(a.x,a.y,o.size||1,()=>{
 if(o.size&&o.y>p.y&&Math.abs(o.x-p.x)<52&&o.y-p.y<195)c.globalAlpha=.32
 if(o===base)fire()
 else if(o===p){if(riding){c.scale(p.face,1);machine(tank)}else adventurer()}
 else if(o.type==='木')pine(o.x%3>0)
 else if(o.type==='矿'){rock(0,0,1);rock(18,3,.56);rock(-16,7,.52)}
 else if(o.type==='墙'||o.type==='塔')structure(o.type)
 else if(o.home){c.scale(o.x>p.x?-1:1,1);at(0,0,o.type==='王'?1.75:1,()=>animal(o))}
 else machine(o)
 })
 if(o.max&&o!==p&&o!==base&&(o.hp<o.max||o.type==='王'))bar(a.x-25,a.y-(o.type==='王'?118:62),50,6,o.hp/o.max,'#fa7861')
 }
 let shade=c.createRadialGradient(W/2,H/2,110,W/2,H/2,Math.max(W,H)*.62);shade.addColorStop(0,'#082e3100');shade.addColorStop(1,'#001c29ab');rect(0,0,W,H,shade)
 let night=Math.max(0,-Math.sin(time/20*tau));rect(0,0,W,H,'rgba(10,20,68,'+night*.42+')')
 glow(origin.x,origin.y-18,165,'#ffac3738')
 for(let b of p.bolts){let a=screen(b);at(a.x,a.y-22,1,()=>{c.rotate(Math.atan2((b.target.y-b.y)*Y,b.target.x-b.x));line(-19,0,0,0,'#743c21',4);line(-19,-1,0,-1,'#ffc967',2);poly('#fffdda',7,0,-3,-4,-3,4)})}
 for(let f of fx){let a=screen(f)
 if(f.spark){at(a.x,a.y-23,1,()=>{let k=1-f.life/.18;c.globalAlpha=1-k;for(let i=0;i<8;i++){c.rotate(tau/8);line(k*28,0,12+k*30,0,i%2?'#fffacf':'#ff9e37',3)}});continue}
 let b=screen(f.end);line(a.x,a.y-22,b.x,b.y-20,f.color,3)}
 for(let o of mobs.filter(o=>o.raid)){let a=screen(o),x=clamp(a.x,28,W-28),y=clamp(a.y,118,H-120)
 if(a.x!==x||a.y!==y)at(x,y,1,()=>{c.rotate(Math.atan2(a.y-y,a.x-x));poly('#ff6853',12,0,-8,-9,-4,0,-8,9)})}
 if(placing){let o=world(mouse);oval(mouse.x,mouse.y,35,20,valid(o)?'#7affa8bb':'#fd6456bb');at(mouse.x,mouse.y,.9,()=>{c.globalAlpha=.74;structure(placing)})}
 hud()
}
const gold='#ffd47a',cream='#fff0cc',mint='#a8e1c9'
function panel(x,y,w,h,r=12,edge='#839476'){rect(x,y+4,w,h,'#081d2555',r);rect(x,y,w,h,'#11272bf2',r,edge)}
function icon(type,x,y,s=1){at(x,y,s,()=>{
 if(type==='木'){for(let i of [-6,5]){line(-9,i+4,10,i-4,'#904e28',11);line(-9,i+1,10,i-7,'#df9552',3);oval(-9,i+4,5,6,'#ffd18a');oval(-9,i+4,2,3,'#af6633')}}
 if(type==='矿')rock(0,11,.64)
 if(type==='金'){oval(0,0,12,12,'#d98a2a');oval(0,-2,11,11,'#ffdf69');oval(0,-2,8,8,'#ecaa30');rect(-2,-7,4,10,'#fff3a9')}
 if(type==='肉'){line(-10,10,7,-6,cream,6);oval(3,-3,12,10,'#a34335');oval(3,-6,11,8,'#f07c54');oval(6,-8,4,3,'#ffcea6')}
 if(type==='射'&&p.bow&&!riding){line(-12,10,12,-12,'#eaa957',5);line(-9,-12,11,-10,cream,3);line(11,-10,13,11,cream,3);return}
 if(type==='射'){line(-12,13,12,-14,'#eee8cf',5);poly('#ffe396',15,-18,12,-5,3,-13);line(-13,1,0,13,'#d58938',5)}
 if(type==='采'){line(-12,14,7,-10,'#cd8340',6);poly('#a8d7d4',-15,-12,-3,-17,9,-14,16,-5,17,6,8,-5,-3,-11)}
 if(type==='工'){line(-10,13,6,-10,'#e0a559',6);c.rotate(.55);rect(-13,-17,27,14,'#a7c1c1',2);rect(-8,-18,7,16,'#496774')}
 if(type==='塔'||type==='墙')at(0,16,type==='塔'?.39:.65,()=>structure(type))
 if(type==='车')at(-2,11,.5,()=>machine({mode:0}))
})}
function hud(){
 buttons=[]
 function button(x,y,w,h,k){buttons.push({x,y,w,h,k});return mouse.x>x&&mouse.x<x+w&&mouse.y>y&&mouse.y<y+h}
 panel(22,20,255,86);oval(66,63,31,31,'#456251');at(66,88,.86,hero)
 label('游侠',110,43,18,cream,'left');label('Lv. '+p.lv,255,43,15,gold,'right')
 bar(109,60,146,12,p.hp/p.max,'#f07659');bar(109,80,146,6,p.xp/(p.lv*40),'#72ddbc')
 label(p.hp+' / '+p.max,182,66,11,'#fff')
 panel(W/2-128,20,256,73)
 let sun=W/2-88;for(let i=0;i<8;i++)at(sun,54,1,()=>{c.rotate(i*tau/8);line(15,0,20,0,gold,3)})
 oval(sun,54,11,11,gold)
 label('第 '+day()+' 天  /  30',W/2+19,43,19,gold)
 label(won?'荒野探索':round===4?'首领来袭':'首领倒计时  '+Math.ceil(580-time)+' 秒',W/2+19,71,14,mint)
 panel(W-398,20,316,53)
 ;['木','矿','金','肉'].forEach((v,i)=>{icon(v,W-374+i*78,47);label(bag[i],W-351+i*78,47,17,cream,'left')})
 let hot=button(W-72,20,51,53,'h');panel(W-72,20,51,53,12,hot?gold:'#839476');rect(W-54,38,5,18,cream,1);rect(W-44,38,5,18,cream,1)
 panel(22,118,216,65);at(47,161,.68,flame);label('营火',70,139,15,cream,'left');label(base.hp+' / 400',220,139,13,gold,'right');bar(70,155,150,9,base.hp/400,'#ffc35a')
 if(tank){panel(22,195,216,47);label(forms[tank.mode]+'  '+tank.hp+'/240  '+(riding?'驾驶中':'停放'),130,219,14,mint)}
 if(tank&&!riding&&dist(tank,p)>160){let a=screen(tank);at(255,219,1,()=>{c.rotate(Math.atan2(a.y-H/2,a.x-W/2));poly(gold,11,0,-8,-8,-4,0,-8,8)})}
 let raiders=mobs.filter(o=>o.raid).length
 panel(W-246,86,224,80);label('◆  双桥林地',W-228,110,16,gold,'left');label(egg?'按 B 孵化神秘蛋':won?'首领已击败 · 自由探索':raiders?'来袭敌人剩余 '+raiders+' 只':'第 '+(round+1)+' 关  ·  '+Math.ceil(nextRaid-time)+' 秒后遭袭',W-228,141,14,cream,'left')
 if(dist(p,base)>330){let a=screen(base);at(W/2,124,1,()=>{panel(-72,-16,144,32);label('营地 '+Math.round(dist(p,base)/10)+' m',12,1,14);c.translate(-51,0);c.rotate(Math.atan2(a.y-H/2,a.x-W/2));poly(gold,10,0,-6,-7,-3,0,-6,7)})}
 let x=W/2-306,y=H-100
 if(!riding){panel(x+618,y+14,98,56);button(x+618,y+14,98,56,'r');label(p.bow?'R 换长剑':'R 换连弩',x+667,y+42,15,gold)}
 panel(x,y,612,84,16)
 ;[['射',riding?'开火':p.bow?'连弩':'挥剑','空格',' '],['采','采集','E','e'],['塔','箭塔','1','1'],['墙','木墙','2','2'],['肉','吃肉','Q','q'],['车',riding?'下车':'驾驶','F','f'],['工','工坊','B','b']].forEach(([v,t,key,k],i)=>{
 let a=x+9+i*85,hover=button(a,y+7,80,70,k),on=hover||keys[k]||placing===v||(!placing&&i===0)
 rect(a,y+7,80,70,on?'#50563a':'#233b3c',9,on?gold:'#435957');icon(v,a+32,y+32);label(key,a+73,y+20,12,gold,'right');label(t,a+40,y+62,14)
 })
 let boss=mobs.find(o=>o.type==='王')
 if(boss){panel(W/2-148,152,296,45);label('裂角兽王',W/2,167,15,gold);bar(W/2-135,181,270,8,boss.hp/boss.max,'#f15e50')}
 let near=nearest(p,nodes.filter(alive),116)
 let tip=ttl>0?notice:placing?'点击空地建造'+placing+' · 右键取消':!active?'WASD 移动　·　空格挥剑　·　R 切换连弩　·　长按 E 采集':near&&!riding?'长按 E 采集'+(near.type==='木'?'木材':'矿石')+'　'+(3-near.hp)+'/3':tank&&dist(p,tank)<95&&!riding?'按 F 驾驶'+forms[tank.mode]:''
 if(tip){let w=tip.length*16+36;rect(W/2-w/2,y-54,w,37,'#102528e8',18);label(tip,W/2,y-35,15,gold)}
 label('余 烬 荒 野',26,H-48,19,cream,'left');label('H  玩法与时间  ×'+speed,26,H-24,13,cream,'left')
}
let prev=performance.now()
function frame(now){
 let dt=Math.min(.06,(now-prev)/1000);prev=now
 if(!dlg.open){clock+=dt;if(active){let n=Math.max(1,Math.ceil(dt*90))*speed;for(let i=0;i<n&&!over;i++)update(dt*speed/n)};draw()}
 requestAnimationFrame(frame)
}
requestAnimationFrame(frame)

// Feet follow the ground during stance. The returning boot lifts at mid-stride.
function adventurer(){
 const sw=p.swing,t=sw?.t||0,w=p.walk,phase=p.stride
 const dx=Math.cos(p.angle),dy=Math.sin(p.angle),back=dy<-.45
 const wave=Math.sin(phase),bob=-3*w*wave*wave+(1-w)*Math.sin(clock*3)*1.1
 let sweep=clamp((t-.065)/.18,0,1),power=Math.sin(Math.PI*sweep)
 let reach=sw?Math.sin(Math.PI*t/.39):0
 let lean=dx*(w*3+reach*7),rise=bob+reach*3
 let angle=sw?sw.angle+sw.sign*(sweep-.5)*2.7:p.angle
 let ax=Math.cos(angle),ay=Math.sin(angle)
 let blend=sw?Math.min(1,t/.065,(.39-t)/.145):p.bow?1:0
 let front=ay*blend>-.25
 const mitten=(x,y)=>{oval(x,y,6,6,'#342b2a');oval(x,y-1,5,4,'#b97641')}
 function arm(x,y,hx,hy){
  line(x,y,hx,hy,'#20273a',10);line(x,y-1,hx,hy-1,'#516073',6);mitten(hx,hy)
 }
 function weapon(){
  let r=19+power*11
  let restX=p.face*16-w*wave*dx*7,restY=-16-wave*w*dy*5
  let handX=restX+(ax*r-restX)*blend,handY=restY+(ay*r*Y-23-restY)*blend
  let rest=p.face===1?-.93+w*.48+wave*w*.22:Math.PI+.93-w*.48-wave*w*.22
  let delta=Math.atan2(ay*Y,ax)-rest
  let a=rest+blend*Math.atan2(Math.sin(delta),Math.cos(delta))
  if(sw&&power>.03){
   c.save();c.translate(0,-23);c.scale(1,Y)
   for(let j=0;j<12;j++){
    let u=angle-sw.sign*j*.067,v=u-sw.sign*.07
    c.globalAlpha=(1-j/12)*power*.85
    poly('#ffda76',Math.cos(u)*78,Math.sin(u)*78,Math.cos(v)*78,Math.sin(v)*78,Math.cos(v)*(53+j*2),Math.sin(v)*(53+j*2),Math.cos(u)*(53+j*2),Math.sin(u)*(53+j*2))
   }
   c.restore()
  }
  arm(p.face*9,-28,handX,handY)
  at(handX,handY,1,()=>{
   c.rotate(a)
   if(p.bow){
    rect(-10,-3,38,6,'#c47c38',2);line(17,-17,-4,0,cream,1);line(17,17,-4,0,cream,1)
    line(17,-17,23,0,'#573426',4);line(17,17,23,0,'#573426',4);line(0,0,30,0,cream,2)
   }else{
    c.scale(sw?1+blend*(1.32*Math.hypot(ax,ay*Y)-1):1,1)
    poly('#496077',5,-6,32,-5,41,0,32,5,5,6)
    poly('#f8ffff',5,-4,31,-4,40,0,6,1);poly('#a8d8dc',6,1,40,0,31,4,6,4)
    rect(4,-10,4,20,'#ffc453',2);oval(-6,0,3,3,gold)
   }
  })
 }
 for(let side of [-1,1]){
  let swing=wave*side*w,lift=Math.max(0,Math.cos(phase)*side)*w
  let x=side*6+dx*swing*11,y=dy*swing*7-lift*7
  let knee=x*.55+side*3+lift*dx*6
  line(lean*.55+side*6,-15+rise,knee,-10-lift*3,'#313044',9)
  line(knee,-10-lift*3,x,y-3,'#252335',8)
  rect(x-6+dx*2,y-6,12,8,'#32252b',3);rect(x-5+dx*2,y-6,10,3,'#976139',1)
 }
 at(lean,rise,1,()=>{
  if(!front)weapon()
  let tail=-p.face*(26+7*w),flutter=4*w*Math.cos(phase)+2*Math.sin(clock*4)
  poly('#a43b26',0,-34,tail,-28+flutter,tail+p.face*6,-24+flutter,tail-p.face*6,-17+flutter,0,-21)
  arm(-p.face*10,-28,-p.face*15+dx*wave*w*9,-16+dy*wave*w*6)
  rect(-13,-33,26,21,'#34445a',6);rect(-13,-20,26,5,'#996038');rect(dx*5-4,-20,8,6,gold,1)
  at(dx*2,-1,1,()=>{
   c.rotate(dx*w*.08+wave*w*.045)
   poly('#87391f',-20,-34,-17,-53,0,-64,15,-56,21,-38,12,-28,-12,-28)
   poly('#ef862e',-20,-38,-17,-53,0,-64,15,-56,20,-39,7,-32,-12,-31)
   poly('#ffc257',-17,-49,0,-64,15,-56,3,-56,-6,-47)
   if(!back){
    rect(dx*5-13,-50+dy*3,26,17,'#202b35',8)
    for(let i of [-1,1])rect(dx*7+i*6-2,-45+dy*3,4,7,'#fff39c',2)
   }else poly('#c55b22',-17,-38,0,-43,17,-38,10,-31,-10,-31)
   rect(-15,-34,31,7,'#ea5825',3)
  })
  if(front)weapon()
 })
}
