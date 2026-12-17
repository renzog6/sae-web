import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Post,
  Query,
  Req,
  UseInterceptors,
  Res,
} from "@nestjs/common";
import {
  ApiBearerAuth,
  ApiOperation,
  ApiProduces,
  ApiTags,
} from "@nestjs/swagger";
import { Response } from "express";
import { Role, Roles } from "@common/decorators/roles.decorator";
import { CloseCashBoxDto } from "./dto/close-cash-box.dto";
import { CreateCashBoxDto } from "./dto/create-cash-box.dto";
import { CreateCashMovementDto } from "./dto/create-cash-movement.dto";
import { CreateCashRenditionDto } from "./dto/create-cash-rendition.dto";
import { CreateCashTransferDto } from "./dto/create-cash-transfer.dto";
import { CreatePaymentOrderDto } from "./dto/create-payment-order.dto";
import { CreateRenditionItemDto } from "./dto/create-rendition-item.dto";
import { ListCashMovementsQueryDto } from "./dto/list-cash-movements-query.dto";
import { ListPaymentOrdersQueryDto } from "./dto/list-payment-orders-query.dto";
import { ExportCashMovementsQueryDto } from "./dto/export-cash-movements-query.dto";
import { MovementReceiptsDto } from "./dto/movement-receipts.dto";
import { ReverseCashMovementDto } from "./dto/reverse-cash-movement.dto";
import { ReturnCashRenditionDto } from "./dto/return-cash-rendition.dto";
import { CompanyScopeInterceptor } from "@common/company-scope/company-scope.interceptor";
import { TreasuryActor, TreasuryService } from "./treasury.service";

@ApiTags("treasury")
@ApiBearerAuth()
@Roles(Role.ADMIN)
@UseInterceptors(CompanyScopeInterceptor)
@Controller("treasury")
export class TreasuryController {
  constructor(private readonly treasuryService: TreasuryService) {}

  @Get("categories")
  @Roles(Role.ADMIN, Role.USER)
  @ApiOperation({ summary: "List active cash expense categories" })
  findCategories() {
    return this.treasuryService.findCategories();
  }

  @Get("cash-boxes")
  @Roles(Role.ADMIN, Role.USER)
  @ApiOperation({ summary: "List cash boxes and calculated balances" })
  findCashBoxes(@Req() req: { user: TreasuryActor }) {
    return this.treasuryService.findCashBoxes(req.user);
  }

  @Get("custodians")
  @ApiOperation({ summary: "List active user accounts eligible to guard a cash box" })
  findCustodianUsers() {
    return this.treasuryService.findCustodianUsers();
  }

  @Post("cash-boxes")
  @ApiOperation({ summary: "Create a cash box" })
  createCashBox(
    @Body() dto: CreateCashBoxDto,
    @Req() req: { user: TreasuryActor },
  ) {
    return this.treasuryService.createCashBox(dto, req.user);
  }

  @Get("cash-boxes/:id/movements")
  @Roles(Role.ADMIN, Role.USER)
  @ApiOperation({ summary: "List paginated cash box movements" })
  findCashBoxMovements(
    @Param("id", ParseIntPipe) id: number,
    @Query() query: ListCashMovementsQueryDto,
    @Req() req: { user: TreasuryActor },
  ) {
    return this.treasuryService.findCashBoxMovements(
      id,
      query.page,
      query.limit,
      req.user,
    );
  }

  @Get("movements/:id/receipt")
  @Roles(Role.ADMIN, Role.USER)
  @ApiOperation({ summary: "Download the immutable cash movement receipt PDF" })
  @ApiProduces("application/pdf")
  async findMovementReceipt(
    @Param("id", ParseIntPipe) id: number,
    @Req() req: { user: TreasuryActor },
    @Res() res: Response,
  ) {
    const { buffer, receiptNumber } =
      await this.treasuryService.findMovementReceipt(id, req.user);
    res
      .status(200)
      .set({
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${receiptNumber}.pdf"`,
        "Content-Length": buffer.length,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      })
      .end(buffer);
  }

