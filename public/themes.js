// Every world you can watch your agents in. Add one here and it shows up on the Themes page.
// tint swaps a tool's [text, line] colour in that world; style.css has the matching dot colour.
export const themes = [
  { id: 'shoal', sign: '#9fc4b6', name: 'Shoal', say: 'said “shole”', about: 'A koi pond after dark. Every agent is a fish, and helpers swim around the one that sent them.',
    who: ['Orange koi', 'White koi'], load: async c => new (await import('./pond.js')).Pond(c) },
  { id: 'emberhold', sign: '#a9bfe6', name: 'Emberhold', say: '', about: 'A frozen kingdom at night. Sessions are castles, helpers hold the outposts, and finished ones camp in the snow.',
    who: ['Wizards', 'Orcs'], tint: { opencode: ['#a6ee62', '#7fe03a'] }, load: async c => new (await import('./emberhold.js')).Emberhold(c) },
  { id: 'voidwake', sign: '#a9b4d8', name: 'Voidwake', say: '', about: 'A fleet above a sleeping planet. Sessions are capital ships, helpers fly out to work the asteroids, and finished ones drift with their lights off.',
    who: ['Sunlances', 'Carriers'], load: async c => new (await import('./voidwake.js')).Voidwake(c) },
  { id: 'titanforge', sign: '#a9bfe6', name: 'Titanforge', say: '', about: 'Giants raise one huge castle in the snow, and each project is a part of it. The Claude overseer clubs whoever it tells off. Hold the mouse on an orc giant to send the club yourself.',
    who: ['Men giants', 'Orc giants'], tint: { opencode: ['#a6ee62', '#7fe03a'] }, load: async c => new (await import('./titanforge.js')).Titanforge(c) },
  { id: 'minimal', sign: '#8f95a1', chip: 'rgba(25,28,34,.95)', name: 'Minimal', say: '', about: 'No scenery. Everyone is a ten-minute clock: each step leaves a mark, the icon shows what they are doing, and busier wires are thicker.',
    who: ['Orange', 'Green'], tint: { claude: ['#d3d5da', '#d95926'], opencode: ['#d3d5da', '#199e70'] }, load: async c => new (await import('./minimal.js')).Minimal(c) },
];
