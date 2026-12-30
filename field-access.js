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
    'pipe-weight-per-foot':'how much does pipe weigh weight per foot heavy',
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
  // Correct tool words only. Leave all input values and consumable queries intact.
  const vocabulary=words('rolling offset flange wrench studs bolts socket chart weight length capacity fitting takeoff valve reducer saddle template travel cycle welding settings electrode rotation procedure');
  const exact=new Set(words(Object.values(aliases).join(' ')+' '+tools.map(t=>t.title).join(' ')));
  function oneEdit(a,b){
    if(Math.abs(a.length-b.length)>1)return false;
    if(a.length<b.length)return oneEdit(b,a);
    let i=0;
    while(i<b.length && a[i]===b[i])i++;
    if(a.length>b.length)return a.slice(i+1)===b.slice(i);
    return a.slice(i+1)===b.slice(i+1) ||
      (a[i]===b[i+1] && a[i+1]===b[i] && a.slice(i+2)===b.slice(i+2));
  }
  function toolWord(word){
    if(!/^[a-z]{4,12}$/.test(word)||exact.has(word))return singular(word);
    const hits=vocabulary.filter(v=>oneEdit(word,v));
    return singular(hits.length===1?hits[0]:word);
  }
  function flangeLookup(raw,query){
    const parts=words(raw.replace(/[“”″]/g,'"')).map(toolWord);
    const cue=parts.some(w=>['flange','wrench','stud','bolt','socket','spanner'].includes(w));
    const spec=parts.filter(w=>!stop.has(w)||w==='in')
      .filter(w=>!['flange','stud','bolt','wrench','spanner','socket','nut','size','diameter','chart','this','fits'].includes(w)).join(' ');
    // Bare shorthand requires an inch mark and a class. Never snap a number to a nearby size.
    if(!cue){
      const bare=spec.match(/^(?:\d+[- ])?\d+(?:\/\d+)?\s*(?:"|in(?:ch(?:es)?)?)\s*(?:class\s*|cl\s*|#)?([\do]{3,4})#?$/);
      if(!bare || (query && /^\d{4}$/.test(bare[1])))return;
    }
    if(!/\d/.test(spec))return;
    const match=spec.match(/^(?:nps\s*)?((?:\d+[- ])?\d+\/\d+|\d+)\s*(?:"|in(?:ch(?:es)?)?)?(?:\s*(?:class\s*|cl\s*|#)?(\d{3,4})#?)?$/);
    let size=match?match[1].replace(' ','-'):'';
    let pressure=match?.[2]||'all';
    if(/^(?:class\s*|cl\s*|#)?\d{3,4}#?$/.test(spec)){
      size='';
      pressure=spec.match(/\d+/)[0];
    }
    const valid=(!size || Array.from(document.getElementById('flangeSize').options).some(o=>o.value===size)) &&
      (size || pressure!=='all') && Array.from(document.getElementById('flangeClass').options).some(o=>o.value===pressure);
    if(!valid)return {size:'',pressure:'',label:'No exact match · Check size and class'};
    return {size,pressure,label:(size?'NPS '+size+' · ':'')+(pressure==='all'?'Compare classes':'Class '+pressure)};
  }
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
    const keys = tokens.filter(w=>!stop.has(w)&&w!=='this').map(toolWord);
    const query = indexQuery(tokens);
    const flange=flangeLookup(raw,query);
    if(flange)return [{...byId('pipe:5'),flange}];
    if(/^how long can i weld at \d+ *(?:amps?|a)$/.test(tokens.join(' ')))return [byId('welding:4')];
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