  @Get("cash-boxes/:id/movements/export")
  @Roles(Role.ADMIN, Role.USER)
  @ApiOperation({
    summary: "Export cash box movements to Excel",
    description:
      "Movimientos entre `from` y `to` (inclusive, YYYY-MM-DD; ambos opcionales), con saldo al inicio del período, saldo corrido y totales.",
  })
  @ApiProduces("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")
  async exportCashBoxMovements(
    @Param("id", ParseIntPipe) id: number,
    @Query() query: ExportCashMovementsQueryDto,
    @Req() req: { user: TreasuryActor },
    @Res() res: Response,
  ) {
    const { buffer, fileName } = await this.treasuryService.exportCashBoxMovements(
      id,
      query,
      req.user,
    );
    res
      .status(200)
      .set({
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="${fileName}"`,
        "Content-Length": buffer.length,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      })
      .end(buffer);
  }

  @Post("movements/receipts")
  @Roles(Role.ADMIN, Role.USER)
  @ApiOperation({
    summary: "Download several movement receipts merged into one PDF",
    description: "Hasta 100 movimientos; los recibos van en orden de fecha.",
  })
  @ApiProduces("application/pdf")
  async findMovementReceipts(
    @Body() dto: MovementReceiptsDto,
    @Req() req: { user: TreasuryActor },
    @Res() res: Response,
  ) {
    const { buffer, fileName } = await this.treasuryService.findMovementReceipts(
      dto.movementIds,
      req.user,
    );
    res
      .status(200)
      .set({
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${fileName}"`,
        "Content-Length": buffer.length,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      })
      .end(buffer);
  }

  @Get("cash-boxes/:id/advances")
  @Roles(Role.ADMIN, Role.USER)
  @ApiOperation({
    summary: "List paid employee advances with available balances for a cash box",
  })
  findAvailableAdvances(
    @Param("id", ParseIntPipe) id: number,
    @Req() req: { user: TreasuryActor },
  ) {
    return this.treasuryService.findAvailableAdvances(id, req.user);
  }

  @Post("cash-boxes/:id/movements")
  @Roles(Role.ADMIN, Role.USER)
  @ApiOperation({ summary: "Record an income, expense, or adjustment" })
  createMovement(
    @Param("id", ParseIntPipe) id: number,
    @Body() dto: CreateCashMovementDto,
    @Req() req: { user: TreasuryActor },
  ) {
    return this.treasuryService.createMovement(id, dto, req.user);
  }

  @Post("cash-boxes/:id/close")
  @ApiOperation({ summary: "Close a cash box with a physical count" })
  closeCashBox(
    @Param("id", ParseIntPipe) id: number,
    @Body() dto: CloseCashBoxDto,
    @Req() req: { user: TreasuryActor },
  ) {
    return this.treasuryService.closeCashBox(id, dto, req.user);
  }

  @Post("transfers")
  @ApiOperation({ summary: "Transfer money atomically between cash boxes" })
  createTransfer(
    @Body() dto: CreateCashTransferDto,
    @Req() req: { user: TreasuryActor },
  ) {
    return this.treasuryService.createTransfer(dto, req.user);
  }

  @Get("transfers")
  @ApiOperation({ summary: "List recent cash transfers and reversals" })
  findTransfers(@Req() req: { user: TreasuryActor }) {
    return this.treasuryService.findTransfers(req.user);
  }

  @Post("transfers/:id/reverse")
  @ApiOperation({ summary: "Reverse a transfer with a reason" })
  reverseTransfer(
    @Param("id", ParseIntPipe) id: number,
    @Body() dto: ReverseCashMovementDto,
    @Req() req: { user: TreasuryActor },
  ) {
    return this.treasuryService.reverseTransfer(id, dto, req.user);
  }

  @Get("payment-orders")
  @ApiOperation({
    summary: "List payment orders, filtered by purpose, status, employee or payroll run",
  })
  findPaymentOrders(
    @Query() query: ListPaymentOrdersQueryDto,
    @Req() req: { user: TreasuryActor },
  ) {
    return this.treasuryService.findPaymentOrders(query, req.user);
  }

  @Post("payment-orders")
  @ApiOperation({ summary: "Create a payment order for a company or employee" })
  createPaymentOrder(
    @Body() dto: CreatePaymentOrderDto,
    @Req() req: { user: TreasuryActor },
  ) {
    return this.treasuryService.createPaymentOrder(dto, req.user);
  }

  @Post("payment-orders/:id/pay")
  @ApiOperation({ summary: "Pay a pending order from its assigned cash box" })
  payPaymentOrder(
    @Param("id", ParseIntPipe) id: number,
    @Req() req: { user: TreasuryActor },
  ) {
    return this.treasuryService.payPaymentOrder(id, req.user);
  }

