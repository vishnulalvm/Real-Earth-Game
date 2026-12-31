/** F3: what a picture costs. */
import type { WebGLRenderer } from 'three'
export function createNumbers(renderer: WebGLRenderer, more: () => Record<string, string | number>) {
  const box = document.createElement('pre'); box.hidden = true
  box.style.cssText = 'position:fixed;top:12px;left:12px;margin:0;padding:8px 12px;border-radius:10px;background:rgb(10 13 16/.78);color:#dfe6ec;font:12px/1.5 ui-monospace,Menlo,monospace;pointer-events:none;z-index:5'
  document.body.append(box)
  const gl = renderer.getContext() as WebGL2RenderingContext, timer = gl.getExtension('EXT_disjoint_timer_query_webgl2') as { TIME_ELAPSED_EXT: number; GPU_DISJOINT_EXT: number } | null
  let query: WebGLQuery | null = null, open = false, gpu = 0, frames = 0, since = performance.now(), longest = 0, cpu = 0, start = 0, last = 0
  addEventListener('keydown', (e) => { if (e.key === 'F3') { e.preventDefault(); box.hidden = !box.hidden } })
  return {
    begin() { start = performance.now(); if (last) longest = Math.max(longest, start - last); last = start; if (!box.hidden && timer && !query) { query = gl.createQuery(); gl.beginQuery(timer.TIME_ELAPSED_EXT, query); open = true } },
    end() {
      if (open && timer) { gl.endQuery(timer.TIME_ELAPSED_EXT); open = false }
      if (query && timer && gl.getQueryParameter(query, gl.QUERY_RESULT_AVAILABLE)) { if (!gl.getParameter(timer.GPU_DISJOINT_EXT)) gpu = gl.getQueryParameter(query, gl.QUERY_RESULT) / 1e6; gl.deleteQuery(query); query = null }
      cpu += performance.now() - start; frames++
      const now = performance.now(); if (now - since < 500) return
      if (!box.hidden) {
        const m = (performance as { memory?: { usedJSHeapSize: number } }).memory, i = renderer.info
        const rows = { 'frames a second': Math.round((frames * 1000) / (now - since)), 'longest ms': longest.toFixed(1), 'calculation ms': (cpu / frames).toFixed(1), 'graphics ms': timer ? gpu.toFixed(1) : '?', 'draw calls': i.render.calls, triangles: i.render.triangles.toLocaleString('en'), 'shapes / pictures': `${i.memory.geometries} / ${i.memory.textures}`, 'memory MB': m ? Math.round(m.usedJSHeapSize / 1e6) : '?', ...more() }
        box.textContent = Object.entries(rows).map(([k, v]) => `${k.padEnd(18)} ${v}`).join('\n')
      }
      frames = 0; since = now; longest = 0; cpu = 0
    },
  }
}
