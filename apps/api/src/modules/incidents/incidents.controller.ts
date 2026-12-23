import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Query,
  UseGuards,
} from "@nestjs/common";
import { ApiTags } from "@nestjs/swagger";
import { JwtAuthGuard } from "../../common/guards/jwt-auth.guard";
import { Roles, RolesGuard } from "../../common/guards/roles.guard";
import { PaginationDto } from "../../common/dto/pagination.dto";
import {
  CreateIncidentDto,
  IncidentCommentDto,
  IncidentListQueryDto,
} from "./dto/incident.dto";
import { IncidentsService } from "./incidents.service";

@ApiTags("incidents")
@Controller("incidents")
@UseGuards(JwtAuthGuard, RolesGuard)
export class IncidentsController {
  constructor(private readonly incidentsService: IncidentsService) {}

  @Get()
  list(@Query() query: IncidentListQueryDto) {
    return this.incidentsService.list(query);
  }

  @Get(":id")
  getById(@Param("id") id: string): never {
    return this.incidentsService.getById(id);
  }

  @Post()
  create(@Body() dto: CreateIncidentDto): never {
    void dto;
    return this.incidentsService.create();
  }

  @Post(":id/ack")
  @Roles("operator", "admin")
  ack(@Param("id") _id: string): never {
    return this.incidentsService.transition("ack");
  }

  @Post(":id/resolve")
  @Roles("operator", "admin")
  resolve(
    @Param("id") _id: string,
    @Body() _dto: IncidentCommentDto,
  ): never {
    return this.incidentsService.transition("resolve");
  }

  @Post(":id/close")
  @Roles("operator", "admin")
  close(
    @Param("id") _id: string,
    @Body() dto: IncidentCommentDto,
  ): never {
    void dto;
    return this.incidentsService.transition("close");
  }

  @Post(":id/comments")
  @Roles("operator", "admin")
  comment(
    @Param("id") _id: string,
    @Body() dto: IncidentCommentDto,
  ): never {
    void dto;
    return this.incidentsService.transition("comment");
  }

  @Get(":id/history")
  history(
    @Param("id") _id: string,
    @Query() query: PaginationDto,
  ) {
    return this.incidentsService.getHistory(query);
  }
}
