import { IsString, IsEmail, IsBoolean, IsOptional } from 'class-validator';

export class OAuthLoginDto {
  @IsString()
  provider: string;

  @IsString()
  providerId: string;

  @IsEmail()
  email: string;

  @IsBoolean()
  emailVerified: boolean;

  @IsString()
  @IsOptional()
  name?: string;

  @IsString()
  @IsOptional()
  picture?: string;
}
