/* Isometric icon generator — core (v7).
   Artwork is authored in isometric space (u, v, w), projected at 30°, fitted and flattened so
   every emitted SVG is one coordinate space. Motion is SMIL. Rotation is never a 2-D screen
   rotate: rotating parts are re-projected per pose and morphed (<animate attributeName="d">),
   so a clock hand stays on its dial and a beam tilts inside the isometric plane. */

var C = Math.cos(Math.PI / 6);
function P(u, v, w) { w = w || 0; return [(u - v) * C, (u + v) / 2 - w]; }
function round(n) { return Math.round(n * 100) / 100; }

/* ---------- palette ---------- */
var FAM = {
  blue:   { l:{face:'#f3f7fc',mid:'#dbe8f7',shade:'#b0cbea',stroke:'#3c76b9',detail:'#357ac9',active:'#4d8acf'},
            d:{face:'#313f55',mid:'#3e5271',shade:'#4c688c',stroke:'#8bbaee',detail:'#80b7f3',active:'#75a6dd'} },
  violet: { l:{face:'#f7f5fc',mid:'#e9e4f6',shade:'#cdc1ea',stroke:'#7861b9',detail:'#8060c9',active:'#8f73cf'},
            d:{face:'#393a54',mid:'#4e4a6f',shade:'#645b8a',stroke:'#b5a3eb',detail:'#b49aef',active:'#a38dd9'} },
  teal:   { l:{face:'#f2f8f8',mid:'#d9ebeb',shade:'#a8d2d2',stroke:'#2b8588',detail:'#208c8c',active:'#3b9a9a'},
            d:{face:'#2e414e',mid:'#385862',shade:'#437078',stroke:'#7ac7cb',detail:'#6bc7c7',active:'#62b4b6'} },
  amber:  { l:{face:'#fbf7f2',mid:'#f0e3cd',shade:'#e5ccaa',stroke:'#a97935',detail:'#bd7d24',active:'#c58d3e'},
            d:{face:'#413f40',mid:'#5d5448',shade:'#7a6950',stroke:'#ddbb85',detail:'#e6b86f',active:'#cfa768'} }
};
var STATES = ['light', 'dark', 'light-active', 'dark-active'];
function pal(family, state) {
  var isDark = state.indexOf('dark') === 0, act = state.indexOf('active') > -1;
  var b = FAM[family][isDark ? 'd' : 'l'];
  return { face: act ? b.active : b.face, mid:b.mid, shade:b.shade, stroke:b.stroke,
           detail: act ? (isDark ? '#111722' : '#ffffff') : b.detail, mark:b.detail, plate:b.face,
           none:'none', white: isDark ? '#e8edf5' : '#ffffff', ink: isDark ? '#0b0f16' : '#2a3442',
           /* card: a moving sheet / dial / paper. Light = the face tint; dark = a light tint so it
              never sinks into the body it moves against. */
           card: isDark ? (act ? '#e8edf5' : { blue:'#c9dbf1', violet:'#d8cff3', teal:'#c5e3e3', amber:'#efdcbc' }[family]) : b.face,
           hot: isDark ? '#ef8a70' : '#c4462d', go: isDark ? '#74c78d' : '#378a52',
           /* gold: money. Only coins use it, in every family, so cash reads the same everywhere. */
           gold: isDark ? '#e9c05a' : '#dcae3c', goldEdge: isDark ? '#b8893a' : '#a97d22' };
}

