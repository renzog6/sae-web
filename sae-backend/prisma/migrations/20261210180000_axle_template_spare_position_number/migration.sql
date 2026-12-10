-- Las posiciones de auxilio de una plantilla no tienen número (igual que en
-- tire_position_configs).
-- AlterTable
ALTER TABLE `axle_template_positions` MODIFY `positionNumber` INTEGER NULL;
