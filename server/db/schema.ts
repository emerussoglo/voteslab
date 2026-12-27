import {
  index,
  integer,
  primaryKey,
  sqliteTable,
  text,
  uniqueIndex,
} from 'drizzle-orm/sqlite-core';

export const users = sqliteTable('users', {
  id: text('id').primaryKey(),
  email: text('email').notNull().unique(),
  phone: text('phone'),
  name: text('name').notNull(),
  country: text('country').notNull().default('BJ'),
  passwordHash: text('password_hash').notNull(),
  platformRole: text('platform_role').notNull().default('organizer'),
  status: text('status').notNull().default('active'),
  twoFactorEnabled: integer('two_factor_enabled').notNull().default(0),
  createdAt: text('created_at').notNull(),
  lastLoginAt: text('last_login_at'),
});

export const plans = sqliteTable('plans', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  commissionBp: integer('commission_bp').notNull(),
  fixedFee: integer('fixed_fee').notNull().default(0),
  optionsJson: text('options_json').notNull().default('{}'),
  isCustom: integer('is_custom').notNull().default(0),
  active: integer('active').notNull().default(1),
});

export const organizations = sqliteTable('organizations', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  slug: text('slug').notNull().default(''),
  logo: text('logo'),
  country: text('country').notNull().default('BJ'),
  planId: text('plan_id').notNull(),
  payoutMethod: text('payout_method').default('wave'),
  payoutAccount: text('payout_account').default(''),
  payoutCountry: text('payout_country').notNull().default(''),
  payoutHolderName: text('payout_holder_name').notNull().default(''),
  kycStatus: text('kyc_status').notNull().default('unverified'),
  kycDataJson: text('kyc_data_json').notNull().default('{}'),
  status: text('status').notNull().default('active'),
  createdAt: text('created_at').notNull(),
}, (table) => [uniqueIndex('idx_organizations_slug').on(table.slug)]);

export const kycRequests = sqliteTable(
  'kyc_requests',
  {
    id: text('id').primaryKey(),
    userId: text('user_id').notNull(),
    status: text('status').notNull().default('en_attente'),
    documentType: text('document_type').notNull(),
    fullName: text('full_name').notNull(),
    country: text('country').notNull(),
    phone: text('phone').notNull(),
    rectoKey: text('recto_key').notNull(),
    versoKey: text('verso_key').notNull(),
    selfieKey: text('selfie_key').notNull(),
    proofKey: text('proof_key'),
    rejectionReason: text('rejection_reason'),
    requestedAt: text('requested_at').notNull(),
    decidedAt: text('decided_at'),
    decidedBy: text('decided_by'),
  },
  (table) => [
    index('idx_kyc_requests_user_requested').on(table.userId, table.requestedAt),
    index('idx_kyc_requests_status_requested').on(table.status, table.requestedAt),
  ],
);

export const organizationMembers = sqliteTable(
  'organization_members',
  {
    organizationId: text('organization_id').notNull(),
    userId: text('user_id').notNull(),
    role: text('role').notNull().default('owner'),
  },
  (table) => [primaryKey({ columns: [table.organizationId, table.userId] })],
);

export const events = sqliteTable(
  'events',
  {
    id: text('id').primaryKey(),
    organizationId: text('organization_id').notNull(),
    slug: text('slug').notNull().unique(),
    title: text('title').notNull(),
    description: text('description').notNull(),
    country: text('country').notNull(),
    city: text('city').notNull(),
    categoryTag: text('category_tag').notNull(),
    type: text('type').notNull().default('both'),
    status: text('status').notNull().default('live'),
    rejectionReason: text('rejection_reason'),
    reviewedAt: text('reviewed_at'),
    reviewedBy: text('reviewed_by'),
    startsAt: text('starts_at').notNull(),
    endsAt: text('ends_at').notNull(),
    coverImage: text('cover_image').notNull(),
    logoImage: text('logo_image'),
    accentChoice: text('accent_choice').notNull().default('#2F5BFF'),
    votePrice: integer('vote_price').notNull().default(100),
    currency: text('currency').notNull().default('XOF'),
    isFeatured: integer('is_featured').notNull().default(0),
    stageMode: text('stage_mode').notNull().default('single'),
    currentStage: text('current_stage').notNull().default('finale'),
    juryWeightPct: integer('jury_weight_pct').notNull().default(0),
    visibility: text('visibility').notNull().default('public'),
    voteMode: text('vote_mode').notNull().default('paid'),
    rulesText: text('rules_text').notNull().default(''),
    venue: text('venue').notNull().default(''),
    address: text('address').notNull().default(''),
    createdAt: text('created_at').notNull(),
    badgeEnabled: integer('badge_enabled').notNull().default(0),
  },
  (table) => [index('idx_events_slug').on(table.slug)],
);

