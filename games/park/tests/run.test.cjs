const test = require("node:test");
const assert = require("node:assert/strict");
const layout = require("../layout.js");
const {createRun} = require("../course.js");

test("Speed changes persist during a run and reset to the slower start",()=>{
    const run=createRun(layout);
    function halfSecond() {
        const before=run.view().dog.distance;
        for(let i=0;i<5;i++) run.advance(.1);
        return run.view().dog.distance-before;
    }
    run.action();
    const start=halfSecond();
    assert.ok(Math.abs(start-2.4)<.001);
    run.changeSpeed(1);
    assert.ok(halfSecond()>start);
    run.pause();
    run.changeSpeed(-1);
    assert.equal(run.view().speed,6);
    run.action();
    assert.ok(Math.abs(halfSecond()-3)<.01);
    run.changeSpeed(-1);
    run.changeSpeed(-1);
    assert.ok(halfSecond()<start);
    run.reset();
    assert.equal(run.view().speed,4.8);
});

test("The first jump prompt works from the slowest to the fastest setting",()=>{
    for(const [steps,speed] of [[-10,2.4],[0,4.8],[10,14.4]]) {
        const run=createRun(layout);
        run.changeSpeed(steps);
        assert.equal(run.view().speed,speed);
        assert.equal(run.view().state,"ready");
        run.action();
        for(let i=0;i<240 && !run.view().message;i++) run.advance(1/60);
        assert.equal(run.view().message,"Jump!");
        run.action();
        for(let i=0;i<60;i++) run.advance(1/60);
        assert.equal(run.view().cleared,1);
    }
});

test("Time passes only during play, and pausing releases held steering",()=>{
    const run = createRun(layout);
    const start = run.view().dog;
    run.advance(.1);
    assert.deepEqual(run.view().dog,start);
    assert.equal(run.view().time,0);

    run.action();
    run.advance(.1);
    assert.ok(run.view().dog.distance>0);
    run.steer("left",true);
    run.pause();
    const paused = run.view();
    assert.equal(paused.state,"paused");
    assert.equal(paused.time,10);
    run.advance(.1);
    assert.deepEqual(run.view().dog,paused.dog);
    assert.equal(run.view().time,paused.time);

    run.action();
    run.advance(.1);
    assert.ok(run.view().dog.distance>paused.dog.distance);
    assert.equal(run.view().dog.heading,start.heading);
    assert.equal(run.view().time,20);
});

test("A faster checkpoint in an unfinished run cannot replace a saved best",()=>{
    const best=layout.route.map((_,i)=>200*(i+1));
    const run=createRun(layout,best);
    best[0]=1;
    run.action();
    for(let i=0;i<20;i++) {
        if(run.view().message==="Jump!") run.action();
        run.advance(.1);
    }
    const checkpoint=run.view();
    assert.equal(checkpoint.cleared,1);
    assert.equal(checkpoint.splits[0],167);
    assert.equal(checkpoint.splitDelta,-33);
    assert.equal(checkpoint.newBest,false);
    checkpoint.splits[0]=0;
    assert.equal(run.view().splits[0],167);
    run.reset();
    assert.equal(run.view().bestTime,3200);
    assert.equal(run.view().splitDelta,null);
    assert.deepEqual(run.view().splits,[]);
    assert.equal(run.view().time,0);
});

test("Only faster finishes set a record and the final delta uses the previous record",()=>{
    const short={...layout,route:layout.route.slice(0,1)};
    const run=createRun(short);
    function finish(steps) {
        run.reset();
        run.changeSpeed(steps);
        run.action();
        for(let i=0;i<60 && run.view().state!=="done";i++) {
            if(run.view().message==="Jump!") run.action();
            run.advance(.1);
        }
        const result=run.view();
        assert.equal(result.state,"done");
        return result;
    }
    const first=finish(0);
    assert.equal(first.newBest,true);
    assert.equal(first.bestTime,first.time);
    assert.equal(first.splitDelta,null);
    const slower=finish(-1);
    assert.equal(slower.newBest,false);
    assert.equal(slower.bestTime,first.time);
    assert.ok(slower.splitDelta>0);
    const tied=finish(0);
    assert.equal(tied.newBest,false);
    assert.equal(tied.splitDelta,0);
    const faster=finish(1);
    assert.equal(faster.newBest,true);
    assert.equal(faster.bestTime,faster.time);
    assert.equal(faster.splitDelta,faster.time-first.time);
    assert.ok(faster.splitDelta<0);
    assert.equal(createRun(short,faster.splits).view().bestTime,faster.time);
});

test("Incomplete or invalid checkpoint records are ignored",()=>{
    const short={...layout,route:layout.route.slice(0,2)};
    for(const invalid of [null,{},[200],[0,350],[200,150],[200,200],[200,"350"],[200,Infinity]]) {
        assert.equal(createRun(short,invalid).view().bestTime,null);
    }
});

test("A second jump press cannot restart an airborne jump",()=>{
    const run=createRun(layout);
    run.action();
    run.action();
    assert.equal(run.view().dog.jumping,true);
    for(let i=0;i<5;i++) run.advance(.1);
    const peak=run.view().dog.lift;
    assert.ok(peak>1.5);
    run.action();
    for(let i=0;i<5;i++) run.advance(.1);
    assert.equal(run.view().dog.jumping,false);
    assert.equal(run.view().dog.lift,0);
});

test("Reset clears the held controls and restores the starting view",()=>{
    const run=createRun(layout);
    const start=run.view();
    run.action();
    run.steer("right",true);
    run.advance(.1);
    const turning=run.view();
    assert.ok(turning.steering.right);
    assert.ok(turning.camera.angle>start.camera.angle);
    run.reset();
    assert.deepEqual(run.view(),start);
});

test("A stalled frame advances at most 100 ms and matches ordinary play",()=>{
    const stalled=createRun(layout);
    const smooth=createRun(layout);
    for(const run of [stalled,smooth]) {
        run.action();
        run.steer("left",true);
    }
    stalled.advance(3);
    for(let i=0;i<6;i++) smooth.advance(1/60);
    assert.deepEqual(stalled.view().dog,smooth.view().dog);
    assert.deepEqual(stalled.view().camera,smooth.view().camera);
});

test("Pausing hides the jump prompt until the run resumes",()=>{
    const run=createRun(layout);
    run.action();
    for(let i=0;i<10;i++) run.advance(.1);
    assert.equal(run.view().message,"Jump!");
    run.pause();
    assert.equal(run.view().message,"Paused");
    run.action();
    assert.equal(run.view().message,"Jump!");
    assert.equal(run.view().dog.jumping,false);
});

test("Editing a view cannot change the run or its course",()=>{
    const run=createRun(layout);
    const view=run.view();
    view.dog.x=100;
    view.steering.left=true;
    view.completedStations.add(view.target.station);
    view.target.direction=-1;
    view.ribs[0].height=0;

    const current=run.view();
    assert.equal(current.dog.x,layout.start.x);
    assert.equal(current.steering.left,false);
    assert.equal(current.completedStations.size,0);
    assert.equal(current.target.direction,1);
    assert.equal(current.ribs[0].height,2.1);
});
