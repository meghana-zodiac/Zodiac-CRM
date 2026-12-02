import {
  Home,
  Activity,
  BarChart3,
  PieChart,
  Building2,
  Sparkles,
  GraduationCap,
  CalendarRange,
  UserCog,
  CalendarDays,
  PhoneCall,
  CheckSquare,
  ClipboardList,
  UsersRound,
  type LucideIcon,
} from "lucide-react";

export type NavItem = {
  label: string;
  to: string;
  icon: LucideIcon;
  module?: string;
  adminOnly?: boolean;
};
export type NavGroup = { label: string; items: NavItem[] };

const mod = (label: string, icon: LucideIcon, slug: string): NavItem => ({
  label,
  to: `/modules/${slug}`,
  icon,
  module: slug,
});

export const navGroups: NavGroup[] = [
  {
    label: "General",
    items: [
      { label: "Home", to: "/", icon: Home },
      mod("Reports", BarChart3, "reports"),
      mod("Analytics", PieChart, "analytics"),
      { label: "CRM Usage", to: "/usage", icon: Activity, adminOnly: true },
    ],
  },
  {
    label: "Business Development",
    items: [
      { label: "Corporate Leads", to: "/leads", icon: Sparkles },
      { label: "Clients", to: "/accounts", icon: Building2 },
      { label: "Daily Performance", to: "/daily-performance", icon: ClipboardList },
      { label: "Team Performance", to: "/team-performance", icon: UsersRound },
    ],
  },
  {
    label: "Training & L&D",
    items: [
      { label: "Training Requests", to: "/training-requests", icon: GraduationCap },
      { label: "Training Batches", to: "/training-batches", icon: CalendarRange },
      { label: "Trainer Profiles", to: "/trainers", icon: UserCog },
    ],
  },
  {
    label: "Activities & Logs",
    items: [
      { label: "Client Meetings", to: "/meetings", icon: CalendarDays },
      { label: "Call Logs", to: "/calls", icon: PhoneCall },
      { label: "Tasks", to: "/tasks", icon: CheckSquare },
    ],
  },
];

/** The 2-person BD team. */
export const BD_OWNERS = ["Nuzhat", "Edward"] as const;
export type BdOwner = (typeof BD_OWNERS)[number];

export const teamMembers: string[] = [...BD_OWNERS];

export const mobileNavItems = [
  { label: "Home", to: "/", icon: Home },
  { label: "Leads", to: "/leads", icon: Sparkles },
  { label: "Clients", to: "/accounts", icon: Building2 },
] as const;
