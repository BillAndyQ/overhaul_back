import { IsNotEmpty, IsString, MaxLength } from 'class-validator';

export class UserAuthDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(50)
  username: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(72)
  password: string;
}
