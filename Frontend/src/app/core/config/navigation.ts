export type NavigationSection = 'work' | 'finance' | 'shop';

export const navigation = [
  {
    path: '/app/accueil',
    label: 'Accueil',
    shortLabel: 'Accueil',
    icon: 'home',
    section: 'work',
    mobile: 'primary',
    mobileOrder: 0,
  },
  {
    path: '/app/groupages',
    label: 'Groupages',
    shortLabel: 'Groupages',
    icon: 'group',
    section: 'work',
    mobile: 'secondary',
    mobileOrder: 2,
  },
  {
    path: '/app/vente-directe',
    label: 'Vente directe',
    shortLabel: 'Vente directe',
    icon: 'store',
    section: 'work',
    mobile: 'secondary',
    mobileOrder: 1,
  },
  {
    path: '/app/orders',
    label: 'Commandes',
    shortLabel: 'Commandes',
    icon: 'orders',
    section: 'work',
    mobile: 'primary',
    mobileOrder: 1,
  },
  {
    path: '/app/products',
    label: 'Catalogue',
    shortLabel: 'Catalogue',
    icon: 'box',
    section: 'work',
    mobile: 'secondary',
    mobileOrder: 0,
  },
  {
    path: '/app/paiements',
    label: 'Encaissements',
    shortLabel: 'Encaissements',
    icon: 'card',
    section: 'finance',
    mobile: 'secondary',
    mobileOrder: 1,
  },
  {
    path: '/app/versements',
    label: 'Finances',
    shortLabel: 'Finances',
    icon: 'card',
    section: 'finance',
    mobile: 'primary',
    mobileOrder: 3,
  },
  {
    path: '/app/statistiques',
    label: 'Statistiques',
    shortLabel: 'Statistiques',
    icon: 'trend',
    section: 'finance',
    mobile: 'secondary',
    mobileOrder: 3,
  },
  {
    path: '/app/boutique',
    label: 'Ma boutique',
    shortLabel: 'Ma boutique',
    icon: 'store',
    section: 'shop',
    mobile: 'secondary',
    mobileOrder: 4,
  },
  {
    path: '/app/abonnement',
    label: 'Abonnement',
    shortLabel: 'Abonnement',
    icon: 'card',
    section: 'shop',
    mobile: 'secondary',
    mobileOrder: 5,
  },
  { path: '/app/parametres', label: 'Paramètres', shortLabel: 'Paramètres', icon: 'settings', section: 'shop', mobile: 'secondary', mobileOrder: 6 },
  { path: '/app/aide', label: 'Aide et assistance', shortLabel: 'Aide', icon: 'info', section: 'shop', mobile: 'secondary', mobileOrder: 7 },
] as const;

export const navigationSections = [
  { id: 'work', label: 'Ma boutique' },
  { id: 'finance', label: 'Gestion' },
  { id: 'shop', label: 'Mon compte' },
] as const;

export const sidebarNavigation = navigationSections.map((section) => ({
  ...section,
  items: navigation.filter((item) => item.section === section.id),
}));

export const primaryMobileNavigation = [...navigation
  .filter((item) => item.mobile === 'primary')
  , { path: '/app/ventes', label: 'Ventes', shortLabel: 'Ventes', icon: 'bag', mobileOrder: 2 }]
  .sort((a, b) => a.mobileOrder - b.mobileOrder);
export const secondaryMobileNavigation = navigation
  .filter((item) => item.mobile === 'secondary')
  .sort((a, b) => a.mobileOrder - b.mobileOrder);

export const mobileMenuSections = navigationSections
  .map((section) => ({
    ...section,
    items: secondaryMobileNavigation.filter((item) => item.section === section.id),
  }))
  .filter((section) => section.items.length > 0);
