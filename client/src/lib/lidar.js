const TAU = Math.PI * 2;
const DEG = Math.PI / 180;

const pointVertex = `
attribute vec3 aPosition;
attribute float aIntensity;
attribute float aObjectId;
attribute float aAzimuth;
uniform mat4 uMvp;
uniform vec3 uAgentOffsets[4];
uniform float uPhase;
uniform float uPixelRatio;
uniform float uFirstTurn;
uniform float uSelected;
varying float vIntensity;
varying float vFresh;
varying float vGround;
varying float vDistance;
varying float vSelected;

void main() {
  vec3 position = aPosition;
  int objectId = int(aObjectId + .5);
  if (objectId >= 1 && objectId <= 4) {
    position += uAgentOffsets[objectId - 1];
  }
  vec4 clip = uMvp * vec4(position, 1.);
  float age = fract(uPhase - aAzimuth / 6.28318530718);
  float revealed = uFirstTurn > .5 && aAzimuth > uPhase ? 0. : 1.;
  float fresh = exp(-16. * age);
  float distance = length(position);
  float rangeFade = smoothstep(5., 10., distance) * (1. - smoothstep(38., 70., distance));
  float selected = abs(aObjectId - uSelected) < .2 ? 1. : 0.;
  gl_Position = clip;
  gl_PointSize = max(1.2, (1. + 1.1 * aIntensity + 1.8 * fresh + selected * .8) * uPixelRatio * 62. / max(1., clip.w));
  vIntensity = aIntensity * rangeFade * revealed;
  vFresh = fresh;
  vGround = aPosition.y < .025 ? 1. : 0.;
  vDistance = distance;
  vSelected = selected;
}`;

const pointFragment = `
precision mediump float;
varying float vIntensity;
varying float vFresh;
varying float vGround;
varying float vDistance;
varying float vSelected;

void main() {
  vec2 point = gl_PointCoord - .5;
  float radius = length(point);
  if (radius > .5) discard;
  float edge = 1. - smoothstep(.32, .5, radius);
  vec3 ink = vec3(.07, .09, .13);
  vec3 groundInk = vec3(.18, .20, .23);
  vec3 orange = vec3(1., .35, .12);
  vec3 warmWhite = vec3(1., .94, .86);
  vec3 color = mix(ink, orange, vFresh * .88 + vSelected * .42);
  color = mix(color, groundInk, vGround * .42);
  float core = 1. - smoothstep(.02, .18, radius);
  color = mix(color, warmWhite, core * (.48 + vFresh * .35));
  float alpha = (.34 + .6 * vIntensity) * edge;
  alpha *= 1. - smoothstep(48., 70., vDistance);
  if (alpha < .01) discard;
  gl_FragColor = vec4(color * alpha, alpha);
}`;

const groundVertex = `
attribute vec3 aPosition;
uniform mat4 uMvp;
varying vec3 vWorld;
void main() {
  vWorld = aPosition;
  gl_Position = uMvp * vec4(aPosition, 1.);
}`;

const groundFragment = `
precision mediump float;
varying vec3 vWorld;
uniform float uPhase;
uniform float uPulse;

void main() {
  float range = length(vWorld.xz);
  float angle = atan(vWorld.x, vWorld.z);
  float age = fract(uPhase - angle / 6.28318530718);
  float wake = exp(-9. * age) * exp(-range / 70.);
  float ringDistance = abs(mod(range + 5., 10.) - 5.);
  float rings = 1. - smoothstep(0., .11, ringDistance);
  float pulse = exp(-pow((range - uPulse) / 2., 2.));
  float footprint = exp(-pow(vWorld.x / 1.7, 2.) - pow(vWorld.z / 3.2, 2.));
  float alpha = .018 + rings * .028 + wake * .12 + pulse * .08 + footprint * .035;
  vec3 orange = vec3(1., .35, .12);
  vec3 paper = vec3(.73, .77, .81);
  vec3 color = mix(paper, orange, clamp(wake * .8 + pulse * .55, 0., 1.));
  gl_FragColor = vec4(color * alpha, alpha);
}`;

const lineVertex = `
attribute vec3 aPosition;
uniform mat4 uMvp;
uniform vec3 uOffset;
void main() {
  gl_Position = uMvp * vec4(aPosition + uOffset, 1.);
}`;

const lineFragment = `
precision mediump float;
uniform vec4 uColor;
void main() { gl_FragColor = uColor; }
`;

