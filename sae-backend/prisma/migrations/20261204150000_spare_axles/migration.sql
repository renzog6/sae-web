-- AlterTable
ALTER TABLE `axle_template_axles` MODIFY `axleType` ENUM('FRONT', 'DRIVE', 'TRAILER', 'TAG', 'SPARE') NOT NULL;

-- AlterTable
ALTER TABLE `axle_template_positions` MODIFY `positionKey` ENUM('DI', 'DD', 'E1I', 'E1D', 'E2I', 'E2D', 'E3I', 'E3D', 'E4I', 'E4D', 'E1II', 'E1ID', 'E1DI', 'E1DD', 'E2II', 'E2ID', 'E2DI', 'E2DD', 'E3II', 'E3ID', 'E3DI', 'E3DD', 'E4II', 'E4ID', 'E4DI', 'E4DD', 'SP1', 'SP2', 'SPARE', 'UNKNOWN') NOT NULL;

-- AlterTable
ALTER TABLE `equipment_axles` MODIFY `axleType` ENUM('FRONT', 'DRIVE', 'TRAILER', 'TAG', 'SPARE') NOT NULL;

-- AlterTable
ALTER TABLE `tire_rotations` MODIFY `fromPosition` ENUM('DI', 'DD', 'E1I', 'E1D', 'E2I', 'E2D', 'E3I', 'E3D', 'E4I', 'E4D', 'E1II', 'E1ID', 'E1DI', 'E1DD', 'E2II', 'E2ID', 'E2DI', 'E2DD', 'E3II', 'E3ID', 'E3DI', 'E3DD', 'E4II', 'E4ID', 'E4DI', 'E4DD', 'SP1', 'SP2', 'SPARE', 'UNKNOWN') NULL,
    MODIFY `toPosition` ENUM('DI', 'DD', 'E1I', 'E1D', 'E2I', 'E2D', 'E3I', 'E3D', 'E4I', 'E4D', 'E1II', 'E1ID', 'E1DI', 'E1DD', 'E2II', 'E2ID', 'E2DI', 'E2DD', 'E3II', 'E3ID', 'E3DI', 'E3DD', 'E4II', 'E4ID', 'E4DI', 'E4DD', 'SP1', 'SP2', 'SPARE', 'UNKNOWN') NULL;

-- AlterTable
ALTER TABLE `tires` MODIFY `position` ENUM('DI', 'DD', 'E1I', 'E1D', 'E2I', 'E2D', 'E3I', 'E3D', 'E4I', 'E4D', 'E1II', 'E1ID', 'E1DI', 'E1DD', 'E2II', 'E2ID', 'E2DI', 'E2DD', 'E3II', 'E3ID', 'E3DI', 'E3DD', 'E4II', 'E4ID', 'E4DI', 'E4DD', 'SP1', 'SP2', 'SPARE', 'UNKNOWN') NULL;

