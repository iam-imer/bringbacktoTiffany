import {
  PROGRAM_META,
  LEVELS,
  COMPETENCIES,
  EVALUATION_TYPES,
  COMPONENT_DEFS,
  B1D_CONTENT,
  UNITS
} from './lessons.js';

const STORAGE_KEY = 'anni_espanol_program_b1_c1_v2';

const DEFAULT_STATE = {
  currentUnitId: 'B1-D',
  menuLevelFilter: 'B1',
  viewerRole: 'student', // 'student' | 'teacher'
  consolidatedIds: [],
  activeMode: 'lesson',
  activeComponent: 'learningObjectives',
  viewAllComponents: false,
  focusMode: false,
  practiceAnswers: {}, // { [unitId]: { [qIdx]: optionIdx } }
  writingDrafts: {}, // { [unitId]: { w1: '', w2: '' } }
  diagnosticResponses: {},
  evaluations: {} // { [unitId]: { evalType, completed, scores: { listening, speaking, reading, writing }, pronunciation: { intelligibility, observation }, strengths, difficulties, recommendations, evidence } }
};

let state = loadState();

// Media & Timer runtime state
let cameraStream = null;
let microphoneStream = null;
let camOn = false;
let micOn = false;
let peerConnection = null;
let remoteStream = null;
let mediaSenders = { audio: null, video: null };
let roomCode = '';
let localPeerId = '';
let remotePeerId = '';
let pollTimer = null;
let lastSignalSequence = 0;
let offerStartedFor = '';
let pendingIceCandidates = [];
let mediaError = '';
let timerSeconds = 0;
let timerInterval = null;

// Whiteboard runtime state
let activeBrushColor = '#007AFF';
let isErasing = false;
let isDrawing = false;
let lastPoint = null;
let stickyCounter = 1;

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return structuredClone(DEFAULT_STATE);
    return { ...structuredClone(DEFAULT_STATE), ...JSON.parse(raw) };
  } catch {
    return structuredClone(DEFAULT_STATE);
  }
}

function saveState() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    const badge = document.getElementById('saveIndicator');
    if (badge) {
      badge.textContent = 'Guardado';
    }
  } catch {
    // Ignore storage quota errors
  }
}

function getCurrentUnit() {
  return UNITS.find((u) => u.id === state.currentUnitId) || UNITS[0];
}

function getUnitIndex(unitId) {
  return UNITS.findIndex((u) => u.id === unitId);
}

function isTeacherView() {
  return state.viewerRole === 'teacher';
}

function signalingUrl(path) {
  return `${String(window.ANNI_SIGNALING_URL || window.location.origin).replace(/\/$/, '')}${path}`;
}

async function signalingRequest(path, options = {}) {
  const response = await fetch(signalingUrl(path), {
    ...options,
    headers: { ...(options.body ? { 'Content-Type': 'application/json' } : {}), ...(options.headers || {}) }
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || `Error de conexión (${response.status}).`);
  return data;
}

function setCallStatus(message, status = '') {
  const el = document.getElementById('callStatus');
  if (!el) return;
  el.textContent = message;
  el.dataset.state = status;
}

function showMediaError(kind, error) {
  const name = error?.name || 'Error';
  let detail = '';
  if (name === 'NotAllowedError' || name === 'PermissionDeniedError' || name === 'SecurityError') {
    detail = 'El navegador o el sistema bloqueó el permiso. Revisa Cámara/Micrófono en los permisos del sitio y en los ajustes del sistema.';
  } else if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
    detail = 'No se encontró un dispositivo disponible.';
  } else if (name === 'NotReadableError' || name === 'TrackStartError') {
    detail = 'El dispositivo está ocupado o el sistema no permitió abrirlo. Cierra otras apps que lo estén usando e inténtalo otra vez.';
  } else if (name === 'OverconstrainedError') {
    detail = 'El dispositivo no cumple la configuración solicitada.';
  } else {
    detail = error?.message || 'Revisa los permisos del navegador y vuelve a intentar.';
  }
  mediaError = `${kind}: ${detail} (${name})`;
  setCallStatus(mediaError, 'error');
}

function syncPeerTracks() {
  if (!peerConnection) return;
  const audioTrack = micOn ? microphoneStream?.getAudioTracks()[0] || null : null;
  const videoTrack = camOn ? cameraStream?.getVideoTracks()[0] || null : null;
  mediaSenders.audio?.replaceTrack(audioTrack).catch(() => {});
  mediaSenders.video?.replaceTrack(videoTrack).catch(() => {});
}

function syncMediaView() {
  const studentView = !isTeacherView();
  const localVideo = document.getElementById(studentView ? 'studentVideo' : 'teacherVideo');
  const remoteVideo = document.getElementById(studentView ? 'teacherVideo' : 'studentVideo');
  const localPlaceholder = document.getElementById(studentView ? 'anniPlaceholder' : 'teacherPlaceholder');
  const remotePlaceholder = document.getElementById(studentView ? 'teacherPlaceholder' : 'anniPlaceholder');
  const localMicBadge = document.getElementById(studentView ? 'studentMicBadge' : 'micBadge');
  const remoteMicBadge = document.getElementById(studentView ? 'micBadge' : 'studentMicBadge');
  const remoteAudio = document.getElementById('remoteAudio');
  const localStatus = localPlaceholder.querySelector('.presence-status');
  const remoteStatus = remotePlaceholder.querySelector('.presence-status');

  const remoteHasVideo = Boolean(remoteStream?.getVideoTracks().some((track) => track.readyState === 'live' && !track.muted));
  remoteVideo.srcObject = remoteHasVideo ? remoteStream : null;
  remoteAudio.srcObject = remoteStream?.getAudioTracks().length ? remoteStream : null;
  remoteVideo.classList.toggle('hidden', !remoteHasVideo);
  remotePlaceholder.classList.toggle('hidden', remoteHasVideo);
  remoteStatus.textContent = remotePeerId ? (remoteHasVideo ? 'Cámara conectada' : 'En la sala · Cámara apagada') : 'En espera de conexión';

  if (camOn && cameraStream) {
    localVideo.srcObject = cameraStream;
    localVideo.classList.remove('hidden');
    localPlaceholder.classList.add('hidden');
  } else {
    localVideo.srcObject = null;
    localVideo.classList.add('hidden');
    localPlaceholder.classList.remove('hidden');
    localStatus.textContent = 'Cámara en pausa';
  }

  localMicBadge.textContent = micOn ? 'Mic activo' : 'Mic apagado';
  localMicBadge.classList.toggle('muted', !micOn);
  const remoteHasAudio = Boolean(remoteStream?.getAudioTracks().some((track) => track.readyState === 'live' && !track.muted));
  remoteMicBadge.textContent = remoteHasAudio ? 'Mic conectado' : (remotePeerId ? 'Mic apagado' : 'Sin conexión');
  remoteMicBadge.classList.toggle('muted', !remoteHasAudio);

  const camBtnText = document.getElementById('camBtnText');
  const micBtnText = document.getElementById('micBtnText');
  const camBtn = document.getElementById('toggleCamBtn');
  const micBtn = document.getElementById('toggleMicBtn');
  camBtn.classList.toggle('active', camOn);
  micBtn.classList.toggle('active', micOn);
  camBtnText.textContent = camOn ? 'Cámara activa' : 'Cámara';
  micBtnText.textContent = micOn ? 'Mic activo' : 'Micrófono';
  camBtn.title = camOn ? 'Desactivar tu cámara' : 'Activar tu cámara';
  micBtn.title = micOn ? 'Silenciar tu micrófono' : 'Activar tu micrófono';
  syncPeerTracks();
}

function getVisibleComponentDefs() {
  if (isTeacherView()) return COMPONENT_DEFS;
  return COMPONENT_DEFS.filter((c) => c.key !== 'teacherGuide');
}

// ==========================================
// 1. TOP MENU BAR, NIVELES/UNIDADES & PROGRESO
// ==========================================

