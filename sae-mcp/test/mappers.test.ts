import assert from "node:assert/strict";
import { test } from "node:test";
import { movementDateOut, movementDay } from "../src/mappers/cash.ts";
import { SENSITIVE_KEY } from "../src/mappers/scrub.ts";
import { aggregateCostPerKm } from "../src/mappers/report.ts";
import { filterMovementsByDate, mapCashBox, mapCashMovement } from "../src/mappers/cash.ts";
import { mapDocument } from "../src/mappers/document.ts";
import { employeeCandidate, mapEmployee } from "../src/mappers/employee.ts";
import { DOCUMENT_CATEGORY, EMPLOYEE_STATUS, EQUIPMENT_STATUS, INCIDENT_TYPE, TIRE_STATUS, esKeys, labelOf, toBackend } from "../src/mappers/enums.ts";
import { mapEquipmentSummary, mapEquipmentTires } from "../src/mappers/equipment.ts";
import { filterIncidentsByDate, mapIncident } from "../src/mappers/incident.ts";
import { scrubSensitive } from "../src/mappers/scrub.ts";
import { mapStockRow, mapTire, matchesSize, pickSize } from "../src/mappers/tire.ts";
import { mapVacations } from "../src/mappers/vacation.ts";

const rawEmployee = {
  id: 7,
  employeeCode: "00123",
  status: "ACTIVE",
  bankName: "Banco Secreto",
  bankCbu: "0000000000000000000000",
  bankAlias: "mi.alias",
  hasAlimonyRetention: true,
  alimonyReference: "Expediente 99",
  hireDate: "2020-01-02T00:00:00.000Z",
  endDate: null,
  isActive: true,
  createdAt: "x",
  company: { id: 3, name: "Transporte SA", cuit: "30-1" },
  category: { id: 1, name: "Chofer" },
  position: { id: 2, name: "Conductor" },
  person: {
    firstName: "Juan",
    lastName: "Pérez",
    dni: "12345678",
    cuil: "20-12345678-3",
    birthDate: "1980-05-05T00:00:00.000Z",
    address: { street: "Mitre", number: "100", city: { name: "Rosario", province: { name: "Santa Fe" } } },
    contacts: [{ contact: { type: "PHONE", value: "341555", label: "Celular" } }],
  },
};

test("empleado: por defecto sin datos personales", () => {
  const out = mapEmployee(rawEmployee);
  const json = JSON.stringify(out);
  assert.equal(out.legajo, "00123");
  assert.equal(out.nombre, "Pérez, Juan");
  assert.equal(out.estado, "activo");
  assert.deepEqual(out.empresa, { id: 3, nombre: "Transporte SA" });
  for (const secret of ["12345678", "20-12345678-3", "1980", "Mitre", "341555"]) assert.ok(!json.includes(secret), secret);
  assert.equal("fechaEgreso" in out, false);
});

test("empleado: con datosPersonales suma DNI, CUIL, nacimiento, domicilio y contactos", () => {
  const out = mapEmployee(rawEmployee, { datosPersonales: true });
  assert.equal(out.dni, "12345678");
  assert.equal(out.cuil, "20-12345678-3");
  assert.match(String(out.fechaNacimiento), /1980/);
  assert.equal(out.domicilio, "Mitre 100, Rosario, Santa Fe");
  assert.deepEqual(out.contactos, [{ tipo: "teléfono", valor: "341555", etiqueta: "Celular" }]);
});

test("empleado: NUNCA sale la cuenta bancaria ni los alimentos, ni con datosPersonales", () => {
  for (const datosPersonales of [false, true]) {
    const json = JSON.stringify(mapEmployee(rawEmployee, { datosPersonales }));
    for (const secret of ["Banco Secreto", "0000000000000000000000", "mi.alias", "Expediente 99", "bank", "alimony", "Alimony"]) {
      assert.ok(!json.includes(secret), `${secret} (datosPersonales=${datosPersonales})`);
    }
  }
  assert.equal(employeeCandidate(rawEmployee).label, "Pérez, Juan (legajo 00123)");
});

