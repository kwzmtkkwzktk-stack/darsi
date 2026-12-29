'use strict';
// WebGL 2 renderer. One indexed mesh per vehicle, with animated parts in the vertex shader.
const ShieldRenderer = (() => {
  const vert =
    '#version 300 es\n' +
    `
  precision highp float;
  precision highp int;
  layout(location=0) in vec3 position;
  layout(location=1) in vec3 normal;
  layout(location=2) in vec2 tags;
  uniform mat3 rotation;
  uniform vec3 origin;
  uniform vec4 lens;
  uniform float scale, timer, recoil;
  uniform int model;
  out vec3 N,V,P;
  flat out int matID;
  mat2 spin(float a){float c=cos(a),s=sin(a);return mat2(c,s,-s,c);}
  void main(){
    vec3 p=position/6000.,n=normal;
    int part=int(tags.y);
    matID=int(tags.x);
    if(model<=1&&part>0&&part<5){
      bool front=part<=2;
      float side=(part==1||part==3)?-1.:1.;
      vec2 pivot=model==0?vec2(side*(front?1.56:1.45),front?.895:-.895)
          :vec2(side*(front?2.995:2.76),front?1.343:-1.703);
      mat2 rot=spin(timer*side*(front?19.:-21.));
      p.xz=pivot+rot*(p.xz-pivot);
      n.xz=rot*n.xz;
    }
    if(model==2&&part==2)p.z+=recoil*.29;
    if(model==3&&part==1){
      mat2 scan=spin(timer*.74);p.xz=scan*p.xz;n.xz=scan*n.xz;
    }
    vec3 world=origin+rotation*p*scale;
    P=p; V=-world; N=rotation*n;
    gl_Position=vec4(world.xy*lens.xy+(-world.z)*lens.zw,-world.z*1.001-.2,-world.z);
  }`;
  const frag =
    '#version 300 es\n' +
    `
  precision highp float;
  precision highp int;
  flat in int matID;
  in vec3 N,V,P;
  out vec4 outColor;
  uniform float timer, flash, harm;
  uniform int model;
  uniform vec3 tint;
  const vec3 tones[12]=vec3[](
    vec3(.03,.041,.062),vec3(.13,.164,.198),vec3(.06,.078,.09),
    vec3(.34,.401,.452),vec3(.586,.55,.43),vec3(.76,.82,.84),
    vec3(.85,.43,.12),vec3(.95,.22,.025),vec3(1.,.137,.023),
    vec3(1.,.77,.29),vec3(.17,.98,1.),vec3(.009,.095,.12));
  void main(){
    vec3 n=normalize(N),v=normalize(V);
    vec3 key=normalize(vec3(.85,.49,-.38)),fill=normalize(vec3(-.41,.88,.62));
    vec3 base=tones[matID];
    if(matID==4)base=mix(base,tint,model==2?.12:.36);
    if(matID==7)base=mix(base,tint,.79);
    vec3 r=reflect(-v,n);
    float ndv=max(0.,dot(n,v));
    float rim=pow(1.-ndv,3.);
    float metallic=matID==2||matID==0?.08:matID==11?.88:.44;
    vec3 warm=vec3(1.,.69,.34);
    vec3 col=base*(vec3(.34,.38,.43)+max(dot(key,n),0.)*warm*1.13+
                 max(dot(n,fill),0.)*vec3(.63,.76,.85));
    vec3 env=mix(vec3(.15,.092,.046),vec3(.34,.56,.76),smoothstep(-.32,.22,r.y));
    env+=vec3(.64,.47,.34)*exp(-abs(r.y+.025)*12.);
    env+=vec3(.32,.36,.39)*smoothstep(.72,1.,r.y);
    col=mix(col,env*(.34+base),metallic*(.51+rim*.4));
    col+=vec3(.6,.81,1.)*metallic*pow(max(0.,dot(r,fill)),23.);
    col+=warm*(.13+metallic)*pow(max(0.,dot(r,key)),12.)*2.9;
    col+=rim*(vec3(.13,.22,.33)+max(n.x,0.)*warm*.64);
    if(matID==8||matID==9||matID==10){
     col=base*(1.27+.17*sin(timer*5.+P.x))+.14;
    }
    col+=flash*vec3(1.,.43,.09)*(.6+.4*max(n.z,0.));
    if(harm>0.)col=mix(col,vec3(1.,.24,.02),harm*.25*(1.+sin(4.*timer+5.*P.x)));
    outColor=vec4(col,1.);
  }`;
  const norm = (v) => {
    const d = Math.hypot(...v) || 1;
    return v.map((n) => n / d);
  };
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const mix = (a, b, c, s) => a.map((v, i) => v * c + b[i] * s);
  // Local forward axis points along the ray to the viewer. Tilt, bank and yaw in that basis.
  function basis(x, y, z, yaw, pitch, bank) {
    let back = norm([-x, -y, -z]),
      right = norm(cross([0, 1, 0], back)),
      up = cross(back, right);
    function roll(a, b, t) {
      const s = Math.sin(t),
        c = Math.cos(t);
      return [mix(a, b, c, s), mix(b, a, c, -s)];
    }
    [back, right] = roll(back, right, yaw);
    [up, back] = roll(up, back, pitch);
    [right, up] = roll(right, up, bank);
    return [...right, ...up, ...back];
  }
  function decode(data) {
    const head = new DataView(data);
    if (head.getUint32(0) !== 0x49483344) throw Error('Invalid IH3D mesh');
    const n = head.getUint32(4, true),
      count = head.getUint32(8, true);
    if (n > 65535 || count % 3 || 12 + n * 12 + count * 2 !== data.byteLength)
      throw Error('Invalid mesh length');
    return {
      vertices: new Uint8Array(data, 12, n * 12),
      indices: new Uint16Array(data, 12 + n * 12, count),
    };
  }
  function create(canvas) {
    const gl = canvas.getContext('webgl2', {
      alpha: true,
      antialias: true,
      depth: true,
      powerPreference: 'low-power',
      preserveDrawingBuffer: false,
    });
    if (!gl) throw Error('No WebGL 2');
    const program = gl.createProgram();
    for (const [source, type] of [
      [vert, gl.VERTEX_SHADER],
      [frag, gl.FRAGMENT_SHADER],
    ]) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader));
      gl.attachShader(program, shader);
      gl.deleteShader(shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program));
    gl.useProgram(program);
    const u = {};
    for (const n of [
      'lens',
      'timer',
      'origin',
      'rotation',
      'model',
      'scale',
      'tint',
      'flash',
      'harm',
      'recoil',
    ])
      u[n] = gl.getUniformLocation(program, n);
    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.CULL_FACE);
    gl.cullFace(gl.BACK);
    gl.clearColor(0, 0, 0, 0);
    const meshes = [];
    function add(data, i) {
      const { vertices, indices } = decode(data);
      const vao = gl.createVertexArray();
      gl.bindVertexArray(vao);
      const bind = (target, bytes) => {
        const buf = gl.createBuffer();
        gl.bindBuffer(target, buf);
        gl.bufferData(target, bytes, gl.STATIC_DRAW);
        return buf;
      };
      const vb = bind(gl.ARRAY_BUFFER, vertices),
        ib = bind(gl.ELEMENT_ARRAY_BUFFER, indices);
      gl.vertexAttribPointer(0, 3, gl.SHORT, false, 12, 0);
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(1, 3, gl.BYTE, true, 12, 6);
      gl.enableVertexAttribArray(1);
      gl.vertexAttribPointer(2, 2, gl.UNSIGNED_BYTE, false, 12, 9);
      gl.enableVertexAttribArray(2);
      gl.bindVertexArray(null);
      meshes[i] = { vao, count: indices.length, vb, ib };
    }
    let width, height, f;
    function resize(w, h, ratio, preview = false) {
      width = w;
      height = h;
      f = Math.max(0.98 * h, (preview ? 1.54 : 0.87) * w);
      const vw = Math.max(1, Math.round(w * ratio)),
        vh = Math.max(1, Math.round(h * ratio));
      if (canvas.width !== vw || canvas.height !== vh) {
        canvas.width = vw;
        canvas.height = vh;
      }
      gl.viewport(0, 0, vw, vh);
      gl.uniform4f(u.lens, (2 * f) / width, (2 * f) / height, 0, 0);
    }
    function begin(t) {
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.uniform1f(u.timer, t % 3600);
    }
    // Camera-space transformation, reused to project the actual emitter tips and weak points.
    function draw(model, x, y, depth, span, yaw, pitch, roll, tint, flash = 0, harm = 0, recoil = 0) {
      const mesh = meshes[model];
      if (!mesh) return;
      const z = -depth,
        px = ((x - width / 2) * depth) / f,
        py = ((height / 2 - y) * depth) / f;
      const r = basis(px, py, z, yaw, pitch, roll);
      const scale = (span * depth) / f / [4.68, 8.25, 3.0, 2.8, 7.6][model];
      gl.uniform1i(u.model, model);
      gl.uniform1f(u.scale, scale);
      gl.uniform3f(u.origin, px, py, z);
      gl.uniformMatrix3fv(u.rotation, false, r);
      gl.uniform3fv(u.tint, tint);
      gl.uniform1f(u.flash, flash);
      gl.uniform1f(u.harm, harm);
      gl.uniform1f(u.recoil, recoil);
      gl.bindVertexArray(mesh.vao);
      gl.drawElements(gl.TRIANGLES, mesh.count, gl.UNSIGNED_SHORT, 0);
      return (a, b, c) => {
        const dx = px + scale * (a * r[0] + b * r[3] + c * r[6]),
          dy = py + scale * (a * r[1] + b * r[4] + c * r[7]),
          dz = z + scale * (a * r[2] + b * r[5] + c * r[8]);
        return { x: width / 2 - (f * dx) / dz, y: height / 2 + (f * dy) / dz };
      };
    }
    return { add, resize, begin, draw };
  }
  return { create, decode, basis };
})();
if (typeof module !== 'undefined') module.exports = ShieldRenderer;