function renderTopBar() {
  const unit = getCurrentUnit();
  const b1Units = UNITS.filter((u) => u.level === 'B1' && u.kind === 'unit');
  const total = b1Units.length;
  const doneCount = b1Units.filter((u) => state.consolidatedIds.includes(u.id)).length;
  const pct = total ? Math.round((doneCount / total) * 100) : 0;

  document.getElementById('lessonMenuLabel').textContent = unit.codeLabel;
  const dot = document.getElementById('currentLessonDot');
  dot.style.background =
    unit.kind === 'diagnostic'
      ? 'var(--yellow-bright)'
      : unit.status === 'pending'
      ? 'var(--blue)'
      : 'var(--green-bright)';

  const idx = getUnitIndex(unit.id);
  document.getElementById('prevLessonBtn').disabled = idx <= 0;
  document.getElementById('nextLessonBtn').disabled = idx >= UNITS.length - 1;

  document.getElementById('progressText').textContent = `${doneCount} / ${total} · ${pct}%`;
  document.getElementById('progressFill').style.width = `${pct}%`;
  document.getElementById('progressTrack').setAttribute('aria-valuenow', String(doneCount));

  const isConsolidated = state.consolidatedIds.includes(unit.id);
  const completeBtn = document.getElementById('toggleCompleteBtn');
  completeBtn.classList.toggle('completed', isConsolidated);
  document.getElementById('completeBtnLabel').textContent = isConsolidated ? 'Consolidada' : 'Consolidar';

  const appShell = document.getElementById('app');
  appShell.classList.toggle('focus-mode', state.focusMode);
  appShell.classList.toggle('student-view', !isTeacherView());
  appShell.classList.toggle('teacher-view', isTeacherView());
  syncMediaView();
  const cameraHeading = document.querySelector('.video-panel .panel-header h2');
  if (cameraHeading) cameraHeading.textContent = 'Cámaras de la sesión';
  const focusBtn = document.getElementById('focusModeBtn');
  focusBtn.classList.toggle('active', state.focusMode);
  document.getElementById('focusBtnLabel').textContent = state.focusMode ? 'Mostrar paneles' : 'Modo calma';

  renderRoleSwitchTabs();
  renderLevelFilterTabs();
  renderLessonMenuList();
}

function renderRoleSwitchTabs() {
  document.querySelectorAll('#roleViewSwitch .scope-btn').forEach((btn) => {
    const active = btn.dataset.role === state.viewerRole;
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-selected', String(active));
  });
}

function renderLevelFilterTabs() {
  document.querySelectorAll('#levelFilterSwitch .scope-btn').forEach((btn) => {
    const active = btn.dataset.level === state.menuLevelFilter;
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-selected', String(active));
  });
}

function renderLessonMenuList() {
  const container = document.getElementById('lessonListContainer');
  container.innerHTML = '';

  const levelMeta = LEVELS.find((l) => l.id === state.menuLevelFilter) || LEVELS[0];
  const levelInfo = document.createElement('div');
  levelInfo.className = 'week-group-title';
  levelInfo.textContent = levelMeta.summary;
  container.appendChild(levelInfo);

  const filteredUnits = UNITS.filter((u) => u.level === state.menuLevelFilter);
  const group = document.createElement('div');
  group.className = 'week-pair';

  filteredUnits.forEach((unit) => {
    const btn = document.createElement('button');
    btn.className = `lesson-item ${unit.id === state.currentUnitId ? 'active' : ''}`;

    const isDone = state.consolidatedIds.includes(unit.id);
    const badgeClass =
      unit.kind === 'diagnostic'
        ? 'day-lunes'
        : unit.status === 'pending'
        ? 'day-miercoles'
        : 'day-lunes';
    const badgeText = unit.kind === 'diagnostic' ? 'Diagnóstico' : `U${unit.unitNumber}`;

    btn.innerHTML = `
      <div class="lesson-item-left">
        <span class="day-badge ${badgeClass}">${badgeText}</span>
        <span class="lesson-item-title">${escapeHtml(unit.title)}</span>
      </div>
      <span class="lesson-check ${isDone ? 'done' : ''}">${isDone ? '✓' : ''}</span>
    `;

    btn.addEventListener('click', () => {
      selectUnit(unit.id);
      toggleLessonPopover(false);
    });

    group.appendChild(btn);
  });

  container.appendChild(group);
}

function toggleLessonPopover(forceState) {
  const pop = document.getElementById('lessonMenuPopover');
  const trigger = document.getElementById('lessonMenuBtn');
  const willOpen = typeof forceState === 'boolean' ? forceState : pop.classList.contains('hidden');
  pop.classList.toggle('hidden', !willOpen);
  trigger.setAttribute('aria-expanded', String(willOpen));
}

function selectUnit(id) {
  state.currentUnitId = id;
  const unit = getCurrentUnit();
  state.menuLevelFilter = unit.level;
  state.activeComponent = 'learningObjectives';
  saveState();
  renderAll();
}

// ==========================================
// 2. MESA DE TRABAJO (11 COMPONENTES + EVALUACIÓN)
// ==========================================

function renderMesa() {
  const unit = getCurrentUnit();

  if (!isTeacherView() && state.activeComponent === 'teacherGuide') {
    state.activeComponent = 'learningObjectives';
  }

  const weekBadge = document.getElementById('lessonWeekBadge');
  weekBadge.textContent = unit.weeksLabel;
  weekBadge.className = `tag-pill ${unit.kind === 'diagnostic' ? 'tag-orange' : 'tag-blue'}`;

  const statusBadge = document.getElementById('lessonLevelBadge');
  if (unit.kind === 'diagnostic') {
    statusBadge.textContent = isTeacherView() ? `${unit.levelTitle} · Vista Profesor` : `${unit.levelTitle} · Vista Alumna`;
  } else {
    statusBadge.textContent = unit.status === 'pending' ? `${unit.levelTitle} · Pendiente` : unit.levelTitle;
  }

  document.getElementById('lessonDurationBadge').textContent = unit.duration;
  document.getElementById('lessonTitle').textContent = unit.title;
  document.getElementById('lessonObjective').textContent = unit.summary;

  document.querySelectorAll('.mode-tab').forEach((tab) => {
    const active = tab.dataset.mode === state.activeMode;
    tab.classList.toggle('active', active);
    tab.setAttribute('aria-selected', String(active));
  });

  document.getElementById('modeLesson').classList.toggle('hidden', state.activeMode !== 'lesson');
  document.getElementById('modeBoard').classList.toggle('hidden', state.activeMode !== 'board');
  document.getElementById('modePractice').classList.toggle('hidden', state.activeMode !== 'practice');

  if (state.activeMode === 'lesson') {
    renderComponentPills();
    renderLessonStage(unit);
  } else if (state.activeMode === 'board') {
    requestAnimationFrame(resizeWhiteboard);
  } else if (state.activeMode === 'practice') {
    renderEvaluationStage(unit);
  }
}

function renderComponentPills() {
  const container = document.getElementById('componentPillsContainer');
  const visibleDefs = getVisibleComponentDefs();
  const labels = {
    learningObjectives: 'Objetivos', grammar: 'Gramática', vocabulary: 'Vocabulario',
    listening: 'Listening', speaking: 'Speaking', reading: 'Lectura', writing: 'Writing',
    pronunciation: 'Pronunciación', practice: 'Práctica', assessment: 'Evaluación', teacherGuide: 'Guía docente'
  };
  if (!visibleDefs.some((comp) => comp.key === state.activeComponent)) {
    state.activeComponent = visibleDefs[0]?.key || 'learningObjectives';
  }
  state.viewAllComponents = false;
  const activeIndex = visibleDefs.findIndex((comp) => comp.key === state.activeComponent);
  container.innerHTML = visibleDefs.map((comp, index) => {
    const active = comp.key === state.activeComponent;
    return `<button type="button" class="component-card${active ? ' active' : ''}" data-component="${comp.key}"${active ? ' aria-current="step"' : ''} aria-label="${labels[comp.key] || escapeHtml(comp.title)}${active ? ', actual' : ''}">
      <span class="component-card-index">${String(index + 1).padStart(2, '0')}</span>
      <span class="component-card-title">${labels[comp.key] || escapeHtml(comp.title)}</span>
    </button>`;
  }).join('');
  container.querySelectorAll('.component-card').forEach((button) => button.addEventListener('click', () => {
    state.activeComponent = button.dataset.component;
    saveState();
    renderComponentPills();
    renderLessonStage(getCurrentUnit());
  }));
}

