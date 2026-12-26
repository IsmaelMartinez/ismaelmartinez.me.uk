# Credits

- Circuit centrelines: [bacinger/f1-circuits](https://github.com/bacinger/f1-circuits), MIT. Resampled, and changed to the 1992 layouts (`scripts/grandprix/circuits-1992.json`): the old Hockenheim, Spa and Monza from [OpenHistoricalMap](https://www.openhistoricalmap.org), CC0, and the other old corners drawn by hand after the period maps at [RacingCircuits.info](https://www.racingcircuits.info).
- Heights along the circuits: EU-DEM and SRTM through [Open Topo Data](https://www.opentopodata.org).
- What stands round the circuits (grandstands, buildings, woods, water, streets): © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors, available under the Open Database Licence. The files in `assets/land/` are derived from it and carry the same licence.
- The country round them: [Terrain Tiles](https://registry.opendata.aws/terrain-tiles/) on AWS (SRTM, EU-DEM and others, credited there).
- The driver's arms and hands: skin and skeleton from the same base mesh as the mechanics, [MakeHuman](https://github.com/makehumancommunity/makehuman), CC0; posed on the wheel, gloved and sleeved by `scripts/grandprix/arms.py`. The rest of the car is modelled by `scripts/grandprix/car.py`, from nothing but numbers.
- The mechanics and the spectators: body, proportions and skeleton from [MakeHuman](https://github.com/makehumancommunity/makehuman)'s base mesh, CC0; overalls, gloves, boots and helmet by `scripts/grandprix/crew.py`, the crowd's clothes and poses by `scripts/grandprix/crowd.py`.
- Which trees grow where: occurrence counts from [GBIF.org](https://www.gbif.org) (December 2026). The trees are grown by `scripts/grandprix/grow.py` and hung with sprays rendered by `scripts/grandprix/sprays.py` from leaf scans by [ambientCG](https://ambientcg.com), CC0.
- Ground, skies and bark: scans and HDRIs from [Poly Haven](https://polyhaven.com), CC0.
- Renderer: [three.js](https://threejs.org), MIT.
- Lettering: [Barlow Condensed](https://github.com/jpt/barlow), SIL Open Font License.
- The car, the façades and the crowd are made by the scripts in `scripts/grandprix/` with [Blender](https://www.blender.org).
- Music: “Eighties Action”, “Exhilarate”, “Blown Away”, “Ready Aim Fire”, “Furious Freak”, “Shiny Tech” and “Pump” by Kevin MacLeod ([incompetech.com](https://incompetech.com)), licensed under [Creative Commons: By Attribution 4.0](https://creativecommons.org/licenses/by/4.0/). Shortened, faded and levelled by `scripts/grandprix/music.sh`.
- Teams, drivers and sponsors are invented, and any likeness to real ones is not meant. The sounds are original.
