# Monstera deliciosa procedural model

The MassTera renderer follows a staged botanical grammar rather than a radial decorative layout.

## Encoded anatomy

- one thick cylindrical climbing vine with curved internodes;
- swollen nodes along the vine and alternate leaf placement;
- long, stiff petioles terminating in a visible geniculum;
- cordate, leathery blades with small natural asymmetry and surface cupping;
- explicit midrib and lateral venation geometry;
- gravity-seeking cord-like aerial roots emitted from older nodes;
- juvenile entire leaves followed by progressively larger dissected and fenestrated leaves;
- a mature cream spathe and shorter spadix, rendered only after a real `flower` growth event.

Plant listening hours and structural history affect display maturity. They do not overwrite the saved growth graph.

## Audio reaction

Leaves rotate at the petiole hinge. Slow energy produces pressure and sway; beats produce a short flap; turbulence produces low-amplitude independent flutter. Harmonic pitch class makes a restrained green hue/subsurface shift rather than replacing chlorophyll color.

## References

- NC State Extension Plant Toolbox, *Monstera deliciosa*: alternate, glossy, leathery cordate leaves; mature fenestration; spathe/spadix.
- University of Florida IFAS, *Monstera Growing in the Florida Home Landscape*: cylindrical vine, long petioles and cord-like aerial roots.
- University of Connecticut, *Monstera deliciosa*: climbing habit and increasing fenestration with leaf size.
- UC Botanical Garden, *The Swiss Cheese Plant*: fenestration and climbing ecology.

## Game-vegetation reference

`vendor/seedthree-reference/` retains the MIT license, README, leaf material and layered wind sources from SeedThree commit `85787bf03af363cac85a1ad0660ffa925605b198`. The full 666 MB checkout was reduced to the four directly relevant reference files so it does not inflate deployment. Audio Plant does not import SeedThree at runtime.
