import { Controller, Get, UseGuards } from "@nestjs/common";
import { ApiTags } from "@nestjs/swagger";
import { JwtAuthGuard } from "../../common/guards/jwt-auth.guard";
import { Roles, RolesGuard } from "../../common/guards/roles.guard";
import { PanelsService } from "./panels.service";

@ApiTags("panels")
@Controller("panels")
@UseGuards(JwtAuthGuard, RolesGuard)
export class PanelsController {
  constructor(private readonly panelsService: PanelsService) {}

  @Get("tv")
  @Roles("admin", "operator", "viewer", "tv")
  tv() {
    return this.panelsService.tv();
  }

  @Get("infra")
  infra() {
    return this.panelsService.infra();
  }

  @Get("security")
  security() {
    return this.panelsService.security();
  }
}
