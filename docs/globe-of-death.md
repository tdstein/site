# Animating motorcycles inside a globe of death

Start with two vertical loops in perpendicular planes. Give the riders the same lap time, stagger them by a quarter lap **in time**, and turn the camera so both loops are visible. The wheels follow the inside of the cage. The helmets point inward, so the riders turn upside down at the top. Compute the motion in 3D before projecting it into SVG.

This is a proposed animation. [Infernal Varanne’s Black Dragon][show] describes four riders looping in line inside a five-metre globe. The [Angaston Show’s account of the Durkins][durkins] describes one horizontal loop crossing a vertical one. Neither supplies trajectories or timing. The model below uses a point mass for motion and a rigid drawing for wheel placement. It cannot establish safe stunt speeds or clearances.

## Place the wheels

Put the globe center at the origin. Let `Y` be the upward unit vector and `H` a horizontal unit vector pointing along the rider’s travel at the bottom. Use radians, increasing from the bottom. Substituting these axes into the [great-circle parametrization][circle] and differentiating gives

```text
u = −Y cos θ + H sin θ      outward from center
f =  Y sin θ + H cos θ      forward
p = r u                     modeled center of mass
```

The vectors `u` and `f` remain perpendicular and unit length, even at the poles. Put the rider above the bike along `−u`. Change `H` to rotate the loop around the vertical axis. Use two perpendicular choices of `H` for the opening example.

For inner cage radius `R`, identical thin tires of outer radius `a` and wheelbase `L`, each [hub travels at radius `R − a`][rolling]. The line through the hubs is a chord. By Pythagoras, its midpoint is closer to the center than either hub.

```text
b = √((R − a)² − (L/2)²)
front hub = b u + (L/2) f
rear hub  = b u − (L/2) f
each tire contact = R hub / (R − a)
```

This construction assumes coplanar wheels on a great circle. Choose `r < b` for the mass of the bike and rider. For [rolling without slip][spin], the hub travels `(R − a) Δθ`, so the wheel turns `−(R − a) Δθ / a` in the fixed world, taking the orbit direction as positive. The chassis already turns `Δθ`. Rotate spokes **relative to the chassis** by `−R Δθ / a` and keep the accumulated angle across laps.

## Set the pace and check contact

Use [circular acceleration][motion] and [Newton’s law for a vertical loop][forces]. For mass `m`, speed `v = r dθ/dt` and downward gravity of magnitude `g`, the required inward force from the cage and forward traction are

```text
N = m (v²/r + g cos θ)
F = m (dv/dt + g sin θ)
```

At the bottom the cage supports the weight and supplies the inward acceleration. At the top gravity helps. The [linked article’s][wiki] `√(gr)` is the speed **at the apex when the normal force reaches zero**. It uses the mass path radius `r` in this model. A negative `N` would require the wall to pull the bike.

Check `N > 0` and, with assumed static friction coefficient `μ`, `√(F² + Fside²) ≤ μN` for combined forward and sideways traction. These are aggregate checks that omit load transfer between tires. [McDonald, §2.3.1][vertical] derives the contact and friction conditions for a single rolling disk, including rotational inertia omitted here.

* **Coasting vertical loop.** With no drag or drive, [energy conservation][energy] gives `v² = vTop² + 2gr(1 + cos θ)`. The rider is slowest overhead and fastest at the bottom. Here `F = 0` in the point model.
* **Constant pace.** Set `θ = θ₀ + vt/r`. On a vertical loop the required traction is `mg sin θ`, uphill drive followed by downhill braking. On the equator instead, use two horizontal axes for the circle. At steady speed the normal force is `mv²/r` horizontally inward and friction must supply `mg` upward. For a visual lean, aim the torso along their resultant, slightly above horizontal toward the center. This is a pose approximation. [McDonald, §2.3.2][horizontal] derives a speed-dependent bank for a rolling disk. A banked wheel needs different contact geometry.

## Check a pair of riders

Use arbitrary animation units with `g = r = 1`, `vTop² = 2`, `R = 1.25`, `a = 0.125` and `L = 0.45`. The formulas above give `b ≈ 1.10227`, hub radius `1.125` and ten spoke revolutions relative to the chassis per lap.

