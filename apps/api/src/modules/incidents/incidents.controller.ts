import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Query,
  Req,
  UseGuards,
} from "@nestjs/common";
import { ApiTags } from "@nestjs/swagger";
import { IsString, MinLength } from "class-validator";
import { ApiProperty } from "@nestjs/swagger";
import type { Request } from "express";
import { JwtAuthGuard } from "../../common/guards/jwt-auth.guard";
import { Roles, RolesGuard } from "../../common/guards/roles.guard";
import { PaginationDto } from "../../common/dto/pagination.dto";
import {
  CreateIncidentDto,
  IncidentCommentDto,
  IncidentListQueryDto,
} from "./dto/incident.dto";
import { IncidentsService } from "./incidents.service";

class CloseIncidentDto {
  @ApiProperty({ description: "Comentario obrigatorio ao encerrar" })
  @IsString()
  @MinLength(1)
  comment!: string;
}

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
  getById(@Param("id") id: string) {
    return this.incidentsService.getById(id);
  }

  @Post()
  @Roles("operator", "admin")
  create(@Body() dto: CreateIncidentDto, @Req() request: Request) {
    return this.incidentsService.create(dto, request.user!);
  }

  @Post(":id/ack")
  @Roles("operator", "admin")
  ack(@Param("id") id: string, @Req() request: Request) {
    return this.incidentsService.transition("ack", id, request.user!);
  }

  @Post(":id/resolve")
  @Roles("operator", "admin")
  resolve(
    @Param("id") id: string,
    @Body() dto: IncidentCommentDto,
    @Req() request: Request,
  ) {
    return this.incidentsService.transition("resolve", id, request.user!, dto.comment);
  }

  @Post(":id/close")
  @Roles("operator", "admin")
  close(
    @Param("id") id: string,
    @Body() dto: CloseIncidentDto,
    @Req() request: Request,
  ) {
    return this.incidentsService.transition("close", id, request.user!, dto.comment);
  }

  @Post(":id/comments")
  @Roles("operator", "admin")
  comment(
    @Param("id") id: string,
    @Body() dto: IncidentCommentDto,
    @Req() request: Request,
  ) {
    return this.incidentsService.transition("comment", id, request.user!, dto.comment);
  }

  @Get(":id/history")
  history(@Param("id") id: string, @Query() query: PaginationDto) {
    return this.incidentsService.getHistory(id, query);
  }
}
