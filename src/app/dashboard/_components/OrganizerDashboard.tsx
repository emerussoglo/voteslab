import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { apiFetch, withMinDelay } from '../../../lib/api';
import { formatDateShort, formatMoney, formatNumber, statusLabel } from '../../../lib/format';
import { CountryFlag } from '../../../components/CountryFlag';
import { TicketEventFormPage, VoteFormPage } from './DashboardEditors';
import { EventManagerPanel } from './EventManagerPanel';
import { TicketScannerPage } from './TicketScannerPage';
import { DonationCampaignsPanel } from './DonationCampaignsPanel';
import { Icon, type IconName } from '../../../components/Icons';
import { PegtopLoader } from '../../../components/PegtopLoader';
import type { AppConfig } from '../../../components/PublicLayout';
import { uploadPrivateKycFile } from '../../../lib/upload';
import { useDashboardUser } from '../DashboardUserContext';
import { downloadPdfReport } from '@/lib/pdf-export';

interface DashboardNotification {
  id: string;
  title: string;
  message: string;
  type: 'info' | 'success' | 'warn';
  createdAt: string;
  read?: boolean;
  link?: string;
  persisted?: boolean;
}

interface TeamEventSummary {
  id: string;
  title: string;
  type: string;
  status: string;
  role: 'scanner' | 'gestionnaire';
}

interface DashboardOrder {
  id: string;
  event_title: string;
  event_type: string;
  type: string;
  amount: number;
  customer_paid_amount: number;
  currency: string;
  status: string;
  payment_method: string;
  buyer_name: string;
  email: string;
  phone: string;
  aggregator_ref: string;
  created_at: string;
  payment_fee: number | null;
  platform_commission: number | null;
  organizer_net: number | null;
}

interface OverviewPayload {
  kycStatus: 'unverified' | 'pending' | 'verified' | 'rejected';
  kycRequest: {
    id: string;
    status: 'en_attente' | 'approuvé' | 'refusé';
    documentType: string;
    fullName: string;
    country: string;
    phone: string;
    rejectionReason: string | null;
    requestedAt: string;
    decidedAt: string | null;
  } | null;
  kycData: {
    entityType?: 'particulier' | 'entreprise' | 'association';
    idType?: string;
    birthDate?: string;
    city?: string;
    address?: string;
    network?: string;
    payoutNumber?: string;
    holderName?: string;
    rectoName?: string;
    versoName?: string;
    selfieName?: string;
  };
  availableBalance: number;
  commissionRates: { vote: number; ticket: number; donation: number };
  notifications: DashboardNotification[];
  teamEvents: TeamEventSummary[];
  organization: {
    id: string;
    name: string;
    plan_name: string;
    commission_bp: number;
    fixed_fee: number;
    payout_method: string;
    payout_account: string;
    payout_country: string;
    payout_holder_name: string;
    options_json: string;
  };
  kpis: {
    totalVotes: number;
    netRevenue: number;
    grossRevenue: number;
    paymentFee: number;
    commission: number;
    ticketsSold: number;
    candidatesCount: number;
    failedPayments: number;
    paidOrdersCount: number;
  };
  series: { day: string; votes: number; revenue: number }[];
  events: {
    id: string;
    slug: string;
    title: string;
    city: string;
    country: string;
    venue?: string;
    type: string;
    status: string;
    rejection_reason?: string | null;
    cover_image?: string;
    starts_at?: string;
    ends_at?: string;
    vote_price?: number;
    vote_mode?: 'free' | 'paid' | 'mixed';
    visibility?: 'public' | 'unlisted';
    total_votes: number;
    candidate_count: number;
    ticket_count: number;
    ticket_types_count?: number;
    tickets_stock?: number;
    tickets_sold?: number;
    currency: string;
  }[];
  recentOrders: DashboardOrder[];
  topCandidates: {
    id: string;
    name: string;
    number: string;
    event_title: string;
    votes_sum: number;
  }[];
}

interface FinancesPayload {
  organization: OverviewPayload['organization'];
  summary: {
    gross: number;
    paymentFee: number;
    commission: number;
    commissionPaid: number;
    net: number;
    availableBalance: number;
    availableVoteBalance: number;
    availableTicketBalance: number;
    availableDonationBalance: number;
    voteCommissionPercent: number;
    ticketCommissionPercent: number;
    donationCommissionPercent: number;
  };
  ledger: {
    id: string;
    event_title: string;
    order_type: string;
    payment_method: string;
    gross_amount: number;
    customer_paid_amount: number;
    payment_fee: number;
    platform_commission: number;
    organizer_net: number;
    currency: string;
    created_at: string;
  }[];
  payouts: {
    id: string;
    amount: number;
    currency: string;
    status: string;
    method: string;
    account_details: string;
    payout_country: string;
    account_holder: string;
    commission_amount: number;
    net_amount: number;
    reference: string;
    requested_at: string;
  }[];
}

export type DashTab =
  | 'home'
  | 'ticketing'
  | 'votes'
  | 'sales'
  | 'wallet'
  | 'payouts'
  | 'reports'
  | 'donations'
  | 'kyc'
  | 'team'
  | 'security'
  | 'notifications';

export const DASHBOARD_TAB_PATHS: Record<DashTab, string> = {
  home: '/dashboard',
  ticketing: '/dashboard/billetterie',
  votes: '/dashboard/votes',
  sales: '/dashboard/ventes',
  wallet: '/dashboard/portefeuille',
  payouts: '/dashboard/retraits',
  reports: '/dashboard/rapports',
  donations: '/dashboard/dons',
  kyc: '/dashboard/identite',
  team: '/dashboard/equipe',
  security: '/dashboard/profil',
  notifications: '/dashboard/notifications',
};

export const DASHBOARD_SECTION_TABS: Record<string, DashTab> = {
  billetterie: 'ticketing',
  votes: 'votes',
  ventes: 'sales',
  portefeuille: 'wallet',
  retraits: 'payouts',
  rapports: 'reports',
  dons: 'donations',
  identite: 'kyc',
  equipe: 'team',
  profil: 'security',
  notifications: 'notifications',
};

const EMPTY_OVERVIEW: OverviewPayload = {
  kycStatus: 'unverified',
  kycRequest: null,
  kycData: {},
  availableBalance: 0,
  commissionRates: { vote: 10, ticket: 8, donation: 8 },
  notifications: [],
  teamEvents: [],
  organization: {
    id: '',
    name: '',
    plan_name: '',
    commission_bp: 0,
    fixed_fee: 0,
    payout_method: '',
    payout_account: '',
    payout_country: 'BJ',
    payout_holder_name: '',
    options_json: '{}',
  },
  kpis: {
    totalVotes: 0,
    netRevenue: 0,
    grossRevenue: 0,
    paymentFee: 0,
    commission: 0,
    ticketsSold: 0,
    candidatesCount: 0,
    failedPayments: 0,
    paidOrdersCount: 0,
  },
  series: [],
  events: [],
  recentOrders: [],
  topCandidates: [],
};

const splitFullName = (fullName: string): { firstName: string; lastName: string } => {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return { firstName: '', lastName: '' };
  if (parts.length === 1) return { firstName: parts[0], lastName: '' };
  return { firstName: parts[0], lastName: parts.slice(1).join(' ') };
};

const networkLabel = (method: string): string => {
  const map: Record<string, string> = {
    wave: 'Wave',
    orange_money: 'Orange Money',
    mtn_momo: 'MTN MoMo',
    moov_money: 'Moov Money',
    card: 'Carte bancaire',
    bank: 'Virement bancaire',
  };
  return map[method] || method;
};

