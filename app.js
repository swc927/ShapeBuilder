/* Shape Builder by SWC - JavaScript */
const $ = sel => document.querySelector(sel);
const scene = $("#scene");
const svg = $("#svg");

const state = {
  current: null, // stores the latest params object
  seed: Math.random() * 1e9 | 0,
};

// Simple natural language colour lookups
const namedColours = {
  red: "#ff6b6b",
  orange: "#ff9b54",
  yellow: "#ffd26a",
  green: "#78ffa1",
  teal: "#5cf1ff",
  blue: "#6aa8ff",
  purple: "#9d7bff",
  pink: "#ff66c4",
  white: "#ffffff",
  black: "#0b0f1a"
};

function randSeeded(seed) {
  // Mulberry32 PRNG
  return function() {
    seed |= 0; seed = seed + 0x6D2B79F5 | 0;
    let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

function clamp(v, lo, hi){ return Math.max(lo, Math.min(hi, v)); }

function parsePrompt(text){
  // Lowercase and normalise
  const s = text.toLowerCase();
  const params = {
    type: "rect",
    x: 200, y: 160,
    w: 180, h: 120,
    r: 60,      // radius used by circle or star outer
    inner: 30,  // star inner radius
    sides: 6,   // polygon sides
    rot: 0,
    stroke: 2,
    opacity: 1,
    blur: 8,
    colour: "#9d7bff",
    fill: "solid",
  };

  // type detection
  if (/\b(circle|disk|dot)\b/.test(s)) params.type = "circle";
  else if (/\bellipse\b/.test(s)) params.type = "ellipse";
  else if (/\brounded\b/.test(s)) params.type = "roundrect";
  else if (/\brect|rectangle\b/.test(s)) params.type = "rect";
  else if (/\btriangle\b/.test(s)) params.type = "triangle";
  else if (/\bstar\b/.test(s) || /\bpointed\b/.test(s)) params.type = "star";
  else if (/\bpolygon\b/.test(s) || /\bhexagon\b/.test(s) || /\bheptagon\b/.test(s) || /\bpentagon\b/.test(s)) params.type = "polygon";
  else if (/\bheart\b/.test(s)) params.type = "heart";
  else if (/\bblob\b/.test(s) || /\borganic\b/.test(s)) params.type = "blob";
  else if (/\bline\b/.test(s)) params.type = "line";

  // numeric picks
  const pick = (re, mapFn) => {
    const m = s.match(re); if (m){ mapFn(m); }
  };

  // radius
  pick(/\bradius\s+(\d+(\.\d+)*)/i, m => params.r = parseFloat(m[1]));
  pick(/\binner\s+(\d+(\.\d+)*)/i, m => params.inner = parseFloat(m[1]));
  pick(/\bpoints?\s+(\d+)/i, m => params.sides = parseInt(m[1],10));
  pick(/\bsides?\s+(\d+)/i, m => params.sides = parseInt(m[1],10));
  pick(/\bwidth\s+(\d+(\.\d+)*)/i, m => params.w = parseFloat(m[1]));
  pick(/\bheight\s+(\d+(\.\d+)*)/i, m => params.h = parseFloat(m[1]));
  pick(/\bx\s+(\d+(\.\d+)*)/i, m => params.x = parseFloat(m[1]));
  pick(/\by\s+(\d+(\.\d+)*)/i, m => params.y = parseFloat(m[1]));
  pick(/\bat\s+(\d+)\s+(\d+)/i, m => { params.x = parseFloat(m[1]); params.y = parseFloat(m[2]); });
  if (/\bcentre|center|middle\b/.test(s)) { params.x = 400; params.y = 250; }
  pick(/\brotate\s+(-?\d+(\.\d+)*)/i, m => params.rot = parseFloat(m[1]));
  pick(/\bblur\s+(\d+(\.\d+)*)/i, m => params.blur = parseFloat(m[1]));
  pick(/\bstroke\s+(\d+(\.\d+)*)/i, m => params.stroke = parseFloat(m[1]));
  pick(/\bopacity\s+(\d+(\.\d+)*)/i, m => params.opacity = clamp(parseFloat(m[1]),0,1));

  // colour
  const colourWord = Object.keys(namedColours).find(k => s.includes(k));
  if (colourWord) params.colour = namedColours[colourWord];
  const hexMatch = s.match(/#([0-9a-f]{3,8})\b/i);
  if (hexMatch) params.colour = "#" + hexMatch[1];

  // fill
  if (/\bgradient|glow|soft\b/.test(s)) params.fill = "gradient";
  if (/\btransparent|none fill\b/.test(s)) params.fill = "none";

  // quick shortcuts
  if (/\bbig|large\b/.test(s)){ params.r *= 1.5; params.w *= 1.3; params.h *= 1.3; }
  if (/\bsmall|tiny\b/.test(s)){ params.r *= 0.7; params.w *= 0.7; params.h *= 0.7; }
  if (/\bleft\b/.test(s)) params.x = 160;
  if (/\bright\b/.test(s)) params.x = 640;
  if (/\btop\b/.test(s)) params.y = 120;
  if (/\bbottom\b/.test(s)) params.y = 400;

  return params;
}

function makeSvgEl(name, attrs={}){
  const el = document.createElementNS("http://www.w3.org/2000/svg", name);
  for (const [k,v] of Object.entries(attrs)) el.setAttribute(k, v);
  return el;
}

function clearScene(){ scene.innerHTML = ""; }

function render(params){
  clearScene();
  state.current = {...params};

  const defs = ensureGradients(params.colour);
  if (!svg.querySelector("#bgGradient")) svg.querySelector("defs")?.appendChild(defs.bg);

  const g = makeSvgEl("g", { transform: `rotate(${params.rot} ${params.x} ${params.y})`, opacity: params.opacity });
  const blurFilter = makeBlurFilter(params.blur, params.colour);
  svg.querySelector("defs").appendChild(blurFilter);

  const fill = params.fill === "none" ? "none" : (params.fill === "gradient" ? `url(#rad${params.colour.replace('#','')})` : params.colour);
  const stroke = params.colour;
  const strokeWidth = params.stroke;

  let shape;
  switch(params.type){
    case "circle":
      shape = makeSvgEl("circle", { cx: params.x, cy: params.y, r: params.r, fill, stroke, "stroke-width": strokeWidth, filter: "url(#softGlowLocal)" });
      break;
    case "ellipse":
      shape = makeSvgEl("ellipse", { cx: params.x, cy: params.y, rx: params.w/2, ry: params.h/2, fill, stroke, "stroke-width": strokeWidth, filter: "url(#softGlowLocal)" });
      break;
    case "rect":
      shape = makeSvgEl("rect", { x: params.x - params.w/2, y: params.y - params.h/2, width: params.w, height: params.h, fill, stroke, "stroke-width": strokeWidth, filter: "url(#softGlowLocal)" });
      break;
    case "roundrect":
      shape = makeSvgEl("rect", { x: params.x - params.w/2, y: params.y - params.h/2, width: params.w, height: params.h, rx: Math.min(24, Math.min(params.w, params.h)/4), fill, stroke, "stroke-width": strokeWidth, filter: "url(#softGlowLocal)" });
      break;
    case "triangle":
      shape = polygonFromSides(3, params);
      shape.setAttribute("fill", fill); shape.setAttribute("stroke", stroke); shape.setAttribute("stroke-width", strokeWidth);
      shape.setAttribute("filter", "url(#softGlowLocal)");
      break;
    case "polygon":
      shape = polygonFromSides(params.sides, params);
      shape.setAttribute("fill", fill); shape.setAttribute("stroke", stroke); shape.setAttribute("stroke-width", strokeWidth);
      shape.setAttribute("filter", "url(#softGlowLocal)");
      break;
    case "star":
      shape = starPath(params);
      shape.setAttribute("fill", fill); shape.setAttribute("stroke", stroke); shape.setAttribute("stroke-width", strokeWidth);
      shape.setAttribute("filter", "url(#softGlowLocal)");
      break;
    case "heart":
      shape = heartPath(params);
      shape.setAttribute("fill", fill); shape.setAttribute("stroke", stroke); shape.setAttribute("stroke-width", strokeWidth);
      shape.setAttribute("filter", "url(#softGlowLocal)");
      break;
    case "blob":
      shape = blobPath(params);
      shape.setAttribute("fill", fill); shape.setAttribute("stroke", stroke); shape.setAttribute("stroke-width", strokeWidth);
      shape.setAttribute("filter", "url(#softGlowLocal)");
      break;
    case "line":
      shape = makeSvgEl("line", { x1: params.x - params.w/2, y1: params.y, x2: params.x + params.w/2, y2: params.y, stroke, "stroke-width": strokeWidth, "stroke-linecap":"round", filter: "url(#softGlowLocal)" });
      break;
    default:
      shape = makeSvgEl("rect", { x: params.x - params.w/2, y: params.y - params.h/2, width: params.w, height: params.h, fill, stroke, "stroke-width": strokeWidth, filter: "url(#softGlowLocal)" });
  }

  // local soft glow
  const localGlow = makeSvgEl("filter", { id: "softGlowLocal" });
  localGlow.appendChild(makeSvgEl("feGaussianBlur", { in:"SourceGraphic", stdDeviation: params.blur }));
  svg.querySelector("defs").appendChild(localGlow);

  g.appendChild(shape);
  scene.appendChild(g);
  syncParamsToControls(params);
}

function polygonFromSides(n, p){
  n = Math.max(3, Math.min(24, Math.floor(n)));
  const pts = [];
  for (let i=0; i<n; i++){
    const a = (Math.PI * 2) * i / n;
    const x = p.x + Math.cos(a) * p.r;
    const y = p.y + Math.sin(a) * p.r;
    pts.push([x,y]);
  }
  return makeSvgEl("polygon", { points: pts.map(([x,y]) => `${x},${y}`).join(" ") });
}

function starPath(p){
  const pts = [];
  const n = Math.max(3, Math.floor(p.sides || 5));
  for (let i=0; i<n*2; i++){
    const a = (Math.PI * 2) * i / (n*2);
    const rad = (i % 2 === 0) ? p.r : p.inner;
    const x = p.x + Math.cos(a) * rad;
    const y = p.y + Math.sin(a) * rad;
    pts.push([x,y]);
  }
  return makeSvgEl("polygon", { points: pts.map(([x,y]) => `${x},${y}`).join(" ") });
}

function heartPath(p){
  const r = p.r;
  const path = `M ${p.x} ${p.y - r*0.3}
    C ${p.x - r} ${p.y - r*1.1}, ${p.x - r*1.6} ${p.y + r*0.2}, ${p.x} ${p.y + r}
    C ${p.x + r*1.6} ${p.y + r*0.2}, ${p.x + r} ${p.y - r*1.1}, ${p.x} ${p.y - r*0.3} Z`;
  return makeSvgEl("path", { d: path });
}

function blobPath(p){
  const rng = randSeeded(Math.floor(state.seed));
  const points = 10;
  const pts = [];
  for (let i=0; i<points; i++){
    const a = i / points * Math.PI*2;
    const rad = p.r * (0.75 + rng()*0.6);
    const x = p.x + Math.cos(a) * rad;
    const y = p.y + Math.sin(a) * rad;
    pts.push([x,y]);
  }
  // Close with smooth cubic curves
  let d = `M ${pts[0][0]} ${pts[0][1]} `;
  for (let i=1; i<pts.length; i++){
    const p0 = pts[(i-1+pts.length)%pts.length];
    const p1 = pts[i];
    const c1x = p0[0] + (p1[0]-p0[0]) * 0.3;
    const c1y = p0[1] + (p1[1]-p0[1]) * 0.3;
    const c2x = p0[0] + (p1[0]-p0[0]) * 0.7;
    const c2y = p0[1] + (p1[1]-p0[1]) * 0.7;
    d += `C ${c1x} ${c1y}, ${c2x} ${c2y}, ${p1[0]} ${p1[1]} `;
  }
  d += "Z";
  return makeSvgEl("path", { d });
}

function makeBlurFilter(blur, colour){
  const f = makeSvgEl("filter", { id: "edgeBlur"+Math.random().toString(36).slice(2) });
  const fe = makeSvgEl("feGaussianBlur", { stdDeviation: Math.max(0, blur*0.5) });
  f.appendChild(fe);
  return f;
}

function ensureGradients(colour){
  const defs = svg.querySelector("defs") || svg.insertBefore(makeSvgEl("defs"), svg.firstChild);
  // bg gradient if missing
  let bg = svg.querySelector("#bgGradient");
  if (!bg){
    bg = makeSvgEl("radialGradient", { id: "bgGradient" });
    bg.appendChild(makeSvgEl("stop", { offset: "0%", "stop-color": "rgba(255,255,255,0.04)" }));
    bg.appendChild(makeSvgEl("stop", { offset: "100%", "stop-color": "rgba(16,25,54,0.8)" }));
  }
  // radial for fill
  let rad = svg.querySelector("#rad"+colour.replace("#",""));
  if (!rad){
    rad = makeSvgEl("radialGradient", { id: "rad"+colour.replace("#","") });
    rad.appendChild(makeSvgEl("stop", { offset: "0%", "stop-color": colour, "stop-opacity":"0.9" }));
    rad.appendChild(makeSvgEl("stop", { offset: "100%", "stop-color": colour, "stop-opacity":"0.15" }));
    defs.appendChild(rad);
  }
  return { bg };
}

function syncParamsToControls(p){
  $("#inp-x").value = p.x;
  $("#inp-y").value = p.y;
  $("#inp-w").value = p.w;
  $("#inp-h").value = p.h;
  $("#inp-r").value = p.r;
  $("#inp-rot").value = p.rot;
  $("#inp-stroke").value = p.stroke;
  $("#inp-opacity").value = p.opacity;
  $("#inp-blur").value = p.blur;
  $("#inp-colour").value = p.colour;
  $("#inp-fill").value = p.fill;
  $("#inp-type").value = p.type;
  $("#inp-sides").value = p.sides ?? 6;
  $("#inp-inner").value = p.inner ?? 30;
}

function readParamsFromControls(){
  return {
    type: $("#inp-type").value,
    x: +$("#inp-x").value,
    y: +$("#inp-y").value,
    w: +$("#inp-w").value,
    h: +$("#inp-h").value,
    r: +$("#inp-r").value,
    rot: +$("#inp-rot").value,
    stroke: +$("#inp-stroke").value,
    opacity: +$("#inp-opacity").value,
    blur: +$("#inp-blur").value,
    colour: $("#inp-colour").value,
    fill: $("#inp-fill").value,
    sides: +$("#inp-sides").value,
    inner: +$("#inp-inner").value,
  };
}

function generateFromPrompt(){
  const text = $("#prompt").value.trim();
  const params = parsePrompt(text);
  render(params);
}

function randomise(){
  const rng = randSeeded(Date.now() ^ (Math.random()*1e9)|0);
  const palette = ["#9d7bff", "#5cf1ff", "#ff66c4", "#6aa8ff", "#ffd26a", "#78ffa1"];
  const types = ["circle","ellipse","rect","roundrect","triangle","polygon","star","heart","blob","line"];
  const p = {
    type: types[(rng()*types.length)|0],
    x: 120 + rng()*560,
    y: 100 + rng()*300,
    w: 100 + rng()*260,
    h: 80 + rng()*220,
    r: 40 + rng()*140,
    rot: Math.floor(rng()*360),
    stroke: 1 + rng()*5,
    opacity: 0.7 + rng()*0.3,
    blur: rng()*10,
    colour: palette[(rng()*palette.length)|0],
    fill: rng() < 0.6 ? "gradient" : "solid",
    sides: 3 + (rng()*8|0),
    inner: 20 + rng()*80
  };
  state.seed = rng()*1e9|0;
  render(p);
}

function makeVariant(base, jitterSeed){
  const r = randSeeded(jitterSeed);
  const copy = { ...base };
  copy.x = clamp(base.x + (r()*60-30), 60, 740);
  copy.y = clamp(base.y + (r()*60-30), 60, 440);
  copy.rot = (base.rot + (r()*40-20)) % 360;
  copy.r = Math.max(10, base.r * (0.85 + r()*0.3));
  copy.w = Math.max(20, base.w * (0.85 + r()*0.3));
  copy.h = Math.max(20, base.h * (0.85 + r()*0.3));
  copy.blur = Math.max(0, base.blur + (r()*6-3));
  copy.stroke = Math.max(0.5, base.stroke + (r()*2-1));
  copy.opacity = clamp(base.opacity + (r()*0.3-0.15), 0.2, 1);
  if (base.type === "polygon" || base.type === "star"){
    copy.sides = clamp(Math.round(base.sides + (r()*4-2)), 3, 24);
    copy.inner = Math.max(2, base.inner * (0.8 + r()*0.4));
  }
  // slight hue shift
  copy.colour = base.colour;
  const fillModes = ["solid","gradient","none"];
  if (r() < 0.25) copy.fill = fillModes[(r()*fillModes.length)|0];
  return copy;
}

function renderVariants(){
  const list = $("#variant-list");
  list.innerHTML = "";
  const base = state.current || parsePrompt("");
  const seedBase = Date.now() ^ (state.seed|0);
  const count = 8;
  for (let i=0; i<count; i++){
    const v = makeVariant(base, seedBase + i*1337);
    const item = document.createElement("div");
    item.className = "variant";

    // tiny preview SVG
    const thumb = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    thumb.setAttribute("width","100"); thumb.setAttribute("height","60"); thumb.setAttribute("viewBox","0 0 100 60");
    const tscene = document.createElementNS("http://www.w3.org/2000/svg", "g");
    thumb.appendChild(tscene);

    // map to thumb space
    const scaleX = 100/800, scaleY = 60/500;
    const p = {...v};
    p.x *= scaleX; p.y *= scaleY; p.r *= Math.min(scaleX, scaleY);
    p.w *= scaleX; p.h *= scaleY; p.inner *= Math.min(scaleX, scaleY);

    // simple draw to thumb
    let el;
    const fill = v.fill === "none" ? "none" : v.colour;
    const stroke = v.colour;
    switch(v.type){
      case "circle": el = makeSvgEl("circle", { cx:p.x, cy:p.y, r:p.r, fill, stroke, "stroke-width":1 }); break;
      case "ellipse": el = makeSvgEl("ellipse", { cx:p.x, cy:p.y, rx:p.w/2, ry:p.h/2, fill, stroke, "stroke-width":1 }); break;
      case "rect": el = makeSvgEl("rect", { x:p.x-p.w/2, y:p.y-p.h/2, width:p.w, height:p.h, fill, stroke, "stroke-width":1 }); break;
      case "roundrect": el = makeSvgEl("rect", { x:p.x-p.w/2, y:p.y-p.h/2, width:p.w, height:p.h, rx:6, fill, stroke, "stroke-width":1 }); break;
      case "triangle": el = polygonFromSidesThumb(3, p); el.setAttribute("fill",fill); el.setAttribute("stroke",stroke); el.setAttribute("stroke-width",1); break;
      case "polygon": el = polygonFromSidesThumb(v.sides, p); el.setAttribute("fill",fill); el.setAttribute("stroke",stroke); el.setAttribute("stroke-width",1); break;
      case "star": el = starThumb(p, v.sides); el.setAttribute("fill",fill); el.setAttribute("stroke",stroke); el.setAttribute("stroke-width",1); break;
      case "heart": el = heartThumb(p); el.setAttribute("fill",fill); el.setAttribute("stroke",stroke); el.setAttribute("stroke-width",1); break;
      case "blob": el = makeSvgEl("ellipse", { cx:p.x, cy:p.y, rx:p.w/2, ry:p.h/2, fill, stroke, "stroke-width":1 }); break;
      case "line": el = makeSvgEl("line", { x1:p.x-p.w/2, y1:p.y, x2:p.x+p.w/2, y2:p.y, stroke, "stroke-width":2, "stroke-linecap":"round" }); break;
    }
    tscene.appendChild(el);

    // text summary
    const text = document.createElement("div");
    text.innerHTML = `<div class="title">${v.type}</div>
    <div class="meta">x ${v.x|0} y ${v.y|0} r ${v.r|0} rot ${v.rot|0}</div>`;

    item.appendChild(thumb);
    item.appendChild(text);
    item.addEventListener("click", () => render(v));
    list.appendChild(item);
  }

  function polygonFromSidesThumb(n, p){
    n = Math.max(3, Math.min(24, Math.floor(n)));
    const pts = [];
    for (let i=0; i<n; i++){
      const a = (Math.PI * 2) * i / n;
      const x = p.x + Math.cos(a) * p.r;
      const y = p.y + Math.sin(a) * p.r;
      pts.push([x,y]);
    }
    return makeSvgEl("polygon", { points: pts.map(([x,y])=>`${x},${y}`).join(" ") });
  }
  function starThumb(p, n=5){
    const pts = [];
    for (let i=0; i<n*2; i++){
      const a = (Math.PI*2) * i/(n*2);
      const rad = (i%2===0)? p.r : p.inner;
      const x = p.x + Math.cos(a)*rad;
      const y = p.y + Math.sin(a)*rad;
      pts.push([x,y]);
    }
    return makeSvgEl("polygon", { points: pts.map(([x,y])=>`${x},${y}`).join(" ") });
  }
  function heartThumb(p){
    const r = p.r;
    const d = `M ${p.x} ${p.y - r*0.3}
      C ${p.x - r} ${p.y - r*1.1}, ${p.x - r*1.6} ${p.y + r*0.2}, ${p.x} ${p.y + r}
      C ${p.x + r*1.6} ${p.y + r*0.2}, ${p.x + r} ${p.y - r*1.1}, ${p.x} ${p.y - r*0.3} Z`;
    return makeSvgEl("path", { d });
  }
}

function applyFromControls(){
  const p = readParamsFromControls();
  render(p);
}

function downloadSVG(){
  const serializer = new XMLSerializer();
  const cloned = svg.cloneNode(true);
  // remove previews of variants if any defs added by them
  const xml = serializer.serializeToString(cloned);
  const blob = new Blob([xml], { type: "image/svg+xml;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  triggerDownload(url, "shape-builder-by-swc.svg");
}

function downloadPNG(){
  const serializer = new XMLSerializer();
  const xml = serializer.serializeToString(svg);
  const svg64 = btoa(unescape(encodeURIComponent(xml)));
  const image64 = "data:image/svg+xml;base64," + svg64;
  const img = new Image();
  img.onload = function(){
    const canvas = document.createElement("canvas");
    canvas.width = svg.viewBox.baseVal.width || svg.clientWidth;
    canvas.height = svg.viewBox.baseVal.height || svg.clientHeight;
    const ctx = canvas.getContext("2d");
    ctx.drawImage(img, 0, 0);
    canvas.toBlob(function(blob){
      const url = URL.createObjectURL(blob);
      triggerDownload(url, "shape-builder-by-swc.png");
    });
  };
  img.src = image64;
}

function triggerDownload(url, filename){
  const a = document.createElement("a");
  a.href = url; a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function bind(){
  $("#btn-generate").addEventListener("click", generateFromPrompt);
  $("#btn-apply").addEventListener("click", applyFromControls);
  $("#btn-random").addEventListener("click", randomise);
  $("#btn-variants").addEventListener("click", renderVariants);
  $("#btn-download-svg").addEventListener("click", downloadSVG);
  $("#btn-download-png").addEventListener("click", downloadPNG);
  $("#btn-clear").addEventListener("click", () => { clearScene(); state.current = null; });
  // Enter to generate
  $("#prompt").addEventListener("keydown", e => {
    if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) generateFromPrompt();
  });
}

bind();
randomise(); // initial fun

// Centre shape
;(() => {
  const field = id => document.getElementById(id);
  const control = field('toolExtra');
  control.addEventListener('click', () => {
    const box = document.querySelector('svg[viewBox]')?.viewBox.baseVal;
    if (!box) return;
    field('inp-x').value = Math.round(box.x + box.width / 2);
    field('inp-y').value = Math.round(box.y + box.height / 2);
    field('btn-apply').click();
  });
})();