test("vacaciones: períodos y resumen por año", () => {
  const vac = [
    { id: 1, type: "ASSIGNED", year: 2025, days: 14, startDate: "2025-01-01", endDate: "2025-01-01", detail: "Anual" },
    { id: 2, type: "TAKEN", year: 2025, days: 5, startDate: "2025-02-01", endDate: "2025-02-05" },
    { id: 3, type: "TAKEN", year: 2025, days: 3, startDate: "2025-07-01", endDate: "2025-07-03" },
    { id: 4, type: "ASSIGNED", year: 2024, days: 10, startDate: "2024-01-01", endDate: "2024-01-01" },
  ];
  const all = mapVacations(vac);
  assert.deepEqual(all.resumenPorAnio, [
    { anio: 2025, asignados: 14, tomados: 8, saldo: 6 },
    { anio: 2024, asignados: 10, tomados: 0, saldo: 10 },
  ]);
  assert.deepEqual(all.totalGeneral, { descripcion: "todos los años", asignados: 24, tomados: 8, saldo: 16 });
  assert.equal("totalDelAnio" in all, false);
  assert.equal(all.periodos[0]?.id, 3);
  assert.equal(all.periodos.find((p) => p.id === 1)?.tipo, "acreditado");
  const y = mapVacations(vac, 2024);
  assert.equal(y.periodos.length, 1);
  assert.deepEqual(y.totalDelAnio, { asignados: 10, tomados: 0, saldo: 10 });
  assert.equal(y.anioFiltrado, 2024);
  assert.equal(y.totalGeneral.saldo, 16, "el total general sigue siendo de todos los años");
  assert.deepEqual(y.resumenPorAnio, [{ anio: 2024, asignados: 10, tomados: 0, saldo: 10 }]);
  assert.deepEqual(mapVacations(undefined).resumenPorAnio, []);
});

test("novedades: mapeo y filtro por fechas (superposición)", () => {
  const items = [
    { id: 1, type: "SICK_LEAVE", description: "Gripe", startDate: "2026-03-01T00:00:00.000Z", endDate: "2026-03-10T00:00:00.000Z", doctorNote: true, paidLeave: true, employee: { bankCbu: "x" } },
    { id: 2, type: "WARNING", description: "Llamado", startDate: "2026-06-01T00:00:00.000Z", endDate: null },
  ];
  assert.equal(filterIncidentsByDate(items, "2026-03-05", "2026-03-06").length, 1);
  assert.equal(filterIncidentsByDate(items, "2026-04-01").map((i) => i.id).join(), "2");
  assert.equal(filterIncidentsByDate(items).length, 2);
  const m = mapIncident(items[0]);
  assert.equal(m.tipo, "enfermedad");
  assert.ok(!JSON.stringify(m).includes("bankCbu"));
});

test("equipo: resumen y neumáticos por posición", () => {
  const e = mapEquipmentSummary({
    id: 1,
    internalCode: "EQ-1",
    licensePlate: "AB123CD",
    year: 2020,
    status: "MAINTENANCE",
    model: { name: "R450", brand: { name: "Scania" } },
    type: { name: "Tractor" },
    company: { id: 2, name: "X" },
    createdAt: "no",
  });
  assert.equal(e.estado, "mantenimiento");
  assert.equal(e.marca, "Scania");
  assert.equal("createdAt" in e, false);

  const positions = [
    { id: 10, positionKey: "LO", positionNumber: 1, axle: { order: 1, axleType: "STEERING", tireSize: { mainCode: "295/80R22.5" } } },
    { id: 11, positionKey: "RO", positionNumber: 2, axle: { order: 1, axleType: "STEERING", tireSize: { mainCode: "295/80R22.5" } } },
  ];
  const open = { data: [{ positionConfigId: 10, startDate: "2026-01-01", tire: { id: 5, serialNumber: "S-5", model: { name: "M", brand: { name: "Pirelli" }, size: { mainCode: "295/80R22.5" } } } }] };
  const tires = mapEquipmentTires(positions, open);
  assert.equal(tires.length, 2);
  assert.equal((tires[0]?.neumatico as { serie: string }).serie, "S-5");
  assert.equal(tires[1]?.neumatico, null);
});

