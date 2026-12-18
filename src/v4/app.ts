import {
  CHECKPOINTS,
  CLUBS,
  DRILLS,
  GRIPS,
  type CameraView,
  type CheckpointId,
  type ClubId,
  type GripId,
} from './data';
import { SwingStage } from './swing-stage';

type TabId = 'swing' | 'drills';

interface GripsManifest {
  interlock?: { video?: string | null; poster?: string | null };
  reverseOverlap?: { video?: string | null; poster?: string | null };
}

interface DrillsManifest {
  ready?: string[];
}

const CAMERA_ORDER: readonly CameraView[] = ['face', 'dtl', 'orbit'];
const CAMERA_LABELS: Record<CameraView, string> = {
  face: 'Face-On',
  dtl: 'DTL',
  orbit: 'Orbit',
};
const SPEEDS = [1, 0.5, 0.25] as const;

function nearestCheckpoint(t: number, cpMap: Record<CheckpointId, number>): CheckpointId {
  let best: CheckpointId = CHECKPOINTS[0].id;
  let bestDist = Math.abs(t - cpMap[best]);
  for (const cp of CHECKPOINTS) {
    const d = Math.abs(t - cpMap[cp.id]);
    if (d < bestDist) {
      best = cp.id;
      bestDist = d;
    }
  }
  return best;
}

function magneticSnap(raw: number, cpMap: Record<CheckpointId, number>): number {
  for (const cp of CHECKPOINTS) {
    const target = cpMap[cp.id];
    if (Math.abs(raw - target) < 0.032) return target;
  }
  return raw;
}

