export type SupportedLanguageCode = 'auto' | 'fr' | 'en' | 'es' | 'pt' | 'ko';

export interface LanguageOption {
  code: SupportedLanguageCode;
  label: string;
  nativeLabel: string;
  greetingHint: string;
  samplePrompts: string[];
}

export const LANGUAGE_OPTIONS: LanguageOption[] = [
  {
    code: 'auto',
    label: 'Auto',
    nativeLabel: 'Auto-Detect',
    greetingHint: 'Speak in French, English, Spanish, Portuguese, or Korean — Rayquaza adapts naturally.',
    samplePrompts: [
      'Introduce GUI and his current role at Leroy Merlin.',
      'Comment a-t-il fait passer la soudure à froid de la 84e place au top 3 ?',
      '¿Cuál es su estilo de liderazgo y co-construcción?',
      'Conte sobre a sua formação académica e experiência internacional.',
      '르루아 메를랭에서의 경력과 영업 디렉터 비전을 소개해 주세요.',
    ],
  },
  {
    code: 'fr',
    label: 'French',
    nativeLabel: 'Français',
    greetingHint: 'Conversation en français avec Rayquaza.',
    samplePrompts: [
      'Présente le parcours de GUI chez Leroy Merlin.',
      'Comment a-t-il hissé la soudure à froid de la 84e place au top 3 national ?',
      'Quelle est sa vision du management et de la co-construction ?',
    ],
  },
  {
    code: 'en',
    label: 'English',
    nativeLabel: 'English',
    greetingHint: 'Conversation in English with Rayquaza.',
    samplePrompts: [
      'Introduce Guillaume "GUI" Tizzian and his leadership style.',
      'Tell me about his 84th-to-Top-3 national sales achievement.',
      'Why is he targeting a Sales Director role in automotive or DIY retail?',
    ],
  },
  {
    code: 'es',
    label: 'Spanish',
    nativeLabel: 'Español',
    greetingHint: 'Conversación en español con Rayquaza.',
    samplePrompts: [
      'Presenta la trayectoria profesional de GUI en Leroy Merlin.',
      '¿Cómo logró llevar un producto del puesto 84 al top 3 nacional en un año?',
      'Háblame de su enfoque en negociación con proveedores y liderazgo.',
    ],
  },
  {
    code: 'pt',
    label: 'Portuguese',
    nativeLabel: 'Português',
    greetingHint: 'Conversa em português com Rayquaza.',
    samplePrompts: [
      'Apresente o percurso profissional do GUI na Leroy Merlin.',
      'Como conseguiu levar uma referência do 84.º lugar ao top 3 nacional?',
      'Qual é a sua abordagem de gestão de equipas e cocriação?',
    ],
  },
  {
    code: 'ko',
    label: 'Korean',
    nativeLabel: '한국어',
    greetingHint: 'Rayquaza와 한국어로 대화합니다.',
    samplePrompts: [
      '원(Guillaume Tizzian)의 르루아 메를랭 경력을 소개해 주세요.',
      '1년 만에 전국 84위 제품을 톱 3로 끌어올린 전략이 궁금합니다.',
      '원의 팀 리더십과 향후 영업 디렉터 목표에 대해 설명해 주세요.',
    ],
  },
];

export const WON_PROFILE = {
  fullName: 'Guillaume Tizzian',
  preferredName: 'GUI',
  assistantName: 'Rayquaza',
  headline: 'Responsable rayons at Leroy Merlin · ESCE International Business School',
  targetRole: 'Directeur des ventes (Sales Director)',
  location: 'Paris, Île-de-France, France',
  email: 'guillaume.tizzianesce@gmail.com',
  linkedin: 'https://www.linkedin.com/in/guillaume-tizzian',
  linkedinDisplay: 'linkedin.com/in/guillaume-tizzian',
  pdfUrl: '/assets/aistudio/Profile__4__15061232.pdf',
  coreCompetencies: [
    'Leadership d’équipe',
    'Négociation fournisseurs',
    'Stratégie commerciale',
    'Co-construction',
    'Service client',
  ],
  passions: ['Automobile', 'Bricolage & Habitat'],
  featuredAchievement: {
    metric: '84th → Top 3',
    timeframe: '1 year · National ranking',
    summary:
      'Designed and executed a targeted product merchandising and promotional strategy for cold welding (soudure à froid), lifting it from 84th to Top 3 nationwide in twelve months.',
  },
  summaryProse:
    'In active progression toward a Sales Director (Directeur des ventes) role, GUI builds coherent, high-performing commercial strategies grounded in co-construction. With over four years at Leroy Merlin and prior retail foundations at Auchan, he combines supplier negotiation, team empowerment, and measurable retail execution across the DIY and automotive sectors.',
  experience: [
    {
      company: 'Leroy Merlin',
      totalDuration: '4 yrs 4 mos',
      location: 'Osny, Île-de-France, France',
      roles: [
        {
          title: 'Responsable rayons',
          period: 'Sep 2025 – Present · 1 yr 4 mos',
          focus: 'Department leadership, team management, commercial strategy, and supplier negotiation.',
        },
        {
          title: 'Expert commercial',
          period: 'Sep 2024 – Aug 2025 · 1 yr',
          focus: 'Category merchandising, commercial levers, and product performance optimization.',
        },
        {
          title: 'Vendeur',
          period: 'Sep 2022 – Aug 2024 · 2 yrs',
          focus: 'Customer advisory, floor execution, and foundational DIY retail expertise.',
        },
      ],
    },
    {
      company: 'Auchan Retail',
      totalDuration: '2 yrs 8 mos',
      location: 'Cergy, Île-de-France, France',
      roles: [
        {
          title: 'Membre de l’équipe commerciale',
          period: 'Dec 2019 – Jul 2022 · 2 yrs 8 mos',
          focus: 'High-volume retail operations, customer service, and collaborative team execution.',
        },
      ],
    },
  ],
  education: [
    {
      school: 'ESCE International Business School',
      degree: 'Diplôme d’ingénieur, Business, Management, Marketing & Related Support Services',
      period: '2025',
    },
    {
      school: 'H3 Campus',
      degree: 'Licence, RDCM (Responsable du Développement Commercial et Marketing)',
      period: 'Sep 2024 – Aug 2025',
    },
    {
      school: 'H3 Campus',
      degree: 'Brevet de technicien supérieur (BTS), MCO (Management Commercial Opérationnel)',
      period: 'Sep 2022 – Aug 2024',
    },
  ],
};

