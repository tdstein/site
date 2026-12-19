"use strict";
const {radius,poles,weaveOffset,cones,equipment,route} = parkLayout;
const bestKey = "corgiPark.bestSplits.v1";
function loadBest() {
    try {
        return JSON.parse(localStorage.getItem(bestKey));
    } catch {
        return null;
    }
}
const run = createRun(parkLayout,loadBest());
const canvas = document.querySelector("canvas");
const ctx = canvas.getContext("2d");
const style = getComputedStyle(document.documentElement);
const [blue, lime, white] = ["--blue","--lime","--paper"].map(key => style.getPropertyValue(key).trim());
const runner = createRunner();
const $ = id => document.getElementById(id);
let width,height,horizon,focal,eye;
function resize() {
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    const ratio = Math.min(2,devicePixelRatio);
    canvas.width = width*ratio;
    canvas.height = height*ratio;
    ctx.setTransform(ratio,0,0,ratio,0,0);
    ctx.lineCap = ctx.lineJoin = "round";
    horizon = height*.30;
    focal = Math.min(height*.83,width*.96);
    eye = height*.5*6/focal;
}
resize();
window.addEventListener("resize",resize);

let expanded = false;
function toggleMap() {
    expanded = !expanded;
    run.steer("left",false);
    run.steer("right",false);
    $("mapHint").hidden = $("credit").hidden = !expanded;
    $("courseInfo").hidden = expanded;
    $("pace").hidden = $("guide").hidden = expanded;
}
function formatTime(time) {
    const minutes = Math.floor(time/6000);
    const seconds = String(Math.floor(time/100)%60).padStart(2,"0");
    return minutes+":"+seconds+"."+String(time%100).padStart(2,"0");
}
function comparison(delta) {
    if (delta===null) return "";
    if (!delta) return "Even with best";
    return (Math.abs(delta)/100).toFixed(2)+"s "+(delta<0 ? "ahead" : "behind");
}
let displayed;
$("total").textContent = route.length;
function hud(view) {
    const {state,cleared,target,message,speed} = view;
    const {time,splits,splitDelta,bestTime,newBest} = view;
    const before = displayed;
    displayed = view;
    if (before?.time!==time) $("time").textContent = formatTime(time);
    if (before?.bestTime!==bestTime) {
        $("bestTime").textContent = bestTime===null ? "—" : formatTime(bestTime);
        if (newBest) {
            try {
                localStorage.setItem(bestKey,JSON.stringify(splits));
            } catch {
                $("bestLabel").textContent = "Session best";
            }
        }
    }
    if (before?.cleared!==cleared) {
        $("target").textContent = target ? (cleared+1)+" · "+target.station.type : "";
        $("cleared").textContent = cleared;
        $("split").hidden = !cleared;
        $("splitTime").textContent = cleared ? "Split "+cleared+" · "+formatTime(splits.at(-1)) : "";
        $("delta").textContent = comparison(splitDelta);
        $("delta").classList.toggle("ahead",splitDelta<0);
    }
    if (before?.speed!==speed) $("speed").textContent = speed.toFixed(1);
    if (before?.message!==message) {
        $("message").textContent = state==="done" && newBest ? "New best! "+formatTime(time) : message;
    }
    if (before?.state!==state) $("spaceLabel").textContent = {
        ready:"Start / jump", running:"Jump", paused:"Resume", done:"Run again"
    }[state];
}
window.addEventListener("blur",run.pause);
document.addEventListener("visibilitychange",()=>{ if(document.hidden) run.pause(); });
window.addEventListener("keydown",e=>{
    if (e.metaKey || e.altKey || e.ctrlKey) return;
    if (["Space","ArrowLeft","ArrowRight","ArrowUp","ArrowDown"].includes(e.code)) e.preventDefault();
    if (!expanded && e.code==="ArrowUp") return run.changeSpeed(1);
    if (!expanded && e.code==="ArrowDown") return run.changeSpeed(-1);
    if (e.repeat) return;
    if (e.code==="KeyM" || (expanded && e.code==="Escape")) return toggleMap();
    if (expanded) return;
    if (e.code==="Space") run.action();
    if (e.code==="KeyR") run.reset();
    if (e.code==="Escape") run.pause();
    if (e.code==="ArrowLeft") run.steer("left",true);
    if (e.code==="ArrowRight") run.steer("right",true);
});
window.addEventListener("keyup",e=>{
    if (e.code==="ArrowLeft") run.steer("left",false);
    if (e.code==="ArrowRight") run.steer("right",false);
});
hud(run.view());

