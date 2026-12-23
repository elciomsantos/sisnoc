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
import { Roles, RolesGuard } from "../../common/guards/roles.guard";
import { PaginationDto } from "../../common/dto/pagination.dto";
import { UsersService } from "./users.service";

@ApiTags("roles")
@Controller("roles")
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles("admin")
export class RolesController {
  constructor(private readonly usersService: UsersService) {}

  @Get()
  list(@Query() query: PaginationDto) {
    return this.usersService.listRoles(query);
  }

  @Post()
  create(@Body() _dto: Record<string, unknown>): never {
    return this.usersService.createRole();
  }

  @Patch(":id")
  update(
    @Param("id") _id: string,
    @Body() _dto: Record<string, unknown>,
  ): never {
    return this.usersService.updateRole();
  }

  @Delete(":id")
  remove(@Param("id") _id: string): never {
    return this.usersService.removeRole();
  }
}
