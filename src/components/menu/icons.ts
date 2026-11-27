import {
  Bell,
  ClipboardList,
  House,
  Inbox,
  Layers,
  MessageCircle,
  MessageSquare,
  PlusCircle,
  UserRound,
  Users,
  type LucideIcon,
} from "lucide-react";
import type { MenuIcon } from "./config";

export const MENU_ICONS: Record<MenuIcon, LucideIcon> = {
  inicio: House,
  pedidos: ClipboardList,
  prestadores: Users,
  segmentos: Layers,
  comentarios: MessageSquare,
  conta: UserRound,
  fila: Inbox,
  novo: PlusCircle,
  avisos: Bell,
  suporte: MessageCircle,
};
