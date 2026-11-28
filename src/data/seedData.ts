import type {
  AppNotification,
  AwardCategory,
  BookReview,
  ChapterReactionKey,
  ChapterReactionsMap,
  FanClubPost,
  FounderAuthor,
  FounderCode,
  LibraryEntry,
  LiveMessage,
  LiveRoom,
  ModerationReport,
  Novel,
  NovelCategory,
  PlatformConfig,
  ReadingList,
  ReadingStreakState,
  SceneDividerStyle,
  ScheduledRelease,
  UserAccount,
  WritingProject,
} from '../types';
import orgulloChapters from './orgulloChapters.json';
import carmillaChapters from './carmillaChapters.json';
import draculaChapters from './draculaChapters.json';
import cumbresChapters from './cumbresChapters.json';
import frankensteinChapters from './frankensteinChapters.json';
import principitoChapters from './principitoChapters.json';

export function generateReferralCode(name: string, seedSuffix?: string): string {
  const clean = name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z]/g, '')
    .toUpperCase()
    .slice(0, 6);
  const tag = clean || 'NOCTA';
  if (seedSuffix) return `NOCTA-${tag}${seedSuffix}`;
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = (hash * 31 + name.charCodeAt(i)) % 90;
  }
  const num = String(10 + Math.abs(hash)).slice(0, 2);
  return `NOCTA-${tag}${num}`;
}

export const FOUNDER_AUTHORS: FounderAuthor[] = [];

