import type { Plugin } from 'vite';

/**
 * Pure-JavaScript, zero-eval / zero-`new Function` drop-in replacement for ndarray@1.0.19
 * bundled inside `@imgly/background-removal/dist/index.mjs`.
 *
 * Upstream `ndarray@1.0.19` compiles class constructors via `new Function(...)`, which
 * throws an EvalError under strict Content Security Policy (`script-src` without `'unsafe-eval'`).
 * This replacement preserves the exact ndarray API and dtype detection with zero dynamic code eval.
 */
const CSP_SAFE_NDARRAY_COMMONJS = `var require_ndarray = __commonJS({
  "csp-safe-ndarray"(exports, module) {
    var isBuffer = require_is_buffer();
    var hasTypedArrays = typeof Float64Array !== "undefined";

    function arrayDType(data) {
      if (isBuffer(data)) return "buffer";
      if (hasTypedArrays) {
        switch (Object.prototype.toString.call(data)) {
          case "[object Float64Array]": return "float64";
          case "[object Float32Array]": return "float32";
          case "[object Int8Array]": return "int8";
          case "[object Int16Array]": return "int16";
          case "[object Int32Array]": return "int32";
          case "[object Uint8Array]": return "uint8";
          case "[object Uint16Array]": return "uint16";
          case "[object Uint32Array]": return "uint32";
          case "[object Uint8ClampedArray]": return "uint8_clamped";
          case "[object BigInt64Array]": return "bigint64";
          case "[object BigUint64Array]": return "biguint64";
        }
      }
      if (Array.isArray(data)) return "array";
      return "generic";
    }

    function computeOrder(stride) {
      var d = stride.length;
      if (d <= 1) return d === 1 ? [0] : [];
      var pairs = new Array(d);
      for (var i = 0; i < d; ++i) {
        pairs[i] = [Math.abs(stride[i]), i];
      }
      pairs.sort(function(a, b) { return a[0] - b[0]; });
      var out = new Array(d);
      for (var j = 0; j < d; ++j) {
        out[j] = pairs[j][1];
      }
      return out;
    }

    function CspSafeNDArray(data, shape, stride, offset, dtype) {
      this.data = data;
      this.shape = shape;
      this.stride = stride;
      this.offset = offset | 0;
      this.dtype = dtype;
      this.dimension = shape.length;
    }

    Object.defineProperty(CspSafeNDArray.prototype, "size", {
      get: function() {
        var s = 1;
        for (var i = 0; i < this.shape.length; ++i) s *= this.shape[i];
        return s;
      }
    });

    Object.defineProperty(CspSafeNDArray.prototype, "order", {
      get: function() {
        return computeOrder(this.stride);
      }
    });

    CspSafeNDArray.prototype.index = function() {
      var d = this.dimension;
      var idx = this.offset;
      var st = this.stride;
      if (d === 3) return idx + st[0] * arguments[0] + st[1] * arguments[1] + st[2] * arguments[2];
      if (d === 4) return idx + st[0] * arguments[0] + st[1] * arguments[1] + st[2] * arguments[2] + st[3] * arguments[3];
      if (d === 2) return idx + st[0] * arguments[0] + st[1] * arguments[1];
      if (d === 1) return idx + st[0] * arguments[0];
      for (var i = 0; i < d; ++i) idx += st[i] * arguments[i];
      return idx;
    };

    CspSafeNDArray.prototype.get = function() {
      var d = this.dimension;
      var idx = this.offset;
      var st = this.stride;
      if (d === 3) idx += st[0] * arguments[0] + st[1] * arguments[1] + st[2] * arguments[2];
      else if (d === 4) idx += st[0] * arguments[0] + st[1] * arguments[1] + st[2] * arguments[2] + st[3] * arguments[3];
      else if (d === 2) idx += st[0] * arguments[0] + st[1] * arguments[1];
      else if (d === 1) idx += st[0] * arguments[0];
      else {
        for (var i = 0; i < d; ++i) idx += st[i] * arguments[i];
      }
      return this.dtype === "generic" ? this.data.get(idx) : this.data[idx];
    };

    CspSafeNDArray.prototype.set = function() {
      var d = this.dimension;
      var idx = this.offset;
      var st = this.stride;
      if (d === 3) {
        idx += st[0] * arguments[0] + st[1] * arguments[1] + st[2] * arguments[2];
        var v3 = arguments[3];
        return this.dtype === "generic" ? this.data.set(idx, v3) : (this.data[idx] = v3);
      }
      if (d === 4) {
        idx += st[0] * arguments[0] + st[1] * arguments[1] + st[2] * arguments[2] + st[3] * arguments[3];
        var v4 = arguments[4];
        return this.dtype === "generic" ? this.data.set(idx, v4) : (this.data[idx] = v4);
      }
      if (d === 2) {
        idx += st[0] * arguments[0] + st[1] * arguments[1];
        var v2 = arguments[2];
        return this.dtype === "generic" ? this.data.set(idx, v2) : (this.data[idx] = v2);
      }
      if (d === 1) {
        idx += st[0] * arguments[0];
        var v1 = arguments[1];
        return this.dtype === "generic" ? this.data.set(idx, v1) : (this.data[idx] = v1);
      }
      for (var i = 0; i < d; ++i) idx += st[i] * arguments[i];
      var val = arguments[d];
      return this.dtype === "generic" ? this.data.set(idx, val) : (this.data[idx] = val);
    };

    CspSafeNDArray.prototype.hi = function() {
      var d = this.dimension;
      var nextShape = new Array(d);
      for (var i = 0; i < d; ++i) {
        var arg = arguments[i];
        nextShape[i] = typeof arg !== "number" || arg < 0 ? this.shape[i] : arg | 0;
      }
      return new CspSafeNDArray(this.data, nextShape, this.stride.slice(), this.offset, this.dtype);
    };

    CspSafeNDArray.prototype.lo = function() {
      var d = this.dimension;
      var nextShape = this.shape.slice();
      var nextOffset = this.offset;
      for (var i = 0; i < d; ++i) {
        var arg = arguments[i];
        if (typeof arg === "number" && arg >= 0) {
          var v = arg | 0;
          nextOffset += this.stride[i] * v;
          nextShape[i] -= v;
        }
      }
      return new CspSafeNDArray(this.data, nextShape, this.stride.slice(), nextOffset, this.dtype);
    };

    CspSafeNDArray.prototype.step = function() {
      var d = this.dimension;
      var nextShape = this.shape.slice();
      var nextStride = this.stride.slice();
      var nextOffset = this.offset;
      for (var i = 0; i < d; ++i) {
        var arg = arguments[i];
        if (typeof arg === "number") {
          var v = arg | 0;
          if (v < 0) {
            nextOffset += nextStride[i] * (nextShape[i] - 1);
            nextShape[i] = Math.ceil(-nextShape[i] / v);
          } else {
            nextShape[i] = Math.ceil(nextShape[i] / v);
          }
          nextStride[i] *= v;
        }
      }
      return new CspSafeNDArray(this.data, nextShape, nextStride, nextOffset, this.dtype);
    };

    CspSafeNDArray.prototype.transpose = function() {
      var d = this.dimension;
      var nextShape = new Array(d);
      var nextStride = new Array(d);
      for (var i = 0; i < d; ++i) {
        var axis = arguments[i] === undefined ? i : arguments[i] | 0;
        nextShape[i] = this.shape[axis];
        nextStride[i] = this.stride[axis];
      }
      return new CspSafeNDArray(this.data, nextShape, nextStride, this.offset, this.dtype);
    };

    CspSafeNDArray.prototype.pick = function() {
      var d = this.dimension;
      var nextShape = [];
      var nextStride = [];
      var nextOffset = this.offset;
      for (var i = 0; i < d; ++i) {
        var arg = arguments[i];
        if (typeof arg === "number" && arg >= 0) {
          nextOffset = (nextOffset + this.stride[i] * (arg | 0)) | 0;
        } else {
          nextShape.push(this.shape[i]);
          nextStride.push(this.stride[i]);
        }
      }
      return new CspSafeNDArray(this.data, nextShape, nextStride, nextOffset, this.dtype);
    };

    function wrappedNDArrayCtor(data, shape, stride, offset) {
      if (data === void 0) {
        return new CspSafeNDArray([], [], [], 0, "array");
      }
      if (typeof data === "number") {
        data = [data];
      }
      if (shape === void 0) {
        shape = [data.length];
      }
      var d = shape.length;
      if (stride === void 0) {
        stride = new Array(d);
        for (var i = d - 1, sz = 1; i >= 0; --i) {
          stride[i] = sz;
          sz *= shape[i];
        }
      }
      if (offset === void 0) {
        offset = 0;
        for (var j = 0; j < d; ++j) {
          if (stride[j] < 0) {
            offset -= (shape[j] - 1) * stride[j];
          }
        }
      }
      return new CspSafeNDArray(data, shape.slice(), stride.slice(), offset, arrayDType(data));
    }

    module.exports = wrappedNDArrayCtor;
  }
});`;