test("neumático y stock: mapeo, estados y medidas", () => {
  const t = mapTire({
    id: 5,
    serialNumber: "S-5",
    status: "IN_USE",
    totalKm: 1000,
    recapCount: 1,
    model: { name: "M", brand: { name: "Pirelli" }, size: { mainCode: "295/80R22.5" } },
    assignments: [
      { endDate: "2025-01-01", positionConfig: { positionKey: "LO", axle: { order: 1, equipment: { id: 9 } } } },
      { endDate: null, startDate: "2026-01-01", positionConfig: { positionKey: "RI", axle: { order: 2, equipment: { id: 3, name: "Camión 3", licensePlate: "AA111BB" } } } },
    ],
    events: [{ big: true }],
  });
  assert.equal(t.estado, "montado");
  assert.deepEqual(t.montadoEn, { equipoId: 3, equipo: "Camión 3", patente: "AA111BB", eje: 2, posicion: "RI", desde: "2026-01-01" });
  assert.ok(!("events" in t));

  const row = { sizeId: 1, mainCode: "295/80R22.5", aliases: ["295/80 R 22.5"], stock: { total: 4, new: 3, recapped: 1 }, fleet: { positions: 10, mounted: 6, free: 4 }, coverage: "EXACT", shortage: 0, models: [], equipmentNeeding: [] };
  assert.equal(mapStockRow(row).medida, "295/80R22.5");
  assert.ok(matchesSize(row, "295/80r22"));
  assert.ok(matchesSize(row, "295 80 r 22.5"));
  assert.ok(matchesSize(row, "295/80R22,5"), "la coma decimal se ignora");
  assert.deepEqual(pickSize("295/80R22,5", [{ id: 1, mainCode: "295/80R22.5" }, { id: 2, mainCode: "295/75R22.5" }]), { kind: "one", id: 1 });
  assert.ok(!matchesSize(row, "11R22.5"));

  assert.deepEqual(pickSize("x", []), { kind: "none" });
  assert.deepEqual(pickSize("295/80R22.5", [{ id: 1, mainCode: "295/80R22.5" }]), { kind: "one", id: 1 });
  assert.deepEqual(pickSize("295/80R22.5", [{ id: 1, mainCode: "295/80R22.5" }, { id: 2, mainCode: "295/80R22.5X" }]), { kind: "one", id: 1 });
  assert.equal(pickSize("295", [{ id: 1, mainCode: "295/80R22.5" }, { id: 2, mainCode: "295/75R22.5" }]).kind, "many");
  // espacios en lugar de "/", y alias como objetos { aliasCode }
  assert.deepEqual(pickSize("295 80R22.5", [{ id: 1, mainCode: "295/80R22.5" }, { id: 2, mainCode: "295/75R22.5" }]), { kind: "one", id: 1 });
  assert.deepEqual(pickSize("295/80 r 22.5", [{ id: 3, mainCode: "X", aliases: [{ aliasCode: "295/80R22.5" }] }]), { kind: "one", id: 3 });
  // un único parcial se usa sólo si lo contiene
  assert.deepEqual(pickSize("11R22.5", [{ id: 1, mainCode: "295/80R22.5" }]), { kind: "none" });
  assert.equal(mapStockRow(row).cobertura, "justo");
});

test("enums: español ↔ backend", () => {
  assert.equal(toBackend(EQUIPMENT_STATUS, "vendido"), "SOLD");
  assert.equal(toBackend(TIRE_STATUS, "stock"), "IN_STOCK");
  assert.equal(toBackend(TIRE_STATUS, "reparacion"), "UNDER_REPAIR");
  assert.equal(toBackend(EMPLOYEE_STATUS, "baja"), "TERMINATED");
  assert.equal(toBackend(INCIDENT_TYPE, "accidente"), "ACCIDENT");
  assert.equal(toBackend(DOCUMENT_CATEGORY, "vtv"), "TECHNICAL_INSPECTION");
  assert.equal(toBackend(EMPLOYEE_STATUS, undefined), undefined);
  assert.throws(() => toBackend(EMPLOYEE_STATUS, "ACTIVE"));
  assert.equal(labelOf(TIRE_STATUS, "RECAP"), "recapado");
  assert.equal(labelOf(TIRE_STATUS, "OTRO"), "OTRO");
  assert.deepEqual(esKeys(EMPLOYEE_STATUS), ["activo", "suspendido", "baja"]);
  assert.deepEqual(Object.keys(EQUIPMENT_STATUS).map((k) => toBackend(EQUIPMENT_STATUS, k)), ["ACTIVE", "INACTIVE", "MAINTENANCE", "RETIRED", "SOLD"]);
});

