import { CURRICULUM_UNITS } from './course-content.js';

/**
 * Arquitectura curricular oficial del programa de español para Annika (B1 → C1)
 * - Alumna: Annika (idioma nativo: alemán; idioma de apoyo: inglés; alemán ocasional)
 * - Nivel de partida: B1 inicial (pendiente de evaluación diagnóstica)
 * - Variedad lingüística de referencia: español mexicano contemporáneo
 * - Modalidad: distancia · 2 sesiones semanales de 60 min + trabajo autónomo
 * - Regla de integridad: no se inventan contenidos no aprobados; los espacios sin
 *   currículo entregado permanecen marcados como pendientes de desarrollo.
 */

export const PROGRAM_META = {
  student: 'Annika',
  nativeLanguage: 'Alemán',
  supportLanguage: 'Inglés (auxiliar)',
  referenceVariety: 'Español mexicano contemporáneo',
  sessionFormat: '2 clases semanales de 60 min + trabajo autónomo',
  unitDuration: '2 semanas (4 clases de 60 min)',
  competencyMaxScore: 20,
  consolidationThreshold: 75,
  consolidationMinPoints: 15
};

export const LEVELS = [
  {
    id: 'B1',
    name: 'B1 · Consolidación',
    summary: '12 unidades didácticas · 24 semanas · Consolidación e independencia comunicativa',
    unitCount: 12,
    status: 'active'
  },
  {
    id: 'B2',
    name: 'B2 · Autonomía avanzada',
    summary: '12 unidades didácticas · Argumentación, espontaneidad y registros',
    unitCount: 12,
    status: 'ready'
  },
  {
    id: 'C1',
    name: 'C1 · Dominio avanzado',
    summary: '12 unidades didácticas · Precisión, implícitos y flexibilidad',
    unitCount: 12,
    status: 'ready'
  }
];

export const COMPETENCIES = [
  { id: 'listening', label: 'Listening', weight: 25, color: 'blue' },
  { id: 'speaking', label: 'Speaking', weight: 25, color: 'orange' },
  { id: 'reading', label: 'Reading', weight: 25, color: 'green' },
  { id: 'writing', label: 'Writing', weight: 25, color: 'yellow' }
];

export const EVALUATION_TYPES = [
  { id: 'diagnostic', label: 'Diagnóstico inicial' },
  { id: 'formative', label: 'Seguimiento formativo' },
  { id: 'unit', label: 'Evaluación de unidad' },
  { id: 'block', label: 'Evaluación de bloque' },
  { id: 'final', label: 'Examen final de nivel' }
];

/**
 * 11 componentes obligatorios por unidad didáctica
 */
export const COMPONENT_DEFS = [
  {
    key: 'learningObjectives',
    order: 1,
    shortLabel: '1. Objectives',
    title: 'Learning Objectives',
    color: 'orange',
    pendingHint: 'Objetivos de aprendizaje medibles pendientes de definición curricular.'
  },
  {
    key: 'grammar',
    order: 2,
    shortLabel: '2. Grammar',
    title: 'Grammar',
    color: 'red',
    pendingHint: 'Contenidos y explicaciones gramaticales contextualizadas (con apoyo auxiliar en inglés cuando sea necesario) pendientes de desarrollo.'
  },
  {
    key: 'vocabulary',
    order: 3,
    shortLabel: '3. Vocabulary',
    title: 'Vocabulary',
    color: 'blue',
    pendingHint: 'Vocabulario y expresiones del español mexicano contemporáneo pendientes de desarrollo.'
  },
  {
    key: 'listening',
    order: 4,
    shortLabel: '4. Listening',
    title: 'Listening',
    color: 'blue',
    pendingHint: 'Material de comprensión auditiva (peso: 25% de la evaluación) pendiente de incorporación.'
  },
  {
    key: 'speaking',
    order: 5,
    shortLabel: '5. Speaking',
    title: 'Speaking',
    color: 'orange',
    pendingHint: 'Actividades de expresión e interacción oral (peso: 25% de la evaluación) pendientes de desarrollo.'
  },
  {
    key: 'reading',
    order: 6,
    shortLabel: '6. Reading',
    title: 'Reading',
    color: 'green',
    pendingHint: 'Textos y tareas de comprensión lectora (peso: 25% de la evaluación) pendientes de desarrollo.'
  },
  {
    key: 'writing',
    order: 7,
    shortLabel: '7. Writing',
    title: 'Writing',
    color: 'yellow',
    pendingHint: 'Consignas de expresión escrita (peso: 25% de la evaluación) pendientes de desarrollo.'
  },
  {
    key: 'pronunciation',
    order: 8,
    shortLabel: '8. Pronunciation',
    title: 'Pronunciation',
    color: 'red',
    pendingHint: 'Trabajo de articulación, acentuación, ritmo y entonación (evaluado por inteligibilidad) pendiente de desarrollo.'
  },
  {
    key: 'practice',
    order: 9,
    shortLabel: '9. Practice',
    title: 'Practice',
    color: 'green',
    pendingHint: 'Ejercicios y actividades autónomas complementarias pendientes de diseño.'
  },
  {
    key: 'assessment',
    order: 10,
    shortLabel: '10. Assessment',
    title: 'Assessment',
    color: 'blue',
    pendingHint: 'Criterios e instrumentos de evaluación por objetivos (mínimo 75% por competencia + evidencias) pendientes de definición.'
  },
  {
    key: 'teacherGuide',
    order: 11,
    shortLabel: '11. Teacher Guide',
    title: 'Teacher Guide',
    color: 'yellow',
    pendingHint: 'Orientaciones docentes, claves de respuesta y criterios de corrección pendientes de desarrollo.'
  }
];