function renderLessonStage(unit) {
  const stage = document.getElementById('lessonContentStage');
  const viewAllBtn = document.getElementById('viewAllToggle');
  viewAllBtn.hidden = true;

  const keysToRender = [state.activeComponent];

  stage.innerHTML = keysToRender.map((key) => renderComponentBlock(unit, key)).join('');

  stage.querySelectorAll('.speak-btn').forEach((btn) => {
    btn.addEventListener('click', () => speakSpanish(btn.dataset.speak));
  });

  stage.querySelectorAll('.option-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const qIdx = Number(btn.dataset.q);
      const optIdx = Number(btn.dataset.opt);
      if (!state.practiceAnswers[unit.id]) state.practiceAnswers[unit.id] = {};
      state.practiceAnswers[unit.id][qIdx] = optIdx;
      saveState();
      renderLessonStage(unit);
    });
  });

  stage.querySelectorAll('.writing-draft-input').forEach((area) => {
    area.addEventListener('input', (e) => {
      const actId = e.target.dataset.activity;
      if (!state.writingDrafts[unit.id]) state.writingDrafts[unit.id] = {};
      state.writingDrafts[unit.id][actId] = e.target.value;
      saveState();
    });
  });

  stage.querySelectorAll('.diagnostic-response').forEach((area) => {
    area.addEventListener('input', () => {
      if (!state.diagnosticResponses[unit.id]) state.diagnosticResponses[unit.id] = {};
      state.diagnosticResponses[unit.id][area.dataset.response] = area.value;
      saveState();
    });
  });

  const idx = visibleDefs.findIndex((c) => c.key === state.activeComponent);
  const prevStepBtn = document.getElementById('prevStepBtn');
  const nextStepBtn = document.getElementById('nextStepBtn');

  prevStepBtn.disabled = state.viewAllComponents || idx <= 0;
  nextStepBtn.textContent =
    idx >= visibleDefs.length - 1 ? 'Ir a Evaluación →' : 'Siguiente componente →';
  nextStepBtn.classList.toggle('hidden', state.viewAllComponents);
  prevStepBtn.classList.toggle('hidden', state.viewAllComponents);
}

function renderTeacherAnswerGate(evalData, contentText, label) {
  if (!isTeacherView()) return '';
  if (!evalData.completed) {
    return `
      <div class="locked-key-box">
        <strong>${escapeHtml(label)} (exclusivo profesor):</strong>
        <span>Oculto hasta marcar la evaluación como completada en la pestaña <em>Evaluación</em>, para evitar mostrar respuestas durante la prueba.</span>
      </div>
    `;
  }
  return `
    <div class="teacher-only-box">
      <strong>${escapeHtml(label)} (exclusivo profesor):</strong>
      <span>${escapeHtml(contentText || 'Pendiente de incorporar la clave oficial del contenido académico B1-D.')}</span>
    </div>
  `;
}

function renderComponentBlock(unit, key) {
  const def = COMPONENT_DEFS.find((c) => c.key === key) || COMPONENT_DEFS[0];
  const data = unit.components ? unit.components[key] : null;
  const evalData = getUnitEvaluation(unit.id);

  if (key === 'teacherGuide' && !isTeacherView()) {
    return '';
  }

  if (unit.id === 'B1-D' && ['listening', 'reading', 'writing', 'speaking', 'pronunciation', 'assessment', 'teacherGuide'].includes(key)) {
    return renderB1DComponent(unit, key, def, evalData);
  }

  if (data?.kind === 'course-content') {
    return renderCourseComponent(unit, key, def, data);
  }

  const sessionsHtml =
    key === 'learningObjectives' && Array.isArray(unit.sessions)
      ? `
      <div class="sessions-strip">
        ${unit.sessions
          .map(
            (s) =>
              `<span class="session-chip">Sesión ${s.number} · ${escapeHtml(s.day)} (${escapeHtml(s.duration)})</span>`
          )
          .join('')}
      </div>
    `
      : '';

  if (!data) {
    return `
      <article class="focus-card pending-state-card">
        <span class="card-kicker"><span class="dot dot-${def.color}"></span>${def.order} · ${escapeHtml(def.title)}</span>
        <span class="pending-badge">Pendiente de diseño curricular</span>
        <p class="grammar-rule">${escapeHtml(def.pendingHint)}</p>
        ${sessionsHtml}
        <div class="tip-banner">
          <strong>Referencia del programa:</strong>
          <span>${escapeHtml(PROGRAM_META.referenceVariety)} · Apoyo auxiliar en ${escapeHtml(PROGRAM_META.supportLanguage)}.</span>
        </div>
      </article>
    `;
  }

  // Listening (B1-D o unidad con contenido)
  if (key === 'listening') {
    return `
      <article class="focus-card">
        <span class="card-kicker"><span class="dot dot-${def.color}"></span>${def.order} · ${escapeHtml(def.title)}</span>
        ${data.title ? `<h3 class="grammar-title">${escapeHtml(data.title)}</h3>` : ''}
        ${data.instructions ? `<p class="grammar-rule">${escapeHtml(data.instructions)}</p>` : ''}
        ${
          data.audioUrl
            ? `<audio class="audio-player" controls src="${escapeAttr(data.audioUrl)}"></audio>`
            : `<span class="pending-badge">Audio y preguntas pendientes del contenido académico B1-D</span>`
        }
        ${data.pendingContentNote ? `<p class="grammar-rule">${escapeHtml(data.pendingContentNote)}</p>` : ''}
        ${
          Array.isArray(data.questions) && data.questions.length > 0
            ? renderQuestionsList(unit.id, data.questions, evalData.completed)
            : ''
        }
        ${
          isTeacherView() && data.teacherOnly
            ? `<div class="teacher-only-box">
                <strong>Guion de audio (exclusivo profesor):</strong>
                <span>${escapeHtml(data.teacherOnly.script || 'Pendiente de incorporar el guion oficial de Listening de B1-D.')}</span>
              </div>
              ${renderTeacherAnswerGate(evalData, data.teacherOnly.answerKey, 'Clave de respuestas · Listening')}`
            : ''
        }
      </article>
    `;
  }

  // Speaking (B1-D: conversación personal, narración, opinión espontánea)
  if (key === 'speaking' && data.kind === 'diagnostic-speaking') {
    return `
      <article class="focus-card">
        <span class="card-kicker"><span class="dot dot-${def.color}"></span>${def.order} · ${escapeHtml(def.title)}</span>
        <h3 class="grammar-title">${escapeHtml(data.title)}</h3>
        <p class="grammar-rule">${escapeHtml(data.instructions)}</p>
        <div class="grammar-examples">
          ${data.tasks
            .map(
              (task) => `
            <div class="grammar-row" style="flex-direction:column; align-items:flex-start; gap:4px;">
              <span class="grammar-tag tag-c-orange">${escapeHtml(task.title)}</span>
              <span>${escapeHtml(task.prompt || task.pendingHint)}</span>
            </div>
          `
            )
            .join('')}
        </div>
        ${
          isTeacherView() && data.teacherOnly
            ? `<div class="teacher-only-box">
                <strong>Rúbrica oral y observación (exclusivo profesor):</strong>
                <span>${escapeHtml(data.teacherOnly.rubric || 'Rúbrica de Speaking pendiente del contenido académico B1-D. La pronunciación se registra transversalmente sin convertirse en una quinta competencia.')}</span>
              </div>`
            : ''
        }
      </article>
    `;
  }

  // Reading (B1-D)
  if (key === 'reading') {
    return `
      <article class="focus-card">
        <span class="card-kicker"><span class="dot dot-${def.color}"></span>${def.order} · ${escapeHtml(def.title)}</span>
        ${data.title ? `<h3 class="grammar-title">${escapeHtml(data.title)}</h3>` : ''}
        ${data.instructions ? `<p class="grammar-rule">${escapeHtml(data.instructions)}</p>` : ''}
        ${
          data.text
            ? `<div class="vocab-example">${escapeHtml(data.text)}</div>`
            : `<span class="pending-badge">Texto de lectura y preguntas pendientes del contenido académico B1-D</span>`
        }
        ${data.pendingContentNote ? `<p class="grammar-rule">${escapeHtml(data.pendingContentNote)}</p>` : ''}
        ${
          Array.isArray(data.questions) && data.questions.length > 0
            ? renderQuestionsList(unit.id, data.questions, evalData.completed)
            : ''
        }
        ${
          isTeacherView() && data.teacherOnly
            ? renderTeacherAnswerGate(evalData, data.teacherOnly.answerKey, 'Clave de respuestas · Reading')
            : ''
        }
      </article>
    `;
  }

  // Writing (B1-D: 2 actividades de producción escrita)
  if (key === 'writing' && data.kind === 'diagnostic-writing') {
    const drafts = state.writingDrafts[unit.id] || {};
    return `
      <article class="focus-card">
        <span class="card-kicker"><span class="dot dot-${def.color}"></span>${def.order} · ${escapeHtml(def.title)}</span>
        <h3 class="grammar-title">${escapeHtml(data.title)}</h3>
        <p class="grammar-rule">${escapeHtml(data.instructions)}</p>
        ${data.activities
          .map(
            (act) => `
          <div class="practice-card">
            <span class="grammar-tag tag-c-yellow" style="align-self:flex-start;">${escapeHtml(act.title)}</span>
            <p class="grammar-rule">${escapeHtml(act.prompt || act.pendingHint)}</p>
            <div class="field-stack">
              <label>Espacio de redacción de la estudiante</label>
              <textarea class="writing-draft-input" data-activity="${escapeAttr(act.id)}" rows="3" placeholder="La estudiante puede redactar aquí durante la sesión o trabajo autónomo...">${escapeHtml(
                drafts[act.id] || ''
              )}</textarea>
            </div>
          </div>
        `
          )
          .join('')}
        ${
          isTeacherView() && data.teacherOnly
            ? `<div class="teacher-only-box">
                <strong>Rúbrica de Writing (exclusivo profesor):</strong>
                <span>${escapeHtml(data.teacherOnly.rubric || 'Rúbrica de evaluación escrita pendiente del contenido académico B1-D.')}</span>
              </div>`
            : ''
        }
      </article>
    `;
  }

  // Teacher Guide (exclusivo Profesor)
  if (key === 'teacherGuide' && data.kind === 'diagnostic-teacher-guide') {
    return `
      <article class="focus-card">
        <span class="card-kicker"><span class="dot dot-${def.color}"></span>${def.order} · ${escapeHtml(def.title)}</span>
        <h3 class="grammar-title">${escapeHtml(data.title)}</h3>
        <div class="teacher-only-box">
          <strong>Guion de Listening:</strong>
          <span>${escapeHtml(data.listeningScript || 'Pendiente de incorporar el guion oficial de Listening de B1-D.')}</span>
        </div>
        ${renderTeacherAnswerGate(evalData, data.answerKey, 'Clave de respuestas oficial')}
        <div class="teacher-only-box">
          <strong>Rúbricas de evaluación:</strong>
          <span>${escapeHtml(data.rubrics || 'Pendientes de incorporar las rúbricas oficiales de B1-D.')}</span>
        </div>
        <div class="tip-banner">
          <strong>Seguimiento e interpretación:</strong>
          <span>${escapeHtml(data.observationGuide)}</span>
        </div>
      </article>
    `;
  }

  // Vocabulary
  if (key === 'vocabulary' && Array.isArray(data.items)) {
    return `
      <article class="focus-card">
        <span class="card-kicker"><span class="dot dot-${def.color}"></span>${def.order} · ${escapeHtml(def.title)}</span>
        <div class="vocab-grid">
          ${data.items
            .map(
              (item) => `
            <div class="vocab-card" data-color="${item.color || 'blue'}">
              <div class="vocab-top">
                <span class="vocab-word">${escapeHtml(item.word)}</span>
                <button class="speak-btn" data-speak="${escapeAttr(item.word + (item.example ? '. ' + item.example : ''))}" title="Escuchar">
                  🔊 Escuchar
                </button>
              </div>
              <span class="vocab-meaning">${escapeHtml(item.meaning || '')}</span>
              ${item.example ? `<p class="vocab-example">${escapeHtml(item.example)}</p>` : ''}
            </div>
          `
            )
            .join('')}
        </div>
      </article>
    `;
  }

  // Practice
  if (key === 'practice' && Array.isArray(data.questions)) {
    return `
      <article class="focus-card">
        <span class="card-kicker"><span class="dot dot-${def.color}"></span>${def.order} · ${escapeHtml(def.title)}</span>
        ${renderQuestionsList(unit.id, data.questions, evalData.completed)}
      </article>
    `;
  }

  // Genérico limpio (Learning Objectives, Pronunciation transversal, Assessment intro, etc.)
  return `
    <article class="focus-card">
      <span class="card-kicker"><span class="dot dot-${def.color}"></span>${def.order} · ${escapeHtml(def.title)}</span>
      ${data.title ? `<h3 class="grammar-title">${escapeHtml(data.title)}</h3>` : ''}
      ${data.description ? `<p class="grammar-rule">${escapeHtml(data.description)}</p>` : ''}
      ${sessionsHtml}
      ${
        Array.isArray(data.items)
          ? `<div class="grammar-examples">${data.items
              .map(
                (entry) => `
              <div class="grammar-row">
                ${entry.tag ? `<span class="grammar-tag tag-c-${entry.color || def.color}">${escapeHtml(entry.tag)}</span>` : ''}
                <span>${escapeHtml(entry.text || entry)}</span>
              </div>
            `
              )
              .join('')}</div>`
          : ''
      }
      ${data.note ? `<div class="tip-banner"><strong>Nota:</strong><span>${escapeHtml(data.note)}</span></div>` : ''}
      ${
        isTeacherView() && data.teacherOnly
          ? renderTeacherAnswerGate(evalData, data.teacherOnly.answerKey, 'Clave y rúbricas · Evaluación')
          : ''
      }
    </article>
  `;
}