export const donationCampaigns = sqliteTable('donation_campaigns', {
  id: text('id').primaryKey(),
  eventId: text('event_id').notNull().unique(),
  goalAmount: integer('goal_amount'),
  suggestedAmountsJson: text('suggested_amounts_json').notNull().default('[]'),
  allowCustomAmount: integer('allow_custom_amount').notNull().default(1),
});

export const donations = sqliteTable(
  'donations',
  {
    id: text('id').primaryKey(),
    orderId: text('order_id').notNull().unique(),
    eventId: text('event_id').notNull(),
    donorName: text('donor_name').notNull(),
    donorPhone: text('donor_phone').notNull(),
    donorEmail: text('donor_email').notNull().default(''),
    anonymous: integer('anonymous').notNull().default(0),
    amount: integer('amount').notNull(),
    currency: text('currency').notNull(),
    createdAt: text('created_at').notNull(),
  },
  (table) => [
    index('idx_donations_event_created').on(table.eventId, table.createdAt),
  ],
);

export const eventSettings = sqliteTable('event_settings', {
  eventId: text('event_id').primaryKey(),
  showVoteCounts: integer('show_vote_counts').notNull().default(1),
  showPercentages: integer('show_percentages').notNull().default(1),
  rankingMode: text('ranking_mode').notNull().default('full'),
  resultsTiming: text('results_timing').notNull().default('live'),
  showTotalVotes: integer('show_total_votes').notNull().default(1),
  showVoterCount: integer('show_voter_count').notNull().default(1),
  showCountdown: integer('show_countdown').notNull().default(1),
  showCandidateMedia: integer('show_candidate_media').notNull().default(1),
  showSponsors: integer('show_sponsors').notNull().default(1),
  showLiveFeed: integer('show_live_feed').notNull().default(1),
  showParticipationGauge: integer('show_participation_gauge').notNull().default(1),
  allowCandidateShare: integer('allow_candidate_share').notNull().default(1),
  showVotePrice: integer('show_vote_price').notNull().default(1),
  enableFinalResultsPage: integer('enable_final_results_page').notNull().default(1),
  allowDailyFreeVote: integer('allow_daily_free_vote').notNull().default(1),
  maxVotesPerPerson: integer('max_votes_per_person').notNull().default(0),
  voteTargetGoal: integer('vote_target_goal').notNull().default(10000),
});

export const categories = sqliteTable('categories', {
  id: text('id').primaryKey(),
  eventId: text('event_id').notNull(),
  name: text('name').notNull(),
  description: text('description').notNull().default(''),
  sortOrder: integer('sort_order').notNull().default(1),
});

export const candidates = sqliteTable(
  'candidates',
  {
    id: text('id').primaryKey(),
    eventId: text('event_id').notNull(),
    categoryId: text('category_id').notNull(),
    number: text('number').notNull(),
    name: text('name').notNull(),
    bio: text('bio').notNull().default(''),
    photo: text('photo').notNull(),
    videoUrl: text('video_url').default(''),
    slug: text('slug').notNull(),
    nomineeCode: text('nominee_code').notNull(),
    nomineePhone: text('nominee_phone').default(''),
    juryScore: integer('jury_score').notNull().default(0),
    stage: text('stage').notNull().default('finale'),
    active: integer('active').notNull().default(1),
  },
  (table) => [index('idx_candidates_event_id').on(table.eventId)],
);

export const votePacks = sqliteTable('vote_packs', {
  id: text('id').primaryKey(),
  eventId: text('event_id').notNull(),
  quantity: integer('quantity').notNull(),
  price: integer('price').notNull(),
  label: text('label').notNull().default(''),
});

