import { createClient, type Client } from '@libsql/client';
import { DEFAULT_COUNTRIES, SITE_NAME } from './config.ts';
import { generateId, hashFingerprint, signTicketCode } from './crypto.ts';

const dbUrl = process.env.TURSO_DATABASE_URL || 'file:voteslab.db';
const dbAuthToken = process.env.TURSO_AUTH_TOKEN || undefined;

export const db: Client = createClient({
  url: dbUrl,
  authToken: dbAuthToken,
});

const SCHEMA_STATEMENTS = [
  `CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    email TEXT UNIQUE NOT NULL,
    phone TEXT,
    name TEXT NOT NULL,
    country TEXT NOT NULL DEFAULT 'CI',
    password_hash TEXT NOT NULL,
    platform_role TEXT NOT NULL DEFAULT 'organizer',
    status TEXT NOT NULL DEFAULT 'active',
    two_factor_enabled INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS plans (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    commission_bp INTEGER NOT NULL,
    fixed_fee INTEGER NOT NULL DEFAULT 0,
    options_json TEXT NOT NULL DEFAULT '{}',
    is_custom INTEGER NOT NULL DEFAULT 0,
    active INTEGER NOT NULL DEFAULT 1
  )`,
  `CREATE TABLE IF NOT EXISTS organizations (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    logo TEXT,
    country TEXT NOT NULL DEFAULT 'CI',
    plan_id TEXT NOT NULL,
    payout_method TEXT DEFAULT 'wave',
    payout_account TEXT DEFAULT '',
    kyc_status TEXT NOT NULL DEFAULT 'unverified',
    kyc_data_json TEXT NOT NULL DEFAULT '{}',
    status TEXT NOT NULL DEFAULT 'active',
    created_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS organization_members (
    organization_id TEXT NOT NULL,
    user_id TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'owner',
    PRIMARY KEY (organization_id, user_id)
  )`,
  `CREATE TABLE IF NOT EXISTS events (
    id TEXT PRIMARY KEY,
    organization_id TEXT NOT NULL,
    slug TEXT UNIQUE NOT NULL,
    title TEXT NOT NULL,
    description TEXT NOT NULL,
    country TEXT NOT NULL,
    city TEXT NOT NULL,
    category_tag TEXT NOT NULL,
    type TEXT NOT NULL DEFAULT 'both',
    status TEXT NOT NULL DEFAULT 'live',
    starts_at TEXT NOT NULL,
    ends_at TEXT NOT NULL,
    cover_image TEXT NOT NULL,
    logo_image TEXT,
    accent_choice TEXT NOT NULL DEFAULT '#2F5BFF',
    vote_price INTEGER NOT NULL DEFAULT 100,
    currency TEXT NOT NULL DEFAULT 'XOF',
    is_featured INTEGER NOT NULL DEFAULT 0,
    stage_mode TEXT NOT NULL DEFAULT 'single',
    current_stage TEXT NOT NULL DEFAULT 'finale',
    jury_weight_pct INTEGER NOT NULL DEFAULT 0,
    visibility TEXT NOT NULL DEFAULT 'public',
    vote_mode TEXT NOT NULL DEFAULT 'paid',
    rules_text TEXT NOT NULL DEFAULT '',
    venue TEXT NOT NULL DEFAULT '',
    address TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS event_settings (
    event_id TEXT PRIMARY KEY,
    show_vote_counts INTEGER NOT NULL DEFAULT 1,
    show_percentages INTEGER NOT NULL DEFAULT 1,
    ranking_mode TEXT NOT NULL DEFAULT 'full',
    results_timing TEXT NOT NULL DEFAULT 'live',
    show_total_votes INTEGER NOT NULL DEFAULT 1,
    show_voter_count INTEGER NOT NULL DEFAULT 1,
    show_countdown INTEGER NOT NULL DEFAULT 1,
    show_candidate_media INTEGER NOT NULL DEFAULT 1,
    show_sponsors INTEGER NOT NULL DEFAULT 1,
    show_live_feed INTEGER NOT NULL DEFAULT 1,
    show_participation_gauge INTEGER NOT NULL DEFAULT 1,
    allow_candidate_share INTEGER NOT NULL DEFAULT 1,
    show_vote_price INTEGER NOT NULL DEFAULT 1,
    enable_final_results_page INTEGER NOT NULL DEFAULT 1,
    allow_daily_free_vote INTEGER NOT NULL DEFAULT 1,
    max_votes_per_person INTEGER NOT NULL DEFAULT 0,
    vote_target_goal INTEGER NOT NULL DEFAULT 10000
  )`,
  `CREATE TABLE IF NOT EXISTS categories (
    id TEXT PRIMARY KEY,
    event_id TEXT NOT NULL,
    name TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    sort_order INTEGER NOT NULL DEFAULT 1
  )`,
  `CREATE TABLE IF NOT EXISTS candidates (
    id TEXT PRIMARY KEY,
    event_id TEXT NOT NULL,
    category_id TEXT NOT NULL,
    number TEXT NOT NULL,
    name TEXT NOT NULL,
    bio TEXT NOT NULL DEFAULT '',
    photo TEXT NOT NULL,
    video_url TEXT DEFAULT '',
    slug TEXT NOT NULL,
    nominee_code TEXT NOT NULL,
    nominee_phone TEXT DEFAULT '',
    jury_score INTEGER NOT NULL DEFAULT 0,
    stage TEXT NOT NULL DEFAULT 'finale',
    active INTEGER NOT NULL DEFAULT 1
  )`,
  `CREATE TABLE IF NOT EXISTS vote_packs (
    id TEXT PRIMARY KEY,
    event_id TEXT NOT NULL,
    quantity INTEGER NOT NULL,
    price INTEGER NOT NULL,
    label TEXT NOT NULL DEFAULT ''
  )`,
  `CREATE TABLE IF NOT EXISTS orders (
    id TEXT PRIMARY KEY,
    event_id TEXT NOT NULL,
    type TEXT NOT NULL,
    amount INTEGER NOT NULL,
    currency TEXT NOT NULL DEFAULT 'XOF',
    status TEXT NOT NULL DEFAULT 'pending',
    phone TEXT NOT NULL,
    email TEXT DEFAULT '',
    buyer_name TEXT DEFAULT '',
    payment_method TEXT NOT NULL,
    aggregator_ref TEXT NOT NULL,
    idempotency_key TEXT UNIQUE NOT NULL,
    promo_code TEXT DEFAULT '',
    discount_amount INTEGER NOT NULL DEFAULT 0,
    metadata_json TEXT NOT NULL DEFAULT '{}',
    created_at TEXT NOT NULL,
    paid_at TEXT
  )`,
  `CREATE TABLE IF NOT EXISTS votes (
    id TEXT PRIMARY KEY,
    order_id TEXT NOT NULL,
    event_id TEXT NOT NULL,
    candidate_id TEXT NOT NULL,
    quantity INTEGER NOT NULL,
    source TEXT NOT NULL DEFAULT 'paid',
    anonymized_fingerprint TEXT NOT NULL,
    phone_hash TEXT NOT NULL,
    country TEXT NOT NULL DEFAULT 'CI',
    flagged INTEGER NOT NULL DEFAULT 0,
    cancelled INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS free_votes (
    id TEXT PRIMARY KEY,
    event_id TEXT NOT NULL,
    candidate_id TEXT NOT NULL,
    fingerprint TEXT NOT NULL,
    day TEXT NOT NULL,
    created_at TEXT NOT NULL,
    UNIQUE(event_id, fingerprint, day)
  )`,
  `CREATE TABLE IF NOT EXISTS ticket_types (
    id TEXT PRIMARY KEY,
    event_id TEXT NOT NULL,
    name TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    price INTEGER NOT NULL,
    stock INTEGER NOT NULL,
    sold_count INTEGER NOT NULL DEFAULT 0,
    sales_start TEXT NOT NULL,
    sales_end TEXT NOT NULL,
    max_per_order INTEGER NOT NULL DEFAULT 10
  )`,
  `CREATE TABLE IF NOT EXISTS tickets (
    id TEXT PRIMARY KEY,
    order_id TEXT NOT NULL,
    event_id TEXT NOT NULL,
    ticket_type_id TEXT NOT NULL,
    code TEXT UNIQUE NOT NULL,
    signature TEXT NOT NULL,
    buyer_name TEXT NOT NULL,
    buyer_phone TEXT NOT NULL,
    buyer_email TEXT DEFAULT '',
    status TEXT NOT NULL DEFAULT 'valid',
    used_at TEXT,
    scanned_by TEXT,
    transferred_to_phone TEXT,
    created_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS promo_codes (
    id TEXT PRIMARY KEY,
    event_id TEXT NOT NULL,
    code TEXT NOT NULL,
    discount_pct INTEGER NOT NULL,
    max_uses INTEGER NOT NULL DEFAULT 100,
    used_count INTEGER NOT NULL DEFAULT 0,
    active INTEGER NOT NULL DEFAULT 1
  )`,
  `CREATE TABLE IF NOT EXISTS sponsors (
    id TEXT PRIMARY KEY,
    event_id TEXT NOT NULL,
    name TEXT NOT NULL,
    logo_text TEXT NOT NULL,
    link TEXT DEFAULT '',
    tier TEXT NOT NULL DEFAULT 'Partenaire'
  )`,
  `CREATE TABLE IF NOT EXISTS payouts (
    id TEXT PRIMARY KEY,
    organization_id TEXT NOT NULL,
    amount INTEGER NOT NULL,
    currency TEXT NOT NULL DEFAULT 'XOF',
    status TEXT NOT NULL DEFAULT 'pending',
    method TEXT NOT NULL,
    account_details TEXT NOT NULL,
    reference TEXT DEFAULT '',
    requested_at TEXT NOT NULL,
    paid_at TEXT
  )`,
  `CREATE TABLE IF NOT EXISTS transactions_ledger (
    id TEXT PRIMARY KEY,
    order_id TEXT UNIQUE NOT NULL,
    organization_id TEXT NOT NULL,
    gross_amount INTEGER NOT NULL,
    payment_fee INTEGER NOT NULL,
    platform_commission INTEGER NOT NULL,
    organizer_net INTEGER NOT NULL,
    currency TEXT NOT NULL DEFAULT 'XOF',
    created_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS audit_logs (
    id TEXT PRIMARY KEY,
    actor TEXT NOT NULL,
    action TEXT NOT NULL,
    target TEXT NOT NULL,
    details_json TEXT NOT NULL DEFAULT '{}',
    created_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS notifications (
    id TEXT PRIMARY KEY,
    recipient TEXT NOT NULL,
    channel TEXT NOT NULL,
    template TEXT NOT NULL,
    payload_json TEXT NOT NULL DEFAULT '{}',
    status TEXT NOT NULL DEFAULT 'sent',
    created_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS platform_settings (
    key TEXT PRIMARY KEY,
    value_json TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS blog_posts (
    id TEXT PRIMARY KEY,
    slug TEXT UNIQUE NOT NULL,
    title TEXT NOT NULL,
    excerpt TEXT NOT NULL,
    category TEXT NOT NULL,
    published_at TEXT NOT NULL,
    read_time TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS event_visits (
    id TEXT PRIMARY KEY,
    event_id TEXT NOT NULL,
    visitor_hash TEXT NOT NULL,
    source TEXT NOT NULL DEFAULT 'Accès direct',
    country TEXT NOT NULL DEFAULT 'CI',
    device TEXT NOT NULL DEFAULT 'Mobile',
    created_at TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_events_slug ON events(slug)`,
  `CREATE INDEX IF NOT EXISTS idx_candidates_event_id ON candidates(event_id)`,
  `CREATE INDEX IF NOT EXISTS idx_votes_candidate_id ON votes(candidate_id)`,
  `CREATE INDEX IF NOT EXISTS idx_votes_event_id ON votes(event_id)`,
  `CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(status)`,
  `CREATE INDEX IF NOT EXISTS idx_tickets_code ON tickets(code)`,
  `CREATE INDEX IF NOT EXISTS idx_visits_event_id ON event_visits(event_id)`,
];

