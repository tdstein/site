const test = require("node:test");
const assert = require("node:assert/strict");
const layout = require("../layout.js");
const {createRun} = require("../course.js");

test("Time passes only during play, and pausing releases held steering",()=>{
    const run = createRun(layout);
    const start = run.view().dog;
    run.advance(.1);
    assert.deepEqual(run.view().dog,start);

    run.action();
    run.advance(.1);
    assert.ok(run.view().dog.distance>0);
    run.steer("left",true);
    run.pause();
    const paused = run.view();
    assert.equal(paused.state,"paused");
    run.advance(.1);
    assert.deepEqual(run.view().dog,paused.dog);

    run.action();
    run.advance(.1);
    assert.ok(run.view().dog.distance>paused.dog.distance);
    assert.equal(run.view().dog.heading,start.heading);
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
    for(let i=0;i<5;i++) run.advance(.1);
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
