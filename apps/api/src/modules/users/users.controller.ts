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

@ApiTags("users")
@Controller("users")
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles("admin")
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Get()
  list(@Query() query: PaginationDto) {
    return this.usersService.list(query);
  }

  @Get(":id")
  getById(@Param("id") id: string): never {
    return this.usersService.getById(id);
  }

  @Post()
  create(@Body() _dto: Record<string, unknown>): never {
    return this.usersService.create();
  }

  @Patch(":id")
  update(
    @Param("id") _id: string,
    @Body() _dto: Record<string, unknown>,
  ): never {
    return this.usersService.update();
  }

  @Delete(":id")
  remove(@Param("id") _id: string): never {
    return this.usersService.remove();
  }
}
