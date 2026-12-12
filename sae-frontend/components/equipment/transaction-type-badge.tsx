import { ShoppingBag, ShoppingCart } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { EquipmentTransactionType } from "@/lib/types/domain/equipment-transaction";
import { equipmentTransactionUtils } from "@/lib/utils/equipment-transaction";

/** Etiqueta de compra o venta con su ícono. */
export function TransactionTypeBadge({ type }: { type: EquipmentTransactionType }) {
  const isPurchase = type === EquipmentTransactionType.PURCHASE;
  const Icon = isPurchase ? ShoppingCart : ShoppingBag;
  return (
    <Badge
      variant="outline"
      className={
        isPurchase
          ? "border-blue-200 bg-blue-50 text-blue-700 dark:border-blue-900 dark:bg-blue-950 dark:text-blue-300"
          : "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950 dark:text-emerald-300"
      }
    >
      <Icon aria-hidden />
      {equipmentTransactionUtils.formatType(type)}
    </Badge>
  );
}
