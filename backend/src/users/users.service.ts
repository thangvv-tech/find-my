import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { User } from './entities/user.entity';
import { Account } from './entities/account.entity';

export interface OAuthProfile {
  provider: string;
  providerId: string;
  email: string;
  name: string | null;
  picture: string | null;
}

@Injectable()
export class UsersService {
  constructor(
    @InjectRepository(User) private readonly userRepo: Repository<User>,
    @InjectRepository(Account)
    private readonly accountRepo: Repository<Account>,
  ) {}

  async findOrCreate(profile: OAuthProfile): Promise<User> {
    // 1. Existing account for this provider?
    const existingAccount = await this.accountRepo.findOne({
      where: { provider: profile.provider, providerId: profile.providerId },
      relations: { user: true },
    });
    if (existingAccount) return existingAccount.user;

    try {
      // 2. Existing user by email? (merge)
      let user = await this.userRepo.findOne({
        where: { email: profile.email },
      });

      if (!user) {
        user = this.userRepo.create({
          email: profile.email,
          name: profile.name,
          picture: profile.picture ?? undefined,
        });
        user = await this.userRepo.save(user);
      }

      // 3. Link this provider to the user
      const account = this.accountRepo.create({
        userId: user.id,
        provider: profile.provider,
        providerId: profile.providerId,
      });
      await this.accountRepo.save(account);

      return user;
    } catch (err: unknown) {
      // Unique constraint violation — concurrent login race. Retry fetch.
      const isUniqueViolation =
        typeof err === 'object' &&
        err !== null &&
        'code' in err &&
        (err as { code: string }).code === '23505';

      if (isUniqueViolation) {
        const account = await this.accountRepo.findOne({
          where: { provider: profile.provider, providerId: profile.providerId },
          relations: { user: true },
        });
        if (account) return account.user;
        const user = await this.userRepo.findOne({
          where: { email: profile.email },
        });
        if (user) return user;
      }
      throw err;
    }
  }
}
