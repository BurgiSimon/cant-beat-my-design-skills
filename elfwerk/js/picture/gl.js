/* The little of WebGL2 that the picture needs, with the names said once. */

/* Compiles all programs side by side where the browser can, and waits without holding up the page.
   sources: { name: [vertex shader, fragment shader] }; the answer has the same names. */
export async function programs(gl, sources) {
  const parallel = gl.getExtension("KHR_parallel_shader_compile"), made = {};
  for (const [name, pair] of Object.entries(sources)) {
    const p = gl.createProgram(), shaders = pair.map((source, i) => {
      const s = gl.createShader(i ? gl.FRAGMENT_SHADER : gl.VERTEX_SHADER);
      gl.shaderSource(s, source);
      gl.compileShader(s);
      gl.attachShader(p, s);
      return s;
    });
    gl.linkProgram(p);
    made[name] = { p, shaders };
  }
  if (parallel) while (Object.values(made).some(({ p }) => !gl.getProgramParameter(p, parallel.COMPLETION_STATUS_KHR))) await new Promise((r) => setTimeout(r, 8));
  return Object.fromEntries(Object.entries(made).map(([name, { p, shaders }]) => {
    if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(`${name}: ${shaders.map((s) => gl.getShaderInfoLog(s)).join(" ")} ${gl.getProgramInfoLog(p)}`);
    shaders.forEach((s) => gl.deleteShader(s));
    return [name, { program: p, set: setters(gl, p) }];
  }));
}

/* set({ eye: [1, 2, 3], hour: 1, vp: matrix }) for the program in use; what the program does not know is passed over */
function setters(gl, program) {
  const known = new Map();
  for (let i = gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS) - 1; i >= 0; i--) {
    const { name, type, size } = gl.getActiveUniform(program, i), at = gl.getUniformLocation(program, name), many = size > 1;
    const put = {
      [gl.FLOAT]: (v) => many ? gl.uniform1fv(at, v) : gl.uniform1f(at, v),
      [gl.FLOAT_VEC2]: (v) => gl.uniform2fv(at, v),
      [gl.FLOAT_VEC3]: (v) => gl.uniform3fv(at, v),
      [gl.FLOAT_VEC4]: (v) => gl.uniform4fv(at, v),
      [gl.INT_VEC2]: (v) => gl.uniform2iv(at, v),
      [gl.FLOAT_MAT4]: (v) => gl.uniformMatrix4fv(at, false, v),
    }[type] ?? ((v) => many ? gl.uniform1iv(at, v) : gl.uniform1i(at, v)); // whole numbers, truths and textures
    known.set(name.replace("[0]", ""), put);
  }
  return (values) => { for (const name in values) known.get(name)?.(values[name]); };
}

const FORMATS = {
  RGBA8UI: ["RGBA_INTEGER", "UNSIGNED_BYTE"], RG8UI: ["RG_INTEGER", "UNSIGNED_BYTE"], R8UI: ["RED_INTEGER", "UNSIGNED_BYTE"],
  RGBA8: ["RGBA", "UNSIGNED_BYTE"], RG8: ["RG", "UNSIGNED_BYTE"], RGBA32F: ["RGBA", "FLOAT"], DEPTH_COMPONENT24: ["DEPTH_COMPONENT", "UNSIGNED_INT"],
};

export function texture(gl, format, width, height, data = null, { smooth = false, compare = false } = {}) {
  const t = gl.createTexture(), [layout, type] = FORMATS[format];
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, t);
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl[format], width, height, 0, gl[layout], gl[type], data);
  const filter = smooth ? gl.LINEAR : gl.NEAREST;
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  if (compare) gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
  return t;
}

/* Something to draw into: a colour texture, a depth texture or both */
export function target(gl, width, height, { color, depth, compare } = {}) {
  const f = gl.createFramebuffer(), t = { f, width, height };
  if (color) t.color = texture(gl, color, width, height);
  if (depth) t.depth = texture(gl, "DEPTH_COMPONENT24", width, height, null, { compare });
  gl.bindFramebuffer(gl.FRAMEBUFFER, f);
  if (color) gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t.color, 0);
  else { gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE); }
  if (depth) gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, t.depth, 0);
  t.free = () => { gl.deleteFramebuffer(f); gl.deleteTexture(t.color ?? null); gl.deleteTexture(t.depth ?? null); };
  return t;
}

/* Vertices for one kind of drawing. parts: [{ data, stride, each: true for one a copy, at: [[place, count, type, offset, whole or normalised]] }] */
export function vertices(gl, parts, index) {
  const vao = gl.createVertexArray(), buffers = [];
  gl.bindVertexArray(vao);
  for (const { data, stride = 0, each, at, usage } of parts) {
    const b = gl.createBuffer();
    buffers.push(b);
    gl.bindBuffer(gl.ARRAY_BUFFER, b);
    gl.bufferData(gl.ARRAY_BUFFER, data, usage ?? gl.STATIC_DRAW);
    for (const [place, count, type, offset = 0, kind] of at) {
      gl.enableVertexAttribArray(place);
      if (kind === "whole") gl.vertexAttribIPointer(place, count, gl[type], stride, offset);
      else gl.vertexAttribPointer(place, count, gl[type], kind === "normal", stride, offset);
      if (each) gl.vertexAttribDivisor(place, 1);
    }
  }
  if (index) {
    const b = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, b);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, index, gl.STATIC_DRAW);
  }
  gl.bindVertexArray(null);
  return { vao, buffers, count: index?.length ?? 0 };
}