  @Post("payment-orders/:id/cancel")
  @ApiOperation({ summary: "Cancel a pending payment order with a reason" })
  cancelPaymentOrder(
    @Param("id", ParseIntPipe) id: number,
    @Body() dto: ReverseCashMovementDto,
    @Req() req: { user: TreasuryActor },
  ) {
    return this.treasuryService.cancelPaymentOrder(id, dto, req.user);
  }

  @Post("payment-orders/:id/reverse")
  @ApiOperation({
    summary: "Register a refund and reverse a paid order with a reason",
  })
  reversePaymentOrder(
    @Param("id", ParseIntPipe) id: number,
    @Body() dto: ReverseCashMovementDto,
    @Req() req: { user: TreasuryActor },
  ) {
    return this.treasuryService.reversePaymentOrder(id, dto, req.user);
  }

  @Post("renditions")
  @Roles(Role.ADMIN, Role.USER)
  @ApiOperation({ summary: "Start an employee expense rendition" })
  createRendition(
    @Body() dto: CreateCashRenditionDto,
    @Req() req: { user: TreasuryActor },
  ) {
    return this.treasuryService.createRendition(dto, req.user);
  }

  @Get("renditions")
  @Roles(Role.ADMIN, Role.USER)
  @ApiOperation({ summary: "List recent employee expense renditions" })
  findRenditions(@Req() req: { user: TreasuryActor }) {
    return this.treasuryService.findRenditions(req.user);
  }

  @Get("renditions/:id")
  @Roles(Role.ADMIN, Role.USER)
  @ApiOperation({ summary: "Get a rendition with its expense items" })
  findRendition(
    @Param("id", ParseIntPipe) id: number,
    @Req() req: { user: TreasuryActor },
  ) {
    return this.treasuryService.findRendition(id, req.user);
  }

  @Post("renditions/:id/items")
  @Roles(Role.ADMIN, Role.USER)
  @ApiOperation({ summary: "Add an expense item to a draft rendition" })
  addRenditionItem(
    @Param("id", ParseIntPipe) id: number,
    @Body() dto: CreateRenditionItemDto,
    @Req() req: { user: TreasuryActor },
  ) {
    return this.treasuryService.addRenditionItem(id, dto, req.user);
  }

  @Post("renditions/:id/submit")
  @Roles(Role.ADMIN, Role.USER)
  @ApiOperation({ summary: "Submit a rendition for approval" })
  submitRendition(
    @Param("id", ParseIntPipe) id: number,
    @Req() req: { user: TreasuryActor },
  ) {
    return this.treasuryService.submitRendition(id, req.user);
  }

  @Post("renditions/:id/return")
  @Roles(Role.ADMIN, Role.USER)
  @ApiOperation({
    summary: "Record returned cash to the rendition's cash box",
  })
  returnRenditionBalance(
    @Param("id", ParseIntPipe) id: number,
    @Body() dto: ReturnCashRenditionDto,
    @Req() req: { user: TreasuryActor },
  ) {
    return this.treasuryService.returnRenditionBalance(id, dto, req.user);
  }

  @Post("renditions/:id/approve")
  @ApiOperation({ summary: "Approve and post a rendition to the cash ledger" })
  approveRendition(
    @Param("id", ParseIntPipe) id: number,
    @Req() req: { user: TreasuryActor },
  ) {
    return this.treasuryService.approveRendition(id, req.user);
  }

  @Post("renditions/:id/reject")
  @ApiOperation({ summary: "Reject a submitted rendition with a reason" })
  rejectRendition(
    @Param("id", ParseIntPipe) id: number,
    @Body() dto: ReverseCashMovementDto,
    @Req() req: { user: TreasuryActor },
  ) {
    return this.treasuryService.rejectRendition(id, dto, req.user);
  }

  @Post("movements/:id/reverse")
  @ApiOperation({ summary: "Reverse a manual cash movement with a reason" })
  reverseMovement(
    @Param("id", ParseIntPipe) id: number,
    @Body() dto: ReverseCashMovementDto,
    @Req() req: { user: TreasuryActor },
  ) {
    return this.treasuryService.reverseMovement(id, dto, req.user);
  }
}
