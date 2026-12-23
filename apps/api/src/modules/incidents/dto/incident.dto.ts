import { IsIn, IsOptional, IsString, IsUUID } from "class-validator";
// IsOptional usado no comentario de resolve (close tem DTO proprio, obrigatorio).
import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { SEVERITIES } from "@noc/contracts";
import { PaginationDto } from "../../../common/dto/pagination.dto";

export class IncidentListQueryDto extends PaginationDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  status?: string;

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
  @IsString()
  from?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  to?: string;
}

export class CreateIncidentDto {
  @ApiProperty()
  @IsString()
  title!: string;

  @ApiProperty({ enum: SEVERITIES })
  @IsIn(SEVERITIES)
  severity!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  equipmentId?: string;
}

export class IncidentCommentDto {
  @ApiPropertyOptional({ description: "Comentario opcional (obrigatorio apenas no close)" })
  @IsOptional()
  @IsString()
  comment?: string;
}