export const OrganizerDashboard: React.FC<{
  config: AppConfig;
  userRole: string;
  initialTab?: DashTab;
  initialCreateMode?: 'vote' | 'ticket' | null;
  initialKycRequest?: OverviewPayload['kycRequest'];
  navigate: (path: string) => void;
  onLogout: () => void;
  scannerMode?: boolean;
  initialScannerEventId?: string;
}> = ({
  config,
  userRole,
  initialTab,
  initialCreateMode = null,
  initialKycRequest,
  navigate,
  onLogout,
  scannerMode = false,
  initialScannerEventId,
}) => {
  const scannerOnly = scannerMode && userRole === 'user';
  const dashboardUser = useDashboardUser();
  const dashboardUserName = dashboardUser.name;
  const dashboardUserCountry = dashboardUser.country || 'BJ';
  const [greeting, setGreeting] = useState('Bonjour ☀️');
  const [tab, setTab] = useState<DashTab>(() => {
    if (initialTab) return initialTab;
    if (initialCreateMode === 'ticket') return 'ticketing';
    if (initialCreateMode === 'vote') return 'votes';
    const qTab = typeof window === 'undefined'
      ? null
      : new URLSearchParams(window.location.search).get('tab');
    const valid: DashTab[] = ['home', 'ticketing', 'votes', 'sales', 'wallet', 'payouts', 'reports', 'donations', 'kyc', 'team', 'security'];
    return qTab && valid.includes(qTab as DashTab) ? (qTab as DashTab) : 'home';
  });
  const serverKycRequest = initialKycRequest === undefined ? dashboardUser.kycRequest : initialKycRequest;
  const [overview, setOverview] = useState<OverviewPayload>(() => ({
    ...EMPTY_OVERVIEW,
    kycStatus: initialKycRequest === undefined ? dashboardUser.kycStatus : (
      serverKycRequest?.status === 'approuvé'
        ? 'verified'
        : serverKycRequest?.status === 'en_attente'
          ? 'pending'
          : serverKycRequest?.status === 'refusé'
            ? 'rejected'
            : 'unverified'
    ),
    kycRequest: serverKycRequest,
  }));
  const [kycStatusError, setKycStatusError] = useState('');
  const [kycResubmissionOpen, setKycResubmissionOpen] = useState(false);
  const kycStatusFetched = useRef(true);
  const [overviewLoading, setOverviewLoading] = useState(true);
  const [overviewLoaded, setOverviewLoaded] = useState(false);
  const [persistedNotifications, setPersistedNotifications] = useState<DashboardNotification[] | null>(null);
  const [finances, setFinances] = useState<FinancesPayload | null>(null);
  const [financesLoading, setFinancesLoading] = useState(true);
  const [members, setMembers] = useState<{ id: string; name: string; email: string; role: string }[]>([]);
  const [dashboardError, setDashboardError] = useState('');
  const [createSuccess, setCreateSuccess] = useState('');
  const [leavingTeamEventId, setLeavingTeamEventId] = useState('');

  const [selectedEventId, setSelectedEventId] = useState<string | null>(null);
  const [selectedInitialSubTab, setSelectedInitialSubTab] = useState<string | undefined>(undefined);
  const [createMode, setCreateMode] = useState<'vote' | 'ticket' | null>(initialCreateMode);
  const [voteFilter, setVoteFilter] = useState<'all' | 'live' | 'draft' | 'pending' | 'rejected' | 'ended'>('all');
  const [ticketFilter, setTicketFilter] = useState<'all' | 'draft' | 'live' | 'pending' | 'rejected' | 'closed' | 'cancelled' | 'ended'>('all');

  // Header & Popovers
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [createMenuOpen, setCreateMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [showBalance, setShowBalance] = useState(false);

  const createWrapRef = useRef<HTMLDivElement>(null);
  const notifWrapRef = useRef<HTMLDivElement>(null);
  const userWrapRef = useRef<HTMLDivElement>(null);

  // Home Chart Range
  const [homeRange, setHomeRange] = useState<'7d' | '30d' | '12m'>('30d');

  // Sales Filters
  const [salesPeriod, setSalesPeriod] = useState<'7d' | '30d' | 'month' | 'all'>('all');
  const [salesQuery, setSalesQuery] = useState('');
  const [salesService, setSalesService] = useState<'all' | 'vote' | 'ticket' | 'donation'>('all');
  const [salesStatus, setSalesStatus] = useState<'all' | 'paid' | 'pending' | 'failed'>('all');
  const [salesNetwork, setSalesNetwork] = useState('all');
  const [salesDateFrom, setSalesDateFrom] = useState('');
  const [salesDateTo, setSalesDateTo] = useState('');

  // Reports Range
  const [reportPeriod, setReportPeriod] = useState<'7d' | '30d' | '90d' | '12m' | 'all'>('30d');

  useEffect(() => {
    const hour = new Date().getHours();
    setGreeting(hour >= 18 || hour < 6 ? 'Bonsoir 🌙' : 'Bonjour ☀️');
  }, []);

  // Payout form
  const [payoutAmount, setPayoutAmount] = useState('');
  const [payoutMethod, setPayoutMethod] = useState('wave');
  const [payoutAccount, setPayoutAccount] = useState('');
  const [payoutCountry, setPayoutCountry] = useState(dashboardUser.country || 'BJ');
  const [payoutHolderName, setPayoutHolderName] = useState(dashboardUser.name);
  const [payoutSaving, setPayoutSaving] = useState(false);
  const [payoutMsg, setPayoutMsg] = useState('');
  const [payoutErr, setPayoutErr] = useState('');

  // KYC form
  const [kycEntityType, setKycEntityType] = useState<'particulier' | 'entreprise' | 'association'>('particulier');
  const [kycIdType, setKycIdType] = useState("Carte nationale d'identité");
  const [kycBirthDate, setKycBirthDate] = useState('');
  const [kycCity, setKycCity] = useState('');
  const [kycAddress, setKycAddress] = useState('');
  const [kycNetwork, setKycNetwork] = useState('wave');
  const [kycPayoutNumber, setKycPayoutNumber] = useState('');
  const [kycHolderName, setKycHolderName] = useState('');
  const [kycFullName, setKycFullName] = useState(dashboardUser.name);
  const [kycCountry, setKycCountry] = useState(dashboardUser.country || 'BJ');
  const [kycContactPhone, setKycContactPhone] = useState(dashboardUser.phone || '');
  const [kycRectoKey, setKycRectoKey] = useState('');
  const [kycVersoKey, setKycVersoKey] = useState('');
  const [kycSelfieKey, setKycSelfieKey] = useState('');
  const [kycProofKey, setKycProofKey] = useState('');
  const [kycProofName, setKycProofName] = useState('');
  const [kycRectoName, setKycRectoName] = useState('');
  const [kycVersoName, setKycVersoName] = useState('');
  const [kycSelfieName, setKycSelfieName] = useState('');
  const [kycSaving, setKycSaving] = useState(false);
  const [kycErr, setKycErr] = useState('');

  // Team invite
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteName, setInviteName] = useState('');
  const [inviteRole, setInviteRole] = useState('scanner');

  // Security & Profile forms
  const [firstName, setFirstName] = useState(() => splitFullName(dashboardUser.name).firstName);
  const [lastName, setLastName] = useState(() => splitFullName(dashboardUser.name).lastName);
  const [displayUserName, setDisplayUserName] = useState(dashboardUser.name);
  const [profilePhone, setProfilePhone] = useState(dashboardUser.phone || '');
  const [profileCountry, setProfileCountry] = useState(dashboardUser.country || 'BJ');
  const [profileMsg, setProfileMsg] = useState('');
  const [profileErr, setProfileErr] = useState('');
  const [profileSaving, setProfileSaving] = useState(false);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurPwd, setShowCurPwd] = useState(false);
  const [showNewPwd, setShowNewPwd] = useState(false);
  const [showConfPwd, setShowConfPwd] = useState(false);
  const [pwdMsg, setPwdMsg] = useState('');
  const [pwdErr, setPwdErr] = useState('');
  const [pwdSaving, setPwdSaving] = useState(false);

  const [twoFactor, setTwoFactor] = useState(Boolean(dashboardUser.two_factor_enabled));
  const [accountPayoutMethod, setAccountPayoutMethod] = useState('wave');
  const [accountPayoutPhone, setAccountPayoutPhone] = useState('');
  const [accountPayoutCountry, setAccountPayoutCountry] = useState(dashboardUser.country || 'BJ');
  const [accountPayoutHolderName, setAccountPayoutHolderName] = useState(dashboardUser.name);
  const [accountMsg, setAccountMsg] = useState('');
  const [accountErr, setAccountErr] = useState('');
  const [accountSaving, setAccountSaving] = useState(false);
  const updateOverview = useCallback((next: OverviewPayload) => {
    setOverview((current) => kycStatusFetched.current
      ? { ...next, kycStatus: current.kycStatus, kycRequest: current.kycRequest }
      : next);
  }, []);
  const loadAll = useCallback(() => {
    setDashboardError('');
    const req = apiFetch<OverviewPayload>('/api/dashboard/overview');
    req
      .then((res) => {
        updateOverview(res);
        setOverviewLoaded(true);
        const savedCountry = res.organization.payout_country || dashboardUserCountry;
        const savedMethod = res.organization.payout_method || '';
        const savedOperators = config.countries.find((item) => item.code === savedCountry)?.operators || [];
        const supportedMethod = savedOperators.some((operator) => operator.id === savedMethod)
          ? savedMethod
          : savedOperators[0]?.id || '';
        setPayoutMethod(supportedMethod);
        setPayoutAccount(res.organization.payout_account || '');
        setPayoutCountry(savedCountry);
        setPayoutHolderName(res.organization.payout_holder_name || dashboardUserName);
        setAccountPayoutMethod(supportedMethod);
        setAccountPayoutPhone(res.organization.payout_account || '');
        setAccountPayoutCountry(savedCountry);
        setAccountPayoutHolderName(res.organization.payout_holder_name || dashboardUserName);
        if (res.kycRequest) {
          setKycFullName(res.kycRequest.fullName);
          setKycCountry(res.kycRequest.country);
          setKycContactPhone(res.kycRequest.phone);
          setKycIdType(res.kycRequest.documentType);
        }
        if (res.kycData) {
          if (res.kycData.entityType) setKycEntityType(res.kycData.entityType);
          if (res.kycData.idType) setKycIdType(res.kycData.idType);
          if (res.kycData.birthDate) setKycBirthDate(res.kycData.birthDate);
          if (res.kycData.city) setKycCity(res.kycData.city);
          if (res.kycData.address) setKycAddress(res.kycData.address);
          if (res.kycData.network) setKycNetwork(res.kycData.network);
          if (res.kycData.payoutNumber) setKycPayoutNumber(res.kycData.payoutNumber);
          if (res.kycData.holderName) setKycHolderName(res.kycData.holderName);
          if (res.kycData.rectoName) setKycRectoName(res.kycData.rectoName);
          if (res.kycData.versoName) setKycVersoName(res.kycData.versoName);
          if (res.kycData.selfieName) setKycSelfieName(res.kycData.selfieName);
        }
      })
      .catch(() => setDashboardError('Impossible de charger les données du tableau de bord.'))
      .finally(() => setOverviewLoading(false));

    apiFetch<FinancesPayload>('/api/dashboard/finances')
      .then(setFinances)
      .catch(() => setDashboardError('Impossible de charger les données financières.'))
      .finally(() => setFinancesLoading(false));
    apiFetch<{ members: typeof members }>('/api/dashboard/team')
      .then((r) => setMembers(r.members))
      .catch(() => setDashboardError('Impossible de charger les membres de l’équipe.'));
    apiFetch<{ notifications: { id: string; title: string; message: string; link: string; read: boolean; createdAt: string }[] }>('/api/dashboard/notifications')
      .then((response) => setPersistedNotifications(response.notifications.map((notification) => ({
        ...notification,
        type: 'info',
        persisted: true,
      }))))
      .catch((error) => setDashboardError(`Impossible de charger les notifications : ${(error as Error).message}`));
  }, [config.countries, dashboardUserCountry, dashboardUserName, updateOverview]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  useEffect(() => {
    const refresh = () => {
      if (document.visibilityState === 'visible') loadAll();
    };
    const timer = window.setInterval(refresh, 10_000);
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', refresh);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [loadAll]);

  const loadKycStatus = useCallback(async () => {
    setKycStatusError('');
    try {
      const { request } = await apiFetch<{
        request: OverviewPayload['kycRequest'];
      }>('/api/dashboard/kyc');
      const status = request?.status === 'en_attente'
        ? 'pending'
        : request?.status === 'approuvé'
          ? 'verified'
          : request?.status === 'refusé'
            ? 'rejected'
            : 'unverified';
      kycStatusFetched.current = true;
      setOverview((current) => ({ ...current, kycRequest: request, kycStatus: status }));
      if (status !== 'rejected') setKycResubmissionOpen(false);
    } catch (error) {
      setKycStatusError((error as Error).message);
    }
  }, []);

  useEffect(() => {
    if (tab !== 'kyc') return;
    const interval = window.setInterval(() => void loadKycStatus(), 30_000);
    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') void loadKycStatus();
    };
    window.addEventListener('focus', onVisibilityChange);
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener('focus', onVisibilityChange);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [tab, loadKycStatus]);

  const refreshWallet = useCallback(() => {
    setDashboardError('');
    setFinancesLoading(true);
    apiFetch<FinancesPayload>('/api/dashboard/finances')
      .then(setFinances)
      .catch(() => setDashboardError('Impossible de charger les données financières.'))
      .finally(() => setFinancesLoading(false));
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setCreateMenuOpen(false);
        setNotifOpen(false);
        setUserMenuOpen(false);
        setMobileDrawerOpen(false);
      }
    };
    const onClickOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (createWrapRef.current && !createWrapRef.current.contains(target)) setCreateMenuOpen(false);
      if (notifWrapRef.current && !notifWrapRef.current.contains(target)) setNotifOpen(false);
      if (userWrapRef.current && !userWrapRef.current.contains(target)) setUserMenuOpen(false);
    };
    window.addEventListener('keydown', onKey);
    document.addEventListener('mousedown', onClickOutside);
    return () => {
      window.removeEventListener('keydown', onKey);
      document.removeEventListener('mousedown', onClickOutside);
    };
  }, []);

  useEffect(() => {
    if (initialCreateMode) {
      setCreateMode(initialCreateMode);
      setTab(initialCreateMode === 'ticket' ? 'ticketing' : 'votes');
      setSelectedEventId(null);
    }
  }, [initialCreateMode]);

  useEffect(() => {
    if (initialTab) {
      setTab(initialTab);
      if (initialTab === 'wallet' || initialTab === 'payouts') refreshWallet();
    }
  }, [initialTab, refreshWallet]);

  const switchTab = (next: DashTab) => {
    if (next === 'kyc') {
      setKycStatusError('');
    }
    setTab(next);
    setSelectedEventId(null);
    setSelectedInitialSubTab(undefined);
    setCreateMode(null);
    setMobileDrawerOpen(false);
    setCreateMenuOpen(false);
    setUserMenuOpen(false);
    const nextPath = DASHBOARD_TAB_PATHS[next];
    if (window.location.pathname !== nextPath || window.location.search) navigate(nextPath);
    if (next === 'wallet' || next === 'payouts') {
      refreshWallet();
    } else if (next === 'reports') {
      void Promise.all([
        apiFetch<OverviewPayload>('/api/dashboard/overview')
          .then(updateOverview)
          .catch(() => setDashboardError('Impossible de charger les données du tableau de bord.')),
        apiFetch<FinancesPayload>('/api/dashboard/finances')
          .then(setFinances)
          .catch(() => setDashboardError('Impossible de charger les données financières.')),
      ]);
    }
  };

  const openNotification = async (notification: DashboardNotification) => {
    if (notification.persisted && !notification.read) {
      try {
        await apiFetch(`/api/dashboard/notifications/${encodeURIComponent(notification.id)}/read`, { method: 'POST' });
        setPersistedNotifications((current) => current?.map((item) => item.id === notification.id ? { ...item, read: true } : item) || null);
      } catch (error) {
        setDashboardError(`Impossible de marquer la notification comme lue : ${(error as Error).message}`);
      }
    }
    setNotifOpen(false);
    if (notification.link) navigate(notification.link);
    else switchTab('sales');
  };

  const leaveTeamEvent = async (eventId: string) => {
    setLeavingTeamEventId(eventId);
    setDashboardError('');
    try {
      await apiFetch(`/api/dashboard/events/${encodeURIComponent(eventId)}/collaborators/leave`, { method: 'POST' });
      loadAll();
    } catch (error) {
      setDashboardError(`Impossible de quitter l’équipe : ${(error as Error).message}`);
    } finally {
      setLeavingTeamEventId('');
    }
  };

  const openCreatePage = (kind: 'vote' | 'ticket' | 'donation') => {
    setCreateSuccess('');
    setCreateMenuOpen(false);
    setMobileDrawerOpen(false);
    setSelectedEventId(null);
    if (kind === 'donation') {
      switchTab('donations');
      return;
    }
    navigate(`/dashboard/creer?type=${kind}`);
  };

  const filteredSales = useMemo(() => {
    const orders = overview?.recentOrders || [];
    const now = Date.now();
    return orders.filter((o) => {
      if (salesService !== 'all' && o.type !== salesService) return false;
      if (salesStatus !== 'all' && o.status !== salesStatus) return false;
      if (salesNetwork !== 'all' && o.payment_method !== salesNetwork) return false;
      const ts = new Date(o.created_at).getTime();
      if (salesPeriod === '7d' && now - ts > 7 * 86400_000) return false;
      if (salesPeriod === '30d' && now - ts > 30 * 86400_000) return false;
      if (salesPeriod === 'month') {
        const d = new Date(o.created_at);
        const cur = new Date();
        if (d.getMonth() !== cur.getMonth() || d.getFullYear() !== cur.getFullYear()) return false;
      }
      if (salesDateFrom && ts < new Date(salesDateFrom).getTime()) return false;
      if (salesDateTo && ts > new Date(salesDateTo).getTime() + 86400_000) return false;
      const q = salesQuery.trim().toLowerCase();
      if (q) {
        const hay = `${o.buyer_name} ${o.email} ${o.phone} ${o.aggregator_ref} ${o.event_title}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [overview?.recentOrders, salesService, salesStatus, salesNetwork, salesPeriod, salesDateFrom, salesDateTo, salesQuery]);

  const exportSalesPdf = () => {
    const paid = filteredSales.filter((order) => order.status === 'paid');
    const gross = paid.reduce((sum, order) => sum + Number(order.customer_paid_amount || 0), 0);
    const paymentFees = paid.reduce((sum, order) => sum + Number(order.payment_fee || 0), 0);
    const commission = paid.reduce((sum, order) => sum + Number(order.platform_commission || 0), 0);
    downloadPdfReport({
      filename: `releve-financier-voteslab-${new Date().toISOString().slice(0, 10)}.pdf`,
      title: 'Relevé financier — Ventes et paiements',
      columns: ['Date', 'Événement', 'Référence', 'Acheteur', 'Montant brut'],
      rows: filteredSales.map((order) => [
        formatDateShort(order.created_at),
        order.event_title,
        order.aggregator_ref || order.id,
        order.buyer_name,
        `${formatMoney(order.customer_paid_amount, order.currency)} · ${order.type === 'ticket' ? 'Billets' : order.type === 'donation' ? 'Dons' : 'Votes'}`,
      ]),
      summary: [
        { label: 'Montant encaissé', value: formatMoney(gross, 'XOF') },
        { label: 'Frais de paiement', value: formatMoney(paymentFees, 'XOF') },
        { label: 'Commission', value: formatMoney(commission, 'XOF') },
        { label: 'Votre revenu net', value: formatMoney(Math.max(0, gross - paymentFees - commission), 'XOF') },
      ],
    });
  };

  const handlePayoutRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    setPayoutErr('');
    setPayoutMsg('');
    setPayoutSaving(true);
    try {
      const result = await apiFetch<{ commissionAmount: number; netAmount: number }>('/api/dashboard/payouts', {
        method: 'POST',
        body: JSON.stringify({
          amount: Number(payoutAmount),
          method: payoutMethod,
          accountDetails: payoutAccount,
          country: payoutCountry,
          accountHolder: payoutHolderName,
        }),
      });
      setPayoutAmount('');
      setPayoutMsg(
        `Demande enregistrée. Aucun frais supplémentaire n’est prélevé au retrait. Montant à verser : ${formatMoney(result.netAmount, 'XOF')}.`
      );
      loadAll();
    } catch (err) {
      setPayoutErr((err as Error).message);
    } finally {
      setPayoutSaving(false);
    }
  };

  const uploadKycDocument = async (
    file: File | undefined,
    setKey: React.Dispatch<React.SetStateAction<string>>,
    setName: React.Dispatch<React.SetStateAction<string>>,
  ) => {
    if (!file) return;
    setKycErr('');
    if (!['image/jpeg', 'image/png', 'image/webp', 'application/pdf'].includes(file.type)) {
      setKycErr('Format non accepté. Choisissez un fichier JPEG, PNG, WebP ou PDF.');
      setKey('');
      setName('');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setKycErr('Le document dépasse la taille maximale de 5 Mo.');
      setKey('');
      setName('');
      return;
    }
    setKey('');
    setName('Envoi du document…');
    try {
      const uploaded = await uploadPrivateKycFile(file);
      setKey(uploaded.key);
      setName(file.name);
    } catch (err) {
      setName('');
      setKycErr((err as Error).message);
    }
  };

  const handleKycSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setKycErr('');
    if (!kycRectoKey || !kycVersoKey || !kycSelfieKey) {
      setKycErr('Téléversez le recto, le verso et le selfie avant d’envoyer votre demande.');
      return;
    }
    setKycSaving(true);
    try {
      await apiFetch('/api/dashboard/kyc', {
        method: 'POST',
        body: JSON.stringify({
          documentType: kycIdType,
          fullName: kycFullName,
          country: kycCountry,
          phone: kycContactPhone,
          rectoKey: kycRectoKey,
          versoKey: kycVersoKey,
          selfieKey: kycSelfieKey,
          proofKey: kycProofKey || undefined,
          entityType: kycEntityType,
          birthDate: kycBirthDate,
          city: kycCity,
          address: kycAddress,
          network: kycNetwork,
          payoutNumber: kycPayoutNumber,
          holderName: kycHolderName,
        }),
      });
      await loadKycStatus();
      setKycResubmissionOpen(false);
      navigate(DASHBOARD_TAB_PATHS.kyc);
    } catch (err) {
      setKycErr((err as Error).message);
    } finally {
      setKycSaving(false);
    }
  };

  const handleProfileSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileErr('');
    setProfileMsg('');
    setProfileSaving(true);
    try {
      await withMinDelay(
        apiFetch('/api/dashboard/profile', {
          method: 'PUT',
          body: JSON.stringify({ firstName, lastName, phone: profilePhone, country: profileCountry }),
        }),
        2000
      );
      setDisplayUserName([firstName.trim(), lastName.trim()].filter(Boolean).join(' '));
      setProfileMsg('Profil mis à jour avec succès.');
      loadAll();
      setTimeout(() => setProfileMsg(''), 3000);
    } catch (err) {
      setProfileErr((err as Error).message);
    } finally {
      setProfileSaving(false);
    }
  };

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwdErr('');
    setPwdMsg('');
    setPwdSaving(true);
    try {
      await withMinDelay(
        apiFetch('/api/dashboard/password', {
          method: 'PUT',
          body: JSON.stringify({ currentPassword, newPassword, confirmPassword }),
        }),
        2000
      );
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setPwdMsg('Mot de passe modifié avec succès.');
      setTimeout(() => setPwdMsg(''), 3500);
    } catch (err) {
      setPwdErr((err as Error).message);
    } finally {
      setPwdSaving(false);
    }
  };

  const currentUserName = displayUserName || overview.organization.name || 'Organisateur';
  const currentUserEmail = dashboardUser.email;
  const userFirstName = splitFullName(currentUserName).firstName || currentUserName;
  const userInitials = dashboardUser.initials;
  const displayBalance = finances?.summary.availableBalance ?? overview.availableBalance ?? 0;
  const kycStatus = overview.kycStatus;
  const notifications = Array.from(new Map<string, DashboardNotification>(
    [...(overview.notifications || []), ...(persistedNotifications || [])].map((notification) => [notification.id, notification]),
  ).values());
  const unreadNotificationCount = notifications.filter((notification) => notification.read === false).length;

  const ticketEvents = overview.events.filter((ev) => ev.type === 'ticket' || ev.type === 'both');
  const voteEvents = overview.events.filter((ev) => ev.type === 'vote' || ev.type === 'both');
  const maxSeriesRev = Math.max(1, ...overview.series.map((s) => s.revenue));

  // Sales breakdown summaries
  const paidSales = filteredSales.filter((s) => s.status === 'paid');
  const salesGross = paidSales.reduce((sum, s) => sum + Number(s.customer_paid_amount || 0), 0);
  const salesPaymentFees = paidSales.reduce((sum, sale) => sum + Number(sale.payment_fee || 0), 0);
  const salesCommission = paidSales.reduce((sum, sale) => sum + Number(sale.platform_commission || 0), 0);
  const salesNet = paidSales.reduce((sum, sale) => sum + Number(sale.organizer_net || 0), 0);

  const voteSalesTotal = paidSales.filter((s) => s.type === 'vote').reduce((sum, s) => sum + Number(s.customer_paid_amount || 0), 0);
  const ticketSalesTotal = paidSales.filter((s) => s.type === 'ticket').reduce((sum, s) => sum + Number(s.customer_paid_amount || 0), 0);
  const donationSalesTotal = paidSales.filter((s) => s.type === 'donation').reduce((sum, s) => sum + Number(s.customer_paid_amount || 0), 0);

  const networkBreakdown = Array.from(
    paidSales.reduce((acc, s) => {
      acc.set(s.payment_method, (acc.get(s.payment_method) || 0) + Number(s.customer_paid_amount || 0));
      return acc;
    }, new Map<string, number>())
  );

  const primaryNav: { id: DashTab; label: string; icon: IconName }[] = [
    { id: 'home', label: 'Accueil', icon: 'home' },
    { id: 'ticketing', label: 'Billetterie', icon: 'ticket' },
    { id: 'votes', label: 'Votes', icon: 'trophy' },
  ];

  const financeNav: { id: DashTab; label: string; icon: IconName }[] = [
    { id: 'sales', label: 'Ventes', icon: 'receipt' },
    { id: 'wallet', label: 'Portefeuille', icon: 'wallet' },
    { id: 'payouts', label: 'Retraits', icon: 'arrowUpRight' },
    { id: 'reports', label: 'Rapports', icon: 'barChart' },
  ];

  const accountNav: { id: DashTab; label: string; icon: IconName }[] = [
    { id: 'donations', label: 'Dons / Cagnottes', icon: 'wallet' },
    { id: 'kyc', label: 'Identité (KYC)', icon: 'idCard' },
    { id: 'team', label: 'Équipe', icon: 'users' },
    { id: 'security', label: 'Sécurité', icon: 'shield' },
  ];

  const pageMeta: Record<DashTab, { eyebrow: string; title: string }> = {
    home: { eyebrow: `${greeting} ${userFirstName}`, title: 'Tableau de bord' },
    ticketing: { eyebrow: 'Billetterie', title: 'Mes événements' },
    votes: { eyebrow: overview.organization.name || 'Votes', title: 'Votes' },
    sales: { eyebrow: 'Argent', title: 'Ventes' },
    wallet: { eyebrow: 'Argent', title: 'Portefeuille' },
    payouts: { eyebrow: 'Argent', title: 'Retraits' },
    reports: { eyebrow: 'Argent', title: 'Rapports' },
    donations: { eyebrow: 'Collecte solidaire', title: 'Dons / Cagnottes' },
    kyc: { eyebrow: 'Compte', title: 'Identité (KYC)' },
    team: { eyebrow: 'Compte', title: 'Équipe' },
    security: { eyebrow: 'Compte', title: 'Sécurité & Profil' },
    notifications: { eyebrow: 'Activité', title: 'Notifications' },
  };

  const renderSidebarContent = () => (
    <>
      <div className="dash-sidebar-scroll">
        <a
          href="/"
          className="dash-brand"
          onClick={(e) => {
            e.preventDefault();
            navigate('/');
          }}
        >
          <img className="dash-brand-logo" src="/img/logovoteslab.png" alt={config.siteName} />
        </a>

        <nav className="dash-nav-list" aria-label="Services principaux">
          {!scannerOnly && primaryNav.map((item) => (
            <button
              key={item.id}
              type="button"
              className={`dash-nav-btn ${tab === item.id && !selectedEventId ? 'is-active' : ''}`}
              onClick={() => switchTab(item.id)}
            >
              <span className="dash-nav-btn-inner">
                <Icon name={item.icon} size={17} />
                <span>{item.label}</span>
              </span>
            </button>
          ))}
          <button
            type="button"
            className={`dash-nav-btn ${scannerMode ? 'is-active' : ''}`}
            onClick={() => navigate('/dashboard/scanner')}
          >
            <span className="dash-nav-btn-inner">
              <Icon name="camera" size={17} />
              <span>Scanner un billet</span>
            </span>
          </button>
        </nav>

        {!scannerOnly && <>
        <div className="dash-nav-group-label">Argent</div>
        <nav className="dash-nav-list" aria-label="Finances">
          {financeNav.map((item) => (
            <button
              key={item.id}
              type="button"
              className={`dash-nav-btn ${tab === item.id && !selectedEventId ? 'is-active' : ''}`}
              onClick={() => switchTab(item.id)}
            >
              <span className="dash-nav-btn-inner">
                <Icon name={item.icon} size={17} />
                <span>{item.label}</span>
              </span>
            </button>
          ))}
        </nav>

        <div className="dash-nav-group-label">Compte</div>
        <nav className="dash-nav-list" aria-label="Compte">
          {accountNav.map((item) => (
            <button
              key={item.id}
              type="button"
              className={`dash-nav-btn ${tab === item.id && !selectedEventId ? 'is-active' : ''}`}
              onClick={() => switchTab(item.id)}
            >
              <span className="dash-nav-btn-inner">
                <Icon name={item.icon} size={17} />
                <span>{item.label}</span>
              </span>
              {item.id === 'kyc' && (
                <span
                  className={`dash-kyc-alert-dot ${kycStatus === 'verified' ? 'is-verified' : kycStatus === 'pending' ? 'is-pending' : ''}`}
                  title={kycStatus === 'verified' ? 'Vérifié' : kycStatus === 'pending' ? 'En attente' : 'À vérifier'}
                >
                  {kycStatus === 'verified' ? '✓' : '!'}
                </span>
              )}
            </button>
          ))}
          {userRole === 'super_admin' && (
            <button type="button" className="dash-nav-btn" onClick={() => navigate('/admin')}>
              <span className="dash-nav-btn-inner">
                <Icon name="lock" size={17} />
                <span>Super Admin</span>
              </span>
            </button>
          )}
        </nav>
        </>}
      </div>

      {!scannerOnly && overview.teamEvents.length > 0 && (
        <section className="dash-card" style={{ marginTop: 16 }}>
          <h3>Événements d’équipe</h3>
          <div style={{ display: 'grid', gap: 10, marginTop: 12 }}>
            {overview.teamEvents.map((event) => (
              <div key={event.id} style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 10, paddingBottom: 10, borderBottom: '1px solid #F1F2F4' }}>
                <div>
                  <strong>{event.title}</strong>
                  <div className="text-soft" style={{ fontSize: 13 }}>{event.type === 'ticket' ? 'Billetterie' : 'Vote'} · {event.role === 'gestionnaire' ? 'Gestionnaire' : 'Scanner'} · {statusLabel(event.status)}</div>
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                  {event.role === 'scanner' ? (
                    <button type="button" className="btn btn-primary btn-sm" onClick={() => navigate('/dashboard/scanner')}>Ouvrir le scanner</button>
                  ) : (
                    <button type="button" className="btn btn-secondary btn-sm" onClick={() => setSelectedEventId(event.id)}>Gérer l’événement</button>
                  )}
                  <button
                    type="button"
                    className="btn btn-outline btn-sm"
                    disabled={leavingTeamEventId === event.id}
                    onClick={() => void leaveTeamEvent(event.id)}
                  >
                    {leavingTeamEventId === event.id ? 'Sortie…' : 'Quitter l’équipe'}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      <div className="dash-sidebar-footer">
        {!scannerOnly && <button type="button" className="dash-sidebar-user" onClick={() => switchTab('security')}>
          <span className="dash-sidebar-avatar">
            <span>{userInitials}</span>
          </span>
          <div style={{ minWidth: 0 }}>
            <div style={{ fontWeight: 700, fontSize: '0.82rem', color: 'var(--ink)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {currentUserName}
            </div>
            <div style={{ fontSize: '0.72rem', color: kycStatus === 'verified' ? 'var(--ok)' : '#6B7280', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {kycStatus === 'verified' ? 'Compte vérifié' : kycStatus === 'pending' ? 'Vérification en cours' : 'Compte non vérifié'}
            </div>
          </div>
        </button>}
        <button
          type="button"
          className="dash-circle-btn"
          style={{ width: 32, height: 32, border: 'none' }}
          title="Déconnexion"
          aria-label="Déconnexion"
          onClick={onLogout}
        >
          <Icon name="logout" size={16} />
        </button>
      </div>
    </>
  );

  const renderKycBanner = () => {
    if (kycStatus === 'verified') return null;
    if (kycStatus === 'pending') {
      return (
        <div className="dash-kyc-banner is-pending">
          <div className="dash-kyc-banner-left">
            <span className="dash-kyc-icon-box" style={{ backgroundColor: '#8A4CF3', color: '#FFFFFF' }}>
              <Icon name="clock" size={17} />
            </span>
            <span style={{ fontSize: '0.84rem', color: '#5B21B6' }}>
              <strong>Dossier KYC en cours de revue.</strong> Notre équipe valide vos pièces sous 24 h ouvrées.
            </span>
          </div>
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => switchTab('kyc')}>
            Voir mon dossier
          </button>
        </div>
      );
    }
    return (
      <div className="dash-kyc-banner">
        <div className="dash-kyc-banner-left">
          <span className="dash-kyc-icon-box">
            <Icon name="idCard" size={17} />
          </span>
          <span style={{ fontSize: '0.84rem', color: '#3F2E00' }}>
            <strong>Vérifiez votre identité</strong> pour publier un service payant et retirer vos gains.
          </span>
        </div>
        <button type="button" className="btn btn-dark btn-sm" onClick={() => switchTab('kyc')}>
          Vérifier mon identité
        </button>
      </div>
    );
  };

  return (
    <>
    <div className="dash-shell">
      {/* Desktop Clean White Scrollable Sidebar */}
      <aside className="dash-sidebar">{renderSidebarContent()}</aside>

      {/* Mobile Slide Drawer */}
      {mobileDrawerOpen && (
        <div className="dash-mobile-drawer-backdrop" onClick={() => setMobileDrawerOpen(false)}>
          <aside className="dash-mobile-drawer" onClick={(e) => e.stopPropagation()}>
            {renderSidebarContent()}
          </aside>
        </div>
      )}

      {/* Main Scrollable Workspace */}
      <div className="dash-workspace">
        {/* Clean Minimal Top Bar */}
        <header className="dash-header-bar">
          <div className="dash-mobile-top-left">
            <button
              type="button"
              className="dash-circle-btn"
              aria-label="Ouvrir le menu"
              onClick={() => setMobileDrawerOpen(true)}
            >
              <Icon name="menu" size={17} />
            </button>
            <a
              href="/"
              className="dash-brand"
              style={{ padding: 0, fontSize: '0.98rem' }}
              onClick={(e) => {
                e.preventDefault();
                navigate('/');
              }}
            >
              <img className="dash-brand-logo dash-brand-logo-header" src="/img/logovoteslab.png" alt={config.siteName} />
            </a>
          </div>

          <div className="dash-header-right">
            {!scannerOnly && <>
            {/* Notifications Bell */}
            <div className="dash-popover-wrap" ref={notifWrapRef}>
              <button
                type="button"
                className="dash-circle-btn"
                aria-label="Notifications"
                title="Notifications"
                onClick={() => {
                  setNotifOpen((o) => !o);
                  setUserMenuOpen(false);
                  setCreateMenuOpen(false);
                }}
              >
                <Icon name="bell" size={16} />
                {unreadNotificationCount > 0 && <span className="dash-notif-dot" aria-label={`${unreadNotificationCount} non lue(s)`} />}
              </button>

              {notifOpen && (
                <div className="dash-popover dash-popover-notif" role="dialog" aria-label="Notifications">
                  <div className="dash-popover-head" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <strong style={{ fontSize: '0.78rem' }}>Notifications</strong>
                    <span className="pill-badge pill-neutral" style={{ fontSize: '0.68rem', padding: '1px 7px' }}>
                      {unreadNotificationCount} non lue(s)
                    </span>
                  </div>
                  <div style={{ maxHeight: 230, overflowY: 'auto' }}>
                    {notifications.length === 0 ? (
                      <div style={{ padding: '14px 12px', textAlign: 'center', fontSize: '0.75rem', color: 'var(--text-soft)', cursor: 'default' }}>
                        Aucune notification.
                      </div>
                    ) : (
                      notifications.map((ntf) => (
                        <button
                          key={ntf.id}
                          type="button"
                          className="dash-popover-notif-row"
                          onClick={() => {
                            void openNotification(ntf);
                          }}
                        >
                          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 6, alignItems: 'baseline' }}>
                            <strong
                              style={{
                                fontSize: '0.74rem',
                                color: ntf.type === 'warn' ? 'var(--warn)' : 'var(--ink)',
                                overflow: 'hidden',
                                textOverflow: 'ellipsis',
                                whiteSpace: 'nowrap',
                              }}
                            >
                              {ntf.title}
                            </strong>
                            <span style={{ fontSize: '0.64rem', color: '#9CA3AF', flexShrink: 0 }}>
                              {formatDateShort(ntf.createdAt)}
                            </span>
                          </div>
                          <div style={{ fontSize: '0.71rem', color: '#6B7280', marginTop: 2, lineHeight: 1.35 }}>
                            {ntf.message}
                          </div>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* User Initials Avatar Popover */}
            <div className="dash-popover-wrap" ref={userWrapRef}>
              <button
                type="button"
                className={`dash-avatar-btn ${userMenuOpen ? 'is-open' : ''}`}
                aria-label="Menu utilisateur"
                aria-expanded={userMenuOpen}
                onClick={() => {
                  setUserMenuOpen((o) => !o);
                  setNotifOpen(false);
                  setCreateMenuOpen(false);
                }}
              >
                <span className="dash-avatar-inner">
                  <span className="dash-avatar-core">{userInitials}</span>
                </span>
              </button>

              {userMenuOpen && (
                <div className="dash-popover dash-popover-user" role="menu">
                  <div className="dash-popover-head">
                    <div style={{ fontWeight: 700, fontSize: '0.86rem', color: 'var(--ink)' }}>{currentUserName}</div>
                    {currentUserEmail && (
                      <div style={{ fontSize: '0.74rem', color: '#6B7280', marginTop: 2, overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {currentUserEmail}
                      </div>
                    )}
                  </div>
                  <button type="button" className="dash-popover-item" role="menuitem" onClick={() => switchTab('security')}>
                    <span className="dash-popover-item-left">
                      <Icon name="user" size={16} />
                      <span>Mon profil</span>
                    </span>
                  </button>
                  <button type="button" className="dash-popover-item" role="menuitem" onClick={() => switchTab('kyc')}>
                    <span className="dash-popover-item-left">
                      <Icon name="idCard" size={16} />
                      <span>Identité (KYC)</span>
                    </span>
                  </button>
                  <button type="button" className="dash-popover-item" role="menuitem" onClick={() => switchTab('reports')}>
                    <span className="dash-popover-item-left">
                      <Icon name="barChart" size={16} />
                      <span>Rapports</span>
                    </span>
                  </button>
                  <button
                    type="button"
                    className="dash-popover-item"
                    role="menuitem"
                    onClick={() => {
                      setUserMenuOpen(false);
                      navigate('/');
                    }}
                  >
                    <span className="dash-popover-item-left">
                      <Icon name="globe" size={16} />
                      <span>Voir le site</span>
                    </span>
                    <Icon name="arrowUpRight" size={14} />
                  </button>
                  <div className="dash-popover-divider" />
                  <button type="button" className="dash-popover-item is-danger" role="menuitem" onClick={onLogout}>
                    <span className="dash-popover-item-left">
                      <Icon name="logout" size={16} />
                      <span>Déconnexion</span>
                    </span>
                  </button>
                </div>
              )}
            </div>
            </>}
          </div>
        </header>

        <main className="dash-main">
          {scannerMode ? (
            <TicketScannerPage initialEventId={initialScannerEventId} navigate={navigate} />
          ) : overviewLoading && !createMode && !selectedEventId ? (
            <div className="dash-animate-in" role="status" aria-live="polite" aria-busy="true">
              <p className="text-soft" style={{ marginBottom: 16 }}>Chargement du tableau de bord…</p>
              <div className="dash-loading-cards">
                <span className="dash-loading-block dash-loading-card" />
                <span className="dash-loading-block dash-loading-card" />
                <span className="dash-loading-block dash-loading-card" />
              </div>
              <span className="dash-loading-block dash-loading-panel" />
            </div>
          ) : !overviewLoaded && !createMode && !selectedEventId ? (
            <div className="dash-card" role="alert" style={{ padding: 28, textAlign: 'center' }}>
              <p>{dashboardError || 'Impossible de charger le tableau de bord.'}</p>
              <button type="button" className="btn btn-primary btn-sm" style={{ marginTop: 14 }} onClick={loadAll}>
                Réessayer
              </button>
            </div>
          ) : (
          <>
          {/* Page Header (hidden when viewing event detail or full-page creator) */}
          {!selectedEventId && !createMode && (
            <div className="dash-page-head no-print">
              <div>
                {dashboardError && <p role="alert" style={{ color: '#b42318', marginTop: 8 }}>{dashboardError}</p>}
                {createSuccess && <p role="status" style={{ color: 'var(--ok)', marginTop: 8 }}>{createSuccess}</p>}
                <div className="dash-eyebrow">{pageMeta[tab].eyebrow}</div>
                <h1>{pageMeta[tab].title}</h1>
              </div>

              {(tab === 'home' || tab === 'ticketing' || tab === 'votes') && (
                <div className="dash-popover-wrap" ref={createWrapRef}>
                  {tab === 'ticketing' ? (
                    <button type="button" className="btn btn-dark" onClick={() => openCreatePage('ticket')}>
                      <Icon name="plus" size={15} /> Créer un événement
                    </button>
                  ) : tab === 'votes' ? (
                    <button type="button" className="btn btn-dark" onClick={() => openCreatePage('vote')}>
                      <Icon name="plus" size={15} /> Nouveau vote
                    </button>
                  ) : (
                    <>
                      <button
                        type="button"
                        className="btn btn-dark"
                        onClick={() => {
                          setCreateMenuOpen((o) => !o);
                          setNotifOpen(false);
                          setUserMenuOpen(false);
                        }}
                      >
                        <Icon name="plus" size={15} />
                        <span>Créer</span>
                        <Icon name="chevronDown" size={14} />
                      </button>

                      {createMenuOpen && (
                        <div className="dash-popover dash-popover-create" role="menu">
                          <button
                            type="button"
                            className="dash-popover-item"
                            style={{ padding: '10px 12px', alignItems: 'flex-start' }}
                            onClick={() => openCreatePage('ticket')}
                          >
                            <span className="dash-pastel-icon is-ticket" style={{ width: 34, height: 34, borderRadius: 10 }}>
                              <Icon name="ticket" size={16} />
                            </span>
                            <div>
                              <div style={{ fontWeight: 700, fontSize: '0.84rem' }}>Une billetterie</div>
                              <div style={{ fontSize: '0.73rem', color: '#6B7280', fontWeight: 400, marginTop: 1 }}>
                                Billetterie QR et scanner à l&apos;entrée
                              </div>
                            </div>
                          </button>

                          <button
                            type="button"
                            className="dash-popover-item"
                            style={{ padding: '10px 12px', alignItems: 'flex-start' }}
                            onClick={() => openCreatePage('vote')}
                          >
                            <span className="dash-pastel-icon is-vote" style={{ width: 34, height: 34, borderRadius: 10 }}>
                              <Icon name="trophy" size={16} />
                            </span>
                            <div>
                              <div style={{ fontWeight: 700, fontSize: '0.84rem' }}>Un vote</div>
                              <div style={{ fontSize: '0.73rem', color: '#6B7280', fontWeight: 400, marginTop: 1 }}>
                                Votes gratuits, payants ou mixtes
                              </div>
                            </div>
                          </button>
                          <button
                            type="button"
                            className="dash-popover-item"
                            style={{ padding: '10px 12px', alignItems: 'flex-start' }}
                            onClick={() => openCreatePage('donation')}
                          >
                            <span className="dash-pastel-icon is-donation" style={{ width: 34, height: 34, borderRadius: 10 }}>
                              <Icon name="wallet" size={16} />
                            </span>
                            <div>
                              <div style={{ fontWeight: 700, fontSize: '0.84rem' }}>Don / Cagnotte</div>
                              <div style={{ fontSize: '0.73rem', color: '#6B7280', fontWeight: 400, marginTop: 1 }}>
                                Collectez des contributions et suivez-les
                              </div>
                            </div>
                          </button>
                        </div>
                      )}
                    </>
                  )}
                </div>
              )}

              {tab === 'sales' && (
                <button type="button" className="btn btn-dark" onClick={exportSalesPdf}>
                  <Icon name="download" size={15} /> Export PDF
                </button>
              )}

              {tab === 'reports' && (
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <button type="button" className="btn btn-secondary" style={{ backgroundColor: '#FFFFFF' }} onClick={() => switchTab('sales')}>
                    <Icon name="receipt" size={15} /> Détail des ventes
                  </button>
                  <button type="button" className="btn btn-dark" onClick={exportSalesPdf}>
                    <Icon name="download" size={15} /> Export PDF
                  </button>
                </div>
              )}
            </div>
          )}

          {tab === 'donations' && <DonationCampaignsPanel navigate={navigate} kycVerified={kycStatus === 'verified'} />}

          {createMode && dashboardUser.platform_role === 'user' ? (
            <section className="dash-card dash-animate-in" role="alert" style={{ maxWidth: 720, padding: 28 }}>
              <div className="dash-eyebrow">Accès réservé</div>
              <h1>Votre compte est dédié au scan</h1>
              <p className="text-soft" style={{ marginTop: 10 }}>
                Un compte scanneur peut uniquement consulter les événements qui lui sont attribués et scanner leurs billets.
              </p>
              <button type="button" className="btn btn-dark" style={{ marginTop: 20 }} onClick={() => navigate('/dashboard/scanner')}>
                Accéder au scan
              </button>
            </section>
          ) : createMode && userRole !== 'super_admin' && dashboardUser.platform_role !== 'super_admin' &&
          dashboardUser.kycStatus !== 'verified' ? (
            <section className="dash-card dash-animate-in" role="alert" style={{ maxWidth: 720, padding: 28 }}>
              <div className="dash-eyebrow">Vérification requise</div>
              <h1>Vérifiez votre identité d’abord</h1>
              <p className="text-soft" style={{ marginTop: 10 }}>
                Votre identité doit être approuvée avant de créer ou soumettre un vote ou une billetterie.
              </p>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, marginTop: 20 }}>
                <button type="button" className="btn btn-dark" onClick={() => navigate('/dashboard/identite')}>
                  Vérifier mon identité
                </button>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => {
                    setCreateMode(null);
                    navigate('/dashboard');
                  }}
                >
                  Retour au dashboard
                </button>
              </div>
            </section>
          ) : createMode === 'vote' ? (
            <VoteFormPage
              mode="create"
              config={config}
              defaultCountry={dashboardUser.country || 'BJ'}
              onCancel={() => {
                setCreateMode(null);
                if (window.location.pathname === '/dashboard/creer') {
                  window.history.replaceState({}, '', '/dashboard?tab=votes');
                }
              }}
              onSaved={(saved) => {
                setCreateMode(null);
                setTab('votes');
                setSelectedInitialSubTab(undefined);
                setSelectedEventId(null);
                setCreateSuccess('Vote créé en brouillon. Vous le retrouverez dans la liste des votes.');
                if (window.location.pathname === '/dashboard/creer') {
                  window.history.replaceState({}, '', '/dashboard?tab=votes');
                }
                void loadAll();
              }}
            />
          ) : createMode === 'ticket' ? (
            <TicketEventFormPage
              mode="create"
              config={config}
              defaultCountry={dashboardUser.country || 'BJ'}
              onCancel={() => {
                setCreateMode(null);
                if (window.location.pathname === '/dashboard/creer') {
                  window.history.replaceState({}, '', '/dashboard?tab=ticketing');
                }
              }}
              onSaved={(saved) => {
                setCreateMode(null);
                setTab('ticketing');
                setSelectedInitialSubTab(undefined);
                setSelectedEventId(null);
                setCreateSuccess('Billetterie créée en brouillon. Vous la retrouverez dans la liste des événements.');
                if (window.location.pathname === '/dashboard/creer') {
                  window.history.replaceState({}, '', '/dashboard?tab=ticketing');
                }
                void loadAll();
              }}
            />
          ) : selectedEventId ? (
            <div key={selectedEventId} className="dash-animate-in">
              <EventManagerPanel
                eventId={selectedEventId}
                config={config}
                initialSubTab={selectedInitialSubTab}
                onBack={() => {
                  setSelectedEventId(null);
                  setSelectedInitialSubTab(undefined);
                  loadAll();
                }}
                navigate={navigate}
              />
            </div>
          ) : (
            <div key={tab} className="dash-animate-in">
              {(tab === 'wallet' || tab === 'payouts') && !finances && (
                <div className="dash-card" role={financesLoading ? 'status' : 'alert'} aria-live="polite" style={{ padding: 28, textAlign: 'center' }}>
                  {financesLoading ? 'Chargement des données financières…' : dashboardError || 'Impossible de charger les données financières.'}
                  {!financesLoading && (
                    <button type="button" className="btn btn-primary btn-sm" style={{ display: 'block', margin: '14px auto 0' }} onClick={refreshWallet}>
                      Réessayer
                    </button>
                  )}
                </div>
              )}
              {/* ============ ACCUEIL (DASHBOARD HOME) ============ */}
              {tab === 'home' && (
                <div>
                  {renderKycBanner()}

                  {/* 3-Card Top KPI Row */}
                  <div className="dash-overview-kpis">
                    <div className="dash-card-dark" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 14 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <span style={{ fontSize: '0.8rem', color: 'rgba(255,255,255,0.72)' }}>Solde disponible</span>
                        <button
                          type="button"
                          aria-label={showBalance ? 'Masquer le solde' : 'Afficher le solde'}
                          onClick={() => setShowBalance((s) => !s)}
                          style={{
                            width: 32,
                            height: 32,
                            borderRadius: 10,
                            border: '1px solid rgba(255,255,255,0.16)',
                            background: 'rgba(255,255,255,0.06)',
                            color: '#93B4FF',
                            display: 'inline-flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            cursor: 'pointer',
                          }}
                        >
                          <Icon name={showBalance ? 'eyeOff' : 'eye'} size={15} />
                        </button>
                      </div>
                      <div className="tabular-nums" style={{ fontFamily: 'var(--font-display)', fontSize: '1.65rem', fontWeight: 800 }}>
                        {showBalance ? formatMoney(displayBalance, 'XOF') : '••••••'}
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
                        <span style={{ fontSize: '0.74rem', color: 'rgba(255,255,255,0.62)' }}>
                          {kycStatus === 'verified'
                            ? 'Prêt pour reversement Mobile Money.'
                            : 'Vérifiez votre identité pour retirer vos gains.'}
                        </span>
                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          onClick={() => switchTab(kycStatus === 'verified' ? 'payouts' : 'kyc')}
                        >
                          {kycStatus === 'verified' ? 'Retirer' : 'Vérifier mon identité'}
                        </button>
                      </div>
                    </div>

                    <div className="dash-card" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
                      <div className="dash-kpi-label">Montant encaissé</div>
                      <div className="dash-kpi-value tabular-nums" style={{ fontSize: '1.6rem' }}>
                        {formatMoney(overview.kpis.grossRevenue, 'XOF')}
                      </div>
                      <div className="dash-kpi-sub tabular-nums">
                        Commission estimée {formatMoney(overview.kpis.commission, 'XOF')}
                        {' · '}Votre revenu net {formatMoney(overview.kpis.netRevenue, 'XOF')}
                      </div>
                    </div>

                    <div className="dash-card" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
                      <div className="dash-kpi-label">Paiements reçus</div>
                      <div className="dash-kpi-value tabular-nums" style={{ fontSize: '1.6rem' }}>
                        {formatNumber(overview.kpis.paidOrdersCount)}
                      </div>
                      <div className="dash-kpi-sub">votes, billetterie et cagnottes confondus</div>
                    </div>
                  </div>

                  {/* Dark Welcome Hero Banner + 2 Quick-Create Cards (Votes + Billetterie ONLY) */}
                  <div className="dash-welcome-hero">
                    <span className="pill-badge" style={{ backgroundColor: '#8A4CF3', color: '#FFFFFF', marginBottom: 12 }}>
                      <Icon name="sparkles" size={13} /> Bienvenue
                    </span>
                    <h2 style={{ fontSize: 'clamp(1.3rem, 2.5vw, 1.75rem)', fontWeight: 800, color: '#FFFFFF', maxWidth: 520 }}>
                      Lancez votre prochain vote ou billetterie
                    </h2>
                    <p style={{ color: 'rgba(255,255,255,0.72)', fontSize: '0.86rem', maxWidth: 580, marginTop: 8, lineHeight: 1.55 }}>
                      Votes en ligne sécurisés ou billetterie QR instantanée : préparez vos campagnes dès maintenant et suivez chaque paiement en temps réel.
                    </p>
                    <div className="dash-welcome-watermark" aria-hidden="true">
                      <Icon name="trophy" size={180} />
                    </div>
                  </div>

                  <div className="dash-quick-grid">
                    <button type="button" className="dash-quick-card" onClick={() => openCreatePage('ticket')}>
                      <div className="dash-pastel-icon is-ticket">
                        <Icon name="ticket" size={20} />
                      </div>
                      <div>
                        <h3 style={{ fontSize: '1.02rem' }}>Une billetterie</h3>
                        <p className="text-soft" style={{ fontSize: '0.82rem', marginTop: 4 }}>
                          Vente de billets QR sécurisés et scanner d&apos;entrée en direct.
                        </p>
                      </div>
                      <div style={{ fontWeight: 700, fontSize: '0.83rem', color: 'var(--ink)', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                        Créer <Icon name="chevronRight" size={14} />
                      </div>
                    </button>

                    <button type="button" className="dash-quick-card" onClick={() => openCreatePage('vote')}>
                      <div className="dash-pastel-icon is-vote">
                        <Icon name="trophy" size={20} />
                      </div>
                      <div>
                        <h3 style={{ fontSize: '1.02rem' }}>Un vote</h3>
                        <p className="text-soft" style={{ fontSize: '0.82rem', marginTop: 4 }}>
                          Concours, awards, votes gratuits, payants ou mixtes par Mobile Money.
                        </p>
                      </div>
                      <div style={{ fontWeight: 700, fontSize: '0.83rem', color: 'var(--ink)', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                        Créer <Icon name="chevronRight" size={14} />
                      </div>
                    </button>
                  </div>

                  {/* Chart + Recent Payments Row */}
                  <div className="dash-two-col">
                    <div className="dash-card">
                      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 10, marginBottom: 16 }}>
                        <div>
                          <h3>Revenus nets</h3>
                          <div className="text-soft tabular-nums" style={{ fontSize: '0.78rem', marginTop: 2 }}>
                            {formatMoney(overview.kpis.netRevenue, 'XOF')} · {formatNumber(overview.kpis.paidOrdersCount)} paiement(s)
                          </div>
                        </div>
                        <div className="dash-period-bar">
                          {[
                            { id: '7d' as const, label: '7 j' },
                            { id: '30d' as const, label: '30 j' },
                            { id: '12m' as const, label: '12 mois' },
                          ].map((p) => (
                            <button
                              key={p.id}
                              type="button"
                              className={`dash-period-pill ${homeRange === p.id ? 'is-active' : ''}`}
                              onClick={() => setHomeRange(p.id)}
                            >
                              {p.label}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: 8, alignItems: 'end', height: 155, paddingTop: 12 }}>
                        {overview.series.map((bar, idx) => {
                          const scale = homeRange === '7d' ? 0.85 : homeRange === '12m' ? 1 : 0.95;
                          const pct = Math.max(12, Math.round((bar.revenue / maxSeriesRev) * 100 * scale));
                          return (
                            <div key={idx} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6, height: '100%', justifyContent: 'flex-end' }}>
                              <span className="tabular-nums text-soft" style={{ fontSize: '0.7rem' }}>
                                {formatNumber(bar.votes)}
                              </span>
                              <div
                                style={{
                                  width: '100%',
                                  maxWidth: 34,
                                  height: `${pct}%`,
                                  borderRadius: '8px 8px 4px 4px',
                                  backgroundColor: idx === 6 ? '#8A4CF3' : '#0A0C10',
                                  transition: 'height 0.35s ease',
                                }}
                              />
                              <span style={{ fontSize: '0.72rem', fontWeight: 600, color: '#6B7280' }}>{bar.day}</span>
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    <div className="dash-card">
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                        <h3>Derniers paiements</h3>
                        <button type="button" className="btn btn-ghost btn-sm" onClick={() => switchTab('sales')}>
                          Voir tout
                        </button>
                      </div>
                      {overview.recentOrders.length === 0 ? (
                        <div style={{ padding: '28px 10px', textAlign: 'center', color: '#6B7280', fontSize: '0.82rem' }}>
                          Aucun paiement pour le moment.
                        </div>
                      ) : (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                          {overview.recentOrders.slice(0, 5).map((ord) => (
                            <div
                              key={ord.id}
                              style={{
                                display: 'flex',
                                justifyContent: 'space-between',
                                alignItems: 'center',
                                gap: 10,
                                paddingBottom: 10,
                                borderBottom: '1px solid #F1F2F4',
                              }}
                            >
                              <div style={{ minWidth: 0 }}>
                                <div style={{ fontWeight: 600, fontSize: '0.82rem', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                  {ord.event_title}
                                </div>
                                <div style={{ fontSize: '0.72rem', color: '#6B7280' }}>
                                  {ord.type === 'ticket' ? 'Billetterie' : ord.type === 'donation' ? 'Don' : 'Votes'} · {networkLabel(ord.payment_method)}
                                </div>
                              </div>
                              <div style={{ textAlign: 'right', flexShrink: 0 }}>
                                <div className="tabular-nums" style={{ fontWeight: 700, fontSize: '0.84rem' }}>
                                  {formatMoney(ord.amount, ord.currency)}
                                </div>
                                <span
                                  className={`pill-badge ${ord.status === 'paid' ? 'pill-ok' : ord.status === 'failed' ? 'pill-danger' : 'pill-warn'}`}
                                  style={{ fontSize: '0.66rem', padding: '2px 7px' }}
                                >
                                  {statusLabel(ord.status)}
                                </span>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* ============ BILLETTERIE (MES ÉVÉNEMENTS) ============ */}
              {tab === 'ticketing' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                  {renderKycBanner()}

                  <div className="dash-filter-bar">
                    {[
                      { id: 'all' as const, label: 'Tous' },
                      { id: 'draft' as const, label: 'Brouillons' },
                      { id: 'pending' as const, label: 'En attente' },
                      { id: 'rejected' as const, label: 'Refusés' },
                      { id: 'live' as const, label: 'Publiés' },
                      { id: 'closed' as const, label: 'Ventes fermées' },
                      { id: 'cancelled' as const, label: 'Annulés' },
                      { id: 'ended' as const, label: 'Terminés' },
                    ].map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        className={`dash-filter-pill ${ticketFilter === f.id ? 'is-active' : ''}`}
                        onClick={() => setTicketFilter(f.id)}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>

                  {(() => {
                    const filtered = ticketEvents.filter((ev) => {
                      if (ticketFilter === 'all') return true;
                      if (ticketFilter === 'draft') return ev.status === 'draft';
                      if (ticketFilter === 'live') return ev.status === 'live' || ev.status === 'upcoming';
                      return ev.status === ticketFilter;
                    });
                    if (filtered.length === 0) {
                      return (
                        <div className="dash-card" style={{ padding: 36, textAlign: 'center' }}>
                          <span className="dash-pastel-icon is-ticket" style={{ margin: '0 auto 12px' }}>
                            <Icon name="ticket" size={20} />
                          </span>
                          <h3>{ticketEvents.length === 0 ? 'Aucune billetterie pour le moment' : 'Aucun événement dans ce filtre'}</h3>
                          <p className="text-soft" style={{ fontSize: '0.84rem', marginTop: 6, marginBottom: 16 }}>
                            Créez votre événement et configurez vos catégories de billets QR.
                          </p>
                          <button type="button" className="btn btn-dark" onClick={() => openCreatePage('ticket')}>
                            <Icon name="plus" size={15} /> Créer un événement
                          </button>
                        </div>
                      );
                    }
                    return (
                      <div className="dash-list-grid">
                        {filtered.map((ev) => {
                          const stock = Number(ev.tickets_stock ?? 0);
                          const sold = Number(ev.tickets_sold ?? ev.ticket_count ?? 0);
                          const typesCount = Number(ev.ticket_types_count ?? 0);
                          const pct = stock > 0 ? Math.min(100, Math.round((sold / stock) * 100)) : 0;
                          return (
                            <article key={ev.id} className="dash-ticket-card">
                              <div className="dash-ticket-card-media">
                                <img
                                  src={ev.cover_image || '/src/assets/images/event_music_awards_1796410277761.jpg'}
                                  alt={ev.title}
                                  style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                                />
                                <span
                                  className={`pill-badge ${ev.status === 'live' ? 'pill-ok' : ev.status === 'ended' ? 'pill-warn' : 'pill-neutral'}`}
                                  style={{ position: 'absolute', top: 12, left: 12, fontSize: '0.7rem', padding: '3px 10px' }}
                                >
                                  {statusLabel(ev.status)}
                                </span>
                                {ev.visibility === 'unlisted' && (
                                  <span
                                    className="pill-badge"
                                    style={{ position: 'absolute', top: 12, right: 12, backgroundColor: 'rgba(10,12,16,0.75)', color: '#FFFFFF', fontSize: '0.68rem', padding: '3px 9px' }}
                                  >
                                    Non répertorié
                                  </span>
                                )}
                              </div>

                              <div style={{ padding: '14px 16px', display: 'flex', flexDirection: 'column', gap: 10, flex: 1, justifyContent: 'space-between' }}>
                                <div>
                                  <div style={{ fontSize: '0.75rem', color: '#6B7280', fontWeight: 600 }}>
                                    {ev.starts_at ? formatDateShort(ev.starts_at) : ''}
                                  </div>
                                  <h3 style={{ fontSize: '1.02rem', marginTop: 3 }}>{ev.title}</h3>
                                  {ev.rejection_reason && (
                                    <p role="alert" style={{ color: '#B42318', fontSize: '0.78rem', marginTop: 6 }}>
                                      Motif du refus : {ev.rejection_reason}
                                    </p>
                                  )}
                                  {(ev.venue || ev.city) && (
                                    <div style={{ fontSize: '0.78rem', color: '#6B7280', marginTop: 2 }}>
                                      {[ev.venue, ev.city].filter(Boolean).join(', ')}
                                    </div>
                                  )}
                                </div>

                                <div>
                                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.76rem', marginBottom: 5 }}>
                                    <span className="text-soft">Billets vendus</span>
                                    <strong className="tabular-nums">{sold} / {stock}</strong>
                                  </div>
                                  <div className="progress-track" style={{ height: 5 }}>
                                    <div className="progress-fill" style={{ width: `${pct}%` }} />
                                  </div>
                                </div>

                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingTop: 10, borderTop: '1px solid #F1F2F4' }}>
                                  <span style={{ fontSize: '0.77rem', color: '#6B7280', fontWeight: 600 }}>
                                    {typesCount === 0 ? 'Aucun billet' : `${typesCount} type${typesCount > 1 ? 's' : ''} de billet`}
                                  </span>
                                  <button
                                    type="button"
                                    className="btn btn-dark btn-sm"
                                    onClick={() => {
                                      setSelectedInitialSubTab(typesCount === 0 || ev.status === 'draft' ? 'details' : 'sales');
                                      setSelectedEventId(ev.id);
                                    }}
                                  >
                                    Gérer
                                  </button>
                                </div>
                              </div>
                            </article>
                          );
                        })}
                      </div>
                    );
                  })()}
                </div>
              )}

              {/* ============ VOTES ============ */}
              {tab === 'votes' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                  {renderKycBanner()}

                  <div className="dash-filter-bar">
                    {[
                      { id: 'all' as const, label: 'Tous' },
                      { id: 'live' as const, label: 'En direct' },
                      { id: 'draft' as const, label: 'Brouillons' },
                      { id: 'pending' as const, label: 'En attente' },
                      { id: 'rejected' as const, label: 'Refusés' },
                      { id: 'ended' as const, label: 'Clôturés' },
                    ].map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        className={`dash-filter-pill ${voteFilter === f.id ? 'is-active' : ''}`}
                        onClick={() => setVoteFilter(f.id)}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>

                  {(() => {
                    const filtered = voteEvents.filter((ev) => {
                      if (voteFilter === 'all') return true;
                      if (voteFilter === 'draft') return ev.status === 'draft' || ev.status === 'upcoming';
                      return ev.status === voteFilter;
                    });
                    if (filtered.length === 0) {
                      return (
                        <div className="dash-card" style={{ padding: 36, textAlign: 'center' }}>
                          <span className="dash-pastel-icon is-vote" style={{ margin: '0 auto 12px' }}>
                            <Icon name="trophy" size={20} />
                          </span>
                          <h3>{voteEvents.length === 0 ? 'Aucun vote pour le moment' : 'Aucun vote dans ce filtre'}</h3>
                          <p className="text-soft" style={{ fontSize: '0.84rem', marginTop: 6, marginBottom: 16 }}>
                            Lancez votre premier vote en ligne sécurisé (gratuit, payant ou mixte).
                          </p>
                          <button type="button" className="btn btn-dark" onClick={() => openCreatePage('vote')}>
                            <Icon name="plus" size={15} /> Nouveau vote
                          </button>
                        </div>
                      );
                    }
                    return (
                      <div className="dash-list-grid">
                        {filtered.map((ev) => {
                          const modeText =
                            ev.vote_mode === 'free'
                              ? 'Vote Gratuit'
                              : ev.vote_mode === 'mixed'
                                ? 'Vote Mixte'
                                : 'Vote Payant';
                          return (
                            <button
                              key={ev.id}
                              type="button"
                              className="dash-vote-card"
                              onClick={() => {
                                setSelectedInitialSubTab(undefined);
                                setSelectedEventId(ev.id);
                              }}
                            >
                              <div style={{ display: 'flex', gap: 14, alignItems: 'center' }}>
                                <img
                                  src={ev.cover_image || '/src/assets/images/hero_awards_stage_1796410276820.jpg'}
                                  alt={ev.title}
                                  style={{ width: 62, height: 62, borderRadius: 14, objectFit: 'cover', flexShrink: 0, border: '1px solid #EAEAEA' }}
                                />
                                <div style={{ minWidth: 0, flex: 1 }}>
                                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                                    <span style={{ fontSize: '0.75rem', color: '#6B7280', fontWeight: 600 }}>{modeText}</span>
                                    <span
                                      className={`pill-badge ${ev.status === 'live' ? 'pill-ok' : ev.status === 'ended' ? 'pill-warn' : 'pill-neutral'}`}
                                      style={{ fontSize: '0.68rem', padding: '2px 8px' }}
                                    >
                                      {statusLabel(ev.status)}
                                    </span>
                                  </div>
                                  <h3 style={{ fontSize: '1.02rem', marginTop: 4, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                    {ev.title}
                                  </h3>
                                  {ev.rejection_reason && (
                                    <p role="alert" style={{ color: '#B42318', fontSize: '0.78rem', marginTop: 6 }}>
                                      Motif du refus : {ev.rejection_reason}
                                    </p>
                                  )}
                                </div>
                              </div>

                              <div
                                style={{
                                  display: 'flex',
                                  justifyContent: 'space-between',
                                  alignItems: 'center',
                                  flexWrap: 'wrap',
                                  gap: 8,
                                  paddingTop: 10,
                                  borderTop: '1px solid #F1F2F4',
                                  fontSize: '0.76rem',
                                  color: '#6B7280',
                                }}
                              >
                                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                                  <Icon name="calendar" size={13} />
                                  {ev.starts_at ? formatDateShort(ev.starts_at) : ''} → {ev.ends_at ? formatDateShort(ev.ends_at) : ''}
                                </span>
                                {ev.vote_mode !== 'free' && (
                                  <strong className="tabular-nums" style={{ color: 'var(--ink)' }}>
                                    {formatMoney(ev.vote_price || 0, ev.currency)} / vote
                                  </strong>
                                )}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    );
                  })()}
                </div>
              )}

              {/* ============ VENTES (SALES) ============ */}
              {tab === 'sales' && (
                <div>
                  {renderKycBanner()}

                  {/* Filters Box */}
                  <div className="dash-card" style={{ marginBottom: 16, display: 'flex', flexDirection: 'column', gap: 14 }}>
                    <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'flex-end', gap: 12 }}>
                      <div>
                        <div className="vl-label" style={{ marginBottom: 6 }}>Période (date de paiement)</div>
                        <div className="dash-period-bar">
                          {[
                            { id: '7d' as const, label: '7 j' },
                            { id: '30d' as const, label: '30 j' },
                            { id: 'month' as const, label: 'Mois en cours' },
                            { id: 'all' as const, label: 'Tout' },
                          ].map((p) => (
                            <button
                              key={p.id}
                              type="button"
                              className={`dash-period-pill ${salesPeriod === p.id ? 'is-active' : ''}`}
                              onClick={() => setSalesPeriod(p.id)}
                            >
                              {p.label}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
                        <div className="vl-field" style={{ minWidth: 140 }}>
                          <label className="vl-label">Du</label>
                          <input type="date" className="vl-input" value={salesDateFrom} onChange={(e) => setSalesDateFrom(e.target.value)} />
                        </div>
                        <div className="vl-field" style={{ minWidth: 140 }}>
                          <label className="vl-label">Au</label>
                          <input type="date" className="vl-input" value={salesDateTo} onChange={(e) => setSalesDateTo(e.target.value)} />
                        </div>
                      </div>
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 10 }}>
                      <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                        <span style={{ position: 'absolute', left: 12, color: '#6B7280', display: 'flex' }}>
                          <Icon name="search" size={14} />
                        </span>
                        <input
                          className="vl-input"
                          style={{ paddingLeft: 34 }}
                          placeholder="Nom, e-mail, numéro ou référence"
                          value={salesQuery}
                          onChange={(e) => setSalesQuery(e.target.value)}
                        />
                      </div>

                      <select className="vl-select" value={salesService} onChange={(e) => setSalesService(e.target.value as typeof salesService)}>
                        <option value="all">Tous les services</option>
                        <option value="vote">Votes</option>
                        <option value="ticket">Billetterie</option>
                        <option value="donation">Dons / Cagnottes</option>
                      </select>

                      <select className="vl-select" value={salesStatus} onChange={(e) => setSalesStatus(e.target.value as typeof salesStatus)}>
                        <option value="all">Tous les statuts</option>
                        <option value="paid">Payé</option>
                        <option value="pending">En attente</option>
                        <option value="failed">Échoué</option>
                      </select>

                      <select className="vl-select" value={salesNetwork} onChange={(e) => setSalesNetwork(e.target.value)}>
                        <option value="all">Tous les réseaux</option>
                        <option value="wave">Wave</option>
                        <option value="orange_money">Orange Money</option>
                        <option value="mtn_momo">MTN MoMo</option>
                        <option value="card">Carte bancaire</option>
                      </select>
                    </div>
                  </div>

                  {/* 5 KPI Cards Row */}
                  <div className="dash-sales-kpis">
                    <div className="dash-kpi-card is-dark">
                      <div className="dash-kpi-label">Net encaissé</div>
                      <div className="dash-kpi-value tabular-nums">{formatMoney(salesNet, 'XOF')}</div>
                      <div className="dash-kpi-sub">après frais de paiement</div>
                    </div>
                    <div className="dash-kpi-card">
                      <div className="dash-kpi-label">Chiffre d&apos;affaires brut</div>
                      <div className="dash-kpi-value tabular-nums">{formatMoney(salesGross, 'XOF')}</div>
                      <div className="dash-kpi-sub">hors frais de service</div>
                    </div>
                    <div className="dash-kpi-card">
                      <div className="dash-kpi-label">Commission prélevée au retrait</div>
                      <div className="dash-kpi-value tabular-nums">{formatMoney(finances?.summary.commission ?? 0, 'XOF')}</div>
                      <div className="dash-kpi-sub">
                        {overview.commissionRates.vote} % votes · {overview.commissionRates.ticket} % billets · {overview.commissionRates.donation} % dons
                      </div>
                    </div>
                    <div className="dash-kpi-card">
                      <div className="dash-kpi-label">Remboursements</div>
                      <div className="dash-kpi-value tabular-nums">0 F</div>
                      <div className="dash-kpi-sub">aucun remboursement</div>
                    </div>
                    <div className="dash-kpi-card">
                      <div className="dash-kpi-label">Nombre de ventes</div>
                      <div className="dash-kpi-value tabular-nums">{formatNumber(paidSales.length)}</div>
                      <div className="dash-kpi-sub">commandes payées</div>
                    </div>
                  </div>

                  {/* Breakdown Row */}
                  <div className="dash-quick-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))' }}>
                    <div className="dash-card">
                      <h3 style={{ marginBottom: 10 }}>Par service</h3>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 8, fontSize: '0.82rem' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                          <span className="text-soft">Votes en ligne</span>
                          <strong className="tabular-nums">{formatMoney(voteSalesTotal, 'XOF')}</strong>
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                          <span className="text-soft">Billetterie QR</span>
                          <strong className="tabular-nums">{formatMoney(ticketSalesTotal, 'XOF')}</strong>
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                          <span className="text-soft">Dons / Cagnottes reçus</span>
                          <strong className="tabular-nums">{formatMoney(donationSalesTotal, 'XOF')}</strong>
                        </div>
                      </div>
                    </div>

                    <div className="dash-card">
                      <h3 style={{ marginBottom: 10 }}>Par réseau</h3>
                      {networkBreakdown.length === 0 ? (
                        <div className="text-soft" style={{ fontSize: '0.8rem' }}>Aucune transaction sur la sélection.</div>
                      ) : (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 8, fontSize: '0.82rem' }}>
                          {networkBreakdown.map(([net, total]) => (
                            <div key={net} style={{ display: 'flex', justifyContent: 'space-between' }}>
                              <span className="text-soft">{networkLabel(net)}</span>
                              <strong className="tabular-nums">{formatMoney(total, 'XOF')}</strong>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="dash-card">
                      <h3 style={{ marginBottom: 10 }}>Commission au retrait</h3>
                      <div style={{ fontSize: '0.82rem', display: 'flex', flexDirection: 'column', gap: 6 }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                          <span className="text-soft">Votes</span>
                          <strong>{overview.commissionRates.vote} %</strong>
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                          <span className="text-soft">Billetterie</span>
                          <strong>{overview.commissionRates.ticket} %</strong>
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                          <span className="text-soft">Dons / Cagnottes</span>
                          <strong>{overview.commissionRates.donation} %</strong>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Sales Table */}
                  <div className="dash-table-wrap">
                    <table className="dash-table">
                      <thead>
                        <tr>
                          <th>Référence</th>
                          <th>Événement / Service</th>
                          <th>Client</th>
                          <th>Réseau</th>
                          <th>Montant</th>
                          <th>Statut</th>
                          <th>Date</th>
                        </tr>
                      </thead>
                      <tbody>
                        {filteredSales.length === 0 ? (
                          <tr>
                            <td colSpan={7} style={{ textAlign: 'center', color: '#6B7280', padding: 28 }}>
                              Aucune vente trouvée pour ces filtres.
                            </td>
                          </tr>
                        ) : (
                          filteredSales.map((ord) => (
                            <tr key={ord.id}>
                              <td className="tabular-nums" style={{ fontWeight: 600 }}>{ord.aggregator_ref || ord.id}</td>
                              <td>
                                <div style={{ fontWeight: 600 }}>{ord.event_title}</div>
                                <div style={{ fontSize: '0.73rem', color: '#6B7280' }}>{ord.type === 'ticket' ? 'Billetterie' : ord.type === 'donation' ? 'Dons' : 'Votes'}</div>
                              </td>
                              <td>
                                <div>{ord.buyer_name || 'Votant'}</div>
                                <div style={{ fontSize: '0.73rem', color: '#6B7280' }}>{ord.phone}</div>
                              </td>
                              <td>{networkLabel(ord.payment_method)}</td>
                              <td className="tabular-nums" style={{ fontWeight: 700 }}>{formatMoney(ord.amount, ord.currency)}</td>
                              <td>
                                <span className={`pill-badge ${ord.status === 'paid' ? 'pill-ok' : ord.status === 'failed' ? 'pill-danger' : 'pill-warn'}`} style={{ fontSize: '0.7rem', padding: '3px 9px' }}>
                                  {statusLabel(ord.status)}
                                </span>
                              </td>
                              <td style={{ color: '#6B7280', fontSize: '0.78rem' }}>{formatDateShort(ord.created_at)}</td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>

                    <div className="dash-mobile-cards">
                      {filteredSales.length === 0 ? (
                        <div style={{ padding: 24, textAlign: 'center', color: '#6B7280', fontSize: '0.82rem' }}>
                          Aucune vente trouvée.
                        </div>
                      ) : (
                        filteredSales.map((ord) => (
                          <div key={ord.id} className="dash-mobile-card-row">
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                              <strong style={{ fontSize: '0.86rem' }}>{ord.event_title}</strong>
                              <strong className="tabular-nums" style={{ fontSize: '0.86rem' }}>{formatMoney(ord.amount, ord.currency)}</strong>
                            </div>
                            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.76rem', color: '#6B7280' }}>
                              <span>{ord.buyer_name} · {networkLabel(ord.payment_method)}</span>
                              <span>{statusLabel(ord.status)}</span>
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* ============ PORTEFEUILLE (WALLET) ============ */}
              {tab === 'wallet' && (financesLoading ? (
                <div className="dash-card" style={{ padding: 48, display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: 280 }}>
                  <PegtopLoader label="Chargement du portefeuille..." />
                </div>
              ) : finances ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                  {renderKycBanner()}

                  <div className="dash-card-dark" style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 16 }}>
                    <div>
                      <span className="pill-badge" style={{ backgroundColor: '#8A4CF3', color: '#FFFFFF' }}>
                        Commission appliquée au retrait
                      </span>
                      <div style={{ fontSize: '0.8rem', color: 'rgba(255,255,255,0.7)', marginTop: 12 }}>
                        Solde disponible après clôture · votes {finances.summary.voteCommissionPercent} % · billets {finances.summary.ticketCommissionPercent} %
                      </div>
                      <div className="tabular-nums" style={{ fontFamily: 'var(--font-display)', fontSize: '1.9rem', fontWeight: 800, marginTop: 2 }}>
                        {formatMoney(finances.summary.availableBalance, 'XOF')}
                      </div>
                      <div style={{ fontSize: '0.72rem', color: 'rgba(255,255,255,0.7)', marginTop: 5 }}>
                        La commission est prélevée au moment du retrait.
                      </div>
                    </div>
                    <button
                      type="button"
                      className="btn btn-light"
                      onClick={() => switchTab(kycStatus === 'verified' ? 'payouts' : 'kyc')}
                    >
                      {kycStatus === 'verified' ? 'Demander un retrait' : 'Vérifier mon identité'}
                    </button>
                  </div>

                  <div className="dash-kpi-grid">
                    <div className="dash-kpi-card">
                      <div className="dash-kpi-label">Montant encaissé</div>
                      <div className="dash-kpi-value tabular-nums">{formatMoney(finances.summary.gross, 'XOF')}</div>
                    </div>
                    <div className="dash-kpi-card">
                      <div className="dash-kpi-label">Frais passerelle</div>
                      <div className="dash-kpi-value tabular-nums">{formatMoney(finances.summary.paymentFee, 'XOF')}</div>
                    </div>
                    <div className="dash-kpi-card">
                      <div className="dash-kpi-label">Commission VotesLab</div>
                      <div className="dash-kpi-value tabular-nums">{formatMoney(finances.summary.commission, 'XOF')}</div>
                    </div>
                    <div className="dash-kpi-card">
                      <div className="dash-kpi-label">Votre revenu net</div>
                      <div className="dash-kpi-value tabular-nums">{formatMoney(finances.summary.net, 'XOF')}</div>
                    </div>
                  </div>

                  <div className="dash-table-wrap">
                    <div style={{ padding: '14px 16px', borderBottom: '1px solid #EAEAEA' }}>
                      <h3>Mouvements du portefeuille</h3>
                      <p style={{ marginTop: 6, color: '#6B7280', fontSize: '0.8rem' }}>
                        Commission VotesLab calculée sur le montant payé ({finances.summary.voteCommissionPercent} % votes, {finances.summary.ticketCommissionPercent} % billets, {finances.summary.donationCommissionPercent} % dons) ; frais SasPay comptabilisés séparément. Revenu net = net SasPay − commission VotesLab.
                      </p>
                    </div>
                    <table className="dash-table">
                      <thead>
                        <tr>
                          <th>Événement</th>
                          <th>Type</th>
                          <th>Brut</th>
                          <th>Frais</th>
                          <th>Commission</th>
                          <th>Votre revenu net</th>
                          <th>Date</th>
                        </tr>
                      </thead>
                      <tbody>
                        {finances.ledger.length === 0 ? (
                          <tr>
                            <td colSpan={7} style={{ textAlign: 'center', color: '#6B7280', padding: 24 }}>
                              Aucun mouvement enregistré.
                            </td>
                          </tr>
                        ) : (
                          finances.ledger.map((row) => (
                            <tr key={row.id}>
                              <td style={{ fontWeight: 600 }}>{row.event_title}</td>
                              <td>{row.order_type === 'ticket' ? 'Billetterie' : row.order_type === 'donation' ? 'Dons' : 'Votes'}</td>
                              <td className="tabular-nums">{formatMoney(row.customer_paid_amount, row.currency)}</td>
                              <td className="tabular-nums">{formatMoney(row.payment_fee, row.currency)}</td>
                              <td className="tabular-nums">{formatMoney(row.platform_commission, row.currency)}</td>
                              <td className="tabular-nums" style={{ fontWeight: 700, color: 'var(--ok)' }}>
                                +{formatMoney(row.organizer_net, row.currency)}
                              </td>
                              <td style={{ color: '#6B7280', fontSize: '0.78rem' }}>{formatDateShort(row.created_at)}</td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              ) : null)}

              {/* ============ RETRAITS (PAYOUTS) ============ */}
              {tab === 'payouts' && finances && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                  {renderKycBanner()}

                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(290px, 1fr))', gap: 18 }}>
                    <form onSubmit={handlePayoutRequest} className="dash-card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <h3>Demander un retrait</h3>
                        <span className="pill-badge pill-accent tabular-nums">
                          Dispo : {formatMoney(finances.summary.availableBalance, 'XOF')}
                        </span>
                      </div>
                      {payoutErr && <div style={{ padding: '8px 12px', borderRadius: 10, backgroundColor: 'var(--danger-tint)', color: 'var(--danger)', fontSize: '0.8rem' }}>{payoutErr}</div>}
                      {payoutMsg && <div style={{ padding: '8px 12px', borderRadius: 10, backgroundColor: 'var(--ok-tint)', color: 'var(--ok)', fontSize: '0.8rem', fontWeight: 600 }}>{payoutMsg}</div>}
                      <div className="vl-field">
                        <label className="vl-label">Montant (FCFA)</label>
                        <input type="number" required min={5000} className="vl-input tabular-nums" placeholder="Min. 5 000" value={payoutAmount} onChange={(e) => setPayoutAmount(e.target.value)} />
                      </div>
                      <div className="vl-field">
                        <label className="vl-label">Pays du numéro</label>
                        <select
                          className="vl-select"
                          value={payoutCountry}
                          onChange={(e) => {
                            const country = config.countries.find((item) => item.code === e.target.value);
                            setPayoutCountry(e.target.value);
                            setPayoutMethod(country?.operators[0]?.id || '');
                          }}
                        >
                          {config.countries.map((country) => <option key={country.code} value={country.code}>{country.name}</option>)}
                        </select>
                      </div>
                      <div className="vl-field">
                        <label className="vl-label">Opérateur de paiement</label>
                        <select className="vl-select" required value={payoutMethod} onChange={(e) => setPayoutMethod(e.target.value)}>
                          {(config.countries.find((item) => item.code === payoutCountry)?.operators || []).map((operator) => (
                            <option key={operator.id} value={operator.id}>{operator.label}</option>
                          ))}
                        </select>
                      </div>
                      <div className="vl-field">
                        <label className="vl-label">Numéro Mobile Money</label>
                        <input type="tel" required className="vl-input" value={payoutAccount} onChange={(e) => setPayoutAccount(e.target.value)} />
                      </div>
                      <div className="vl-field">
                        <label className="vl-label">Nom du titulaire du numéro</label>
                        <input type="text" required className="vl-input" value={payoutHolderName} onChange={(e) => setPayoutHolderName(e.target.value)} />
                      </div>
                      {(() => {
                        const requested = Math.max(0, Math.floor(Number(payoutAmount) || 0));
                        const voteAvailable = finances.summary.availableVoteBalance;
                        const ticketAvailable = finances.summary.availableTicketBalance;
                        const donationAvailable = finances.summary.availableDonationBalance;
                        const availableTotal = voteAvailable + ticketAvailable + donationAvailable;
                        const votePart = availableTotal > 0
                          ? Math.min(requested, Math.round((requested * voteAvailable) / availableTotal))
                          : 0;
                        const ticketPart = Math.min(
                          Math.max(0, requested - votePart),
                          availableTotal > 0 ? Math.round((requested * ticketAvailable) / availableTotal) : 0,
                        );
                        const donationPart = Math.max(0, requested - votePart - ticketPart);
                        const commission = Math.round((votePart * finances.summary.voteCommissionPercent) / 100) +
                          Math.round((ticketPart * finances.summary.ticketCommissionPercent) / 100) +
                          Math.round((donationPart * finances.summary.donationCommissionPercent) / 100);
                        return (
                          <div className="dash-card" style={{ padding: 12, display: 'grid', gap: 5, fontSize: '0.8rem' }}>
                            <div>Montant demandé (brut) : <strong>{formatMoney(requested, 'XOF')}</strong></div>
                            <div>
                              Commission ({finances.summary.voteCommissionPercent} % votes · {finances.summary.ticketCommissionPercent} % billets · {finances.summary.donationCommissionPercent} % dons) :{' '}
                              <strong>{formatMoney(commission, 'XOF')}</strong>
                            </div>
                            <div>Net à verser : <strong>{formatMoney(Math.max(0, requested - commission), 'XOF')}</strong></div>
                            <p className="text-soft" style={{ margin: 0 }}>
                              La commission est prélevée au moment du retrait. Les revenus ne sont retirables qu’après la clôture de l’événement.
                            </p>
                          </div>
                        );
                      })()}
                      <button type="submit" className="btn btn-dark" disabled={payoutSaving}>
                        {payoutSaving ? 'Envoi en cours…' : 'Envoyer la demande'}
                      </button>
                    </form>

                    <div className="dash-card">
                      <h3 style={{ marginBottom: 12 }}>Historique des retraits</h3>
                      {finances.payouts.length === 0 ? (
                        <div style={{ padding: '24px 0', textAlign: 'center', color: '#6B7280', fontSize: '0.82rem' }}>
                          Aucun retrait effectué pour le moment.
                        </div>
                      ) : (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                          {finances.payouts.map((py) => (
                            <div key={py.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingBottom: 10, borderBottom: '1px solid #F1F2F4' }}>
                              <div>
                                <strong className="tabular-nums" style={{ fontSize: '0.88rem' }}>{formatMoney(py.amount, py.currency)}</strong>
                                <div style={{ fontSize: '0.75rem', color: '#6B7280' }}>
                                  {networkLabel(py.method)} · {py.account_details} · {formatDateShort(py.requested_at)}
                                  {Number(py.commission_amount) > 0 && ` · Commission ${formatMoney(Number(py.commission_amount), py.currency)} · Net ${formatMoney(Number(py.net_amount), py.currency)}`}
                                </div>
                              </div>
                              <span className={`pill-badge ${py.status === 'paid' ? 'pill-ok' : 'pill-warn'}`} style={{ fontSize: '0.7rem', padding: '3px 9px' }}>
                                {statusLabel(py.status)}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* ============ RAPPORTS (REPORTS) ============ */}
              {tab === 'reports' && (
                <div>
                  {/* Period Card */}
                  <div className="dash-card" style={{ marginBottom: 16 }}>
                    <div className="vl-label" style={{ marginBottom: 8 }}>Période (date de paiement)</div>
                    <div className="dash-period-bar">
                      {[
                        { id: '7d' as const, label: '7 j' },
                        { id: '30d' as const, label: '30 j' },
                        { id: '90d' as const, label: '90 j' },
                        { id: '12m' as const, label: '12 mois' },
                        { id: 'all' as const, label: 'Tout' },
                      ].map((p) => (
                        <button
                          key={p.id}
                          type="button"
                          className={`dash-period-pill ${reportPeriod === p.id ? 'is-active' : ''}`}
                          onClick={() => {
                            setReportPeriod(p.id);
                            apiFetch<OverviewPayload>('/api/dashboard/overview')
                              .then(updateOverview)
                              .catch(() => setDashboardError('Impossible de charger les rapports.'));
                          }}
                        >
                          {p.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <>
                  {/* 6 KPI Cards Row */}
                  <div className="dash-reports-kpis">
                    <div className="dash-kpi-card is-dark">
                      <div className="dash-kpi-label">Votre revenu net</div>
                      <div className="dash-kpi-value tabular-nums">{formatMoney(overview.kpis.netRevenue, 'XOF')}</div>
                      <div className="dash-kpi-sub">après commission</div>
                    </div>
                    <div className="dash-kpi-card">
                      <div className="dash-kpi-label">Montant encaissé</div>
                      <div className="dash-kpi-value tabular-nums">{formatMoney(overview.kpis.grossRevenue, 'XOF')}</div>
                    </div>
                    <div className="dash-kpi-card">
                      <div className="dash-kpi-label">Frais de service</div>
                      <div className="dash-kpi-value tabular-nums">{formatMoney(overview.kpis.paymentFee, 'XOF')}</div>
                      <div className="dash-kpi-sub">passerelles Mobile Money</div>
                    </div>
                    <div className="dash-kpi-card">
                      <div className="dash-kpi-label">Commission VotesLab</div>
                      <div className="dash-kpi-value tabular-nums">{formatMoney(overview.kpis.commission, 'XOF')}</div>
                    </div>
                    <div className="dash-kpi-card">
                      <div className="dash-kpi-label">Commandes payées</div>
                      <div className="dash-kpi-value tabular-nums">{formatNumber(overview.kpis.paidOrdersCount)}</div>
                    </div>
                    <div className="dash-kpi-card">
                      <div className="dash-kpi-label">Remboursements</div>
                      <div className="dash-kpi-value tabular-nums">0</div>
                      <div className="dash-kpi-sub">aucun montant</div>
                    </div>
                  </div>

                  {/* Revenus nets chart card */}
                  <div className="dash-card" style={{ marginBottom: 16 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
                      <h3>Revenus nets</h3>
                      <span className="text-soft" style={{ fontSize: '0.78rem' }}>
                        Période sélectionnée : {reportPeriod}
                      </span>
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: 10, alignItems: 'end', height: 150 }}>
                      {overview.series.map((bar, idx) => {
                        const pct = Math.max(12, Math.round((bar.revenue / maxSeriesRev) * 100));
                        return (
                          <div key={idx} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6, height: '100%', justifyContent: 'flex-end' }}>
                            <span className="tabular-nums text-soft" style={{ fontSize: '0.7rem' }}>
                              {formatMoney(bar.revenue, 'XOF')}
                            </span>
                            <div
                              style={{
                                width: '100%',
                                maxWidth: 40,
                                height: `${pct}%`,
                                borderRadius: '8px 8px 4px 4px',
                                backgroundColor: idx === 6 ? '#8A4CF3' : '#0A0C10',
                              }}
                            />
                            <span style={{ fontSize: '0.73rem', fontWeight: 600, color: '#6B7280' }}>{bar.day}</span>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Par service + Top candidats */}
                  <div className="dash-quick-grid">
                    <div className="dash-card">
                      <h3 style={{ marginBottom: 12 }}>Par service</h3>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '10px 12px', borderRadius: 12, backgroundColor: '#F6F6F4' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                            <span className="dash-pastel-icon is-vote" style={{ width: 32, height: 32, borderRadius: 9 }}>
                              <Icon name="trophy" size={15} />
                            </span>
                            <span style={{ fontWeight: 600 }}>Votes en ligne</span>
                          </div>
                          <strong className="tabular-nums">{formatNumber(overview.kpis.totalVotes)} votes</strong>
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '10px 12px', borderRadius: 12, backgroundColor: '#F6F6F4' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                            <span className="dash-pastel-icon is-ticket" style={{ width: 32, height: 32, borderRadius: 9 }}>
                              <Icon name="ticket" size={15} />
                            </span>
                            <span style={{ fontWeight: 600 }}>Billetterie QR</span>
                          </div>
                          <strong className="tabular-nums">{formatNumber(overview.kpis.ticketsSold)} billets</strong>
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '10px 12px', borderRadius: 12, backgroundColor: '#F6F6F4' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                            <span className="dash-pastel-icon is-ticket" style={{ width: 32, height: 32, borderRadius: 9 }}>
                              <Icon name="wallet" size={15} />
                            </span>
                            <span style={{ fontWeight: 600 }}>Dons / Cagnottes reçus</span>
                          </div>
                          <strong className="tabular-nums">{formatMoney(donationSalesTotal, 'XOF')}</strong>
                        </div>
                      </div>
                    </div>

                    <div className="dash-card">
                      <h3 style={{ marginBottom: 12 }}>Top candidats</h3>
                      {overview.topCandidates.length === 0 ? (
                        <div className="text-soft" style={{ fontSize: '0.82rem' }}>Aucun candidat enregistré.</div>
                      ) : (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                          {overview.topCandidates.slice(0, 5).map((cand, i) => (
                            <div key={cand.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '6px 0', borderBottom: '1px solid #F1F2F4' }}>
                              <div style={{ minWidth: 0 }}>
                                <span style={{ fontWeight: 700, fontSize: '0.82rem' }}>
                                  #{i + 1} · {cand.name}
                                </span>
                                <div style={{ fontSize: '0.72rem', color: '#6B7280', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                  {cand.event_title}
                                </div>
                              </div>
                              <span className="pill-badge pill-accent tabular-nums" style={{ fontSize: '0.72rem', padding: '3px 9px' }}>
                                {formatNumber(cand.votes_sum)} votes
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                  </>
                </div>
              )}

              {/* ============ IDENTITÉ (KYC) ============ */}
              {tab === 'kyc' && (
                <div className="dash-kyc-layout">
                  {/* Left Stepper Summary */}
                  <div>
                    <h2 style={{ fontSize: '1.35rem', fontWeight: 800, marginBottom: 8 }}>Vérifier mon identité</h2>
                    <p className="text-soft" style={{ fontSize: '0.83rem', lineHeight: 1.5, marginBottom: 18 }}>
                      Obligatoire pour publier un service payant et retirer vos gains en toute sécurité.
                    </p>

                    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                      <div className="dash-kyc-step is-done">
                        <span className="dash-kyc-step-num">✓</span>
                        <div>
                          <div style={{ fontWeight: 700, fontSize: '0.84rem' }}>E-mail vérifié</div>
                          <div style={{ fontSize: '0.74rem', color: '#6B7280' }}>{currentUserEmail}</div>
                        </div>
                      </div>

                      <div className={`dash-kyc-step ${kycStatus === 'unverified' ? 'is-active' : 'is-done'}`}>
                        <span className="dash-kyc-step-num">{kycStatus === 'unverified' ? '2' : '✓'}</span>
                        <div>
                          <div style={{ fontWeight: 700, fontSize: '0.84rem' }}>Pièce d&apos;identité</div>
                          <div style={{ fontSize: '0.74rem', color: '#6B7280' }}>
                            {kycStatus === 'verified' ? 'Validée' : kycStatus === 'pending' ? 'En attente de revue' : 'En cours'}
                          </div>
                        </div>
                      </div>

                      <div className={`dash-kyc-step ${kycPayoutNumber ? 'is-done' : ''}`}>
                        <span className="dash-kyc-step-num">{kycPayoutNumber ? '✓' : '3'}</span>
                        <div>
                          <div style={{ fontWeight: 700, fontSize: '0.84rem' }}>Numéro de retrait</div>
                          <div style={{ fontSize: '0.74rem', color: '#6B7280' }}>Nom identique à la pièce</div>
                        </div>
                      </div>

                      <div className={`dash-kyc-step ${kycStatus === 'pending' ? 'is-active' : kycStatus === 'verified' ? 'is-done' : ''}`}>
                        <span className="dash-kyc-step-num">{kycStatus === 'verified' ? '✓' : '4'}</span>
                        <div>
                          <div style={{ fontWeight: 700, fontSize: '0.84rem' }}>Revue par l&apos;équipe</div>
                          <div style={{ fontSize: '0.74rem', color: '#6B7280' }}>Sous 24 h ouvrées</div>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* KYC status is refreshed from the server whenever this tab is visited. */}
                  {kycStatusError && (
                    <div className="dash-card" style={{ padding: 12, marginBottom: 12 }} role="status">
                      <span className="text-soft">{kycStatusError}</span>{' '}
                      <button type="button" className="btn btn-secondary btn-sm" onClick={() => void loadKycStatus()}>
                        Actualiser
                      </button>
                    </div>
                  )}
                  {kycStatus === 'pending' ? (
                    <div className="dash-card" style={{ padding: 24 }}>
                      <h3>Demande en attente</h3>
                      <p className="text-soft" style={{ marginTop: 10 }}>
                        Votre demande a été envoyée le {overview.kycRequest?.requestedAt
                          ? formatDateShort(overview.kycRequest.requestedAt)
                          : '—'} et attend sa vérification.
                      </p>
                    </div>
                  ) : kycStatus === 'verified' ? (
                    <div className="dash-card" style={{ padding: 24 }}>
                      <h3>Compte validé</h3>
                      <p className="text-soft" style={{ marginTop: 10 }}>
                        Votre identité est approuvée. Vous pouvez publier vos événements.
                      </p>
                    </div>
                  ) : kycStatus === 'rejected' && !kycResubmissionOpen ? (
                    <div className="dash-card" style={{ padding: 24 }}>
                      <h3>Demande refusée</h3>
                      <p className="text-soft" style={{ marginTop: 10 }}>
                        Motif du refus : {overview.kycRequest?.rejectionReason || 'Aucun motif communiqué.'}
                      </p>
                      <button
                        type="button"
                        className="btn btn-dark"
                        style={{ marginTop: 16 }}
                        onClick={() => setKycResubmissionOpen(true)}
                      >
                        Soumettre une nouvelle demande
                      </button>
                    </div>
                  ) : (
                  <form onSubmit={handleKycSubmit} className="dash-card" style={{ padding: 24, display: 'flex', flexDirection: 'column', gap: 18 }}>
                    <h3>Pièce d&apos;identité</h3>

                    {kycStatus === 'rejected' && overview.kycRequest?.rejectionReason && (
                      <div style={{ padding: '10px 14px', borderRadius: 12, backgroundColor: 'var(--danger-tint)', color: 'var(--danger)', fontSize: '0.82rem' }}>
                        Demande précédente refusée : {overview.kycRequest.rejectionReason}
                      </div>
                    )}
                    {kycErr && (
                      <div style={{ padding: '10px 14px', borderRadius: 12, backgroundColor: 'var(--danger-tint)', color: 'var(--danger)', fontSize: '0.82rem' }}>
                        {kycErr}
                      </div>
                    )}

                    <div className="filter-pills">
                      {[
                        { id: 'particulier' as const, label: 'Particulier' },
                        { id: 'entreprise' as const, label: 'Entreprise' },
                        { id: 'association' as const, label: 'Association' },
                      ].map((ent) => (
                        <button
                          key={ent.id}
                          type="button"
                          className={`filter-pill ${kycEntityType === ent.id ? 'is-active' : ''}`}
                          style={{ minHeight: 36, padding: '6px 16px', fontSize: '0.82rem' }}
                          onClick={() => setKycEntityType(ent.id)}
                        >
                          {ent.label}
                        </button>
                      ))}
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: 12 }}>
                      <div className="vl-field">
                        <label className="vl-label">Nom complet</label>
                        <input className="vl-input" required minLength={2} maxLength={120} value={kycFullName} onChange={(e) => setKycFullName(e.target.value)} />
                      </div>
                      <div className="vl-field">
                        <label className="vl-label">Pays</label>
                        <select className="vl-select" required value={kycCountry} onChange={(e) => setKycCountry(e.target.value)}>
                          {config.countries.map((entry) => (
                            <option key={entry.code} value={entry.code}>{entry.name}</option>
                          ))}
                        </select>
                      </div>
                      <div className="vl-field">
                        <label className="vl-label">Téléphone de contact</label>
                        <input className="vl-input" type="tel" required minLength={7} maxLength={20} value={kycContactPhone} onChange={(e) => setKycContactPhone(e.target.value)} />
                      </div>
                      <div className="vl-field">
                        <label className="vl-label">Type de pièce</label>
                        <select className="vl-select" value={kycIdType} onChange={(e) => setKycIdType(e.target.value)}>
                          <option value="Carte nationale d'identité">Carte nationale d&apos;identité</option>
                          <option value="Passeport">Passeport</option>
                          <option value="Permis de conduire">Permis de conduire</option>
                        </select>
                      </div>
                      <div className="vl-field">
                        <label className="vl-label">Date de naissance</label>
                        <input type="date" className="vl-input" value={kycBirthDate} onChange={(e) => setKycBirthDate(e.target.value)} />
                      </div>
                    </div>

                    <div className="dash-upload-grid">
                      {[
                        { label: 'Recto', sub: 'JPG, PNG, WebP ou PDF · 5 Mo max', icon: 'upload' as const, file: kycRectoName, setFile: setKycRectoName, setKey: setKycRectoKey },
                        { label: 'Verso', sub: 'JPG, PNG, WebP ou PDF · 5 Mo max', icon: 'upload' as const, file: kycVersoName, setFile: setKycVersoName, setKey: setKycVersoKey },
                        { label: 'Selfie avec la pièce', sub: 'JPG, PNG, WebP ou PDF · 5 Mo max', icon: 'camera' as const, file: kycSelfieName, setFile: setKycSelfieName, setKey: setKycSelfieKey },
                        { label: 'Justificatif complémentaire (facultatif)', sub: 'JPG, PNG, WebP ou PDF · 5 Mo max', icon: 'upload' as const, file: kycProofName, setFile: setKycProofName, setKey: setKycProofKey },
                      ].map((slot) => (
                        <div key={slot.label} className="dash-upload-box">
                          <input
                            type="file"
                            accept="image/jpeg,image/png,image/webp,application/pdf"
                            style={{ display: 'none' }}
                            onChange={(e) => {
                              const f = e.target.files?.[0];
                              void uploadKycDocument(f, slot.setKey, slot.setFile);
                              e.target.value = '';
                            }}
                          />
                          <span className="dash-upload-icon">
                            <Icon name={slot.icon} size={17} />
                          </span>
                          <div style={{ fontWeight: 700, fontSize: '0.84rem' }}>{slot.label}</div>
                          <div style={{ fontSize: '0.71rem', color: slot.file ? '#8A4CF3' : '#6B7280', fontWeight: slot.file ? 600 : 400 }}>
                            {slot.file || slot.sub}
                          </div>
                          <button type="button" className="btn btn-secondary btn-sm" onClick={(event) => {
                            const input = event.currentTarget.parentElement?.querySelector('input[type="file"]');
                            if (input instanceof HTMLInputElement) input.click();
                          }}>
                            {slot.file ? 'Remplacer' : 'Choisir'}
                          </button>
                        </div>
                      ))}
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: 12 }}>
                      <div className="vl-field">
                        <label className="vl-label">Ville</label>
                        <input className="vl-input" required placeholder="Abidjan, Cotonou, Dakar..." value={kycCity} onChange={(e) => setKycCity(e.target.value)} />
                      </div>
                      <div className="vl-field">
                        <label className="vl-label">Adresse</label>
                        <input className="vl-input" placeholder="Quartier, rue, maison" value={kycAddress} onChange={(e) => setKycAddress(e.target.value)} />
                      </div>
                    </div>

                    <div style={{ paddingTop: 14, borderTop: '1px solid #EAEAEA' }}>
                      <h3>Numéro de retrait</h3>
                      <p className="text-soft" style={{ fontSize: '0.79rem', marginTop: 3, marginBottom: 12 }}>
                        Le titulaire doit porter le même nom que la pièce d&apos;identité (ou l&apos;entité).
                      </p>

                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 12 }}>
                        <div className="vl-field">
                          <label className="vl-label">Réseau</label>
                          <select className="vl-select" value={kycNetwork} onChange={(e) => setKycNetwork(e.target.value)}>
                            <option value="wave">Wave</option>
                            <option value="orange_money">Orange Money</option>
                            <option value="mtn_momo">MTN MoMo</option>
                            <option value="moov_money">Moov Money</option>
                          </select>
                        </div>
                        <div className="vl-field">
                          <label className="vl-label">Numéro</label>
                          <input className="vl-input" required placeholder="+225 07 00 00 00 00" value={kycPayoutNumber} onChange={(e) => setKycPayoutNumber(e.target.value)} />
                        </div>
                        <div className="vl-field">
                          <label className="vl-label">Nom du titulaire</label>
                          <input className="vl-input" required value={kycHolderName} onChange={(e) => setKycHolderName(e.target.value)} />
                        </div>
                      </div>
                    </div>

                    <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 12, paddingTop: 12, borderTop: '1px solid #EAEAEA' }}>
                      <span style={{ fontSize: '0.76rem', color: '#6B7280', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                        <Icon name="lock" size={13} /> Vos pièces sont chiffrées et jamais publiques.
                      </span>
                      <button type="submit" className="btn btn-dark" disabled={kycSaving}>
                        {kycSaving ? 'Envoi en cours...' : 'Envoyer mon dossier'}
                      </button>
                    </div>
                  </form>
                  )}
                </div>
              )}

              {/* ============ ÉQUIPE ============ */}
              {tab === 'team' && (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 18 }}>
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      await apiFetch('/api/dashboard/team', {
                        method: 'POST',
                        body: JSON.stringify({ email: inviteEmail, name: inviteName, role: inviteRole }),
                      });
                      setInviteEmail('');
                      setInviteName('');
                      loadAll();
                    }}
                    className="dash-card"
                    style={{ display: 'flex', flexDirection: 'column', gap: 12 }}
                  >
                    <h3>Inviter un collaborateur</h3>
                    <div className="vl-field">
                      <label className="vl-label">Nom</label>
                      <input className="vl-input" value={inviteName} onChange={(e) => setInviteName(e.target.value)} />
                    </div>
                    <div className="vl-field">
                      <label className="vl-label">E-mail</label>
                      <input type="email" required className="vl-input" value={inviteEmail} onChange={(e) => setInviteEmail(e.target.value)} />
                    </div>
                    <div className="vl-field">
                      <label className="vl-label">Rôle</label>
                      <select className="vl-select" value={inviteRole} onChange={(e) => setInviteRole(e.target.value)}>
                        <option value="manager">Gestionnaire (votes &amp; billetterie)</option>
                        <option value="scanner">Contrôleur d&apos;entrée (scan QR uniquement)</option>
                        <option value="viewer">Lecteur (statistiques uniquement)</option>
                      </select>
                    </div>
                    <button type="submit" className="btn btn-dark">Ajouter à l&apos;équipe</button>
                  </form>

                  <div className="dash-card">
                    <h3 style={{ marginBottom: 12 }}>Membres actuels</h3>
                    {members.map((m) => (
                      <div key={m.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '10px 0', borderBottom: '1px solid #F1F2F4' }}>
                        <div>
                          <strong style={{ fontSize: '0.86rem' }}>{m.name}</strong>
                          <div className="text-soft" style={{ fontSize: '0.76rem' }}>{m.email}</div>
                        </div>
                        <span className="pill-badge pill-neutral" style={{ fontSize: '0.72rem', padding: '3px 9px' }}>{m.role}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* ============ SÉCURITÉ & PROFIL ============ */}
              {tab === 'security' && (
                <div className="dash-profile-grid">
                  {/* Informations personnelles */}
                  <form onSubmit={handleProfileSave} className="dash-card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 12, paddingBottom: 12, borderBottom: '1px solid #EAEAEA' }}>
                      <span className="dash-sidebar-avatar" style={{ width: 46, height: 46 }}>
                        <span style={{ fontSize: '0.94rem' }}>{userInitials}</span>
                      </span>
                      <div>
                        <h3>Informations personnelles</h3>
                        <p className="text-soft" style={{ fontSize: '0.78rem', marginTop: 2 }}>
                          Identité, téléphone et pays de votre compte organisateur.
                        </p>
                      </div>
                    </div>

                    {profileErr && <div style={{ padding: '8px 12px', borderRadius: 10, backgroundColor: 'var(--danger-tint)', color: 'var(--danger)', fontSize: '0.8rem' }}>{profileErr}</div>}
                    {profileMsg && <div style={{ padding: '8px 12px', borderRadius: 10, backgroundColor: 'var(--ok-tint)', color: 'var(--ok)', fontSize: '0.8rem', fontWeight: 600 }}>{profileMsg}</div>}

                    {profileSaving ? (
                      <div style={{ padding: '32px 12px', display: 'flex', justifyContent: 'center' }}>
                        <PegtopLoader label="Enregistrement du profil..." />
                      </div>
                    ) : (
                      <>
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 12 }}>
                          <div className="vl-field">
                            <label className="vl-label">Prénom</label>
                            <input className="vl-input" required value={firstName} onChange={(e) => setFirstName(e.target.value)} />
                          </div>
                          <div className="vl-field">
                            <label className="vl-label">Nom</label>
                            <input className="vl-input" value={lastName} onChange={(e) => setLastName(e.target.value)} />
                          </div>
                        </div>

                        <div className="vl-field">
                          <label className="vl-label">Adresse e-mail</label>
                          <input className="vl-input" disabled value={currentUserEmail} style={{ opacity: 0.72, cursor: 'not-allowed' }} />
                        </div>

                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 12 }}>
                          <div className="vl-field">
                            <label className="vl-label">Téléphone</label>
                            <input className="vl-input" type="tel" value={profilePhone} onChange={(e) => setProfilePhone(e.target.value)} />
                          </div>
                          <div className="vl-field">
                            <label className="vl-label">Pays</label>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                              <CountryFlag code={profileCountry} size={22} />
                              <select className="vl-select" style={{ flex: 1 }} value={profileCountry} onChange={(e) => setProfileCountry(e.target.value)}>
                                {config.countries.map((c) => (
                                  <option key={c.code} value={c.code}>{c.name}</option>
                                ))}
                              </select>
                            </div>
                          </div>
                        </div>

                        <div>
                          <button type="submit" className="btn btn-primary" disabled={profileSaving}>
                            Enregistrer le profil
                          </button>
                        </div>
                      </>
                    )}
                  </form>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                    {/* Changer le mot de passe */}
                    <form onSubmit={handlePasswordChange} className="dash-card" style={{ display: 'flex', flexDirection: 'column', gap: 13 }}>
                      <h3>Sécurité du mot de passe</h3>
                      {pwdErr && <div style={{ padding: '8px 12px', borderRadius: 10, backgroundColor: 'var(--danger-tint)', color: 'var(--danger)', fontSize: '0.8rem' }}>{pwdErr}</div>}
                      {pwdMsg && <div style={{ padding: '8px 12px', borderRadius: 10, backgroundColor: 'var(--ok-tint)', color: 'var(--ok)', fontSize: '0.8rem', fontWeight: 600 }}>{pwdMsg}</div>}

                      {pwdSaving ? (
                        <div style={{ padding: '24px 12px', display: 'flex', justifyContent: 'center' }}>
                          <PegtopLoader label="Mise à jour du mot de passe..." />
                        </div>
                      ) : (
                        <>
                          <div className="vl-field">
                            <label className="vl-label">Mot de passe actuel</label>
                            <div className="vl-password-wrap">
                              <input type={showCurPwd ? 'text' : 'password'} required className="vl-input" style={{ paddingRight: 42 }} value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} />
                              <button type="button" className="vl-password-toggle" onClick={() => setShowCurPwd((v) => !v)}>
                                <Icon name={showCurPwd ? 'eyeOff' : 'eye'} size={15} />
                              </button>
                            </div>
                          </div>
                          <div className="vl-field">
                            <label className="vl-label">Nouveau mot de passe</label>
                            <div className="vl-password-wrap">
                              <input type={showNewPwd ? 'text' : 'password'} required minLength={8} className="vl-input" style={{ paddingRight: 42 }} value={newPassword} onChange={(e) => setNewPassword(e.target.value)} />
                              <button type="button" className="vl-password-toggle" onClick={() => setShowNewPwd((v) => !v)}>
                                <Icon name={showNewPwd ? 'eyeOff' : 'eye'} size={15} />
                              </button>
                            </div>
                          </div>
                          <div className="vl-field">
                            <label className="vl-label">Confirmer le mot de passe</label>
                            <div className="vl-password-wrap">
                              <input type={showConfPwd ? 'text' : 'password'} required minLength={8} className="vl-input" style={{ paddingRight: 42 }} value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} />
                              <button type="button" className="vl-password-toggle" onClick={() => setShowConfPwd((v) => !v)}>
                                <Icon name={showConfPwd ? 'eyeOff' : 'eye'} size={15} />
                              </button>
                            </div>
                          </div>

                          <div>
                            <button type="submit" className="btn btn-dark" disabled={pwdSaving}>
                              Mettre à jour le mot de passe
                            </button>
                          </div>
                        </>
                      )}
                    </form>

                    {/* Organisation & 2FA */}
                    <form
                      onSubmit={async (e) => {
                        e.preventDefault();
                        setAccountSaving(true);
                        try {
                          setAccountErr('');
                          await apiFetch('/api/dashboard/account', {
                            method: 'PUT',
                            body: JSON.stringify({
                              payoutMethod: accountPayoutMethod,
                              payoutAccount: accountPayoutPhone,
                              payoutCountry: accountPayoutCountry,
                              payoutHolderName: accountPayoutHolderName,
                              twoFactorEnabled: twoFactor,
                            }),
                          });
                          setAccountMsg('Préférences enregistrées.');
                          loadAll();
                          setTimeout(() => setAccountMsg(''), 2500);
                        } catch (error) {
                          setAccountErr((error as Error).message);
                        } finally {
                          setAccountSaving(false);
                        }
                      }}
                      className="dash-card"
                      style={{ display: 'flex', flexDirection: 'column', gap: 12 }}
                    >
                      <h3>Paramètres de reversement &amp; 2FA</h3>
                      {accountMsg && <div className="pill-badge pill-ok">{accountMsg}</div>}
                      {accountErr && <div role="alert" className="pill-badge pill-warn">{accountErr}</div>}
                      {accountSaving ? (
                        <div style={{ padding: '20px 12px', display: 'flex', justifyContent: 'center' }}>
                          <PegtopLoader label="Enregistrement..." />
                        </div>
                      ) : (
                        <>
                          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 10 }}>
                            <div className="vl-field">
                              <label className="vl-label">Pays du numéro</label>
                              <select className="vl-select" value={accountPayoutCountry} onChange={(e) => {
                                const country = config.countries.find((item) => item.code === e.target.value);
                                setAccountPayoutCountry(e.target.value);
                                setAccountPayoutMethod(country?.operators[0]?.id || '');
                              }}>
                                {config.countries.map((country) => <option key={country.code} value={country.code}>{country.name}</option>)}
                              </select>
                            </div>
                            <div className="vl-field">
                              <label className="vl-label">Opérateur par défaut</label>
                              <select className="vl-select" value={accountPayoutMethod} onChange={(e) => setAccountPayoutMethod(e.target.value)}>
                                {(config.countries.find((item) => item.code === accountPayoutCountry)?.operators || []).map((operator) => (
                                  <option key={operator.id} value={operator.id}>{operator.label}</option>
                                ))}
                              </select>
                            </div>
                            <div className="vl-field">
                              <label className="vl-label">Numéro Mobile Money</label>
                              <input className="vl-input" type="tel" value={accountPayoutPhone} onChange={(e) => setAccountPayoutPhone(e.target.value)} />
                            </div>
                            <div className="vl-field">
                              <label className="vl-label">Nom du titulaire</label>
                              <input className="vl-input" value={accountPayoutHolderName} onChange={(e) => setAccountPayoutHolderName(e.target.value)} />
                            </div>
                          </div>
                          <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer', fontSize: '0.82rem' }}>
                            <input type="checkbox" checked={twoFactor} onChange={(e) => setTwoFactor(e.target.checked)} />
                            <span>Activer la double authentification (2FA)</span>
                          </label>
                          <div>
                            <button type="submit" className="btn btn-secondary">Enregistrer les préférences</button>
                          </div>
                        </>
                      )}
                    </form>
                  </div>
                </div>
              )}

              {/* ============ NOTIFICATIONS (UNIQUEMENT QUAND IL Y EN A) ============ */}
              {tab === 'notifications' && (
                <div className="dash-card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, paddingBottom: 10, borderBottom: '1px solid #EAEAEA' }}>
                    <button type="button" className="btn btn-secondary btn-sm" onClick={() => switchTab('home')}>
                      ← Retour
                    </button>
                    <span className="pill-badge pill-neutral">{notifications.length} notification(s)</span>
                  </div>
                  {notifications.map((ntf) => (
                    <div
                      key={ntf.id}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: 12,
                        padding: '12px 14px',
                        borderRadius: 14,
                        backgroundColor: '#F6F6F4',
                        flexWrap: 'wrap',
                      }}
                    >
                      <div>
                        <div style={{ fontWeight: 700, fontSize: '0.88rem', color: ntf.type === 'warn' ? 'var(--warn)' : 'var(--ink)' }}>
                          {ntf.title}
                        </div>
                        <div className="text-soft" style={{ fontSize: '0.8rem', marginTop: 2 }}>{ntf.message}</div>
                        <div style={{ fontSize: '0.72rem', color: '#9CA3AF', marginTop: 4 }}>{formatDateShort(ntf.createdAt)}</div>
                      </div>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        style={{ backgroundColor: '#FFFFFF' }}
                        onClick={() => { void openNotification(ntf); }}
                      >
                        Ouvrir
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
          </>
          )}
        </main>
      </div>
    </div>

      {/* Responsive Mobile Bottom Bar */}
      <nav className="dash-mobile-bar no-print" aria-label="Navigation mobile">
        {(scannerOnly ? [
          { id: 'scanner' as const, label: 'Scanner', icon: 'camera' as const },
        ] : [
          { id: 'home' as const, label: 'Accueil', icon: 'home' as const },
          { id: 'ticketing' as const, label: 'Billetterie', icon: 'ticket' as const },
          { id: 'votes' as const, label: 'Votes', icon: 'trophy' as const },
          { id: 'donations' as const, label: 'Cagnottes', icon: 'wallet' as const },
          { id: 'scanner' as const, label: 'Scanner', icon: 'camera' as const },
        ]).map((item) => (
          <button
            key={item.id}
            type="button"
            className={`dash-mobile-btn ${item.id === 'scanner' ? (scannerMode ? 'is-active' : '') : tab === item.id && !selectedEventId ? 'is-active' : ''}`}
            onClick={() => item.id === 'scanner' ? navigate('/dashboard/scanner') : switchTab(item.id)}
          >
            <span className="dash-mobile-icon-pill">
              <Icon name={item.icon} size={18} />
            </span>
            <span>{item.label}</span>
          </button>
        ))}
      </nav>
    </>
  );
};
