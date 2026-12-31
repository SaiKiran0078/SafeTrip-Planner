import { Footprints, ChevronUp, ChevronDown, CornerUpLeft, CornerUpRight, ArrowUp, Volume2, VolumeX, ArrowLeft, ArrowRight, ArrowUpDown, Backpack, BedDouble, Bike, Briefcase, Bus, CalendarDays, Camera, Car, CarTaxiFront, Check, Clock, Cloud, Coffee, Compass, Copy, Cross, Download, Eye, FileText, Fuel, Heart, House, IndianRupee, Landmark, Layers, LayoutGrid, Leaf, Link, List, LocateFixed, LogOut, MapPin, Menu, MessageSquare, Moon, Mountain, Music, Navigation, Palette, PanelLeft, Pencil, Pill, Plane, Plus, Printer, RefreshCw, Route, Search, Share2, ShieldCheck, ShoppingBag, Siren, SlidersHorizontal, Soup, Star, Sun, SunMoon, Tent, Ticket, TrainFront, Trash2, Trees, Users, Utensils, Wallet, WandSparkles, Waves, X, Zap } from "lucide";

/** Lucide (ISC licence): one professional line-icon family, so nothing depends on platform emoji. */
export const ICONS = {
  walk: Footprints,
  up: ChevronUp,
  down: ChevronDown,
  turnLeft: CornerUpLeft,
  turnRight: CornerUpRight,
  straight: ArrowUp,
  sound: Volume2,
  mute: VolumeX,
  camera: Camera,
  temple: Landmark,
  food: Utensils,
  cafe: Coffee,
  bowl: Soup,
  fuel: Fuel,
  medical: Cross,
  pill: Pill,
  police: Siren,
  mountain: Mountain,
  adventure: Tent,
  bag: ShoppingBag,
  museum: Landmark,
  tree: Trees,
  wave: Waves,
  music: Music,
  palette: Palette,
  link: Link,
  home: House,
  suitcase: Briefcase,
  compass: Compass,
  wand: WandSparkles,
  route: Route,
  calendar: CalendarDays,
  heart: Heart,
  settings: SlidersHorizontal,
  plus: Plus,
  search: Search,
  sun: Sun,
  moon: Moon,
  auto: SunMoon,
  logout: LogOut,
  back: ArrowLeft,
  arrow: ArrowRight,
  swap: ArrowUpDown,
  wallet: Wallet,
  backpack: Backpack,
  ticket: Ticket,
  file: FileText,
  cloud: Cloud,
  shield: ShieldCheck,
  list: List,
  grid: LayoutGrid,
  target: LocateFixed,
  pin: MapPin,
  users: Users,
  copy: Copy,
  share: Share2,
  download: Download,
  print: Printer,
  edit: Pencil,
  trash: Trash2,
  check: Check,
  x: X,
  star: Star,
  board: MessageSquare,
  clock: Clock,
  leaf: Leaf,
  bolt: Zap,
  coin: IndianRupee,
  bed: BedDouble,
  menu: Menu,
  panel: PanelLeft,
  refresh: RefreshCw,
  eye: Eye,
  layers: Layers,
  navigation: Navigation,
  plane: Plane,
  train: TrainFront,
  bus: Bus,
  car: Car,
  bike: Bike,
  taxi: CarTaxiFront,
};

const camel = (attrs) => Object.fromEntries(Object.entries(attrs).map(([k, v]) => [k.replace(/-([a-z])/g, (_, c) => c.toUpperCase()), v]));
const attributes = (attrs) => Object.entries(attrs).map(([k, v]) => `${k}="${v}"`).join(" ");

/** The same icon as plain SVG, for map pins that are not rendered by React. */
export const iconMarkup = (name, size = 17) =>
  `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${(ICONS[name] || ICONS.pin).map(([tag, attrs]) => `<${tag} ${attributes(attrs)}/>`).join("")}</svg>`;

export default function Icon({ name, size = 20, className = "", filled = false }) {
  return (
    <svg className={`ico ${className}`} width={size} height={size} viewBox="0 0 24 24" fill={filled ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      {(ICONS[name] || ICONS.pin).map(([Tag, attrs], i) => <Tag key={i} {...camel(attrs)} />)}
    </svg>
  );
}

/** The mark: one road in the shape of an S, from the ring where you are to the sun where you are going. */
export function Logo({ size = 34 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" aria-hidden="true" className="logo-mark">
      <rect width="40" height="40" rx="11" style={{ fill: "var(--primary)" }} />
      <path d="M13 30.500h11.500a5.250 5.250 0 000-10.500h-9a5.250 5.250 0 010-10.500H23" fill="none" stroke="#fffaf0" strokeWidth="3.400" strokeLinecap="round" />
      <circle cx="10.500" cy="30.500" r="2.900" fill="none" stroke="#fffaf0" strokeWidth="2" />
      <circle cx="29" cy="9.500" r="3.700" fill="#f2b366" />
    </svg>
  );
}
