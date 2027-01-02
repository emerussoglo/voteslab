export interface PaymentCountry {
  code: string;
  name: string;
  flag: string;
  methods: string[];
  dial: string;
}

export const PAYMENT_COUNTRIES: PaymentCountry[] = [
  { code: 'CI', name: "Côte d'Ivoire", flag: '🇨🇮', dial: '+225', methods: ['Orange Money', 'MTN MoMo', 'Wave', 'Moov Money', 'Carte'] },
  { code: 'SN', name: 'Sénégal', flag: '🇸🇳', dial: '+221', methods: ['Orange Money', 'Wave', 'YAS', 'Carte'] },
  { code: 'TG', name: 'Togo', flag: '🇹🇬', dial: '+228', methods: ['Moov Money', 'MTN MoMo', 'Carte'] },
  { code: 'BJ', name: 'Bénin', flag: '🇧🇯', dial: '+229', methods: ['MTN MoMo', 'Moov Money', 'Celtiis Cash', 'Carte'] },
  { code: 'CM', name: 'Cameroun', flag: '🇨🇲', dial: '+237', methods: ['MTN MoMo', 'Orange Money', 'Carte'] },
  { code: 'BF', name: 'Burkina Faso', flag: '🇧🇫', dial: '+226', methods: ['Orange Money', 'Moov Money'] },
  { code: 'ML', name: 'Mali', flag: '🇲🇱', dial: '+223', methods: ['Orange Money', 'Moov Money', 'Carte'] },
  { code: 'GA', name: 'Gabon', flag: '🇬🇦', dial: '+241', methods: ['Airtel Money', 'Moov Money', 'Carte'] },
  { code: 'GH', name: 'Ghana', flag: '🇬🇭', dial: '+233', methods: ['MTN MoMo', 'AirtelTigo', 'Telecel', 'Carte'] },
  { code: 'NG', name: 'Nigeria', flag: '🇳🇬', dial: '+234', methods: ['MTN MoMo', 'Airtel Money', 'Carte'] },
  { code: 'CD', name: 'RD Congo', flag: '🇨🇩', dial: '+243', methods: ['Vodacom', 'Airtel Money', 'Orange Money', 'Carte'] },
  { code: 'CG', name: 'Congo-Brazzaville', flag: '🇨🇬', dial: '+242', methods: ['MTN MoMo', 'Airtel Money', 'Carte'] },
  { code: 'KE', name: 'Kenya', flag: '🇰🇪', dial: '+254', methods: ['M-Pesa', 'Carte'] },
  { code: 'TZ', name: 'Tanzanie', flag: '🇹🇿', dial: '+255', methods: ['M-Pesa', 'Tigo Pesa', 'Carte'] },
  { code: 'UG', name: 'Ouganda', flag: '🇺🇬', dial: '+256', methods: ['MTN MoMo', 'Airtel Money', 'Carte'] },
  { code: 'RW', name: 'Rwanda', flag: '🇷🇼', dial: '+250', methods: ['MTN MoMo', 'Airtel Money', 'Carte'] },
  { code: 'MZ', name: 'Mozambique', flag: '🇲🇿', dial: '+258', methods: ['M-Pesa', 'e-Mola', 'Carte'] },
  { code: 'MW', name: 'Malawi', flag: '🇲🇼', dial: '+265', methods: ['Airtel Money', 'TNM Mpamba', 'Carte'] },
  { code: 'LS', name: 'Lesotho', flag: '🇱🇸', dial: '+266', methods: ['M-Pesa', 'EcoCash', 'Carte'] },
  { code: 'SL', name: 'Sierra Leone', flag: '🇸🇱', dial: '+232', methods: ['Orange Money', 'Africell Money', 'Carte'] },
  { code: 'ET', name: 'Éthiopie', flag: '🇪🇹', dial: '+251', methods: ['Telebirr', 'Carte'] },
  { code: 'NE', name: 'Niger', flag: '🇳🇪', dial: '+227', methods: [] },
  { code: 'ZM', name: 'Zambie', flag: '🇿🇲', dial: '+260', methods: [] },
  { code: 'GN', name: 'Guinée', flag: '🇬🇳', dial: '+224', methods: [] },
];

export const INTERNATIONAL_METHODS = ['Visa', 'Mastercard'];