function renderB1DComponent(unit, key, def, evalData) {
  const data = B1D_CONTENT[key];
  const teacher = isTeacherView();
  const responses = state.diagnosticResponses[unit.id] || {};
  const drafts = state.writingDrafts[unit.id] || {};
  const paragraph = (value) => '<div class="b1d-text">' + escapeHtml(value) + '</div>';
  const teacherBox = (label, value) =>
    '<div class="teacher-only-box"><strong>' + escapeHtml(label) + '</strong>' + paragraph(value) + '</div>';
  let content = '';

  if (key === 'listening' || key === 'reading') {
    content = paragraph(data.instructions);
    data.passages.forEach((passage, passageIndex) => {
      content += '<section class="practice-card"><h3 class="grammar-title">' + escapeHtml(passage.title) + '</h3>';
      if (key === 'reading') content += paragraph(passage.text);
      if (key === 'listening') {
        content += '<p class="grammar-rule">El profesor leerá el guion dos veces. Si hay una grabación disponible, puede utilizarla durante la sesión.</p>';
        if (teacher) content += teacherBox('Guion para el profesor', passage.script);
      }
      passage.questions.forEach((question, index) => {
        const number = passageIndex * 5 + index + 1;
        const id = key + '-' + number;
        content += '<div class="field-stack"><label for="' + id + '">' + number + '. ' + escapeHtml(question) + '</label>' +
          '<textarea id="' + id + '" class="diagnostic-response" data-response="' + id + '" rows="2">' +
          escapeHtml(responses[id] || '') + '</textarea></div>';
      });
      content += '</section>';
    });
    if (teacher) {
      content += teacherBox('Criterio de calificación', data.marking);
      content += renderTeacherAnswerGate(evalData, data.key, 'Clave de respuestas');
    }
  } else if (key === 'writing' || key === 'speaking') {
    content = paragraph(data.instructions);
    data.tasks.forEach((task, index) => {
      const id = 'w' + (index + 1);
      content += '<section class="practice-card"><h3 class="grammar-title">' + escapeHtml(task.title) + '</h3>' + paragraph(task.prompt);
      if (key === 'writing') {
        content += '<div class="field-stack"><label for="' + id + '">Tu texto</label>' +
          '<textarea id="' + id + '" class="writing-draft-input" data-activity="' + id + '" rows="5">' +
          escapeHtml(drafts[id] || '') + '</textarea></div>';
      }
      content += '</section>';
    });
    if (teacher) content += teacherBox('Material de evaluación para el profesor', data.rubric);
  } else if (key === 'pronunciation') {
    content = paragraph(unit.components.pronunciation.description);
    if (teacher) content += teacherBox('Criterios de observación', data);
  } else if (key === 'assessment' || key === 'teacherGuide') {
    if (teacher) content = teacherBox(key === 'assessment' ? 'Criterios de evaluación' : 'Guía del profesor', data || B1D_CONTENT.guide);
    else content = paragraph('El profesor registrará los resultados de las cuatro competencias en la pestaña Evaluación.');
  }

  return '<article class="focus-card"><span class="card-kicker"><span class="dot dot-' + def.color + '"></span>' +
    def.order + ' · ' + escapeHtml(def.title) + '</span>' +
    '<h3 class="grammar-title">' + escapeHtml(unit.components[key].title) + '</h3>' + content + '</article>';
}

