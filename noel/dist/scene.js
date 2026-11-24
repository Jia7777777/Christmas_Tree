(() => {
  'use strict';
  const canvas = document.querySelector('#particles');
  const visual = document.querySelector('#visual');
  const sky = document.querySelector('#sky-dust');
  const skyContext = sky.getContext('2d');
  const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const tau = Math.PI * 2;
  let seed = 72125;
  function random() {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  const between = (a, b) => a + random() * (b - a);
  const scatter = () => random() + random() + random() - 1.5;
  const values = [];
  const compact = window.matchMedia('(max-width: 650px)').matches;
  const density = compact ? 0.72 : 1;

  // A shared set of particles makes both silhouettes and their transition.
  function add(x, y, z, hue, size, light, kind = 0) {
    const ring = kind === 2 || (kind !== 3 && random() < .12);
    const a = random() * tau;
    let px, py, pz;
    if (ring) {
      const band = random() < .76 ? between(.97, 1.21) : between(1.24, 1.35);
      const r = band + .008 * Math.sin(120 * band);
      const u = Math.cos(a) * r;
      const v = Math.sin(a) * r;
      px = u * .96 + v * .085;
      py = u * .28 - v * .32 + scatter() * .010;
      pz = v * .944 - u * .12;
    } else {
      const vertical = between(-1, 1);
      const lat = Math.asin(vertical);
      const r = .76 + scatter() * .019;
      const latitude = lat + .03 * Math.sin(a * 3 + lat * 8);
      const band = .5 + .5 * Math.sin(latitude * 41 + 1.2 * Math.cos(a * 2));
      px = Math.cos(lat) * Math.cos(a) * r;
      py = vertical * r;
      pz = Math.cos(lat) * Math.sin(a) * r;
      light *= .85 + .25 * band;
    }
    values.push(x,y,z,px,py,pz,hue,size,light,random()*tau,kind);
  }
  // Airy boughs share a tapered silhouette with the surrounding garland.
  for (let i=0; i<15300*density; i++) {
    const t = Math.pow(random(),.68);
    const a = random() * tau;
    const tier = (t * 7.15 + .10*Math.sin(3*a) + .065*Math.cos(5*a+t*4)) % 1;
    const edge = .095 + .575 * Math.pow(t,1.12);
    const branch = .67 + .33 * Math.pow(Math.abs(tier),1.3);
    const r = edge * branch * (.30+.70*Math.sqrt(random())) + scatter()*.041*t;
    const light = between(.38,.88) * (.63+.42*tier);
    add(r*Math.cos(a), .86-1.65*t+scatter()*.034, r*Math.sin(a), between(.04,.62), between(1.15,3.35), light);
  }
  for (let i=0; i<11800*density; i++) {
    const t = Math.pow(random(),.78);
    const strand = random();
    const a = -1.18 + t*tau*4.68 + (strand>.84?.16:-.02) + scatter()*.20;
    const fuzz = strand < .50 ? .037 : .116;
    const r = (.026 + .737*Math.pow(t,1.15))*(1+.036*Math.sin(a*2+t*7)) + scatter()*fuzz*(.18+t);
    const y = .94-1.71*t + scatter()*fuzz*(.24+t);
    add(r*Math.cos(a), y, r*Math.sin(a),between(.11,.75),between(1.2,3.9),between(.58,1.13),1);
  }
  // The snow at the foot of the tree becomes the planet's outer rings.
  for (let i=0; i<7700*density; i++) {
    const a=random()*tau, arm=Math.floor(random()*4);
    const r=random()<.46?.59+.12*arm+.035*Math.sin(a*1.6)+scatter()*.046:.56+.60*Math.pow(random(),.84);
    const ripple=.019*Math.sin(a*2+arm+r*20);
    const theta=a+r*2.2+arm;
    add(r*Math.cos(theta),-.82+ripple+scatter()*.012+(r-.7)*.025,r*Math.sin(theta),
      between(.08,.74),between(.9,2.5),(1-Math.max(0,(r-.58)/1.05))*between(.27,.88),2);
  }
  // Upright heart, built from its parametric outline and softly filled interior.
  for (let i=0; i<1350*density; i++) {
    const a=random()*tau, shell=random()<.32, r=shell?between(.92,1):Math.sqrt(random());
    const x=16*Math.pow(Math.sin(a),3);
    const y=13*Math.cos(a)-5*Math.cos(2*a)-2*Math.cos(3*a)-Math.cos(4*a);
    add(x*.0062*r,.999+y*.0056*r,scatter()*.023,between(.76,1),between(1.25,3.2),shell?between(.74,1.18):between(.45,.82),3);
  }
  const particles = new Float32Array(values);
  const stride = 11;
  const count = particles.length/stride;
  let width=1,height=1,scale=1,cx=0,cy=0,pixelRatio=1;
  let target=0,morph=0,rotation=.12,manualAngle=0,displayAngle=0;
  let morphFrom=0,morphStarted=0;
  const morphDurationMs=220;
  let clock=0,lastFrame=0,frame=0;
  let gl=canvas.getContext('webgl',{alpha:true,antialias:false,depth:false,premultipliedAlpha:true,powerPreference:'low-power'});
  let fallback = null;
  let uniforms = {};
  let bloomCount = 0;
  const vertex = `
    attribute vec3 aTree, aPlanet;
    attribute vec4 aStyle;
    attribute float aKind;
    uniform vec2 uView,uCenter;
    uniform float uScale,uDpr,uAngle,uMorph,uTime,uBloom;
    varying vec3 vColor;
    varying float vAlpha,vFlare;
    void main(){
      float m=uMorph;
      float a=uAngle;
      vec3 tr=aTree;
      if (aKind<2.5) tr.xz=mat2(cos(a),-sin(a),sin(a),cos(a))*tr.xz;
      vec3 pl=aPlanet;
      if (length(pl) < .86) {
        pl.xz=mat2(cos(a*.86),-sin(a*.86),sin(a*.86),cos(a*.86))*pl.xz;
      } else {
        float wob=.13*sin(a*.7);
        pl.xy=mat2(cos(wob),-sin(wob),sin(wob),cos(wob))*pl.xy;
      }
      vec3 p=mix(tr,pl,m);
      float transit=4.*m*(1.-m);
      p.x+=sin(aStyle.w*2.+m*3.)*.082*transit;
      p.y+=cos(aStyle.w+m*4.)*.11*transit;
      float tilt=mix(.34,.095,m);
      float perspective=3.9/(3.9-p.z*.27);
      vec2 world=vec2(p.x,p.y*cos(tilt)-p.z*sin(tilt))*perspective;
      vec2 pixel=uCenter+world*uScale;
      gl_Position=vec4(pixel/uView*2.-1.,0.,1.);
      float depth=clamp(.81+p.z*.36,.40,1.2);
      float phase=.9+.1*sin(uTime*1.15+aStyle.w*4.);
      float flare=step(6.258,aStyle.w)*step(.48,aStyle.z)*step(aKind,1.5);
      float size=aStyle.y*(.90+.28*depth)*clamp(uScale/245.,.70,1.85);
      gl_PointSize=clamp((size+flare*10.)*uDpr,1.,34.);
      if(uBloom>.5){
        gl_PointSize=clamp(size*5.8*uDpr,3.,50.);
      }
      vec3 cyan=mix(vec3(.25,.62,.78),vec3(.82,.98,1.),smoothstep(.02,.69,aStyle.x));
      vec3 ice=mix(cyan,vec3(.72,.69,1.),smoothstep(.56,.8,aStyle.x)*.73);
      vec3 heart=mix(vec3(.65,.41,1.),vec3(1.,.86,1.),smoothstep(.76,1.,aStyle.x));
      vec3 pc=mix(vec3(.32,.50,.84),vec3(.76,.78,1.),aStyle.x);
      if(length(pl)>.86) pc=mix(vec3(.51,.62,.98),vec3(.87,.81,1.),aStyle.x);
      vColor=mix(aKind>2.5?heart:ice,pc,m);
      float globeShade=length(pl)<.86 ? .55+.50*max(0.,dot(normalize(pl),normalize(vec3(-.65,.49,.75)))) : 1.;
      vAlpha=aStyle.z*depth*phase*mix(1.,globeShade,m);
      vFlare=flare;
      if(uBloom>.5){vAlpha*=.066;vFlare=0.;}
    }`;
  const fragment = `
    precision mediump float;
    varying vec3 vColor;
    varying float vAlpha,vFlare;
    void main(){
      vec2 p=gl_PointCoord*2.-1.;
      float d=dot(p,p);
      if(d>1.) discard;
      float fade=exp(-2.8*d)*(1.-smoothstep(.65,1.,d));
      if(vFlare>.5) fade=exp(-14.*d)+.45*exp(-12.*abs(p.x)-2.*abs(p.y))+.45*exp(-12.*abs(p.y)-2.*abs(p.x));
      gl_FragColor=vec4(vColor,clamp(vAlpha*fade,0.,1.));
    }`;
  function setupWebGL() {
    const program=gl.createProgram();
    for(const [type,source] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]]) {
      const shader=gl.createShader(type);
      gl.shaderSource(shader,source);gl.compileShader(shader);
      if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader));
      gl.attachShader(program,shader);gl.deleteShader(shader);
    }
    gl.linkProgram(program);
    if(!gl.getProgramParameter(program,gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
    gl.useProgram(program);
    const buffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
    gl.bufferData(gl.ARRAY_BUFFER,particles,gl.STATIC_DRAW);
    // Only particles with a halo need a second draw during the bloom pass.
    const bloomIndices = [];
    for (let i = 0; i < count; i++) {
      if (particles[i * stride + 9] >= 5.52) bloomIndices.push(i);
    }
    bloomCount = bloomIndices.length;
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(bloomIndices), gl.STATIC_DRAW);
    for(const [name,size,offset] of [['aTree',3,0],['aPlanet',3,3],['aStyle',4,6],['aKind',1,10]]) {
      const loc=gl.getAttribLocation(program,name);
      gl.enableVertexAttribArray(loc);gl.vertexAttribPointer(loc,size,gl.FLOAT,false,stride*4,offset*4);
    }
    for(const name of ['View','Center','Scale','Dpr','Angle','Morph','Time','Bloom']) uniforms[name]=gl.getUniformLocation(program,'u'+name);
    gl.enable(gl.BLEND);gl.blendFuncSeparate(gl.SRC_ALPHA,gl.ONE,gl.ONE,gl.ONE);
    gl.clearColor(0,0,0,0);
  }
  function useCanvasFallback() {
    const layer=document.createElement('canvas');
    layer.style.cssText='position:absolute;inset:0;width:100%;height:100%;pointer-events:none';
    layer.setAttribute('aria-hidden','true');canvas.after(layer);
    fallback=layer.getContext('2d');
    gl=null;
  }
  if(gl){try{setupWebGL()}catch{useCanvasFallback()}}else{useCanvasFallback()}
  function drawSky() {
    const w=window.innerWidth,h=window.innerHeight;
    sky.width=Math.round(w*pixelRatio);sky.height=Math.round(h*pixelRatio);
    skyContext.setTransform(pixelRatio,0,0,pixelRatio,0,0);
    const savedSeed=seed;
    seed=2402;
    for(let i=0;i<w*h/480;i++){
      const x=random()*w,y=random()*h,r=between(.24,.9);
      skyContext.fillStyle='rgba(191,209,244,'+between(.10,.55)+')';
      skyContext.beginPath();skyContext.arc(x,y,r,0,tau);skyContext.fill();
    }
    const stars=[[.075,.233,3],[.265,.254,2.7],[.425,.164,3.6],[.517,.292,2],[.917,.274,4.4],[.868,.577,3.2],[.395,.681,3],[.197,.784,2.3],[.944,.779,2.4],[.109,.61,2],[.55,.78,2.6],[.757,.175,2]];
    for (const [u,v,r] of stars) {
      const x=w*u,y=h*v;
      const halo=skyContext.createRadialGradient(x,y,0,x,y,r*4);
      halo.addColorStop(0,'rgba(182,206,255,.16)');halo.addColorStop(1,'rgba(122,161,255,0)');
      skyContext.fillStyle=halo;skyContext.fillRect(x-r*4,y-r*4,r*8,r*8);
      skyContext.beginPath();skyContext.moveTo(x,y-r);skyContext.quadraticCurveTo(x+.5,y-.5,x+r*.8,y);skyContext.quadraticCurveTo(x+.5,y+.5,x,y+r);skyContext.quadraticCurveTo(x-.5,y+.5,x-r*.8,y);skyContext.quadraticCurveTo(x-.5,y-.5,x,y-r);skyContext.fillStyle='rgba(214,229,255,.9)';skyContext.fill();
    }
    seed=savedSeed;
  }
  const fallbackColors=['#4c92b5','#65b7d5','#91d5e9','#b1e1fa','#c4c2f5','#bea3ef','#e9cfff'];
  function drawFallback() {
    const c=fallback, angle=rotation+displayAngle,cs=Math.cos(angle),sn=Math.sin(angle),m=morph;
    c.setTransform(pixelRatio,0,0,pixelRatio,0,0);c.clearRect(0,0,width,height);
    c.globalCompositeOperation='lighter';
    const tilt=.34*(1-m)+.095*m;
    for(let j=0;j<count;j+=2){
      const i=j*stride,kind=particles[i+10],x=particles[i],z=particles[i+2];
      const tx=kind===3?x:x*cs+z*sn,tz=kind===3?z:z*cs-x*sn;
      let px=particles[i+3],pz=particles[i+5];
      if(Math.hypot(px,particles[i+4],pz)<.86){const oldX=px;px=oldX*cs+pz*sn;pz=pz*cs-oldX*sn}
      const depth=tz+(pz-tz)*m,k=3.9/(3.9-depth*.27)*scale;
      const sx=cx+(tx+(px-tx)*m)*k,sy=cy-((1-m)*particles[i+1]+m*particles[i+4]-depth*tilt)*k;
      const dot=Math.max(.69,particles[i+7]*k/280*.68);
      c.globalAlpha=Math.min(1,particles[i+8]*(.72+.36*depth));
      c.fillStyle=fallbackColors[Math.min(6,Math.floor((particles[i+6]*(1-m)+(.5+particles[i+6]*.34)*m)*7))];
      c.fillRect(sx,sy,dot,dot);
    }
    c.globalAlpha=1;
  }
  function render() {
    if(gl){
      gl.clear(gl.COLOR_BUFFER_BIT);gl.uniform2f(uniforms.View,width,height);
      gl.uniform2f(uniforms.Center,cx,height-cy);gl.uniform1f(uniforms.Scale,scale);
      gl.uniform1f(uniforms.Dpr,pixelRatio);gl.uniform1f(uniforms.Angle,rotation+displayAngle);
      gl.uniform1f(uniforms.Morph,morph);gl.uniform1f(uniforms.Time,clock);
      gl.uniform1f(uniforms.Bloom,1);gl.drawElements(gl.POINTS,bloomCount,gl.UNSIGNED_SHORT,0);
      gl.uniform1f(uniforms.Bloom,0);gl.drawArrays(gl.POINTS,0,count);
    }else drawFallback();
  }
  function resize() {
    const bounds=visual.getBoundingClientRect();width=Math.max(1,bounds.width);height=Math.max(1,bounds.height);
    const mobile=window.innerWidth<=650;
    pixelRatio=Math.min(window.devicePixelRatio||1,2);
    canvas.width=Math.round(width*pixelRatio);canvas.height=Math.round(height*pixelRatio);
    cx=width*(mobile?.50:.675);cy=height*(mobile?.48:.466);
    scale=mobile?Math.min(width*.387,height*.403):Math.min(width*.219,height*.393);
    if(gl)gl.viewport(0,0,canvas.width,canvas.height);
    if(fallback){fallback.canvas.width=canvas.width;fallback.canvas.height=canvas.height}
    drawSky();render();
  }
  function animate(now) {
    frame=0;
    const dt=Math.min((now-lastFrame)/1000||0,.06);lastFrame=now;
    if(!motion.matches){clock+=dt;rotation+=dt*.115}
    displayAngle+=(manualAngle-displayAngle)*(1-Math.exp(-dt*14));
    if(morph!==target){
      const progress=motion.matches?1:Math.max(0,Math.min(1,(now-morphStarted)/morphDurationMs));
      morph=progress===1?target:target+(morphFrom-target)*(1-progress)**3;
    }
    render();
    if(!motion.matches||morph!==target||Math.abs(displayAngle-manualAngle)>.001)queue();
  }
  function queue(){if(!frame&&!document.hidden)frame=requestAnimationFrame(animate)}
  function setMode(mode){
    morphFrom=morph;
    morphStarted=performance.now();
    target=mode==='planet'?1:0;
    if(motion.matches)morph=target;
    queue();
  }
  window.noelScene={setMode};
  let drag=null;
  visual.addEventListener('pointerdown',e=>{if(!e.isPrimary||e.button!==0)return;drag={id:e.pointerId,x:e.clientX};visual.setPointerCapture(e.pointerId)});
  visual.addEventListener('pointermove',e=>{if(drag?.id!==e.pointerId)return;manualAngle+=(e.clientX-drag.x)*.009;drag.x=e.clientX;queue()});
  visual.addEventListener('lostpointercapture',()=>{drag=null});
  canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();if(frame)cancelAnimationFrame(frame);frame=0});
  canvas.addEventListener('webglcontextrestored',()=>{setupWebGL();resize();queue()});
  document.addEventListener('visibilitychange',()=>{if(document.hidden){cancelAnimationFrame(frame);frame=0}else{lastFrame=performance.now();queue()}});
  motion.addEventListener('change',queue);
  new ResizeObserver(resize).observe(visual);
  window.addEventListener('resize',resize);resize();queue();
})();