function createEmptyComponents() {
  return {
    learningObjectives: null,
    grammar: null,
    vocabulary: null,
    listening: null,
    speaking: null,
    reading: null,
    writing: null,
    pronunciation: null,
    practice: null,
    assessment: null,
    teacherGuide: null
  };
}

function buildPendingUnits(levelId, levelTitle, count, startWeek) {
  return Array.from({ length: count }, (_, idx) => {
    const number = idx + 1;
    const weekStart = startWeek + idx * 2;
    const weekEnd = weekStart + 1;
    return {
      id: `${levelId}-U${number}`,
      level: levelId,
      levelTitle,
      unitNumber: number,
      kind: 'unit',
      codeLabel: `${levelId} · Unidad ${number}`,
      weeksLabel: levelId === 'B1' ? `Semanas ${weekStart}–${weekEnd} · 4 clases (60 min)` : '2 semanas · 4 clases (60 min)',
      duration: '60 min / sesión',
      title: `Unidad ${number} · Pendiente de currículo`,
      summary: `Estructura reservada para la Unidad ${number} de ${levelTitle}. El contenido detallado se incorporará conforme se apruebe el currículo correspondiente.`,
      status: 'pending',
      sessions: [
        { number: 1, day: 'Lunes', duration: '60 min', status: 'pending' },
        { number: 2, day: 'Miércoles', duration: '60 min', status: 'pending' },
        { number: 3, day: 'Lunes', duration: '60 min', status: 'pending' },
        { number: 4, day: 'Miércoles', duration: '60 min', status: 'pending' }
      ],
      components: createEmptyComponents()
    };
  });
}

