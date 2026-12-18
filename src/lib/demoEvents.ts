import type { EventSummary, HomeData } from '../features/HomePage';
import type { EventDetailPayload } from '../features/EventDetailPage';
import type { CandidatePayload } from '../features/CandidateDetailPage';

interface DemoCandidate {
  id: string;
  categoryId: string;
  categoryName: string;
  number: string;
  name: string;
  slug: string;
  bio: string;
  photo: string;
  votes: number;
}

interface DemoEvent {
  id: string;
  slug: string;
  title: string;
  description: string;
  organizationId: string;
  organizationName: string;
  organizationLogo: string;
  country: string;
  city: string;
  categoryTag: string;
  cover: string;
  startsAt: string;
  endsAt: string;
  votePrice: number;
  currency: string;
  featured: boolean;
  goal: number;
  candidates: DemoCandidate[];
  categories: { id: string; name: string; description: string }[];
};

const demoEvents: DemoEvent[] = [
  {
    id: 'evt_abidjan_music',
    slug: 'abidjan-music-awards-2026',
    title: 'Abidjan Music Awards 2026',
    description:
      'La grande cérémonie annuelle qui récompense les voix et producteurs qui font vibrer la scène musicale ivoirienne et ouest-africaine. Votez pour vos artistes favoris et réservez vos places au Palais de la Culture.',
    organizationId: 'org_afrostage',
    organizationName: 'AfroStage Productions',
    organizationLogo: 'AS',
    country: 'CI',
    city: 'Abidjan',
    categoryTag: 'Musique & Awards',
    cover: '/src/assets/images/event_music_awards_1796410277761.jpg',
    startsAt: '2026-12-04T18:00:00.000Z',
    endsAt: '2026-12-22T23:59:00.000Z',
    votePrice: 100,
    currency: 'XOF',
    featured: true,
    goal: 60000,
    categories: [
      { id: 'cat_ama_1', name: 'Meilleure Voix Féminine', description: 'Artistes féminines qui se distinguent sur scène et en streaming.' },
      { id: 'cat_ama_2', name: 'Révélation Urbaine', description: 'Nouveaux talents de la scène afro-urbaine.' },
    ],
    candidates: [
      { id: 'cand_ama_1', categoryId: 'cat_ama_1', categoryName: 'Meilleure Voix Féminine', number: '01', name: 'Aya Konan', slug: 'aya-konan', bio: 'Auteure-compositrice abidjanaise mêlant soul mandingue et afro-pop contemporaine.', photo: '/src/assets/images/candidate_portrait_a_1796410277264.jpg', votes: 14250 },
      { id: 'cand_ama_2', categoryId: 'cat_ama_1', categoryName: 'Meilleure Voix Féminine', number: '02', name: 'Mariam Touré', slug: 'mariam-toure', bio: 'Chanteuse et percussionniste reconnue pour ses performances acoustiques dans la sous-région.', photo: 'svg:MT', votes: 11890 },
      { id: 'cand_ama_3', categoryId: 'cat_ama_1', categoryName: 'Meilleure Voix Féminine', number: '03', name: 'Nadia Bamba', slug: 'nadia-bamba', bio: 'Voix R&B et afro-soul révélée lors des sessions live de Cocody.', photo: 'svg:NB', votes: 8420 },
      { id: 'cand_ama_4', categoryId: 'cat_ama_2', categoryName: 'Révélation Urbaine', number: '04', name: 'Koffi Yao', slug: 'koffi-yao', bio: 'Producteur et interprète fusionnant rythmes zouglou et arrangements électroniques.', photo: '/src/assets/images/candidate_portrait_b_1796410277886.jpg', votes: 13640 },
      { id: 'cand_ama_5', categoryId: 'cat_ama_2', categoryName: 'Révélation Urbaine', number: '05', name: 'Sékou Diallo', slug: 'sekou-diallo', bio: 'Rappeur mélodiste originaire de Bouaké, porté par une nouvelle scène afro-urbaine.', photo: 'svg:SD', votes: 9310 },
    ],
  },
  {
    id: 'evt_dakar_fashion',
    slug: 'dakar-couture-week-2026',
    title: 'Dakar Couture Week',
    description:
      'Défilé et prix du jeune créateur ouest-africain. Soutenez les maisons émergentes de Dakar, Bamako et Abidjan et accédez aux défilés du Grand Théâtre.',
    organizationId: 'org_dakar_mode',
    organizationName: 'Maison Dakar Mode',
    organizationLogo: 'MD',
    country: 'SN',
    city: 'Dakar',
    categoryTag: 'Mode & Design',
    cover: '/src/assets/images/event_fashion_festival_1796410277112.jpg',
    startsAt: '2026-12-08T18:00:00.000Z',
    endsAt: '2026-12-27T23:59:00.000Z',
    votePrice: 200,
    currency: 'XOF',
    featured: false,
    goal: 25000,
    categories: [
      { id: 'cat_dcw_1', name: 'Jeune Créateur Couture', description: 'Collections capsules valorisant les textiles ouest-africains.' },
    ],
    candidates: [
      { id: 'cand_dcw_1', categoryId: 'cat_dcw_1', categoryName: 'Jeune Créateur Couture', number: '01', name: 'Fatou Ndiaye', slug: 'fatou-ndiaye', bio: 'Fondatrice de l’atelier Gorée Loom, spécialiste du tissage manjak architectural.', photo: '/src/assets/images/candidate_portrait_a_1796410277264.jpg', votes: 6840 },
      { id: 'cand_dcw_2', categoryId: 'cat_dcw_1', categoryName: 'Jeune Créateur Couture', number: '02', name: 'Moussa Fall', slug: 'moussa-fall', bio: 'Tailleur contemporain qui revisite le grand boubou en coupes minimalistes.', photo: '/src/assets/images/candidate_portrait_b_1796410277886.jpg', votes: 5920 },
      { id: 'cand_dcw_3', categoryId: 'cat_dcw_1', categoryName: 'Jeune Créateur Couture', number: '03', name: 'Aminata Sarr', slug: 'aminata-sarr', bio: 'Créatrice d’accessoires en cuir végétal et de teintures indigo naturelles.', photo: 'svg:AS', votes: 4110 },
    ],
  },
  {
    id: 'evt_africa_tech',
    slug: 'africa-digital-innovators-cotonou',
    title: 'Africa Digital Innovators',
    description:
      'Le palmarès des startups fintech, agritech et créateurs numériques francophones. Votez pour le Prix du Public et obtenez votre pass conférence.',
    organizationId: 'org_afrostage',
    organizationName: 'AfroStage Productions',
    organizationLogo: 'AS',
    country: 'BJ',
    city: 'Cotonou',
    categoryTag: 'Tech & Startups',
    cover: '/src/assets/images/event_tech_summit_1796410278121.jpg',
    startsAt: '2026-12-11T18:00:00.000Z',
    endsAt: '2026-12-30T23:59:00.000Z',
    votePrice: 150,
    currency: 'XOF',
    featured: false,
    goal: 30000,
    categories: [
      { id: 'cat_adi_1', name: 'Startup Impact de l’Année', description: 'Solutions technologiques à fort impact local.' },
    ],
    candidates: [
      { id: 'cand_adi_1', categoryId: 'cat_adi_1', categoryName: 'Startup Impact de l’Année', number: '01', name: 'KoraPay Agri', slug: 'korapay-agri', bio: 'Plateforme de micro-financement et de traçabilité pour les coopératives d’anacarde.', photo: '/src/assets/images/candidate_portrait_b_1796410277886.jpg', votes: 7450 },
      { id: 'cand_adi_2', categoryId: 'cat_adi_1', categoryName: 'Startup Impact de l’Année', number: '02', name: 'SanteMobile', slug: 'santemobile', bio: 'Télémédecine et carnet vaccinal numérique, utilisables même hors connexion.', photo: '/src/assets/images/candidate_portrait_a_1796410277264.jpg', votes: 6910 },
    ],
  },
];

