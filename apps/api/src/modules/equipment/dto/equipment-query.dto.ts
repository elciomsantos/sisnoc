import { IsOptional, IsString } from "class-validator";
import { ApiPropertyOptional } from "@nestjs/swagger";
import { PaginationDto } from "../../../common/dto/pagination.dto";

export class EquipmentListQueryDto extends PaginationDto {
  @ApiPropertyOptional({ example: "camera" })
  @IsOptional()
  @IsString()
  type?: string;

  @ApiPropertyOptional({ example: "offline" })
  @IsOptional()
  @IsString()
  status?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  location?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  q?: string;
}
