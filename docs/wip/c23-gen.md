# Lane c23-gen (train 7, car 23): small repairs of the course generator

Base 682a3383 (the head of car 22). The generator's own notes: docs/wip/m92-gen.md. Temp: U:/Temp/gsfpv-train7/c23-gen.

## Status

- [x] (1) gates between the leaves: measured, the growth keeps the rule, the line in four languages, the link's mark
- [x] (2) a grown course under the window's number of gates says it; n-route2-accept follows
- [x] (3) a course that comes while the next scene loads; `linkAdds` and `reopenAfter` end with their scene
- [x] (4) n-level2-accept: the second Escape only while a course is made; what the build replaces stands in the foot of the window
- [ ] the gates and vitest here
- [ ] the run on GitHub

## How it works now

- `CourseRequest.underLeaves` (request.ts), said by a link of generation 5 with a `u` after its number of gates (`.c11u`). A link made before
  has no mark and lays what it laid. The room's course id takes it (the pattern in apps/rooms/protocol.py is letters, digits, dot, dash).
- grow.ts `LeafRule`: gate 1 is looked for under the leaves' top; of the next places the ones over it are left out while one more would be
  more than one gate in five (`overMost`), and cost more than any turn where one still may. `prove` holds the finished course to
  PLANTS_UNDER_TOP by the measure the check uses (`placementStats`).
- adapt.ts `growing`: where plan.ts `plantsRule` is on (kind plants, Scene size not 1) the ladder is climbed between the leaves first, with half
  of the time; the ladder without the rule follows only when that had less than the level's least gates, and the course with more
  gates is laid. `CourseChange.overLeaves` when the course laid has under 0.8 of its gates under the leaves, whoever laid it.
- adapt.ts `changeOf`: `gates` for a grown new course with fewer than the window's number, when the pilot asked none, not Add here, not the
  voxels-only view. The planner's own open course is told as before.