const NDARRAY_BLOCK_REGEX =
  /var require_ndarray = __commonJS\(\{[\s\S]*?module\.exports = wrappedNDArrayCtor;\s*\}\s*\}\);/;

const LODASH_ROOT_EVAL_REGEX = /Function\(["']return this["']\)\(\)/g;

/**
 * Rewrites `@imgly/background-removal` source code so it never invokes `new Function` or `Function(...)`,
 * enabling execution under strict CSP (`script-src` with `'wasm-unsafe-eval'` and without `'unsafe-eval'`).
 */
export function patchImglyCspSource(code: string): string {
  let patched = code;
  if (NDARRAY_BLOCK_REGEX.test(patched)) {
    patched = patched.replace(NDARRAY_BLOCK_REGEX, CSP_SAFE_NDARRAY_COMMONJS);
  }
  if (LODASH_ROOT_EVAL_REGEX.test(patched)) {
    patched = patched.replace(LODASH_ROOT_EVAL_REGEX, 'globalThis');
  }
  return patched;
}

export function createCspSafeImglyPlugin(): Plugin {
  return {
    name: 'csp-safe-imgly-ndarray',
    enforce: 'pre',
    transform(code, id) {
      const normalizedId = id.replace(/\\/g, '/');
      if (!normalizedId.includes('@imgly/background-removal')) {
        return null;
      }
      const patched = patchImglyCspSource(code);
      if (patched === code) {
        return null;
      }
      return {
        code: patched,
        map: null,
      };
    },
  };
}
