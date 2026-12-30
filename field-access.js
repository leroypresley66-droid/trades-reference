// Keep a single set of calculator nodes, inputs and saved tool IDs.
function fieldAccess(tools, byId) {
  const aliases = {
    'pipe:0':'cut sheet saw list spool marks cut list',
    'pipe:2':'valve face to face length',
    'pipe:3':'reducer dimensions take out',
    'pipe:4':'screwed fittings threads npt',
    'pipe:5':'stud chart stud length flange bolts bolt chart bolt circle what size wrench spanner socket nut size studs bolt pattern',
    'pipe:6':'fish mouth fishmouth saddle branch template ordinates',
    'pipe:7':'cut length how long to cut pipe take off take out fitting deductions root gap',
    'pipe:10':'straight offset travel',
    'pipe:11':'center to center centre to centre',
    'pipe:12':'wrap around pipe circumference',
    'pipe:13':'rolling offset roll offset rise run travel',
    'pipe-weight-per-foot':'how much does pipe weigh weight per foot',
    'pipe-capacity-filled-weight':'gallons water in pipe full of water filled weight pipe capacity',
    'welding:1':'weld settings welder setup wire speed amps voltage',
    'welding:4':'duty cycle how long can weld',
    'welding-consumables':'rods stick electrodes welding rod wire flux filler metal',
    'automation:1':'turning rolls positioner rotation rpm travel speed',
    'procedures:0':'write wps draft procedure'
  };
  const words = text => text.toLowerCase().replace(/[?,!]/g,' ').trim().split(/\s+/).filter(Boolean);
  const stop = new Set('a an the for is on in do i need give me find get my please what how to does'.split(' '));
  const singular = word => word.replace(/^(bolts|studs|nuts|rods|electrodes|wires|charts|sizes|flanges|offsets|wrenches)$/,m=>m==='wrenches'?'wrench':m.slice(0,-1));
  function indexQuery(tokens) {
    // Forward the entire specification. Never drop a size, gas or polarity to get a hit.
    const parts = tokens.filter(w=>(!stop.has(w)||w==='in')&&!['rod','rods','wire','electrode','electrodes','amps','amperage','settings','range','welding','amp','size'].includes(w));
    const family = parts.some(w=>/^(?:e?[6789]\d{3}|e?1[012]\d{3}|(?:er?|r)?\d{2,3}[a-z]|er\d{3})[a-z0-9+-]*$/.test(w) && !/^\d+(?:in|mm)$/.test(w));
    const named = parts.some(w=>w.length>=4 && /^[a-z]/.test(w) &&
      Array.from(document.querySelectorAll('#consumableResults > details > summary')).some(h=>words(h.textContent).includes(w)));
    return family || named ? parts.join(' ') : '';
  }
  function ranked(raw) {
    const tokens = words(raw);
    if(!tokens.length) return [];
    const keys = tokens.filter(w=>!stop.has(w)).map(singular);
    const query = indexQuery(tokens);
    const results = [];
    for(const tool of tools) {
      const title = tool.title.toLowerCase();
      const alias = words(aliases[tool.id]||'').map(singular);
      let score = 0;
      if(tokens.every(w=>tool.search.includes(w))) score=1;
      if(keys.length && keys.every(w=>alias.includes(w))) score=4;
      if(tokens.every(w=>title.includes(w))) score=5;
      if(title===tokens.join(' ')) score=6;
      if(query && tool.id==='welding-consumables') score=7;
      if(score) results.push({tool,score,query:score===7?query:''});
    }
    return results.sort((a,b)=>b.score-a.score).map(r=>r.query?{...r.tool,query:r.query}:r.tool);
  }

  const pipe = document.getElementById('pipe');
  const shop = pipe.querySelector(':scope > h2');
  const elbows = pipe.querySelector('nav[aria-label="Elbow layout calculators"]');
  const links = document.createElement('div');
  links.className='taskLinks';
  pipe.prepend(links);
  function group(label,heading,ids) {
    const h = document.createElement('h2');
    h.className='taskGroup';
    h.textContent=heading;
    h.tabIndex=-1;
    const jump=document.createElement('button');
    jump.type='button';
    jump.textContent=label;
    jump.onclick=()=>{h.focus({preventScroll:true});h.scrollIntoView({block:'start'});};
    links.append(jump);
    pipe.insertBefore(h,shop);
    for(const id of ids) pipe.insertBefore(id==='links'?elbows:byId(id).card,shop);
  }
  group('Cut & fit','Cut lengths, spools & fit-up',['pipe:7','pipe:11','pipe:0','pipe-joint-fit-up']);
  group('Flanges & valves','Bolting, valves & fittings',['pipe:5','pipe:2','pipe:3','pipe:4']);
  group('Offsets','Offsets & elbows',['links','pipe:13','pipe:16','pipe:10','pipe:17','pipe:18','pipe:15']);
  group('Layout','Branches & layout',['pipe:6','pipe:1','pipe-directed-wrap','pipe:12']);
  group('Weight & notes','Pipe weight & notes',['pipe-weight-per-foot','pipe:14']);
  shop.classList.add('taskGroup');
  shop.tabIndex=-1;
  const jump=document.createElement('button');
  jump.type='button';
  jump.textContent='Shop math';
  jump.onclick=()=>{shop.focus({preventScroll:true});shop.scrollIntoView({block:'start'});};
  links.append(jump);
  byId('welding:1').card.after(byId('welding-consumables').card);
  return ranked;
}
