import React, { useEffect, useImperativeHandle, useRef } from "react";
import type { GradeCameraProps } from "./GradedPhotoCamera";

export const hasGradedCamera = true;
export default function GradedPhotoCamera({ ref, facing, grade, onReady, onFailure }: GradeCameraProps) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const current = useRef({ grade, onReady, onFailure });
  current.current = { grade, onReady, onFailure };
  const shown = useRef<number[] | undefined>(undefined);
  useImperativeHandle(ref, () => ({ async capture(expected) {
    if (!canvas.current || !shown.current || !expected.every((v, i) => v === shown.current![i])) {
      throw new Error("Camera is warming up");
    }
    return canvas.current.toDataURL("image/jpeg", 0.97);
  } }), []);
  useEffect(() => {
    let cancelled = false, raf = 0;
    let stream: MediaStream | undefined;
    const video = document.createElement("video");
    video.playsInline = true;
    video.muted = true;
    const target = canvas.current!;
    const gl = target.getContext("webgl", { alpha: false, preserveDrawingBuffer: true });
    const program = gl?.createProgram();
    let texture: WebGLTexture | null = null, buffer: WebGLBuffer | null = null;
    async function start() {
      if (!gl || !program) throw new Error("WebGL unavailable");
      for (const [type, source] of [
        [gl.VERTEX_SHADER, "attribute vec2 p; varying vec2 uv; void main(){gl_Position=vec4(p,0.,1.);uv=p*.5+.5;}"],
        [gl.FRAGMENT_SHADER, "precision highp float; varying vec2 uv; uniform sampler2D media; uniform vec4 r,g,b,a,bias; uniform vec2 crop; uniform float flip; void main(){vec2 q=(uv-.5)*crop+.5;vec4 s=texture2D(media,vec2(mix(q.x,1.-q.x,flip),1.-q.y));gl_FragColor=clamp(vec4(dot(r,s),dot(g,s),dot(b,s),dot(a,s))+bias,0.,1.);}"],
      ] as const) {
        const shader = gl.createShader(type)!;
        gl.shaderSource(shader, source); gl.compileShader(shader);
        if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error("Invalid camera shader");
        gl.attachShader(program, shader); gl.deleteShader(shader);
      }
      gl.linkProgram(program);
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error("Invalid camera program");
      gl.useProgram(program);
      buffer = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1,1,-1,-1,1,1,1]), gl.STATIC_DRAW);
      const pos = gl.getAttribLocation(program, "p");
      gl.enableVertexAttribArray(pos); gl.vertexAttribPointer(pos, 2, gl.FLOAT, false, 0, 0);
      texture = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, texture);
      for (const key of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, key, gl.LINEAR);
      for (const key of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, key, gl.CLAMP_TO_EDGE);
      const uniforms = ["r","g","b","a","bias","crop","flip"].map(k => gl.getUniformLocation(program,k));
      stream = await navigator.mediaDevices.getUserMedia({ audio:false, video:{ facingMode:facing === "front" ? "user" : "environment", width:{ideal:1920}, height:{ideal:1080} } });
      if (cancelled) { stream.getTracks().forEach(t => t.stop()); return; }
      video.srcObject = stream; await video.play();
      const draw = () => {
        if (cancelled) return;
        if (video.readyState >= 2 && video.videoWidth && !gl.isContextLost()) {
          const ratio = (9/16) / (video.videoWidth / video.videoHeight);
          gl.uniform2f(uniforms[5], Math.min(1,ratio), Math.min(1,1/ratio));
          gl.uniform1f(uniforms[6], facing === "front" ? 1 : 0);
          const m = current.current.grade;
          for (let i=0;i<4;i++) gl.uniform4fv(uniforms[i], m.slice(i*5,i*5+4));
          gl.uniform4f(uniforms[4], m[4], m[9], m[14], m[19]);
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, video);
          gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
          const first = !shown.current; shown.current = m;
          if (first) current.current.onReady();
        }
        raf = requestAnimationFrame(draw);
      };
      draw();
    }
    start().catch(() => { if (!cancelled) current.current.onFailure(); });
    return () => {
      cancelled = true; shown.current = undefined; cancelAnimationFrame(raf);
      stream?.getTracks().forEach(t => t.stop()); video.srcObject = null;
      if (gl) { gl.deleteTexture(texture); gl.deleteBuffer(buffer); if (program) gl.deleteProgram(program); }
    };
  }, [facing]);
  return <canvas ref={canvas} width={720} height={1280} style={{width:"100%",height:"100%",display:"block"}} />;
}
