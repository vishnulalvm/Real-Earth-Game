/** Waiting for the graphics card without standing still. */
import type { Camera, Object3D, Scene, WebGLRenderer, WebGLRenderTarget } from 'three'

/** Resolves when the card has done everything that it was given until now. Never waits for ever: a lost card answers nothing. */
export function cardDone(renderer: WebGLRenderer, most = 8000): Promise<void> {
  const gl = renderer.getContext() as WebGL2RenderingContext, sent = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0), from = performance.now(); gl.flush(); if (!sent) return Promise.resolve()
  return new Promise((done) => { const look = () => { if (gl.isContextLost() || gl.getSyncParameter(sent, gl.SYNC_STATUS) === gl.SIGNALED || performance.now() - from > most) { gl.deleteSync(sent); done() } else setTimeout(look, 8) }; setTimeout(look, 4) })
}
/**
 * Translates the programs of a thing beside the drawing. Many phones cannot say when a program is ready, and three.js then asks at once, which stops the page until it is. So here the card is waited for.
 * `target`: where it will be drawn to, if not to the screen, for that is another program.
 */
export async function translated(renderer: WebGLRenderer, thing: Object3D, camera: Camera, scene?: Scene, target?: WebGLRenderTarget): Promise<void> {
  const before = renderer.getRenderTarget(); if (target) renderer.setRenderTarget(target)
  const there = renderer.compileAsync(thing, camera, scene); if (target) renderer.setRenderTarget(before)
  await cardDone(renderer); await there
}
