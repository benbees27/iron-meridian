# Iron Meridian

Real-time-with-pause grand strategy on a hex map of Europe, North Africa and the Middle East, 1936–1945. Vanilla JS + canvas, no build step, no dependencies.

## Run

```powershell
python -m http.server 8798 -d iron-meridian
```

Open http://localhost:8798. Saves go to the browser's localStorage (three slots plus a monthly autosave).

Headless check (all nations on AI, invariants asserted, prints the war's course):

```powershell
node iron-meridian/test/smoke.js 1939 600
```

## What's in it

- **Map**: ~1,900 land hexes rasterised from hand-drawn country outlines, 333 states with factories, resources, building slots, infrastructure, forts and victory points; rivers (crossing penalties), straits, terrain, 30 sea zones, air regions.
- **Economy**: civilian/military factories and dockyards, consumer goods, construction queue (15 factories per project), production lines with growing efficiency, six strategic resources with shortages, export laws and a trade market, fuel, synthetic refineries, off-map imperial industry.
- **Politics**: political power, stability, war support, world tension, conscription/economy/trade laws, advisors, decisions, national spirits, a directive tree per great power (generic tree for the rest), historical events with choices, factions, guarantees, pacts, war-goal justification, capitulation by victory points.
- **Research**: ~70 technologies in nine categories, research slots, bonuses, ahead-of-time penalty, exclusive doctrines.
- **Army**: division designer (battalions + support companies → width, org, attacks, defense, breakthrough, armor, piercing, hardness, speed, supply), training and reinforcement from the stockpile, manpower.
- **Combat**: hourly battles with combat width and reserves, attacks vs defense/breakthrough, armor vs piercing, organization, entrenchment, planning, terrain, rivers, forts, supply, weather (winter, mud), air support, overstacking; retreats and encirclements.
- **Supply**: networks from capitals across friendly land and safe sea lanes, state supply caps, convoys for overseas troops, attrition.
- **Air and navy**: air superiority, close support and bombing per region; fleets, naval control per sea zone, convoy raiding, sea transport, naval invasions.
- **Command**: armies with commanders (skill, traits, promotion through battle) and battle plans: give an army an objective and it concentrates spearheads and accepts worse odds to advance on it, drawn as an arrow on the map.
- **AI**: every other nation runs economy, research, directives, recruitment, diplomacy, fronts (with spearheads aimed at enemy capitals and second lines), air and navy. Player armies can be handed to the same front logic (Hold / Attack / All-out).
- **Interface**: alerts bar (idle research, idle factories, shortages, units out of supply), province hover card, movement preview with arrival time, compact selection summary, end-of-war results on 1 January 1946.

Files: `js/geo.js` outlines and terrain features · `js/data.js` nations, states, techs, equipment, laws, directive trees, events · `js/map.js` hex grid · `js/sim.js` economy and politics · `js/military.js` movement, combat, supply, air, navy · `js/ai.js` · `js/render.js` · `js/ui.js` · `js/main.js`.