export const orders = sqliteTable('orders', {
  id: text('id').primaryKey(),
  eventId: text('event_id').notNull(),
  type: text('type').notNull(),
  amount: integer('amount').notNull(),
  currency: text('currency').notNull().default('XOF'),
  status: text('status').notNull().default('pending'),
  phone: text('phone').notNull(),
  email: text('email').default(''),
  buyerName: text('buyer_name').default(''),
  paymentMethod: text('payment_method').notNull(),
  aggregatorRef: text('aggregator_ref').notNull(),
  idempotencyKey: text('idempotency_key').notNull().unique(),
  promoCode: text('promo_code').default(''),
  discountAmount: integer('discount_amount').notNull().default(0),
  metadataJson: text('metadata_json').notNull().default('{}'),
  paymentProvider: text('payment_provider').notNull().default('sandbox'),
  saspayCheckoutSessionId: text('saspay_checkout_session_id'),
  saspayCheckoutSlug: text('saspay_checkout_slug'),
  saspayCheckoutUrl: text('saspay_checkout_url'),
  saspayTransactionId: text('saspay_transaction_id'),
  saspayReference: text('saspay_reference'),
  saspayStatus: text('saspay_status'),
  saspayLastCheckedAt: text('saspay_last_checked_at'),
  createdAt: text('created_at').notNull(),
  paidAt: text('paid_at'),
}, (table) => [
  index('idx_orders_status').on(table.status),
  uniqueIndex('idx_orders_saspay_transaction_id').on(table.saspayTransactionId),
]);

export const votes = sqliteTable(
  'votes',
  {
    id: text('id').primaryKey(),
    orderId: text('order_id').notNull(),
    eventId: text('event_id').notNull(),
    candidateId: text('candidate_id').notNull(),
    quantity: integer('quantity').notNull(),
    source: text('source').notNull().default('paid'),
    anonymizedFingerprint: text('anonymized_fingerprint').notNull(),
    phoneHash: text('phone_hash').notNull(),
    country: text('country').notNull().default('BJ'),
    flagged: integer('flagged').notNull().default(0),
    cancelled: integer('cancelled').notNull().default(0),
    createdAt: text('created_at').notNull(),
  },
  (table) => [
    index('idx_votes_candidate_id').on(table.candidateId),
    index('idx_votes_event_id').on(table.eventId),
  ],
);

export const freeVotes = sqliteTable(
  'free_votes',
  {
    id: text('id').primaryKey(),
    eventId: text('event_id').notNull(),
    candidateId: text('candidate_id').notNull(),
    fingerprint: text('fingerprint').notNull(),
    day: text('day').notNull(),
    createdAt: text('created_at').notNull(),
  },
  (table) => [uniqueIndex('free_votes_event_fingerprint_day_idx').on(table.eventId, table.fingerprint, table.day)],
);

export const ticketTypes = sqliteTable('ticket_types', {
  id: text('id').primaryKey(),
  eventId: text('event_id').notNull(),
  name: text('name').notNull(),
  description: text('description').notNull().default(''),
  price: integer('price').notNull(),
  stock: integer('stock').notNull(),
  soldCount: integer('sold_count').notNull().default(0),
  salesStart: text('sales_start').notNull(),
  salesEnd: text('sales_end').notNull(),
  maxPerOrder: integer('max_per_order').notNull().default(10),
});

export const tickets = sqliteTable(
  'tickets',
  {
    id: text('id').primaryKey(),
    orderId: text('order_id').notNull(),
    eventId: text('event_id').notNull(),
    ticketTypeId: text('ticket_type_id').notNull(),
    code: text('code').notNull().unique(),
    signature: text('signature').notNull(),
    buyerName: text('buyer_name').notNull(),
    buyerPhone: text('buyer_phone').notNull(),
    buyerEmail: text('buyer_email').default(''),
    status: text('status').notNull().default('valid'),
    usedAt: text('used_at'),
    scannedBy: text('scanned_by'),
    transferredToPhone: text('transferred_to_phone'),
    createdAt: text('created_at').notNull(),
  },
  (table) => [index('idx_tickets_code').on(table.code)],
);

