import { ApiProperty } from "@nestjs/swagger";
import { ArrayMaxSize, ArrayMinSize, IsArray, IsInt, Min } from "class-validator";

export class MovementReceiptsDto {
  @ApiProperty({ type: [Number], description: "Movimientos cuyos recibos se descargan (máx. 100)" })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(100)
  @IsInt({ each: true })
  @Min(1, { each: true })
  movementIds!: number[];
}