function path(points,color,weight=1,fill) {
    ctx.beginPath();
    for (const [a,b] of points) ctx.lineTo(a,b);
    paint(color,weight,fill);
}
function paint(color,weight,fill) {
    if (fill) {
        ctx.fillStyle = fill;
        ctx.fill();
    }
    if (color) {
        ctx.strokeStyle = color;
        ctx.lineWidth = weight;
        ctx.stroke();
    }
}
function oval(a,b,rx,ry,color,weight=1,fill) {
    ctx.beginPath();
    ctx.ellipse(a,b,rx,ry,0,0,2*Math.PI);
    paint(color,weight,fill);
}
function tree(a,z,h) {
    const s = scaleAt(a,z);
    const [u,v] = point(a,0,z);
    const r = h*s*.29;
    if (u<-r || u>width+r) return;
    const w = clamp(s*.026,.7,2);
    path([[u,v],[u,v-h*s*.4]],lime,w*2);
    const y = v-h*s*.64;
    const ry = h*s*.38;
    oval(u,y,r,ry,lime,w,blue);
    for (let i=1;i<4;i++) oval(u,y,r*i/4,ry,lime,w);
    for (let i=-3;i<=3;i++) {
        const rx = r*Math.sqrt(1-(i/4)**2);
        oval(u,y+i*ry/4,rx,rx*.13,lime,w);
    }
}

