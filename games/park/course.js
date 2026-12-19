"use strict";
const clamp = (x,a,b) => Math.min(b,Math.max(a,x));
const wrap = angle => Math.atan2(Math.sin(angle),Math.cos(angle));

// Each run owns its controls, clock and progress. Call action to start,
// jump, resume or replay. Pass both presses and releases to steer, even if
// they fall between frames. view() snapshots share only station geometry.
function createRun(layout,savedSplits) {
    const {radius,poles,weaveOffset,equipment,route,start} = layout;
    const chute = equipment.find(o=>o.type==="Chute");
    const chuteHeight = 2.1, chuteDrop = 1.84;
    const jumpDuration = .94, stopDuration = .36;
    const speeds = [2.4,3.6,4.8,6,7.2,8.4,9.6,10.8,12,13.2,14.4]; // feet per second
    const defaultSpeed = 4.8, weaveSpeed = 2.12, lateTurnSpeed = 1.55;
    // Only the automatic slowdown scales time. Faster runs through the poles
    // should earn shorter splits at every approach speed.
    const weaveTimeScale = weaveSpeed/defaultSpeed;
    const maxJumpSpeed = 9.6;

    const held = new Set();
    const onDeck = new Set();
    const completedStations = new Set();
    // Keep one complete run as the reference. Compare at display precision
    // so identical hundredths always count as a tie.
    const splits = [];
    let best = Array.isArray(savedSplits) && savedSplits.length===route.length &&
        savedSplits.every((time,i)=>Number.isSafeInteger(time) && time>(savedSplits[i-1]??0))
        ? savedSplits.slice() : [];
    let elapsed,splitDelta,newBest;
    let state,cleared,cue,feedback,notice;
    let entered,passed,nextSide,lane,weavePace,seesawTilt,tableTime;
    let x,z,heading,turnRate,speedIndex,runSpeed,distance,camera,weaveView;
    let ground,floorHeight,fallSpeed,slope,jumpTime,stopTime;

    // Each cross-section is pinned to the ground along its sides. The first
    // sections form a rigid entrance, followed by a flexible fabric sleeve.
    const ribs = Array.from({length:27},(_,i)=>{
        const v = (i-13)*chute.half/13;
        const rest = chuteHeight-chuteDrop*clamp((i-6)/10,0,1);
        return {v,rest,height:rest,speed:0};
    });

    function updateChute(dt) {
        const [u,v] = chute.local(x,z);
        const under = Math.abs(u)<chute.width && !jumpTime;
        // Springs couple adjacent ribs. Compute forces before moving any rib
        // so the response is independent of which end the dog approaches.
        for (let i=7;i<ribs.length;i++) {
            const rib = ribs[i];
            const next = ribs[i+1] || rib;
            const prev = ribs[i-1];
            const tension = (prev.height-prev.rest)+(next.height-next.rest)-2*(rib.height-rib.rest);
            rib.speed += dt*(94*(rib.rest-rib.height)+120*tension-17*rib.speed);
        }
        for (const rib of ribs) {
            // The body supports the sleeve; the ears lift it just ahead of centre.
            const offset = rib.v-v;
            const body = clamp((2.55-Math.abs(offset-.36))/1.2,0,1);
            const clearance = under ? body*(1.82+.26*clamp(1-Math.abs(offset-.65),0,1)) : 0;
            const min = Math.max(clearance,rib.rest);
            const height = rib.height+rib.speed*dt;
            rib.height = clamp(height,min,chuteHeight);
            if (height!==rib.height) rib.speed = 0;
        }
    }

    function leaveStation() {
        entered = false;
        passed = nextSide = lane = 0;
    }

    function reset() {
        for (const rib of ribs) {
            rib.height = rib.rest;
            rib.speed = 0;
        }
        distance = turnRate = jumpTime = ground = cleared = notice = 0;
        floorHeight = fallSpeed = slope = tableTime = 0;
        stopTime = 0;
        elapsed = 0;
        splits.length = 0;
        splitDelta = null;
        newBest = false;
        speedIndex = speeds.indexOf(defaultSpeed);
        runSpeed = speeds[speedIndex];
        weavePace = 1;
        weaveView = 0;
        heading = camera = start.heading;
        x = start.x;
        z = start.z;
        held.clear();
        onDeck.clear();
        completedStations.clear();
        leaveStation();
        seesawTilt = 1;
        cue = feedback = "";
        state = "ready";
    }

    function enclosed(o) {
        return entered && (o.type==="Chute" || o.type==="Tunnel");
    }

    function action() {
        if (state!=="running") {
            if (state==="done") reset();
            state = "running";
            return;
        }
        const visit = route[cleared];
        if (visit && !tableTime && !enclosed(visit.station) && !jumpTime && floorHeight===ground)
            jumpTime = jumpDuration;
    }

    function steer(side,on) {
        if (!on) {
            held.delete(side);
            return;
        }
        held.add(side);
        // A complete key tap can occur between animation frames.
        if (state==="running" && entered && route[cleared].station.type==="Weave")
            lane = side==="right" ? 1 : -1;
    }

    // Switch the controls, display and clock together as the dog slows for
    // the first pole. Steering still switches only after crossing it.
    function inWeaveZone() {
        const o = route[cleared]?.station;
        if (state==="ready" || o?.type!=="Weave") return false;
        if (entered) return true;
        const [u,v] = o.local(x,z);
        return Math.abs(u)<3 && v>=poles[0]-3 && v<poles[0] && Math.cos(heading-o.angle)>.35;
    }

    function changeSpeed(steps) {
        if (state==="paused" || cleared===route.length) return;
        if (inWeaveZone()) {
            weavePace = clamp(weavePace+steps*.25,.5,2);
            return;
        }
        speedIndex = clamp(speedIndex+steps,0,speeds.length-1);
        if (state==="ready") runSpeed = speeds[speedIndex];
    }

    function pause() {
        held.clear();
        if (state==="running") state = "paused";
    }

    function elevation() {
        const t = jumpTime/jumpDuration;
        return 1.52*4*t*(1-t);
    }

    function clearStation() {
        const {station} = route[cleared];
        const time = Math.round(elapsed*100);
        splits.push(time);
        splitDelta = best.length ? time-best[cleared] : null;
        leaveStation();
        cleared++;
        if (cleared===route.length && (splitDelta===null || splitDelta<0)) {
            best = splits.slice();
            newBest = true;
        }
        feedback = cleared+" · "+station.type+" cleared!";
        if (!route.slice(cleared).some(visit=>visit.station===station)) completedStations.add(station);
        notice = .85;
    }

    // Above a normal run, advance the arc and braking by distance so even
    // a late jump at top speed lands and stops inside the far fence.
    function finishRun(dt) {
        const speed = Math.min(runSpeed,maxJumpSpeed);
        const elapsed = dt*(runSpeed/speed);
        const flight = Math.min(elapsed,jumpTime);
        jumpTime -= flight;
        const before = stopTime;
        stopTime = Math.min(stopDuration,stopTime+(elapsed-flight));
        const brakingSpeed = speed*(1-(before+stopTime)/(2*stopDuration));
        const step = flight*speed+(stopTime-before)*brakingSpeed;
        x += Math.sin(heading)*step;
        z += Math.cos(heading)*step;
        distance += step;
        camera += wrap(heading-camera)*(1-Math.exp(-8*dt));
        turnRate *= Math.exp(-12*dt);
        if (stopTime===stopDuration) state = "done";
    }

    function passPoles(u,v,previous) {
        for (let i=0;i<poles.length;i++) {
            const p = poles[i];
            if (previous>=p || v<p) continue;
            if (i===0) {
                entered = true;
                passed = 0;
                nextSide = lane = Math.sign(u);
            }
            if (!entered) continue;
            if (passed!==i || Math.abs(u)<(i===0 ? .1 : .35) ||
                Math.sign(u)!==nextSide || jumpTime) {
                leaveStation();
                feedback = "Missed · circle back";
                notice = 1.6;
                continue;
            }
            nextSide *= -1;
            if (++passed===poles.length) clearStation();
        }
    }

    function checkStation(o,px,pz) {
        const [u,v] = o.local(x,z);
        const [,previous] = o.local(px,pz);
        const side = Math.abs(u);
        const end = Math.abs(v)-o.half;
        const visit = route[cleared];
        if (end>6 || side>o.width) {
            onDeck.delete(o);
            if (visit?.station===o) leaveStation();
            return "";
        }
        if (o.type==="Seesaw") seesawTilt=clamp(-v/2,-1,1);
        if (o.height(0)>0) {
            if (end>0) onDeck.delete(o);
            else if (previous< -o.half) onDeck.add(o);
            if (onDeck.has(o)) ground = o.height(v,seesawTilt);
        }
        if (o!==visit?.station) return "";
        if (!o.half) {
            const dir = visit.direction;
            if (previous*dir<0 && v*dir>=0) {
                if (side<o.width-.14 && elevation()>.67) clearStation();
                else {
                    notice=1.1;
                    feedback="Missed · circle back";
                }
            } else if (previous*dir>0 && v*dir<=0) {
                notice=1.1;
                feedback="Other direction";
            }
            // Cue the jump by time to the bar, including angled approaches.
            const closingSpeed = Math.min(runSpeed,maxJumpSpeed)*Math.cos(heading-o.angle)*dir;
            return v*dir<0 && Math.abs(v)<closingSpeed*.75 && !jumpTime ? "Jump!" : "";
        }
        if (o.type==="Table") {
            if (side<1.85 && Math.abs(v)<1.85 && !jumpTime) {
                tableTime = 5;
                ground = o.height(v);
            }
            return "Pause table";
        }
        if (o.type==="Weave") {
            passPoles(u,v,previous);
            if (end>0) leaveStation();
            if (passed) return (nextSide<0 ? "← Left" : "Right →")+" · "+passed+" / "+poles.length;
            return v<poles[0] ? "Alternate sides" : "";
        }
        if (v>=-o.half && previous< -o.half) entered = true;
        if (jumpTime || v< -o.half) entered = false;
        if (v>o.half && entered) clearStation();
        return "";
    }

    function simulate(dt) {
        if (cleared===route.length) return finishRun(dt);
        const slowMotion = inWeaveZone();
        elapsed += slowMotion ? dt*weaveTimeScale : dt;
        if (tableTime>0) {
            tableTime = Math.max(0,tableTime-dt);
            if (!tableTime) clearStation();
            return;
        }
        const px = x, pz = z;
        const o = route[cleared].station;
        const [u,v] = o.local(x,z);
        const weaving = slowMotion && entered;
        if (!slowMotion) weavePace = 1;
        const input = Number(held.has("right"))-Number(held.has("left"));
        if (weaving) {
            // A tap selects a side until the next pole. Aim a short distance
            // ahead, bounding the turning rate even when switching sides.
            if (input) lane = input;
            const target = weaveOffset*lane;
            const turn = clamp(Math.atan2(target-u,.34),-1,1);
            const error = wrap(o.angle+turn-heading);
            heading += clamp(error,-5.6*dt,5.6*dt);
            turnRate = 0;
        } else if (enclosed(o)) {
            heading = (o.tangent ? o.tangent(v+.18) : o.angle)-clamp(u*.8,-.65,.65);
            turnRate = 0;
        } else {
            turnRate += (input*2.32-turnRate)*(1-Math.exp(-20*dt));
            heading += turnRate*dt;
            if (!input && onDeck.has(o) && o.type!=="Table") {
                const error = wrap(o.angle-heading);
                if (Math.abs(error)<.95) heading += (error-u*.23)*(1-Math.exp(-7*dt));
            }
        }
        // Give a late turn room to finish without stopping forward travel.
        const turningLate = weaving && poles[passed]-v<1.25 && u*nextSide<0;
        const speed = slowMotion ? (turningLate ? lateTurnSpeed : weaveSpeed)*weavePace : speeds[speedIndex];
        runSpeed += (speed-runSpeed)*(1-Math.exp(-(weaving ? 24 : 10)*dt));
        const step = dt*runSpeed;
        x += Math.sin(heading)*step;
        z += Math.cos(heading)*step;
        distance += step;
        // Turn back into the ring if the dog reaches the fence.
        if (Math.max(Math.abs(x),Math.abs(z))>radius-2) {
            const normal = Math.abs(x)>Math.abs(z) ? Math.sign(x)*Math.PI/2 : z>0 ? 0 : Math.PI;
            const angle = wrap(heading-normal);
            if (Math.abs(angle)<2.3) heading += (input || Math.sign(angle) || 1)*dt*2;
            x=clamp(x,1-radius,radius-1);
            z=clamp(z,1-radius,radius-1);
        }
        updateChute(dt);
        weaveView += (Number(weaving)-weaveView)*(1-Math.exp(-7*dt));
        const look = weaving ? o.angle : heading;
        camera += wrap(look-camera)*(1-Math.exp(-8*dt));
        jumpTime = Math.max(0,jumpTime-Math.max(dt,step/maxJumpSpeed));
        notice = Math.max(0,notice-dt);
        const previousGround = ground;
        ground = 0;
        cue = "";
        for (const item of equipment) cue = checkStation(item,px,pz) || cue;
        if (previousGround-ground>.06 || floorHeight>previousGround) {
            fallSpeed += 14*dt;
            floorHeight = Math.max(ground,floorHeight-fallSpeed*dt);
        } else {
            floorHeight = ground;
        }
        if (floorHeight===ground) fallSpeed = 0;
        const incline = floorHeight===ground ? Math.atan((ground-previousGround)/step) : 0;
        slope += (incline*.63-slope)*(1-Math.exp(-10*dt));
    }

    // Accept one frame in seconds. Limit catch-up after a stall and keep each
    // physics step small enough for pole crossings and the chute springs.
    function advance(seconds) {
        const ticks = Math.min(.1,seconds)*120;
        for (let i=0;i<ticks && state==="running";i++) {
            simulate(Math.min(1,ticks-i)/120);
        }
    }

    function message() {
        if (state==="paused") return "Paused";
        if (state==="done") return "Course complete!";
        if (tableTime) return "Hold · "+Math.ceil(tableTime);
        return notice ? feedback : cue;
    }

    function view() {
        const visit = route[cleared];
        return {
            state,cleared,message:message(),holding:tableTime>0,
            speed:inWeaveZone() ? weaveSpeed*weavePace : speeds[speedIndex],
            time:Math.round(elapsed*100),splits:splits.slice(),splitDelta,bestTime:best.at(-1)??null,newBest,
            steering:{left:held.has("left"),right:held.has("right")},
            camera:{angle:camera,weave:weaveView},
            target:visit ? {...visit,entered,passed,nextSide} : null,
            completedStations:new Set(completedStations),
            seesawTilt,
            ribs:ribs.map(({v,height})=>({v,height,width:chute.width+.25*(chuteHeight-height)/chuteDrop})),
            dog:{
                x,z,heading,turnRate,distance,ground,floorHeight,slope,
                jumping:jumpTime>0,lift:elevation()+floorHeight-ground,stopProgress:stopTime/stopDuration
            }
        };
    }

    reset();
    return {action,steer,changeSpeed,pause,reset,advance,view};
}

if (typeof module!=="undefined") module.exports = {createRun};