function seededRandom(seed = 41873) {
  let value = seed >>> 0;
  return () => {
    value += 0x6D2B79F5;
    let t = value;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shader(gl, type, source) {
  const item = gl.createShader(type);
  gl.shaderSource(item, source);
  gl.compileShader(item);
  if (!gl.getShaderParameter(item, gl.COMPILE_STATUS)) {
    throw new Error(gl.getShaderInfoLog(item) || 'Shader compilation failed');
  }
  return item;
}

function program(gl, vertex, fragment) {
  const result = gl.createProgram();
  const vertexShader = shader(gl, gl.VERTEX_SHADER, vertex);
  const fragmentShader = shader(gl, gl.FRAGMENT_SHADER, fragment);
  gl.attachShader(result, vertexShader);
  gl.attachShader(result, fragmentShader);
  gl.linkProgram(result);
  if (!gl.getProgramParameter(result, gl.LINK_STATUS)) {
    throw new Error(gl.getProgramInfoLog(result) || 'Shader linking failed');
  }
  gl.deleteShader(vertexShader);
  gl.deleteShader(fragmentShader);
  return result;
}

function mat4Perspective(out, fov, aspect, near, far) {
  const f = 1 / Math.tan(fov / 2);
  out.fill(0);
  out[0] = f / aspect;
  out[5] = f;
  out[10] = (far + near) / (near - far);
  out[11] = -1;
  out[14] = (2 * far * near) / (near - far);
  return out;
}

function mat4LookAt(out, eye, target, up) {
  let zx = eye[0] - target[0];
  let zy = eye[1] - target[1];
  let zz = eye[2] - target[2];
  let length = Math.hypot(zx, zy, zz) || 1;
  zx /= length; zy /= length; zz /= length;
  let xx = up[1] * zz - up[2] * zy;
  let xy = up[2] * zx - up[0] * zz;
  let xz = up[0] * zy - up[1] * zx;
  length = Math.hypot(xx, xy, xz) || 1;
  xx /= length; xy /= length; xz /= length;
  const yx = zy * xz - zz * xy;
  const yy = zz * xx - zx * xz;
  const yz = zx * xy - zy * xx;
  out[0] = xx; out[1] = yx; out[2] = zx; out[3] = 0;
  out[4] = xy; out[5] = yy; out[6] = zy; out[7] = 0;
  out[8] = xz; out[9] = yz; out[10] = zz; out[11] = 0;
  out[12] = -(xx * eye[0] + xy * eye[1] + xz * eye[2]);
  out[13] = -(yx * eye[0] + yy * eye[1] + yz * eye[2]);
  out[14] = -(zx * eye[0] + zy * eye[1] + zz * eye[2]);
  out[15] = 1;
  return out;
}

function mat4Multiply(out, a, b) {
  const result = new Float32Array(16);
  for (let column = 0; column < 4; column++) {
    for (let row = 0; row < 4; row++) {
      result[column * 4 + row] =
        a[row] * b[column * 4] +
        a[4 + row] * b[column * 4 + 1] +
        a[8 + row] * b[column * 4 + 2] +
        a[12 + row] * b[column * 4 + 3];
    }
  }
  out.set(result);
  return out;
}

function clamp(value, minimum, maximum) {
  return Math.min(maximum, Math.max(minimum, value));
}

function wrap(value, minimum, maximum) {
  const span = maximum - minimum;
  return ((((value - minimum) % span) + span) % span) + minimum;
}

function boxLineVertices(center, size) {
  const [x, y, z] = center;
  const [hx, hy, hz] = size.map((value) => value / 2);
  const points = [
    [x - hx, y - hy, z - hz], [x + hx, y - hy, z - hz],
    [x + hx, y - hy, z - hz], [x + hx, y - hy, z + hz],
    [x + hx, y - hy, z + hz], [x - hx, y - hy, z + hz],
    [x - hx, y - hy, z + hz], [x - hx, y - hy, z - hz],
    [x - hx, y + hy, z - hz], [x + hx, y + hy, z - hz],
    [x + hx, y + hy, z - hz], [x + hx, y + hy, z + hz],
    [x + hx, y + hy, z + hz], [x - hx, y + hy, z + hz],
    [x - hx, y + hy, z + hz], [x - hx, y + hy, z - hz],
    [x - hx, y - hy, z - hz], [x - hx, y + hy, z - hz],
    [x + hx, y - hy, z - hz], [x + hx, y + hy, z - hz],
    [x + hx, y - hy, z + hz], [x + hx, y + hy, z + hz],
    [x - hx, y - hy, z + hz], [x - hx, y + hy, z + hz],
  ];
  return points.flat();
}

function buildScene() {
  const random = seededRandom();
  const primitives = [];
  const add = (primitive) => primitives.push(primitive);

  const buildingRows = [9, 24, 39, 54];
  buildingRows.forEach((z, row) => {
    [-1, 1].forEach((side) => {
      const height = 7 + random() * 5;
      const center = [side * 14.2, height / 2, z];
      const size = [7.2, height, 12];
      add({ type: 'box', center, size, material: 'facade', objectId: 0 });
      const facadeX = side < 0 ? center[0] + size[0] / 2 + .035 : center[0] - size[0] / 2 - .035;
      for (let floor = 0; floor < Math.floor(height / 2.2); floor++) {
        for (let column = -2; column <= 2; column++) {
          const windowZ = z + column * 2.15;
          const windowY = 1.35 + floor * 2.2;
          add({
            type: 'box',
            center: [facadeX, windowY, windowZ],
            size: [.07, 1.15, 1.25],
            material: 'window',
            objectId: 0,
          });
        }
      }
      if (row % 2 === 0) {
        add({ type: 'box', center: [side * 12.6, height + .45, z], size: [3.1, .9, 5.2], material: 'facade', objectId: 0 });
      }
    });
  });

  [-5.2, 5.2].forEach((x, index) => {
    for (let z = 2; z < 58; z += 10) {
      const shift = (index + z) % 2 ? 1.3 : -1.3;
      add({ type: 'cylinder', center: [x + shift, 1.15, z], radius: .12, height: 2.3, material: 'pole', objectId: 0 });
      add({ type: 'sphere', center: [x + shift, 2.35, z], radius: .22, material: 'pole', objectId: 0 });
    }
  });

  [-8.2, 8.2].forEach((x, index) => {
    for (let z = 5; z < 58; z += 15) {
      add({ type: 'cylinder', center: [x, .85, z], radius: .17, height: 1.7, material: 'tree', objectId: 0 });
      const crownY = 2.35 + random() * .35;
      for (let part = 0; part < 3; part++) {
        add({
          type: 'sphere',
          center: [x + (random() - .5) * 1.1, crownY + (random() - .5) * .8, z + (random() - .5) * 1.1],
          radius: 1.15 + random() * .55,
          material: 'foliage',
          objectId: 0,
        });
      }
    }
  });

  [-3.2, 3.2].forEach((x) => {
    add({ type: 'box', center: [x, .035, 0], size: [.11, .07, 90], material: 'lane', objectId: 0 });
  });

  const parkedCars = [
    { center: [-2.8, .55, 15], size: [2.1, .9, 4.2], yaw: 0 },
    { center: [3.1, .55, 31], size: [2.1, .9, 4.2], yaw: 0 },
  ];
  parkedCars.forEach(({ center, size }) => {
    add({ type: 'box', center, size, material: 'paint', objectId: 0 });
    add({ type: 'box', center: [center[0], center[1] + .43, center[2] - .15], size: [1.75, .55, 2.1], material: 'glass', objectId: 0 });
  });

  const agents = [
    { id: 1, kind: 'Projector', start: [-2.2, .55, -18], size: [2.2, 1.1, 4.2], velocity: [0, 0, 8.5], speed: 8.5 },
    { id: 2, kind: 'Lab scope', start: [-5.2, .88, 12], size: [.58, 1.7, .48], velocity: [0, 0, -1.4], speed: 1.4 },
    { id: 3, kind: 'Printer', start: [5.2, .88, 24], size: [.58, 1.7, .48], velocity: [0, 0, 1.3], speed: 1.3 },
    { id: 4, kind: 'Total station', start: [3.8, .95, -4], size: [.68, 1.8, 1.65], velocity: [0, 0, 5.2], speed: 5.2 },
  ];

  agents.forEach((agent) => {
    const [x, y, z] = agent.start;
    if (agent.id === 1) {
      add({ type: 'box', center: [x, y, z], size: agent.size, material: 'paint', objectId: agent.id });
      add({ type: 'box', center: [x, y + .44, z - .2], size: [1.82, .52, 2.1], material: 'glass', objectId: agent.id });
    } else if (agent.id === 4) {
      add({ type: 'sphere', center: [x, y + .7, z], radius: .32, material: 'people', objectId: agent.id });
      add({ type: 'box', center: [x, y + .05, z], size: [.42, 1.25, .38], material: 'people', objectId: agent.id });
      add({ type: 'sphere', center: [x, y - .36, z - .55], radius: .42, material: 'paint', objectId: agent.id });
      add({ type: 'sphere', center: [x, y - .36, z + .55], radius: .42, material: 'paint', objectId: agent.id });
    } else {
      add({ type: 'sphere', center: [x, y + .56, z], radius: .27, material: 'people', objectId: agent.id });
      add({ type: 'box', center: [x, y, z], size: [.46, .82, .36], material: 'people', objectId: agent.id });
      add({ type: 'cylinder', center: [x - .14, y - .66, z], radius: .08, height: .75, material: 'people', objectId: agent.id });
      add({ type: 'cylinder', center: [x + .14, y - .66, z], radius: .08, height: .75, material: 'people', objectId: agent.id });
    }
  });

  return { primitives, agents, parkedCars };
}

function intersectBox(origin, direction, primitive) {
  const [cx, cy, cz] = primitive.center;
  const [hx, hy, hz] = primitive.size.map((value) => value / 2);
  let enter = -Infinity;
  let exit = Infinity;
  let normal = [0, 0, 0];
  const axes = [
    [origin[0], direction[0], cx - hx, cx + hx, [1, 0, 0]],
    [origin[1], direction[1], cy - hy, cy + hy, [0, 1, 0]],
    [origin[2], direction[2], cz - hz, cz + hz, [0, 0, 1]],
  ];
  for (const [start, delta, minimum, maximum, axis] of axes) {
    if (Math.abs(delta) < 1e-8) {
      if (start < minimum || start > maximum) return null;
      continue;
    }
    let t0 = (minimum - start) / delta;
    let t1 = (maximum - start) / delta;
    let n0 = axis.map((value) => -value);
    let n1 = axis;
    if (t0 > t1) {
      [t0, t1] = [t1, t0];
      [n0, n1] = [n1, n0];
    }
    if (t0 > enter) {
      enter = t0;
      normal = n0;
    }
    if (t1 < exit) exit = t1;
    if (enter > exit) return null;
  }
  if (enter < 0 || enter > 70) return null;
  return { t: enter, normal, material: primitive.material, objectId: primitive.objectId };
}

function intersectSphere(origin, direction, primitive) {
  const offset = [
    origin[0] - primitive.center[0],
    origin[1] - primitive.center[1],
    origin[2] - primitive.center[2],
  ];
  const b = 2 * (offset[0] * direction[0] + offset[1] * direction[1] + offset[2] * direction[2]);
  const c = offset[0] ** 2 + offset[1] ** 2 + offset[2] ** 2 - primitive.radius ** 2;
  const discriminant = b * b - 4 * c;
  if (discriminant < 0) return null;
  const root = Math.sqrt(discriminant);
  const t = (-b - root) / 2;
  if (t < 0 || t > 70) return null;
  const point = origin.map((value, index) => value + direction[index] * t);
  const normal = point.map((value, index) => (value - primitive.center[index]) / primitive.radius);
  return { t, normal, material: primitive.material, objectId: primitive.objectId };
}

function intersectCylinder(origin, direction, primitive) {
  const dx = origin[0] - primitive.center[0];
  const dz = origin[2] - primitive.center[2];
  const a = direction[0] ** 2 + direction[2] ** 2;
  if (a < 1e-8) return null;
  const b = 2 * (dx * direction[0] + dz * direction[2]);
  const c = dx ** 2 + dz ** 2 - primitive.radius ** 2;
  const discriminant = b * b - 4 * a * c;
  if (discriminant < 0) return null;
  const root = Math.sqrt(discriminant);
  const t = (-b - root) / (2 * a);
  if (t < 0 || t > 70) return null;
  const y = origin[1] + direction[1] * t;
  if (y < primitive.center[1] - primitive.height / 2 || y > primitive.center[1] + primitive.height / 2) return null;
  const normal = [
    (origin[0] + direction[0] * t - primitive.center[0]) / primitive.radius,
    0,
    (origin[2] + direction[2] * t - primitive.center[2]) / primitive.radius,
  ];
  return { t, normal, material: primitive.material, objectId: primitive.objectId };
}

function reflectivity(material) {
  if (material === 'facade') return .55;
  if (material === 'window') return .16;
  if (material === 'foliage') return .6;
  if (material === 'paint') return .8;
  if (material === 'glass') return .18;
  if (material === 'people') return .58;
  if (material === 'pole') return .75;
  if (material === 'lane') return 1;
  if (material === 'tree') return .75;
  return .3;
}

function generatePoints(primitives) {
  const random = seededRandom(93241);
  const origin = [0, 1.9, 0];
  const maxPoints = 70000;
  const buffer = new Float32Array(maxPoints * 6);
  let count = 0;
  const channels = 40;
  const azimuthSteps = 1440;

  for (let azimuthIndex = 0; azimuthIndex < azimuthSteps; azimuthIndex++) {
    const azimuth = (azimuthIndex / azimuthSteps) * TAU;
    for (let channel = 0; channel < channels; channel++) {
      const elevation = (3 + 25 * (1 - channel / 39) ** 1.6) * DEG;
      const rayAzimuth = azimuth + channel * .00035;
      const direction = [
        Math.sin(rayAzimuth) * Math.cos(elevation),
        Math.sin(elevation),
        Math.cos(rayAzimuth) * Math.cos(elevation),
      ];

      let nearest = null;
      for (const primitive of primitives) {
        let hit;
        if (primitive.type === 'box') hit = intersectBox(origin, direction, primitive);
        else if (primitive.type === 'sphere') hit = intersectSphere(origin, direction, primitive);
        else hit = intersectCylinder(origin, direction, primitive);
        if (hit && (!nearest || hit.t < nearest.t)) nearest = hit;
      }

      if (direction[1] < -.0001) {
        const groundT = -origin[1] / direction[1];
        if (groundT > 0 && groundT < 70) {
          const groundPoint = origin.map((value, index) => value + direction[index] * groundT);
          const inEgoShadow = Math.abs(groundPoint[0]) < 1.45 && groundPoint[2] > -2.7 && groundPoint[2] < 2.8;
          if (!inEgoShadow && (!nearest || groundT < nearest.t)) {
            nearest = { t: groundT, normal: [0, 1, 0], material: 'asphalt', objectId: 0 };
          }
        }
      }

      if (!nearest || count >= maxPoints) continue;
      if (nearest.material === 'window' && random() < .45) continue;
      if (nearest.material === 'foliage' && random() < .35) continue;

      let point = origin.map((value, index) => value + direction[index] * nearest.t);
      if (nearest.material === 'foliage') {
        point = point.map((value) => value + (random() - .5) * .3);
      }
      const normalDot = Math.abs(
        nearest.normal[0] * direction[0] +
        nearest.normal[1] * direction[1] +
        nearest.normal[2] * direction[2],
      );
      const intensity = clamp(reflectivity(nearest.material) * (.45 + .55 * normalDot), 0, 1);
      const offset = count * 6;
      buffer[offset] = point[0];
      buffer[offset + 1] = point[1];
      buffer[offset + 2] = point[2];
      buffer[offset + 3] = intensity;
      buffer[offset + 4] = nearest.objectId;
      buffer[offset + 5] = rayAzimuth;
      count++;
    }
  }

  return { buffer: buffer.subarray(0, count * 6), count };
}

function groundVertices() {
  const extent = 100;
  return new Float32Array([
    -extent, 0, -extent, extent, 0, -extent, extent, 0, extent,
    -extent, 0, -extent, extent, 0, extent, -extent, 0, extent,
  ]);
}

function createBuffer(gl, data) {
  const buffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
  return buffer;
}

function bindAttribute(gl, programItem, name, buffer, size, stride = 0, offset = 0) {
  const location = gl.getAttribLocation(programItem, name);
  if (location < 0) return;
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.enableVertexAttribArray(location);
  gl.vertexAttribPointer(location, size, gl.FLOAT, false, stride, offset);
}

function projectPoint(matrix, position) {
  const x = position[0];
  const y = position[1];
  const z = position[2];
  const clipX = matrix[0] * x + matrix[4] * y + matrix[8] * z + matrix[12];
  const clipY = matrix[1] * x + matrix[5] * y + matrix[9] * z + matrix[13];
  const clipZ = matrix[2] * x + matrix[6] * y + matrix[10] * z + matrix[14];
  const clipW = matrix[3] * x + matrix[7] * y + matrix[11] * z + matrix[15];
  return { x: clipX / clipW, y: clipY / clipW, z: clipZ / clipW, w: clipW };
}

export function mountLidar(root) {
  if (!root) return () => {};
  const canvas = root.querySelector('.ld-canvas');
  const labelLayer = root.querySelector('.ld-labels');
  const tracker = root.querySelector('.ld-tracker');
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const gl = canvas?.getContext('webgl', {
    alpha: true,
    antialias: true,
    premultipliedAlpha: true,
    preserveDrawingBuffer: false,
  });

  if (!gl) {
    root.classList.add('is-fallback');
    if (tracker) tracker.hidden = true;
    return () => {
      root.classList.remove('is-fallback');
      labelLayer?.replaceChildren();
    };
  }

  let pointProgram;
  let groundProgram;
  let lineProgram;
  try {
    pointProgram = program(gl, pointVertex, pointFragment);
    groundProgram = program(gl, groundVertex, groundFragment);
    lineProgram = program(gl, lineVertex, lineFragment);
  } catch (error) {
    console.error(error);
    root.classList.add('is-fallback');
    if (tracker) tracker.hidden = true;
    return () => root.classList.remove('is-fallback');
  }

  const scene = buildScene();
  const pointData = generatePoints(scene.primitives);
  const pointBuffer = createBuffer(gl, pointData.buffer);
  const groundBuffer = createBuffer(gl, groundVertices());
  const staticLines = scene.parkedCars.flatMap((car) => boxLineVertices(car.center, car.size));
  const staticLineBuffer = createBuffer(gl, new Float32Array(staticLines));

  const pointLocations = {
    position: gl.getAttribLocation(pointProgram, 'aPosition'),
    intensity: gl.getAttribLocation(pointProgram, 'aIntensity'),
    objectId: gl.getAttribLocation(pointProgram, 'aObjectId'),
    azimuth: gl.getAttribLocation(pointProgram, 'aAzimuth'),
    mvp: gl.getUniformLocation(pointProgram, 'uMvp'),
    offsets: gl.getUniformLocation(pointProgram, 'uAgentOffsets[0]'),
    phase: gl.getUniformLocation(pointProgram, 'uPhase'),
    pixelRatio: gl.getUniformLocation(pointProgram, 'uPixelRatio'),
    firstTurn: gl.getUniformLocation(pointProgram, 'uFirstTurn'),
    selected: gl.getUniformLocation(pointProgram, 'uSelected'),
  };
  const groundLocations = {
    position: gl.getAttribLocation(groundProgram, 'aPosition'),
    mvp: gl.getUniformLocation(groundProgram, 'uMvp'),
    phase: gl.getUniformLocation(groundProgram, 'uPhase'),
    pulse: gl.getUniformLocation(groundProgram, 'uPulse'),
  };
  const lineLocations = {
    position: gl.getAttribLocation(lineProgram, 'aPosition'),
    mvp: gl.getUniformLocation(lineProgram, 'uMvp'),
    offset: gl.getUniformLocation(lineProgram, 'uOffset'),
    color: gl.getUniformLocation(lineProgram, 'uColor'),
  };

  const labels = new Map();
  scene.agents.forEach((agent) => {
    const element = document.createElement('div');
    element.className = 'ld-agent-label';
    element.dataset.agent = String(agent.id);
    labelLayer.append(element);
    labels.set(agent.id, element);
  });

  let selected = 1;
  let width = 1;
  let height = 1;
  let pixelRatio = 1;
  let yaw = .12;
  let pitch = .56;
  let yawVelocity = 0;
  let pitchVelocity = 0;
  let dragging = false;
  let pointerX = 0;
  let pointerY = 0;
  let firstTurn = !reducedMotion;
  let turnCount = 0;
  let previousPhase = reducedMotion ? 0 : 0;
  let animationFrame = 0;
  let lastFrame = performance.now();
  let lastTrackerUpdate = 0;
  const projection = new Float32Array(16);
  const view = new Float32Array(16);
  const viewProjection = new Float32Array(16);
  const offsets = new Float32Array(12);

  const resize = () => {
    const rect = canvas.getBoundingClientRect();
    width = Math.max(1, rect.width);
    height = Math.max(1, rect.height);
    pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(width * pixelRatio);
    canvas.height = Math.round(height * pixelRatio);
    gl.viewport(0, 0, canvas.width, canvas.height);
  };

  const select = (id) => {
    if (!scene.agents.some((agent) => agent.id === id)) return;
    selected = id;
    root.querySelectorAll('[data-agent]').forEach((button) => {
      button.setAttribute('aria-pressed', String(Number(button.dataset.agent) === id));
    });
    labels.forEach((element, agentId) => element.classList.toggle('is-selected', agentId === id));
  };

  const pointerDown = (event) => {
    dragging = true;
    pointerX = event.clientX;
    pointerY = event.clientY;
    yawVelocity = 0;
    pitchVelocity = 0;
    canvas.setPointerCapture?.(event.pointerId);
  };
  const pointerMove = (event) => {
    if (!dragging) return;
    const deltaX = event.clientX - pointerX;
    const deltaY = event.clientY - pointerY;
    pointerX = event.clientX;
    pointerY = event.clientY;
    yaw -= deltaX * .004;
    pitch = clamp(pitch + deltaY * .0035, .22, 1.2);
    yawVelocity = -deltaX * .0025;
    pitchVelocity = deltaY * .0022;
    if (reducedMotion) render(performance.now());
  };
  const pointerUp = (event) => {
    dragging = false;
    canvas.releasePointerCapture?.(event.pointerId);
  };

  canvas.addEventListener('pointerdown', pointerDown);
  canvas.addEventListener('pointermove', pointerMove);
  canvas.addEventListener('pointerup', pointerUp);
  canvas.addEventListener('pointercancel', pointerUp);
  window.addEventListener('resize', resize);

  const agentPositions = (elapsed) => {
    const positions = new Map();
    scene.agents.forEach((agent) => {
      const offset = [
        wrap(agent.start[0] + agent.velocity[0] * elapsed, -45, 45) - agent.start[0],
        agent.velocity[1] * elapsed,
        wrap(agent.start[2] + agent.velocity[2] * elapsed, -45, 45) - agent.start[2],
      ];
      positions.set(agent.id, offset);
      const index = (agent.id - 1) * 3;
      offsets[index] = offset[0];
      offsets[index + 1] = offset[1];
      offsets[index + 2] = offset[2];
    });
    return positions;
  };

  const updateCamera = (tallScreen) => {
    const radius = tallScreen ? 58 : 40;
    const eye = [
      Math.sin(yaw) * Math.cos(pitch) * radius,
      Math.sin(pitch) * radius,
      Math.cos(yaw) * Math.cos(pitch) * radius + 3,
    ];
    mat4Perspective(projection, (tallScreen ? 40 : 30) * DEG, width / height, .1, 180);
    if (tallScreen) projection[9] = -.36;
    else projection[8] = -.36;
    mat4LookAt(view, eye, [0, 0, 3], [0, 1, 0]);
    mat4Multiply(viewProjection, projection, view);
  };

  const updateLabels = (positions, now) => {
    if (now - lastTrackerUpdate < 250) return;
    lastTrackerUpdate = now;
    scene.agents.forEach((agent) => {
      const offset = positions.get(agent.id);
      const position = [
        agent.start[0] + offset[0],
        agent.start[1] + agent.size[1] / 2 + .45,
        agent.start[2] + offset[2],
      ];
      const projected = projectPoint(viewProjection, position);
      const label = labels.get(agent.id);
      const distanceFeet = Math.round(Math.hypot(position[0], position[1] - 1.9, position[2]) * 3.28084);
      const speedMph = Math.round(agent.speed * 2.23694);
      const distanceNode = root.querySelector(`[data-distance="${agent.id}"]`);
      const speedNode = root.querySelector(`[data-speed="${agent.id}"]`);
      if (distanceNode) distanceNode.textContent = `${distanceFeet} ft`;
      if (speedNode && speedNode.dataset.status !== 'true') speedNode.textContent = `${speedMph} mph`;
      const visible = projected.w > 0 && projected.z > -1 && projected.z < 1 &&
        Math.hypot(position[0], position[1] - 1.9, position[2]) <= 50;
      if (!visible) {
        label.hidden = true;
        return;
      }
      const left = clamp((projected.x * .5 + .5) * width - 58, 8, width - 124);
      const top = clamp((-projected.y * .5 + .5) * height - 42, 8, height - 44);
      label.hidden = false;
      label.style.transform = `translate(${left}px, ${top}px)`;
      label.textContent = `${agent.kind}, ${distanceFeet} ft`;
      label.classList.toggle('is-selected', agent.id === selected);
    });
  };

  const drawGround = (phase) => {
    gl.useProgram(groundProgram);
    bindAttribute(gl, groundProgram, 'aPosition', groundBuffer, 3);
    gl.uniformMatrix4fv(groundLocations.mvp, false, viewProjection);
    gl.uniform1f(groundLocations.phase, phase);
    gl.uniform1f(groundLocations.pulse, (phase / TAU) * 70);
    gl.disable(gl.DEPTH_TEST);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.drawArrays(gl.TRIANGLES, 0, 6);
  };

  const drawPoints = (phase) => {
    gl.useProgram(pointProgram);
    gl.bindBuffer(gl.ARRAY_BUFFER, pointBuffer);
    gl.enableVertexAttribArray(pointLocations.position);
    gl.vertexAttribPointer(pointLocations.position, 3, gl.FLOAT, false, 24, 0);
    gl.enableVertexAttribArray(pointLocations.intensity);
    gl.vertexAttribPointer(pointLocations.intensity, 1, gl.FLOAT, false, 24, 12);
    gl.enableVertexAttribArray(pointLocations.objectId);
    gl.vertexAttribPointer(pointLocations.objectId, 1, gl.FLOAT, false, 24, 16);
    gl.enableVertexAttribArray(pointLocations.azimuth);
    gl.vertexAttribPointer(pointLocations.azimuth, 1, gl.FLOAT, false, 24, 20);
    gl.uniformMatrix4fv(pointLocations.mvp, false, viewProjection);
    gl.uniform3fv(pointLocations.offsets, offsets);
    gl.uniform1f(pointLocations.phase, phase);
    gl.uniform1f(pointLocations.pixelRatio, pixelRatio);
    gl.uniform1f(pointLocations.firstTurn, firstTurn ? 1 : 0);
    gl.uniform1f(pointLocations.selected, selected);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.enable(gl.DEPTH_TEST);
    gl.depthMask(false);
    gl.drawArrays(gl.POINTS, 0, pointData.count);
    gl.depthMask(true);
  };

  const drawLines = (positions) => {
    gl.useProgram(lineProgram);
    bindAttribute(gl, lineProgram, 'aPosition', staticLineBuffer, 3);
    gl.uniformMatrix4fv(lineLocations.mvp, false, viewProjection);
    gl.uniform3f(lineLocations.offset, 0, 0, 0);
    gl.uniform4f(lineLocations.color, .07, .09, .13, .32);
    gl.disable(gl.DEPTH_TEST);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.drawArrays(gl.LINES, 0, staticLines.length / 3);

    scene.agents.forEach((agent) => {
      const offset = positions.get(agent.id);
      const lineData = boxLineVertices(agent.start, agent.size);
      const buffer = createBuffer(gl, new Float32Array(lineData));
      bindAttribute(gl, lineProgram, 'aPosition', buffer, 3);
      gl.uniform3f(lineLocations.offset, offset[0], offset[1], offset[2]);
      gl.uniform4f(lineLocations.color, agent.id === selected ? 1 : .9, agent.id === selected ? .42 : .29, .12, .9);
      gl.drawArrays(gl.LINES, 0, lineData.length / 3);
      gl.deleteBuffer(buffer);
    });
  };

  const render = (now) => {
    const delta = Math.min(.05, (now - lastFrame) / 1000);
    lastFrame = now;
    if (!reducedMotion) {
      if (!dragging) {
        yaw += .025 * delta + yawVelocity * delta;
        pitch = clamp(pitch + pitchVelocity * delta, .22, 1.2);
        yawVelocity *= Math.pow(.06, delta);
        pitchVelocity *= Math.pow(.06, delta);
      }
    }
    const elapsed = reducedMotion ? 0 : (now - (root.__lidarStarted || now)) / 1000;
    const phase = reducedMotion ? 0 : ((now - (root.__lidarStarted || now)) / 2400 * TAU) % TAU;
    if (!reducedMotion && previousPhase > phase) {
      turnCount++;
      firstTurn = false;
    }
    previousPhase = phase;
    const positions = agentPositions(elapsed);
    const tallScreen = height > width * 1.1;
    updateCamera(tallScreen);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    drawGround(reducedMotion ? 0 : phase);
    drawPoints(reducedMotion ? 0 : phase);
    drawLines(positions);
    updateLabels(positions, now);
    if (!reducedMotion) animationFrame = requestAnimationFrame(render);
  };

  root.__lidarStarted = performance.now();
  root.__lidarSelect = select;
  resize();
  select(selected);
  render(performance.now());

  const cleanup = () => {
    cancelAnimationFrame(animationFrame);
    canvas.removeEventListener('pointerdown', pointerDown);
    canvas.removeEventListener('pointermove', pointerMove);
    canvas.removeEventListener('pointerup', pointerUp);
    canvas.removeEventListener('pointercancel', pointerUp);
    window.removeEventListener('resize', resize);
    labelLayer.replaceChildren();
    labels.clear();
    delete root.__lidarSelect;
    delete root.__lidarStarted;
    gl.deleteBuffer(pointBuffer);
    gl.deleteBuffer(groundBuffer);
    gl.deleteBuffer(staticLineBuffer);
    gl.deleteProgram(pointProgram);
    gl.deleteProgram(groundProgram);
    gl.deleteProgram(lineProgram);
  };
  cleanup.select = select;
  return cleanup;
}

if (typeof window !== 'undefined') {
  window.LidarScan = { mount: mountLidar };
}
