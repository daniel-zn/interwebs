// Thin WebGL2 layer: programs with typed uniform setters, vertex arrays, render targets.

export function createGL(canvas) {
  const gl = canvas.getContext('webgl2', {
    alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance',
  });
  if (!gl) return null;
  // On wide-gamut screens the red gets the full Display P3 red.
  try {
    if ('drawingBufferColorSpace' in gl && matchMedia('(color-gamut: p3)').matches) gl.drawingBufferColorSpace = 'display-p3';
  } catch { /* stays sRGB */ }
  return gl;
}

const SETTERS = {
  0x1406: (gl, l, v) => (v.length === undefined ? gl.uniform1f(l, v) : gl.uniform1fv(l, v)),
  0x8b50: (gl, l, v) => gl.uniform2fv(l, v),
  0x8b51: (gl, l, v) => gl.uniform3fv(l, v),
  0x8b52: (gl, l, v) => gl.uniform4fv(l, v),
  0x1404: (gl, l, v) => gl.uniform1i(l, v),
  0x8b5e: (gl, l, v) => gl.uniform1i(l, v),
  0x8b5b: (gl, l, v) => gl.uniformMatrix3fv(l, false, v),
  0x8b5c: (gl, l, v) => gl.uniformMatrix4fv(l, false, v),
  0x8dc5: (gl, l, v) => gl.uniform1i(l, v), // a cube of depths
};

/** Starts compiling every program at once; `finish` waits for them without blocking the page. */
export function compilePrograms(gl, sources) {
  const parallel = gl.getExtension('KHR_parallel_shader_compile');
  const building = Object.entries(sources).map(([name, [vs, fs]]) => {
    const p = gl.createProgram();
    const shaders = [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]].map(([type, src]) => {
      const s = gl.createShader(type);
      gl.shaderSource(s, `#version 300 es\n${src}`);
      gl.compileShader(s);
      gl.attachShader(p, s);
      return s;
    });
    gl.linkProgram(p);
    return { name, p, shaders };
  });
  const finishOne = ({ name, p, shaders }) => {
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
      const log = shaders.map((s) => gl.getShaderInfoLog(s)).join('\n') + gl.getProgramInfoLog(p);
      throw new Error(`shader "${name}": ${log}`);
    }
    const uniforms = {};
    const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < n; i++) {
      const info = gl.getActiveUniform(p, i);
      const key = info.name.replace('[0]', '');
      uniforms[key] = { loc: gl.getUniformLocation(p, info.name), set: SETTERS[info.type] };
    }
    return {
      name, p,
      use(...sets) {
        gl.useProgram(p);
        for (const values of sets) this.set(values);
        return this;
      },
      set(values) {
        for (const k in values) {
          const u = uniforms[k];
          if (u) u.set(gl, u.loc, values[k]);
        }
        return this;
      },
    };
  };
  return {
    async finish() {
      if (parallel) {
        while (building.some((b) => !gl.getProgramParameter(b.p, parallel.COMPLETION_STATUS_KHR))) {
          // (what a lost context was building never gets done, not even once the context is back)
          if (!gl.isProgram(building[0].p)) throw new Error('The graphics card let go of the shaders.');
          await new Promise((ok) => setTimeout(ok, 12));
        }
      }
      return Object.fromEntries(building.map((b) => [b.name, finishOne(b)]));
    },
  };
}

export function buffer(gl, data, usage = gl.STATIC_DRAW, target = gl.ARRAY_BUFFER) {
  const b = gl.createBuffer();
  gl.bindVertexArray(null);
  gl.bindBuffer(target, b);
  gl.bufferData(target, data, usage);
  return b;
}

/**
 * Vertex array from interleaved buffers.
 * layouts: [{ buffer, sizes: [3, 3, 1], first: location, divisor }], all floats, or with `parts` instead of sizes and
 * first: [[location, count, type], ...] of packed numbers, 0..1 or -1..1, `stride` bytes in all.
 */