export const UNITS = [
  {
    id: 'B1-D',
    level: 'B1',
    levelTitle: 'B1 · Consolidación',
    unitNumber: 0,
    kind: 'diagnostic',
      codeLabel: 'B1 · Diagnóstico inicial',
    weeksLabel: 'Sesión inicial · Previo a Unidad 1',
    duration: '60 min',
    title: 'Evaluación diagnóstica inicial B1-D',
    summary: 'Evaluación diagnóstica inicial para Annika (B1 inicial) con puntuación independiente de 0 a 20 por competencia (25% c/u) y observación transversal de pronunciación.',
    status: 'diagnostic-ready',
    sessions: [
      { number: 1, day: 'Diagnóstico', duration: '60 min', status: 'pending' }
    ],
    components: {
      learningObjectives: {
        title: 'Introducción y objetivos del diagnóstico B1-D',
        description: 'Evaluar de manera independiente el punto de partida real de Annika en Listening (25%), Speaking (25%), Reading (25%) y Writing (25%) sobre escala de 0 a 20 por competencia (mínimo de consolidación: 75% = 15/20), registrando la pronunciación como dimensión transversal.',
        items: [
          { tag: 'Alumna', text: 'Annika · Nivel de partida B1 inicial · Idioma nativo: alemán (apoyo auxiliar en inglés).', color: 'blue' },
          { tag: 'Variedad', text: 'Español mexicano contemporáneo · Modalidad a distancia.', color: 'green' },
          { tag: 'Objetivos específicos', text: 'Comprender conversaciones y textos, narrar experiencias, expresar opiniones y redactar mensajes adecuados al propósito.', color: 'orange' }
        ],
        note: 'La puntuación global no debe ocultar ninguna competencia por debajo del 75% (15/20).'
      },
      grammar: null,
      vocabulary: null,
      listening: {
        kind: 'diagnostic-listening',
        title: 'Listening · Comprensión auditiva (25% · 0–20 pts)',
        instructions: 'Espacio reservado para las instrucciones al estudiante y las preguntas de comprensión auditiva de B1-D.',
        audioUrl: null,
        questions: [],
        pendingContentNote: 'Falta incorporar el guion oficial de audio, el archivo/estímulo auditivo y las preguntas de Listening de B1-D.',
        teacherOnly: {
          script: null,
          answerKey: null
        }
      },
      speaking: {
        kind: 'diagnostic-speaking',
        title: 'Speaking · Expresión e interacción oral (25% · 0–20 pts)',
        instructions: 'Evaluación oral estructurada en tres momentos comunicativos independientes.',
        tasks: [
          { id: 's1', title: '1. Conversación personal', prompt: null, pendingHint: 'Consigna y preguntas guía pendientes del contenido académico B1-D.' },
          { id: 's2', title: '2. Narración', prompt: null, pendingHint: 'Estímulo narrativo pendiente del contenido académico B1-D.' },
          { id: 's3', title: '3. Opinión espontánea', prompt: null, pendingHint: 'Tema y preguntas de opinión espontánea pendientes del contenido académico B1-D.' }
        ],
        teacherOnly: {
          rubric: null
        }
      },
      reading: {
        kind: 'diagnostic-reading',
        title: 'Reading · Comprensión lectora (25% · 0–20 pts)',
        instructions: 'Espacio reservado para el texto de lectura y las preguntas de comprensión de B1-D.',
        text: null,
        questions: [],
        pendingContentNote: 'Falta incorporar el texto oficial de lectura y las preguntas de comprensión de B1-D.',
        teacherOnly: {
          answerKey: null
        }
      },
      writing: {
        kind: 'diagnostic-writing',
        title: 'Writing · Producción escrita (25% · 0–20 pts)',
        instructions: 'Evaluación escrita compuesta por dos actividades de producción independientes.',
        activities: [
          { id: 'w1', title: 'Actividad 1 de producción escrita', prompt: null, pendingHint: 'Consigna oficial de la Actividad 1 pendiente del contenido académico B1-D.' },
          { id: 'w2', title: 'Actividad 2 de producción escrita', prompt: null, pendingHint: 'Consigna oficial de la Actividad 2 pendiente del contenido académico B1-D.' }
        ],
        teacherOnly: {
          rubric: null
        }
      },
      pronunciation: {
        kind: 'transversal-pronunciation',
        title: 'Pronunciation · Observación transversal',
        description: 'La pronunciación se observa de forma transversal durante toda la prueba oral sin convertirse en una quinta competencia ni alterar el peso de 25% × 4.',
        items: [
          { tag: 'Criterios', text: 'Inteligibilidad, articulación, acentuación, ritmo y entonación.', color: 'red' },
          { tag: 'Principio', text: 'No se penaliza el acento extranjero mientras la comunicación sea inteligible.', color: 'green' }
        ],
        note: 'El registro cualitativo transversal del profesor se captura en la pestaña Evaluación (Vista: Profesor).'
      },
      practice: null,
      assessment: {
        kind: 'diagnostic-assessment',
        title: 'Evaluación diagnóstica B1-D (4 competencias × 25%)',
        description: 'Cada competencia se califica de 0 a 20 puntos. Cualquier competencia inferior a 15/20 (75%) queda marcada como prioridad de consolidación.',
        teacherOnly: {
          rubrics: null,
          answerKey: null
        }
      },
      teacherGuide: {
        kind: 'diagnostic-teacher-guide',
        title: 'Teacher Guide · Material exclusivo del profesor (B1-D)',
        listeningScript: null,
        answerKey: null,
        rubrics: null,
        observationGuide: 'Utiliza la pestaña Evaluación en Vista: Profesor para registrar puntajes (0–20), observación transversal de pronunciación, fortalezas, dificultades recurrentes y recomendaciones pedagógicas posteriores.'
      }
    }
  },
  ...CURRICULUM_UNITS
];

