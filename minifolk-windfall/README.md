# Minifolk Windfall

<img src="pwa/icon-512.png" width="128" alt="Minifolk Windfall icon">

*Shake the tree. Build the hill. Get lucky.* A cosy falling-fruit game for iPhone, set in the same world as Minifolk
Meadows and Minifolk Market Run.

The Minifolk up the tree shake fruit loose. It falls down an orchard hill of stakes, ramps, water and trapdoors into
the cooks' baskets at the bottom, and every basket wants one kind. You have a small box of planks, stakes and
springcaps to put on the hill so that the right fruit ends up in the right basket.

What sorts the fruit is physics, and it is the real thing: an apple weighs 176 g and floats, a pear sinks and wobbles
because it is bottom-heavy, a walnut springs off stone where a tomato just sits down, a Lantern Berry weighs 9 g and
goes wherever the wind does, and a melon is heavy enough to open a sprung trapdoor that an apple rolls straight across.
Nothing is scripted. The puzzle on each hill is to notice the difference and use it.

There is no way to lose. Fruit keeps falling, coins keep coming in, and a filled order opens the next hill.

## The game

- **Eight hills**, each with its own trick: a hill of stakes, a clover bank, a grading ramp of slats, a stone step,
  a windy ridge, a trapdoor, a millrace and the Harvest Fair, which has all of them at once.
- **Eight tools** to place, move and turn with a finger: planks, stakes, springcaps, moss and ice planks, a see-saw,
  a pinwheel and bellows.
- **Orders.** Each cook's basket pays three times over for the kind it wants. Fill the order to open the next hill;
  after that the orders come back bigger, for more coins.
- **The Shed.** Coins buy quicker hands, riper fruit, more shakers, a bigger Windfall, spare planks and lucky charms.
- **Luck.** A number that only ever goes up. Each hill hides one four-leaf clover, worth +1 Luck for good once a fruit
  touches it, and the Shed sells charms. Luck raises the chance that a fruit comes off the tree golden (worth five
  times as much and counted twice), and improves the draw in the Lucky Dip basket.
- **The Windfall Bell.** Fruit that brushes a clover rings it. Twelve rings and the whole tree lets go at once.
- **It carries on without you.** Close the game and the Minifolk keep picking at half pace, for up to two hours.

Luck only ever touches a roll of the dice: which fruit is golden, what the Lucky Dip pays. It never nudges a fruit in
flight. Where a fruit lands is decided by where it was dropped and what it hit.

## The physics

`web/js/phys.js` is a small rigid-body engine written for this game. It has no dependencies, works in metres,
kilograms and seconds, and runs 480 fixed steps a second whatever the screen is doing.

- **Fruit** are solid spheres with mass from their size and density, moment of inertia 2/5 m r² (more for anything
  hollow) and, for the pear, a centre of mass off-centre.
- **In the air**: gravity, buoyancy, quadratic drag, and Magnus lift on anything spinning. Drag is integrated
  implicitly, so terminal velocity comes out right however light the fruit.
- **Hitting things**: impacts are resolved one pair at a time at the moment of contact inside the step, with Coulomb
  friction during the impact, so a ball that lands with sideways speed leaves with the right spin. Bounciness depends
  on both materials (weighted by how soft each is) and falls off above 2 m/s as real fruit bruises.
- **Resting, rolling, sliding**: sequential impulses with warm starting, static and kinetic friction, and rolling
  resistance. A ball on a slope rolls at 5/7 of the sliding acceleration, and starts to slide exactly when
  tan θ > 7/2 μ.
- **Things that turn**: see-saws, pinwheels and trapdoors are pivoted bodies with their own inertia, springs, friction
  and stops.
- **Water**: buoyancy from the submerged part of the sphere, added mass, drag, a surface current and a sloping bed.
- **Wind and bellows** push on fruit through the same drag law, so they sort by mass on their own.

It is checked against textbook answers, not against how it looks:

