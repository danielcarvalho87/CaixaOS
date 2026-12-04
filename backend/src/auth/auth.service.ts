import {
  ConflictException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { WorkspaceType } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import {
  BUSINESS_DEFAULT_CATEGORIES,
  PERSONAL_DEFAULT_CATEGORIES,
} from '../common/default-categories';
import { PrismaService } from '../prisma/prisma.service';
import { LoginDto } from './dto/login.dto';
import { RefreshTokenDto } from './dto/refresh-token.dto';
import { RegisterDto } from './dto/register.dto';
import { JwtPayload } from './types/jwt-payload';

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
  ) {}

  async register(dto: RegisterDto) {
    const email = dto.email.trim().toLowerCase();
    const existing = await this.prisma.user.findUnique({ where: { email } });

    if (existing) {
      throw new ConflictException('E-mail já cadastrado');
    }

    const passwordHash = await bcrypt.hash(dto.password, 10);

    const created = await this.prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          name: dto.name.trim(),
          email,
          passwordHash,
        },
      });

      const businessWorkspace = await tx.workspace.create({
        data: {
          userId: user.id,
          name: 'Empresa (PJ)',
          type: WorkspaceType.BUSINESS,
          categories: {
            create: BUSINESS_DEFAULT_CATEGORIES,
          },
        },
      });

      const personalWorkspace = await tx.workspace.create({
        data: {
          userId: user.id,
          name: 'Pessoal (PF)',
          type: WorkspaceType.PERSONAL,
          categories: {
            create: PERSONAL_DEFAULT_CATEGORIES,
          },
        },
      });

      return {
        user,
        workspaces: [businessWorkspace, personalWorkspace],
      };
    });

    const tokens = await this.issueTokens(created.user.id, created.user.email);

    return {
      user: {
        id: created.user.id,
        name: created.user.name,
        email: created.user.email,
        createdAt: created.user.createdAt,
      },
      workspaces: created.workspaces,
      ...tokens,
    };
  }

  async login(dto: LoginDto) {
    const email = dto.email.trim().toLowerCase();
    const user = await this.prisma.user.findUnique({
      where: { email },
      include: {
        workspaces: {
          orderBy: [{ type: 'asc' }, { createdAt: 'asc' }],
        },
      },
    });

    if (!user) {
      throw new UnauthorizedException('E-mail ou senha inválidos');
    }

    const passwordValid = await bcrypt.compare(dto.password, user.passwordHash);
    if (!passwordValid) {
      throw new UnauthorizedException('E-mail ou senha inválidos');
    }

    const tokens = await this.issueTokens(user.id, user.email);

    return {
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        createdAt: user.createdAt,
      },
      workspaces: user.workspaces,
      ...tokens,
    };
  }

  async refresh(dto: RefreshTokenDto) {
    const refreshSecret =
      this.configService.get<string>('JWT_REFRESH_SECRET') ??
      'caixaos-dev-refresh-secret';

    let payload: JwtPayload;
    try {
      payload = await this.jwtService.verifyAsync<JwtPayload>(
        dto.refreshToken,
        { secret: refreshSecret },
      );
    } catch {
      throw new UnauthorizedException('Refresh token inválido ou expirado');
    }

    if (payload.tokenType !== 'refresh') {
      throw new UnauthorizedException('Tipo de token inválido');
    }

    const user = await this.prisma.user.findUnique({
      where: { id: payload.sub },
      select: { id: true, email: true },
    });

    if (!user) {
      throw new UnauthorizedException('Usuário não encontrado');
    }

    return this.issueTokens(user.id, user.email);
  }

  async me(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        name: true,
        email: true,
        createdAt: true,
        workspaces: {
          orderBy: [{ type: 'asc' }, { createdAt: 'asc' }],
        },
      },
    });

    if (!user) {
      throw new UnauthorizedException('Usuário não encontrado');
    }

    return user;
  }

  private async issueTokens(userId: string, email: string) {
    const accessSecret =
      this.configService.get<string>('JWT_ACCESS_SECRET') ??
      'caixaos-dev-access-secret';
    const refreshSecret =
      this.configService.get<string>('JWT_REFRESH_SECRET') ??
      'caixaos-dev-refresh-secret';

    const [accessToken, refreshToken] = await Promise.all([
      this.jwtService.signAsync(
        { sub: userId, email, tokenType: 'access' } satisfies JwtPayload,
        { secret: accessSecret, expiresIn: '15m' },
      ),
      this.jwtService.signAsync(
        { sub: userId, email, tokenType: 'refresh' } satisfies JwtPayload,
        { secret: refreshSecret, expiresIn: '7d' },
      ),
    ]);

    return { accessToken, refreshToken };
  }
}
