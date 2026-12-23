import { Controller, Get, UseGuards } from "@nestjs/common";
import { ApiTags } from "@nestjs/swagger";
import { JwtAuthGuard } from "../../common/guards/jwt-auth.guard";
import { RolesGuard } from "../../common/guards/roles.guard";
import { PanelsService } from "./panels.service";

@ApiTags("panels")
@Controller("panels")
@UseGuards(JwtAuthGuard, RolesGuard)
export class PanelsController {
  constructor(private readonly panelsService: PanelsService) {}

  @Get("infra")
  infra() {
    return this.panelsService.infra();
  }

  @Get("security")
  security() {
    return this.panelsService.security();
  }
}
