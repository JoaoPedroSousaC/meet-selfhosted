import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Res,
  UnauthorizedException,
  UseGuards,
  UsePipes,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { CookieOptions, Response } from 'express';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { UsersService, type SafeUser } from '../users/users.service';
import { AuthService } from './auth.service';
import { loginSchema, type LoginDto } from './dto/login.dto';
import { registerSchema, type RegisterDto } from './dto/register.dto';
import { CurrentUser } from './current-user.decorator';
import { JwtAuthGuard } from './jwt-auth.guard';
import { SESSION_COOKIE, type JwtPayload } from './session';

@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly config: ConfigService,
    private readonly users: UsersService,
  ) {}

  @Post('register')
  @UsePipes(new ZodValidationPipe(registerSchema))
  register(@Body() dados: RegisterDto): Promise<SafeUser> {
    return this.auth.register(dados);
  }

  @Post('login')
  @HttpCode(HttpStatus.OK)
  @UsePipes(new ZodValidationPipe(loginSchema))
  async login(
    @Body() dados: LoginDto,
    @Res({ passthrough: true }) res: Response,
  ): Promise<SafeUser> {
    const { user, token } = await this.auth.login(dados.email, dados.password);
    res.cookie(SESSION_COOKIE, token, this.opcoesCookie());
    return user;
  }

  @Get('me')
  @UseGuards(JwtAuthGuard)
  async me(@CurrentUser() atual: JwtPayload): Promise<SafeUser> {
    const user = await this.users.findSafeById(atual.sub);
    if (!user) {
      throw new UnauthorizedException('Sessão inválida');
    }
    return user;
  }

  @Post('logout')
  @HttpCode(HttpStatus.NO_CONTENT)
  logout(@Res({ passthrough: true }) res: Response): void {
    res.clearCookie(SESSION_COOKIE, { ...this.opcoesCookie(), maxAge: undefined });
  }

  private opcoesCookie(): CookieOptions {
    const horas = this.config.getOrThrow<number>('SESSION_TTL_HOURS');
    return {
      httpOnly: true,
      sameSite: 'strict',
      // secure exige HTTPS; em desenvolvimento (http://localhost) o cookie
      // seria descartado pelo navegador. Caddy com TLS chega na Fatia 6.
      secure: process.env['NODE_ENV'] === 'production',
      path: '/',
      maxAge: horas * 60 * 60 * 1000,
    };
  }
}
