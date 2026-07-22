import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { FastifyRequest } from 'fastify';

@Injectable()
export class InternalSecretGuard implements CanActivate {
  constructor(private readonly config: ConfigService) {}

  canActivate(ctx: ExecutionContext): boolean {
    const request = ctx.switchToHttp().getRequest<FastifyRequest>();
    const secret = this.config.getOrThrow<string>('BACKEND_INTERNAL_SECRET');
    const header = request.headers['x-internal-secret'];
    if (header !== secret)
      throw new UnauthorizedException('Invalid internal secret');
    return true;
  }
}
