import { Test } from '@nestjs/testing';
import { JwtService } from '@nestjs/jwt';
import { AuthService } from './auth.service';
import { UsersService } from '../users/users.service';
import { UnauthorizedException } from '@nestjs/common';

describe('AuthService', () => {
  let service: AuthService;
  const mockUsersService = { findOrCreate: jest.fn() };
  const mockJwtService = { sign: jest.fn().mockReturnValue('token123') };

  beforeEach(async () => {
    jest.clearAllMocks();
    mockJwtService.sign.mockReturnValue('token123');
    const module = await Test.createTestingModule({
      providers: [
        AuthService,
        { provide: UsersService, useValue: mockUsersService },
        { provide: JwtService, useValue: mockJwtService },
      ],
    }).compile();
    service = module.get(AuthService);
  });

  it('throws 401 when emailVerified is false', async () => {
    await expect(
      service.oauthLogin({
        provider: 'github',
        providerId: 'x',
        email: 'a@b.com',
        emailVerified: false,
      }),
    ).rejects.toThrow(UnauthorizedException);
  });

  it('returns access_token when emailVerified is true', async () => {
    mockUsersService.findOrCreate.mockResolvedValue({
      id: 'u1',
      email: 'a@b.com',
      name: 'Alice',
      picture: null,
    });

    const result = await service.oauthLogin({
      provider: 'google',
      providerId: 'gid',
      email: 'a@b.com',
      emailVerified: true,
      name: 'Alice',
    });

    expect(result).toEqual({ access_token: 'token123' });
    expect(mockJwtService.sign).toHaveBeenCalledWith({
      sub: 'u1',
      email: 'a@b.com',
      name: 'Alice',
      picture: null,
    });
  });
});
