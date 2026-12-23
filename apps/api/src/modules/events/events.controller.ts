import {
  Body,
  Controller,
  Get,
  HttpCode,
  Post,
  Query,
  UseGuards,
} from "@nestjs/common";
import { ApiTags } from "@nestjs/swagger";
import { JwtAuthGuard } from "../../common/guards/jwt-auth.guard";
import { Roles, RolesGuard } from "../../common/guards/roles.guard";
import { EventListQueryDto, IngestEventDto } from "./dto/event.dto";
import { EventsService } from "./events.service";

@ApiTags("events")
@Controller("events")
@UseGuards(JwtAuthGuard, RolesGuard)
export class EventsController {
  constructor(private readonly eventsService: EventsService) {}

  @Get()
  list(@Query() query: EventListQueryDto) {
    return this.eventsService.list(query);
  }

  @Post("ingest")
  @HttpCode(200)
  @Roles("admin", "operator")
  ingest(@Body() dto: IngestEventDto) {
    return this.eventsService.ingest(dto);
  }
}

@ApiTags("metrics")
@Controller("metrics")
@UseGuards(JwtAuthGuard, RolesGuard)
export class MetricsController {
  constructor(private readonly eventsService: EventsService) {}

  @Get("overview")
  overview() {
    return this.eventsService.overview();
  }
}