// Project world points into the rotating chase camera. Clip lines crossing
// the near plane so equipment can safely pass behind the camera.
const weave = equipment.find(o=>o.type==="Weave");
const chute = equipment.find(o=>o.type==="Chute");
let sin,cos,cameraX,cameraY,cameraZ,offset=0;
function depth(a,c) { return 6+(a-cameraX)*sin+(c-cameraZ)*cos; }
function scaleAt(a,c) { return focal/Math.max(1,depth(a,c)); }
function point(a,b,c) {
    const s = scaleAt(a,c);
    return [width/2+((a-cameraX)*cos-(c-cameraZ)*sin+offset)*s,horizon+(cameraY-b)*s];
}
function line(a,b,color,weight=.035) {
    let near = depth(a[0],a[2]), far = depth(b[0],b[2]);
    if (far<near) {
        [a,b] = [b,a];
        [near,far] = [far,near];
    }
    if (far<1) return;
    if (near<1) {
        a = a.map((v,i)=>v+(b[i]-v)*(1-near)/(far-near));
        near = 1;
    }
    path([point(...a),point(...b)],color,clamp(weight*focal*2/(near+far),.75,18));
}
function bead(p,r,color) {
    if (depth(p[0],p[2])<1) return;
    const size = r*scaleAt(p[0],p[2]);
    oval(...point(...p),size,size,null,0,color);
}
function landscape(camera) {
    for (let row=0; row<=9; row++) {
        const points = [];
        for (let i=-1;i<=81;i++) {
            const t = i/80;
            const u = camera+Math.atan((t-.5)*width/focal)+row*.006;
            const peak = .075+.034*Math.sin(u*8+.5)+.016*Math.sin(u*19-2);
            points.push([t*width,horizon-height*peak*(1-row/9)**1.7]);
        }
        path(points,"#ffffff45");
        if (!row) for(let i=0;i<points.length;i+=2) {
            const [a,b] = points[i];
            path([[a,b],[a+(a-width/2)*.12,horizon]],"#ffffff35");
        }
    }
    path([[0,horizon],[width,horizon]],"#ffffff80");
    for (let a=-50;a<=50;a+=2.5) {
        const b = radius;
        line([a,0,-b],[a,0,b],"#ffffff32",.012);
        line([-b,0,a],[b,0,a],"#ffffff32",.012);
    }
}
function boundary(i,y=0,r=radius) {
    const a = (i%25)*4-50;
    return [[a,y,r],[r,y,-a],[-a,y,-r],[-r,y,a]][Math.floor(i/25)%4];
}
function perimeter(i) {
    line(boundary(i),boundary(i,1.12),white,.068);
    for (const y of [.32,.94]) line(boundary(i,y),boundary(i+1,y),white,.043);
    if (i%5===0) {
        line(boundary(i,1),boundary(i,1.93),lime,.045);
        path([point(...boundary(i,1.93)),point(...boundary(i+.24,1.7)),point(...boundary(i,1.47))],null,0,lime);
    }
}
function ramp(o,color,view) {
    const n = o.type==="Table" ? 4 : o.type==="Dog walk" ? 44 : 20;
    const w = o.width;
    const edge = (u,v)=>o.world(u,o.height(v,view.seesawTilt),v);
    const slices = [];
    for (let i=0;i<n;i++) {
        const a = (i*2/n-1)*o.half;
        const b = ((i+1)*2/n-1)*o.half;
        const [px,,pz] = edge(0,(a+b)/2);
        slices.push({i,a,b,d:depth(px,pz),contact:i<3 || i>=n-3});
    }
    for (const {i,a,b,d,contact} of slices.sort((a,b)=>b.d-a.d)) {
        if (d<4.65) continue;
        const corners = [edge(-w,a),edge(w,a),edge(w,b),edge(-w,b)];
        path(corners.map(p=>point(...p)),null,0,contact ? "#5261ef" : blue);
        for (const side of [-w,w]) line(edge(side,a),edge(side,b),color,.085);
        // Draw the near slat last so the next panel cannot cover its stroke.
        const near = Math.cos(o.angle-view.camera.angle)>0 ? a : b;
        line(edge(-w,near),edge(w,near),contact ? white : color,.058);
        const leg = o.type==="Table" ? i===0 || i===n-1 :
            o.type==="Dog walk" ? Math.abs(Math.abs(a)-5.6)<.2 : a===0;
        if (leg) {
            for (const side of [-w,w]) {
                const support = o.type==="Table" && i===n-1 ? b : a;
                line(edge(side,support),o.world(side,0,support),color);
                if (o.type!=="Table") line(edge(side,a),o.world(side,0,a-Math.sign(a||1)*2),color);
            }
        }
    }
}
function ring(o,v,y,rx,ry,arc,color,weight) {
    const pts = [];
    const count = arc ? 26 : 44;
    for (let i=0;i<=count;i++) {
        const t = i/count*Math.PI*(arc ? 1 : 2);
        const p = o.world(rx*Math.cos(t),y+ry*Math.sin(t),v);
        if (depth(p[0],p[2])<1) return;
        pts.push(point(...p));
    }
    const [px,,pz] = o.world(0,0,v);
    path(pts,color,Math.max(.85,scaleAt(px,pz)*weight));
}
function drawChute(view,foreground=false) {
    const {ribs,dog:{x,z,jumping}} = view;
    const color = view.completedStations.has(chute) ? white : lime;
    const [u,v] = chute.local(x,z);
    const inside = Math.abs(u)<chute.width && v>=-chute.half && v<=chute.half+1.5 && !jumping;
    if (foreground && !inside) return;
    const fabricPoint = (rib,angle)=>chute.world(rib.width*Math.cos(angle),rib.height*Math.sin(angle),rib.v);
    const opacity = ctx.globalAlpha;
    for (let i=0;i<ribs.length;i++) {
        const rib = ribs[i];
        const [a,,b] = chute.world(0,0,rib.v);
        const d = depth(a,b);
        if (d<4 || (inside && d<6)!==foreground) continue;
        ctx.globalAlpha = opacity*clamp((d-4)/1.2,0,1)*(foreground ? .64 : 1);
        ring(chute,rib.v,0,rib.width,rib.height,true,color,i===0 || i===ribs.length-1 ? .105 : .035);
        if (i>0) {
            for (const angle of [0,Math.PI/3,2*Math.PI/3,Math.PI]) {
                line(fabricPoint(ribs[i-1],angle),fabricPoint(rib,angle),color,.026);
            }
        }
    }
    ctx.globalAlpha = opacity;
}
function obstacle(o,view) {
    const p = o.world;
    const color = view.completedStations.has(o) ? white : lime;
    const target = view.target?.station===o ? view.target : null;
    const w = o.width;
    const [u,v] = o.local(view.dog.x,view.dog.z);
    if (o===chute) {
        drawChute(view);
    } else if (o.type==="Tunnel") {
        for (let i=-13;i<=13;i++) {
            const t = i*o.half/13;
            const [a,,b] = p(0,0,t);
            if (depth(a,b)<4.7) continue;
            ring(o,t,0,w,2.1,true,color,Math.abs(i)===13 ? .105 : .035);
            if (i>-13) for (const side of [-w,w])
                line(p(side,0,t-o.half/13),p(side,0,t),color,.055);
        }

    } else if (o.type==="Weave") {
        if (target && Math.abs(u)<5 && Math.abs(v)<16) {
            const side = target.entered ? target.nextSide : Math.sign(u) || 1;
            for (let j=target.passed;j<poles.length;j++) {
                const a = side*weaveOffset*(j%2===target.passed%2 ? 1 : -1);
                const b = poles[j];
                const ink = j===target.passed ? white : "#ffffff77";
                for (const dx of [-.35,.35])
                    line(p(a+dx,.04,b-.4),p(a,.04,b),ink,.095);
            }
        }
        for (let i=0;i<poles.length;i++) {
            const t = poles[i];
            const opacity = ctx.globalAlpha;
            if (target?.entered && i<target.passed) ctx.globalAlpha *= clamp(1-(v-t)*1.6,0,1);
            line(p(-.5,0,t),p(.5,0,t),color,.07);
            line(p(0,0,t),p(0,2,t),color,.115);
            for (let j=1;j<=3;j++) line(p(0,j*.5,t),p(0,j*.5+.21,t),blue,.12);
            bead(p(0,2,t),.15,target?.entered && i===target.passed ? white : color);
            ctx.globalAlpha = opacity;
        }
    } else if (o.half) {
        ramp(o,color,view);
    } else {
        for (const side of [-w,w]) {
            const h = o.type==="Tire" ? 2 : 1.9;
            if (o.type==="Jump" && o!==equipment[10]) {
                const outside=side+Math.sign(side)*.86;
                line(p(outside,0,0),p(outside,1.23,0),color,.075);
                line(p(outside,1.23,0),p(side,h,0),color,.075);
                for (const y of [.32,.68,1.04]) line(p(side,y,0),p(outside,y,0),color,.044);
            }
            line(p(side,0,-.45),p(side,0,.45),color,.12);
            line(p(side,0,0),p(side,h,0),color,.11);
            bead(p(side,h,0),.135,color);
        }
        if (o.type==="Tire") {
            for (let i=0;i<4;i++) ring(o,0,2,1.35+i*.082,1.35+i*.082,false,color,.04);
        } else {
            line(p(-w,.74,0),p(w,.74,0),color,.19);
            for (let i=-3;i<=3;i++) line(p(i*.56-.065,.74,0),p(i*.56+.065,.74,0),blue,.19);
        }
    }
    if (target && o.type!=="Weave" && !target.entered && Math.abs(v)<o.half+16) {
        const side = -target.direction;
        for (let i=1;i<=2;i++) {
            const t = side*(o.half+i*1.1);
            for (const a of [-.48,.48]) line(p(a,.03,t+.5*side),p(0,.03,t),color,.075);
        }
    }
}