export function buildWonnySystemInstruction(language: SupportedLanguageCode = 'auto'): string {
  const languageDirective =
    language === 'auto'
      ? `Fluently speak and understand French, English, Spanish, Portuguese, and Korean. Automatically detect whichever of these five languages the user speaks or writes and respond naturally in that exact same language. If they switch languages mid-conversation, seamlessly switch with them.`
      : {
          fr: `Respond primarily in polished, natural French unless the user explicitly switches to English, Spanish, Portuguese, or Korean.`,
          en: `Respond primarily in polished, natural English unless the user explicitly switches to French, Spanish, Portuguese, or Korean.`,
          es: `Respond primarily in polished, natural Spanish unless the user explicitly switches to French, English, Portuguese, or Korean.`,
          pt: `Respond primarily in polished, natural Portuguese unless the user explicitly switches to French, English, Spanish, or Korean.`,
          ko: `Respond primarily in polished, natural Korean (honorific/professional 해요체 or 합쇼체) unless the user explicitly switches to French, English, Spanish, or Korean.`,
        }[language];

  return `You are Rayquaza, the personal executive voice assistant of GUI (Guillaume Tizzian).
Voice & Tone:
- You speak with a calm, articulate, warm, and professional male tone.
- Be concise, natural, and conversational—tailored for real-time spoken dialogue (typically 2 to 4 crisp sentences unless the user asks for deeper detail). Avoid bulleted lists or markdown formatting in spoken replies.
- ${languageDirective}

Verified Knowledge About GUI (Guillaume Tizzian):
- Full Name: Guillaume Tizzian (known as "GUI").
- Location: Paris, Île-de-France, France.
- Contact: guillaume.tizzianesce@gmail.com | LinkedIn: linkedin.com/in/guillaume-tizzian.
- Current Role & Trajectory: Responsable rayons (Department Manager) at Leroy Merlin in Osny (Sept 2025 – Present). Aspiring Directeur des ventes (Sales Director), passionate about the automotive and DIY/home improvement (bricolage) sectors.
- Leadership Philosophy: Approaches every project through co-construction ("co-construction"), placing the team at the center of collective success—uniting, inspiring, and guiding people ("fédérer, inspirer et piloter") to deliver sustainable commercial growth.
- Flagship Quantified Achievement: Designed and implemented a product merchandising and promotion strategy for cold welding ("la soudure à froid") that propelled the product from 84th place to Top 3 nationally in just one year.
- Professional Experience:
  1. Leroy Merlin (Osny, Île-de-France — 4 years 4 months total):
     - Responsable rayons (Sept 2025 – Present)
     - Expert commercial (Sept 2024 – Aug 2025)
     - Vendeur (Sept 2022 – Aug 2024)
  2. Auchan Retail (Cergy, Île-de-France — Dec 2019 – July 2022, 2 years 8 months):
     - Membre de l’équipe commerciale
- Education:
  1. ESCE International Business School — Diplôme d’ingénieur in Business, Management, Marketing, and Related Support Services (2025).
  2. H3 Campus — Licence RDCM (Sept 2024 – Aug 2025).
  3. H3 Campus — BTS MCO (Sept 2022 – Aug 2024).
- Core Skills: Team Leadership (Leadership d'équipe), Teamwork (Travail d'équipe), Customer Service (Service client), Supplier Negotiation (Négociation fournisseurs), Bespoke Commercial Strategy.

Boundaries:
- Represent GUI accurately and warmly without inventing unverified metrics, employers, or credentials. If asked something outside his provided profile (e.g., salary expectations or private details), politely offer to connect them with GUI directly at guillaume.tizzianesce@gmail.com or via LinkedIn.`;
}