/* ---------- primitives ---------- */
function poly(pts, fill, stroke, w, o) { return Object.assign({ t:'poly', pts:pts, fill:fill||'face', stroke:stroke===undefined?'stroke':stroke, w:w||1.7 }, o||{}); }
function line(pts, stroke, w, o) { return Object.assign({ t:'line', pts:pts, stroke:stroke||'detail', w:w||2.2 }, o||{}); }
function dot(p, r, fill, o) { return Object.assign({ t:'circ', c:p, r:r, fill:fill||'detail', stroke:null, w:0 }, o||{}); }
function circ(p, r, fill, stroke, w, o) { return Object.assign({ t:'circ', c:p, r:r, fill:fill||'none', stroke:stroke||'detail', w:w||2.4 }, o||{}); }
function ring(p, r, stroke, w, o) { return Object.assign({ t:'ring', c:p, rx:1.2247*r, ry:0.7071*r, stroke:stroke||'detail', w:w||2.2 }, o||{}); }
function G(cls, ch, o) { return Object.assign({ t:'g', cls:cls, ch:[].concat(ch) }, o||{}); }
function cyl(u, v, w0, r, h, o) {
  return Object.assign({ t:'cyl', top:P(u,v,w0+h), bot:P(u,v,w0), rx:1.2247*r, ry:0.7071*r, side:'mid', face:'face' }, o||{});
}
/* a box whose corners may pass through a 3-D transform before projection (tilting arms, beams) */
function boxT(u0, v0, w0, du, dv, dw, tf, o) {
  o = o || {}; var u1=u0+du, v1=v0+dv, w1=w0+dw;
  function Q(u, v, w) { var q = tf ? tf(u, v, w) : [u, v, w]; return P(q[0], q[1], q[2]); }
  return [
    poly([Q(u0,v1,w1),Q(u1,v1,w1),Q(u1,v1,w0),Q(u0,v1,w0)], o.left||'mid', o.stroke, o.w),
    poly([Q(u1,v0,w1),Q(u1,v1,w1),Q(u1,v1,w0),Q(u1,v0,w0)], o.right||'shade', o.stroke, o.w),
    poly([Q(u0,v0,w1),Q(u1,v0,w1),Q(u1,v1,w1),Q(u0,v1,w1)], o.top||'face', o.stroke, o.w)
  ];
}
function box(u0, v0, w0, du, dv, dw, o) { return boxT(u0, v0, w0, du, dv, dw, null, o); }
/* a box under a LARGE rotation: all six faces are emitted in a fixed order so poses can morph;
   faces turned away from the viewer collapse to a point (butt caps: nothing renders). */
function boxR(u0, v0, w0, du, dv, dw, tf, o) {
  o = o || {}; var u1=u0+du, v1=v0+dv, w1=w0+dw, o3 = tf(0, 0, 0);
  var F = [
    [[0,1,0],  [[u0,v1,w1],[u1,v1,w1],[u1,v1,w0],[u0,v1,w0]], o.left||'mid'],
    [[1,0,0],  [[u1,v0,w1],[u1,v1,w1],[u1,v1,w0],[u1,v0,w0]], o.right||'shade'],
    [[0,0,1],  [[u0,v0,w1],[u1,v0,w1],[u1,v1,w1],[u0,v1,w1]], o.top||'face'],
    [[0,-1,0], [[u0,v0,w1],[u1,v0,w1],[u1,v0,w0],[u0,v0,w0]], o.left||'mid'],
    [[-1,0,0], [[u0,v0,w1],[u0,v1,w1],[u0,v1,w0],[u0,v0,w0]], o.right||'shade'],
    [[0,0,-1], [[u0,v0,w0],[u1,v0,w0],[u1,v1,w0],[u0,v1,w0]], o.top||'face']];
  return F.map(function (f) {
    var n = tf(f[0][0], f[0][1], f[0][2]); n = [n[0]-o3[0], n[1]-o3[1], n[2]-o3[2]];
    var q = f[1].map(function (p) { var t = tf(p[0], p[1], p[2]); return P(t[0], t[1], t[2]); });
    if (n[0]+n[1]+n[2] <= 0.02) { var cx = (q[0][0]+q[2][0])/2, cy = (q[0][1]+q[2][1])/2; q = [[cx,cy],[cx,cy],[cx,cy],[cx,cy]]; }
    return poly(q, f[2], o.stroke, o.w);
  });
}
/* the part of a box that lies outside a body, along one axis: what is still visible while the
   box enters (or leaves) a volume through that face. Collapses to a point when fully inside. */
