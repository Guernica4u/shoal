// Every world you can watch your agents in. Add one here and it shows up on the Themes page.
// tint swaps a tool's [text, line] colour in that world; style.css has the matching dot colour.
export const themes = [
  { id: 'shoal', sign: '#9fc4b6', name: 'Shoal', say: 'said “shole”', about: 'A koi pond after dark. Every agent is a fish, and helpers swim around the one that sent them.',
    who: ['Orange koi', 'White koi'], load: async c => new (await import('./pond.js')).Pond(c) },
  { id: 'emberhold', sign: '#a9bfe6', name: 'Emberhold', say: '', about: 'A frozen kingdom at night. Sessions are castles, helpers hold the outposts, and finished ones camp in the snow.',
    who: ['Wizards', 'Orcs'], tint: { opencode: ['#a6ee62', '#7fe03a'] }, load: async c => new (await import('./emberhold.js')).Emberhold(c) },
  { id: 'voidwake', sign: '#a9b4d8', name: 'Voidwake', say: '', about: 'A fleet above a sleeping planet. Sessions are capital ships, helpers fly out to work the asteroids, and finished ones drift with their lights off.',
    who: ['Sunlances', 'Carriers'], load: async c => new (await import('./voidwake.js')).Voidwake(c) },
  { id: 'nightshift', sign: '#a3b2d9', chip: 'rgba(8,10,20,.92)', name: 'Nightshift', say: '', about: 'A rainy city after midnight. Sessions are towers, roads run to their helpers, and finished ones have their lights off.',
    who: ['Orange', 'Blue'], tint: { claude: ['#ffa866', '#ff7a2b'], opencode: ['#6fdcf2', '#1fc3e0'] }, load: async c => new (await import('./nightshift.js')).Nightshift(c) },
  { id: 'wildwood', sign: '#c9b48e', chip: 'rgba(17,13,10,.92)', name: 'Wildwood', say: '', about: 'A forest floor at night, and everyone is alive. They work, look around and watch your mouse. Finished ones curl up and sleep.',
    who: ['Foxes', 'Owls'], tint: { opencode: ['#bfe6d9', '#9fd6c4'] }, load: async c => new (await import('./wildwood.js')).Wildwood(c) },
  { id: 'minimal', sign: '#8b8f97', chip: 'rgba(23,24,27,.94)', name: 'Minimal', say: '', about: 'Just dots and lines. Big dots are sessions, small dots are helpers, faint ones are finished.',
    who: ['Orange', 'Green'], tint: { claude: ['#d3d5da', '#d95926'], opencode: ['#d3d5da', '#199e70'] }, load: async c => new (await import('./minimal.js')).Minimal(c) },
];
