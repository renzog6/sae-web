-- Categoría de gasto para donaciones y colaboraciones
INSERT IGNORE INTO `cash_expense_categories`
    (`code`, `name`, `isActive`, `requiresReceipt`)
VALUES
    ('DONATION', 'Donaciones y colaboraciones', true, true);