export function vertexArray(gl, layouts, indexBuffer = null) {
  const vao = gl.createVertexArray();
  gl.bindVertexArray(vao);
  for (const { buffer: b, sizes, first, divisor = 0, parts, stride: bytes } of layouts) {
    gl.bindBuffer(gl.ARRAY_BUFFER, b);
    if (parts) {
      let offset = 0;
      for (const [at, count, type] of parts) {
        gl.enableVertexAttribArray(at);
        gl.vertexAttribPointer(at, count, type, true, bytes, offset);
        offset += type === gl.INT_2_10_10_10_REV ? 4 : count * (type === gl.SHORT ? 2 : 1);
      }
      continue;
    }
    const stride = sizes.reduce((a, c) => a + c, 0) * 4;
    let offset = 0;
    sizes.forEach((size, i) => {
      gl.enableVertexAttribArray(first + i);
      gl.vertexAttribPointer(first + i, size, gl.FLOAT, false, stride, offset);
      if (divisor) gl.vertexAttribDivisor(first + i, divisor);
      offset += size * 4;
    });
  }
  if (indexBuffer) gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, indexBuffer);
  gl.bindVertexArray(null);
  return vao;
}

export function texture(gl, w, h, internal, format, type, data = null, { filter = gl.LINEAR, wrap = gl.CLAMP_TO_EDGE, mips = false } = {}) {
  const t = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, t);
  gl.texImage2D(gl.TEXTURE_2D, 0, internal, w, h, 0, format, type, data);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mips ? gl.LINEAR_MIPMAP_LINEAR : filter);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
  if (mips) gl.generateMipmap(gl.TEXTURE_2D);
  return t;
}

/** A colour render target without depth, for post-processing. */
export function target(gl, w, h, fmt) {
  const tex = texture(gl, w, h, fmt.internal, fmt.format, fmt.type);
  const fb = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
  return { tex, fb, w, h, free() { gl.deleteTexture(tex); gl.deleteFramebuffer(fb); } };
}

/** Six square depth maps looking out from one point, for shadows. */
export function depthCube(gl, size) {
  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_CUBE_MAP, tex);
  gl.texStorage2D(gl.TEXTURE_CUBE_MAP, 1, gl.DEPTH_COMPONENT24, size, size);
  for (const [k, v] of [
    [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE],
    [gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE], [gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL],
  ]) gl.texParameteri(gl.TEXTURE_CUBE_MAP, k, v);
  const faces = [0, 1, 2, 3, 4, 5].map((i) => {
    const fb = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_CUBE_MAP_POSITIVE_X + i, tex, 0);
    gl.drawBuffers([gl.NONE]);
    gl.readBuffer(gl.NONE);
    return fb;
  });
  const ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
  return { tex, faces, size, ok };
}

/** A depth texture the scene's depth can be copied into. */
export function depthTarget(gl, w, h) {
  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, w, h);
  for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.NEAREST);
  for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE);
  const fb = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, tex, 0);
  gl.drawBuffers([gl.NONE]);
  gl.readBuffer(gl.NONE);
  return { tex, fb, w, h, free() { gl.deleteTexture(tex); gl.deleteFramebuffer(fb); } };
}

/** The multisampled scene target with depth. */
export function sceneTarget(gl, w, h, fmt, samples) {
  const fb = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
  const color = gl.createRenderbuffer(), depth = gl.createRenderbuffer();
  gl.bindRenderbuffer(gl.RENDERBUFFER, color);
  gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, fmt.internal, w, h);
  gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, color);
  gl.bindRenderbuffer(gl.RENDERBUFFER, depth);
  gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, gl.DEPTH_COMPONENT24, w, h);
  gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, depth);
  const ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
  return { fb, w, h, ok, free() { gl.deleteRenderbuffer(color); gl.deleteRenderbuffer(depth); gl.deleteFramebuffer(fb); } };
}

/** Best colour format this GPU can render to with multisampling. */
export function pickFormat(gl) {
  const float = gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float');
  const fmt = float
    ? { internal: gl.RGBA16F, format: gl.RGBA, type: gl.HALF_FLOAT, hdr: true }
    : { internal: gl.RGBA8, format: gl.RGBA, type: gl.UNSIGNED_BYTE, hdr: false };
  gl.getExtension('OES_texture_float_linear');
  const samples = gl.getInternalformatParameter(gl.RENDERBUFFER, fmt.internal, gl.SAMPLES) || [];
  fmt.maxSamples = samples.length ? Math.max(...samples) : 0;
  return fmt;
}