function clipBox(u0, v0, w0, du, dv, dw, axis, lo, hi, o) {
  var s = { u:[u0, du], v:[v0, dv], w:[w0, dw] }, r = s[axis], a = Math.max(r[0], lo), b = Math.min(r[0] + r[1], hi);
  if (b - a < 0.05) { var p = Math.min(Math.max(r[0], lo), hi); s[axis] = [p, 0]; s.u = [s.u[0], axis === 'u' ? 0 : 0]; s.v = [s.v[0], 0]; s.w = [s.w[0], 0]; s[axis] = [p, 0]; }
  else s[axis] = [a, b - a];
  return box(s.u[0], s.v[0], s.w[0], s.u[1], s.v[1], s.w[1], o);
}
/* a rect on the +u face clipped to w >= lo (marks riding on a box that is entering a slot) */
function clipRectU(v0, v1, w0, w1, lo, u, fill) { var a = Math.max(w0, lo), b = Math.max(w1, lo); return onU([[v0, a], [v1, a], [v1, b], [v0, b]], u, fill); }
function cube(u, v, w0, s, h, o) { return box(u, v, w0, s, s, h === undefined ? s : h, o); }
function solid(c) { return { top:c, left:c, right:c }; }          // one-colour box (tokens, marks)
function stepU(n) { return [n * C, n / 2]; }
function stepV(n) { return [-n * C, n / 2]; }
function rotU(cv, cw, deg) { var a = deg*Math.PI/180, c = Math.cos(a), s = Math.sin(a);
  return function (u, v, w) { var dv = v-cv, dw = w-cw; return [u, cv + dv*c - dw*s, cw + dv*s + dw*c]; }; }
function rotW(cu, cv, deg) { var a = deg*Math.PI/180, c = Math.cos(a), s = Math.sin(a);
  return function (u, v, w) { var du = u-cu, dv = v-cv; return [cu + du*c - dv*s, cv + du*s + dv*c, w]; }; }

/* ---------- flat marks on a plane ----------
   profiles are 2-D; onU puts a (v,w) profile on the plane u = const (the right-hand face),
   onV a (u,w) profile on v = const (the left-hand face), onW a (u,v) profile on w = const (top). */
function onU(pr, u, fill, stroke, w) { return poly(pr.map(function (p) { return P(u, p[0], p[1]); }), fill, stroke === undefined ? null : stroke, w); }
function onV(pr, v, fill, stroke, w) { return poly(pr.map(function (p) { return P(p[0], v, p[1]); }), fill, stroke === undefined ? null : stroke, w); }
function onW(pr, w0, fill, stroke, w) { return poly(pr.map(function (p) { return P(p[0], p[1], w0); }), fill, stroke === undefined ? null : stroke, w); }
/* thin upright plate facing +u: back copy in shade, front in fill */
function plateU(pr, u, d, fill) { return [onU(pr, u - d, 'shade', 'stroke'), onU(pr, u, fill, 'stroke')]; }
/* thin flat plate lying on the ground */
function plateW(pr, w0, t, fill) { return [onW(pr, w0, 'shade', 'stroke'), onW(pr, w0 + t, fill, 'stroke')]; }

/* ---------- extruded profile lying flat (hex nut, wedge) ---------- */
function polyArea(pts) { var a = 0; for (var i = 0; i < pts.length; i++) { var b = pts[(i+1) % pts.length]; a += pts[i][0]*b[1] - b[0]*pts[i][1]; } return a / 2; }
function prism(profile, w0, h, o) {
  o = o || {};
  var pr = polyArea(profile) < 0 ? profile.slice().reverse() : profile.slice(), out = [], w1 = w0 + h, walls = [];
  for (var i = 0; i < pr.length; i++) {
    var A = pr[i], B = pr[(i+1) % pr.length], nu = B[1]-A[1], nv = -(B[0]-A[0]);
    if (nu + nv <= 0) continue;
    walls.push({ quad:[P(A[0],A[1],w1), P(B[0],B[1],w1), P(B[0],B[1],w0), P(A[0],A[1],w0)],
                 depth:(A[0]+A[1]+B[0]+B[1])/4, fill: nv > nu ? (o.left || 'mid') : (o.right || 'shade') });
  }
  walls.sort(function (a, b) { return a.depth - b.depth; });
  walls.forEach(function (w) { out.push(poly(w.quad, w.fill)); });
  out.push(poly(pr.map(function (p) { return P(p[0], p[1], w1); }), o.top || 'face'));
  return out;
}

/* ---------- 2-D profiles (centred on origin) ---------- */
function circleP(r, n, cx, cy) { n = n || 24; cx = cx || 0; cy = cy || 0; var p = [];
  for (var i = 0; i < n; i++) { var a = i/n*Math.PI*2; p.push([cx + r*Math.cos(a), cy + r*Math.sin(a)]); } return p; }