test("caja: montos como texto y filtro de movimientos por fecha", () => {
  const box = mapCashBox({ id: 1, name: "Caja", status: "OPEN", initialBalance: "1000", currentBalance: "1500.50", company: { id: 2, name: "X" }, responsibleUser: { name: "Ana", username: "ana" } });
  assert.equal(box.saldoActual, "1500.50");
  assert.equal(box.estado, "abierta");
  assert.equal(mapCashBox({ id: 2, name: "x" }).estado, "desconocido");
  assert.equal(mapCashBox({ id: 2, status: "CLOSED", type: "MAIN" }).tipo, "principal");
  assert.equal(mapCashMovement({ id: 1, type: "TRANSFER_IN" }).tipo, "transferencia_entrada");
  const mov = mapCashMovement({ id: 3, movementDate: "2026-05-01T10:00:00.000Z", type: "EXPENSE", amount: "200.00", counterpartyDocument: "30-1", counterpartyAddress: "calle", reversals: [{ id: 9 }], createdBy: { id: 1, username: "u" } });
  assert.equal(mov.monto, "200.00");
  assert.equal(mov.anulado, true);
  assert.ok(!JSON.stringify(mov).includes("calle"));
  const list = [{ movementDate: "2026-05-01T10:00:00Z" }, { movementDate: "2026-06-15T10:00:00Z" }];
  assert.equal(filterMovementsByDate(list, "2026-06-01").length, 1);
  assert.equal(filterMovementsByDate(list, undefined, "2026-05-31").length, 1);
  // día UTC, igual que la web y el Excel: 01:30Z del 2/6 (22:30 del 1/6 en Argentina) es 2/6
  assert.equal(movementDay("2026-06-02T01:30:00.000Z"), "2026-06-02");
  assert.equal(movementDay("2026-06-01T23:59:59Z"), "2026-06-01");
  assert.equal(movementDay("basura"), "");
  // fechas de calendario cargadas desde la web (medianoche UTC): se toman tal cual
  assert.equal(movementDay("2026-06-01T00:00:00.000Z"), "2026-06-01");
  assert.equal(movementDay("2026-07-01T01:30:00.000Z"), "2026-07-01");
  assert.equal(movementDateOut("2026-06-01T00:00:00.000Z"), "2026-06-01");
  assert.equal(movementDateOut("2026-07-01T01:30:00.000Z"), "2026-07-01T01:30:00.000Z");
  const cal = [{ movementDate: "2026-06-01T00:00:00.000Z" }];
  assert.equal(filterMovementsByDate(cal, "2026-06-01", "2026-06-01").length, 1);
  assert.equal(filterMovementsByDate(cal, "2026-05-31", "2026-05-31").length, 0);
  const instant = [{ movementDate: "2026-07-01T01:30:00.000Z" }];
  assert.equal(filterMovementsByDate(instant, "2026-06-30", "2026-06-30").length, 0);
  assert.equal(filterMovementsByDate(instant, "2026-07-01", "2026-07-01").length, 1);
  assert.equal(mapCashMovement({ id: 1, movementDate: "2026-06-01T00:00:00.000Z" }).fecha, "2026-06-01");
  const edge = [{ movementDate: "2026-06-01T02:30:00Z" }];
  // 02:30Z del 1/6 (23:30 del 31/5 en Argentina) es 1/6, como en la web y el Excel
  assert.equal(filterMovementsByDate(edge, undefined, "2026-05-31").length, 0);
  assert.equal(filterMovementsByDate(edge, "2026-06-01").length, 1);
});

