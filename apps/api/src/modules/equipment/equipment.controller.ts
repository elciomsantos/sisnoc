import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from "@nestjs/common";
import { ApiTags } from "@nestjs/swagger";
import { JwtAuthGuard } from "../../common/guards/jwt-auth.guard";
import { RolesGuard } from "../../common/guards/roles.guard";
import { PaginationDto } from "../../common/dto/pagination.dto";
import { EquipmentListQueryDto } from "./dto/equipment-query.dto";
import { EquipmentService } from "./equipment.service";

@ApiTags("equipment")
@Controller("equipment")
@UseGuards(JwtAuthGuard, RolesGuard)
export class EquipmentController {
  constructor(private readonly equipmentService: EquipmentService) {}

  @Get()
  list(@Query() query: EquipmentListQueryDto) {
    return this.equipmentService.list(query);
  }

  @Get(":id")
  getById(@Param("id") id: string): never {
    return this.equipmentService.getById(id);
  }

  @Post()
  create(@Body() _dto: Record<string, unknown>): never {
    return this.equipmentService.create();
  }

  @Patch(":id")
  update(
    @Param("id") _id: string,
    @Body() _dto: Record<string, unknown>,
  ): never {
    return this.equipmentService.update();
  }

  @Delete(":id")
  remove(@Param("id") _id: string): never {
    return this.equipmentService.remove();
  }

  @Get(":id/status")
  getStatus(@Param("id") id: string): never {
    return this.equipmentService.getStatus(id);
  }

  @Get(":id/events")
  listEvents(
    @Param("id") _id: string,
    @Query() query: PaginationDto,
  ) {
    return this.equipmentService.listEvents(query);
  }
}