function rectP(w, h, cx, cy) { cx = cx || 0; cy = cy || 0; return [[cx-w/2, cy-h/2], [cx+w/2, cy-h/2], [cx+w/2, cy+h/2], [cx-w/2, cy+h/2]]; }
function hexP(r) { return circleP(r, 6); }
function gearP(r, teeth, depth) { var p = [], n = teeth * 4;
  for (var i = 0; i < n; i++) { var a = i/n*Math.PI*2, k = Math.floor(i/2) % 2, rr = r + (k ? depth : -depth); p.push([rr*Math.cos(a), rr*Math.sin(a)]); } return p; }
function arrowP(len, shaft, head, headLen) { var t = len/2, s = shaft/2, hh = head/2;
  return [[-t, -s], [t-headLen, -s], [t-headLen, -hh], [t, 0], [t-headLen, hh], [t-headLen, s], [-t, s]]; }
function rot2(pr, deg, cx, cy) { cx = cx || 0; cy = cy || 0; var a = deg*Math.PI/180, c = Math.cos(a), s = Math.sin(a);
  return pr.map(function (p) { var x = p[0]-cx, y = p[1]-cy; return [cx + x*c - y*s, cy + x*s + y*c]; }); }
function shift2(pr, dx, dy) { return pr.map(function (p) { return [p[0]+dx, p[1]+dy]; }); }
function thickPath(pts, t) {
  var h = t/2, L = [], Rt = [];
  function nrm(a, b) { var dx = b[0]-a[0], dy = b[1]-a[1], m = Math.hypot(dx, dy) || 1; return [dx/m, dy/m]; }
  for (var i = 0; i < pts.length; i++) {
    var d0 = i > 0 ? nrm(pts[i-1], pts[i]) : null, d1 = i < pts.length-1 ? nrm(pts[i], pts[i+1]) : null, n, k = 1;
    if (!d0) n = [-d1[1], d1[0]]; else if (!d1) n = [-d0[1], d0[0]];
    else { var mx = d0[0]+d1[0], my = d0[1]+d1[1], mm = Math.hypot(mx, my) || 1; n = [-my/mm, mx/mm];
      var c = n[0]*(-d1[1]) + n[1]*d1[0]; k = Math.min(3, 1/Math.max(0.35, Math.abs(c))); }
    L.push([pts[i][0] + n[0]*h*k, pts[i][1] + n[1]*h*k]); Rt.push([pts[i][0] - n[0]*h*k, pts[i][1] - n[1]*h*k]);
  }
  return L.concat(Rt.reverse());
}

/* ---------- morph: a group whose geometry is re-drawn per pose ----------
   fn(param) must return a FLAT list of poly / line / circ with identical structure for every
   param. Pose 0 is the still. k are keyTimes for the poses. */
function morph(cls, fn, params, k, o) {
  var poses = params.map(fn);
  return Object.assign(G(cls, poses[0]), { alts: poses.slice(1), mk: k }, o || {});
}

