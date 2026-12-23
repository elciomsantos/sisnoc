import {
  Body,
  Controller,
  Get,
  Post,
  Query,
  UseGuards,
} from "@nestjs/common";
import { ApiTags } from "@nestjs/swagger";
import { JwtAuthGuard } from "../../common/guards/jwt-auth.guard";
import { RolesGuard } from "../../common/guards/roles.guard";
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
  ingest(@Body() dto: IngestEventDto): never {
    void dto;
    return this.eventsService.ingest();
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