export const promoCodes = sqliteTable('promo_codes', {
  id: text('id').primaryKey(),
  eventId: text('event_id').notNull(),
  code: text('code').notNull(),
  discountPct: integer('discount_pct').notNull(),
  maxUses: integer('max_uses').notNull().default(100),
  usedCount: integer('used_count').notNull().default(0),
  active: integer('active').notNull().default(1),
});

export const sponsors = sqliteTable('sponsors', {
  id: text('id').primaryKey(),
  eventId: text('event_id').notNull(),
  name: text('name').notNull(),
  logoText: text('logo_text').notNull(),
  link: text('link').default(''),
  tier: text('tier').notNull().default('Partenaire'),
});

export const payouts = sqliteTable('payouts', {
  id: text('id').primaryKey(),
  organizationId: text('organization_id').notNull(),
  amount: integer('amount').notNull(),
  currency: text('currency').notNull().default('XOF'),
  status: text('status').notNull().default('pending'),
  method: text('method').notNull(),
  accountDetails: text('account_details').notNull(),
  payoutCountry: text('payout_country').notNull().default(''),
  accountHolder: text('account_holder').notNull().default(''),
  voteAmount: integer('vote_amount').notNull().default(0),
  ticketAmount: integer('ticket_amount').notNull().default(0),
  donationAmount: integer('donation_amount').notNull().default(0),
  commissionAmount: integer('commission_amount').notNull().default(0),
  commissionCalculated: integer('commission_calculated').notNull().default(0),
  netAmount: integer('net_amount').notNull().default(0),
  reference: text('reference').default(''),
  requestedAt: text('requested_at').notNull(),
  paidAt: text('paid_at'),
});

export const transactionsLedger = sqliteTable('transactions_ledger', {
  id: text('id').primaryKey(),
  orderId: text('order_id').notNull().unique(),
  organizationId: text('organization_id').notNull(),
  grossAmount: integer('gross_amount').notNull(),
  paymentFee: integer('payment_fee').notNull(),
  platformCommission: integer('platform_commission').notNull(),
  commissionCalculated: integer('commission_calculated').notNull().default(0),
  organizerNet: integer('organizer_net').notNull(),
  paymentProvider: text('payment_provider').notNull().default('sandbox'),
  saspayAmount: text('saspay_amount'),
  saspayFee: text('saspay_fee'),
  saspayCharged: text('saspay_charged'),
  saspayNetAmount: text('saspay_net_amount'),
  saspayFeeChargeMode: text('saspay_fee_charge_mode'),
  currency: text('currency').notNull().default('XOF'),
  createdAt: text('created_at').notNull(),
});

export const saspayWebhookEvents = sqliteTable(
  'saspay_webhook_events',
  {
    id: text('id').primaryKey(),
    transactionId: text('transaction_id').notNull(),
    reference: text('reference').notNull(),
    event: text('event').notNull(),
    amount: text('amount'),
    fee: text('fee'),
    charged: text('charged'),
    netAmount: text('net_amount'),
    feeChargeMode: text('fee_charge_mode'),
    currency: text('currency'),
    receivedAt: text('received_at').notNull(),
    processedAt: text('processed_at'),
  },
  (table) => [
    uniqueIndex('idx_saspay_webhook_events_transaction_event').on(table.transactionId, table.event),
    index('idx_saspay_webhook_events_pending').on(table.processedAt),
  ],
);

export const auditLogs = sqliteTable('audit_logs', {
  id: text('id').primaryKey(),
  actor: text('actor').notNull(),
  action: text('action').notNull(),
  target: text('target').notNull(),
  detailsJson: text('details_json').notNull().default('{}'),
  createdAt: text('created_at').notNull(),
});

export const notifications = sqliteTable('notifications', {
  id: text('id').primaryKey(),
  userId: text('user_id'),
  type: text('type'),
  title: text('title'),
  message: text('message'),
  link: text('link'),
  readAt: text('read_at'),
  lu: integer('lu').notNull().default(0),
  groupKey: text('group_key'),
  itemCount: integer('item_count').notNull().default(1),
  windowStartedAt: text('window_started_at'),
  recipient: text('recipient').notNull(),
  channel: text('channel').notNull(),
  template: text('template').notNull(),
  payloadJson: text('payload_json').notNull().default('{}'),
  status: text('status').notNull().default('sent'),
  createdAt: text('created_at').notNull(),
});