export function initV4Studio(): void {
  const root = document.getElementById('v4-app');
  if (!root) return;

  const baseRaw = root.dataset.base || '/';
  const base = baseRaw.endsWith('/') ? baseRaw : baseRaw + '/';
  const initialTab = (root.dataset.initialTab === 'drills' ? 'drills' : 'swing') as TabId;

  const screenSwing = document.getElementById('screen-swing')!;
  const screenDrills = document.getElementById('screen-drills')!;
  const canvas = document.getElementById('swing-canvas') as HTMLCanvasElement;

  const tabBtns = Array.from(document.querySelectorAll<HTMLButtonElement>('[data-tab-btn]'));
  const clubBtns = Array.from(document.querySelectorAll<HTMLButtonElement>('[data-club]'));
  const camBtn = document.getElementById('btn-camera') as HTMLButtonElement;
  const camLabel = document.getElementById('camera-label')!;
  const gripBtn = document.getElementById('btn-grip') as HTMLButtonElement;
  const creditsBtn = document.getElementById('btn-credits') as HTMLButtonElement;

  const playBtn = document.getElementById('btn-play') as HTMLButtonElement;
  const playGlyph = document.getElementById('play-glyph')!;
  const speedBtn = document.getElementById('btn-speed') as HTMLButtonElement;
  const scrubber = document.getElementById('swing-scrubber') as HTMLInputElement;
  const cpDots = Array.from(document.querySelectorAll<HTMLButtonElement>('[data-cp-id]'));
  const cuePill = document.getElementById('feel-cue-text')!;
  const cuePhase = document.getElementById('feel-cue-phase')!;

  // Overlays / Sheets
  const gripOverlay = document.getElementById('grip-overlay')!;
  const gripCloseBtn = document.getElementById('btn-grip-close')!;
  const gripTabBtns = Array.from(document.querySelectorAll<HTMLButtonElement>('[data-grip-id]'));
  const gripSubtitle = document.getElementById('grip-subtitle')!;
  const gripMediaWrap = document.getElementById('grip-media-wrap')!;
  const gripCpBtns = Array.from(document.querySelectorAll<HTMLButtonElement>('[data-grip-cp]'));
  const gripCueText = document.getElementById('grip-cue-text')!;

  const drillSheet = document.getElementById('drill-sheet')!;
  const drillCloseBtn = document.getElementById('btn-drill-close')!;
  const drillSheetTitle = document.getElementById('drill-sheet-title')!;
  const drillSheetFocus = document.getElementById('drill-sheet-focus')!;
  const drillSheetMedia = document.getElementById('drill-sheet-media')!;
  const drillSheetCue = document.getElementById('drill-sheet-cue')!;
  const drillSheetCps = document.getElementById('drill-sheet-cps')!;
  const drillSheetRep = document.getElementById('drill-sheet-rep')!;

  const creditsSheet = document.getElementById('credits-sheet')!;
  const creditsCloseBtn = document.getElementById('btn-credits-close')!;

  let activeClub: ClubId = 'driver';
  let activeCamIdx = 0;
  let activeSpeedIdx = 0;
  let activeCp: CheckpointId = 'setup';
  let activeCheckpoints: Record<CheckpointId, number> = {
    setup: 0.0,
    top: 0.36,
    impact: 0.68,
    finish: 1.0,
  };
  let activeGrip: GripId = 'interlock';
  let activeGripCp = 0;
  let isScrubbing = false;

  let gripsManifest: GripsManifest = {};
  const readyDrills = new Set<string>(DRILLS.map((d) => d.slug));

  const updateCue = (cpId: CheckpointId) => {
    activeCp = cpId;
    const cpObj = CHECKPOINTS.find((c) => c.id === cpId) || CHECKPOINTS[0];
    cuePhase.textContent = cpObj.label;
    cuePill.textContent = CLUBS[activeClub].cues[cpId];
    for (const dot of cpDots) {
      const match = dot.dataset.cpId === cpId;
      dot.classList.toggle('is-active', match);
      dot.setAttribute('aria-pressed', match ? 'true' : 'false');
    }
  };

  const updatePlayButton = (playing: boolean) => {
    playBtn.setAttribute('aria-label', playing ? 'Pause swing' : 'Play swing');
    playBtn.dataset.playing = playing ? 'true' : 'false';
    playGlyph.textContent = playing ? '❚❚' : '▶';
  };

  const stage = new SwingStage(canvas, base, {
    onProgress: (t) => {
      if (!isScrubbing) {
        scrubber.value = String(Math.round(t * 1000));
      }
      const cp = nearestCheckpoint(t, activeCheckpoints);
      if (cp !== activeCp) updateCue(cp);
    },
    onPlayStateChange: (playing) => {
      updatePlayButton(playing);
    },
    onCheckpointsChange: (cps) => {
      activeCheckpoints = { ...cps };
      const t = Number(scrubber.value) / 1000;
      updateCue(nearestCheckpoint(t, activeCheckpoints));
    },
  });

  // Tab switching
  const setTab = (tab: TabId, pushUrl = false) => {
    const isSwing = tab === 'swing';
    screenSwing.hidden = !isSwing;
    screenDrills.hidden = isSwing;
    stage.setActive(isSwing);
    for (const btn of tabBtns) {
      const on = btn.dataset.tabBtn === tab;
      btn.classList.toggle('is-active', on);
      btn.setAttribute('aria-selected', on ? 'true' : 'false');
    }
    if (pushUrl) {
      const targetUrl = tab === 'drills' ? base + 'drills/' : base;
      try {
        window.history.replaceState({}, '', targetUrl);
      } catch {
        // Ignore history restrictions in sandboxed environments
      }
    }
  };

  for (const btn of tabBtns) {
    btn.addEventListener('click', () => {
      const target = btn.dataset.tabBtn === 'drills' ? 'drills' : 'swing';
      closeAllSheets();
      setTab(target, true);
    });
  }

  // Club switching
  const setClub = (club: ClubId) => {
    activeClub = club;
    for (const btn of clubBtns) {
      const on = btn.dataset.club === club;
      btn.classList.toggle('is-active', on);
      btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    }
    stage.setClub(club);
    updateCue(activeCp);
  };

  for (const btn of clubBtns) {
    btn.addEventListener('click', () => {
      const id = btn.dataset.club as ClubId;
      if (id && id in CLUBS) setClub(id);
    });
  }

  // Camera cycle button
  camBtn.addEventListener('click', () => {
    activeCamIdx = (activeCamIdx + 1) % CAMERA_ORDER.length;
    const nextView = CAMERA_ORDER[activeCamIdx];
    camLabel.textContent = CAMERA_LABELS[nextView];
    stage.setCameraView(nextView);
  });

  // Play / Pause
  playBtn.addEventListener('click', () => {
    stage.setPlaying(!stage.isPlaying());
  });

  // Speed toggle (1x -> 0.5x -> 0.25x -> 1x)
  speedBtn.addEventListener('click', () => {
    activeSpeedIdx = (activeSpeedIdx + 1) % SPEEDS.length;
    const spd = SPEEDS[activeSpeedIdx];
    speedBtn.textContent = spd + '×';
    stage.setSpeed(spd);
  });

  // Magnetic scrubber
  scrubber.addEventListener('pointerdown', () => {
    isScrubbing = true;
    stage.setPlaying(false);
  });
  scrubber.addEventListener('input', () => {
    stage.setPlaying(false);
    const raw = Number(scrubber.value) / 1000;
    const snapped = magneticSnap(raw, activeCheckpoints);
    if (snapped !== raw) {
      scrubber.value = String(Math.round(snapped * 1000));
    }
    stage.setProgress(snapped);
    updateCue(nearestCheckpoint(snapped, activeCheckpoints));
  });
  scrubber.addEventListener('pointerup', () => {
    isScrubbing = false;
  });
  scrubber.addEventListener('change', () => {
    isScrubbing = false;
  });

  // 4 Magnetic checkpoint dots
  for (const dot of cpDots) {
    dot.addEventListener('click', () => {
      const id = dot.dataset.cpId as CheckpointId;
      if (!(id in activeCheckpoints)) return;
      const targetT = activeCheckpoints[id];
      stage.setPlaying(false);
      scrubber.value = String(Math.round(targetT * 1000));
      stage.setProgress(targetT);
      updateCue(id);
    });
  }

  // Sheets helper
  const closeAllSheets = () => {
    gripOverlay.hidden = true;
    drillSheet.hidden = true;
    creditsSheet.hidden = true;
    const v = drillSheetMedia.querySelector('video');
    if (v) v.pause();
    const gv = gripMediaWrap.querySelector('video');
    if (gv) gv.pause();
  };

  // Grip Close-Up Overlay
  const renderGripView = () => {
    const spec = GRIPS[activeGrip];
    gripSubtitle.textContent = spec.subtitle;
    for (const btn of gripTabBtns) {
      const on = btn.dataset.gripId === activeGrip;
      btn.classList.toggle('is-active', on);
      btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    }

    const entry = gripsManifest[activeGrip];
    gripMediaWrap.innerHTML = '';

    if (entry?.video) {
      const vid = document.createElement('video');
      vid.className = 'grip-media-video';
      vid.src = base + 'assets/renders/grips/' + entry.video;
      if (entry.poster) vid.poster = base + 'assets/renders/grips/' + entry.poster;
      vid.playsInline = true;
      vid.muted = true;
      vid.autoplay = true;
      vid.loop = true;
      vid.addEventListener('error', () => {
        gripMediaWrap.innerHTML = '';
        gripMediaWrap.appendChild(createGripStudioPlate(spec.subtitle));
      });
      gripMediaWrap.appendChild(vid);
      vid.play().catch(() => {});
    } else if (entry?.poster) {
      const img = document.createElement('img');
      img.className = 'grip-media-video';
      img.src = base + 'assets/renders/grips/' + entry.poster;
      img.alt = spec.subtitle;
      gripMediaWrap.appendChild(img);
    } else {
      gripMediaWrap.appendChild(createGripStudioPlate(spec.subtitle));
    }

    // 3 interactive checkpoint buttons
    spec.checkpoints.forEach((cp, idx) => {
      const btn = gripCpBtns[idx];
      if (!btn) return;
      btn.textContent = (idx + 1) + '. ' + cp.title;
      const on = idx === activeGripCp;
      btn.classList.toggle('is-active', on);
      btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    const currentCp = spec.checkpoints[activeGripCp] || spec.checkpoints[0];
    gripCueText.textContent = currentCp.cue;

    // Update hotspot pin highlight inside studio plate if present
    const pins = gripMediaWrap.querySelectorAll<HTMLElement>('[data-pin-idx]');
    pins.forEach((pin) => {
      pin.classList.toggle('is-active', Number(pin.dataset.pinIdx) === activeGripCp);
    });
  };

  const createGripStudioPlate = (title: string): HTMLElement => {
    const plate = document.createElement('div');
    plate.className = 'grip-studio-plate';

    const shaft = document.createElement('div');
    shaft.className = 'grip-plate-shaft';
    plate.appendChild(shaft);

    const badge = document.createElement('div');
    badge.className = 'grip-plate-label';
    badge.textContent = title + ' · Studio Close-Up';
    plate.appendChild(badge);

    const spec = GRIPS[activeGrip];
    spec.checkpoints.forEach((cp, idx) => {
      const pin = document.createElement('button');
      pin.type = 'button';
      pin.className = 'grip-pin grip-pin-' + (idx + 1) + (idx === activeGripCp ? ' is-active' : '');
      pin.dataset.pinIdx = String(idx);
      pin.textContent = String(idx + 1);
      pin.setAttribute('aria-label', cp.title);
      pin.addEventListener('click', () => {
        activeGripCp = idx;
        renderGripView();
      });
      plate.appendChild(pin);
    });

    return plate;
  };

  gripBtn.addEventListener('click', () => {
    closeAllSheets();
    activeGrip = activeClub === 'putter' ? 'reverseOverlap' : 'interlock';
    activeGripCp = 0;
    renderGripView();
    gripOverlay.hidden = false;
  });

  gripCloseBtn.addEventListener('click', closeAllSheets);
  gripOverlay.addEventListener('click', (e) => {
    if (e.target === gripOverlay) closeAllSheets();
  });

  for (const btn of gripTabBtns) {
    btn.addEventListener('click', () => {
      const id = btn.dataset.gripId as GripId;
      if (id && id in GRIPS) {
        activeGrip = id;
        activeGripCp = 0;
        renderGripView();
      }
    });
  }

  gripCpBtns.forEach((btn, idx) => {
    btn.addEventListener('click', () => {
      activeGripCp = idx;
      renderGripView();
    });
  });

  // Drills Deck & Bottom Sheet
  const createDrillPreviewPlate = (title: string, club: string): HTMLElement => {
    const wrap = document.createElement('div');
    wrap.className = 'drill-preview-plate';
    const meta = document.createElement('span');
    meta.className = 'drill-preview-meta';
    meta.textContent = club + ' · Studio 3D Render Ready';
    const name = document.createElement('span');
    name.className = 'drill-preview-name';
    name.textContent = title;
    wrap.appendChild(meta);
    wrap.appendChild(name);
    return wrap;
  };

  const openDrillSheet = (slug: string) => {
    const drill = DRILLS.find((d) => d.slug === slug);
    if (!drill) return;
    closeAllSheets();

    drillSheetTitle.textContent = drill.title;
    drillSheetFocus.textContent = drill.focus + ' · ' + drill.club;
    drillSheetCue.textContent = drill.feelCue;
    drillSheetRep.textContent = drill.repGoal;

    drillSheetCps.innerHTML = '';
    drill.checkpoints.forEach((text, i) => {
      const li = document.createElement('li');
      const num = document.createElement('span');
      num.className = 'sheet-cp-num';
      num.textContent = String(i + 1);
      const span = document.createElement('span');
      span.textContent = text;
      li.appendChild(num);
      li.appendChild(span);
      drillSheetCps.appendChild(li);
    });

    drillSheetMedia.innerHTML = '';
    if (readyDrills.has(drill.slug)) {
      const vid = document.createElement('video');
      vid.className = 'sheet-video';
      vid.src = base + 'assets/drills/' + drill.slug + '.mp4';
      vid.poster = base + 'assets/drills/' + drill.slug + '.jpg';
      vid.playsInline = true;
      vid.muted = true;
      vid.autoplay = true;
      vid.loop = true;
      vid.preload = 'auto';
      vid.addEventListener('error', () => {
        drillSheetMedia.innerHTML = '';
        drillSheetMedia.appendChild(createDrillPreviewPlate(drill.title, drill.club));
      });
      drillSheetMedia.appendChild(vid);
      vid.play().catch(() => {});
    } else {
      drillSheetMedia.appendChild(createDrillPreviewPlate(drill.title, drill.club));
    }

    drillSheet.hidden = false;
  };

  const drillCards = Array.from(document.querySelectorAll<HTMLButtonElement>('[data-drill-slug]'));
  for (const card of drillCards) {
    card.addEventListener('click', () => {
      const slug = card.dataset.drillSlug;
      if (slug) openDrillSheet(slug);
    });

    // Graceful video error fallback on cards
    const cardVid = card.querySelector<HTMLVideoElement>('video');
    if (cardVid) {
      cardVid.addEventListener('error', () => {
        cardVid.hidden = true;
        const fallback = card.querySelector<HTMLElement>('.drill-preview-plate');
        if (fallback) fallback.hidden = false;
      });
    }
  }

  drillCloseBtn.addEventListener('click', closeAllSheets);
  drillSheet.addEventListener('click', (e) => {
    if (e.target === drillSheet) closeAllSheets();
  });

  // Credits sheet
  creditsBtn.addEventListener('click', () => {
    closeAllSheets();
    creditsSheet.hidden = false;
  });
  creditsCloseBtn.addEventListener('click', closeAllSheets);
  creditsSheet.addEventListener('click', (e) => {
    if (e.target === creditsSheet) closeAllSheets();
  });

  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeAllSheets();
  });

  // Hydrate optional manifests for grips & drills so newly dropped assets activate with zero code changes
  fetch(base + 'assets/renders/grips/manifest.json', { cache: 'no-store' })
    .then((r) => (r.ok ? r.json() : {}))
    .then((m: GripsManifest) => {
      gripsManifest = m || {};
    })
    .catch(() => {});

  fetch(base + 'assets/drills/manifest.json', { cache: 'no-store' })
    .then((r) => (r.ok ? r.json() : {}))
    .then((m: DrillsManifest) => {
      if (!Array.isArray(m?.ready)) return;
      for (const slug of m.ready) {
        readyDrills.add(slug);
        const card = document.querySelector<HTMLElement>('[data-drill-slug="' + slug + '"]');
        if (!card) continue;
        if (!card.querySelector('video')) {
          const media = card.querySelector<HTMLElement>('.drill-card-media');
          if (!media) continue;
          const vid = document.createElement('video');
          vid.className = 'drill-card-video';
          vid.src = base + 'assets/drills/' + slug + '.mp4';
          vid.poster = base + 'assets/drills/' + slug + '.jpg';
          vid.playsInline = true;
          vid.muted = true;
          vid.autoplay = true;
          vid.loop = true;
          vid.preload = 'metadata';
          vid.addEventListener('error', () => vid.remove());
          media.prepend(vid);
          const plate = media.querySelector<HTMLElement>('.drill-preview-plate');
          if (plate) plate.hidden = true;
        }
      }
    })
    .catch(() => {});

  // Initial UI sync
  updateCue('setup');
  updatePlayButton(true);
  setTab(initialTab, false);
}
