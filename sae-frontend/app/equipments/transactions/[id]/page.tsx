// filepath: sae-frontend/app/equipments/transactions/[id]/page.tsx
import { redirect } from "next/navigation";

/** Una operación no tiene vista propia: se abre su edición (link del breadcrumb). */
export default async function TransactionPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  redirect(`/equipments/transactions/${id}/edit`);
}
