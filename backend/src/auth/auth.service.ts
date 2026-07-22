import { Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { UsersService } from '../users/users.service';

interface OAuthLoginInput {
  provider: string;
  providerId: string;
  email: string;
  emailVerified: boolean;
  name?: string;
  picture?: string;
}

@Injectable()
export class AuthService {
  constructor(
    private readonly usersService: UsersService,
    private readonly jwtService: JwtService,
  ) {}

  async oauthLogin(input: OAuthLoginInput): Promise<{ access_token: string }> {
    if (!input.emailVerified) {
      throw new UnauthorizedException('Email not verified by provider');
    }

    const user = await this.usersService.findOrCreate({
      provider: input.provider,
      providerId: input.providerId,
      email: input.email,
      name: input.name ?? null,
      picture: input.picture ?? null,
    });

    const payload = {
      sub: user.id,
      email: user.email,
      name: user.name,
      picture: user.picture,
    };

    return { access_token: this.jwtService.sign(payload) };
  }
}