function renderCourseComponent(unit, key, def, data) {
  const all = unit.components || {};
  const text = data.text || '';
  const plain = (value) => escapeHtml(value).replace(/\n/g, '<br>');
  const body = (value) => `<p class="course-copy">${plain(value)}</p>`;
  const componentNames = { learningObjectives: 'Objetivos', grammar: 'Gramática', vocabulary: 'Vocabulario', listening: 'Listening', speaking: 'Speaking', reading: 'Lectura', writing: 'Writing', pronunciation: 'Pronunciación', practice: 'Práctica', assessment: 'Evaluación', teacherGuide: 'Guía docente' };
  const cardHead = `<span class="card-kicker"><span class="dot dot-${def.color}"></span>${def.order} · ${componentNames[key] || escapeHtml(def.title)}</span>`;
  let content = '';

  if (key === 'learningObjectives') {
    content = `${body(text)}<div class="sessions-strip">${unit.sessions.map((session) =>
      `<span class="session-chip">Sesión ${session.number} · ${session.duration}</span>`).join('')}</div>`;
  } else if (key === 'listening') {
    const questions = all.listeningQuestions?.text;
    content = `<p class="grammar-rule">El profesor leerá el texto en voz alta dos veces. Escucha primero la idea general y después los detalles.</p>`;
    if (isTeacherView()) {
      content += `<div class="teacher-only-box"><strong>Guion para lectura en voz alta</strong>${body(text)}</div>`;
    } else {
      content += `<div class="listening-note"><span class="listening-note-mark" aria-hidden="true">◖</span><span>Deja esta sección abierta mientras escuchas. No necesitas leer el guion.</span></div>`;
    }
    if (questions) content += `<section class="course-questions"><h3>Después de escuchar</h3>${body(questions)}</section>`;
  } else if (key === 'reading') {
    const questions = all.readingQuestions?.text;
    const heading = text.match(/^\*([^*]+)\.\*\s*/);
    const passage = heading ? text.slice(heading[0].length) : text;
    content = `<header class="reading-heading">${heading ? `<h2>${escapeHtml(heading[1])}</h2>` : ''}</header><div class="reading-passage"><p>${plain(passage)}</p></div>`;
    if (questions) content += `<section class="course-questions reading-questions"><h3>Después de leer</h3>${body(questions)}</section>`;
  } else if (key === 'writing') {
    const draft = (state.writingDrafts[unit.id] || {}).courseWriting || '';
    content = `${body(text)}<div class="field-stack course-writing"><label for="draft-${unit.id}">Borrador de Annika</label><textarea id="draft-${unit.id}" class="writing-draft-input" data-activity="courseWriting" rows="7" placeholder="Puedes escribir aquí durante la clase…">${escapeHtml(draft)}</textarea><span class="field-hint">El borrador se guarda en este navegador.</span></div>`;
  } else {
    content = body(text);
  }

  return `<article class="focus-card course-card">${cardHead}${content}</article>`;
}

function renderQuestionsList(unitId, questions, showAnswers) {
  const saved = state.practiceAnswers[unitId] || {};
  return questions
    .map((q, qIdx) => {
      const chosen = saved[qIdx];
      const answered = typeof chosen === 'number';
      const revealCorrect = showAnswers && (isTeacherView() || answered);
      return `
        <div class="practice-card">
          <p class="practice-question">${escapeHtml(q.question)}</p>
          <div class="practice-options">
            ${q.options
              .map((opt, optIdx) => {
                let cls = '';
                if (revealCorrect) {
                  if (optIdx === q.correct) cls = 'is-correct';
                  else if (optIdx === chosen) cls = 'is-wrong';
                } else if (answered && optIdx === chosen) {
                  cls = 'active';
                }
                return `<button class="option-btn ${cls}" data-q="${qIdx}" data-opt="${optIdx}">${escapeHtml(opt)}</button>`;
              })
              .join('')}
          </div>
          ${
            revealCorrect && q.explanation
              ? `<div class="practice-feedback">${escapeHtml(q.explanation)}</div>`
              : answered && !showAnswers
              ? `<div class="practice-feedback">Respuesta registrada. La retroalimentación se habilita al completar la evaluación.</div>`
              : ''
          }
        </div>
      `;
    })
    .join('');
}

function speakSpanish(text) {
  if (!('speechSynthesis' in window) || !text) return;
  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = 'es-MX';
  utterance.rate = 0.92;
  window.speechSynthesis.speak(utterance);
}

// ==========================================
// 2B. EVALUACIÓN POR COMPETENCIAS (0–20 · 4 x 25%, MÍNIMO 75%)
// ==========================================

function getUnitEvaluation(unitId) {
  if (!state.evaluations[unitId]) {
    state.evaluations[unitId] = {
      evalType: unitId === 'B1-D' ? 'diagnostic' : 'unit',
      completed: false,
      scores: { listening: '', speaking: '', reading: '', writing: '' },
      pronunciation: { intelligibility: '', observation: '' },
      strengths: '',
      difficulties: '',
      recommendations: '',
      evidence: ''
    };
  }
  const ev = state.evaluations[unitId];
  if (!ev.pronunciation) ev.pronunciation = { intelligibility: '', observation: '' };
  if (typeof ev.completed !== 'boolean') ev.completed = false;
  return ev;
}