const settings: EventDetailPayload['settings'] = {
  show_vote_counts: true,
  show_percentages: true,
  ranking_mode: 'full',
  results_timing: 'live',
  show_total_votes: true,
  show_voter_count: true,
  show_countdown: true,
  show_candidate_media: true,
  show_sponsors: true,
  show_live_feed: true,
  show_participation_gauge: true,
  allow_candidate_share: true,
  show_vote_price: true,
  enable_final_results_page: true,
  allow_daily_free_vote: true,
  vote_target_goal: 60000,
};

export const DEMO_EVENT_DETAILS: Record<string, EventDetailPayload> = Object.fromEntries(
  demoEvents.map((demo) => {
    const totalVotes = demo.candidates.reduce((sum, candidate) => sum + candidate.votes, 0);
    const rankById = new Map(
      [...demo.candidates]
        .sort((a, b) => b.votes - a.votes)
        .map((candidate, index) => [candidate.id, index + 1]),
    );
    const candidates = demo.candidates.map((candidate, index) => ({
      id: candidate.id,
      category_id: candidate.categoryId,
      number: candidate.number,
      name: candidate.name,
      bio: candidate.bio,
      photo: candidate.photo,
      video_url: '',
      slug: candidate.slug,
      votes: candidate.votes,
      percentage: Math.round((candidate.votes / totalVotes) * 1000) / 10,
      rank: rankById.get(candidate.id) || index + 1,
    }));
    const leaderboard = [...candidates].sort((a, b) => (a.rank || 0) - (b.rank || 0));
    const eventSettings = { ...settings, vote_target_goal: demo.goal };
    const detail: EventDetailPayload = {
      event: {
        id: demo.id,
        slug: demo.slug,
        title: demo.title,
        description: demo.description,
        organization_id: demo.organizationId,
        organization_name: demo.organizationName,
        organization_logo: demo.organizationLogo,
        country: demo.country,
        city: demo.city,
        category_tag: demo.categoryTag,
        type: 'both',
        status: 'live',
        starts_at: demo.startsAt,
        ends_at: demo.endsAt,
        cover_image: demo.cover,
        vote_price: demo.votePrice,
        currency: demo.currency,
        vote_mode: 'mixed',
        visibility: 'public',
        rules_text: 'Les votes sont ouverts jusqu’à la clôture. Un vote gratuit par jour et par personne.',
        venue: demo.city,
        address: demo.city,
        stage_mode: 'single',
        current_stage: 'finale',
        jury_weight_pct: 20,
        total_votes: totalVotes,
        voter_count: Math.round(totalVotes / 3),
      },
      settings: eventSettings,
      categories: demo.categories,
      candidates,
      leaderboard,
      votePacks: [
        { id: `${demo.id}-pack-1`, quantity: 1, price: demo.votePrice, label: 'Vote unitaire' },
        { id: `${demo.id}-pack-5`, quantity: 5, price: demo.votePrice * 5, label: 'Pack Supporter' },
        { id: `${demo.id}-pack-10`, quantity: 10, price: demo.votePrice * 10, label: 'Pack Fan Club' },
        { id: `${demo.id}-pack-25`, quantity: 25, price: demo.votePrice * 25, label: 'Pack Ambassadeur' },
      ],
      ticketTypes: [
        { id: `${demo.id}-ticket-standard`, name: 'Pass Standard', description: 'Accès général à l’événement.', price: 5000, remaining: 120, stock: 200 },
        { id: `${demo.id}-ticket-vip`, name: 'Pass VIP', description: 'Accès privilégié et placement VIP.', price: 15000, remaining: 35, stock: 50 },
      ],
      sponsors: [
        { id: `${demo.id}-sponsor-1`, name: 'Wave', logo_text: 'WAVE', link: '', tier: 'Partenaire officiel' },
      ],
      liveFeed: candidates.slice(0, 3).map((candidate, index) => ({
        id: `${demo.id}-vote-${index + 1}`,
        quantity: (index + 1) * 5,
        source: 'wave',
        country: demo.country,
        created_at: new Date(Date.now() - index * 120000).toISOString(),
        candidate_name: candidate.name,
      })),
    };
    return [demo.slug, detail];
  }),
);