| Vertical coast | Bottom | Ascending side | Top | Descending side |
| --- | ---: | ---: | ---: | ---: |
| θ | 0 | π/2 | π | 3π/2 |
| v² | 6 | 4 | 2 | 4 |
| N/(mg) | 7 | 4 | 1 | 4 |

Build a time lookup table once. Divide `2π` into equal steps and accumulate `Δt = r Δθ / v(θmid)` at each interval’s midpoint. The final time is the period `T`. Linearly interpolate angle between the two table entries bracketing `t mod T`. Sample the other rider at `(t + T/4) mod T`. Adding `π/2` to the first angle would force both riders to share the same instantaneous speed even at different heights.

For perpendicular loops, taking the dot product of the two positions gives separation `r √(2 − 2 cos θ₁ cos θ₂)`. With 65,536 angular intervals and 65,536 equal-time samples over one lap, I get `T ≈ 3.31327634` and a closest sampled separation of `0.80121`. Both loops share the poles, but the riders pass them at different times.

Check the whole drawing in 3D. The farthest tire edge is `√((b − r)² + (L/2)²) + a ≈ 0.37215` from its rider’s modeled center. If helmet, bars and body also fit within radius `0.38`, two such bounds leave about `0.041` between them at the closest sample. Check between frames too. Over a step `Δt`, the two centers can close by at most `(v₁,max + v₂,max) Δt` by the triangle inequality. Subdivide if that exceeds the sampled gap.

## Project into the homepage SVG

Reuse [`orbit()`’s elapsed time and reduced-motion handling][orbit]. Rotate the whole scene into camera coordinates, with positive `z` toward the viewer. For an eye at `(0, 0, D)` with `D > R`, use the [perspective factor][perspective] `s = D/(D − z)` and draw each point at `(cx + s x, cy − s y)` because [SVG’s y axis points down][svg]. Project the wheel rims, hubs, helmet and cage with the same camera. This preserves foreshortening when a bike heads toward the viewer.

Use [SVG paint order][paint] for the back mesh, riders sorted far to near, then the front mesh. For a cage point `q`, the outward normal points toward the eye when `q · (eye − q) > 0`, or `z > R²/D`. Split mesh strands at that silhouette. Sorting whole riders by center depth is approximate. Split overlapping shapes if a wheel should pass behind another bike while its rider is in front.

[show]: https://vimeo.com/channels/globeofdeath
[durkins]: https://angastonshow.org.au/wp-content/uploads/2024/02/Angaston-Show-History-Globe-of-Death.pdf
[circle]: https://sites.science.oregonstate.edu/physics/coursewikis/GGR/book/dfggr/geosphere.html
[rolling]: https://dynref.engr.illinois.edu/rko.html#rko-fc
[spin]: https://kirkmcd.princeton.edu/examples/sphereofdeath.pdf#page=6
[motion]: https://dynref.engr.illinois.edu/rke.html
[forces]: https://ocw.mit.edu/courses/8-01x-physics-i-classical-mechanics-with-an-experimental-focus-fall-2002/a3ece886c18e17725624fc00a6414348_sol5.pdf#page=2
[wiki]: https://en.wikipedia.org/wiki/Globe_of_death#Physics
[vertical]: https://kirkmcd.princeton.edu/examples/sphereofdeath.pdf#page=9
[energy]: https://ocw.mit.edu/courses/8-01sc-classical-mechanics-fall-2016/mit8_01scs22_chapter14.pdf#page=27
[horizontal]: https://kirkmcd.princeton.edu/examples/sphereofdeath.pdf#page=10
[orbit]: https://github.com/tdstein/site/blob/997395fb900f9964c272ab764302275016d33365/index.html#L1025-L1053
[perspective]: https://www.w3.org/TR/css-transforms-2/#perspective
[svg]: https://www.w3.org/TR/SVG2/coords.html#InitialCoordinateSystem
[paint]: https://www.w3.org/TR/SVG2/render.html#RenderingOrder
