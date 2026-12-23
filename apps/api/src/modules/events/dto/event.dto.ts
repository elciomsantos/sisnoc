import {
  IsEnum,
  IsIn,
  IsISO8601,
  IsObject,
  IsOptional,
  IsString,
} from "class-validator";
import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { EVENT_ORIGINS, SEVERITIES } from "@noc/contracts";
import { PaginationDto } from "../../../common/dto/pagination.dto";
import type { Severity } from "@noc/contracts";

/** Payload de POST /events/ingest (SPEC-03 §3.5). */
export class IngestEventDto {
  @ApiProperty({ enum: EVENT_ORIGINS })
  @IsIn(EVENT_ORIGINS)
  source!: string;

  @ApiProperty({ example: "zbx-12345" })
  @IsString()
  externalId!: string;

  @ApiProperty({ example: "2026-01-15T12:30:00Z" })
  @IsISO8601()
  eventTime!: string;

  @ApiProperty({ enum: SEVERITIES })
  @IsEnum({ P1: "P1", P2: "P2", P3: "P3", P4: "P4" })
  severity!: Severity;

  @ApiPropertyOptional({ example: "availability" })
  @IsOptional()
  @IsString()
  category?: string;

  @ApiProperty()
  @IsString()
  title!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional({ example: "zbx-hostid-10084" })
  @IsOptional()
  @IsString()
  equipmentExternalRef?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  payload?: Record<string, unknown>;
}

export class EventListQueryDto extends PaginationDto {
  @ApiPropertyOptional({ enum: EVENT_ORIGINS })
  @IsOptional()
  @IsIn(EVENT_ORIGINS)
  source?: string;

  @ApiPropertyOptional({ enum: SEVERITIES })
  @IsOptional()
  @IsIn(SEVERITIES)
  severity?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  equipment?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsISO8601()
  from?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsISO8601()
  to?: string;
}