function renderEvaluationStage(unit) {
  const stage = document.getElementById('practiceStage');
  const evalData = getUnitEvaluation(unit.id);
  const maxPts = PROGRAM_META.competencyMaxScore; // 20
  const minPts = PROGRAM_META.consolidationMinPoints; // 15 (75%)

  if (!isTeacherView()) {
    stage.innerHTML = `
      <div class="practice-card">
        <span class="card-kicker"><span class="dot dot-blue"></span>Evaluación · ${escapeHtml(unit.codeLabel)}</span>
        <h3 class="grammar-title">Vista de estudiante</h3>
        <p class="grammar-rule">
          Esta evaluación mide de forma equilibrada cuatro competencias: Listening (25%), Speaking (25%), Reading (25%) y Writing (25%), además de observar la pronunciación de manera transversal.
        </p>
        <div class="tip-banner">
          <strong>Estado actual:</strong>
          <span>${
            evalData.completed
              ? 'Evaluación marcada como completada por tu profesor.'
              : 'Evaluación en curso. Las claves, rúbricas e interpretación docente permanecen ocultas durante la prueba.'
          }</span>
        </div>
      </div>
    `;
    return;
  }

  const numericScores = COMPETENCIES.map((c) => {
    const raw = evalData.scores[c.id];
    return raw === '' || raw === null || raw === undefined ? null : Number(raw);
  });

  const evaluatedCount = numericScores.filter((v) => v !== null && !Number.isNaN(v)).length;
  const totalOutOf80 =
    evaluatedCount === 4 ? numericScores.reduce((acc, val) => acc + val, 0) : null;
  const weightedPct =
    totalOutOf80 !== null ? Math.round((totalOutOf80 / (maxPts * 4)) * 100) : null;

  const belowThreshold = COMPETENCIES.filter((c) => {
    const val = evalData.scores[c.id];
    return val !== '' && val !== null && Number(val) < minPts;
  });

  stage.innerHTML = `
    <div class="practice-card">
      <div class="eval-controls-row">
        <div>
          <span class="card-kicker"><span class="dot dot-blue"></span>Registro individual · 4 competencias × 25% (0–20 pts)</span>
          <p class="grammar-rule">Criterio mínimo por competencia: ${minPts}/${maxPts} (${PROGRAM_META.consolidationThreshold}%). Pronunciación transversal separada.</p>
        </div>
        <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
          <select id="evalTypeSelect" class="diagnostic-select" style="width:auto;" aria-label="Tipo de evaluación">
            ${EVALUATION_TYPES.map(
              (t) => `<option value="${t.id}" ${evalData.evalType === t.id ? 'selected' : ''}>${escapeHtml(t.label)}</option>`
            ).join('')}
          </select>
          <button id="toggleEvalCompletedBtn" class="pill-btn complete-btn ${evalData.completed ? 'completed' : ''}">
            ${evalData.completed ? '✓ Evaluación completada' : 'Marcar evaluación completada'}
          </button>
        </div>
      </div>

      <div class="competency-grid">
        ${COMPETENCIES.map((comp) => {
          const val = evalData.scores[comp.id];
          const num = val === '' || val === null ? null : Number(val);
          const pct = num === null || Number.isNaN(num) ? null : Math.round((num / maxPts) * 100);
          const barPct = pct === null ? 0 : Math.max(0, Math.min(100, pct));
          const statusLabel =
            num === null || Number.isNaN(num)
              ? 'Pendiente'
              : num >= minPts
              ? `Consolidada (${pct}%)`
              : `Inferior a 75% (${pct}%)`;

          return `
            <div class="competency-card">
              <div class="competency-head">
                <span><span class="dot dot-${comp.color}"></span> ${comp.label} (${comp.weight}%)</span>
                <span class="tag-pill ${
                  num === null ? 'tag-neutral' : num >= minPts ? 'tag-green' : 'tag-orange'
                }">${statusLabel}</span>
              </div>
              <div class="competency-input-row">
                <input
                  type="number"
                  min="0"
                  max="${maxPts}"
                  step="0.5"
                  placeholder="0–${maxPts}"
                  class="comp-score-input"
                  data-comp="${comp.id}"
                  value="${val === null || val === undefined ? '' : escapeAttr(String(val))}"
                />
                <span class="progress-label">/ ${maxPts}</span>
                <div class="progress-track" style="flex:1;">
                  <div class="progress-fill" style="width:${barPct}%"></div>
                </div>
              </div>
            </div>
          `;
        }).join('')}
      </div>

      ${
        belowThreshold.length > 0
          ? `<div class="competency-alert">
              Alerta pedagógica: ${belowThreshold.map((c) => c.label).join(', ')} está por debajo del ${PROGRAM_META.consolidationThreshold}% mínimo (${minPts}/${maxPts})${
              weightedPct !== null ? ` aunque el promedio general actual sea ${weightedPct}% (${totalOutOf80}/${maxPts * 4})` : ''
            }. Se requiere refuerzo focalizado en esa competencia.
            </div>`
          : weightedPct !== null
          ? `<div class="competency-ok">
              Las 4 competencias alcanzan o superan el ${PROGRAM_META.consolidationThreshold}% (promedio equilibrado: ${weightedPct}% · ${totalOutOf80}/${maxPts * 4} pts).
            </div>`
          : ''
      }

      <!-- Pronunciación como dimensión transversal (no quinta competencia) -->
      <div class="transversal-card">
        <div class="eval-controls-row">
          <span class="card-kicker"><span class="dot dot-red"></span>Pronunciación · Dimensión transversal (no suma al 25% × 4)</span>
          <select id="pronunciationIntelligibility" class="diagnostic-select" style="width:auto;" aria-label="Nivel de inteligibilidad">
            <option value="" ${!evalData.pronunciation.intelligibility ? 'selected' : ''}>Inteligibilidad: Pendiente</option>
            <option value="Alta inteligibilidad" ${evalData.pronunciation.intelligibility === 'Alta inteligibilidad' ? 'selected' : ''}>Alta inteligibilidad</option>
            <option value="Inteligible con esfuerzo" ${evalData.pronunciation.intelligibility === 'Inteligible con esfuerzo' ? 'selected' : ''}>Inteligible con esfuerzo</option>
            <option value="Requiere intervención prioritaria" ${evalData.pronunciation.intelligibility === 'Requiere intervención prioritaria' ? 'selected' : ''}>Requiere intervención prioritaria</option>
          </select>
        </div>
        <div class="field-stack">
          <textarea id="pronunciationObsArea" rows="2" placeholder="Observación transversal de articulación, acentuación, ritmo y entonación (sin penalizar acento extranjero)...">${escapeHtml(
            evalData.pronunciation.observation || ''
          )}</textarea>
        </div>
      </div>

      <!-- Perfil de fortalezas, dificultades y recomendaciones posteriores -->
      <div class="diagnostic-grid-2">
        <div class="field-stack">
          <label for="evalStrengthsArea">Perfil de fortalezas</label>
          <textarea id="evalStrengthsArea" rows="3" placeholder="Competencias sólidas y recursos comunicativos observados...">${escapeHtml(
            evalData.strengths || ''
          )}</textarea>
        </div>
        <div class="field-stack">
          <label for="evalDifficultiesArea">Dificultades detectadas</label>
          <textarea id="evalDifficultiesArea" rows="3" placeholder="Errores repetidos, habla conectada, vocabulario pasivo vs. espontáneo...">${escapeHtml(
            evalData.difficulties || ''
          )}</textarea>
        </div>
      </div>

      <div class="diagnostic-grid-2">
        <div class="field-stack">
          <label for="evalRecommendationsArea">Recomendaciones pedagógicas posteriores al diagnóstico</label>
          <textarea id="evalRecommendationsArea" rows="3" placeholder="Prioridades para la Unidad 1 y ajuste de progresión...">${escapeHtml(
            evalData.recommendations || ''
          )}</textarea>
        </div>
        <div class="field-stack">
          <label for="evalEvidenceArea">Evidencias comunicativas e interpretación</label>
          <textarea id="evalEvidenceArea" rows="3" placeholder="Muestras concretas del desempeño de Annika durante la evaluación...">${escapeHtml(
            evalData.evidence || ''
          )}</textarea>
        </div>
      </div>
    </div>
  `;

  document.getElementById('evalTypeSelect').addEventListener('change', (e) => {
    evalData.evalType = e.target.value;
    saveState();
  });

  document.getElementById('toggleEvalCompletedBtn').addEventListener('click', () => {
    evalData.completed = !evalData.completed;
    saveState();
    renderEvaluationStage(unit);
  });

  stage.querySelectorAll('.comp-score-input').forEach((input) => {
    input.addEventListener('input', (e) => {
      const compId = e.target.dataset.comp;
      const raw = e.target.value.trim();
      evalData.scores[compId] = raw === '' ? '' : Math.max(0, Math.min(maxPts, Number(raw)));
      saveState();
      renderEvaluationStage(unit);
    });
  });

  document.getElementById('pronunciationIntelligibility').addEventListener('change', (e) => {
    evalData.pronunciation.intelligibility = e.target.value;
    saveState();
  });

  document.getElementById('pronunciationObsArea').addEventListener('input', (e) => {
    evalData.pronunciation.observation = e.target.value;
    saveState();
  });

  document.getElementById('evalStrengthsArea').addEventListener('input', (e) => {
    evalData.strengths = e.target.value;
    saveState();
  });

  document.getElementById('evalDifficultiesArea').addEventListener('input', (e) => {
    evalData.difficulties = e.target.value;
    saveState();
  });

  document.getElementById('evalRecommendationsArea').addEventListener('input', (e) => {
    evalData.recommendations = e.target.value;
    saveState();
  });

  document.getElementById('evalEvidenceArea').addEventListener('input', (e) => {
    evalData.evidence = e.target.value;
    saveState();
  });
}

// ==========================================
// 3. WHITEBOARD (PIZARRA) — SIN CAMBIOS
// ==========================================

function setupWhiteboard() {
  const canvas = document.getElementById('whiteboardCanvas');
  const ctx = canvas.getContext('2d');

  function getPos(e) {
    const rect = canvas.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  }

  canvas.addEventListener('pointerdown', (e) => {
    isDrawing = true;
    lastPoint = getPos(e);
    canvas.setPointerCapture(e.pointerId);
  });

  canvas.addEventListener('pointermove', (e) => {
    if (!isDrawing || !lastPoint) return;
    const current = getPos(e);
    ctx.beginPath();
    ctx.moveTo(lastPoint.x, lastPoint.y);
    ctx.lineTo(current.x, current.y);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    if (isErasing) {
      ctx.globalCompositeOperation = 'destination-out';
      ctx.lineWidth = 22;
    } else {
      ctx.globalCompositeOperation = 'source-over';
      ctx.strokeStyle = activeBrushColor;
      ctx.lineWidth = 3;
    }
    ctx.stroke();
    lastPoint = current;
  });

  const endStroke = () => {
    isDrawing = false;
    lastPoint = null;
  };
  canvas.addEventListener('pointerup', endStroke);
  canvas.addEventListener('pointercancel', endStroke);

  document.querySelectorAll('.color-swatch').forEach((swatch) => {
    swatch.addEventListener('click', () => {
      isErasing = false;
      document.getElementById('eraserBtn').classList.remove('active');
      document.querySelectorAll('.color-swatch').forEach((s) => s.classList.remove('active'));
      swatch.classList.add('active');
      activeBrushColor = swatch.dataset.color;
    });
  });

  document.getElementById('eraserBtn').addEventListener('click', (e) => {
    isErasing = !isErasing;
    e.currentTarget.classList.toggle('active', isErasing);
  });

  document.getElementById('clearBoardBtn').addEventListener('click', () => {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    document.getElementById('stickyLayer').innerHTML = '';
  });

  document.getElementById('addCardBtn').addEventListener('click', addStickyCard);
  window.addEventListener('resize', () => {
    if (state.activeMode === 'board') resizeWhiteboard();
  });
}

function resizeWhiteboard() {
  const wrap = document.getElementById('boardContainer');
  const canvas = document.getElementById('whiteboardCanvas');
  if (!wrap || !canvas) return;
  const rect = wrap.getBoundingClientRect();
  if (rect.width === 0 || rect.height === 0) return;

  const snapshot = canvas.width > 0 && canvas.height > 0 ? canvas.toDataURL() : null;
  const dpr = window.devicePixelRatio || 1;
  canvas.width = Math.floor(rect.width * dpr);
  canvas.height = Math.floor(rect.height * dpr);
  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  if (snapshot) {
    const img = new Image();
    img.onload = () => ctx.drawImage(img, 0, 0, rect.width, rect.height);
    img.src = snapshot;
  }
}

