export interface PaymentCountry {
  code: string;
  name: string;
  flag: string;
  methods: string[];
}

export const PAYMENT_COUNTRIES: PaymentCountry[] = [
  { code: 'CI', name: "Côte d'Ivoire", flag: '🇨🇮', methods: ['Orange Money', 'MTN MoMo', 'Wave', 'Moov Money', 'Carte'] },
  { code: 'SN', name: 'Sénégal', flag: '🇸🇳', methods: ['Orange Money', 'Wave', 'YAS', 'Carte'] },
  { code: 'TG', name: 'Togo', flag: '🇹🇬', methods: ['Moov Money', 'MTN MoMo', 'Carte'] },
  { code: 'BJ', name: 'Bénin', flag: '🇧🇯', methods: ['MTN MoMo', 'Moov Money', 'Celtiis Cash', 'Carte'] },
  { code: 'CM', name: 'Cameroun', flag: '🇨🇲', methods: ['MTN MoMo', 'Orange Money', 'Carte'] },
  { code: 'BF', name: 'Burkina Faso', flag: '🇧🇫', methods: ['Orange Money', 'Moov Money'] },
  { code: 'ML', name: 'Mali', flag: '🇲🇱', methods: ['Orange Money', 'Moov Money', 'Carte'] },
  { code: 'GA', name: 'Gabon', flag: '🇬🇦', methods: ['Airtel Money', 'Moov Money', 'Carte'] },
  { code: 'GH', name: 'Ghana', flag: '🇬🇭', methods: ['MTN MoMo', 'AirtelTigo', 'Telecel', 'Carte'] },
  { code: 'NG', name: 'Nigeria', flag: '🇳🇬', methods: ['MTN MoMo', 'Airtel Money', 'Carte'] },
  { code: 'CD', name: 'RD Congo', flag: '🇨🇩', methods: ['Vodacom', 'Airtel Money', 'Orange Money', 'Carte'] },
  { code: 'CG', name: 'Congo-Brazzaville', flag: '🇨🇬', methods: ['MTN MoMo', 'Airtel Money', 'Carte'] },
];

export const INTERNATIONAL_METHODS = ['Visa', 'Mastercard'];
