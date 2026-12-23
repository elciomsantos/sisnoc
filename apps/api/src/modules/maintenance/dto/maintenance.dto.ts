import {
  IsBoolean,
  IsISO8601,
  IsOptional,
  IsString,
  IsUUID,
} from "class-validator";
import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";

export class CreateMaintenanceDto {
  @ApiProperty()
  @IsString()
  title!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  equipmentId?: string;

  @ApiProperty({ example: "2026-12-23T08:00:00Z" })
  @IsISO8601()
  startsAt!: string;

  @ApiProperty({ example: "2026-12-23T12:00:00Z" })
  @IsISO8601()
  endsAt!: string;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  suppressAlerts?: boolean;
}