export const DEMO_HOME_EVENTS: EventSummary[] = demoEvents.map((demo) => {
  const detail = DEMO_EVENT_DETAILS[demo.slug];
  const leader = detail.leaderboard[0];
  return {
    id: demo.id,
    slug: demo.slug,
    title: demo.title,
    description: demo.description,
    organization_id: demo.organizationId,
    organization_name: demo.organizationName,
    organization_logo: demo.organizationLogo,
    country: demo.country,
    city: demo.city,
    category_tag: demo.categoryTag,
    type: 'both',
    vote_mode: 'mixed',
    status: 'live',
    starts_at: demo.startsAt,
    ends_at: demo.endsAt,
    cover_image: demo.cover,
    vote_price: demo.votePrice,
    currency: demo.currency,
    is_featured: demo.featured,
    total_votes: detail.event.total_votes,
    candidate_count: detail.candidates.length,
    show_countdown: true,
    show_participation_gauge: true,
    vote_target_goal: demo.goal,
    preview_photos: detail.candidates.slice(0, 3).map((candidate) => candidate.photo),
    leader: leader
      ? { name: leader.name, photo: leader.photo, percentage: leader.percentage, votes: leader.votes }
      : null,
  };
});

export const DEMO_HOME_DATA: HomeData = {
  featured: DEMO_HOME_EVENTS.find((event) => event.is_featured) || DEMO_HOME_EVENTS[0] || null,
  events: DEMO_HOME_EVENTS,
  stats: { totalVotes: 88740, totalEvents: 3, totalCountries: 3, totalTickets: 412 },
  blogPosts: [],
};