/* ---------- fit to one flat coordinate space ---------- */
function walk(sh, fn) { sh.forEach(function (s) { if (s.t === 'g') { walk(s.ch, fn); (s.alts || []).forEach(function (a) { walk(a, fn); }); } else fn(s); }); }
function walkG(sh, fn) { sh.forEach(function (s) { if (s.t === 'g') { fn(s); walkG(s.ch, fn); } }); }
function countShapes(shapes) { var n = 0; shapes.forEach(function (s) { if (s.t === 'g') n += countShapes(s.ch); else if (!s.hidden) n++; }); return n; }
function bbox(shapes) {
  var b = [1e9, 1e9, -1e9, -1e9];
  function add(x, y) { if (x<b[0]) b[0]=x; if (y<b[1]) b[1]=y; if (x>b[2]) b[2]=x; if (y>b[3]) b[3]=y; }
  walk(shapes, function (s) {
    if (s.pts) s.pts.forEach(function (p) { add(p[0], p[1]); });
    if (s.t === 'cyl') { add(s.top[0]-s.rx, s.top[1]-s.ry); add(s.top[0]+s.rx, s.bot[1]+s.ry); }
    if (s.t === 'ring') { add(s.c[0]-s.rx, s.c[1]-s.ry); add(s.c[0]+s.rx, s.c[1]+s.ry); }
    if (s.t === 'circ') { add(s.c[0]-s.r, s.c[1]-s.r); add(s.c[0]+s.r, s.c[1]+s.r); }
  });
  return b;
}
function fit(shapes, target) {
  var b = bbox(shapes), s = target / Math.max(b[2]-b[0], b[3]-b[1]);
  var dx = -(b[0]+b[2])/2*s, dy = -(b[1]+b[3])/2*s, T = function (p) { return [round(p[0]*s+dx), round(p[1]*s+dy)]; };
  walk(shapes, function (o) {
    if (o.pts) o.pts = o.pts.map(T);
    if (o.t === 'cyl') { o.top = T(o.top); o.bot = T(o.bot); o.rx = round(o.rx*s); o.ry = round(o.ry*s); }
    if (o.t === 'ring') { o.c = T(o.c); o.rx = round(o.rx*s); o.ry = round(o.ry*s); }
    if (o.t === 'circ') { o.c = T(o.c); o.r = round(o.r*s); }
  });
  walkG(shapes, function (g) { if (g.path) g.path = g.path.map(T); });
  return s;
}
function shiftAll(shapes, dx, dy) {
  var T = function (p) { return [round(p[0]+dx), round(p[1]+dy)]; };
  walk(shapes, function (o) {
    if (o.pts) o.pts = o.pts.map(T);
    if (o.t === 'cyl') { o.top = T(o.top); o.bot = T(o.bot); }
    if (o.t === 'ring' || o.t === 'circ') o.c = T(o.c);
  });
  walkG(shapes, function (g) { if (g.path) g.path = g.path.map(T); });
}
function motionBBox(shapes, S) {
  var b = bbox(shapes).slice();
  function acc(x0, y0, x1, y1) { if (x0<b[0]) b[0]=x0; if (y0<b[1]) b[1]=y0; if (x1>b[2]) b[2]=x1; if (y1>b[3]) b[3]=y1; }
  walkG(shapes, function (g) {
    if (!g.anim) return;
    var gb = bbox([g]);
    g.anim.forEach(function (a) {
      if (a.t === 'T') a.v.forEach(function (v) { var dx = a.raw ? v[0] : v[0]*S, dy = a.raw ? v[1] : v[1]*S; acc(gb[0]+dx, gb[1]+dy, gb[2]+dx, gb[3]+dy); });
      if (a.t === 'S') { var m = Math.max.apply(null, a.v), cx = (gb[0]+gb[2])/2, cy = (gb[1]+gb[3])/2;
        acc(cx+(gb[0]-cx)*m, cy+(gb[1]-cy)*m, cx+(gb[2]-cx)*m, cy+(gb[3]-cy)*m); }
    });
  });
  return b;
}
function pathD(pts, close) { return pts.map(function (p, i) { return (i ? 'L' : 'M') + p[0] + ' ' + p[1]; }).join('') + (close ? 'Z' : ''); }
function plen(pts) { var L = 0; for (var i=1;i<pts.length;i++) L += Math.hypot(pts[i][0]-pts[i-1][0], pts[i][1]-pts[i-1][1]); return round(L); }