```
$ node dev/phys-test.js
Free flight
  ok   thrown ball, height after 0.75 s (m)                       got      1.25812   want      1.25812   off by 0.000%
  ok   lantern berry, terminal speed in still air (m/s)           got      9.16101   want      9.16101   off by 0.000%
Bouncing
  ok   dropped 1 m with e = 0.6, rebound height (m)               got     0.359999   want     0.360000   off by 0.000%
  ok   elastic head-on, light ball after (m/s)                    got      3.50000   want      3.50000   off by 0.000%
Friction and spin
  ok   grippy bounce: a solid ball keeps 5/7 of its sideways speed got     0.714286   want     0.714286   off by 0.000%
  ok   solid ball rolling down 20 deg: distance = 5/14 g sin(th) t^2 got      1.72495   want      1.72495   off by 0.000%
  ok   steep and slippery, it slides: g (sin - mu cos)            got      2.24871   want      2.24871   off by 0.000%
Things that turn
  ok   pendulum period, 2 pi sqrt(I / m g d) (s)                  got     0.897619   want     0.897652   off by 0.004%
  ok   ball onto a see-saw: angular momentum about the pivot      got    0.0450000   want    0.0450000   off by 0.000%
Water
  ok   an apple floats with this much under water (m)             got    0.0546922   want    0.0546922   off by 0.000%
  ok   a pear sinks at its terminal speed (m/s)                   got     0.252579   want     0.252611   off by 0.012%
Energy and safety
  ok   12 perfectly bouncy balls among pegs for 20 s: energy drift got -0.000621944   want      0.00000   off by 0.001
  ok   fruit-like balls (e 0.45, mu 0.45): energy only ever falls largest gain in one step 1.49e-7 J
  ok   a 12 mm ball at 30 m/s does not pass through a 8 mm plank  y = -1.774
  ok   the same start gives exactly the same ending
  ... 34 checks in all

all good
```

Two things it leaves out on purpose: fruit do not deform (a tomato's splat is a low bounce, not a shape), and the
world is flat, so everything is a sphere moving in a plane.

## iPhone Duo

The game is laid out for both screens of an iPhone Duo and for moving between them while it runs.

- Both displays are close to the same shape (1398 × 2034 outside, 1878 × 2670 inside), so the hill is drawn at one
  aspect ratio and simply gets bigger when the phone is opened. Type and buttons scale with it.
- Opening, closing or turning the phone arrives as a resize. The hill is re-measured, redrawn at the new size and
  carries on mid-fall; nothing restarts.
- Held sideways, the bars move to the two sides and the hill keeps the full height of the screen.
- The picture is drawn at the display's own pixel density (up to 3×) and the physics is interpolated between steps,
  so motion is smooth at 120 Hz and unchanged at 60.
- The bars keep clear of the safe-area insets, and nothing needs a pinch, a hover or a keyboard.
- Installed to the home screen it runs full screen and offline.

This was built and tested in a desktop browser set to those screen sizes, not on the phone itself. The layout does not
depend on exact point sizes, so it also fits other iPhones and iPads.

## Running it

It is plain JavaScript drawn on a canvas, with no libraries and no asset files: every fruit, Minifolk and icon is
drawn in code, and the sound is synthesised.

```
python3 -m http.server --directory web        # then open http://localhost:8000
```

Add `?dev=8` to run eight times faster, `?hill=5` to jump to a hill with everything unlocked, `?play` to skip the title.

To put it on a phone, build the installable web app and host the folder anywhere that serves HTTPS:

```
python3 pwa/build.py          # writes pwa/build/: one page, a manifest, icons and a service worker
```

Then open it in Safari, tap Share, and Add to Home Screen. `pwa/publish.sh` pushes the build to a `gh-pages` branch,
and refuses to run unless the repository is called `minifolk-windfall`.

## For developers

```
web/index.html      the page, its styles and the bars
web/js/phys.js      the physics engine
web/js/data.js      fruit, materials, tools, the eight hills, the Shed, the rules
web/js/sim.js       the game: hills, fruit, tools, luck, coins, saving (runs headless)
web/js/art.js       every picture, drawn in code
web/js/render.js    the hill on the canvas
web/js/audio.js     sound and the tune
web/js/ui.js        bars, panels, touch
web/js/main.js      boot and the frame loop
```

```
node dev/phys-test.js                 the physics against textbook answers
node dev/run-bot.js                   a bot plays all eight hills, buys upgrades and checks saving
node dev/trial.js 180 all solved      where the fruit ends up on each hill, with the reference tools on it
node dev/solve.js plum                searches for a tool layout that fills a hill's order
```

`dev/solutions.js` holds one tool layout per hill that fills its order: the proof that every hill can be done with
the tools it gives you. They are not the neatest answers.
