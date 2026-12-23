import { Body, Controller, Get, Post } from "@nestjs/common";
import { ApiTags } from "@nestjs/swagger";
import { LoginDto, RefreshDto } from "./dto/auth.dto";
import { AuthService } from "./auth.service";

@ApiTags("auth")
@Controller("auth")
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post("login")
  login(@Body() dto: LoginDto): never {
    void dto;
    return this.authService.login();
  }

  @Post("refresh")
  refresh(@Body() dto: RefreshDto): never {
    void dto;
    return this.authService.refresh();
  }

  @Post("logout")
  logout(): never {
    return this.authService.logout();
  }

  @Get("me")
  me(): never {
    return this.authService.me();
  }
}
