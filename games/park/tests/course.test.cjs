// Run with node --test tests/*.test.cjs. No browser packages needed.
const test = require("node:test");
const assert = require("node:assert/strict");
const layout = require("../layout.js");
const {createRun} = require("../course.js");

const {route,poles} = layout;
const tick = 1/120;
const wrap = angle=>Math.atan2(Math.sin(angle),Math.cos(angle));

test("The full mapped route can be completed with steering and jumps alone",()=>{
    const run = createRun(layout);
    run.action();
    let heldTicks=0;
    // Follow waypoints in source feet with steering decisions at 30 Hz.
    function runTo(a,b,limit=1,waitFor=0) {
        for(let i=0;i<1800;i++) {
            const {dog,cleared,message,holding} = run.view();
            const {x,z,heading,turnRate} = dog;
            if(waitFor ? cleared>=waitFor : Math.hypot(a-50-x,50-b-z)<limit) return;
            if(i%4===0) {
                const angle=wrap(Math.atan2(a-50-x,50-b-z)-heading-turnRate*.045);
                run.steer("right",angle>.044);
                run.steer("left",angle<-.044);
                if(message==="Jump!") run.action();
            }
            if(holding) heldTicks++;
            run.advance(tick);
        }
        assert.fail("Unreachable waypoint "+[a,b]+" after "+run.view().cleared+" passes");
    }
    function approach(i,v,u=0,limit=1,wait=0) {
        const [a,,b]=route[i-1].station.world(u,0,v);
        runTo(a+50,50-b,limit,wait);
    }
    function cross(i) {
        approach(i,route[i-1].station.half+1,0,.1,i);
    }
    runTo(28.38,11.18,.25);
    runTo(14.25,21.25,.45);
    approach(3,-19);
    cross(3);
    approach(4,-9,0,.45);
    cross(4);
    runTo(41.32,76.42,.45);
    approach(6,-8);
    cross(6);
    runTo(34.05,28.18,.4);
    runTo(51.25,18.85,.4);
    runTo(72.22,27.38,.4);
    approach(10,-6,0,.45);
    cross(10);
    runTo(85.35,74.15,.4);
    approach(12,-13,.42,.4);
    approach(12,poles[0]+.15,.42,.12);
    for(let i=0;i<1750 && run.view().cleared===11;i++) {
        const {nextSide}=run.view().target;
        run.steer("right",nextSide===1);
        run.steer("left",nextSide===-1);
        run.advance(tick);
    }
    assert.equal(run.view().cleared,12);
    runTo(61.8,70.72,.5,13);
    assert.ok(Math.abs(heldTicks-600)<=1);
    approach(14,-9);
    cross(14);
    const reverse=run.view();
    assert.equal(reverse.target.station,route[8].station);
    assert.equal(reverse.target.direction,-1);
    assert.equal(reverse.completedStations.has(route[8].station),false);
    runTo(72.22,27.38,.4);
    runTo(84.75,10.58,.4,16);
    assert.ok(run.view().dog.lift>.67);
    const winningTime=run.view().time;
    for(let i=0;i<160;i++) run.advance(tick);
    const finish=run.view();
    assert.equal(finish.dog.lift,0);
    assert.equal(finish.state,"done");
    assert.equal(finish.message,"Course complete!");
    assert.equal(finish.completedStations.size,15);
    assert.equal(finish.time,winningTime);
    assert.equal(finish.bestTime,winningTime);
    assert.equal(finish.splits.length,16);
    assert.ok(finish.splits.every((time,i)=>time>(finish.splits[i-1]??0)));
    run.action();
    assert.equal(run.view().cleared,0);
    assert.equal(run.view().state,"running");
    assert.equal(run.view().time,0);
    assert.equal(run.view().bestTime,winningTime);
    assert.equal(run.view().newBest,false);
});

// Short routes use the mapped equipment with a starting pose near one visit.
// No run needs to be moved or given credit after play starts.
function startAt(number,along,{across=0,reverse=false,first=number,speedSteps=2}={}) {
    const {station}=route[number-1];
    const [x,,z]=station.world(across,0,along);
    const start={x,z,heading:station.angle+(reverse ? Math.PI : 0)};
    const run=createRun({...layout,start,route:route.slice(first-1)});
    // The timed obstacle checks below default to 7.2 ft/s.
    run.changeSpeed(speedSteps);
    run.action();
    return run;
}
function advanceTicks(run,count) {
    for(let i=0;i<count;i++) run.advance(tick);
}