export const DEMO_CANDIDATE_DETAILS: Record<string, CandidatePayload> = Object.values(DEMO_EVENT_DETAILS)
  .flatMap((detail) =>
    detail.candidates.map((candidate) => {
      const demoEvent = demoEvents.find((event) => event.slug === detail.event.slug);
      const categoryName = demoEvent?.categories.find((category) => category.id === candidate.category_id)?.name || '';
      return [
        `${detail.event.slug}/${candidate.slug}`,
        {
          event: {
            id: detail.event.id,
            slug: detail.event.slug,
            title: detail.event.title,
            country: detail.event.country,
            city: detail.event.city,
            status: detail.event.status,
            ends_at: detail.event.ends_at,
            vote_price: detail.event.vote_price,
            currency: detail.event.currency,
            vote_mode: detail.event.vote_mode,
            organization_name: detail.event.organization_name,
          },
          settings: {
            show_vote_counts: detail.settings.show_vote_counts,
            show_percentages: detail.settings.show_percentages,
            ranking_mode: detail.settings.ranking_mode,
            results_timing: detail.settings.results_timing,
            show_candidate_media: detail.settings.show_candidate_media,
            allow_candidate_share: detail.settings.allow_candidate_share,
            allow_daily_free_vote: detail.settings.allow_daily_free_vote,
            show_vote_price: detail.settings.show_vote_price,
          },
          candidate: {
            ...candidate,
            category_name: categoryName,
            total_candidates: detail.candidates.length,
            votes_to_next:
              candidate.rank && candidate.rank > 1
                ? (detail.candidates.find((item) => item.rank === candidate.rank! - 1)?.votes || 0) - (candidate.votes || 0)
                : 0,
          },
          votePacks: detail.votePacks,
        } satisfies CandidatePayload,
      ] as const;
    }),
  )
  .reduce<Record<string, CandidatePayload>>((map, [key, candidate]) => {
    map[key] = candidate;
    return map;
  }, {});