let initialized = false;

export async function initDatabase(): Promise<void> {
  if (initialized) return;
  for (const stmt of SCHEMA_STATEMENTS) {
    await db.execute(stmt);
  }
  const migrations = [
    `ALTER TABLE users ADD COLUMN country TEXT NOT NULL DEFAULT 'CI'`,
    `ALTER TABLE organizations ADD COLUMN kyc_status TEXT NOT NULL DEFAULT 'unverified'`,
    `ALTER TABLE organizations ADD COLUMN kyc_data_json TEXT NOT NULL DEFAULT '{}'`,
    `ALTER TABLE events ADD COLUMN visibility TEXT NOT NULL DEFAULT 'public'`,
    `ALTER TABLE events ADD COLUMN vote_mode TEXT NOT NULL DEFAULT 'paid'`,
    `ALTER TABLE events ADD COLUMN rules_text TEXT NOT NULL DEFAULT ''`,
    `ALTER TABLE events ADD COLUMN venue TEXT NOT NULL DEFAULT ''`,
    `ALTER TABLE events ADD COLUMN address TEXT NOT NULL DEFAULT ''`,
    `ALTER TABLE ticket_types ADD COLUMN max_per_order INTEGER NOT NULL DEFAULT 10`,
  ];
  for (const sql of migrations) {
    try {
      await db.execute(sql);
    } catch {
      // Column already exists
    }
  }
  await seedIfEmpty();
  initialized = true;
}