test("Skipping, missing or reversing the first jump gives no credit",()=>{
    const skip=startAt(2,-3,{first:1});
    skip.action();
    advanceTicks(skip,120);
    assert.equal(skip.view().cleared,0);

    const miss=startAt(1,-3);
    advanceTicks(miss,120);
    assert.equal(miss.view().cleared,0);
    assert.match(miss.view().message,/Missed/);

    const wrongWay=startAt(1,3,{reverse:true});
    wrongWay.action();
    advanceTicks(wrongWay,120);
    assert.equal(wrongWay.view().cleared,0);
    assert.equal(wrongWay.view().message,"Other direction");
});

test("Entering a deck midway or taking every pole on one side fails",()=>{
    for(const run of [startAt(3,0,{across:.55}),startAt(12,poles[0]-1,{across:.55})]) {
        advanceTicks(run,1400);
        assert.equal(run.view().cleared,0);
        assert.equal(run.view().target.entered,false);
        assert.equal(run.view().target.passed,0);
    }
});

const chute=route[9].station;
test("Chute fabric rises over the Corgi and settles after exit",()=>{
    const run=startAt(10,-chute.half-1);
    const resting=run.view().ribs;
    advanceTicks(run,203);
    const {dog,ribs,target}=run.view();
    assert.ok(target.entered);
    const [,along]=chute.local(dog.x,dog.z);
    const index=ribs.findIndex(r=>Math.abs(r.v-along)<.05);
    assert.ok(index>=0);
    assert.ok(resting[index].height<.5);
    assert.ok(ribs[index].height>=1.55);
    advanceTicks(run,150);
    assert.equal(run.view().cleared,1);
    assert.ok(Math.abs(run.view().ribs[index].height-resting[index].height)<.05);
});

test("Off-centre chute runs lift only nearby fabric and reset cleanly",()=>{
    for(const across of [-1.4,0,1.4]) {
        const run=startAt(10,-chute.half-1,{across});
        const resting=run.view().ribs;
        for(let i=0;i<280;i++) {
            run.advance(tick);
            const {dog,ribs}=run.view();
            const [,v]=chute.local(dog.x,dog.z);
            for(const [j,rib] of ribs.entries()) {
                assert.ok(rib.height>=resting[j].height && rib.height<=2.1);
                if(Math.abs(rib.v-v)<.65) assert.ok(rib.height>=1.8);
                if(rib.v>v+4) assert.ok(rib.height-resting[j].height<.05);
            }
        }
        assert.equal(run.view().cleared,1);
        run.reset();
        assert.deepEqual(run.view().ribs,resting);
    }
    const outside=startAt(10,-chute.half-1,{across:chute.width+1});
    const resting=outside.view().ribs;
    advanceTicks(outside,280);
    assert.equal(outside.view().cleared,0);
    assert.deepEqual(outside.view().ribs,resting);
});

test("The weave can speed up and slow down even after a top-speed approach",()=>{
    function pace(steps) {
        const run=startAt(12,poles[0]-3.5,{across:.7,speedSteps:8});
        for(let i=0;i<240 && !run.view().target.entered;i++) run.advance(tick);
        const entry=run.view();
        assert.equal(entry.target.passed,1);
        assert.ok(entry.speed<14.4);
        run.changeSpeed(steps);
        advanceTicks(run,24);
        const {speed,dog}=run.view();
        return {speed,distance:dog.distance-entry.dog.distance};
    }
    const slower=pace(-1), normal=pace(0), faster=pace(1);
    assert.ok(slower.speed<normal.speed && normal.speed<faster.speed);
    assert.ok(slower.distance<normal.distance && normal.distance<faster.distance);
    assert.equal(pace(-20).speed,normal.speed/2);
    assert.equal(pace(20).speed,normal.speed*2);
});

