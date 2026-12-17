"use strict";
// Adapted from Elf and Red Act's AgilityCoursemapForPhotosInArticle.gif
// https://commons.wikimedia.org/wiki/File:AgilityCoursemapForPhotosInArticle.gif
// Layout adaptation licensed under CC BY-SA 3.0 https://creativecommons.org/licenses/by-sa/3.0/
// Decoded Course Designer coordinates, converted to game axes and playable widths.
// File units are tenths of an inch, measured from the top left of a 100 ft square.
const parkLayout = (()=>{
    const radius = 50;
    const radians = degrees => degrees*Math.PI/180;
    const poles = Array.from({length:12},(_,i)=>(i-5.5)*22/12);
    const weaveOffset = .73;
    const cones = [
        [2969,1003],[1509,2045],[794,4458],[1465,11087],
        [5084,9642],[4384,6544],[4533,3714],[5903,2746],
        [8212,2969],[9478,5218],[10134,8420],[8733,10908],
        [7586,8927],[7288,6320],[8257,3580],[10595,1569]
    ].map(([a,b])=>[a/120-radius,0,radius-b/120]);

    // Local +v is the travel axis, +u is the dog's right.
    function station(type,a,b,degrees,half=0,width=2.25) {
        const x = a/120-radius, z = radius-b/120;
        const angle = radians(degrees);
        const sin = Math.sin(angle), cos = Math.cos(angle);
        return {
            type,x,z,angle,half,width,
            world(u,y,v) { return [x+u*cos+v*sin,y,z+v*cos-u*sin]; },
            local(px,pz) { return [(px-x)*cos-(pz-z)*sin,(px-x)*sin+(pz-z)*cos]; },
            height(v,tilt=1) {
                const edge = Math.max(0,half-Math.abs(v));
                if (type==="A-frame") return edge*.57;
                if (type==="Dog walk") return Math.min(3.25,edge*.28);
                if (type==="Seesaw") return 1.02+tilt*v*.17;
                if (type==="Table") return .72;
                return 0;
            }
        };
    }
    // Sweep the flexible tunnel from its entrance along the five source bends.
    function tunnel() {
        const o = station("Tunnel",1869,11009,148,10,1.65);
        const samples = [];
        let a=o.x,b=o.z,angle=o.angle,v=-10;
        for(const [turn,length] of [[-14,525],[-24,423],[-30,356],[-29,446],[-17,548]]) {
            const n=12, da=radians(turn)/n, step=length*20/2298/n;
            for(let i=0;i<n;i++) {
                samples.push({a,b,angle,v});
                a+=Math.sin(angle+da/2)*step;
                b+=Math.cos(angle+da/2)*step;
                angle+=da;
                v+=step;
            }
        }
        samples.push({a,b,angle,v});
        const at = t=>samples.find(s=>s.v>=t) || samples.at(-1);
        o.world = (u,y,t)=>{
            const s=at(t), d=t-s.v;
            return [s.a+u*Math.cos(s.angle)+d*Math.sin(s.angle),y,s.b-u*Math.sin(s.angle)+d*Math.cos(s.angle)];
        };
        o.local = (px,pz)=>{
            let best=Infinity, result;
            for(const s of samples) {
                const dx=px-s.a,dz=pz-s.b;
                const square=dx*dx+dz*dz;
                if (square>=best) continue;
                best=square;
                result=[dx*Math.cos(s.angle)-dz*Math.sin(s.angle),s.v+dx*Math.sin(s.angle)+dz*Math.cos(s.angle)];
            }
            return result;
        };
        o.tangent = t=>at(t).angle;
        [o.x,,o.z]=o.world(0,0,0);
        return o;
    }
    const equipment = [
        station("Jump",3406,1342,180),
        station("Jump",1710,2550,205),
        station("Dog walk",1166,6686,179,17.6,1.24),
        tunnel(),
        station("Tire",4958,9170,37,0,1.72),
        station("Seesaw",4254,5770,-36,6,1.23),
        station("Jump",4086,3382,0),
        station("Jump",6150,2262,82),
        station("Jump",8666,3286,180),
        station("Chute",10290,5814,150,7.25,1.62),
        station("Jump",10242,8898,222),
        station("Weave",7199,10822,-90,poles.at(-1),2.05),
        station("Table",7415,8486,-23,2,2),
        station("A-frame",7642,5400,-6,7.7,1.8),
        station("Jump",10170,1270,0)
    ].map(Object.freeze);
    // Visits share the physical equipment. Jump 9 is also 15, in reverse.
    const route = [
        ...equipment.slice(0,14).map(station=>({station,direction:1})),
        {station:equipment[8],direction:-1},
        {station:equipment[14],direction:1}
    ];
    const heading = radians(203);
    const start = {
        x:route[0].station.x-8*Math.sin(heading),
        z:route[0].station.z-8*Math.cos(heading),
        heading
    };
    return {radius,poles,weaveOffset,cones,equipment,route,start};
})();

if (typeof module!=="undefined") module.exports = parkLayout;
