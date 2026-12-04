-- Los recibos se generan desde assets/template_recibo_caja.pdf cada vez que se piden;
-- ya no se guarda el PDF ni su hash.
ALTER TABLE `cash_receipts` DROP COLUMN `content`,
    DROP COLUMN `sha256`;