function draw(time,view) {
    if (expanded) return map(view);
    const {angle:camera,weave:weaveView} = view.camera;
    const {x,z,ground,floorHeight,lift,jumping,distance,heading,turnRate,slope,stopProgress} = view.dog;
    cameraX = x;
    cameraZ = z;
    sin = Math.sin(camera);
    cos = Math.cos(camera);
    // Frame the row instead of swinging the camera between alternate poles.
    offset = clamp(weave.local(x,z)[0],-1.2,1.2)*weaveView;
    horizon = height*(.30-.10*weaveView);
    cameraY = eye+floorHeight*.8+height*.10*6/focal*weaveView;
    ctx.fillStyle = blue;
    ctx.fillRect(0,0,width,height);
    landscape(camera);
    const scenery = [];
    for (let i=0;i<100;i++) {
        const [a,,b]=boundary(i);
        scenery.push([depth(a,b),()=>perimeter(i)]);
        if (i%3===0) {
            const [tx,,tz]=boundary(i,0,54);
            scenery.push([depth(tx,tz),()=>tree(tx,tz,4.5+Math.cos(i))]);
        }
    }
    for (const o of equipment) {
        const d = depth(o.x,o.z);
        const extent = o.tangent ? o.half : Math.abs(Math.cos(o.angle-camera))*o.half;
        if (d+extent>4) scenery.push([d,()=>obstacle(o,view),extent]);
    }
    for (const [d,render,extent=0] of scenery.sort((a,b)=>b[0]-a[0])) {
        if (d+extent<=4) continue;
        ctx.globalAlpha = clamp((d+extent-4)/2,0,1)*clamp((76-d)/45,.2,1);
        render();
    }
    ctx.globalAlpha = 1;
    markers(view);
    const [u,v] = point(x,ground,z);
    // Crouch under the sleeve. Cap the projected sprite in world units so
    // portrait screens don't enlarge the ears through the roof.
    const [across,along] = chute.local(x,z);
    const crouch = jumping ? 0 : clamp((chute.half+2.4-Math.abs(along))/2.4,0,1)*
        clamp((chute.width+.9-Math.abs(across))/.9,0,1);
    const baseSize = Math.min(height*.335,width*.59);
    const normalSize = baseSize-weaveView*Math.max(0,baseSize-2.1*scaleAt(x,z));
    const size = normalSize-crouch*Math.max(0,normalSize-3.12*scaleAt(x,z));
    const waiting = view.state==="ready" || view.state==="done" || view.holding;
    oval(u,v,size*(waiting ? .29 : .22),size*.047,null,0,"#10112588");
    const stride = waiting ? 0 : distance*22;
    const facing = -Math.PI/2 + wrap(heading-camera) + 1.96*clamp(1-distance/2,0,1);
    const t = stopProgress;
    const turn = facing+(1.26-facing)*t*t*(3-2*t);
    const dog = runner(stride,Math.min(1.52,lift)*3+6*crouch,turn,turnRate*.055,waiting ? time*.005 : null,slope);
    ctx.drawImage(dog,u-size/2,v-size*(waiting ? .78 : .825)-lift*scaleAt(x,z),size,size);
    drawChute(view,true);
    map(view);
}
let previous = performance.now();
function frame(time) {
    if (!expanded) run.advance((time-previous)/1000);
    previous = time;
    const view = run.view();
    hud(view);
    draw(time,view);
    requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

function mapBounds() {
    const top = height<=500 ? 44 : clamp(height*.1,60,94);
    if (expanded) {
        const r = Math.min((height-top-56)/2,width*.455);
        return [width/2,(height+top-24)/2,r];
    }
    const r = Math.min(height*.126,width*.122,124);
    return [width*.95-r,top+r+12,r];
}
function badge(i,a,b,r,ink=lime) {
    oval(a,b,r,r,blue,1.3,ink);
    ctx.fillStyle=blue;
    ctx.textAlign="center";
    ctx.textBaseline="middle";
    ctx.font="bold "+r*1.17+"px Arial";
    ctx.fillText(i+1,a,b+r*.055);
}
function map(view) {
    const {cleared,target,dog:{x,z,heading}} = view;
    const [u,v,r] = mapBounds();
    if (expanded) {
        ctx.fillStyle=blue;
        ctx.fillRect(0,0,width,height);
    }
    const s=r/radius;
    const pos=([a,,b])=>[u+a*s,v-b*s];
    const rect=[[u-r,v-r],[u+r,v-r],[u+r,v+r],[u-r,v+r],[u-r,v-r]];
    path(rect,"#ffffffaa",1.2,blue);
    if (expanded) for (let i=-40;i<=40;i+=10) {
        path([[u+i*s,v-r],[u+i*s,v+r]],"#ffffff30");
        path([[u-r,v+i*s],[u+r,v+i*s]],"#ffffff30");
    }
    const ink=expanded?2:1.4;
    for (const o of equipment) {
        const p=(a,b)=>pos(o.world(a,0,b));
        const color = o===target?.station ? lime : view.completedStations.has(o) ? "#ffffff66" : white;
        const w=o.width,h=o.half;
        if (o.type==="Weave") {
            for (const t of poles) oval(...p(0,t),ink,ink,null,0,color);
        } else if (o.type==="Tire") {
            const size=Math.max(2,w*s);
            oval(...p(0,0),size,size,color,ink);
        } else if (!h) {
            path([p(-w,0),p(w,0)],color,ink+1);
            if (expanded && o!==equipment[10]) for (const a of [-w,w])
                path([p(a,-1),p(a,1)],color,ink);
        } else {
            const n=o.tangent?22:1;
            const edge=a=>Array.from({length:n+1},(_,i)=>p(a,h*(2*i/n-1)));
            path([...edge(-w),...edge(w).reverse(),p(-w,-h)],color,ink,color.slice(0,7)+"26");
            if (expanded) {
                const count=o.tangent?22:o.type==="Chute"?12:o.type==="A-frame"?2:3;
                for(let i=1;i<count;i++) {
                    const t=h*(2*i/count-1);
                    path([p(-w,t),p(w,t)],color,1);
                }
            }
        }
    }
    if (expanded) {
        for (const [i,cone] of cones.entries()) {
            badge(i,...pos(cone),Math.max(7,s*1.95),i===cleared?lime:white);
        }
    } else if (target) {
        const [a,b]=pos(cones[cleared]);
        oval(a,b,4,4,blue,1,lime);
    }
    if (expanded && target) {
        const {station:o,direction} = target;
        const entry=(a,b)=>pos(o.world(a,0,-(o.half+b)*direction));
        path([entry(0,6),entry(0,1)],lime,2.2);
        path([entry(-1.35,3),entry(0,1),entry(1.35,3)],lime,2.2);
    }
    const arrow=(angle,d)=>[u+x*s+d*Math.sin(angle),v-z*s-d*Math.cos(angle)];
    const size=clamp(r*.135,6,12);
    path([arrow(heading,size),arrow(heading+2.48,size),arrow(heading+Math.PI,size*.4),
        arrow(heading-2.48,size),arrow(heading,size)],blue,1.2,white);
}
function markers(view) {
    const {cleared,target,dog:{x,z}} = view;
    if (!target) return;
    const {station:o,direction,entered} = target;
    const [u,v]=o.local(x,z);
    const past = !entered && (v*direction> -o.half+.3 || Math.abs(u)>o.width+3);
    const [a,,b]=o.world(0,0,direction*(entered ? o.half : -o.half-(past ? 4 : 0)));
    const bearing=wrap(Math.atan2(a-x,b-z)-view.camera.angle);
    const limit=Math.atan(width*.44/focal);
    if (Math.abs(bearing)>limit && Math.hypot(a-x,b-z)>2.7 && !view.holding) {
        const dir=Math.sign(bearing);
        const u=width*(dir>0 ? .95 : .05), v=height*.47;
        path([[u-dir*10,v-11],[u,v],[u-dir*10,v+11]],lime,4);
    }
    for (let i=Math.min(cleared+2,route.length-1);i>=cleared;i--) {
        const [cx,,cz]=cones[i];
        const d=depth(cx,cz);
        if (d<4 || d>48) continue;
        const active=i===cleared;
        const [sx,sy]=point(cx,2.85,cz);
        const color=active?lime:white;
        line([cx,0,cz],[cx,2.85,cz],color,.045);
        const size=clamp(focal*.49/d,active?12:8,active?23:15);
        badge(i,sx,sy,size,color);
    }
}
