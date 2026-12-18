/// <reference types="vite/client" />
// QA harness (not shipped): renders the Grip Studio headlessly for tools/hands/web/shoot.mjs.
import '../../../src/studio/grip/grip-studio.css';
import { GripStudio, mountGripStudio, type GripId, type CameraPreset } from '../../../src/studio/grip/index';

const q = new URLSearchParams(location.search);
const model = q.get('model') ?? '/public/models/hands.glb';
declare global { interface Window { qa: unknown; qaReady: boolean; qaError?: string; __studio?: GripStudio } }

async function main() {
  if (q.get('mode') === 'ui') {
    document.getElementById('solo')!.classList.add('hidden');
    const m = await mountGripStudio(document.getElementById('ui')!, { modelUrl: model, family: 'full' });
    window.qa = {
      set: (o: { grip?: GripId; strength?: number; cutaway?: boolean; view?: CameraPreset; lh?: boolean }) => {
        if (o.grip) m.studio.setGrip(o.grip);
        if (o.strength !== undefined) m.studio.setStrength(o.strength);
        if (o.cutaway !== undefined) m.studio.setCutaway(o.cutaway);
        if (o.lh !== undefined) m.studio.setHandedness(o.lh ? 'LH' : 'RH');
        if (o.view) m.studio.setView(o.view, false);
        m.studio.renderNow(); return m.studio.readout();
      },
    };
  } else {
    document.getElementById('ui')!.classList.add('hidden');
    const studio = new GripStudio({ canvas: document.getElementById('c') as HTMLCanvasElement, modelUrl: model, preserveDrawingBuffer: true, pixelRatio: 1 });
    await studio.load();
    window.__studio = studio; // QA/debug access only (harness is never shipped)
    window.qa = {
      set: (o: { grip?: GripId; strength?: number; pressure?: number; cutaway?: boolean; heatmap?: boolean; sight?: boolean; knuckles?: boolean;
        lh?: boolean; view?: CameraPreset; zoom?: number; orbit?: number; build?: number }) => {
        studio.exitBuildSequence();
        if (o.grip) studio.setGrip(o.grip);
        if (o.strength !== undefined) studio.setStrength(o.strength);
        if (o.pressure !== undefined) studio.setPressure(o.pressure);
        studio.setCutaway(!!o.cutaway); studio.setHeatmap(o.heatmap ?? true); studio.setSightlines(o.sight ?? true);
        studio.setKnuckles(o.knuckles ?? true); studio.setHandedness(o.lh ? 'LH' : 'RH');
        if (o.build !== undefined) studio.setBuildStep(o.build);
        studio.setView(o.view ?? 'golfer', false);
        if (o.zoom) studio.setZoom(o.zoom);
        if (o.orbit) studio.orbit(o.orbit);
        studio.renderNow(); return studio.readout();
      },
    };
  }
  window.qaReady = true;
}
main().catch((e) => { window.qaError = String(e && (e as Error).stack || e); });