async function seedIfEmpty(): Promise<void> {
  const existingEvents = await db.execute('SELECT COUNT(*) as cnt FROM events');
  const count = Number(existingEvents.rows[0]?.cnt ?? 0);
  if (count > 0) return;

  const now = new Date();
  const iso = (daysOffset: number) => new Date(now.getTime() + daysOffset * 86400_000).toISOString();

  // Platform settings
  await db.execute({
    sql: `INSERT OR IGNORE INTO platform_settings (key, value_json) VALUES (?, ?)`,
    args: ['site_name', JSON.stringify(SITE_NAME)],
  });
  await db.execute({
    sql: `INSERT OR IGNORE INTO platform_settings (key, value_json) VALUES (?, ?)`,
    args: ['countries', JSON.stringify(DEFAULT_COUNTRIES)],
  });
  await db.execute({
    sql: `INSERT OR IGNORE INTO platform_settings (key, value_json) VALUES (?, ?)`,
    args: [
      'legal_texts',
      JSON.stringify({
        company: `${SITE_NAME} Afrique SAS`,
        email: 'support@voteslab.africa',
        phone: '+225 07 00 00 00 00',
        address: 'Plateau, Rue du Commerce, Abidjan, Côte d\'Ivoire',
      }),
    ],
  });

  // Plans (ONLY visible in organizer dashboard and super admin)
  await db.execute({
    sql: `INSERT INTO plans (id, name, commission_bp, fixed_fee, options_json, is_custom, active) VALUES (?, ?, ?, ?, ?, ?, ?)`,
    args: [
      'plan_starter',
      'Starter',
      1200, // 12%
      0,
      JSON.stringify({
        earlyPayout: false,
        maxEvents: 3,
        teamMembers: 2,
        multiStage: false,
        support: 'Standard e-mail & WhatsApp',
      }),
      0,
      1,
    ],
  });
  await db.execute({
    sql: `INSERT INTO plans (id, name, commission_bp, fixed_fee, options_json, is_custom, active) VALUES (?, ?, ?, ?, ?, ?, ?)`,
    args: [
      'plan_pro',
      'Pro',
      850, // 8.5%
      0,
      JSON.stringify({
        earlyPayout: true,
        maxEvents: 25,
        teamMembers: 10,
        multiStage: true,
        support: 'Prioritaire 7j/7 + Anti-fraude avancé',
      }),
      0,
      1,
    ],
  });
  await db.execute({
    sql: `INSERT INTO plans (id, name, commission_bp, fixed_fee, options_json, is_custom, active) VALUES (?, ?, ?, ?, ?, ?, ?)`,
    args: [
      'plan_custom',
      'Sur mesure',
      600, // 6%
      0,
      JSON.stringify({
        earlyPayout: true,
        maxEvents: 999,
        teamMembers: 50,
        multiStage: true,
        support: 'Account manager dédié & API webhook',
      }),
      1,
      1,
    ],
  });

  // Demo organization (owned by first-run claimed admin or demo organizer)
  const orgId = 'org_afrostage';
  await db.execute({
    sql: `INSERT INTO organizations (id, name, logo, country, plan_id, payout_method, payout_account, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    args: [orgId, 'AfroStage Productions', 'AS', 'CI', 'plan_pro', 'wave', '+225 07 48 19 20 31', 'active', iso(-45)],
  });

  const orgId2 = 'org_dakar_mode';
  await db.execute({
    sql: `INSERT INTO organizations (id, name, logo, country, plan_id, payout_method, payout_account, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    args: [orgId2, 'Maison Dakar Mode', 'MD', 'SN', 'plan_starter', 'orange_money', '+221 77 520 11 44', 'active', iso(-30)],
  });

  // 6 Realistic Events across West & Central Africa
  const eventsData = [
    {
      id: 'evt_abidjan_music',
      orgId,
      slug: 'abidjan-music-awards-2026',
      title: 'Abidjan Music Awards 2026',
      description:
        "La grande cérémonie annuelle qui récompense les voix et producteurs qui font vibrer la scène musicale ivoirienne et ouest-africaine. Votez pour vos artistes favoris et réservez vos places au Palais de la Culture.",
      country: 'CI',
      city: 'Abidjan',
      categoryTag: 'Musique & Awards',
      type: 'both',
      status: 'live',
      startsAt: iso(-12),
      endsAt: iso(6),
      cover: '/src/assets/images/event_music_awards_1796410277761.jpg',
      votePrice: 100,
      currency: 'XOF',
      featured: 1,
      stageMode: 'multi_stage',
      currentStage: 'finale',
      juryWeight: 25,
      goal: 60000,
    },
    {
      id: 'evt_dakar_fashion',
      orgId: orgId2,
      slug: 'dakar-couture-week-2026',
      title: 'Dakar Couture Week',
      description:
        "Défilé et prix du jeune créateur ouest-africain. Soutenez les maisons émergentes de Dakar, Bamako et Abidjan et accédez aux défilés du Grand Théâtre.",
      country: 'SN',
      city: 'Dakar',
      categoryTag: 'Mode & Design',
      type: 'both',
      status: 'live',
      startsAt: iso(-8),
      endsAt: iso(11),
      cover: '/src/assets/images/event_fashion_festival_1796410277112.jpg',
      votePrice: 200,
      currency: 'XOF',
      featured: 0,
      stageMode: 'single',
      currentStage: 'finale',
      juryWeight: 0,
      goal: 25000,
    },
    {
      id: 'evt_africa_tech',
      orgId,
      slug: 'africa-digital-innovators-cotonou',
      title: 'Africa Digital Innovators',
      description:
        "Le palmarès des startups fintech, agritech et créateurs numériques francophones. Votez pour le Prix du Public et obtenez votre pass conférence.",
      country: 'BJ',
      city: 'Cotonou',
      categoryTag: 'Tech & Startups',
      type: 'both',
      status: 'live',
      startsAt: iso(-5),
      endsAt: iso(14),
      cover: '/src/assets/images/event_tech_summit_1796410278121.jpg',
      votePrice: 150,
      currency: 'XOF',
      featured: 0,
      stageMode: 'single',
      currentStage: 'finale',
      juryWeight: 30,
      goal: 30000,
    },
    {
      id: 'evt_douala_cinema',
      orgId,
      slug: 'douala-ecrans-dor-2026',
      title: "Douala Écrans d'Or",
      description:
        "Festival du cinéma et des séries d'Afrique centrale. Célébrons les réalisateurs, comédiens et chefs opérateurs de Yaoundé, Douala, Libreville et Kinshasa.",
      country: 'CM',
      city: 'Douala',
      categoryTag: 'Cinéma & Séries',
      type: 'vote',
      status: 'live',
      startsAt: iso(-10),
      endsAt: iso(4),
      cover: '/src/assets/images/hero_awards_stage_1796410276820.jpg',
      votePrice: 200,
      currency: 'XAF',
      featured: 0,
      stageMode: 'single',
      currentStage: 'finale',
      juryWeight: 0,
      goal: 20000,
    },
    {
      id: 'evt_lome_gospel',
      orgId: orgId2,
      slug: 'lome-live-symphony-festival',
      title: 'Lomé Live Symphony',
      description:
        "Une soirée exceptionnelle réunissant chœurs urbains, orchestres live et voix acoustiques au Palais des Congrès de Lomé. Billetterie officielle uniquement.",
      country: 'TG',
      city: 'Lomé',
      categoryTag: 'Concert Live',
      type: 'ticket',
      status: 'upcoming',
      startsAt: iso(9),
      endsAt: iso(10),
      cover: '/src/assets/images/event_music_awards_1796410277761.jpg',
      votePrice: 0,
      currency: 'XOF',
      featured: 0,
      stageMode: 'single',
      currentStage: 'finale',
      juryWeight: 0,
      goal: 5000,
    },
    {
      id: 'evt_ouaga_humour',
      orgId,
      slug: 'ouaga-standup-trophees-2026',
      title: 'Ouaga Stand-Up Trophées',
      description:
        "Édition 2026 clôturée — Découvrez le palmarès final certifié de la nouvelle génération d'humoristes d'Afrique de l'Ouest.",
      country: 'BF',
      city: 'Ouagadougou',
      categoryTag: 'Humour & Scène',
      type: 'vote',
      status: 'ended',
      startsAt: iso(-32),
      endsAt: iso(-2),
      cover: '/src/assets/images/hero_awards_stage_1796410276820.jpg',
      votePrice: 100,
      currency: 'XOF',
      featured: 0,
      stageMode: 'single',
      currentStage: 'finale',
      juryWeight: 0,
      goal: 15000,
    },
  ];

  for (const ev of eventsData) {
    await db.execute({
      sql: `INSERT INTO events (id, organization_id, slug, title, description, country, city, category_tag, type, status, starts_at, ends_at, cover_image, logo_image, accent_choice, vote_price, currency, is_featured, stage_mode, current_stage, jury_weight_pct, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      args: [
        ev.id,
        ev.orgId,
        ev.slug,
        ev.title,
        ev.description,
        ev.country,
        ev.city,
        ev.categoryTag,
        ev.type,
        ev.status,
        ev.startsAt,
        ev.endsAt,
        ev.cover,
        '',
        '#2F5BFF',
        ev.votePrice,
        ev.currency,
        ev.featured,
        ev.stageMode,
        ev.currentStage,
        ev.juryWeight,
        iso(-20),
      ],
    });

    await db.execute({
      sql: `INSERT INTO event_settings (event_id, show_vote_counts, show_percentages, ranking_mode, results_timing, show_total_votes, show_voter_count, show_countdown, show_candidate_media, show_sponsors, show_live_feed, show_participation_gauge, allow_candidate_share, show_vote_price, enable_final_results_page, allow_daily_free_vote, max_votes_per_person, vote_target_goal)
            VALUES (?, 1, 1, 'full', 'live', 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, ?)`,
      args: [ev.id, ev.goal],
    });

    if (ev.votePrice > 0) {
      const packs = [
        { qty: 1, label: 'Vote unitaire' },
        { qty: 5, label: 'Pack Supporter' },
        { qty: 10, label: 'Pack Fan Club' },
        { qty: 25, label: 'Pack Ambassadeur' },
        { qty: 50, label: 'Pack Or' },
        { qty: 100, label: 'Pack Diamant' },
      ];
      for (const p of packs) {
        await db.execute({
          sql: `INSERT INTO vote_packs (id, event_id, quantity, price, label) VALUES (?, ?, ?, ?, ?)`,
          args: [generateId('pack'), ev.id, p.qty, p.qty * ev.votePrice, p.label],
        });
      }
    }
  }

  // Categories & Candidates
  const categoriesAndCandidates = [
    {
      eventId: 'evt_abidjan_music',
      categories: [
        { id: 'cat_ama_1', name: 'Meilleure Voix Féminine', desc: "Artistes féminines s'étant distinguées sur scène et en streaming." },
        { id: 'cat_ama_2', name: 'Révélation Urbaine', desc: 'Nouveaux talents de la scène afro-urbaine.' },
      ],
      candidates: [
        {
          id: 'cand_ama_1',
          catId: 'cat_ama_1',
          num: '01',
          name: 'Aya Konan',
          slug: 'aya-konan',
          code: 'AMA-01',
          phone: '+2250701112233',
          bio: "Auteure-compositrice abidjanaise mêlant soul mandingue et sonorités afro-pop contemporaines. Deux albums salués par la critique.",
          photo: '/src/assets/images/candidate_portrait_a_1796410277264.jpg',
          jury: 88,
          votes: 14250,
        },
        {
          id: 'cand_ama_2',
          catId: 'cat_ama_1',
          num: '02',
          name: 'Mariam Touré',
          slug: 'mariam-toure',
          code: 'AMA-02',
          phone: '+2250702223344',
          bio: 'Chanteuse et percussionniste reconnue pour ses performances live acoustiques à travers toute la sous-région.',
          photo: 'svg:MT',
          jury: 84,
          votes: 11890,
        },
        {
          id: 'cand_ama_3',
          catId: 'cat_ama_1',
          num: '03',
          name: 'Nadia Bamba',
          slug: 'nadia-bamba',
          code: 'AMA-03',
          phone: '+2250703334455',
          bio: 'Voix R&B et afro-soul révélée lors des sessions live de Cocody.',
          photo: 'svg:NB',
          jury: 79,
          votes: 8420,
        },
        {
          id: 'cand_ama_4',
          catId: 'cat_ama_2',
          num: '04',
          name: 'Koffi Yao',
          slug: 'koffi-yao',
          code: 'AMA-04',
          phone: '+2250704445566',
          bio: 'Producteur et interprète fusionnant rythmes zouglou et arrangements électroniques.',
          photo: '/src/assets/images/candidate_portrait_b_1796410277886.jpg',
          jury: 91,
          votes: 13640,
        },
        {
          id: 'cand_ama_5',
          catId: 'cat_ama_2',
          num: '05',
          name: 'Sékou Diallo',
          slug: 'sekou-diallo',
          code: 'AMA-05',
          phone: '+2250705556677',
          bio: 'Rappeur mélodiste originaire de Bouaké, 12 millions de streams cette année.',
          photo: 'svg:SD',
          jury: 82,
          votes: 9310,
        },
      ],
    },
    {
      eventId: 'evt_dakar_fashion',
      categories: [
        { id: 'cat_dcw_1', name: 'Jeune Créateur Couture', desc: 'Collections capsules valorisant les textiles ouest-africains.' },
      ],
      candidates: [
        {
          id: 'cand_dcw_1',
          catId: 'cat_dcw_1',
          num: '01',
          name: 'Fatou Ndiaye',
          slug: 'fatou-ndiaye',
          code: 'DCW-01',
          phone: '+221770112233',
          bio: 'Fondatrice de l’atelier Goree Loom, spécialiste du tissage manjak architectural.',
          photo: '/src/assets/images/candidate_portrait_a_1796410277264.jpg',
          jury: 0,
          votes: 6840,
        },
        {
          id: 'cand_dcw_2',
          catId: 'cat_dcw_1',
          num: '02',
          name: 'Moussa Fall',
          slug: 'moussa-fall',
          code: 'DCW-02',
          phone: '+221770445566',
          bio: 'Tailleur contemporain revisitant le grand boubou en coupes minimalistes.',
          photo: '/src/assets/images/candidate_portrait_b_1796410277886.jpg',
          jury: 0,
          votes: 5920,
        },
        {
          id: 'cand_dcw_3',
          catId: 'cat_dcw_1',
          num: '03',
          name: 'Aminata Sarr',
          slug: 'aminata-sarr',
          code: 'DCW-03',
          phone: '+221770778899',
          bio: 'Créatrice d’accessoires en cuir végétal et teintures indigo naturelles.',
          photo: 'svg:AS',
          jury: 0,
          votes: 4110,
        },
      ],
    },
    {
      eventId: 'evt_africa_tech',
      categories: [
        { id: 'cat_adi_1', name: 'Startup Impact de l’Année', desc: 'Solutions technologiques à fort impact local.' },
      ],
      candidates: [
        {
          id: 'cand_adi_1',
          catId: 'cat_adi_1',
          num: '01',
          name: 'KoraPay Agri',
          slug: 'korapay-agri',
          code: 'ADI-01',
          phone: '+22997001122',
          bio: 'Plateforme de micro-financement et traçabilité pour coopératives d’anacarde au Bénin.',
          photo: '/src/assets/images/candidate_portrait_b_1796410277886.jpg',
          jury: 90,
          votes: 7450,
        },
        {
          id: 'cand_adi_2',
          catId: 'cat_adi_1',
          num: '02',
          name: 'SanteMobile',
          slug: 'santemobile',
          code: 'ADI-02',
          phone: '+22997003344',
          bio: 'Télémédecine et carnet vaccinal numérique fonctionnant même hors connexion.',
          photo: '/src/assets/images/candidate_portrait_a_1796410277264.jpg',
          jury: 87,
          votes: 6910,
        },
      ],
    },
    {
      eventId: 'evt_douala_cinema',
      categories: [
        { id: 'cat_deo_1', name: 'Meilleur Court-Métrage', desc: 'Sélection officielle Afrique centrale.' },
      ],
      candidates: [
        {
          id: 'cand_deo_1',
          catId: 'cat_deo_1',
          num: '01',
          name: 'Brice Mbarga',
          slug: 'brice-mbarga',
          code: 'DEO-01',
          phone: '+237677001122',
          bio: "Réalisateur de « La Pluie sur le Wouri », sélectionné à Yaoundé et Ouagadougou.",
          photo: '/src/assets/images/candidate_portrait_b_1796410277886.jpg',
          jury: 0,
          votes: 5230,
        },
        {
          id: 'cand_deo_2',
          catId: 'cat_deo_1',
          num: '02',
          name: 'Clarisse Nguema',
          slug: 'clarisse-nguema',
          code: 'DEO-02',
          phone: '+237677003344',
          bio: 'Cinéaste documentaire explorant les mémoires urbaines de Douala.',
          photo: '/src/assets/images/candidate_portrait_a_1796410277264.jpg',
          jury: 0,
          votes: 4880,
        },
      ],
    },
    {
      eventId: 'evt_ouaga_humour',
      categories: [
        { id: 'cat_ost_1', name: 'Grand Prix Stand-Up', desc: 'Palmarès final certifié.' },
      ],
      candidates: [
        {
          id: 'cand_ost_1',
          catId: 'cat_ost_1',
          num: '01',
          name: 'Issouf Ouédraogo',
          slug: 'issouf-ouedraogo',
          code: 'OST-01',
          phone: '+22670001122',
          bio: 'Lauréat du Grand Prix 2026 avec son spectacle « Quartier Libre ».',
          photo: '/src/assets/images/candidate_portrait_b_1796410277886.jpg',
          jury: 0,
          votes: 8940,
        },
        {
          id: 'cand_ost_2',
          catId: 'cat_ost_1',
          num: '02',
          name: 'Ramatou Kaboré',
          slug: 'ramatou-kabore',
          code: 'OST-02',
          phone: '+22670003344',
          bio: 'Finaliste acclamée pour son humour incisif sur la vie quotidienne.',
          photo: '/src/assets/images/candidate_portrait_a_1796410277264.jpg',
          jury: 0,
          votes: 6120,
        },
      ],
    },
  ];

  for (const block of categoriesAndCandidates) {
    let sort = 1;
    for (const c of block.categories) {
      await db.execute({
        sql: `INSERT INTO categories (id, event_id, name, description, sort_order) VALUES (?, ?, ?, ?, ?)`,
        args: [c.id, block.eventId, c.name, c.desc, sort++],
      });
    }
    for (const cand of block.candidates) {
      await db.execute({
        sql: `INSERT INTO candidates (id, event_id, category_id, number, name, bio, photo, video_url, slug, nominee_code, nominee_phone, jury_score, stage, active)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'finale', 1)`,
        args: [
          cand.id,
          block.eventId,
          cand.catId,
          cand.num,
          cand.name,
          cand.bio,
          cand.photo,
          '',
          cand.slug,
          cand.code,
          cand.phone,
          cand.jury,
        ],
      });

      // Seed baseline verified votes & ledger entries so charts & analytics are rich
      const orderId = generateId('ord_seed');
      const votePrice = eventsData.find((e) => e.id === block.eventId)?.votePrice || 100;
      const gross = cand.votes * votePrice;
      const fee = Math.round(gross * 0.025);
      const comm = Math.round(gross * 0.085);
      const net = gross - fee - comm;
      const currency = eventsData.find((e) => e.id === block.eventId)?.currency || 'XOF';
      const country = eventsData.find((e) => e.id === block.eventId)?.country || 'CI';

      await db.execute({
        sql: `INSERT INTO orders (id, event_id, type, amount, currency, status, phone, email, buyer_name, payment_method, aggregator_ref, idempotency_key, created_at, paid_at)
              VALUES (?, ?, 'vote', ?, ?, 'paid', ?, '', 'Supporters vérifiés', 'wave', ?, ?, ?, ?)`,
        args: [
          orderId,
          block.eventId,
          gross,
          currency,
          '+2250700000001',
          `SEED-${cand.code}`,
          `seed_idem_${cand.id}`,
          iso(-4),
          iso(-4),
        ],
      });

      await db.execute({
        sql: `INSERT INTO votes (id, order_id, event_id, candidate_id, quantity, source, anonymized_fingerprint, phone_hash, country, flagged, cancelled, created_at)
              VALUES (?, ?, ?, ?, ?, 'paid', ?, ?, ?, 0, 0, ?)`,
        args: [
          generateId('vote'),
          orderId,
          block.eventId,
          cand.id,
          cand.votes,
          hashFingerprint(`seed_${cand.id}`),
          hashFingerprint(cand.phone),
          country,
          iso(-3),
        ],
      });

      await db.execute({
        sql: `INSERT INTO transactions_ledger (id, order_id, organization_id, gross_amount, payment_fee, platform_commission, organizer_net, currency, created_at)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        args: [
          generateId('ldg'),
          orderId,
          eventsData.find((e) => e.id === block.eventId)?.orgId || orgId,
          gross,
          fee,
          comm,
          net,
          currency,
          iso(-3),
        ],
      });
    }
  }

  // Ticket Types for events with ticketing
  const ticketSeed = [
    {
      id: 'tt_ama_std',
      eventId: 'evt_abidjan_music',
      name: 'Pass Grand Public',
      desc: 'Accès tribune générale au Palais de la Culture + programme officiel.',
      price: 10000,
      stock: 500,
      sold: 184,
    },
    {
      id: 'tt_ama_vip',
      eventId: 'evt_abidjan_music',
      name: 'Pass VIP Salon Or',
      desc: 'Tapis rouge, places réservées premier rang et cocktail backstage.',
      price: 35000,
      stock: 100,
      sold: 62,
    },
    {
      id: 'tt_dcw_front',
      eventId: 'evt_dakar_fashion',
      name: 'Pass Défilé Soirée',
      desc: 'Accès au grand défilé de clôture et exposition créateurs.',
      price: 15000,
      stock: 250,
      sold: 95,
    },
    {
      id: 'tt_adi_pass',
      eventId: 'evt_africa_tech',
      name: 'Pass Conférence 2 jours',
      desc: 'Accès plénières, village startups et cérémonie de remise des prix.',
      price: 20000,
      stock: 300,
      sold: 112,
    },
    {
      id: 'tt_lome_std',
      eventId: 'evt_lome_gospel',
      name: 'Entrée Classique',
      desc: 'Place assise numérotée dans la nef principale.',
      price: 5000,
      stock: 800,
      sold: 210,
    },
    {
      id: 'tt_lome_vip',
      eventId: 'evt_lome_gospel',
      name: 'Loge Prestige',
      desc: 'Accueil dédié, placement central et accès rencontre artistes.',
      price: 25000,
      stock: 80,
      sold: 28,
    },
  ];

  for (const tt of ticketSeed) {
    await db.execute({
      sql: `INSERT INTO ticket_types (id, event_id, name, description, price, stock, sold_count, sales_start, sales_end)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      args: [tt.id, tt.eventId, tt.name, tt.desc, tt.price, tt.stock, tt.sold, iso(-20), iso(20)],
    });
  }

  // Seed one sample valid digital ticket so anyone can test /verifier or /billet/VL-DEMO-2026 right away!
  const sampleTicketCode = 'VL-DEMO-2026';
  const sampleSig = signTicketCode(sampleTicketCode, 'evt_abidjan_music');
  const sampleOrderId = 'ord_ticket_demo';
  await db.execute({
    sql: `INSERT INTO orders (id, event_id, type, amount, currency, status, phone, email, buyer_name, payment_method, aggregator_ref, idempotency_key, created_at, paid_at)
          VALUES (?, 'evt_abidjan_music', 'ticket', 35000, 'XOF', 'paid', '+2250708091011', 'amina.k@exemple.ci', 'Amina Kouassi', 'wave', 'WAVE-DEMO-881', 'idem_ticket_demo', ?, ?)`,
    args: [sampleOrderId, iso(-2), iso(-2)],
  });
  await db.execute({
    sql: `INSERT INTO tickets (id, order_id, event_id, ticket_type_id, code, signature, buyer_name, buyer_phone, buyer_email, status, created_at)
          VALUES ('tkt_demo_1', ?, 'evt_abidjan_music', 'tt_ama_vip', ?, ?, 'Amina Kouassi', '+2250708091011', 'amina.k@exemple.ci', 'valid', ?)`,
    args: [sampleOrderId, sampleTicketCode, sampleSig, iso(-2)],
  });

  // Promo codes
  await db.execute({
    sql: `INSERT INTO promo_codes (id, event_id, code, discount_pct, max_uses, used_count, active) VALUES (?, ?, ?, ?, ?, ?, ?)`,
    args: ['promo_ama15', 'evt_abidjan_music', 'ABIDJAN15', 15, 200, 14, 1],
  });
  await db.execute({
    sql: `INSERT INTO promo_codes (id, event_id, code, discount_pct, max_uses, used_count, active) VALUES (?, ?, ?, ?, ?, ?, ?)`,
    args: ['promo_dakar10', 'evt_dakar_fashion', 'DAKAR10', 10, 150, 7, 1],
  });

  // Sponsors
  const sponsorsData = [
    { eventId: 'evt_abidjan_music', name: 'Ivoire Telecom', logo: 'IT', tier: 'Sponsor Officiel' },
    { eventId: 'evt_abidjan_music', name: 'Banque Atlantique', logo: 'BA', tier: 'Partenaire Gold' },
    { eventId: 'evt_abidjan_music', name: 'Studio Lagune', logo: 'SL', tier: 'Partenaire Média' },
    { eventId: 'evt_dakar_fashion', name: 'Atelier Teranga', logo: 'AT', tier: 'Partenaire Principal' },
    { eventId: 'evt_africa_tech', name: 'Cotonou Hub', logo: 'CH', tier: 'Partenaire Tech' },
  ];
  for (const s of sponsorsData) {
    await db.execute({
      sql: `INSERT INTO sponsors (id, event_id, name, logo_text, link, tier) VALUES (?, ?, ?, ?, ?, ?)`,
      args: [generateId('sp'), s.eventId, s.name, s.logo, 'https://voteslab.africa', s.tier],
    });
  }

  // Payouts history
  await db.execute({
    sql: `INSERT INTO payouts (id, organization_id, amount, currency, status, method, account_details, reference, requested_at, paid_at)
          VALUES (?, ?, ?, 'XOF', 'paid', 'wave', '+225 07 48 19 20 31', 'PAY-WV-90214', ?, ?)`,
    args: ['pay_seed_1', orgId, 1850000, iso(-10), iso(-9)],
  });
  await db.execute({
    sql: `INSERT INTO payouts (id, organization_id, amount, currency, status, method, account_details, reference, requested_at, paid_at)
          VALUES (?, ?, ?, 'XOF', 'pending', 'wave', '+225 07 48 19 20 31', '', ?, NULL)`,
    args: ['pay_seed_2', orgId, 740000, iso(-1)],
  });

  // Blog posts
  const posts = [
    {
      id: 'post_1',
      slug: 'organiser-vote-mobile-money-transparent',
      title: 'Comment garantir un vote en ligne transparent avec Mobile Money',
      excerpt: 'Validation par webhook signé, limitation des doublons et contrôle en temps réel : les standards techniques qui rassurent public et sponsors.',
      category: 'Transparence',
      published_at: iso(-7),
      read_time: '4 min',
    },
    {
      id: 'post_2',
      slug: 'billetterie-qr-code-anti-fraude-ceremonies',
      title: 'Zéro faux billet à l’entrée : le QR code signé cryptographiquement',
      excerpt: 'Pourquoi un simple numéro ne suffit plus et comment le mode scan multi-appareils fluidifie l’accueil de 2 000 invités.',
      category: 'Billetterie',
      published_at: iso(-14),
      read_time: '3 min',
    },
    {
      id: 'post_3',
      slug: 'mobiliser-communautes-nomines-cartes-partage',
      title: 'Aider vos nominés à mobiliser leur communauté sur WhatsApp',
      excerpt: 'Visuels générés automatiquement, liens courts et suivi nominé : multiplier par 3 la portée organique de votre concours.',
      category: 'Croissance',
      published_at: iso(-21),
      read_time: '5 min',
    },
  ];
  for (const p of posts) {
    await db.execute({
      sql: `INSERT INTO blog_posts (id, slug, title, excerpt, category, published_at, read_time) VALUES (?, ?, ?, ?, ?, ?, ?)`,
      args: [p.id, p.slug, p.title, p.excerpt, p.category, p.published_at, p.read_time],
    });
  }

  // Initial audit log
  await db.execute({
    sql: `INSERT INTO audit_logs (id, actor, action, target, details_json, created_at) VALUES (?, ?, ?, ?, ?, ?)`,
    args: [
      generateId('aud'),
      'Système VotesLab',
      'INITIALISATION_BASE',
      'platform',
      JSON.stringify({ eventsSeeded: eventsData.length }),
      iso(-1),
    ],
  });
}
