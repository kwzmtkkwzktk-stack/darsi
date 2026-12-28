'use strict';
// Model coordinates use +Z toward the cut surface. All geometry is generated locally.
window.createCellModel = function (canvas) {
  const T = Bio3D,
    pi = Math.PI,
    tau = 2 * pi,
    vec = (...xyz) => new T.Vector3(...xyz);
  const renderer = new T.WebGLRenderer({
    canvas,
    alpha: true,
    antialias: true,
    powerPreference: 'low-power',
  });
  const scene = new T.Scene(),
    camera = new T.OrthographicCamera(-4, 4, 4, -4, 0.1, 60);
  camera.position.z = 15;
  const root = new T.Group(),
    ray = new T.Raycaster();
  scene.add(root, new T.HemisphereLight(0xeaffff, 0x756da7, 1.48));
  function sun(x, y, z, col, intensity) {
    const l = new T.DirectionalLight(col, intensity);
    l.position.set(x, y, z);
    scene.add(l);
  }
  sun(-4, 6, 5, 0xfff6e3, 2.05);
  sun(3, 3, -4, 0x82fff2, 2.85);
  sun(5, -3, 2, 0xbabfff, 1.05);
  let group, refs, materials, seed, current, diameter, focus;
  const random = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
  function add(parent, obj, at = [0, 0, 0]) {
    parent.add(obj);
    obj.position.set(...at);
    return obj;
  }
  function part(id, at, rotation = [0, 0, 0], scale = 1) {
    const g = add(group, new T.Group(), at);
    g.userData.id = id;
    g.scale.setScalar(scale);
    g.rotation.set(...rotation);
    (refs[id] ??= []).push(g);
    return g;
  }
  function mesh(g, geometry, color, p, opacity = 1, side = T.FrontSide) {
    const key = [g.userData.id, color, opacity, side].join('/');
    if (!materials.has(key)) {
      const mat = new T.MeshPhongMaterial({
        color,
        side,
        transparent: opacity < 1,
        opacity,
        depthWrite: opacity === 1,
        specular: 0x53535a,
        shininess: 44,
      });
      mat.userData.id = g.userData.id;
      materials.set(key, mat);
    }
    return add(g, new T.Mesh(geometry, materials.get(key)), p);
  }
  function ball(g, p, d, c, alpha = 1, steps = 22) {
    const b = mesh(g, new T.SphereGeometry(1, steps, Math.max(10, Math.round(steps * 0.7))), c, p, alpha);
    b.scale.set(...d);
    return b;
  }
  function path(g, points, r, c, closed = false, alpha = 1) {
    const spline = new T.CatmullRomCurve3(
      points.map((p) => vec(...p)),
      closed
    );
    return mesh(
      g,
      new T.TubeGeometry(spline, Math.max(18, points.length * 2), r, 8, closed),
      c,
      [0, 0, 0],
      alpha
    );
  }
  function beads(g, items, col) {
    const mat = new T.MeshPhongMaterial({ color: col, shininess: 38 });
    mat.userData.id = g.userData.id;
    materials.set(mat.uuid, mat);
    const batch = add(g, new T.InstancedMesh(new T.SphereGeometry(1, 8, 6), mat, items.length));
    items.forEach(([x, y, z, r], i) =>
      batch.setMatrixAt(i, new T.Matrix4().makeScale(r, r, r).setPosition(x, y, z))
    );
  }
  const loop = (fn, n = 64) => Array.from({ length: n }, (_, i) => fn((i * tau) / n));
  const arc = (fn, n = 18) => Array.from({ length: n + 1 }, (_, i) => fn(i / n));
  // Join rings of a rounded superellipsoid. An open front reveals the internal structures.
  function shell(g, d, exp, front, color, alpha, lip, variation = 0, back = -1) {
    const power = (a, k) => Math.sign(a) * Math.abs(a) ** k;
    const ring = (a, z) => {
      const rad = Math.max(0.00001, 1 - Math.abs(z) ** (2 / exp)) ** (exp / 2);
      const delta = 1 + variation * (Math.cos(3 * a + z) + 0.52 * Math.sin(5 * a - 0.3 * z));
      return [
        d[0] * power(Math.cos(a), exp) * rad * delta,
        d[1] * power(Math.sin(a), exp) * rad * delta,
        z * d[2],
      ];
    };
    const positions = [],
      indices = [],
      slices = 72,
      stacks = 28;
    for (let j = 0; j <= stacks; j++) {
      const z = Math.sin(Math.asin(back) + ((Math.asin(front) - Math.asin(back)) * j) / stacks);
      for (let i = 0; i < slices; i++) {
        positions.push(...ring((i * tau) / slices, z));
        const u = j * slices + i,
          v = j * slices + ((i + 1) % slices);
        if (j) indices.push(u - slices, v - slices, v, v, u, u - slices);
      }
    }
    const geometry = new T.BufferGeometry();
    geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    const outer = mesh(g, geometry, color, [0, 0, 0], alpha, T.DoubleSide);
    if (alpha < 1) outer.renderOrder = front === 1 ? 3 : 1;
    if (lip)
      path(
        g,
        loop((a) => ring(a, front), 72),
        lip[0],
        lip[1],
        true,
        lip[2] ?? 1
      );
    return ring;
  }
  function nucleus(at, size) {
    const g = part('nucleus', at, [0.09, -0.05, 0], size);
    ball(g, [0, 0, 0], [1, 0.96, 0.9], 0xbba1ff, 0.47, 40).renderOrder = 2;
    ball(g, [0, 0, -0.07], [0.93, 0.9, 0.79], 0x7742ce, 0.7, 30);
    ball(g, [0.12, 0.07, 0.43], [0.42, 0.42, 0.42], 0xe56cdb);
    for (let k = 0; k < 4; k++) {
      path(
        g,
        arc((t) => {
          const a = t * 5.6 + 1.35 * k,
            r = 0.58 + Math.sin(12 * t + k) * 0.11;
          return [Math.cos(a) * r, Math.sin(a) * r, 0.35 * Math.sin(7 * t + 2 * k)];
        }, 32),
        0.031,
        0xe4adff,
        false,
        0.84
      );
    }
    const pores = [];
    for (let i = 0; i < 70; i++) {
      let z = i / 35 - 1,
        r = Math.sqrt(1 - z * z),
        a = 2.4 * i;
      pores.push([Math.cos(a) * r, 0.96 * Math.sin(a) * r, 0.9 * z, 0.047]);
    }
    beads(g, pores, 0xf1deff);
  }
  function mito(at, rotation, size) {
    let g = part(current === 'mito' ? 'envelope' : 'mito', at, rotation, size);
    const ring = shell(g, [1, 0.48, 0.5], 0.85, 0.15, 0xfa681f, 1, [0.058, 0xffbd50]);
    path(
      g,
      loop((a) => ring(a, -0.35)),
      0.017,
      0xffad37,
      true
    );
    if (current === 'mito') {
      g = part('matrix', at, rotation, size);
    }
    ball(g, [0, 0, -0.04], [0.96, 0.44, 0.19], 0xc54619);
    if (current === 'mito') g = part('cristae', at, rotation, size);
    // The folds are continuous with the inner membrane at their bases.
    path(
      g,
      loop((a) => [0.923 * Math.cos(a), 0.396 * Math.sin(a), 0.162]),
      0.032,
      0xff8725,
      true
    );
    for (let i = 0; i < 7; i++) {
      const x = (i - 3) * 0.211,
        sign = i % 2 ? 1 : -1,
        h = 0.371 * Math.sqrt(1 - (x / 0.91) ** 2);
      const y = sign * h;
      path(
        g,
        [
          [x - 0.071, y, 0.165],
          [x - 0.06, y * 0.47, 0.197],
          [x - 0.052, -y * 0.3, 0.205],
          [x, -y * 0.52, 0.212],
          [x + 0.05, -y * 0.28, 0.206],
          [x + 0.063, y * 0.54, 0.195],
          [x + 0.081, y, 0.165],
        ],
        0.035,
        0xffc451
      );
    }
    const dots = [];
    for (let i = 0; i < 28; i++) {
      const a = random() * tau,
        d = Math.sqrt(random());
      dots.push([0.86 * d * Math.cos(a), 0.37 * d * Math.sin(a), 0.16, 0.021]);
    }
    beads(g, dots, 0xffeda0);
  }
  function chloroplast(at, rotation, size) {
    let g = part(current === 'chloro' ? 'envelope' : 'chloro', at, rotation, size);
    shell(g, [1, 0.56, 0.56], 0.95, 0.22, 0x31964d, 1, [0.05, 0xadf962]);
    if (current === 'chloro') {
      g = part('stroma', at, rotation, size);
    }
    ball(g, [0, 0, -0.07], [0.95, 0.5, 0.35], 0x84cd35);
    if (current === 'chloro') g = part('grana', at, rotation, size);
    for (const [x, y, z, count] of [
      [-0.58, -0.04, 0.24, 4],
      [-0.19, 0.11, 0.3, 5],
      [0.22, -0.07, 0.34, 6],
      [0.61, 0.01, 0.22, 4],
    ]) {
      for (let i = 0; i < count; i++) {
        const disk = ball(
          g,
          [x, y + (i - (count - 1) / 2) * 0.085, z],
          [0.184, 0.051, 0.166],
          i === count - 1 ? 0xa7fa55 : i % 2 ? 0x0c8e50 : 0x25b04e,
          1,
          16
        );
        disk.rotation.x = -0.08;
      }
    }
    for (let i = -1; i <= 1; i++)
      path(
        g,
        [
          [-0.69, 0.065 * i, 0.2],
          [-0.19, 0.04 + 0.1 * i, 0.28],
          [0.22, 0.12 * i, 0.29],
          [0.6, 0.01 + 0.09 * i, 0.2],
        ],
        0.018,
        0xd9fc81
      );
  }
  function er(p, size) {
    const g = part('er', p, [-0.22, -0.05, -0.18], size),
      dots = [];
    for (let i = 0; i < 4; i++) {
      const pts = arc((t) => {
        const a = t * 2.92 + 1.74 + i * 0.13,
          r = 1.05 + i * 0.143 + 0.047 * Math.cos(t * 13);
        return [Math.cos(a) * r, Math.sin(a) * r, 0.24 - i * 0.13 + 0.11 * Math.sin(t * 9)];
      }, 32);
      path(g, pts, 0.101, i % 2 ? 0x4c9bed : 0x68cffa);
      for (const [x, y, z] of pts.filter((_, k) => k % 2 === 0)) dots.push([x, y, z + 0.11, 0.036]);
    }
    beads(g, dots, 0xcbefff);
  }
  function golgi(at, size) {
    const g = part('golgi', at, [0.24, -0.15, -0.34], size),
      dots = [];
    for (let i = 0; i < 5; i++) {
      const pts = arc(
        (t) => [
          (t - 0.5) * (1.44 - i * 0.12),
          0.23 * Math.cos((t - 0.5) * 5.8) + i * 0.157 - 0.34,
          0.13 * Math.sin(t * 5 + i * 0.32),
        ],
        18
      );
      path(g, pts, 0.083, i % 2 ? 0xff716c : 0xff9275);
      for (const p of [pts[0], pts.at(-1)]) dots.push([...p, 0.114]);
    }
    for (let i = 0; i < 8; i++)
      dots.push([
        0.76 * (i % 2 ? 1 : -1) + random() * 0.27,
        random() * 0.69 - 0.47,
        random() * 0.33,
        0.043 + 0.049 * random(),
      ]);
    beads(g, dots, 0xffb189);
  }
  function cell(animal, onion) {
    const d = animal ? [2.94, 2.58, 1.95] : onion ? [3.3, 1.9, 1.26] : [3.11, 2.18, 1.57],
      exp = animal ? 1 : onion ? 0.31 : 0.42;
    if (!animal) {
      const wall = part('wall');
      const ring = shell(wall, d, exp, 0.21, onion ? 0xc7834b : 0x299159, 0.79, [
        0.138,
        onion ? 0xffcb89 : 0x81df81,
      ]);
      for (const z of [-0.72, -0.45, -0.19, 0.08])
        path(
          wall,
          loop((a) => ring(a, z)),
          0.032,
          onion ? 0xffb788 : 0xa2f894,
          true,
          0.7
        );
    }
    const membrane = part('membrane');
    const edge = shell(
      membrane,
      d.map((x) => x - (animal ? 0 : 0.18)),
      exp,
      animal ? 0.4 : 0.26,
      animal ? 0x397fd7 : onion ? 0xc37b92 : 0x249b97,
      0.58,
      [0.068, animal ? 0x80edff : onion ? 0xffb2bc : 0x67f8cf],
      animal ? 0.043 : 0
    );
    const pearls = loop((a) => [...edge(a, animal ? 0.4 : 0.26), 0.047], 170);
    beads(membrane, pearls, 0xf0ffdc);
    const cyto = part('cyto');
    shell(
      cyto,
      d.map((x) => x - (animal ? 0.07 : 0.24)),
      exp,
      animal ? 0.33 : 0.18,
      animal ? 0x247a9c : onion ? 0xae636c : 0x23726b,
      0.44,
      null,
      animal ? 0.04 : 0
    );
    const particles = [];
    for (let i = 0; i < 390; i++) {
      const x = random() * 2 - 1,
        y = random() * 2 - 1,
        z = random() * 1.29 - 0.86;
      if (Math.abs(x) ** (2 / exp) + Math.abs(y) ** (2 / exp) + Math.abs(z) ** (2 / exp) < 0.96)
        particles.push([x * (d[0] - 0.22), y * (d[1] - 0.19), z * d[2], 0.011 + 0.028 * random()]);
    }
    beads(cyto, particles, animal ? 0x9eeaff : onion ? 0xffdcb7 : 0xb8fac3);
    if (!animal) {
      const vac = part('vacuole', onion ? [-0.45, 0.01, -0.04] : [-0.46, 0.03, -0.08], [0, 0.05, -0.03]);
      shell(vac, onion ? [2.04, 1.28, 0.89] : [1.46, 1.19, 1.04], 0.64, 1, onion ? 0x90c4fa : 0x4bd8ed, 0.78);
    }
    if (animal) {
      nucleus([-0.44, 0.16, 0.31], 1.04);
      er([-0.44, 0.16, 0.31], 1.06);
      golgi([1.28, -0.57, 0.71], 0.86);
      mito([1.48, 1.03, 0.45], [-0.3, 0.08, -0.48], 0.72);
      mito([-0.27, -1.85, 0.42], [-0.4, 0.2, 0.21], 0.66);
      mito([-1.6, 1.48, 0.1], [-0.39, 0, 0.32], 0.52);
      mito([2.17, -0.14, -0.3], [-0.16, -0.25, 1.35], 0.45);
      const lyso = part('lysosome');
      for (const [x, y, z, s] of [
        [0.46, 1.61, 0.7, 0.26],
        [0.89, 1.86, 0.33, 0.16],
        [-2.12, -0.47, 0.38, 0.24],
        [1.51, -1.57, 0.32, 0.23],
        [1.16, -1.74, 0.33, 0.12],
        [-1.7, -1.41, 0.36, 0.14],
      ])
        ball(lyso, [x, y, z], [s, s, s], 0x60e7bd);
    } else {
      nucleus(onion ? [2.16, 0.2, 0.32] : [1.7, 0.43, 0.4], onion ? 0.63 : 0.69);
      er(onion ? [2.16, 0.2, 0.32] : [1.7, 0.43, 0.4], onion ? 0.61 : 0.69);
      golgi(onion ? [1.78, -1.03, 0.09] : [1.7, -0.93, 0.35], 0.69);
      mito(onion ? [-2.7, -0.64, 0.14] : [-1.26, -1.55, 0.22], [-0.36, 0.12, onion ? 1 : 0.22], 0.48);
      mito(onion ? [-0.98, 1.5, 0.22] : [0.18, 1.57, 0.23], [-0.26, -0.09, -0.17], 0.43);
      if (!onion) {
        for (const [x, y, z, rz, s] of [
          [-2.36, 1.08, 0.19, 0.97, 0.57],
          [-2.37, -0.55, 0.21, -1.32, 0.64],
          [-1.28, 1.55, 0.34, 0.12, 0.55],
          [0.37, -1.6, 0.26, -0.1, 0.59],
          [2.44, -0.45, 0.08, 1.16, 0.47],
          [1.78, 1.48, 0.1, -0.28, 0.48],
        ]) {
          chloroplast([x, y, z], [0.09, -0.09, rz], s);
        }
      }
    }
  }

  function load(id) {
    if (current === id) return;
    if (group) {
      root.remove(group);
      group.traverse((o) => {
        o.geometry?.dispose();
        if (o.isInstancedMesh) o.dispose();
      });
      materials.forEach((m) => m.dispose());
    }
    current = id;
    seed = 74;
    materials = new Map();
    refs = {};
    group = add(root, new T.Group());
    focus = null;
    diameter = id === 'animal' ? 6.94 : 7.43;
    if (id === 'mito' || id === 'chloro')
      (id === 'mito' ? mito : chloroplast)([0, 0, 0], [0, 0, -0.21], 2.88);
    else cell(id === 'animal', id === 'onion');
  }
  function draw({ x = -0.38, y = -0.36, z = -0.1, zoom = 1, selected = '', dx = 0, dy = 0 } = {}) {
    root.rotation.set(x, y, z, 'YXZ');
    const aspect = canvas.width / canvas.height,
      unit = diameter / 2 / zoom;
    camera.right = unit * Math.max(1, aspect * 0.82);
    camera.left = -camera.right;
    camera.top = camera.right / aspect;
    camera.bottom = -camera.top;
    camera.position.x = dx;
    camera.position.y = dy;
    camera.updateProjectionMatrix();
    if (focus !== selected) {
      focus = selected;
      materials.forEach((m) => {
        const active = selected && selected === m.userData.id;
        m.emissive.set(active ? 0x4b3920 : 0);
        if (!m.userData.base) m.userData.base = m.color.clone();
        m.color.copy(m.userData.base).multiplyScalar(!selected || active ? 1 : 0.39);
      });
    }
    renderer.render(scene, camera);
  }
  function pick(x, y) {
    ray.setFromCamera(new T.Vector2(x * 2 - 1, 1 - y * 2), camera);
    const hits = ray.intersectObject(group, true);
    if (hits.length && ['mito', 'chloro'].includes(current)) return hits[0].object.parent.userData.id;
    for (const hit of hits) {
      const id = hit.object.parent.userData.id;
      if (id && !['cyto', 'membrane', 'wall'].includes(id)) return id;
    }
    return hits[0]?.object.parent.userData.id;
  }
  function anchor(id) {
    const g = refs[id]?.[0];
    if (!g) return null;
    let p;
    if (id === 'envelope') p = vec(0, current === 'mito' ? -0.47 : -0.55, 0.11);
    else if (id === 'grana') p = vec(0.22, -0.07, 0.34);
    else if (id === 'cristae') p = vec(0.05, -0.1, 0.2);
    else if (id === 'matrix' || id === 'stroma') p = vec(-0.34, -0.26, 0.12);
    else if (id === 'membrane' || id === 'wall')
      p = vec(
        0,
        !['animal', 'onion'].includes(current)
          ? id === 'wall'
            ? 2.18
            : 2
          : current === 'animal'
            ? 2.54
            : id === 'wall'
              ? 1.9
              : 1.72,
        0.46
      );
    else if (id === 'cyto') p = vec(0, -1.26, 0.03);
    else if (id === 'er') p = vec(-1.22, 0.1, 0.1);
    else if (id === 'lysosome') p = vec(0.46, 1.61, 0.7);
    else p = vec();
    p = g.localToWorld(p).project(camera);
    return [(p.x + 1) * 0.5, (1 - p.y) * 0.5];
  }
  return { load, draw, pick, anchor, resize: (w, h) => renderer.setSize(w, h, false) };
};