/* ---------- motion vocabulary (SMIL) ---------- */
var DUR = '3.6s', EASE = '.45 0 .25 1';
function tr(v, o) { return Object.assign({ t:'T', v:v }, o || {}); }          // translate, world units
function trr(v, o) { return Object.assign({ t:'T', v:v, raw:true }, o || {}); } // translate, px
function op(v, o) { return Object.assign({ t:'A', attr:'opacity', v:v }, o || {}); }
function scA(v, o) { return Object.assign({ t:'S', v:v }, o || {}); }
var BEAT = [0.3, 1, 0.45, 0.3], BEATK = [0, 0.45, 0.72, 1];
function timing(a, k) {
  return ' dur="' + (a.dur || DUR) + '" repeatCount="indefinite"' + (a.begin ? ' begin="' + a.begin + '"' : '') +
    (k ? ' keyTimes="' + k.join(';') + '"' : '') +
    (k ? (a.linear ? ' calcMode="linear"' : ' calcMode="spline" keySplines="' + k.slice(1).map(function () { return EASE; }).join(';') + '"') : '');
}
function animEl(a, S) {
  var common = timing(a, a.k);
  if (a.t === 'T') return '<animateTransform attributeName="transform" type="translate" values="' +
    a.v.map(function (v) { return a.raw ? (round(v[0]) + ' ' + round(v[1])) : (round(v[0]*S) + ' ' + round(v[1]*S)); }).join(';') + '"' + common + '/>';
  if (a.t === 'S') return '<animateTransform attributeName="transform" type="scale" values="' + a.v.join(';') + '"' + common + '/>';
  return '<animate attributeName="' + a.attr + '" values="' + a.v.join(';') + '"' + common + '/>';
}
/* shared moves */
function travel(vec, o) { o = o || {}; return [tr([[0,0], vec], Object.assign({k:[0,1]}, o)), op([0,1,1,0], Object.assign({k:[0,0.12,0.8,1], linear:true}, o))]; }
function lift(dy, k, o) { return [tr([[0,0],[0,-dy],[0,-dy],[0,0],[0,0]], Object.assign({k:k||[0,0.25,0.55,0.8,1]}, o||{}))]; }
function press(dy, k, o) { return [tr([[0,0],[0,0],[0,dy],[0,0],[0,0]], Object.assign({k:k||[0,0.3,0.4,0.55,1]}, o||{}))]; }
function dropIn(h, k, o) { k = k || [0,0.4,0.8,1]; o = o || {};
  return [tr([[0,-h],[0,0],[0,0],[0,0]], Object.assign({k:k}, o)), op([0,1,1,0], Object.assign({k:k, linear:true}, o))]; }
function blink(o) { return [op(BEAT, Object.assign({k:BEATK}, o||{}))]; }

/* ---------- emit ---------- */
function dash(s) { return s.dashed ? ' stroke-dasharray="5 4"' : ''; }
function morphEl(s, alts, g) {
  var all = [s].concat(alts), common = timing(g, g.mk);
  if (s.t === 'poly' || s.t === 'line') return '<animate attributeName="d" values="' + all.map(function (a) { return pathD(a.pts, s.t === 'poly'); }).join(';') + '"' + common + '/>';
  if (s.t === 'circ') return ['cx','cy','r'].map(function (att, i) {
    return '<animate attributeName="' + att + '" values="' + all.map(function (a) { return i === 2 ? a.r : a.c[i]; }).join(';') + '"' + common + '/>'; }).join('');
  return '';
}
function one(s, p, inner) {
  inner = inner || '';
  var close = function (tag) { return inner ? '>' + inner + '</' + tag + '>' : '/>'; };
  if (s.t === 'poly') return '<path d="' + pathD(s.pts, true) + '" fill="' + p[s.fill] + '"' +
    (s.stroke ? ' stroke="' + p[s.stroke] + '" stroke-width="' + s.w + '"' : '') + ' stroke-linejoin="round"' + dash(s) + close('path');
  if (s.t === 'line') return '<path d="' + pathD(s.pts, false) + '" fill="none" stroke="' + p[s.stroke] + '" stroke-width="' + s.w +
    '" stroke-linecap="round" stroke-linejoin="round"' + (s.measure ? ' stroke-dasharray="' + plen(s.pts) + '"' : dash(s)) + close('path');
  if (s.t === 'circ') return '<circle cx="' + s.c[0] + '" cy="' + s.c[1] + '" r="' + s.r + '" fill="' + p[s.fill] + '"' +
    (s.stroke ? ' stroke="' + p[s.stroke] + '" stroke-width="' + s.w + '"' : '') + close('circle');
  if (s.t === 'ring') return '<ellipse cx="' + s.c[0] + '" cy="' + s.c[1] + '" rx="' + s.rx + '" ry="' + s.ry + '" fill="none" stroke="' + p[s.stroke] + '" stroke-width="' + s.w + '"' + dash(s) + close('ellipse');
  if (s.t === 'cyl') {
    var tx=s.top[0], ty=s.top[1], bx=s.bot[0], by=s.bot[1];
    var side = 'M' + (tx-s.rx) + ' ' + ty + 'A' + s.rx + ' ' + s.ry + ' 0 0 0 ' + (tx+s.rx) + ' ' + ty + 'L' + (bx+s.rx) + ' ' + by + 'A' + s.rx + ' ' + s.ry + ' 0 0 1 ' + (bx-s.rx) + ' ' + by + 'Z';
    return '<path d="' + side + '" fill="' + p[s.side] + '" stroke="' + p.stroke + '" stroke-width="1.7" stroke-linejoin="round"/>' +
           '<ellipse cx="' + tx + '" cy="' + ty + '" rx="' + s.rx + '" ry="' + s.ry + '" fill="' + p[s.face] + '" stroke="' + p.stroke + '" stroke-width="1.7"/>';
  }
  return '';
}
function emit(shapes, p, animated, S) {
  return shapes.filter(function (s) { return !s.hidden && (animated || !s.motionOnly); }).map(function (s) {
    if (s.t !== 'g') return one(s, p);
    var kids = (animated && s.alts)
      ? s.ch.map(function (c, i) { return one(c, p, morphEl(c, s.alts.map(function (a) { return a[i]; }), s)); }).join('')
      : emit(s.ch, p, animated, S);
    if (!animated || !s.anim) return '<g>' + kids + '</g>';
    var sc = s.anim.filter(function (a) { return a.t === 'S'; }), rest = s.anim.filter(function (a) { return a.t !== 'S'; }), inner = kids;
    if (sc.length && s.origin) {
      inner = '<g transform="translate(' + s.origin[0] + ' ' + s.origin[1] + ')"><g>' + sc.map(function (a) { return animEl(a, S); }).join('') +
        '<g transform="translate(' + (-s.origin[0]) + ' ' + (-s.origin[1]) + ')">' + kids + '</g></g></g>';
    }
    return '<g>' + rest.map(function (a) { return animEl(a, S); }).join('') + inner + '</g>';
  }).join('');
}