test("documento y reporte", () => {
  const d = mapDocument({ id: 1, filename: "vtv.pdf", category: "TECHNICAL_INSPECTION", size: 10, mimetype: "application/pdf", uploadedAt: "2026-01-01", uploadedByName: "Ana", equipmentId: 4, sha256: "abc", employeeId: null });
  assert.equal(d.categoria, "vtv");
  assert.deepEqual(d.duenio, { equipoId: 4 });
  assert.ok(!("sha256" in d));
  const agg = aggregateCostPerKm([
    { brand: "A", totalCost: 100, km: 1000 },
    { brand: "A", totalCost: 0, km: 1000 },
    { brand: "B", totalCost: 50, km: 0 },
  ]);
  assert.deepEqual(agg[0], { marca: "A", neumaticos: 2, costoRecapados: 100, km: 2000, costoPorKm: 0.05 });
  assert.equal(agg[1]?.costoPorKm, null);
});

test("scrub: claves sensibles en cualquier nivel, sin distinguir mayúsculas", () => {
  const out = scrubSensitive({
    data: [{ id: 1, BankCbu: "1", employee: { id: 2, dni: "2", person: { cuil: "3", firstName: "A", lastName: "B" } } }],
    counterpartyDocument: "30-1",
    counterpartyAddress: "calle",
    contactEmail: "a@b.c",
    phoneNumber: "1",
    addresses: [{ street: "x" }],
    refreshToken: "t",
    sha256Hash: "h",
  });
  assert.deepEqual(out, { data: [{ id: 1, employee: { id: 2, nombre: "B, A" } }] });
});

test("scrub: datos internos de almacenamiento de archivos (storageKey, sha256)", () => {
  const file = { id: 7, filename: "vtv.pdf", storageKey: "equipment/4/abc.pdf", sha256: "deadbeef", StorageKey: "x", size: 10 };
  assert.deepEqual(scrubSensitive({ data: [file] }), { data: [{ id: 7, filename: "vtv.pdf", size: 10 }] });
});

test("scrub: empleados y personas incrustados se reducen a { id, nombre }", () => {
  const box = { id: 1, name: "Caja", custodianEmployee: { id: 9, employeeCode: "7", bankCbu: "1", hireDate: "x", person: { firstName: "Ana", lastName: "Gómez" } } };
  assert.deepEqual(scrubSensitive({ data: [box] }), { data: [{ id: 1, name: "Caja", custodianEmployee: { id: 9, nombre: "Gómez, Ana" } }] });
  assert.deepEqual(scrubSensitive({ owner: { id: 4, firstName: "Luis", lastName: "Paz", gender: "M" } }), { owner: { id: 4, nombre: "Paz, Luis" } });
  assert.deepEqual(scrubSensitive({ e: { id: 5, employeeCode: "1", bankName: "x" } }), { e: { id: 5 } });
});

test("scrub: no rompe los alias de medidas de neumáticos", () => {
  const sizes = [{ id: 1, mainCode: "295/80R22.5", aliases: [{ id: 3, aliasCode: "295/80 R22.5", tireSizeId: 1 }] }];
  assert.deepEqual(scrubSensitive(sizes), sizes);
  assert.equal(SENSITIVE_KEY.test("aliasCode"), false);
  assert.equal(SENSITIVE_KEY.test("bankAlias"), true);
});

test("scrub: textos libres (information, observations, notes) no salen en sae_get", () => {
  const out = scrubSensitive({ id: 1, name: "ACME", information: "Domicilio: Mitre 1", Observations: "x", notes: "y", observation: "z", description: "ok", informationSource: "ok2" });
  assert.deepEqual(out, { id: 1, name: "ACME", description: "ok", informationSource: "ok2" });
});

test("scrub: arrays de objetos y valores primitivos", () => {
  assert.deepEqual(scrubSensitive([{ a: 1, Password: "x" }, 5, "s", null]), [{ a: 1 }, 5, "s", null]);
});
