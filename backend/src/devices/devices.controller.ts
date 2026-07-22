import {
  Controller,
  Post,
  Body,
  Get,
  Param,
  Res,
  Header,
  Query,
  Patch,
  Delete,
  UseGuards,
} from '@nestjs/common';
import { DevicesService } from './devices.service';
import { CreateDeviceDto } from './dto/create-device.dto';
import { UpdateDeviceDto } from './dto/update-device.dto';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { CurrentUser } from '../auth/current-user.decorator';
import { JwtPayload } from '../auth/jwt.strategy';
import type { FastifyReply } from 'fastify';

@Controller('devices')
@UseGuards(JwtAuthGuard)
export class DevicesController {
  constructor(private readonly devicesService: DevicesService) {}

  @Post()
  async create(@Body() body: CreateDeviceDto, @CurrentUser() user: JwtPayload) {
    return this.devicesService.create(body, user.sub);
  }

  @Patch(':id')
  async update(
    @Param('id') id: string,
    @Body() body: UpdateDeviceDto,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.devicesService.update(id, body, user.sub);
  }

  @Delete(':id')
  async remove(@Param('id') id: string, @CurrentUser() user: JwtPayload) {
    return this.devicesService.remove(id, user.sub);
  }

  @Get()
  async list(
    @CurrentUser() user: JwtPayload,
    @Query('cursor') cursor?: string,
    @Query('limit') limit?: number,
    @Query('q') q?: string,
    @Query('icon') icon?: string,
    @Query('battery') battery?: string,
  ) {
    const take = limit ? Number(limit) : 20;
    return this.devicesService.list(user.sub, cursor, take, q, icon, battery);
  }

  @Get(':id/keyfile')
  @Header('Content-Type', 'application/octet-stream')
  async downloadKeyfile(
    @Param('id') id: string,
    @CurrentUser() user: JwtPayload,
    @Res() res: FastifyReply,
  ) {
    const { buffer, filename } = await this.devicesService.getKeyfile(
      id,
      user.sub,
    );
    res.header('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(buffer);
  }
}