function addStickyCard() {
  const layer = document.getElementById('stickyLayer');
  const card = document.createElement('div');
  card.className = 'sticky-card';
  const offset = ((stickyCounter - 1) % 5) * 24;
  card.style.left = `${32 + offset}px`;
  card.style.top = `${28 + offset}px`;
  stickyCounter += 1;

  card.innerHTML = `
    <div class="sticky-head">
      <span>Nota en pizarra</span>
      <button class="sticky-close" title="Cerrar">×</button>
    </div>
    <textarea placeholder="Escribe una frase para Annika..."></textarea>
  `;

  card.querySelector('.sticky-close').addEventListener('click', () => card.remove());

  const head = card.querySelector('.sticky-head');
  let dragging = false;
  let startX = 0;
  let startY = 0;
  let origLeft = 0;
  let origTop = 0;

  head.addEventListener('pointerdown', (e) => {
    if (e.target.classList.contains('sticky-close')) return;
    dragging = true;
    startX = e.clientX;
    startY = e.clientY;
    origLeft = parseFloat(card.style.left) || 0;
    origTop = parseFloat(card.style.top) || 0;
    head.setPointerCapture(e.pointerId);
  });

  head.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    card.style.left = `${Math.max(8, origLeft + (e.clientX - startX))}px`;
    card.style.top = `${Math.max(8, origTop + (e.clientY - startY))}px`;
  });

  head.addEventListener('pointerup', () => {
    dragging = false;
  });

  layer.appendChild(card);
  card.querySelector('textarea').focus();
}

// ==========================================
// 4. LEFT PANEL: VIDEO & TIMER — SIN CAMBIOS
// ==========================================

function closePeerConnection() {
  if (peerConnection) peerConnection.close();
  peerConnection = null;
  remoteStream = null;
  mediaSenders = { audio: null, video: null };
  remotePeerId = '';
  offerStartedFor = '';
  pendingIceCandidates = [];
  syncMediaView();
}

async function postSignal(to, type, payload) {
  return signalingRequest('/api/signal', {
    method: 'POST',
    body: JSON.stringify({ room: roomCode, from: localPeerId, to, type, payload })
  });
}

async function createPeerConnection(peer) {
  if (peerConnection && remotePeerId === peer.id) return;
  closePeerConnection();
  remotePeerId = peer.id;
  pendingIceCandidates = [];
  remoteStream = new MediaStream();
  const iceConfig = await signalingRequest('/api/ice');
  const pc = new RTCPeerConnection({ iceServers: iceConfig.iceServers });
  peerConnection = pc;
  mediaSenders.video = pc.addTransceiver('video', { direction: 'sendrecv' }).sender;
  mediaSenders.audio = pc.addTransceiver('audio', { direction: 'sendrecv' }).sender;
  pc.ontrack = (event) => {
    if (!remoteStream.getTracks().some((track) => track.id === event.track.id)) remoteStream.addTrack(event.track);
    event.track.onended = () => {
      remoteStream?.removeTrack(event.track);
      syncMediaView();
    };
    event.track.onmute = syncMediaView;
    event.track.onunmute = syncMediaView;
    syncMediaView();
    if (event.track.kind === 'audio') {
      document.getElementById('remoteAudio').play().then(() => {
        document.getElementById('enableCallAudioBtn').classList.add('hidden');
      }).catch(() => {
        document.getElementById('enableCallAudioBtn').classList.remove('hidden');
        setCallStatus('La llamada está conectada. Activa el audio para escuchar.', 'error');
      });
    }
  };
  pc.onicecandidate = (event) => {
    if (event.candidate && peerConnection === pc) postSignal(peer.id, 'ice', event.candidate.toJSON()).catch(() => {});
  };
  pc.onconnectionstatechange = () => {
    if (peerConnection !== pc) return;
    if (pc.connectionState === 'connected') setCallStatus('Videollamada conectada.', 'connected');
    if (pc.connectionState === 'failed') setCallStatus('No se pudo completar la conexión. Esta red puede necesitar un servidor TURN.', 'error');
    if (pc.connectionState === 'disconnected') setCallStatus('La conexión se interrumpió; intentando recuperarla…');
  };
  syncPeerTracks();

  // Solo un navegador inicia la oferta; el otro responde cuando la recibe.
  if (localPeerId.localeCompare(peer.id) < 0 && offerStartedFor !== peer.id) {
    offerStartedFor = peer.id;
    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);
    await postSignal(peer.id, 'offer', pc.localDescription.toJSON());
  }
  syncMediaView();
}

async function handleSignal(message) {
  if (!peerConnection || message.from !== remotePeerId) return;
  const pc = peerConnection;
  if (message.type === 'offer') {
    await pc.setRemoteDescription(message.payload);
    for (const candidate of pendingIceCandidates.splice(0)) await pc.addIceCandidate(candidate).catch(() => {});
    const answer = await pc.createAnswer();
    await pc.setLocalDescription(answer);
    await postSignal(message.from, 'answer', pc.localDescription.toJSON());
  } else if (message.type === 'answer' && !pc.currentRemoteDescription) {
    await pc.setRemoteDescription(message.payload);
    for (const candidate of pendingIceCandidates.splice(0)) await pc.addIceCandidate(candidate).catch(() => {});
  } else if (message.type === 'ice' && message.payload) {
    if (pc.remoteDescription) await pc.addIceCandidate(message.payload).catch(() => {});
    else pendingIceCandidates.push(message.payload);
  }
}

async function pollRoom() {
  if (!roomCode || !localPeerId) return;
  try {
    const query = new URLSearchParams({ room: roomCode, peerId: localPeerId, after: String(lastSignalSequence) });
    const result = await signalingRequest(`/api/poll?${query}`);
    const peer = result.peers[0];
    if (peer && (!peerConnection || remotePeerId !== peer.id)) await createPeerConnection(peer);
    if (!peer && remotePeerId) closePeerConnection();
    for (const message of result.messages) {
      lastSignalSequence = Math.max(lastSignalSequence, message.seq);
      try { await handleSignal(message); } catch (error) { setCallStatus(`Falló la negociación de video: ${error.message}`, 'error'); }
    }
    if (peer) {
      const stateLabel = peerConnection?.connectionState === 'connected' ? 'Videollamada conectada.' : 'La otra persona entró. Preparando audio y video…';
      if (!mediaError) setCallStatus(stateLabel, peerConnection?.connectionState === 'connected' ? 'connected' : '');
    } else {
      if (!mediaError) setCallStatus(`Sala ${roomCode} lista. Comparte el código para que se una la otra persona.`);
    }
  } catch (error) {
    setCallStatus(error.message, 'error');
    if (/se cerró/.test(error.message)) leaveRoom(false);
  } finally {
    if (roomCode) pollTimer = setTimeout(pollRoom, 1000);
  }
}

function makeRoomCode() {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const values = new Uint8Array(10);
  crypto.getRandomValues(values);
  return [...values].map((value) => alphabet[value % alphabet.length]).join('');
}

