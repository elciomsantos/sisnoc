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
import { CreateMaintenanceDto } from "./dto/maintenance.dto";
import { MaintenanceService } from "./maintenance.service";

@ApiTags("maintenance")
@Controller("maintenance")
@UseGuards(JwtAuthGuard, RolesGuard)
export class MaintenanceController {
  constructor(private readonly maintenanceService: MaintenanceService) {}

  @Get()
  list(@Query() query: PaginationDto) {
    return this.maintenanceService.list(query);
  }

  @Get(":id")
  getById(@Param("id") id: string): never {
    return this.maintenanceService.getById(id);
  }

  @Post()
  create(@Body() dto: CreateMaintenanceDto): never {
    void dto;
    return this.maintenanceService.create();
  }

  @Patch(":id")
  update(
    @Param("id") _id: string,
    @Body() _dto: Record<string, unknown>,
  ): never {
    return this.maintenanceService.update();
  }

  @Delete(":id")
  remove(@Param("id") _id: string): never {
    return this.maintenanceService.remove();
  }
}
