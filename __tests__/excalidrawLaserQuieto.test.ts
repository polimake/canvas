import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';

/**
 * El lienzo quieto no pide fotogramas (studio#461). Excalidraw miraba en CADA
 * fotograma si un compañero usaba el puntero láser, también sin compañeros. El
 * parche va a mano también en el compilado (vendor/EXCALIDRAW.md): aquí se
 * ejecuta el compilado de verdad.
 */
const dist = readFileSync(join(__dirname, '../vendor/excalidraw-dist/dist/prod/index.js'), 'utf8');

/** El cuerpo `{…}` que empieza en `desde`, contando llaves. */
function bloque(desde: number): string {
  let hondo = 0;
  for (let i = dist.indexOf('{', desde); i < dist.length; i++) {
    if (dist[i] === '{') hondo++;
    if (dist[i] === '}' && --hondo === 0) return dist.slice(dist.indexOf('{', desde), i + 1);
  }
  throw new Error('bloque sin cerrar');
}

/** `LaserTrails` compilado, con sus trazos cambiados por espías. */
function montar() {
  const dentro = dist.indexOf('wake(){');
  expect(dentro).toBeGreaterThan(0);
  const clase = bloque(dist.lastIndexOf('=class{', dentro));
  const [, trazo, color] = /this\.localTrail=new ([\w$]+)\(.*?fill:\(\)=>([\w$]+)\}/.exec(clase)!;
  const campo = /\(o,t\)\{this\.animationFrameHandler=o;this\.app=t;([\w$]+)\(this,"localTrail"\)/.exec(clase)![1];
  const colorDe = /laserColor\|\|([\w$]+)\(/.exec(clase)![1];
  const trazos: Array<Record<string, ReturnType<typeof vi.fn> | boolean>> = [];
  class Trazo {
    hasCurrentTrail = false;
    start = vi.fn();
    stop = vi.fn();
    hasLastPoint = () => false;
    addPointToPath = vi.fn();
    startPath = vi.fn(() => { this.hasCurrentTrail = true; });
    endPath = vi.fn(() => { this.hasCurrentTrail = false; });
    constructor() { trazos.push(this as never); }
  }
  const Laser = new Function(trazo, color, campo, colorDe, `return class${clase}`)(
    Trazo, 'red', (o: Record<string, unknown>, k: string, v: unknown) => { o[k] = v; }, () => 'blue',
  );
  const app = { state: { collaborators: new Map<string, unknown>() } };
  let fotograma: () => unknown = () => undefined;
  const bucle = { register: (_: unknown, cb: () => unknown) => { fotograma = cb; }, start: vi.fn(), stop: vi.fn() };
  const laser = new Laser(bucle, app);
  return { laser, app, bucle, trazos, fotograma: () => fotograma() };
}

describe('el puntero láser de los compañeros', () => {
  it('tras mirar, para: no encadena otro fotograma', () => {
    const { laser, fotograma } = montar();
    laser.start({});
    expect(fotograma()).toBe(true);
  });

  it('vuelve a mirar cuando cambian los compañeros, y pinta y cierra su trazo', () => {
    const { laser, app, bucle, trazos, fotograma } = montar();
    laser.wake();
    expect(bucle.start).not.toHaveBeenCalled(); // sin montar, no hay dónde pintar
    laser.start({});
    bucle.start.mockClear();

    const puntero = { x: 1, y: 2, tool: 'laser' };
    app.state.collaborators = new Map([['ana', { pointer: puntero, button: 'down' }]]);
    laser.wake();
    expect(bucle.start).toHaveBeenCalledWith(laser);
    fotograma();
    const suyo = trazos[1];
    expect(suyo.startPath).toHaveBeenCalledWith(1, 2);

    app.state.collaborators = new Map([['ana', { pointer: puntero, button: 'up' }]]);
    fotograma();
    expect(suyo.endPath).toHaveBeenCalled();

    app.state.collaborators = new Map([['luis', { pointer: { x: 0, y: 0, tool: 'pointer' }, button: 'up' }]]);
    fotograma();
    expect(suyo.stop).toHaveBeenCalled();
  });

  it('el lienzo avisa al cambiar los compañeros, en el compilado y en el fuente', () => {
    expect(dist).toMatch(/\.collaborators!==this\.state\.collaborators&&this\.laserTrails\.wake\(\)/);
    const app = readFileSync(join(__dirname, '../vendor/excalidraw/packages/excalidraw/components/App.tsx'), 'utf8');
    expect(app).toContain('this.laserTrails.wake()');
  });
});
