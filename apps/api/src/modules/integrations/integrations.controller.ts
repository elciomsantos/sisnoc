import {
  Body,
  Controller,
  Get,
  Post,
  Query,
  UseGuards,
} from "@nestjs/common";
import { ApiTags } from "@nestjs/swagger";
import { HmacGuard } from "../../common/guards/hmac.guard";
import { JwtAuthGuard } from "../../common/guards/jwt-auth.guard";
import { Roles, RolesGuard } from "../../common/guards/roles.guard";
import { PaginationDto } from "../../common/dto/pagination.dto";
import { emptyPage } from "../../common/pagination";
import { SigavService } from "./sigav/sigav.service";

@ApiTags("integrations")
@Controller("integrations")
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles("admin")
export class IntegrationsController {
  @Get()
  list(@Query() query: PaginationDto) {
    return emptyPage<never>(query);
  }

  @Get("logs")
  logs(@Query() query: PaginationDto) {
    return emptyPage<never>(query);
  }
}

@ApiTags("integrations-sigav")
@Controller("integrations/sigav")
export class SigavWebhookController {
  constructor(private readonly sigavService: SigavService) {}

  @Post("webhook")
  @UseGuards(HmacGuard)
  webhook(@Body() _payload: Record<string, unknown>): never {
    return this.sigavService.handleWebhook();
  }
}
