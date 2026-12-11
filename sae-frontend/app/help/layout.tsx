// filepath: sae-frontend/app/help/layout.tsx
import { DashboardLayout } from "@/components/layouts/dashboard-layout";

export const metadata = {
  title: "SAE | Ayuda",
  description: "Guías de uso del sistema",
};

export default function HelpLayout({ children }: { children: React.ReactNode }) {
  return <DashboardLayout>{children}</DashboardLayout>;
}