test("The slow-motion clock stays fixed across approach speeds and weave adjustments",()=>{
    for(const speedSteps of [-2,0,8]) {
        const run=startAt(12,poles[0]-2.5,{across:.7,speedSteps});
        const entry=run.view().speed;
        run.changeSpeed(1);
        advanceTicks(run,60);
        assert.equal(run.view().target.entered,false);
        assert.equal(run.view().time,22);

        advanceTicks(run,60);
        assert.equal(run.view().target.passed,1);
        assert.ok(run.view().speed>entry);
        assert.equal(run.view().time,44);

        run.changeSpeed(-3);
        advanceTicks(run,30);
        assert.ok(run.view().speed<entry);
        assert.equal(run.view().time,55);
    }
});

test("Faster weaves earn shorter splits and normal time resumes after the last pole",()=>{
    function weave(steps) {
        const run=startAt(12,poles[0]-3.5,{across:-.7});
        const cruise=run.view().speed;
        let last=0;
        for(let i=0;i<3600;i++) {
            const {cleared,target}=run.view();
            if(cleared) break;
            if(target.passed>last) {
                last=target.passed;
                if(last===1) run.changeSpeed(steps);
                advanceTicks(run,18); // Tap 150 ms after each pole.
                const side=target.nextSide<0 ? "left" : "right";
                run.steer(side,true);
                run.steer(side,false);
            }
            run.advance(tick);
        }
        const exit=run.view();
        assert.equal(exit.cleared,1);
        assert.equal(exit.speed,cruise);
        assert.deepEqual(exit.splits,[exit.time]);
        advanceTicks(run,60);
        assert.equal(run.view().time,exit.time+50);
        return exit.splits[0];
    }
    const normal=weave(0);
    assert.ok(weave(4)<normal*.65);
    assert.ok(weave(-2)>normal*1.5);
});

test("Weave accepts short alternating presses without snapping at a pole",()=>{
    const run=startAt(12,poles[0]-.1,{across:.7});
    let last=0,ticks=0,turn=0;
    let view=run.view();
    for(let i=0;i<1800 && !view.cleared;i++) {
        if(view.target.passed!==last) {
            last=view.target.passed;
            ticks=0;
        }
        const press=ticks>=24 && ticks<42;
        run.steer("left",press && last%2===1);
        run.steer("right",press && last%2===0);
        const before=view.dog.heading;
        run.advance(tick);
        view=run.view();
        turn=Math.max(turn,Math.abs(wrap(view.dog.heading-before)));
        ticks++;
    }
    assert.ok(turn<.1,"single-frame heading change "+turn);
    assert.equal(view.cleared,1);
});

test("A missed weave releases steering and restores running speed",()=>{
    const run=startAt(12,poles[0]-.1,{across:-.7});
    advanceTicks(run,12);
    run.changeSpeed(1);
    advanceTicks(run,113);
    const miss=run.view();
    assert.equal(miss.target.passed,0);
    assert.equal(miss.target.entered,false);
    assert.equal(miss.target.nextSide,0);
    assert.equal(miss.speed,7.2);
    assert.match(miss.message,/retry|circle back/i);
    run.steer("right",true);
    advanceTicks(run,60);
    const {dog,time}=run.view();
    assert.equal(time,miss.time+50);
    assert.ok(dog.distance-miss.dog.distance>2.5,"stuck at weave speed");
    assert.ok(wrap(dog.heading-miss.target.station.angle)>.65);
});

test("Weave registers taps between frames from either starting side",()=>{
    for(const start of [-1,1]) {
        const run=startAt(12,poles[0]-3.5,{across:start*.7});
        let previousCount=0,elapsed=0;
        for(let i=0;i<2000;i++) {
            const {cleared,target}=run.view();
            if(cleared) break;
            if(target.passed!==previousCount) {
                previousCount=target.passed;
                elapsed=0;
            }
            if(target.passed && elapsed===36) {
                const side=start*(target.passed%2 ? -1 : 1)>0 ? "right" : "left";
                run.steer(side,true);
                run.steer(side,false);
            }
            run.advance(tick);
            elapsed++;
        }
        assert.equal(run.view().cleared,1);
        assert.ok(run.view().completedStations.has(route[11].station));
    }
});

