// filepath: prisma/seeds/axle-templates.ts
/**
 * Plantillas base de configuración de ejes.
 *
 * Convención (TMC/VMRS): ejes numerados de adelante hacia atrás y, en cada eje,
 * posiciones de izquierda a derecha mirando hacia adelante desde la cabina:
 *   simple: [Izq] | chasis | [Der]
 *   dual:   [Izq Ext] [Izq Int] | chasis | [Der Int] [Der Ext]
 * `positionNumber` es correlativo en toda la plantilla (1..N).
 *
 * Idempotente: una plantilla se identifica por `code`; si ya existe no se toca
 * (puede haber sido editada desde la UI).
 */
import type {
  AxleType,
  PrismaClient,
  TirePosition,
  TireSide,
} from "../../generated/prisma/client";

type SlotDef = { positionKey: TirePosition; side: TireSide; isDual: boolean };
type AxleDef = { axleType: AxleType; description: string; slots: SlotDef[] };
type TemplateDef = {
  code: string;
  name: string;
  description: string;
  equipmentTypeName?: string;
  axles: AxleDef[];
};

const key = (k: string) => k as TirePosition;

/** Eje direccional delantero de vehículo (DI / DD). */
const frontSteer = (): AxleDef => ({
  axleType: "FRONT",
  description: "Delantero direccional",
  slots: [
    { positionKey: "DI", side: "LEFT", isDual: false },
    { positionKey: "DD", side: "RIGHT", isDual: false },
  ],
});

/** Eje con rueda simple por lado (E{n}I / E{n}D). */
const single = (n: number, axleType: AxleType, description: string): AxleDef => ({
  axleType,
  description,
  slots: [
    { positionKey: key(`E${n}I`), side: "LEFT", isDual: false },
    { positionKey: key(`E${n}D`), side: "RIGHT", isDual: false },
  ],
});

/** Eje con duales (orden físico Izq Ext, Izq Int, Der Int, Der Ext). */
const dual = (n: number, axleType: AxleType, description: string): AxleDef => ({
  axleType,
  description,
  slots: [
    { positionKey: key(`E${n}ID`), side: "LEFT", isDual: true },
    { positionKey: key(`E${n}II`), side: "LEFT", isDual: true },
    { positionKey: key(`E${n}DI`), side: "RIGHT", isDual: true },
    { positionKey: key(`E${n}DD`), side: "RIGHT", isDual: true },
  ],
});

export const AXLE_TEMPLATES: TemplateDef[] = [
  {
    code: "CAMION_6X4",
    name: "Camión 6x4 (10 ruedas)",
    description: "3 ejes: delantero direccional + 2 motrices con duales",
    equipmentTypeName: "Camion",
    axles: [
      frontSteer(),
      dual(2, "DRIVE", "Motriz dual"),
      dual(3, "DRIVE", "Motriz dual"),
    ],
  },
  {
    code: "CAMION_4X2",
    name: "Camión 4x2 (6 ruedas)",
    description: "2 ejes: delantero direccional + motriz con duales",
    equipmentTypeName: "Camion",
    axles: [frontSteer(), dual(2, "DRIVE", "Motriz dual")],
  },
  {
    code: "CAMIONETA_4",
    name: "Camioneta (4 ruedas)",
    description: "2 ejes simples (4x2 / 4x4)",
    equipmentTypeName: "Camioneta",
    axles: [frontSteer(), single(2, "DRIVE", "Trasero")],
  },
  {
    code: "ACOPLADO_2E_8",
    name: "Acoplado 2 ejes (8 ruedas)",
    description: "2 ejes de remolque con duales",
    equipmentTypeName: "Acoplado Rural",
    axles: [
      dual(1, "TRAILER", "Remolque dual"),
      dual(2, "TRAILER", "Remolque dual"),
    ],
  },
  {
    code: "SEMI_3E_12",
    name: "Semirremolque 3 ejes (12 ruedas)",
    description: "3 ejes de remolque con duales",
    equipmentTypeName: "Semirremolque",
    axles: [
      dual(1, "TRAILER", "Remolque dual"),
      dual(2, "TRAILER", "Remolque dual"),
      dual(3, "TRAILER", "Remolque dual"),
    ],
  },
  {
    code: "TRACTOR_4",
    name: "Tractor agrícola (4 ruedas)",
    description: "Delantero direccional + trasero simple",
    equipmentTypeName: "Tractor",
    axles: [frontSteer(), single(2, "DRIVE", "Trasero")],
  },
  {
    code: "TRACTOR_6_DUAL",
    name: "Tractor agrícola (6 ruedas, duales traseras)",
    description: "Delantero direccional + trasero con duales",
    equipmentTypeName: "Tractor",
    axles: [frontSteer(), dual(2, "DRIVE", "Trasero dual")],
  },
];

export async function seedAxleTemplates(prisma: PrismaClient) {
  let created = 0;

  for (const def of AXLE_TEMPLATES) {
    const existing = await prisma.axleTemplate.findUnique({
      where: { code: def.code },
    });
    if (existing) continue;

    const equipmentType = def.equipmentTypeName
      ? await prisma.equipmentType.findFirst({
          where: { name: def.equipmentTypeName },
        })
      : null;

    let positionNumber = 0;
    await prisma.axleTemplate.create({
      data: {
        code: def.code,
        name: def.name,
        description: def.description,
        equipmentTypeId: equipmentType?.id ?? null,
        axles: {
          create: def.axles.map((axle, i) => ({
            order: i + 1,
            axleType: axle.axleType,
            wheelCount: axle.slots.length,
            description: axle.description,
            positions: {
              create: axle.slots.map((slot) => ({
                ...slot,
                positionNumber: ++positionNumber,
              })),
            },
          })),
        },
      },
    });
    created++;
  }

  console.log(
    `✅ Axle Templates: ${created} creadas, ${AXLE_TEMPLATES.length - created} ya existían`
  );
}