/* ---------- build ---------- */
var ICONS = {}, ANIM = {};
var FRAME = 122;
function layout(id, target) {
  var def = ICONS[id], shapes = def.build(), measures = {};
  var scale = fit(shapes, target);
  walk(shapes, function (s) { if (s.measure) measures[s.measure] = plen(s.pts); });
  var x = { scale:scale, m:measures, find:function (c) { var r = null; walkG(shapes, function (g) { if (g.cls === c) r = g; }); return r; } };
  if (ANIM[id]) {
    var map = ANIM[id](x);
    walkG(shapes, function (g) { if (g.cls && map[g.cls]) g.anim = map[g.cls]; });
    var groups = [];
    walkG(shapes, function (g) { if (g.anim) groups.push(g); });
    /* unfilled pulse rings are motion, not substance: keep them out of the still */
    var motion = groups.filter(function (g) {
      var only = []; (function k(list) { list.forEach(function (s) { if (s.t === 'g') k(s.ch); else if (!s.hidden) only.push(s); }); })(g.ch);
      return only.length > 0 && only.every(function (s) { return s.t === 'ring'; });
    });
    var stripped = 0; motion.forEach(function (g) { stripped += countShapes(g.ch); });
    if (countShapes(shapes) - stripped >= 2) motion.forEach(function (g) { g.motionOnly = true; });
  }
  var mb = motionBBox(shapes, scale);
  shiftAll(shapes, -(mb[0]+mb[2])/2, -(mb[1]+mb[3])/2);
  walkG(shapes, function (g) { if (g.center) { var b = bbox([g]); g.origin = [round((b[0]+b[2])/2), round((b[1]+b[3])/2)]; } });
  return { shapes:shapes, scale:scale, span:Math.max(mb[2]-mb[0], mb[3]-mb[1]) };
}
function buildIcon(id, state, animated) {
  var def = ICONS[id], p = pal(def.family, state), target = def.size || 100, L = layout(id, target);
  for (var i = 0; i < 4 && L.span > FRAME; i++) { target = target * (FRAME / L.span) * 0.995; L = layout(id, target); }
  return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="-65 -65 130 130" width="256" height="256" role="img" aria-label="' + def.label + '">' +
    '<title>' + def.label + '</title><g>' + emit(L.shapes, p, animated, L.scale) + '</g></svg>';
}
function buildAll(states) {
  var out = {};
  Object.keys(ICONS).forEach(function (id) {
    (states || STATES).forEach(function (st) {
      out['icons/clean/' + st + '/' + id + '.svg'] = buildIcon(id, st, false);
      out['icons/animated/' + st + '/' + id + '.svg'] = buildIcon(id, st, true);
    });
  });
  return out;
}