test("Final jump lands before completion and replay",()=>{
    for(const approach of [3.4,1.5,5.3]) {
        const run=startAt(16,-approach);
        run.action();
        for(let i=0;i<60 && !run.view().cleared;i++) run.advance(1/60);
        const crossing=run.view();
        assert.equal(crossing.cleared,1);
        assert.equal(crossing.target,null);
        assert.equal(crossing.state,"running");
        assert.ok(crossing.dog.lift>.67);
        assert.equal(crossing.dog.stopProgress,0);
        run.advance(1/60);
        assert.notEqual(run.view().dog.lift,crossing.dog.lift);
        assert.ok(run.view().dog.distance>crossing.dog.distance);
        run.action();
        for(let i=0;i<75;i++) run.advance(1/60);
        const finish=run.view();
        assert.equal(finish.state,"done");
        assert.equal(finish.dog.lift,0);
        assert.equal(finish.dog.stopProgress,1);
        assert.equal(finish.cleared,1);
        run.action();
        assert.equal(run.view().state,"running");
        assert.equal(run.view().cleared,0);
    }
});

test("A late jump at top speed finishes inside the fence and replay resets speed",()=>{
    const run=startAt(16,-1.5,{speedSteps:8});
    assert.equal(run.view().speed,14.4);
    run.action();
    advanceTicks(run,120);
    const {state,dog}=run.view();
    assert.equal(state,"done");
    assert.equal(dog.lift,0);
    assert.ok(dog.z>route[15].station.z && dog.z<layout.radius);
    run.action();
    assert.equal(run.view().speed,4.8);
});

test("Two runs on the same course have independent seesaws and progress",()=>{
    const first=startAt(6,-7);
    const second=startAt(6,-7);
    const untouched=second.view();
    advanceTicks(first,65);
    const up=first.view();
    assert.ok(up.dog.ground>0 && up.dog.slope>0);
    assert.equal(up.dog.floorHeight,up.dog.ground);
    advanceTicks(first,95);
    const down=first.view();
    assert.ok(down.seesawTilt<0 && down.dog.slope<0);
    assert.ok(untouched.seesawTilt>0);
    assert.deepEqual(second.view(),untouched);
    advanceTicks(first,100);
    assert.equal(first.view().cleared,1);
    assert.deepEqual(second.view(),untouched);
    second.reset();
    assert.equal(first.view().cleared,1);
    assert.equal(first.view().seesawTilt,down.seesawTilt);
});

test("Jump presses inside the tunnel or chute do not interrupt the crossing",()=>{
    for(const number of [4,10]) {
        const station=route[number-1].station;
        const run=startAt(number,-station.half-1);
        advanceTicks(run,30);
        assert.ok(run.view().target.entered);
        run.action();
        assert.equal(run.view().dog.jumping,false);
        advanceTicks(run,360);
        assert.equal(run.view().cleared,1);
    }
});

test("The pause table only counts playing time and prevents jumping",()=>{
    const run=startAt(13,-2.5);
    advanceTicks(run,20);
    const hold=run.view();
    assert.equal(hold.message,"Hold · 5");
    run.action();
    assert.equal(run.view().dog.jumping,false);
    run.pause();
    advanceTicks(run,720);
    run.action();
    assert.deepEqual(run.view(),hold);
    advanceTicks(run,500);
    assert.equal(run.view().message,"Hold · 1");
    assert.equal(run.view().dog.distance,hold.dog.distance);
    advanceTicks(run,100);
    assert.equal(run.view().time,hold.time+500);
    assert.equal(run.view().cleared,1);
    assert.equal(run.view().holding,false);
});

test("The return jump keeps its direction when it starts a shorter route",()=>{
    const forward=startAt(15,-3);
    forward.action();
    advanceTicks(forward,100);
    assert.equal(forward.view().cleared,0);
    assert.equal(forward.view().message,"Other direction");

    const reverse=startAt(15,3,{reverse:true});
    reverse.action();
    advanceTicks(reverse,100);
    assert.equal(reverse.view().cleared,1);
    assert.ok(reverse.view().completedStations.has(route[8].station));
});