export const authSessions = sqliteTable('auth_sessions', {
  id: text('id').primaryKey(),
  userId: text('user_id').notNull(),
  expiresAt: text('expires_at').notNull(),
  lastActivityAt: text('last_activity_at').notNull(),
  revokedAt: text('revoked_at'),
  createdAt: text('created_at').notNull(),
});

export const passwordResetCodes = sqliteTable(
  'password_reset_codes',
  {
    id: text('id').primaryKey(),
    userId: text('user_id'),
    emailHash: text('email_hash').notNull(),
    ipHash: text('ip_hash').notNull(),
    codeHash: text('code_hash'),
    expiresAt: text('expires_at').notNull(),
    attempts: integer('attempts').notNull().default(0),
    createdAt: text('created_at').notNull(),
    usedAt: text('used_at'),
  },
  (table) => [
    index('idx_password_reset_email_created').on(table.emailHash, table.createdAt),
    index('idx_password_reset_ip_created').on(table.ipHash, table.createdAt),
  ],
);

export const eventCollaboratorInvitations = sqliteTable(
  'event_collaborator_invitations',
  {
    id: text('id').primaryKey(),
    eventId: text('event_id').notNull(),
    email: text('email').notNull(),
    role: text('role').notNull(),
    addedBy: text('added_by').notNull(),
    createdAt: text('created_at').notNull(),
    acceptedBy: text('accepted_by'),
    acceptedAt: text('accepted_at'),
  },
  (table) => [uniqueIndex('idx_event_collaborator_invites_event_email').on(table.eventId, table.email)],
);

export const notificationEmailQueue = sqliteTable('notification_email_queue', {
  id: text('id').primaryKey(),
  userId: text('user_id').notNull(),
  recipientEmail: text('recipient_email').notNull(),
  eventId: text('event_id').notNull(),
  groupKey: text('group_key').notNull(),
  title: text('title').notNull(),
  itemsJson: text('items_json').notNull().default('[]'),
  itemCount: integer('item_count').notNull().default(0),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
  sendAfter: text('send_after'),
  sentAt: text('sent_at'),
});

export const eventCollaborators = sqliteTable(
  'event_collaborators',
  {
    id: text('id').primaryKey(),
    eventId: text('event_id').notNull(),
    userId: text('user_id').notNull(),
    role: text('role').notNull(),
    addedBy: text('added_by').notNull(),
    status: text('status').notNull().default('active'),
    createdAt: text('created_at').notNull(),
    revokedAt: text('revoked_at'),
  },
  (table) => [
    uniqueIndex('idx_event_collaborators_event_user').on(table.eventId, table.userId),
    index('idx_event_collaborators_user_status').on(table.userId, table.status),
  ],
);

export const platformSettings = sqliteTable('platform_settings', {
  key: text('key').primaryKey(),
  valueJson: text('value_json').notNull(),
});

export const schemaMigrations = sqliteTable('schema_migrations', {
  name: text('name').primaryKey(),
  appliedAt: text('applied_at').notNull(),
});

export const blogPosts = sqliteTable('blog_posts', {
  id: text('id').primaryKey(),
  slug: text('slug').notNull().unique(),
  title: text('title').notNull(),
  excerpt: text('excerpt').notNull(),
  category: text('category').notNull(),
  publishedAt: text('published_at').notNull(),
  readTime: text('read_time').notNull(),
});

export const eventVisits = sqliteTable(
  'event_visits',
  {
    id: text('id').primaryKey(),
    eventId: text('event_id').notNull(),
    visitorHash: text('visitor_hash').notNull(),
    source: text('source').notNull().default('Accès direct'),
    country: text('country').notNull().default('BJ'),
    device: text('device').notNull().default('Mobile'),
    createdAt: text('created_at').notNull(),
  },
  (table) => [index('idx_visits_event_id').on(table.eventId)],
);