// Material académico B1-D
export const B1D_CONTENT = {
  "listening": {
    "instructions": "Escucharás dos relatos narrados por una sola voz. Cada uno se reproducirá dos veces. No podrás consultar los guiones durante la actividad. En la primera escucha, busca el sentido general; en la segunda, presta atención a los detalles y a las relaciones entre las ideas.",
    "passages": [
      {
        "title": "Audio 1. Un viaje a Chapala",
        "questions": [
          "¿A dónde viajó Andrés y con quién?",
          "¿Qué actividades había planeado para el sábado?",
          "¿Qué hizo que cambiaran sus planes después de comer?",
          "¿Qué encontraron mientras esperaban a que pasara la lluvia?",
          "¿Qué terminó recordando más Andrés del viaje?"
        ],
        "script": "El mes pasado, Andrés hizo una escapada a Chapala con su hermana. Antes de salir, organizó el sábado casi minuto a minuto: querían caminar por el centro, comer cerca del malecón y tomar café antes de volver. En el camino armó una playlist con algunos temas de Avicii; a su hermana le dio risa que hasta la música estuviera en su plan.\n\nLa mañana salió como esperaban. Después de comer, el cielo se nubló y cayó un aguacero. Tuvieron que guardar el mapa y buscar dónde cubrirse. Cerca encontraron un museo pequeño que no estaba en sus planes. Entraron para esperar a que pasara la lluvia y vieron una muestra de fotografías de Chapala de otras épocas. A Andrés le llamó la atención cómo cambiaba la vida junto al lago: en algunas imágenes había mucha gente y en otras, casi nadie.\n\nCuando dejó de llover, ya no daba tiempo de hacer todo lo que habían planeado. Volvieron con calma y se detuvieron por un café. Andrés había salido convencido de que una buena excursión dependía de seguir el itinerario. Al regresar, lo que más recordaba era la visita inesperada y las cosas que descubrieron sin buscarlas. Desde entonces intenta dejar un espacio libre cuando organiza un viaje."
      },
      {
        "title": "Audio 2. Una conversación sobre idiomas",
        "questions": [
          "¿Qué le resultaba difícil a la estudiante cuando escuchaba español?",
          "¿Qué forma de practicar le propuso el profesor?",
          "¿Qué debía anotar la estudiante durante la práctica?",
          "¿Qué diferencia explicó el profesor entre conocer una regla y conversar?",
          "¿Qué plan acordaron para practicar cada semana?"
        ],
        "script": "Después de una clase de español, una estudiante contó que entendía bastante al leer, pero que se perdía cuando alguien hablaba rápido. Reconocía muchas palabras por separado; lo difícil era escuchar dónde terminaba una y empezaba la siguiente. El profesor le propuso una forma de practicar: escuchar un audio corto dos veces, intentar captar primero de qué trataba y después elegir una frase completa para revisarla.\n\nLa idea no era copiar cada palabra. Bastaba con anotar una expresión que la estudiante no conociera o notar qué palabras se unían al hablar. También hablaron de la gramática. Saber una regla ayuda a construir una frase, pero no siempre permite usarla a tiempo cuando la conversación continúa.\n\nAl final, los dos acordaron reunirse una vez por semana para hablar sin escribir todas las respuestas de antemano. Cada vez escogerían un tema distinto: viajes, música o películas. Si algo no se entendía, lo apuntarían para comentarlo al terminar, en vez de interrumpir cada pocos segundos. Así podrían escuchar y hablar con más naturalidad."
      }
    ],
    "key": "Pregunta · Respuesta esperada\n1 · Andrés viajó a Chapala con su hermana.\n2 · Caminar por el centro, comer cerca del malecón y tomar café antes de volver.\n3 · Empezó a llover fuerte después de comer.\n4 · Un museo pequeño con una muestra de fotografías de Chapala de otras épocas.\n5 · La visita inesperada y las cosas que descubrieron sin buscarlas.\n\nPregunta · Respuesta esperada\n6 · Se perdía cuando alguien hablaba rápido y le costaba reconocer dónde terminaba una palabra y empezaba la siguiente.\n7 · Escuchar el audio dos veces: primero captar el tema general y luego elegir una frase completa para revisarla.\n8 · Una expresión que no conociera y/o notar qué palabras se unían al hablar.\n9 · Conocer una regla ayuda a construir frases, pero no asegura que se pueda usar a tiempo durante una conversación.\n10 · Reunirse una vez por semana, escoger un tema distinto, hablar sin preparar todas las respuestas y dejar las dudas para comentarlas al final.\n\n---",
    "marking": "2 puntos por respuesta. Total: 20 puntos.\n\nPara las preguntas abiertas, acepta respuestas equivalentes. No exijas que reproduzca literalmente el guion.\n\nCriterio de aplicación: lee ambos relatos con una sola voz, sin representar a otros personajes ni cambiar de voz. Mantén una velocidad natural y consistente, con una pausa breve entre párrafos. Repite cada guion una vez. Buscamos medir comprensión de habla espontánea, no capacidad para descifrar un discurso artificialmente acelerado.\n\n---"
  },
  "reading": {
    "instructions": "Lee los dos textos y responde las preguntas. Puedes consultar el texto mientras trabajas; busca detalles concretos y también el sentido general.",
    "passages": [
      {
        "title": "Texto 1. Un fin de semana en Mazamitla con Carmen y Timo",
        "text": "Carmen llevaba años queriendo conocer Mazamitla. Para el fin de semana hizo una lista: visitar la parroquia, probar la comida del mercado, pasar por una galería y llegar con tiempo a la cabaña que habían reservado. A Carmen le gustaba organizar las paradas; Timo se ocupaba del presupuesto y guardaba las direcciones y la reserva en el teléfono. En sus viajes, cada uno aportaba algo y los dos decidían juntos.\n\nEl sábado, después de caminar por el centro, Carmen pidió cuatro tacos de birria. Timo esperó a que terminara: quería llegar a la galería antes de que cerrara. Justo cuando salieron del mercado, empezó a llover. Carmen sacó la lista para decidir a dónde ir primero, pero el viento se la arrancó de las manos y la arrastró hasta un charco. Al recogerla, vio que la tinta de varias líneas se había corrido. Se frustró: había dedicado tiempo a organizar el día y ahora apenas podía leer su plan.\n\nTimo revisó las direcciones guardadas y propuso elegir una sola parada bajo techo; lo demás podía esperar. Carmen dudó un momento, miró la hora y aceptó. En la galería encontraron una exposición de fotografías del pueblo. En una imagen, la plaza aparecía casi vacía después de la lluvia. Carmen se fijó en los reflejos sobre el suelo; Timo notó una ventana iluminada al fondo. Se quedaron conversando sobre esos detalles hasta que la lluvia bajó.\n\nAl regresar a la cabaña, Carmen apuntó dos ideas para el día siguiente y dejó una línea en blanco. Timo registró el gasto de los tacos y señaló el espacio vacío. —¿Y aquí qué ponemos? —preguntó. —Lo que encontremos —respondió Carmen. Luego dobló la hoja y la guardó.",
        "questions": [
          "¿Qué lugares quería visitar Carmen durante el fin de semana?",
          "¿Por qué se volvió difícil leer la lista de Carmen?",
          "¿Qué información guardaba Timo en el teléfono y cómo les ayudó?",
          "¿Qué detalles de la fotografía llamaron la atención de Carmen y de Timo?",
          "¿Qué cambio se nota en la manera de planear de Carmen al final?"
        ]
      },
      {
        "title": "Texto 2. Un audio para el jueves",
        "text": "Cada jueves, Luis caminaba veinte minutos desde el trabajo hasta su casa. Durante el trayecto escuchaba los mensajes de voz de su prima Elisa, que vivía en Puebla. Ella le contaba cosas pequeñas: que el vecino había pintado la puerta de azul, que el panadero ya conocía su pedido o que su perro se había escondido debajo de la mesa durante una tormenta. Luis entendía casi todo, menos algunas expresiones que Elisa usaba al hablar rápido.\n\nEn un audio, Elisa dijo: «Le pedí a mi hermano que sacara al perro y se hizo pato». Luis le preguntó qué significaba la frase. Ella respondió riéndose: en su familia la usaban cuando alguien fingía no escuchar. Luis grabó una nota contando una expresión alemana que a él siempre le costaba explicar. La prima volvió a preguntarle por ella al día siguiente.\n\nDesde entonces, los jueves intercambiaban una frase y una historia. Luis seguía estudiando vocabulario, pero ya no abría el cuaderno durante ese paseo. A veces una palabra nueva aparecía en el mensaje de Elisa; otras, él se quedaba esperando la explicación hasta la siguiente caminata.",
        "questions": [
          "¿Cuándo y dónde escuchaba Luis los mensajes de Elisa?",
          "¿Qué expresión escuchó en el audio y no entendió al principio?",
          "¿Qué compartió Luis después de recibir la explicación?",
          "¿Qué empezaron a hacer cada jueves?",
          "¿Por qué a veces Luis esperaba hasta la caminata siguiente?"
        ]
      }
    ],
    "key": "1. Quería visitar la parroquia, probar la comida del mercado, conocer una galería y alojarse en la cabaña que habían reservado.\n2. Empezó a llover y el viento se la llevó hasta un charco; la tinta de varias líneas se corrió.\n3. Guardaba las direcciones y los datos de la reserva. Así pudieron escoger la galería como única parada bajo techo y dejar lo demás para después.\n4. Carmen observó los reflejos en el suelo y Timo se fijó en una ventana iluminada al fondo. Se quedaron hablando de lo que cada uno había notado.\n5. Al principio Carmen organizaba cada parada; al final dejó espacio para decidir algo sobre la marcha.\n6. Durante el trayecto de veinte minutos del trabajo a casa.\n7. «Se hizo pato», que Elisa explicó como fingir que alguien no escucha.\n8. Una expresión alemana que a él le costaba explicar.\n9. Intercambiar una frase y una historia.\n10. Porque alguna expresión o explicación nueva aparecía durante el intercambio y podía esperar a la próxima caminata.",
    "marking": "2 puntos por respuesta. Total: 20 puntos.\n\nLas respuestas pueden expresarse con palabras diferentes, siempre que demuestren comprensión correcta.\n\n---"
  },
  "writing": {
    "instructions": "Duración: 15 minutos. Escribe las dos actividades.",
    "tasks": [
      {
        "title": "Actividad A. Una experiencia que recuerdas",
        "prompt": "(10 minutos)\n\nEscribe un texto de entre 90 y 120 palabras sobre una experiencia que recuerdes especialmente.\n\nPuede tratarse de un viaje, una celebración, una experiencia académica o un acontecimiento personal.\n\nIncluye:\n\n- Cuándo y dónde sucedió.\n- Qué ocurrió y con quién estabas.\n- Qué sucedió antes y después.\n- Qué fue lo más interesante o inesperado.\n- Cómo te sentiste y por qué recuerdas esa experiencia."
      },
      {
        "title": "Actividad B. Una invitación y una propuesta",
        "prompt": "(5 minutos)\n\nImagina que una amiga quiere visitarte durante un fin de semana. Escríbele un mensaje de entre 40 y 60 palabras.\n\nDebes proponerle un plan, explicar qué podrían hacer y justificar por qué crees que le gustaría."
      }
    ],
    "rubric": "Criterio · Puntos\nCumplimiento de las tareas · 0-4\nOrganización y coherencia · 0-4\nGramática y estructuras · 0-4\nVocabulario y precisión · 0-4\nClaridad y cohesión · 0-4\nTotal · 20\n\nDescriptores de puntuación por criterio:\n\n- 4: desempeño consistente, adecuado y suficientemente independiente.\n- 3: desempeño funcional, con algunos errores.\n- 2: desempeño parcial, con limitaciones frecuentes.\n- 1: producción muy limitada y difícil de seguir.\n- 0: no hay evidencia suficiente del criterio.\n\nQué debes observar especialmente:\n\n- Uso del pretérito y del imperfecto cuando el contexto lo requiere.\n- Capacidad de conectar acontecimientos.\n- Uso de conectores temporales y causales.\n- Concordancia de género y número.\n- Construcción de oraciones.\n- Capacidad de expresar opiniones y justificar propuestas.\n- Transferencias del alemán o del inglés que afecten la comprensión.\n\nNo penalices dos veces el mismo error. Por ejemplo, un error gramatical que también afecta ligeramente la cohesión debe valorarse principalmente en el criterio que mejor lo representa.\n\n---"
  },
  "speaking": {
    "instructions": "Duración: 17 minutos. Participa en la conversación con el profesor.",
    "tasks": [
      {
        "title": "Actividad A. Conversación personal",
        "prompt": "Responde a las preguntas del profesor y desarrolla tus respuestas tanto como puedas.\n\n1. ¿Cómo describirías tu vida actualmente?\n2. ¿Qué actividades forman parte de tu rutina semanal?\n3. ¿Qué te gusta hacer cuando tienes tiempo libre?\n4. ¿Qué ha cambiado en tu vida durante los últimos años?\n5. ¿Qué lugar te gustaría conocer y por qué?"
      },
      {
        "title": "Actividad B. Una experiencia memorable",
        "prompt": "Habla sobre una experiencia que recuerdes especialmente.\n\nPuede ser un viaje, una celebración, una experiencia académica o una situación personal.\n\nIntenta explicar:\n\n- Qué ocurrió.\n- Cuándo sucedió.\n- Con quién estabas.\n- Qué pasó después.\n- Cómo terminó la experiencia.\n- Qué aprendiste o cómo te hizo sentir."
      },
      {
        "title": "Actividad C. Dar una opinión",
        "prompt": "Imagina que una amiga quiere mudarse a otro país, pero tiene miedo de dejar a su familia y sus amigos.\n\n¿Qué le recomendarías?\n\nExplica las ventajas y desventajas de vivir en otro país y justifica tu opinión."
      }
    ],
    "rubric": "Preguntas de seguimiento\n\nUtiliza estas preguntas únicamente cuando necesites obtener más evidencia:\n\n- ¿Por qué piensas eso?\n- ¿Podrías darme un ejemplo?\n- ¿Qué habría pasado si las cosas fueran diferentes?\n- ¿Cómo te sentiste en ese momento?\n- ¿Qué harías tú en esa situación?\n- ¿Ha cambiado tu opinión con el tiempo?\n\nNo conviertas la actividad en una entrevista rígida. Permite que la conversación tenga cierta naturalidad.\n\nRúbrica de Speaking\n\nCriterio · Puntos\nFluidez · 0-4\nInteracción y espontaneidad · 0-4\nGramática · 0-4\nVocabulario · 0-4\nOrganización del discurso · 0-4\nTotal · 20\n\nDescriptores:\n\n- 4: se expresa con autonomía, desarrolla ideas y mantiene la interacción.\n- 3: comunica ideas con claridad general, aunque presenta pausas y errores.\n- 2: consigue comunicarse, pero necesita apoyo frecuente.\n- 1: produce respuestas muy breves y tiene dificultades para mantener la conversación.\n- 0: no hay evidencia suficiente para evaluar el criterio.\n\nRegistro de evidencias:\n\nEl profesor debe anotar ejemplos reales de las respuestas de Annika, especialmente:\n\n- Una oración bien construida.\n- Un error recurrente.\n- Una dificultad para encontrar vocabulario.\n- Una respuesta que requirió ayuda.\n- Una muestra de comunicación espontánea.\n\nEsto nos permitirá distinguir entre una dificultad puntual y un patrón que realmente requiere intervención.\n\n---"
  },
  "pronunciation": "Observación transversal\n\nNo se asignará una puntuación independiente. La observación se realizará durante Speaking y, cuando sea pertinente, mediante lectura en voz alta de una pequeña muestra del texto.\n\nCriterios de observación:\n\nDimensión · Qué observar\nInteligibilidad · Si se comprende el mensaje sin esfuerzo excesivo.\nArticulación · Claridad de los sonidos y secuencias de palabras.\nAcentuación · Énfasis correcto en palabras y sílabas.\nRitmo · Fluidez y agrupación natural de palabras.\nEntonación · Diferenciación entre preguntas, afirmaciones y emociones.\n\nAtención especial a posibles transferencias del alemán:\n\nNo debemos asumir que Annika comete determinados errores por ser alemana. Debemos observarlos y documentarlos antes de intervenir.\n\nEntre los aspectos que merece la pena revisar están:\n\n- Realización de las vocales españolas.\n- Distinción entre /ɾ/ y /r/.\n- Producción de /x/ y /ʝ/.\n- Grupos consonánticos.\n- Acentuación de palabras.\n- Ritmo y unión de palabras en el habla continua.\n\nLa prioridad es que se haga entender con naturalidad, no eliminar su identidad fonética.\n\n---",
  "assessment": "Registro y evaluación\n\nCada competencia se calificará independientemente sobre 20 puntos.\n\nCompetencia · Máximo · Consolidación\nListening · 20 · 15\nSpeaking · 20 · 15\nReading · 20 · 15\nWriting · 20 · 15\nTotal · 80 · 60\n\nLa nota global se calculará así:\n\n[\ntext{Resultado global} =\nfrac{L+S+R+W}{80}times100\n]\n\nLa consolidación de una competencia se establece a partir de 15/20, equivalente al 75%.\n\nEjemplo de interpretación:\n\nCompetencia · Resultado · Estado\nListening · 17/20 · Consolidada\nSpeaking · 15/20 · Consolidada\nReading · 18/20 · Consolidada\nWriting · 11/20 · Prioridad\nGlobal · 76.25% · No basta para declarar dominio equilibrado\n\nEl sistema debe conservar la alerta de Writing aunque el resultado global supere el 75%.\n\nImportante: el umbral es una referencia pedagógica de consolidación, no una certificación oficial de nivel MCER.\n\n---",
  "guide": "Guía del profesor\n\nEsta sección debe permanecer completamente oculta en la vista Alumna.\n\n### Preparación antes de la sesión\n\n- Tener preparados los dos guiones de Listening.\n- Comprobar la conexión y el audio.\n- Tener disponibles los textos de Reading.\n- Preparar un documento o espacio para registrar Speaking.\n- Comprobar que Writing guarda los borradores.\n- Evitar mostrar las claves de respuestas durante la evaluación.\n\n### Distribución de los 60 minutos\n\nActividad · Tiempo\nIntroducción y explicación · 3 min\nListening · 12 min\nReading · 10 min\nWriting · 15 min\nSpeaking · 17 min\nCierre · 3 min\n\n### Instrucciones de aplicación\n\nListening\n\n- Reproducir o leer cada guion dos veces.\n- No mostrar las transcripciones.\n- No explicar vocabulario durante la actividad.\n- Registrar si necesita ambas reproducciones para comprender.\n\nReading\n\n- Permitir que consulte los textos.\n- No traducir palabras.\n- Registrar si identifica información explícita e implícita.\n\nWriting\n\n- Respetar el tiempo establecido.\n- No corregir mientras escribe.\n- No permitir traductores automáticos.\n- Conservar los textos originales para futuras comparaciones.\n\nSpeaking\n\n- Mantener una conversación natural.\n- Evitar completar sus frases.\n- No corregir errores durante la producción.\n- Registrar ejemplos concretos.\n- Distinguir entre pausas para pensar y dificultades para construir una oración.\n\n### Perfil individual de aprendizaje\n\nAl finalizar, completa los siguientes registros:\n\nDimensión · Registro\nListening · Fortalezas y dificultades\nSpeaking · Fortalezas y dificultades\nReading · Fortalezas y dificultades\nWriting · Fortalezas y dificultades\nPronunciation · Observaciones transversales\nGrammar · Estructuras conocidas y dificultades\nVocabulary · Vocabulario activo y pasivo\n\nPara cada estructura gramatical importante, identifica tres niveles:\n\n1. No la conoce.\n2. La reconoce, pero no consigue utilizarla espontáneamente.\n3. La utiliza de forma independiente.\n\nEsta distinción será fundamental al diseñar sus ejercicios.\n\n---"
};