async function joinRoom(code) {
  const normalized = String(code || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (normalized.length < 8 || normalized.length > 16) {
    setCallStatus('El código debe tener entre 8 y 16 letras o números.', 'error');
    return;
  }
  if (!window.isSecureContext) {
    setCallStatus('El navegador bloquea cámara y micrófono porque esta página no usa HTTPS. Usa localhost para probar aquí o publica el sitio con HTTPS.', 'error');
    return;
  }
  if (!window.RTCPeerConnection || !navigator.mediaDevices?.getUserMedia) {
    setCallStatus('Este navegador no ofrece las funciones necesarias para una videollamada.', 'error');
    return;
  }
  if (roomCode) await leaveRoom(false);
  roomCode = normalized;
  localPeerId = crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  lastSignalSequence = 0;
  mediaError = '';
  document.getElementById('callRoomCode').value = normalized;
  document.getElementById('createRoomBtn').classList.add('hidden');
  document.getElementById('joinRoomBtn').classList.add('hidden');
  document.getElementById('copyRoomBtn').classList.remove('hidden');
  document.getElementById('leaveRoomBtn').classList.remove('hidden');
  try {
    const result = await signalingRequest('/api/join', {
      method: 'POST',
      body: JSON.stringify({ room: roomCode, peerId: localPeerId, role: state.viewerRole })
    });
    setCallStatus(result.peers.length ? 'La otra persona ya está en la sala. Conectando…' : `Sala ${roomCode} creada. Comparte el código para que se una la otra persona.`);
    if (result.peers.length) await createPeerConnection(result.peers[0]);
    pollRoom();
  } catch (error) {
    roomCode = '';
    localPeerId = '';
    document.getElementById('createRoomBtn').classList.remove('hidden');
    document.getElementById('joinRoomBtn').classList.remove('hidden');
    document.getElementById('copyRoomBtn').classList.add('hidden');
    document.getElementById('leaveRoomBtn').classList.add('hidden');
    setCallStatus(`No se pudo entrar: ${error.message}`, 'error');
  }
}

async function leaveRoom(showStatus = true) {
  const oldRoom = roomCode;
  const oldPeer = localPeerId;
  roomCode = '';
  localPeerId = '';
  if (pollTimer) clearTimeout(pollTimer);
  pollTimer = null;
  closePeerConnection();
  if (oldRoom && oldPeer) {
    signalingRequest('/api/leave', { method: 'POST', body: JSON.stringify({ room: oldRoom, peerId: oldPeer }) }).catch(() => {});
  }
  cameraStream?.getTracks().forEach((track) => track.stop());
  microphoneStream?.getTracks().forEach((track) => track.stop());
  cameraStream = microphoneStream = null;
  camOn = micOn = false;
  document.getElementById('createRoomBtn').classList.remove('hidden');
  document.getElementById('joinRoomBtn').classList.remove('hidden');
  document.getElementById('copyRoomBtn').classList.add('hidden');
  document.getElementById('leaveRoomBtn').classList.add('hidden');
  syncMediaView();
  if (showStatus) setCallStatus('Saliste de la sala.');
}

function setupVideoAndTimer() {
  const timerEl = document.getElementById('sessionTimer');
  const toggleTimerBtn = document.getElementById('timerToggleBtn');
  const resetTimerBtn = document.getElementById('timerResetBtn');

  function formatTime(sec) {
    const m = String(Math.floor(sec / 60)).padStart(2, '0');
    const s = String(sec % 60).padStart(2, '0');
    return `${m}:${s}`;
  }

  toggleTimerBtn.addEventListener('click', () => {
    if (timerInterval) {
      clearInterval(timerInterval);
      timerInterval = null;
      toggleTimerBtn.textContent = '▶';
    } else {
      timerInterval = setInterval(() => {
        timerSeconds += 1;
        timerEl.textContent = formatTime(timerSeconds);
      }, 1000);
      toggleTimerBtn.textContent = '⏸';
    }
  });

  resetTimerBtn.addEventListener('click', () => {
    if (timerInterval) {
      clearInterval(timerInterval);
      timerInterval = null;
      toggleTimerBtn.textContent = '▶';
    }
    timerSeconds = 0;
    timerEl.textContent = '00:00';
  });

  const camBtn = document.getElementById('toggleCamBtn');
  const micBtn = document.getElementById('toggleMicBtn');

  camBtn.addEventListener('click', async () => {
    if (!camOn) {
      try {
        if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) throw new DOMException('La página necesita HTTPS para acceder a la cámara.', 'SecurityError');
        cameraStream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
        camOn = true;
        mediaError = '';
        syncMediaView();
        if (roomCode && peerConnection?.connectionState === 'connected') setCallStatus('Cámara activada y enviada a la otra persona.', 'connected');
      } catch (error) {
        const placeholderEl = document.getElementById(isTeacherView() ? 'teacherPlaceholder' : 'anniPlaceholder');
        placeholderEl.querySelector('.presence-status').textContent = 'Cámara no disponible';
        showMediaError('Cámara', error);
      }
    } else {
      cameraStream?.getTracks().forEach((track) => track.stop());
      cameraStream = null;
      camOn = false;
      syncMediaView();
    }
  });

  micBtn.addEventListener('click', async () => {
    if (!micOn) {
      try {
        if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) throw new DOMException('La página necesita HTTPS para acceder al micrófono.', 'SecurityError');
        microphoneStream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
        micOn = true;
        mediaError = '';
        if (roomCode && peerConnection?.connectionState === 'connected') setCallStatus('Micrófono activado y enviado a la otra persona.', 'connected');
      } catch (error) {
        const badge = document.getElementById(isTeacherView() ? 'micBadge' : 'studentMicBadge');
        badge.textContent = 'Sin acceso';
        showMediaError('Micrófono', error);
        return;
      }
    } else {
      microphoneStream?.getTracks().forEach((track) => track.stop());
      microphoneStream = null;
      micOn = false;
    }

    syncMediaView();
  });

  document.getElementById('createRoomBtn').addEventListener('click', () => joinRoom(makeRoomCode()));
  document.getElementById('joinRoomBtn').addEventListener('click', () => joinRoom(document.getElementById('callRoomCode').value));
  document.getElementById('copyRoomBtn').addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(document.getElementById('callRoomCode').value);
      setCallStatus('Código copiado. Envíalo a la otra persona.');
    } catch {
      const input = document.getElementById('callRoomCode');
      input.focus();
      input.select();
      setCallStatus('Seleccioné el código; cópialo para compartirlo.');
    }
  });
  document.getElementById('leaveRoomBtn').addEventListener('click', () => leaveRoom());
  document.getElementById('enableCallAudioBtn').addEventListener('click', async () => {
    try {
      await document.getElementById('remoteAudio').play();
      document.getElementById('enableCallAudioBtn').classList.add('hidden');
      setCallStatus('Audio de llamada activo.', 'connected');
    } catch {
      setCallStatus('El navegador no permitió iniciar el audio. Revisa sus permisos de sonido.', 'error');
    }
  });
  document.getElementById('callRoomCode').addEventListener('keydown', (event) => {
    if (event.key === 'Enter') joinRoom(document.getElementById('callRoomCode').value);
  });
}

// ==========================================
// 6. EVENT WIRING & INIT
// ==========================================

function setupEvents() {
  document.getElementById('lessonMenuBtn').addEventListener('click', (e) => {
    e.stopPropagation();
    toggleLessonPopover();
  });

  document.querySelectorAll('#roleViewSwitch .scope-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (roomCode && btn.dataset.role !== state.viewerRole) {
        setCallStatus('Para cambiar de rol, sal primero de la sala y vuelve a entrar con el rol correcto.', 'error');
        return;
      }
      state.viewerRole = btn.dataset.role;
      saveState();
      renderAll();
    });
  });

  document.querySelectorAll('#levelFilterSwitch .scope-btn').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      state.menuLevelFilter = btn.dataset.level;
      saveState();
      renderLevelFilterTabs();
      renderLessonMenuList();
    });
  });

  document.addEventListener('click', (e) => {
    const wrapper = document.querySelector('.lesson-menu-wrapper');
    if (wrapper && !wrapper.contains(e.target)) {
      toggleLessonPopover(false);
    }
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') toggleLessonPopover(false);
  });

  document.getElementById('prevLessonBtn').addEventListener('click', () => {
    const idx = getUnitIndex(state.currentUnitId);
    if (idx > 0) selectUnit(UNITS[idx - 1].id);
  });

  document.getElementById('nextLessonBtn').addEventListener('click', () => {
    const idx = getUnitIndex(state.currentUnitId);
    if (idx < UNITS.length - 1) selectUnit(UNITS[idx + 1].id);
  });

  document.getElementById('toggleCompleteBtn').addEventListener('click', () => {
    const id = state.currentUnitId;
    if (state.consolidatedIds.includes(id)) {
      state.consolidatedIds = state.consolidatedIds.filter((x) => x !== id);
    } else {
      state.consolidatedIds.push(id);
    }
    saveState();
    renderTopBar();
  });

  document.getElementById('focusModeBtn').addEventListener('click', () => {
    state.focusMode = !state.focusMode;
    saveState();
    renderTopBar();
    if (state.activeMode === 'board') {
      setTimeout(resizeWhiteboard, 260);
    }
  });

  document.querySelectorAll('.mode-tab').forEach((tab) => {
    tab.addEventListener('click', () => {
      state.activeMode = tab.dataset.mode;
      saveState();
      renderMesa();
    });
  });

  document.getElementById('viewAllToggle').addEventListener('click', () => {
    state.viewAllComponents = !state.viewAllComponents;
    saveState();
    renderComponentPills();
    renderLessonStage(getCurrentUnit());
  });

  document.getElementById('prevStepBtn').addEventListener('click', () => {
    const visibleDefs = getVisibleComponentDefs();
    const idx = visibleDefs.findIndex((c) => c.key === state.activeComponent);
    if (idx > 0) {
      state.activeComponent = visibleDefs[idx - 1].key;
      saveState();
      renderComponentPills();
      renderLessonStage(getCurrentUnit());
    }
  });

  document.getElementById('nextStepBtn').addEventListener('click', () => {
    const visibleDefs = getVisibleComponentDefs();
    const idx = visibleDefs.findIndex((c) => c.key === state.activeComponent);
    if (idx < visibleDefs.length - 1) {
      state.activeComponent = visibleDefs[idx + 1].key;
      saveState();
      renderComponentPills();
      renderLessonStage(getCurrentUnit());
    } else {
      state.activeMode = 'practice';
      saveState();
      renderMesa();
    }
  });
}

function renderAll() {
  renderTopBar();
  renderMesa();
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

function escapeAttr(str) {
  return escapeHtml(str);
}

setupEvents();
setupWhiteboard();
setupVideoAndTimer();
renderAll();
