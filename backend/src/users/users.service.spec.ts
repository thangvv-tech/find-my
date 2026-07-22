import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { UsersService } from './users.service';
import { User } from './entities/user.entity';
import { Account } from './entities/account.entity';

const makeRepo = () => ({
  findOne: jest.fn(),
  create: jest.fn(),
  save: jest.fn(),
});

describe('UsersService', () => {
  let service: UsersService;
  let userRepo: ReturnType<typeof makeRepo>;
  let accountRepo: ReturnType<typeof makeRepo>;

  beforeEach(async () => {
    userRepo = makeRepo();
    accountRepo = makeRepo();
    const module = await Test.createTestingModule({
      providers: [
        UsersService,
        { provide: getRepositoryToken(User), useValue: userRepo },
        { provide: getRepositoryToken(Account), useValue: accountRepo },
      ],
    }).compile();
    service = module.get(UsersService);
  });

  it('creates new user + account when neither exists', async () => {
    accountRepo.findOne.mockResolvedValue(null);
    userRepo.findOne.mockResolvedValue(null);
    const newUser = { id: 'u1', email: 'a@b.com' };
    userRepo.create.mockReturnValue(newUser);
    userRepo.save.mockResolvedValue(newUser);
    accountRepo.create.mockReturnValue({ id: 'a1' });
    accountRepo.save.mockResolvedValue({ id: 'a1' });

    const result = await service.findOrCreate({
      provider: 'google',
      providerId: 'gid1',
      email: 'a@b.com',
      name: 'Alice',
      picture: null,
    });

    expect(userRepo.save).toHaveBeenCalled();
    expect(accountRepo.save).toHaveBeenCalled();
    expect(result).toEqual(newUser);
  });

  it('returns existing user when account matches provider', async () => {
    const existingUser = { id: 'u2', email: 'b@c.com' };
    accountRepo.findOne.mockResolvedValue({ userId: 'u2', user: existingUser });

    const result = await service.findOrCreate({
      provider: 'google',
      providerId: 'gid2',
      email: 'b@c.com',
      name: 'Bob',
      picture: null,
    });

    expect(userRepo.save).not.toHaveBeenCalled();
    expect(accountRepo.save).not.toHaveBeenCalled();
    expect(result).toEqual(existingUser);
  });

  it('links new provider to existing user matched by email', async () => {
    const existingUser = { id: 'u3', email: 'c@d.com' };
    accountRepo.findOne.mockResolvedValue(null);
    userRepo.findOne.mockResolvedValue(existingUser);
    accountRepo.create.mockReturnValue({ id: 'a2' });
    accountRepo.save.mockResolvedValue({ id: 'a2' });

    const result = await service.findOrCreate({
      provider: 'github',
      providerId: 'ghid3',
      email: 'c@d.com',
      name: 'Carol',
      picture: null,
    });

    expect(userRepo.save).not.toHaveBeenCalled();
    expect(accountRepo.save).toHaveBeenCalled();
    expect(result).toEqual(existingUser);
  });
});