export function countChapterWords(paragraphs: string[]): number {
  return paragraphs
    .filter((p) => p.trim() !== '***' && p.trim() !== '---')
    .join(' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean).length;
}



export const INITIAL_NOVELS: Novel[] = [
  {
    id: 'novel_cenizas',
    title: 'Cenizas de Terciopelo',
    authorId: 'usr_creator_evelin',
    authorName: 'Evelin Cazanda',
    authorIsFounder: true,
    category: 'Dark Romance',
    isAdult: true,
    tropes: ['Enemies to Lovers', 'Slow Burn', 'Tensión gótica'],
    triggerWarnings: ['Chantaje emocional', 'Duelo familiar'],
    sceneDivider: 'luna',
    synopsis:
      'Tras heredar la galería de antigüedades de su familia en Madrid, Camila Delgado descubre una deuda de sangre que la ata a Dante Álvarez, el heredero más temido del círculo privado de coleccionistas. Entre salones de mármol negro y cartas cifradas, nadie revela sus verdaderas cartas hasta el último baile.',
    coverUrl: '/src/assets/images/cover_cenizas_terciopelo_1795758691683.jpg',
    seriesName: 'Obra de muestra editorial',
    rating: 0,
    readsCount: 0,
    publishedAt: '2026-11-26',
    chapters: [
      {
        id: 'cenizas_cap_1',
        number: 1,
        title: 'Capítulo 1: El inventario de la madrugada',
        publishedAt: '2026-11-26',
        wordCount: 342,
        reads: 0,
        soundtrack: 'Max Richter — On the Nature of Daylight (Lluvia nocturna)',
        paragraphs: [
          'La lluvia golpeaba los vitrales de la galería Delgado con la cadencia de un reloj que llevaba diez años detenido. Camila pasó los dedos por el lomo de terciopelo borgoña del libro de cuentas que su padre había escondido detrás del retrato de su madre, sintiendo el polvo fino adherirse a su piel como una advertencia tardía.',
          'Cada página contenía fechas escritas con tinta ferrogálica y una única firma repetida en el margen inferior: D. Álvarez. No era un acreedor común; era el hombre cuyos apellidos aparecían en voz baja en cada subasta cerrada de Europa.',
          '***',
          'Cuando la campana de bronce de la entrada sonó a la una y cuarto de la madrugada, Camila no necesitó encender la lámpara de araña para saber quién había cruzado el umbral. El aroma a cedro húmedo, tabaco oscuro y lluvia fría lo precedía como una sentencia.',
          '«Llegas tres días tarde para saldar el último pagaré, Camila», murmuró Dante desde la penumbra del vestíbulo, sin quitarse los guantes de cuero negro. «Y sin embargo, elegiste encender las velas en lugar de huir. Eso dice mucho más de ti que los papeles de tu padre».',
        ],
        comments: [],
      },
    ],
    characters: [
      {
        id: 'char_dante',
        novelId: 'novel_cenizas',
        name: 'Dante Álvarez',
        role: 'Protagonista · Coleccionista',
        age: 29,
        height: '1,87 m',
        personality: 'Calculador, protector obsesivo, elegante y silencioso. Oculta una lealtad feroz tras su frialdad diplomática.',
        portraitUrl: '/src/assets/images/char_dante_alvarez_1795758693217.jpg',
        attributes: {
          gender: 'Hombre',
          build: 'Atlética y estilizada',
          ageGroup: '28-32 años',
          skinTone: 'Trigueño pálido',
          faceShape: 'Mandíbula marcada y angulosa',
          expression: 'Seria, intensa y contenida',
          hairStyle: 'Despeinado elegante',
          hairLength: 'Corto con volumen',
          hairColor: 'Negro espresso',
          eyeShape: 'Rasgados profundos',
          eyeColor: 'Gris tormenta',
          specialTraits: ['Ojeras sutiles', 'Anillo de sello dorado'],
          wardrobe: 'Abrigo negro de lana sobre camisa de seda oscura',
          atmosphere: 'Dark romance con luz dorada de velas',
        },
        secrets: [
          {
            id: 'sec_dante_1',
            unlockChapter: 1,
            title: 'Deuda heredada',
            description: 'Compró las deudas de la familia Delgado en secreto para evitar que cayeran en manos de un sindicato rival.',
          },
        ],
        position: { x: 240, y: 120 },
      },
      {
        id: 'char_camila',
        novelId: 'novel_cenizas',
        name: 'Camila Delgado',
        role: 'Protagonista · Restauradora',
        age: 25,
        height: '1,68 m',
        personality: 'Observadora, audaz, brillante descifrando manuscritos antiguos y reacia a ceder el control.',
        portraitUrl: '/src/assets/images/char_camila_delgado_1795758693849.jpg',
        attributes: {
          gender: 'Mujer',
          build: 'Esbelta',
          ageGroup: '24-27 años',
          skinTone: 'Clara cálida con pecas suaves',
          faceShape: 'Ovalada delicada',
          expression: 'Mirada desafiante y cálida',
          hairStyle: 'Ondas sueltas naturales',
          hairLength: 'Largo sobre los hombros',
          hairColor: 'Castaño oscuro',
          eyeShape: 'Almendrados expresivos',
          eyeColor: 'Ámbar dorado',
          specialTraits: ['Pecas sutiles', 'Pendientes de oro antiguo'],
          wardrobe: 'Vestido de terciopelo borgoña de corte clásico',
          atmosphere: 'Salón iluminado por candelabros',
        },
        secrets: [],
        position: { x: 560, y: 120 },
      },
    ],
    relations: [
      { id: 'rel_c_1', fromId: 'char_dante', toId: 'char_camila', type: 'Pareja', label: 'Pacto y tensión romántica' },
    ],
    glossary: [
      {
        id: 'gl_cen_1',
        term: 'tinta ferrogálica',
        category: 'Término histórico',
        definition: 'Tinta ácida utilizada en contratos antiguos de casas privadas; oscurece con los siglos hasta volverse casi indeleble.',
      },
    ],
  },
  {
    id: 'novel_orgullo_prejuicio',
    title: '«Orgullo y Prejuicio» — Jane Austen',
    authorId: 'usr_public_domain_jane',
    authorName: 'Jane Austen',
    authorIsFounder: false,
    category: 'Romance',
    isAdult: false,
    isPublicDomain: true,
    publisherLabel: 'Publicado oficialmente por Noctabooks (Sin Copyright)',
    tropes: ['Enemies to Lovers', 'Tensión Romántica', 'Época'],
    triggerWarnings: [],
    sceneDivider: 'rosa',
    synopsis:
      'Una de las obras maestras más grandes de la literatura universal. La historia de Elizabeth Bennet y el orgulloso señor Darcy explora el amor, los prejuicios y la superación de las apariencias en la Inglaterra del siglo XIX, publicada oficialmente como obra de dominio público sin copyright por Noctabooks.',
    coverUrl: '/src/assets/images/cover_orgullo_prejuicio_1795857429758.jpg',
    seriesName: 'Clásicos de Dominio Público · Noctabooks',
    rating: 4.9,
    readsCount: 15420,
    publishedAt: '2026-11-26',
    chapters: orgulloChapters as any,
    characters: [
      {
        id: 'char_elizabeth',
        novelId: 'novel_orgullo_prejuicio',
        name: 'Elizabeth Bennet',
        role: 'Protagonista · Ingeniosa e independiente',
        age: 20,
        height: '1,65 m',
        personality: 'Aguda, inteligente, con un sentido del humor vivaz y firme determinación.',
        portraitUrl: '/src/assets/images/cover_orgullo_prejuicio_1795857429758.jpg',
        attributes: {
          gender: 'Mujer',
          build: 'Delicada',
          ageGroup: '20 años',
          skinTone: 'Clara',
          faceShape: 'Ovalada',
          expression: 'Desafiante y expresiva',
          hairStyle: 'Recogido de época',
          hairLength: 'Medio',
          hairColor: 'Castaño',
          eyeShape: 'Oscuros y penetrantes',
          eyeColor: 'Castaño oscuro',
          specialTraits: ['Ojos llenos de inteligencia'],
          wardrobe: 'Vestido imperio de época',
          atmosphere: 'Salón victoriano',
        },
        secrets: [],
        position: { x: 200, y: 150 },
      },
      {
        id: 'char_darcy',
        novelId: 'novel_orgullo_prejuicio',
        name: 'Fitzwilliam Darcy',
        role: 'Protagonista · Caballero de Pemberley',
        age: 28,
        height: '1,85 m',
        personality: 'Orgulloso, reservado, noble y profundamente leal.',
        portraitUrl: '/src/assets/images/cover_orgullo_prejuicio_1795857429758.jpg',
        attributes: {
          gender: 'Hombre',
          build: 'Robusta y distinguida',
          ageGroup: '28 años',
          skinTone: 'Claro',
          faceShape: 'Anguloso',
          expression: 'Serio y digno',
          hairStyle: 'Corto clásico',
          hairLength: 'Corto',
          hairColor: 'Castaño oscuro',
          eyeShape: 'Profundos',
          eyeColor: 'Azul oscuro',
          specialTraits: ['Mirada altiva inicial'],
          wardrobe: 'Casaca elegante de época',
          atmosphere: 'Finca de Pemberley',
        },
        secrets: [],
        position: { x: 600, y: 150 },
      },
    ],
    relations: [
      { id: 'rel_op_1', fromId: 'char_darcy', toId: 'char_elizabeth', type: 'Pareja', label: 'De la enemistad al amor verdadero' }
    ],
    glossary: [],
  },
  {
    id: 'novel_carmilla_pdf',
    title: '«Carmilla» — Sheridan Le Fanu',
    authorId: 'usr_public_domain_sheridan',
    authorName: 'Sheridan Le Fanu',
    authorIsFounder: false,
    category: 'Dark Romance',
    secondaryCategories: ['Paranormal'],
    isAdult: false,
    isPublicDomain: true,
    publisherLabel: 'Publicado oficialmente por Noctabooks (Sin Copyright)',
    tropes: ['Vampiros', 'Seducción Oscura', 'Romance Prohibido', 'Gótico', 'Misterio'],
    triggerWarnings: ['Temas oscuros y góticos', 'Tensión sobrenatural'],
    sceneDivider: 'daga',
    synopsis:
      'En un solitario y brumoso castillo en Estiria, la apacible vida de Laura cambia para siempre tras la llegada de Carmilla, una misteriosa joven rescatada de un accidente de carroza. Entre miradas lánguidas, susurros nocturnos y una seducción oscura que desafía los límites del deseo y la muerte, Laura cae bajo el hechizo de una criatura ancestral que acecha sus sueños. Escrita por Sheridan Le Fanu 26 años antes de Drácula, esta obra cumbre del gótico explora el terror, la obsesión y el amor prohibido. Publicada oficialmente por Noctabooks como obra de Dominio Público sin copyright.',
    coverUrl: '/src/assets/images/cover_carmilla_pdf_1795857833034.jpg',
    seriesName: 'Clásicos de Dominio Público · Noctabooks',
    rating: 4.95,
    readsCount: 18900,
    publishedAt: '2026-11-26',
    chapters: carmillaChapters as any,
    characters: [
      {
        id: 'char_laura',
        novelId: 'novel_carmilla_pdf',
        name: 'Laura',
        role: 'Protagonista · Narradora en el castillo',
        age: 19,
        height: '1,66 m',
        personality: 'Inocente, curiosa, profundamente afectuosa y presa de una fascinación turbadora.',
        portraitUrl: '/src/assets/images/cover_carmilla_pdf_1795857833034.jpg',
        attributes: {
          gender: 'Mujer',
          build: 'Esbelta',
          ageGroup: '19 años',
          skinTone: 'Pálida',
          faceShape: 'Ovalada',
          expression: 'Melancólica y cautivada',
          hairStyle: 'Bucles dorados',
          hairLength: 'Largo',
          hairColor: 'Rubio claro',
          eyeShape: 'Grandes y expresivos',
          eyeColor: 'Azul',
          specialTraits: ['Sensibilidad aguda'],
          wardrobe: 'Vestido victoriano de época',
          atmosphere: 'Castillo aislado en Estiria',
        },
        secrets: [],
        position: { x: 200, y: 150 },
      },
      {
        id: 'char_carmilla',
        novelId: 'novel_carmilla_pdf',
        name: 'Carmilla / Mircalla',
        role: 'La Misteriosa Huésped / Condesa de Karnstein',
        age: 20,
        height: '1,72 m',
        personality: 'Lánguida, seductora, enigmática, celosa y con una naturaleza oscura insaciable.',
        portraitUrl: '/src/assets/images/cover_carmilla_pdf_1795857833034.jpg',
        attributes: {
          gender: 'Mujer',
          build: 'Alta y elegante',
          ageGroup: 'Inmortal',
          skinTone: 'Blanca marfil',
          faceShape: 'Facciones delicadas',
          expression: 'Hipnótica y penetrante',
          hairStyle: 'Cabello denso y oscuro con toques dorados',
          hairLength: 'Muy largo',
          hairColor: 'Castaño oscuro azabache',
          eyeShape: 'Rasgados oscuros',
          eyeColor: 'Negros luminosos',
          specialTraits: ['Colmillos afilados', 'Lunar en el cuello'],
          wardrobe: 'Bata de seda bordada y vestidos oscuros',
          atmosphere: 'Noches de luna llena',
        },
        secrets: [],
        position: { x: 600, y: 150 },
      },
    ],
    relations: [
      { id: 'rel_car_1', fromId: 'char_carmilla', toId: 'char_laura', type: 'Pareja', label: 'Seducción oscura y obsesión vampírica' }
    ],
    glossary: [],
  },
  {
    id: 'novel_dracula_pdf',
    title: '«Drácula» — Bram Stoker',
    authorId: 'usr_public_domain_bram',
    authorName: 'Bram Stoker',
    authorIsFounder: false,
    category: 'Paranormal',
    secondaryCategories: ['Terror'],
    isAdult: false,
    isPublicDomain: true,
    publisherLabel: 'Publicado oficialmente por Noctabooks (Sin Copyright)',
    tropes: ['Vampiros', 'Peligro', 'Suspenso Gótico', 'Seducción Oscura'],
    triggerWarnings: ['Temas oscuros y góticos', 'Terror sobrenatural'],
    sceneDivider: 'daga',
    synopsis:
      'El viaje de Jonathan Harker a los Cárpatos y al ominoso castillo del Conde Drácula marca el inicio de una de las pesadillas góticas más influyentes de la historia. A través de diarios, cartas y crónicas epistolares, la obra narra la amenaza implacable del vampiro milenario en busca de su reinado de seducción oscura en Londres. Publicada oficialmente por Noctabooks como obra de Dominio Público sin copyright con sus 230 capítulos completos.',
    coverUrl: '/src/assets/images/cover_dracula_pdf_1795858168239.jpg',
    seriesName: 'Clásicos de Dominio Público · Noctabooks',
    rating: 4.98,
    readsCount: 24500,
    publishedAt: '2026-11-26',
    chapters: draculaChapters as any,
    characters: [
      {
        id: 'char_harker',
        novelId: 'novel_dracula_pdf',
        name: 'Jonathan Harker',
        role: 'Abogado · Prisionero en Transilvania',
        age: 26,
        height: '1,80 m',
        personality: 'Metódico, valiente, observador y atormentado por los horrores del castillo.',
        portraitUrl: '/src/assets/images/cover_dracula_pdf_1795858168239.jpg',
        attributes: {
          gender: 'Hombre',
          build: 'Atlética',
          ageGroup: '26 años',
          skinTone: 'Claro',
          faceShape: 'Firme',
          expression: 'Aterrorizado y resuelto',
          hairStyle: 'Corto formal',
          hairLength: 'Corto',
          hairColor: 'Castaño',
          eyeShape: 'Penetrantes',
          eyeColor: 'Marrón',
          specialTraits: ['Herida en el cuello'],
          wardrobe: 'Traje de viajero victoriano',
          atmosphere: 'Castillo en Transilvania',
        },
        secrets: [],
        position: { x: 200, y: 150 },
      },
      {
        id: 'char_dracula',
        novelId: 'novel_dracula_pdf',
        name: 'Conde Drácula',
        role: 'El Conde / Señor de los Vampiros',
        age: 500,
        height: '1,90 m',
        personality: 'Ancestral, implacable, aristocrático, seductor y de una inteligencia siniestra.',
        portraitUrl: '/src/assets/images/cover_dracula_pdf_1795858168239.jpg',
        attributes: {
          gender: 'Hombre',
          build: 'Imponente',
          ageGroup: 'Inmortal',
          skinTone: 'Pálido céreo',
          faceShape: 'Aquilino marcado',
          expression: 'Hipnótica y calculadora',
          hairStyle: 'Poco cabello blanco en las sienes',
          hairLength: 'Corto',
          hairColor: 'Blanco grisáceo',
          eyeShape: 'Rojizos ardientes',
          eyeColor: 'Rojo sangre',
          specialTraits: ['Colmillos afilados', 'Fuerza sobrehumana'],
          wardrobe: 'Capa negra y atuendo aristocrático antiguo',
          atmosphere: 'Noches de niebla y lobos',
        },
        secrets: [],
        position: { x: 600, y: 150 },
      },
    ],
    relations: [
      { id: 'rel_drac_1', fromId: 'char_dracula', toId: 'char_harker', type: 'Rivales', label: 'Obsesión y terror ancestral' }
    ],

    glossary: [],
  },
  {
    id: 'novel_cumbres_pdf',
    title: '«Cumbres Borrascosas» — Emily Brontë',
    authorId: 'usr_public_domain_emily',
    authorName: 'Emily Brontë',
    authorIsFounder: false,
    category: 'Dark Romance',
    secondaryCategories: ['Romance'],
    isAdult: false,
    isPublicDomain: true,
    publisherLabel: 'Publicado oficialmente por Noctabooks (Sin Copyright)',
    tropes: ['Obsesión', 'Venganza', 'Clásico Oscuro', 'Amor Destructivo', 'Gótico'],
    triggerWarnings: ['Temas oscuros y góticos', 'Pasión obsesiva'],
    sceneDivider: 'luna',
    synopsis:
      'La tumultuosa y destructiva historia de amor y venganza entre Heathcliff y Catherine Earnshaw en los sombríos y ventosos páramos de Yorkshire. Una obra maestra absoluta de la literatura gótica y el dark romance clásico, publicada oficialmente por Noctabooks como obra de Dominio Público sin copyright.',
    coverUrl: '/src/assets/images/cover_cumbres_borrascosas_1795855936117.jpg',
    seriesName: 'Clásicos de Dominio Público · Noctabooks',
    rating: 4.97,
    readsCount: 22000,
    publishedAt: '2026-11-26',
    chapters: cumbresChapters as any,
    characters: [
      {
        id: 'char_heathcliff',
        novelId: 'novel_cumbres_pdf',
        name: 'Heathcliff',
        role: 'Protagonista · El Señor de Cumbres Borrascosas',
        age: 30,
        height: '1,86 m',
        personality: 'Obseviso, vengativo, implacable, profundamente apasionado y atormentado.',
        portraitUrl: '/src/assets/images/cover_cumbres_borrascosas_1795855936117.jpg',
        attributes: {
          gender: 'Hombre',
          build: 'Atlética y sombría',
          ageGroup: '30 años',
          skinTone: 'Moreno pálido',
          faceShape: 'Anguloso y duro',
          expression: 'Intensa y tormentosa',
          hairStyle: 'Oscuro al viento',
          hairLength: 'Medio',
          hairColor: 'Negro',
          eyeShape: 'Penetrantes',
          eyeColor: 'Negro oscuro',
          specialTraits: ['Mirada fría y ardiente'],
          wardrobe: 'Abrigo oscuro de época',
          atmosphere: 'Páramos oscuros bajo la tormenta',
        },
        secrets: [],
        position: { x: 200, y: 150 },
      },
      {
        id: 'char_catherine',
        novelId: 'novel_cumbres_pdf',
        name: 'Catherine Earnshaw',
        role: 'Protagonista · Dama de los Páramos',
        age: 24,
        height: '1,70 m',
        personality: 'Indomable, caprichosa, salvaje y dividida entre el amor y el orgullo.',
        portraitUrl: '/src/assets/images/cover_cumbres_borrascosas_1795855936117.jpg',
        attributes: {
          gender: 'Mujer',
          build: 'Esbelta',
          ageGroup: '24 años',
          skinTone: 'Clara',
          faceShape: 'Ovalada',
          expression: 'Altiva y apasionada',
          hairStyle: 'Ondas sueltas',
          hairLength: 'Largo',
          hairColor: 'Castaño oscuro',
          eyeShape: 'Expresivos',
          eyeColor: 'Ámbar oscuro',
          specialTraits: ['Espíritu salvaje'],
          wardrobe: 'Vestido victoriano de época',
          atmosphere: 'Cumbres Borrascosas',
        },
        secrets: [],
        position: { x: 600, y: 150 },
      },
    ],
    relations: [
      { id: 'rel_cum_1', fromId: 'char_heathcliff', toId: 'char_catherine', type: 'Pareja', label: 'Amor destructivo y almas gemelas' }
    ],
    glossary: [],
  },
  {
    id: 'novel_frankenstein_pdf',
    title: '«Frankenstein» — Mary Shelley',
    authorId: 'usr_public_domain_mary',
    authorName: 'Mary Shelley',
    authorIsFounder: false,
    category: 'Terror',
    secondaryCategories: ['Fantasía'],
    isAdult: false,
    isPublicDomain: true,
    publisherLabel: 'Publicado oficialmente por Noctabooks (Sin Copyright)',
    tropes: ['Horror Gótico', 'Tragedia', 'Ciencia Oscura', 'Monstruos'],
    triggerWarnings: ['Temas oscuros y trágicos', 'Horror gótico'],
    sceneDivider: 'daga',
    synopsis:
      'La trágica y fascinante historia del joven científico Víctor Frankenstein, cuya ambición prohibida por desafiar los límites de la vida da nacimiento a una criatura atormentada en busca de afecto y venganza. El pilar fundamental del horror gótico y la ciencia ficción moderna, publicado oficialmente por Noctabooks como obra de Dominio Público sin copyright.',
    coverUrl: '/src/assets/images/cover_frankenstein_1795855939112.jpg',
    seriesName: 'Clásicos de Dominio Público · Noctabooks',
    rating: 4.96,
    readsCount: 21000,
    publishedAt: '2026-11-26',
    chapters: frankensteinChapters as any,
    characters: [
      {
        id: 'char_victor',
        novelId: 'novel_frankenstein_pdf',
        name: 'Víctor Frankenstein',
        role: 'Científico · Creador',
        age: 25,
        height: '1,82 m',
        personality: 'Brillante, ambicioso, atormentado por la culpa y obsesionado con los secretos de la vida.',
        portraitUrl: '/src/assets/images/cover_frankenstein_1795855939112.jpg',
        attributes: {
          gender: 'Hombre',
          build: 'Estilizada',
          ageGroup: '25 años',
          skinTone: 'Pálido por el estudio',
          faceShape: 'Fino',
          expression: 'Ansioso y demacrado',
          hairStyle: 'Desordenado',
          hairLength: 'Medio',
          hairColor: 'Castaño oscuro',
          eyeShape: 'Hundidos',
          eyeColor: 'Azul grisáceo',
          specialTraits: ['Ojeras profundas'],
          wardrobe: 'Atuendo académico de laboratorio',
          atmosphere: 'Laboratorio nocturno',
        },
        secrets: [],
        position: { x: 200, y: 150 },
      },
      {
        id: 'char_creature',
        novelId: 'novel_frankenstein_pdf',
        name: 'La Criatura',
        role: 'El Monstruo / Obra Maestra',
        age: 2,
        height: '2,45 m',
        personality: 'Elocuente, sensible al rechazo, vengativo debido a la crueldad humana y desesperado por compañía.',
        portraitUrl: '/src/assets/images/cover_frankenstein_1795855939112.jpg',
        attributes: {
          gender: 'Hombre',
          build: 'Gigantesca e imponente',
          ageGroup: 'Recién creado',
          skinTone: 'Amarillenta translúcida',
          faceShape: 'Deforme y trágica',
          expression: 'Melancólica y aterradora',
          hairStyle: 'Largo y oscuro',
          hairLength: 'Largo',
          hairColor: 'Negro',
          eyeShape: 'Aquosos y amarillentos',
          eyeColor: 'Amarillo acuoso',
          specialTraits: ['Estatura colosal', 'Cicatrices de sutura'],
          wardrobe: 'Harapos oscuros',
          atmosphere: 'Glaciares y tormentas',
        },
        secrets: [],
        position: { x: 600, y: 150 },
      },
    ],
    relations: [
      { id: 'rel_frank_1', fromId: 'char_victor', toId: 'char_creature', type: 'Rivales', label: 'Creador y criatura en conflicto mortal' }
    ],
    glossary: [],
  },
  {
    id: 'novel_principito_pdf',
    title: '«El Principito» — Antoine de Saint-Exupéry',
    authorId: 'usr_public_domain_antoine',
    authorName: 'Antoine de Saint-Exupéry',
    authorIsFounder: false,
    category: 'Fantasía',
    secondaryCategories: ['Poesía'],
    isAdult: false,
    isPublicDomain: true,
    publisherLabel: 'Publicado oficialmente por Noctabooks (Dominio Público en Argentina · Sin Copyright)',
    tropes: ['Clásico', 'Fantasía Poética', 'Filosofía', 'Viaje Entre Planetas'],
    triggerWarnings: [],
    sceneDivider: 'estrellas',
    synopsis:
      'Varado en la inmensidad solitaria del desierto del Sahara tras una avería en su aeroplano, un piloto solitario es sorprendido por la voz cristalina de un niño extraordinario: el pequeño príncipe del asteroide B-612. A través de sus visitas a mundos extraños, el recuerdo de su amada rosa orgullosa y las enseñanzas del sabio zorro («lo esencial es invisible a los ojos»), esta obra inmortal cobra vida en Noctabooks con sus 93 capítulos completos correlativos, publicada oficialmente como joya de Dominio Público en Argentina.',
    coverUrl: '/src/assets/images/cover_principito_1795858988353.jpg',
    seriesName: 'Clásicos de Dominio Público · Noctabooks',
    rating: 4.98,
    readsCount: 28400,
    publishedAt: '2026-11-28',
    chapters: principitoChapters as any,
    characters: [
      {
        id: 'char_principito',
        novelId: 'novel_principito_pdf',
        name: 'El Principito',
        role: 'Protagonista · Viajero de las Estrellas',
        age: 9,
        height: '1,20 m',
        personality: 'Puro, curioso, fiel a su rosa y dueño de una risa que brilla como cascabeles de oro.',
        portraitUrl: '/src/assets/images/cover_principito_1795858988353.jpg',
        attributes: {
          gender: 'Hombre',
          build: 'Pequeña y etérea',
          ageGroup: '9 años',
          skinTone: 'Claro luminoso',
          faceShape: 'Oval infantil',
          expression: 'Soñadora y melancólica',
          hairStyle: 'Rizado dorado',
          hairLength: 'Corto ondulado',
          hairColor: 'Rubio oro',
          eyeShape: 'Grandes y limpios',
          eyeColor: 'Azul cielo profundo',
          specialTraits: ['Bufanda dorada al viento', 'Mirada que ve lo invisible'],
          wardrobe: 'Traje de príncipe con capa y bufanda dorada',
          atmosphere: 'Asteroide B-612 y dunas del Sahara',
        },
        secrets: [],
        position: { x: 200, y: 150 },
      },
      {
        id: 'char_aviador',
        novelId: 'novel_principito_pdf',
        name: 'El Aviador',
        role: 'Narrador · Piloto Varado en el Sahara',
        age: 35,
        height: '1,80 m',
        personality: 'Solitario, reflexivo, redescubre con el principito el valor de la infancia frente a la soledad del desierto.',
        portraitUrl: '/src/assets/images/cover_principito_1795858988353.jpg',
        attributes: {
          gender: 'Hombre',
          build: 'Robusta de piloto',
          ageGroup: '35 años',
          skinTone: 'Bronceado por el desierto',
          faceShape: 'Anguloso y maduro',
          expression: 'Preocupada y conmovida',
          hairStyle: 'Corto y desordenado por el viento',
          hairLength: 'Corto',
          hairColor: 'Castaño oscuro',
          eyeShape: 'Atentos',
          eyeColor: 'Marrón cálido',
          specialTraits: ['Gafas de vuelo y caja de herramientas'],
          wardrobe: 'Chaqueta de cuero de aviador y botas de campo',
          atmosphere: 'Carcasa del aeroplano y arena nocturna',
        },
        secrets: [],
        position: { x: 480, y: 150 },
      },
      {
        id: 'char_rosa',
        novelId: 'novel_principito_pdf',
        name: 'La Rosa',
        role: 'El amor único del asteroide B-612',
        age: 1,
        height: '0,40 m',
        personality: 'Vanidosa, vulnerable, de una belleza conmovedora; teme a las corrientes de aire pero idolatra al principito.',
        portraitUrl: '/src/assets/images/cover_principito_1795858988353.jpg',
        attributes: {
          gender: 'Mujer',
          build: 'Delicada y estilizada',
          ageGroup: 'Eterna',
          skinTone: 'Pétalos carmesí y borgoña',
          faceShape: 'Corola radiante',
          expression: 'Orgullosa y sensible',
          hairStyle: 'Pétalos de terciopelo',
          hairLength: 'Largo flor',
          hairColor: 'Borgoña encendido',
          eyeShape: 'Gotas de rocío',
          eyeColor: 'Dorado rocío',
          specialTraits: ['Cuatro espinas ingenuas', 'Fragancia embriagadora'],
          wardrobe: 'Cáliz esmeralda y pétalos aterciopelados',
          atmosphere: 'Campana de cristal bajo las estrellas',
        },
        secrets: [],
        position: { x: 740, y: 150 },
      },
    ],
    relations: [
      { id: 'rel_princ_1', fromId: 'char_principito', toId: 'char_rosa', type: 'Pareja', label: 'Amor eterno y responsabilidad por lo domesticado' },
      { id: 'rel_princ_2', fromId: 'char_principito', toId: 'char_aviador', type: 'Aliados', label: 'Amistad pura y rescate del niño interior' }
    ],
    glossary: [
      {
        id: 'gl_b612',
        term: 'Asteroide B-612',
        category: 'Lugar astronómico',
        definition: 'Diminuto planeta hogar del principito, con tres volcanes (uno apagado) y una rosa única.',
      },
      {
        id: 'gl_baobab',
        term: 'Baobabs',
        category: 'Flora cósmica',
        definition: 'Árboles gigantescos que representan las malas semillas del corazón que deben arrancarse a tiempo.',
      },
      {
        id: 'gl_domesticar',
        term: 'Domesticar',
        category: 'Concepto filosófico',
        definition: 'Crear lazos afectivos. Para el zorro, significa volverse únicos en el mundo el uno para el otro.',
      },
    ],
  },
];



export const INITIAL_LIBRARY: LibraryEntry[] = [];

export const INITIAL_WRITING_PROJECT: WritingProject = {
  id: 'proj_1',
  title: 'Mi Nueva Historia',
  category: 'Dark Romance',
  tropes: [],
  triggerWarnings: [],
  sceneDivider: 'luna',
  dailyWordGoal: 1000,
  todayWordsWritten: 0,
  chapters: [
    {
      id: 'w_ch_1',
      number: 1,
      title: 'Capítulo 1',
      content: '',
      reads: 0,
      highlightsCount: 0,
      commentsCount: 0,
      updatedAt: '',
    },
  ],
  scenes: [],
  glossary: [],
  versions: [],
  betaInvites: [],
};

export const INITIAL_SCHEDULE: ScheduledRelease[] = [];

export const INITIAL_LIVE_ROOMS: LiveRoom[] = [];

export const INITIAL_LIVE_MESSAGES: LiveMessage[] = [];

export const INITIAL_NOTIFICATIONS: AppNotification[] = [];

export const INITIAL_AWARDS: AwardCategory[] = [];

export const INITIAL_USERS_DIRECTORY: UserAccount[] = [
  {
    id: 'usr_creator_evelin',
    name: 'Evelin Cazanda',
    email: 'evelincazanda@gmail.com',
    dob: '1995-05-12',
    acceptedLaws: true,
    acceptedCopyrightDeclaration: true,
    isFounder: true,
    isCreator: true,
    hasPlus: true,
    bio: 'Creador/a y Administrador/a de Noctabooks. Curador/a del catálogo nocturno y responsable de la comunidad literaria.',
    role: 'Creador/a de Noctabooks',
    createdAt: '2026-01-01T10:00:00.000Z',
    themePreference: 'obsidiana',
    referralCode: 'NOCTA-EVELIN01',
    referredEmails: [],
  },
];

export const INITIAL_FOUNDER_CODES: FounderCode[] = [];

export const INITIAL_REPORTS: ModerationReport[] = [];

export const INITIAL_FAN_CLUB_POSTS: FanClubPost[] = [];

export const INITIAL_PLATFORM_CONFIG: PlatformConfig = {
  lawsTitle: 'Leyes de Noctabooks (Tolerancia Cero y Derechos de Autor)',
  lawsText:
    'Noctabooks mantiene tolerancia cero contra zoofilia, incesto y abuso o explotación sexual infantil. Si una obra dramática o de denuncia menciona abuso de menores, jamás puede mostrarse como consensuado, romantizado ni bien visto. Toda infracción bloquea el capítulo y cierra la cuenta de forma automática e irreversible.\n\n**Propiedad intelectual y anti-plagio:** Está terminantemente prohibido subir libros pirateados, escaneados o copiados sin autorización de su autor o autora.\n\n© 2026 Noctabooks. Todos los derechos reservados sobre el diseño, marca y estructura de la plataforma. Cada obra publicada pertenece exclusivamente a su autor/a registrado/a.',
  lawsConfirmationLabel:
    'Confirmo que soy mayor de 18 años y acepto cumplir estrictamente las Leyes de Noctabooks y el respeto por los derechos de autor.',
  publicRegistrationEnabled: true,
  maintenanceMessage:
    'El registro público de nuevos escritores, escritoras y lectores está temporalmente pausado por mantenimiento editorial. Volvé a intentarlo pronto.',
};

export const BOOK_VIBES_OPTIONS: string[] = [
  'Enemies to Lovers',
  'Slow Burn',
  'Plot Twist',
  'Plot Twist brutal',
  'Me hizo llorar',
  'Final abierto',
  'Tensión gótica',
  'Found Family',
  'Amor prohibido',
];

export const INITIAL_REVIEWS: BookReview[] = [];

export const INITIAL_READING_STREAK: ReadingStreakState = {
  consecutiveNights: 0,
  lastReadDate: '',
  midnightMinutes: 0,
  totalReadingMinutes: 0,
  unlockedBadges: [],
};

export const CHAPTER_REACTION_META: Array<{
  key: ChapterReactionKey;
  label: string;
  emoji: string;
}> = [
  { key: 'destroyed', label: 'Me destruyó', emoji: '😭' },
  { key: 'fire', label: 'Grité de emoción', emoji: '🔥' },
  { key: 'shocked', label: 'No lo vi venir', emoji: '😱' },
  { key: 'next_now', label: 'Necesito el siguiente', emoji: '⚡' },
  { key: 'love_hate', label: 'Lo amo/odio', emoji: '🖤' },
];

export const INITIAL_CHAPTER_REACTIONS: ChapterReactionsMap = {};

export const INITIAL_READING_LISTS: ReadingList[] = [];

export const TRIGGER_WARNINGS_OPTIONS: string[] = [
  'Contenido explícito +18',
  'Chantaje emocional',
  'Duelo familiar',
  'Violencia fantástica',
  'Obsesión y posesión',
  'Ansiedad / Pánico',
  'Traición y engaño',
  'Mención de sangre',
];

export const SCENE_DIVIDERS: Array<{
  id: SceneDividerStyle;
  label: string;
  symbol: string;
}> = [
  { id: 'luna', label: 'Luna', symbol: '☾' },
  { id: 'daga', label: 'Daga', symbol: '†' },
  { id: 'rosa', label: 'Rosa', symbol: '❀' },
  { id: 'estrellas', label: 'Estrellas', symbol: '✦' },
];

export const AUDIOBOOK_ACCENTS: Array<{
  code: 'es-AR' | 'es-ES' | 'es-MX' | 'es-CO' | 'es-CL' | 'es-US';
  label: string;
  region: string;
}> = [
  { code: 'es-AR', label: 'Argentina', region: 'Rioplatense (es-AR)' },
  { code: 'es-ES', label: 'España', region: 'Castellano (es-ES)' },
  { code: 'es-MX', label: 'México', region: 'Latinoamérica Norte (es-MX)' },
  { code: 'es-CO', label: 'Colombia', region: 'Andino / Caribe (es-CO)' },
  { code: 'es-CL', label: 'Chile', region: 'Austral (es-CL)' },
  { code: 'es-US', label: 'EE. UU. Latino', region: 'Español Latino (es-US)' },
];


