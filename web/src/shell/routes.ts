/** Every screen in the product: its address and where it sits in the sidebar. */

import {
  CloudSun, Columns2, Database, Droplets, IndianRupee, Landmark, LayoutDashboard, Megaphone,
  MessageSquareText, PackageCheck, Radar, Smartphone, SprayCan, Truck, Wheat, type LucideIcon,
} from 'lucide-react';
import type { Layer } from '../ui/TalukaMap.tsx';

export type PageId =
  | Layer | 'overview' | 'weather' | 'market' | 'lots'
  | 'questions' | 'warnings' | 'library' | 'schemes' | 'data' | 'phone' | 'split';

export type Route = { readonly page: PageId; readonly sub?: string };

type PageInfo = { path: string; label: string; title: string; sub: string; icon: LucideIcon };

export const PAGES: Readonly<Record<PageId, PageInfo>> = {
  overview: { path: '/overview', label: 'Dashboard', title: 'Taluka overview', sub: 'What needs attention across Niphad today', icon: LayoutDashboard },
  radar: { path: '/board/radar', label: 'Pest radar', title: 'Pest radar', sub: 'Reports rolled up to 2 km cells, with the 72-hour spread forecast', icon: Radar },
  wave: { path: '/board/wave', label: 'Harvest wave', title: 'Harvest wave', sub: 'Crates coming due in the next two weeks, by village', icon: Wheat },
  water: { path: '/board/water', label: 'Water commons', title: 'Water commons', sub: 'Water kept in the ground by skipping before rain', icon: Droplets },
  runs: { path: '/board/runs', label: 'Pooled transport', title: 'Pooled transport', sub: 'Vehicles, free capacity and chain of custody', icon: Truck },
  weather: { path: '/weather', label: 'Weather & spraying', title: 'Weather and spray windows', sub: 'When it is dry and calm enough to spray, and when leaves stay wet', icon: CloudSun },
  market: { path: '/market', label: 'Mandi rates', title: 'Mandi rates', sub: 'Tomato and grape at the yards this taluka sells into', icon: IndianRupee },
  lots: { path: '/lots', label: 'Lots & custody', title: 'Lots and custody', sub: 'Every picked lot, from the farm gate to the market yard', icon: PackageCheck },
  questions: { path: '/questions', label: 'Farmer questions', title: 'Farmer questions', sub: 'What farmers asked, and what the app could not answer by itself', icon: MessageSquareText },
  warnings: { path: '/warnings', label: 'Warnings', title: 'Warnings', sub: 'Villages downwind of reported disease, and what has been logged', icon: Megaphone },
  library: { path: '/library', label: 'Crop protection', title: 'Crop protection library', sub: 'Registered doses and waiting periods from the CIB&RC label list', icon: SprayCan },
  schemes: { path: '/schemes', label: 'Schemes', title: 'Government schemes', sub: 'Central and state schemes relevant to this crop belt', icon: Landmark },
  phone: { path: '/phone/today', label: 'Farmer app', title: 'Farmer app', sub: "The farmer's side, in Marathi and English", icon: Smartphone },
  split: { path: '/split', label: 'Side by side', title: 'Side by side', sub: 'An action on the phone changes the board as it happens', icon: Columns2 },
  data: { path: '/data', label: 'Data & sources', title: 'Data and sources', sub: 'What is real, what is invented, and where each number comes from', icon: Database },
};

export const GROUPS: readonly { name: string; pages: readonly PageId[] }[] = [
  { name: 'Overview', pages: ['overview'] },
  { name: 'Field map', pages: ['radar', 'wave', 'water', 'runs'] },
  { name: 'Operations', pages: ['weather', 'market', 'lots'] },
  { name: 'Advisory', pages: ['questions', 'warnings', 'library', 'schemes'] },
  { name: 'Farmer', pages: ['phone', 'split'] },
  { name: 'System', pages: ['data'] },
];

export const LAYER_IDS: readonly Layer[] = ['radar', 'wave', 'water', 'runs'];
export const isLayer = (p: string): p is Layer => (LAYER_IDS as readonly string[]).includes(p);

/** `#/board/wave`, `#/phone/scan`, `#/market`: the deck and the recording point straight at screens. */
export const readHash = (): Route | null => {
  const [head, sub = ''] = window.location.hash.replace(/^#\/?/, '').split('/');
  if (head === 'board') return { page: isLayer(sub) ? sub : 'radar' };
  if (head === 'phone') return { page: 'phone', sub: sub || undefined };
  return Object.hasOwn(PAGES, head) ? { page: head as PageId } : null;
};
